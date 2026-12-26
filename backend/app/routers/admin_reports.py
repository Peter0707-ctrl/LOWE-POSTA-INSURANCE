import csv
import io
import json
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import ActorContext, get_current_actor, require_user_roles
from app.core.file_validation import sanitize_csv_cell
from app.db.database import get_db
from app.db.queries import mc_eager_options, shipment_eager_options
from app.db.seed import seed_database
from app.models.entities import (
    AuditEvent,
    AuthorityRule,
    Claim,
    ClaimDocument,
    CustomerParty,
    DeliveryHandover,
    MakerCheckerRequest,
    Payment,
    PolicyCertificate,
    Quote,
    SequenceCounter,
    Shipment,
    ShipmentEvent,
    ShipmentMedia,
    TariffVersion,
    UnderwritingDecision,
)
from app.services.audit import log_audit
from app.schemas.schemas import (
    AuditEventOut,
    AuthorityProposalRequest,
    MakerCheckerDecisionRequest,
    MakerCheckerOut,
    PaymentRefundProposalRequest,
    PolicyCancelProposalRequest,
    TariffProposalRequest,
)
from app.services.maker_checker import create_mc_request, decide_mc_request
from app.services.serializers import serialize_audit, serialize_mc


router = APIRouter(prefix="/api/v1", tags=["Admin, Governance, Audit & Reports"])


def _serialize_tariff(t: TariffVersion) -> dict:
    rules = json.loads(t.rules_json)
    return {
        "id": t.id,
        "version_code": t.version_code,
        "name": t.name,
        "status": t.status,
        "is_illustrative": t.is_illustrative,
        "effective_from": t.effective_from,
        "effective_to": t.effective_to,
        "min_premium_tzs": t.min_premium_tzs,
        "vat_rate": t.vat_rate,
        "stamp_duty_tzs": t.stamp_duty_tzs,
        "regulatory_levy_rate": t.regulatory_levy_rate,
        "fragile_electronics_loading": t.fragile_electronics_loading,
        "fragile_loading": float(rules.get("fragile_loading", 0.010)),
        "electronics_loading": float(rules.get("electronics_loading", 0.005)),
        "daily_accumulation_limit_tzs": float(rules.get("daily_accumulation_limit_tzs", 15000000.0)),
        "high_value_threshold_tzs": t.high_value_threshold_tzs,
        "product_rates": rules.get("product_rates", {}),
        "restricted_commodities": rules.get("restricted_commodities", []),
        "restricted_destinations": rules.get("restricted_destinations", []),
        "activated_at": t.activated_at,
    }


def _serialize_authority(a: AuthorityRule) -> dict:
    return {
        "id": a.id,
        "version_code": a.version_code,
        "role_name": a.role_name,
        "max_declared_value_tzs": a.max_declared_value_tzs,
        "allowed_products": json.loads(a.allowed_products_json),
        "allowed_territories": json.loads(a.allowed_territories_json),
        "can_approve_risk_d": a.can_approve_risk_d,
        "can_approve_risk_e": a.can_approve_risk_e,
        "status": a.status,
        "effective_from": a.effective_from,
    }


@router.get("/tariffs/active")
def get_active_tariff_endpoint(_actor: ActorContext = Depends(get_current_actor), db: Session = Depends(get_db)):
    t = db.query(TariffVersion).filter(TariffVersion.status == "Active").order_by(TariffVersion.id.desc()).first()
    if not t:
        raise HTTPException(status_code=404, detail="No active tariff")
    return _serialize_tariff(t)


@router.get("/tariffs")
def list_tariffs(_actor: ActorContext = Depends(get_current_actor), db: Session = Depends(get_db)):
    rows = db.query(TariffVersion).order_by(TariffVersion.id.desc()).all()
    return [_serialize_tariff(t) for t in rows]


@router.get("/authority-rules")
def list_authority_rules(_actor: ActorContext = Depends(get_current_actor), db: Session = Depends(get_db)):
    rows = db.query(AuthorityRule).filter(AuthorityRule.status == "Active").order_by(AuthorityRule.id.desc()).all()
    return [_serialize_authority(a) for a in rows]


@router.get("/maker-checker", response_model=List[MakerCheckerOut])
def list_mc_requests(
    _actor: ActorContext = Depends(
        require_user_roles("lowe_admin", "super_admin", "sys_admin", "senior_underwriter", "finance", "auditor", "underwriter")
    ),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(MakerCheckerRequest)
        .options(*mc_eager_options())
        .order_by(MakerCheckerRequest.id.desc())
        .limit(200)
        .all()
    )
    return [serialize_mc(r) for r in rows]


@router.post("/maker-checker/tariff", response_model=MakerCheckerOut, status_code=201)
def propose_tariff_change(
    payload: TariffProposalRequest,
    actor: ActorContext = Depends(require_user_roles("lowe_admin", "super_admin", "sys_admin", "senior_underwriter", "underwriter")),
    db: Session = Depends(get_db),
):
    dup = db.query(TariffVersion).filter(TariffVersion.version_code == payload.version_code).first()
    if dup:
        raise HTTPException(status_code=409, detail=f"Tariff version '{payload.version_code}' already exists")
    req = create_mc_request(
        db,
        request_type="TARIFF_CHANGE",
        target_entity_type="TariffVersion",
        target_entity_id=payload.version_code,
        payload=payload.model_dump(exclude={"reason"}),
        reason=payload.reason,
        actor=actor,
    )
    db.commit()
    db.refresh(req)
    return serialize_mc(req)


@router.post("/maker-checker/authority", response_model=MakerCheckerOut, status_code=201)
def propose_authority_change(
    payload: AuthorityProposalRequest,
    actor: ActorContext = Depends(require_user_roles("lowe_admin", "super_admin", "sys_admin", "senior_underwriter")),
    db: Session = Depends(get_db),
):
    req = create_mc_request(
        db,
        request_type="AUTHORITY_CHANGE",
        target_entity_type="AuthorityRule",
        target_entity_id=f"{payload.role_name}:{payload.version_code}",
        payload=payload.model_dump(exclude={"reason"}),
        reason=payload.reason,
        actor=actor,
    )
    db.commit()
    db.refresh(req)
    return serialize_mc(req)


@router.post("/maker-checker/policy-cancel", response_model=MakerCheckerOut, status_code=201)
def propose_policy_cancellation(
    payload: PolicyCancelProposalRequest,
    actor: ActorContext = Depends(require_user_roles("lowe_admin", "super_admin", "sys_admin", "senior_underwriter", "underwriter", "finance")),
    db: Session = Depends(get_db),
):
    pol = db.query(PolicyCertificate).filter(PolicyCertificate.policy_no == payload.policy_no).first()
    if not pol:
        raise HTTPException(status_code=404, detail="Policy not found")
    req = create_mc_request(
        db,
        request_type="POLICY_CANCEL",
        target_entity_type="PolicyCertificate",
        target_entity_id=pol.policy_no,
        payload={"policy_no": pol.policy_no},
        reason=payload.reason,
        actor=actor,
    )
    db.commit()
    db.refresh(req)
    return serialize_mc(req)


@router.post("/maker-checker/payment-refund", response_model=MakerCheckerOut, status_code=201)
def propose_payment_refund(
    payload: PaymentRefundProposalRequest,
    actor: ActorContext = Depends(require_user_roles("finance", "lowe_admin", "super_admin", "sys_admin")),
    db: Session = Depends(get_db),
):
    pay = db.query(Payment).filter(Payment.id == payload.payment_id).first()
    if not pay:
        raise HTTPException(status_code=404, detail="Payment not found")
    req = create_mc_request(
        db,
        request_type="PAYMENT_REFUND",
        target_entity_type="Payment",
        target_entity_id=pay.payment_ref,
        payload={"payment_id": pay.id, "payment_ref": pay.payment_ref},
        reason=payload.reason,
        actor=actor,
    )
    db.commit()
    db.refresh(req)
    return serialize_mc(req)


@router.post("/maker-checker/{request_id}/decide", response_model=MakerCheckerOut)
def decide_maker_checker(
    request_id: int,
    payload: MakerCheckerDecisionRequest,
    actor: ActorContext = Depends(require_user_roles("lowe_admin", "super_admin", "sys_admin", "senior_underwriter", "finance")),
    db: Session = Depends(get_db),
):
    req = db.query(MakerCheckerRequest).filter(MakerCheckerRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Maker-checker request not found")
    decide_mc_request(db, req=req, approve=payload.approve, notes=payload.notes, actor=actor)
    db.commit()
    db.refresh(req)
    return serialize_mc(req)


@router.get("/audit", response_model=List[AuditEventOut])
def list_audit_events(
    object_type: Optional[str] = Query(default=None),
    action: Optional[str] = Query(default=None),
    limit: int = Query(default=150, le=500),
    _actor: ActorContext = Depends(
        require_user_roles("auditor", "lowe_admin", "super_admin", "sys_admin", "senior_underwriter", "finance", "underwriter", "claims_officer")
    ),
    db: Session = Depends(get_db),
):
    q = db.query(AuditEvent)
    if object_type:
        q = q.filter(AuditEvent.object_type == object_type)
    if action:
        q = q.filter(AuditEvent.action.ilike(f"%{action}%"))
    rows = q.order_by(AuditEvent.id.desc()).limit(limit).all()
    return [serialize_audit(e) for e in rows]


@router.get("/reports/summary")
def management_summary(_actor: ActorContext = Depends(get_current_actor), db: Session = Depends(get_db)):
    latest_q_id_sub = (
        db.query(Quote.shipment_id.label("shipment_id"), func.max(Quote.id).label("max_qid"))
        .group_by(Quote.shipment_id)
        .subquery()
    )
    latest_q_sub = (
        db.query(Quote.shipment_id.label("shipment_id"), Quote.total_premium_tzs.label("total_premium_tzs"))
        .join(latest_q_id_sub, Quote.id == latest_q_id_sub.c.max_qid)
        .subquery()
    )

    status_rows = (
        db.query(Shipment.status, func.count(Shipment.id))
        .group_by(Shipment.status)
        .all()
    )
    by_status = {status_val: int(cnt or 0) for status_val, cnt in status_rows}

    product_rows = (
        db.query(
            Shipment.product_code,
            func.count(Shipment.id),
            func.coalesce(func.sum(Shipment.declared_value_tzs), 0.0),
            func.coalesce(func.sum(latest_q_sub.c.total_premium_tzs), 0.0),
        )
        .outerjoin(latest_q_sub, Shipment.id == latest_q_sub.c.shipment_id)
        .group_by(Shipment.product_code)
        .all()
    )
    by_product: dict[str, dict] = {}
    shipment_count = 0
    total_declared = 0.0
    total_quoted_premium = 0.0
    for prod_code, cnt, dec_sum, prem_sum in product_rows:
        c_int = int(cnt or 0)
        d_val = float(dec_sum or 0.0)
        p_val = float(prem_sum or 0.0)
        shipment_count += c_int
        total_declared += d_val
        total_quoted_premium += p_val
        by_product[prod_code] = {
            "count": c_int,
            "declared_value_tzs": d_val,
            "quoted_premium_tzs": p_val,
        }

    pay_rows = (
        db.query(Payment.reconciliation_status, func.coalesce(func.sum(Payment.amount_tzs), 0.0))
        .group_by(Payment.reconciliation_status)
        .all()
    )
    pay_map = {st: float(amt or 0.0) for st, amt in pay_rows}
    reconciled_premium = pay_map.get("Reconciled", 0.0)
    pending_payment_total = pay_map.get("Pending", 0.0)

    active_policies = (
        db.query(func.count(PolicyCertificate.id))
        .filter(PolicyCertificate.status == "Active")
        .scalar()
        or 0
    )
    claims_count_val, claims_reserve_val = db.query(
        func.count(Claim.id), func.coalesce(func.sum(Claim.reserve_tzs), 0.0)
    ).one()
    pending_mc = (
        db.query(func.count(MakerCheckerRequest.id))
        .filter(MakerCheckerRequest.status == "Pending")
        .scalar()
        or 0
    )

    return {
        "shipment_count": shipment_count,
        "by_status": by_status,
        "by_product": by_product,
        "total_declared_value_tzs": round(total_declared, 2),
        "total_quoted_premium_tzs": round(total_quoted_premium, 2),
        "reconciled_premium_tzs": round(reconciled_premium, 2),
        "pending_payment_tzs": round(pending_payment_total, 2),
        "active_policies_count": int(active_policies),
        "claims_count": int(claims_count_val or 0),
        "claims_reserve_tzs": round(float(claims_reserve_val or 0.0), 2),
        "pending_maker_checker_count": int(pending_mc),
    }


@router.get("/reports/shipments.csv")
def export_shipments_csv(
    _actor: ActorContext = Depends(
        require_user_roles(
            "posta_admin",
            "lowe_admin",
            "super_admin",
            "sys_admin",
            "finance",
            "senior_underwriter",
            "auditor",
        )
    ),
    db: Session = Depends(get_db),
):
    shipments = (
        db.query(Shipment)
        .options(*shipment_eager_options())
        .order_by(Shipment.id.desc())
        .all()
    )
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(
        [
            "Insurance Reference",
            "POSTA Tracking ID",
            "Product Code",
            "Territory",
            "Shipment Type",
            "Commodity",
            "Sender",
            "Receiver",
            "Origin",
            "Destination",
            "Declared Value TZS",
            "Quoted Premium TZS",
            "Reconciled Premium TZS",
            "Risk Class",
            "Status",
            "Policy No",
            "Created At",
        ]
    )
    for s in shipments:
        q = s.quotes[0] if s.quotes else None
        dec = s.decisions[0] if s.decisions else None
        reconciled = sum(
            float(p.amount_tzs) for p in s.payments if p.reconciliation_status == "Reconciled"
        )
        writer.writerow(
            [
                sanitize_csv_cell(v)
                for v in [
                    s.insurance_ref,
                    s.posta_tracking_id,
                    s.product_code,
                    s.territory,
                    s.shipment_type,
                    s.commodity,
                    s.sender.full_name,
                    s.receiver.full_name,
                    s.origin,
                    s.destination,
                    f"{s.declared_value_tzs:.2f}",
                    f"{q.total_premium_tzs:.2f}" if q else "0.00",
                    f"{reconciled:.2f}",
                    dec.risk_class if dec else "",
                    s.status,
                    s.policy.policy_no if s.policy else "",
                    s.created_at.isoformat(),
                ]
            ]
        )

    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="lowe-shipment-register.csv"'},
    )


@router.post("/admin/reset-demo")
def reset_demo_data(
    actor: ActorContext = Depends(require_user_roles("super_admin", "sys_admin")),
    db: Session = Depends(get_db),
):
    """Pitch-mode helper: reset transactional demo data back to the clean 3 sample shipments."""
    if settings.is_production:
        raise HTTPException(status_code=404, detail="Resource not found.")
    if not settings.ENABLE_DEMO_QUICK_LOGIN:
        raise HTTPException(status_code=403, detail="Reset demo data is disabled outside demo/pitch mode.")

    db.query(ClaimDocument).delete()
    db.query(Claim).delete()
    db.query(DeliveryHandover).delete()
    db.query(ShipmentMedia).delete()
    db.query(ShipmentEvent).delete()
    db.query(PolicyCertificate).delete()
    db.query(Payment).delete()
    db.query(UnderwritingDecision).delete()
    db.query(Quote).delete()
    db.query(Shipment).delete()
    db.query(CustomerParty).delete()
    db.query(SequenceCounter).delete()
    db.query(MakerCheckerRequest).delete()
    db.commit()

    seed_database(db, include_sample_shipments=True)
    log_audit(
        db,
        action="DEMO_DATA_RESET",
        object_type="System",
        object_id="demo_reset",
        actor=actor,
        after={"status": "reseeded"},
    )
    db.commit()
    return {"status": "ok", "message": "Demo shipments, claims, payments and handovers reset to clean sample state."}
