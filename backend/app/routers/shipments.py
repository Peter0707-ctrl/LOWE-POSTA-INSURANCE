import hmac
import json
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import ActorContext, get_current_actor, require_roles, require_user_roles
from app.core.security import verify_webhook_signature
from app.db.database import get_db
from app.db.queries import get_shipment_hydrated, shipment_eager_options
from app.models.entities import (
    ApiClient,
    CustomerParty,
    Payment,
    Quote,
    Shipment,
    ShipmentEvent,
    UnderwritingDecision,
)
from app.schemas.schemas import (
    CoverConfirmRequest,
    QuoteEstimateRequest,
    QuoteOut,
    ShipmentCreateRequest,
    ShipmentDetailOut,
    ShipmentWebhookEventRequest,
    UnderwritingDecisionRequest,
)
from app.services.audit import log_audit
from app.services.certificate import issue_certificate
from app.services.notifications import queue_notification
from app.services.payment import is_payment_satisfied
from app.services.sequence import (
    generate_insurance_ref,
    generate_payment_ref,
    generate_posta_tracking_id,
    generate_quote_ref,
)
from app.services.serializers import serialize_quote, serialize_shipment
from app.services.underwriting import calculate_quote, check_approval_authority


router = APIRouter(prefix="/api/v1", tags=["Shipments, Quotes & Underwriting"])


@router.post("/quotes/estimate")
def estimate_quote(
    payload: QuoteEstimateRequest,
    _actor: ActorContext = Depends(get_current_actor),
    db: Session = Depends(get_db),
):
    calc = calculate_quote(
        db,
        requested_product_code=payload.product_code,
        shipment_type=payload.shipment_type,
        territory=payload.territory,
        commodity=payload.commodity,
        declared_value_tzs=payload.declared_value_tzs,
        plan_code=payload.plan_code,
        item_count=payload.item_count,
        sender_name=payload.sender_name,
        destination=payload.destination,
    )
    return {
        "tariff_version_code": calc.tariff.version_code,
        "tariff_is_illustrative": calc.tariff.is_illustrative,
        "product_code": calc.product_code,
        "plan_code": calc.plan_code,
        "base_rate": calc.base_rate,
        "loading_rate": calc.loading_rate,
        "plan_rate": calc.plan_rate,
        "item_count": payload.item_count,
        "net_premium_tzs": calc.net_premium_tzs,
        "min_premium_applied": calc.min_premium_applied,
        "vat_tzs": calc.vat_tzs,
        "stamp_duty_tzs": calc.stamp_duty_tzs,
        "levy_tzs": calc.levy_tzs,
        "total_premium_tzs": calc.total_premium_tzs,
        "currency": "TZS",
        "risk_class": calc.risk_class,
        "referral_flags": calc.referral_flags,
        "excess_terms": calc.excess_terms,
    }


@router.get("/quotes/{quote_ref}", response_model=QuoteOut)
def get_quote(
    quote_ref: str,
    _actor: ActorContext = Depends(get_current_actor),
    db: Session = Depends(get_db),
):
    quote = db.query(Quote).filter(Quote.quote_ref == quote_ref).first()
    if not quote:
        raise HTTPException(status_code=404, detail="Quote not found")
    dec = quote.shipment.decisions[0] if quote.shipment and quote.shipment.decisions else None
    risk_class = dec.risk_class if dec else "B"
    flags = json.loads(dec.referral_flags_json or "[]") if dec else []
    return serialize_quote(quote, risk_class=risk_class, referral_flags=flags)


@router.post("/shipments", response_model=ShipmentDetailOut, status_code=status.HTTP_201_CREATED)
def create_shipment(
    payload: ShipmentCreateRequest,
    idempotency_key: Optional[str] = Header(default=None, alias="Idempotency-Key"),
    actor: ActorContext = Depends(
        require_roles("posta_branch", "posta_admin", "posta_api", "lowe_ops", "super_admin", "sys_admin")
    ),
    db: Session = Depends(get_db),
):
    # Idempotency check (Spec Section 9)
    if idempotency_key:
        existing_idem = db.query(Shipment).filter(Shipment.idempotency_key == idempotency_key).first()
        if existing_idem:
            return serialize_shipment(existing_idem)

    tracking_id = payload.posta_tracking_id or generate_posta_tracking_id(db)

    # Duplicate POSTA tracking check (Spec Section 4 & 10)
    dup = db.query(Shipment).filter(Shipment.posta_tracking_id == tracking_id).first()
    if dup:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Duplicate POSTA tracking ID '{tracking_id}' already registered under reference '{dup.insurance_ref}'.",
        )

    if not payload.contract_accepted:
        raise HTTPException(
            status_code=400,
            detail="Customer must review and accept the Transit Insurance Contract & Policy Terms before submitting cover.",
        )

    calc = calculate_quote(
        db,
        requested_product_code=payload.product_code,
        shipment_type=payload.shipment_type,
        territory=payload.territory,
        commodity=payload.commodity,
        declared_value_tzs=payload.declared_value_tzs,
        plan_code=payload.plan_code,
        item_count=payload.item_count,
        sender_name=payload.sender_name,
        destination=payload.destination,
    )

    now = datetime.now(timezone.utc)
    sender = CustomerParty(
        party_type="sender",
        full_name=payload.sender_name.strip(),
        phone=payload.sender_phone,
        email=payload.sender_email,
        consent_given=payload.consent_given,
        consent_recorded_at=now,
    )
    receiver = CustomerParty(
        party_type="receiver",
        full_name=payload.receiver_name.strip(),
        phone=payload.receiver_phone,
        email=payload.receiver_email,
        consent_given=payload.consent_given,
        consent_recorded_at=now,
    )
    db.add_all([sender, receiver])
    db.flush()

    insurance_ref = generate_insurance_ref(db, calc.product_code)
    branch = payload.branch_name or (actor.user.branch_name if actor.user else "POSTA API")

    shipment = Shipment(
        insurance_ref=insurance_ref,
        posta_tracking_id=tracking_id,
        product_code=calc.product_code,
        shipment_type=payload.shipment_type,
        territory=payload.territory,
        commodity=payload.commodity,
        weight_kg=payload.weight_kg,
        item_count=payload.item_count,
        origin=payload.origin.strip(),
        destination=payload.destination.strip(),
        declared_value_tzs=payload.declared_value_tzs,
        description=payload.description,
        packaging_notes=payload.packaging_notes,
        branch_name=branch,
        sender_id=sender.id,
        receiver_id=receiver.id,
        status="Pending",
        plan_code=calc.plan_code,
        contract_accepted=payload.contract_accepted,
        contract_version=settings.DEFAULT_CONTRACT_VERSION,
        contract_accepted_at=now,
        delivery_status="BOOKED",
        idempotency_key=idempotency_key,
        created_by_id=actor.actor_id,
    )
    db.add(shipment)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail=f"Duplicate POSTA tracking ID '{tracking_id}' detected.",
        )

    quote = Quote(
        quote_ref=generate_quote_ref(db),
        shipment_id=shipment.id,
        tariff_version_id=calc.tariff.id,
        base_rate=calc.base_rate,
        loading_rate=calc.loading_rate,
        net_premium_tzs=calc.net_premium_tzs,
        min_premium_applied=calc.min_premium_applied,
        vat_tzs=calc.vat_tzs,
        stamp_duty_tzs=calc.stamp_duty_tzs,
        levy_tzs=calc.levy_tzs,
        total_premium_tzs=calc.total_premium_tzs,
        currency="TZS",
        assumptions_json=json.dumps(calc.assumptions),
        valid_until=now + timedelta(days=7),
    )
    db.add(quote)

    decision = UnderwritingDecision(
        shipment_id=shipment.id,
        risk_class=calc.risk_class,
        referral_flags_json=json.dumps(calc.referral_flags),
        decision="Pending",
        reason_code="INITIAL_SUBMISSION",
        reason_notes=(
            "Referral flags triggered: " + ", ".join(calc.referral_flags)
            if calc.referral_flags
            else "Standard risk queued for LÖWE underwriting review."
        ),
    )
    db.add(decision)

    db.add(
        ShipmentEvent(
            shipment_id=shipment.id,
            event_type="SHIPMENT_SUBMITTED",
            location=shipment.origin,
            notes=f"Cover requested via {actor.portal} ({actor.username})",
            source=actor.role,
            event_timestamp=now,
        )
    )

    queue_notification(
        db,
        shipment_id=shipment.id,
        recipient_phone=sender.phone,
        recipient_name=sender.full_name,
        event_type="BOOKING_CONFIRMED",
        message_body=(
            f"LIPCAMS: Parcel {shipment.posta_tracking_id} ({shipment.plan_code}) submitted for insurance. "
            f"Ref: {shipment.insurance_ref}. Track online at /track/{shipment.posta_tracking_id}."
        ),
    )

    log_audit(
        db,
        action="SHIPMENT_CREATED",
        object_type="Shipment",
        object_id=shipment.insurance_ref,
        actor=actor,
        after={
            "posta_tracking_id": shipment.posta_tracking_id,
            "product_code": shipment.product_code,
            "declared_value_tzs": shipment.declared_value_tzs,
            "total_premium_tzs": quote.total_premium_tzs,
            "risk_class": calc.risk_class,
            "referral_flags": calc.referral_flags,
        },
    )
    db.commit()
    return serialize_shipment(get_shipment_hydrated(db, shipment.id) or shipment)


@router.get("/shipments", response_model=List[ShipmentDetailOut])
def list_shipments(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    territory: Optional[str] = Query(default=None),
    product_code: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    _actor: ActorContext = Depends(get_current_actor),
    db: Session = Depends(get_db),
):
    query = db.query(Shipment).options(*shipment_eager_options())
    if status_filter:
        query = query.filter(Shipment.status == status_filter)
    if territory:
        query = query.filter(Shipment.territory == territory)
    if product_code:
        query = query.filter(Shipment.product_code == product_code.upper())
    if q:
        pattern = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Shipment.posta_tracking_id.ilike(pattern),
                Shipment.insurance_ref.ilike(pattern),
                Shipment.origin.ilike(pattern),
                Shipment.destination.ilike(pattern),
                Shipment.commodity.ilike(pattern),
            )
        )
    rows = query.order_by(Shipment.id.desc()).limit(250).all()
    return [serialize_shipment(s) for s in rows]


@router.get("/shipments/{tracking_or_ref}", response_model=ShipmentDetailOut)
def get_shipment(
    tracking_or_ref: str,
    _actor: ActorContext = Depends(get_current_actor),
    db: Session = Depends(get_db),
):
    key = tracking_or_ref.strip()
    shipment = (
        db.query(Shipment)
        .options(*shipment_eager_options())
        .filter(
            or_(
                Shipment.posta_tracking_id.ilike(key),
                Shipment.insurance_ref.ilike(key),
            )
        )
        .first()
    )
    if not shipment and key.isdigit():
        shipment = (
            db.query(Shipment)
            .options(*shipment_eager_options())
            .filter(Shipment.id == int(key))
            .first()
        )
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")
    return serialize_shipment(shipment)


@router.post("/shipments/{shipment_id}/decision", response_model=ShipmentDetailOut)
def record_underwriting_decision(
    shipment_id: int,
    payload: UnderwritingDecisionRequest,
    actor: ActorContext = Depends(
        require_user_roles("underwriter", "senior_underwriter", "lowe_admin", "super_admin", "sys_admin")
    ),
    db: Session = Depends(get_db),
):
    shipment = db.query(Shipment).filter(Shipment.id == shipment_id).first()
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    if shipment.status not in {"Pending", "Referred"}:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot record underwriting decision when shipment is '{shipment.status}'.",
        )

    latest = shipment.decisions[0] if shipment.decisions else None
    risk_class = latest.risk_class if latest else "B"
    referral_flags = json.loads(latest.referral_flags_json or "[]") if latest else []

    authority_version = None
    escalated_to = None

    if payload.decision == "Approved":
        if not actor.user:
            raise HTTPException(status_code=401, detail="Authenticated user required for approval")
        # Strict Delegated Underwriting Authority check (Spec Section 6 & 10)
        allowed, denial_reason, authority_version = check_approval_authority(
            db, user=actor.user, shipment=shipment, risk_class=risk_class
        )
        if not allowed:
            log_audit(
                db,
                action="UNDERWRITING_APPROVAL_BLOCKED",
                object_type="Shipment",
                object_id=shipment.insurance_ref,
                actor=actor,
                after={
                    "attempted_decision": "Approved",
                    "risk_class": risk_class,
                    "declared_value_tzs": shipment.declared_value_tzs,
                    "denial_reason": denial_reason,
                },
            )
            db.commit()
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=denial_reason)

    elif payload.decision == "Referred":
        escalated_to = "senior_underwriter" if actor.role == "underwriter" else "principal_insurer"

    before_status = shipment.status
    shipment.status = payload.decision

    decision_row = UnderwritingDecision(
        shipment_id=shipment.id,
        risk_class=risk_class,
        referral_flags_json=json.dumps(referral_flags),
        decision=payload.decision,
        reason_code=payload.reason_code.strip().upper(),
        reason_notes=payload.reason_notes,
        decider_id=actor.actor_id,
        authority_rule_version=authority_version or "DUA-2026-V1",
        escalated_to_role=escalated_to,
    )
    db.add(decision_row)

    log_audit(
        db,
        action=f"UNDERWRITING_{payload.decision.upper()}",
        object_type="Shipment",
        object_id=shipment.insurance_ref,
        actor=actor,
        before={"status": before_status},
        after={
            "status": shipment.status,
            "risk_class": risk_class,
            "reason_code": decision_row.reason_code,
            "reason_notes": decision_row.reason_notes,
            "authority_rule_version": decision_row.authority_rule_version,
            "escalated_to_role": escalated_to,
        },
    )
    db.commit()
    return serialize_shipment(get_shipment_hydrated(db, shipment.id) or shipment)


@router.post("/cover-requests/{ref_or_id}/confirm", response_model=ShipmentDetailOut)
def confirm_cover_request(
    ref_or_id: str,
    payload: CoverConfirmRequest,
    actor: ActorContext = Depends(
        require_roles("posta_branch", "posta_admin", "posta_api", "finance", "lowe_ops", "lowe_admin", "super_admin", "sys_admin")
    ),
    db: Session = Depends(get_db),
):
    """Spec Section 7: POST /api/v1/cover-requests/{id}/confirm"""
    shipment = (
        db.query(Shipment)
        .filter(
            or_(
                Shipment.insurance_ref == ref_or_id,
                Shipment.posta_tracking_id == ref_or_id,
            )
        )
        .first()
    )
    if not shipment and ref_or_id.isdigit():
        shipment = db.query(Shipment).filter(Shipment.id == int(ref_or_id)).first()
    if not shipment:
        raise HTTPException(status_code=404, detail="Cover request / shipment not found")

    if not payload.confirm_policy_conditions:
        raise HTTPException(status_code=400, detail="Policy prerequisites must be confirmed before binding cover.")

    if shipment.status not in {"Approved", "Issued"}:
        raise HTTPException(
            status_code=400,
            detail=f"Cover cannot be confirmed while underwriting status is '{shipment.status}'.",
        )

    # Optionally record a pending payment if transaction details supplied
    if payload.external_tx_id and payload.amount_tzs:
        pay = Payment(
            payment_ref=generate_payment_ref(db),
            shipment_id=shipment.id,
            payer_name=payload.payer_name or shipment.sender.full_name,
            channel=payload.channel,
            adapter_code=payload.adapter_code,
            external_tx_id=payload.external_tx_id,
            amount_tzs=payload.amount_tzs,
            currency="TZS",
            reconciliation_status="Reconciled" if actor.role in {"finance", "lowe_admin", "super_admin", "sys_admin"} else "Pending",
            reconciled_by_id=actor.actor_id if actor.role in {"finance", "lowe_admin", "super_admin", "sys_admin"} else None,
            reconciled_at=datetime.now(timezone.utc) if actor.role in {"finance", "lowe_admin", "super_admin", "sys_admin"} else None,
            notes="Recorded via cover-request confirmation endpoint",
        )
        db.add(pay)
        db.flush()

    paid_ok, paid_tzs, req_tzs = is_payment_satisfied(db, shipment)
    if payload.issue_certificate_if_ready:
        if not paid_ok:
            db.commit()
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Payment is not yet reconciled (reconciled TZS {paid_tzs:,.0f} / required TZS {req_tzs:,.0f}). "
                    "Certificate cannot be issued until LÖWE Finance reconciles premium."
                ),
            )
        issue_certificate(db, shipment=shipment, actor=actor)

    db.commit()
    return serialize_shipment(get_shipment_hydrated(db, shipment.id) or shipment)


@router.post("/webhooks/shipment-events")
async def receive_shipment_webhook(
    request: Request,
    x_posta_signature: Optional[str] = Header(default=None, alias="X-Posta-Signature"),
    db: Session = Depends(get_db),
):
    """Spec Section 7 & 9: Signed webhook receiver for POSTA tracking events."""
    raw_body = await request.body()
    if len(raw_body) > 256 * 1024:
        raise HTTPException(status_code=413, detail="Request payload too large.")
    client = db.query(ApiClient).filter(ApiClient.is_active == True).first()  # noqa: E712
    secret = client.webhook_secret if client else settings.POSTA_WEBHOOK_SECRET
    if not secret or (
        settings.is_production
        and hmac.compare_digest(secret.strip(), "lipcams_posta_webhook_hmac_secret_2026")
    ):
        raise HTTPException(status_code=401, detail="Webhook signature secret not configured.")

    if not verify_webhook_signature(raw_body, x_posta_signature or "", secret):
        raise HTTPException(status_code=401, detail="Invalid or missing signature.")

    try:
        data = ShipmentWebhookEventRequest.model_validate_json(raw_body)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid event payload.")
    shipment = db.query(Shipment).filter(Shipment.posta_tracking_id == data.tracking_id.strip().upper()).first()
    if not shipment:
        raise HTTPException(status_code=404, detail=f"Shipment '{data.tracking_id}' not found")

    ev = ShipmentEvent(
        shipment_id=shipment.id,
        event_type=data.event_type,
        location=data.location,
        notes=data.notes,
        source="posta_webhook",
        event_timestamp=data.event_timestamp or datetime.now(timezone.utc),
    )
    db.add(ev)
    log_audit(
        db,
        action="SHIPMENT_WEBHOOK_EVENT",
        object_type="Shipment",
        object_id=shipment.insurance_ref,
        actor_username="webhook:posta",
        actor_role="posta_webhook",
        after={"event_type": data.event_type, "location": data.location},
    )
    db.commit()
    return {"status": "accepted", "shipment_ref": shipment.insurance_ref, "event_id": ev.id}
