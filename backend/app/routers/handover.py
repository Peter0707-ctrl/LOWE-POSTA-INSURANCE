import hmac
import io
import secrets
from datetime import datetime, timedelta, timezone
from typing import List, Optional

import qrcode
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import ActorContext, require_roles
from app.db.database import get_db
from app.models.entities import DeliveryHandover, Shipment, ShipmentEvent
from app.services.audit import log_audit
from app.services.certificate import mask_name
from app.services.handover_service import (
    as_utc as _as_utc,
    persist_handover_outcome,
    resolve_eservice_base as _resolve_eservice_base,
    resolve_handover_base as _resolve_handover_base,
    validate_handover_photos,
)
from app.services.notifications import queue_notification
from app.services.underwriting import get_plan

router = APIRouter(prefix="/api/v1", tags=["Delivery Handover & e-Service"])


class HandoverGenerateRequest(BaseModel):
    ttl_minutes: int = Field(default=30, ge=1, le=180)


@router.post("/shipments/{shipment_id}/mark-handed-over", status_code=201)
def mark_parcel_handed_over(
    shipment_id: int,
    request: Request,
    actor: ActorContext = Depends(
        require_roles("posta_branch", "posta_admin", "lowe_ops", "super_admin", "sys_admin")
    ),
    db: Session = Depends(get_db),
):
    """Mark parcel/letter as handed over to the customer and immediately send SMS with e-Service claim/verify link."""
    shipment = db.query(Shipment).filter(Shipment.id == shipment_id).first()
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    if shipment.delivery_status in {"DELIVERED_OK", "DELIVERY_DISPUTED"}:
        raise HTTPException(
            status_code=400,
            detail="This shipment has already been verified and finalized.",
        )

    now = datetime.now(timezone.utc)
    # Supersede older active codes so only the newly sent SMS link is valid
    for prev in shipment.handovers:
        if prev.status == "ACTIVE":
            prev.status = "SUPERSEDED"

    token = secrets.token_urlsafe(20)
    otp_code = f"{secrets.randbelow(900000) + 100000}"
    ttl_hours = settings.CLAIM_VERIFY_LINK_TTL_HOURS
    expires_at = now + timedelta(hours=ttl_hours)

    handover = DeliveryHandover(
        shipment_id=shipment.id,
        token=token,
        otp_code=otp_code,
        expires_at=expires_at,
        status="ACTIVE",
        handover_mode="SMS_CLAIM_LINK",
        created_by_id=actor.actor_id,
    )
    db.add(handover)
    shipment.delivery_status = "HANDED_OVER"

    eservice_link = f"{_resolve_eservice_base(request)}/{token}"
    recipient_phone = shipment.receiver.phone or shipment.sender.phone
    recipient_name = shipment.receiver.full_name

    db.add(
        ShipmentEvent(
            shipment_id=shipment.id,
            event_type="PARCEL_HANDED_OVER",
            location=shipment.destination,
            notes="Handed over to recipient at POSTA counter; SMS verification & claim link dispatched.",
            source=actor.role,
            event_timestamp=now,
        )
    )
    queue_notification(
        db,
        shipment_id=shipment.id,
        recipient_phone=recipient_phone,
        recipient_name=recipient_name,
        event_type="HANDOVER_CLAIM_LINK_SMS",
        message_body=(
            f"POSTA x LOWE e-Service: Your shipment {shipment.posta_tracking_id} has been handed over. "
            f"Please verify receipt or report any issue within {ttl_hours} hours using link: "
            f"{eservice_link} | Code: {otp_code}"
        ),
    )
    log_audit(
        db,
        action="PARCEL_HANDED_OVER_SMS_SENT",
        object_type="Shipment",
        object_id=shipment.insurance_ref,
        actor=actor,
        after={
            "delivery_status": "HANDED_OVER",
            "expires_at": expires_at.isoformat(),
            "recipient_phone": recipient_phone,
            "link_prefix": token[:8],
        },
    )
    db.commit()
    db.refresh(handover)

    return {
        "id": handover.id,
        "shipment_id": shipment.id,
        "insurance_ref": shipment.insurance_ref,
        "posta_tracking_id": shipment.posta_tracking_id,
        "delivery_status": shipment.delivery_status,
        "token": handover.token,
        "otp_code": handover.otp_code,
        "status": handover.status,
        "expires_at": handover.expires_at,
        "eservice_url": eservice_link,
        "handover_url": eservice_link,
        "qr_image_url": f"/api/v1/handover/{handover.token}/qr.png",
        "sms_sent_to": recipient_phone,
    }


@router.get("/e-service/lookup/{code}")
def eservice_lookup_shipment(code: str, db: Session = Depends(get_db)):
    """Public e-Service lookup by SMS claim token, POSTA tracking ID, or insurance ref (data-minimized)."""
    raw_code = code.strip()
    if len(raw_code) < 3:
        raise HTTPException(status_code=400, detail="Please enter a valid reference or link code.")

    handover = db.query(DeliveryHandover).filter(DeliveryHandover.token == raw_code).first()
    if handover:
        return get_public_handover_info(raw_code, db)

    code_up = raw_code.upper()
    s = (
        db.query(Shipment)
        .filter((Shipment.posta_tracking_id == code_up) | (Shipment.insurance_ref == code_up))
        .first()
    )
    if not s:
        raise HTTPException(status_code=404, detail="We could not find a matching shipment.")

    active_ho = next((h for h in s.handovers if h.status == "ACTIVE"), None)
    if active_ho:
        return get_public_handover_info(active_ho.token, db)
    return get_public_handover_by_tracking(s.posta_tracking_id, db)


@router.post("/shipments/{shipment_id}/handover/generate", status_code=201)
def generate_delivery_handover(
    shipment_id: int,
    payload: HandoverGenerateRequest,
    actor: ActorContext = Depends(
        require_roles("posta_branch", "posta_admin", "lowe_ops", "super_admin", "sys_admin")
    ),
    db: Session = Depends(get_db),
):
    shipment = db.query(Shipment).filter(Shipment.id == shipment_id).first()
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    if shipment.delivery_status in {"DELIVERED_OK", "DELIVERY_DISPUTED"}:
        raise HTTPException(
            status_code=400,
            detail=f"Delivery handover already completed ({shipment.delivery_status}).",
        )

    now = datetime.now(timezone.utc)

    # Supersede any prior active handover codes for this shipment
    for prev in shipment.handovers:
        if prev.status == "ACTIVE":
            prev.status = "SUPERSEDED"

    token = secrets.token_urlsafe(18)
    otp_code = f"{secrets.randbelow(900000) + 100000}"
    expires_at = now + timedelta(minutes=payload.ttl_minutes or settings.HANDOVER_OTP_TTL_MINUTES)

    handover = DeliveryHandover(
        shipment_id=shipment.id,
        token=token,
        otp_code=otp_code,
        expires_at=expires_at,
        status="ACTIVE",
        created_by_id=actor.actor_id,
    )
    db.add(handover)

    if shipment.delivery_status in {"BOOKED", "DISPATCHED", "IN_TRANSIT"}:
        shipment.delivery_status = "ARRIVED_BRANCH"
        db.add(
            ShipmentEvent(
                shipment_id=shipment.id,
                event_type="ARRIVED_READY_FOR_HANDOVER",
                location=shipment.destination,
                notes="Parcel arrived at POSTA counter; expiring QR/OTP handover generated for customer inspection.",
                source=actor.role,
                event_timestamp=now,
            )
        )

    log_audit(
        db,
        action="DELIVERY_HANDOVER_GENERATED",
        object_type="Shipment",
        object_id=shipment.insurance_ref,
        actor=actor,
        after={"handover_token_prefix": token[:8], "expires_at": expires_at.isoformat()},
    )
    queue_notification(
        db,
        shipment_id=shipment.id,
        recipient_phone=shipment.receiver.phone,
        recipient_name=shipment.receiver.full_name,
        event_type="PICKUP_OTP_SENT",
        message_body=(
            f"POSTA x LOWE: Your parcel {shipment.posta_tracking_id} is ready at {shipment.destination}. "
            f"Your 1-time Pickup OTP is {otp_code} (valid {payload.ttl_minutes} min). "
            f"Inspect at counter & scan parcel QR (or give OTP + ID to POSTA clerk)."
        ),
    )
    db.commit()
    db.refresh(handover)

    return {
        "id": handover.id,
        "shipment_id": shipment.id,
        "insurance_ref": shipment.insurance_ref,
        "posta_tracking_id": shipment.posta_tracking_id,
        "token": handover.token,
        "otp_code": handover.otp_code,
        "status": handover.status,
        "expires_at": handover.expires_at,
        "handover_url": f"{settings.PUBLIC_HANDOVER_BASE_URL}/{handover.token}",
        "qr_image_url": f"/api/v1/handover/{handover.token}/qr.png",
    }


@router.get("/handover/{token}/qr.png")
def get_handover_qr_png(token: str, request: Request, db: Session = Depends(get_db)):
    handover = db.query(DeliveryHandover).filter(DeliveryHandover.token == token).first()
    if not handover:
        raise HTTPException(status_code=404, detail="Handover QR not found")

    url = f"{_resolve_handover_base(request)}/{handover.token}"
    qr = qrcode.QRCode(box_size=8, border=2)
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#183B56", back_color="white")
    buf = io.BytesIO()
    img.save(buf)
    return Response(content=buf.getvalue(), media_type="image/png")


@router.get("/handover/track/{tracking_id}")
def get_public_handover_by_tracking(tracking_id: str, db: Session = Depends(get_db)):
    """Public endpoint when customer scans the permanent QR sticker attached to the physical parcel/cargo."""
    s = db.query(Shipment).filter(Shipment.posta_tracking_id.ilike(tracking_id.strip())).first()
    if not s:
        raise HTTPException(status_code=404, detail=f"No insured parcel found for tracking '{tracking_id}'")

    latest = s.handovers[0] if s.handovers else None
    if latest:
        return get_public_handover_info(latest.token, db)

    plan = get_plan(s.plan_code)
    dispatch_photos = [
        {
            "id": m.id,
            "stage": m.stage,
            "filename": m.filename,
            "url": f"/api/v1/media/{Path(m.stored_path).name}",
            "caption": m.caption,
            "uploaded_at": m.uploaded_at,
        }
        for m in s.media
    ]
    return {
        "token": "",
        "status": "AWAITING_PICKUP_CODE",
        "expired": False,
        "expires_at": None,
        "posta_tracking_id": s.posta_tracking_id,
        "insurance_ref": s.insurance_ref,
        "product_code": s.product_code,
        "plan_code": plan["code"],
        "plan_name_en": plan["name_en"],
        "plan_name_sw": plan["name_sw"],
        "origin": s.origin,
        "destination": s.destination,
        "commodity": s.commodity,
        "weight_kg": s.weight_kg,
        "receiver_masked": mask_name(s.receiver.full_name),
        "policy_no": s.policy.policy_no if s.policy else None,
        "policy_status": s.policy.status if s.policy else "Pending",
        "delivery_status": s.delivery_status,
        "claim_no": None,
        "confirmed_at": None,
        "receiver_name_signed": None,
        "photos": dispatch_photos,
    }


@router.get("/handover/{token}")
def get_public_handover_info(token: str, db: Session = Depends(get_db)):
    """Public mobile-friendly inspection payload when customer scans QR at POSTA counter."""
    handover = (
        db.query(DeliveryHandover)
        .filter(DeliveryHandover.token == token)
        .with_for_update()
        .first()
    )
    if not handover:
        raise HTTPException(status_code=404, detail="Invalid delivery handover link")

    now = datetime.now(timezone.utc)
    expired = _as_utc(handover.expires_at) < now
    if expired and handover.status == "ACTIVE":
        handover.status = "EXPIRED"
        db.commit()

    s = handover.shipment
    plan = get_plan(s.plan_code)
    dispatch_photos = [
        {
            "id": m.id,
            "stage": m.stage,
            "filename": m.filename,
            "url": f"/api/v1/media/{Path(m.stored_path).name}",
            "caption": m.caption,
            "uploaded_at": m.uploaded_at,
        }
        for m in s.media
    ]

    return {
        "token": handover.token,
        "status": handover.status,
        "expired": expired,
        "expires_at": handover.expires_at,
        "posta_tracking_id": s.posta_tracking_id,
        "insurance_ref": s.insurance_ref,
        "product_code": s.product_code,
        "plan_code": plan["code"],
        "plan_name_en": plan["name_en"],
        "plan_name_sw": plan["name_sw"],
        "origin": s.origin,
        "destination": s.destination,
        "commodity": s.commodity,
        "weight_kg": s.weight_kg,
        "receiver_masked": mask_name(s.receiver.full_name),
        "policy_no": s.policy.policy_no if s.policy else None,
        "policy_status": s.policy.status if s.policy else "Pending",
        "delivery_status": s.delivery_status,
        "claim_no": handover.claim_no,
        "confirmed_at": handover.confirmed_at,
        "receiver_name_signed": handover.receiver_name_signed,
        "photos": dispatch_photos,
    }


@router.post("/handover/{token}/confirm")
async def confirm_customer_handover(
    token: str,
    request: Request,
    otp_code: str = Form(...),
    condition: str = Form(...),  # GOOD | ISSUE
    receiver_name: str = Form(...),
    loss_type: Optional[str] = Form(default="Damaged"),
    notes: Optional[str] = Form(default=None),
    website_hp: Optional[str] = Form(default=None),
    photos: List[UploadFile] = File(default=[]),
    db: Session = Depends(get_db),
):
    """Customer scans QR on phone, enters 6-digit OTP, and either approves Good Condition or files Photo-Backed Issue."""
    if website_hp and website_hp.strip():
        log_audit(
            db,
            action="BOT_HONEYPOT_TRIGGERED",
            object_type="DeliveryHandover",
            object_id=token[:12],
            actor_username="bot_blocked",
            actor_role="anonymous",
        )
        db.commit()
        raise HTTPException(status_code=403, detail="Automated bot submission blocked.")

    handover = (
        db.query(DeliveryHandover)
        .filter(DeliveryHandover.token == token)
        .with_for_update()
        .first()
    )
    if not handover:
        raise HTTPException(status_code=404, detail="Invalid handover link")

    now = datetime.now(timezone.utc)
    if handover.status != "ACTIVE":
        raise HTTPException(
            status_code=400,
            detail="This verification link is no longer active. Please ask POSTA counter staff for a new verification code.",
        )

    if _as_utc(handover.expires_at) < now:
        handover.status = "EXPIRED"
        db.commit()
        raise HTTPException(
            status_code=400,
            detail="This verification code has expired. Please ask the POSTA counter officer to generate a fresh QR/code.",
        )

    if not hmac.compare_digest(otp_code.strip(), str(handover.otp_code or "")):
        handover.failed_attempts += 1
        if handover.failed_attempts >= settings.MAX_OTP_ATTEMPTS:
            handover.status = "OTP_LOCKED"
            log_audit(
                db,
                action="HANDOVER_OTP_LOCKED",
                object_type="DeliveryHandover",
                object_id=token[:12],
                actor_username="anonymous",
                actor_role="customer",
                after={"failed_attempts": handover.failed_attempts},
            )
            db.commit()
            raise HTTPException(
                status_code=429,
                detail="Pickup code locked after too many incorrect attempts. Ask the POSTA officer to generate a fresh code.",
            )
        db.commit()
        raise HTTPException(status_code=400, detail="Incorrect 6-digit verification code.")

    cond = condition.strip().upper()
    if cond not in {"GOOD", "ISSUE"}:
        raise HTTPException(status_code=400, detail="Condition must be GOOD or ISSUE")
    if len(receiver_name.strip()) < 2 or len(receiver_name.strip()) > 150:
        raise HTTPException(status_code=400, detail="Please enter a valid receiver name.")
    if notes and len(notes) > 2000:
        raise HTTPException(status_code=400, detail="Notes must be under 2,000 characters.")

    shipment = handover.shipment
    valid_photos = await validate_handover_photos(
        photos,
        cond,
        "At least one photo of the damaged/missing parcel is required before leaving POSTA.",
    )

    claim_no, photos_saved = persist_handover_outcome(
        db,
        shipment=shipment,
        handover=handover,
        cond=cond,
        signed_name=receiver_name.strip(),
        loss_type=loss_type,
        notes=notes,
        valid_photos=valid_photos,
        now=now,
        client_ip=request.client.host if request.client else None,
        assisted=False,
    )
    db.commit()
    return {
        "status": handover.status,
        "delivery_status": shipment.delivery_status,
        "confirmed_at": handover.confirmed_at,
        "claim_no": claim_no,
        "photos_saved": photos_saved,
    }


@router.post("/shipments/{shipment_id}/handover/assisted")
async def assisted_counter_handover(
    shipment_id: int,
    request: Request,
    otp_code: str = Form(...),
    condition: str = Form(...),  # GOOD | ISSUE
    receiver_name: str = Form(...),
    receiver_id_number: str = Form(...),
    loss_type: Optional[str] = Form(default="Damaged"),
    notes: Optional[str] = Form(default=None),
    photos: List[UploadFile] = File(default=[]),
    actor: ActorContext = Depends(
        require_roles("posta_branch", "posta_admin", "lowe_ops", "super_admin", "sys_admin")
    ),
    db: Session = Depends(get_db),
):
    """POSTA Officer Assisted Handover for customers without a smartphone (uses active expiring OTP + customer ID)."""
    shipment = db.query(Shipment).filter(Shipment.id == shipment_id).first()
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    handover = (
        db.query(DeliveryHandover)
        .filter(DeliveryHandover.shipment_id == shipment.id, DeliveryHandover.status == "ACTIVE")
        .order_by(DeliveryHandover.id.desc())
        .with_for_update()
        .first()
    )
    if not handover:
        raise HTTPException(
            status_code=400,
            detail="No active pickup OTP code found for this parcel. Generate a fresh Pickup Code first.",
        )

    now = datetime.now(timezone.utc)
    if _as_utc(handover.expires_at) < now:
        handover.status = "EXPIRED"
        db.commit()
        raise HTTPException(status_code=400, detail="Pickup OTP code has expired. Generate a fresh code.")

    if not hmac.compare_digest(otp_code.strip(), str(handover.otp_code or "")):
        handover.failed_attempts += 1
        if handover.failed_attempts >= settings.MAX_OTP_ATTEMPTS:
            handover.status = "OTP_LOCKED"
            db.commit()
            raise HTTPException(
                status_code=429,
                detail="Pickup code locked after too many incorrect attempts. Generate a fresh code.",
            )
        db.commit()
        raise HTTPException(status_code=400, detail="Incorrect 6-digit pickup verification code.")

    cond = condition.strip().upper()
    if cond not in {"GOOD", "ISSUE"}:
        raise HTTPException(status_code=400, detail="Condition must be GOOD or ISSUE")

    valid_photos = await validate_handover_photos(
        photos,
        cond,
        "At least one photo of the damaged/missing parcel must be uploaded at the POSTA counter.",
    )
    officer_name = actor.user.full_name if actor.user else actor.username
    claim_no, photos_saved = persist_handover_outcome(
        db,
        shipment=shipment,
        handover=handover,
        cond=cond,
        signed_name=receiver_name.strip(),
        loss_type=loss_type,
        notes=notes,
        valid_photos=valid_photos,
        now=now,
        client_ip=request.client.host if request.client else None,
        assisted=True,
        officer_name=officer_name,
        receiver_id_number=receiver_id_number,
        actor=actor,
    )
    db.commit()
    return {
        "status": handover.status,
        "handover_mode": handover.handover_mode,
        "delivery_status": shipment.delivery_status,
        "confirmed_at": handover.confirmed_at,
        "claim_no": claim_no,
        "photos_saved": photos_saved,
    }
