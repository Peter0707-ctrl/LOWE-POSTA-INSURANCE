import logging
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.deps import ActorContext, get_current_actor, require_roles, require_user_roles
from app.db.database import get_db
from app.db.queries import payment_eager_options, policy_eager_options
from app.models.entities import Payment, PolicyCertificate, Shipment
from app.schemas.schemas import (
    CertificateIssueRequest,
    PaymentCreateRequest,
    PaymentOut,
    PaymentReconcileRequest,
    PolicyOut,
    PolicyVerificationOut,
)
from app.services.audit import log_audit
from app.services.certificate import issue_certificate, render_certificate_pdf_bytes
from app.services.payment import (
    get_payment_adapters,
    initiate_azampay_mno_checkout,
    verify_azampay_callback_signature,
)
from app.services.sequence import generate_payment_ref
from app.services.serializers import serialize_payment, serialize_policy, serialize_policy_verification

logger = logging.getLogger("lipcams.payments")


router = APIRouter(prefix="/api/v1", tags=["Payments & Policy Certificates"])


class AzamPayCheckoutRequest(BaseModel):
    shipment_id: int
    account_number: str = Field(..., min_length=9, max_length=20)
    provider: str = Field(default="Mpesa", pattern="^(Mpesa|TigoPesa|AirtelMoney|Halopesa|Azampesa)$")
    payer_name: str = Field(..., min_length=2, max_length=150)


@router.get("/payments/adapters")
def list_payment_adapters(_actor: ActorContext = Depends(get_current_actor)):
    return [
        {
            "code": a.code,
            "display_name": a.display_name,
            "mode": a.mode,
            "description": a.description,
        }
        for a in get_payment_adapters()
    ]


@router.post("/payments/azampay/initiate", status_code=201)
def initiate_azampay_payment(
    payload: AzamPayCheckoutRequest,
    actor: ActorContext = Depends(
        require_roles("finance", "posta_branch", "posta_admin", "lowe_ops", "lowe_admin", "super_admin", "sys_admin")
    ),
    db: Session = Depends(get_db),
):
    shipment = db.query(Shipment).filter(Shipment.id == payload.shipment_id).first()
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found.")
    if shipment.status in {"Declined", "Cancelled"}:
        raise HTTPException(status_code=400, detail="Payment cannot be initiated for this shipment.")

    amount_tzs = float(shipment.quotes[0].total_premium_tzs) if shipment.quotes else 0.0
    if amount_tzs <= 0:
        raise HTTPException(status_code=400, detail="Unable to determine payment amount.")

    pay_ref = generate_payment_ref(db)
    payment = Payment(
        payment_ref=pay_ref,
        shipment_id=shipment.id,
        payer_name=payload.payer_name.strip(),
        channel=f"Mobile Money ({payload.provider})",
        adapter_code="azampay",
        external_tx_id=pay_ref,
        amount_tzs=amount_tzs,
        currency="TZS",
        reconciliation_status="Pending",
        notes="Mobile payment requested",
    )
    db.add(payment)
    db.flush()

    result = initiate_azampay_mno_checkout(
        account_number=payload.account_number.strip(),
        amount_tzs=amount_tzs,
        external_id=pay_ref,
        provider=payload.provider,
    )
    if result.get("transaction_id"):
        payment.external_tx_id = result["transaction_id"]

    log_audit(
        db,
        action="PAYMENT_REQUESTED",
        object_type="Payment",
        object_id=payment.payment_ref,
        actor=actor,
        after={"channel": payment.channel, "amount_tzs": amount_tzs, "mode": result.get("mode")},
    )
    db.commit()
    return {
        "payment_ref": payment.payment_ref,
        "amount_tzs": amount_tzs,
        "currency": "TZS",
        "status": "Pending",
        "message": result.get("message", "Payment request recorded for confirmation."),
    }


@router.post("/payments/azampay/callback")
async def azampay_webhook_callback(
    request: Request,
    x_signature: Optional[str] = Header(default=None, alias="X-Signature"),
    db: Session = Depends(get_db),
):
    """Server-verified mobile money callback. Never leaks internal details."""
    raw = await request.body()
    if not verify_azampay_callback_signature(raw, x_signature):
        logger.warning("Rejected unverified payment callback from %s", request.client.host if request.client else "unknown")
        raise HTTPException(status_code=403, detail="Request not authorized.")

    try:
        body = await request.json()
    except Exception as exc:
        logger.warning("Malformed JSON in payment callback: %s", type(exc).__name__)
        raise HTTPException(status_code=400, detail="Invalid request.")

    external_id = str(body.get("utilityref") or body.get("externalId") or "").strip()
    tx_status = str(body.get("transactionstatus") or body.get("status") or "").strip().lower()
    if not external_id:
        raise HTTPException(status_code=400, detail="Invalid request.")

    payment = db.query(Payment).filter(Payment.payment_ref == external_id).with_for_update().first()
    if not payment:
        return {"status": "received"}

    if tx_status in {"success", "completed", "paid"} and payment.reconciliation_status == "Pending":
        payment.reconciliation_status = "Reconciled"
        payment.reconciled_at = datetime.now(timezone.utc)
        if body.get("transid"):
            payment.external_tx_id = str(body["transid"])[:80]
        payment.notes = (payment.notes + " | " if payment.notes else "") + "Auto-confirmed via payment gateway"
        log_audit(
            db,
            action="PAYMENT_AUTO_RECONCILED",
            object_type="Payment",
            object_id=payment.payment_ref,
            actor_username="payment_gateway",
            actor_role="system",
            after={"amount_tzs": payment.amount_tzs, "external_tx_id": payment.external_tx_id},
        )
        db.commit()

    return {"status": "received"}


@router.get("/payments", response_model=List[PaymentOut])
def list_payments(
    _actor: ActorContext = Depends(
        require_user_roles(
            "finance",
            "posta_admin",
            "lowe_ops",
            "underwriter",
            "senior_underwriter",
            "auditor",
            "lowe_admin",
            "super_admin",
            "sys_admin",
        )
    ),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Payment)
        .options(*payment_eager_options())
        .order_by(Payment.id.desc())
        .limit(250)
        .all()
    )
    return [serialize_payment(p) for p in rows]


@router.post("/payments", response_model=PaymentOut, status_code=201)
def record_payment(
    payload: PaymentCreateRequest,
    actor: ActorContext = Depends(
        require_roles("finance", "posta_branch", "posta_admin", "lowe_ops", "lowe_admin", "super_admin", "sys_admin")
    ),
    db: Session = Depends(get_db),
):
    shipment = None
    if payload.shipment_id:
        shipment = db.query(Shipment).filter(Shipment.id == payload.shipment_id).first()
    elif payload.insurance_ref:
        shipment = db.query(Shipment).filter(Shipment.insurance_ref == payload.insurance_ref).first()
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    if shipment.status in {"Declined", "Cancelled"}:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot record payment for a '{shipment.status}' shipment.",
        )

    payment = Payment(
        payment_ref=generate_payment_ref(db),
        shipment_id=shipment.id,
        payer_name=payload.payer_name.strip(),
        channel=payload.channel.strip(),
        adapter_code=payload.adapter_code,
        external_tx_id=payload.external_tx_id.strip(),
        amount_tzs=payload.amount_tzs,
        currency="TZS",
        reconciliation_status="Pending",
        notes=payload.notes,
    )
    db.add(payment)
    db.flush()

    log_audit(
        db,
        action="PAYMENT_RECORDED",
        object_type="Payment",
        object_id=payment.payment_ref,
        actor=actor,
        after={
            "shipment_ref": shipment.insurance_ref,
            "channel": payment.channel,
            "external_tx_id": payment.external_tx_id,
            "amount_tzs": payment.amount_tzs,
            "reconciliation_status": payment.reconciliation_status,
        },
    )
    db.commit()
    db.refresh(payment)
    return serialize_payment(payment)


@router.post("/payments/{payment_id}/reconcile", response_model=PaymentOut)
def reconcile_payment(
    payment_id: int,
    payload: PaymentReconcileRequest,
    actor: ActorContext = Depends(require_user_roles("finance", "lowe_admin", "super_admin", "sys_admin")),
    db: Session = Depends(get_db),
):
    payment = db.query(Payment).filter(Payment.id == payment_id).with_for_update().first()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found")
    if payment.reconciliation_status != "Pending":
        raise HTTPException(
            status_code=400,
            detail=f"Payment is already '{payment.reconciliation_status}'",
        )

    before = {"reconciliation_status": payment.reconciliation_status}
    payment.reconciliation_status = "Reconciled"
    payment.reconciled_by_id = actor.actor_id
    payment.reconciled_at = datetime.now(timezone.utc)
    if payload.notes:
        payment.notes = (payment.notes + " | " if payment.notes else "") + payload.notes

    log_audit(
        db,
        action="PAYMENT_RECONCILED",
        object_type="Payment",
        object_id=payment.payment_ref,
        actor=actor,
        before=before,
        after={
            "reconciliation_status": "Reconciled",
            "amount_tzs": payment.amount_tzs,
            "shipment_ref": payment.shipment.insurance_ref if payment.shipment else None,
        },
    )
    db.commit()
    db.refresh(payment)
    return serialize_payment(payment)


@router.post("/policies/issue/{shipment_id}", response_model=PolicyOut, status_code=201)
def issue_policy_certificate(
    shipment_id: int,
    payload: CertificateIssueRequest,
    actor: ActorContext = Depends(
        require_user_roles("finance", "underwriter", "senior_underwriter", "lowe_ops", "lowe_admin", "super_admin", "sys_admin")
    ),
    db: Session = Depends(get_db),
):
    shipment = db.query(Shipment).filter(Shipment.id == shipment_id).first()
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    policy = issue_certificate(
        db,
        shipment=shipment,
        actor=actor,
        cover_days=payload.cover_days,
        excess_terms=payload.excess_terms,
        insurer_name=payload.insurer_name,
    )
    db.commit()
    db.refresh(policy)
    return serialize_policy(policy)


@router.get("/policies", response_model=List[PolicyOut])
def list_policies(
    _actor: ActorContext = Depends(get_current_actor),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(PolicyCertificate)
        .options(*policy_eager_options())
        .order_by(PolicyCertificate.id.desc())
        .limit(250)
        .all()
    )
    return [serialize_policy(p) for p in rows]


@router.get("/policies/{policy_no}", response_model=PolicyVerificationOut)
def verify_policy_public(policy_no: str, db: Session = Depends(get_db)):
    """Spec Section 7 & 10: Verify policy status without exposing unnecessary personal data."""
    policy = db.query(PolicyCertificate).filter(PolicyCertificate.policy_no == policy_no.strip().upper()).first()
    if not policy:
        raise HTTPException(status_code=404, detail="Policy certificate not found")
    return serialize_policy_verification(policy)


@router.get("/policies/{policy_no}/detail", response_model=PolicyOut)
def get_policy_detail(
    policy_no: str,
    _actor: ActorContext = Depends(get_current_actor),
    db: Session = Depends(get_db),
):
    policy = db.query(PolicyCertificate).filter(PolicyCertificate.policy_no == policy_no.strip().upper()).first()
    if not policy:
        raise HTTPException(status_code=404, detail="Policy certificate not found")
    return serialize_policy(policy)


@router.get("/policies/{policy_no}/pdf")
def download_policy_pdf(
    policy_no: str,
    _actor: ActorContext = Depends(get_current_actor),
    db: Session = Depends(get_db),
):
    policy = db.query(PolicyCertificate).filter(PolicyCertificate.policy_no == policy_no.strip().upper()).first()
    if not policy:
        raise HTTPException(status_code=404, detail="Policy certificate not found")
    pdf_bytes = render_certificate_pdf_bytes(policy, policy.shipment)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{policy.policy_no}.pdf"'},
    )
