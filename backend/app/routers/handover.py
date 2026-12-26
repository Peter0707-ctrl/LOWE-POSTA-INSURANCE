import hmac
import io
import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import List, Optional

import qrcode
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas
from sqlalchemy.orm import Session

from app.core.config import MEDIA_DIR, UPLOADS_DIR, settings
from app.core.deps import ActorContext, require_roles
from app.core.file_validation import read_upload_limited, validate_image_upload
from app.db.database import get_db
from app.models.entities import (
    Claim,
    ClaimDocument,
    DeliveryHandover,
    Shipment,
    ShipmentEvent,
    ShipmentMedia,
)
from app.services.audit import log_audit
from app.services.certificate import mask_name
from app.services.notifications import queue_notification
from app.services.sequence import generate_claim_no
from app.services.underwriting import COVERAGE_PLANS, get_plan


router = APIRouter(prefix="/api/v1", tags=["Coverage Plans, Media & Delivery Handover"])

ALLOWED_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}


def _safe_filename(name: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9._-]", "_", Path(name or "photo.jpg").name)
    return cleaned[:100] or "photo.jpg"


def _build_media_filename(shipment_id: int, stage_label: str, safe_name: str) -> str:
    return f"ship_{shipment_id}_{stage_label.lower()}_{secrets.token_hex(12)}_{safe_name}"


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


class TransitStatusRequest(BaseModel):
    delivery_status: str = Field(..., pattern="^(BOOKED|DISPATCHED|IN_TRANSIT|ARRIVED_BRANCH)$")
    location: Optional[str] = None
    notes: Optional[str] = None


class HandoverGenerateRequest(BaseModel):
    ttl_minutes: int = Field(default=30, ge=1, le=180)


@router.get("/plans")
def list_coverage_plans():
    return {
        "contract_version": settings.DEFAULT_CONTRACT_VERSION,
        "plans": list(COVERAGE_PLANS.values()),
    }


@router.post("/shipments/{shipment_id}/media", status_code=201)
async def upload_shipment_media(
    shipment_id: int,
    file: UploadFile = File(...),
    stage: str = Form(default="DISPATCH"),
    caption: Optional[str] = Form(default=None),
    actor: ActorContext = Depends(
        require_roles(
            "posta_branch",
            "posta_admin",
            "lowe_ops",
            "underwriter",
            "senior_underwriter",
            "claims_officer",
            "lowe_admin",
            "super_admin",
            "sys_admin",
        )
    ),
    db: Session = Depends(get_db),
):
    shipment = db.query(Shipment).filter(Shipment.id == shipment_id).first()
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    stage_clean = stage.strip().upper()
    if stage_clean not in {"DISPATCH", "TRANSIT", "DELIVERY_OK", "DELIVERY_DISPUTE"}:
        raise HTTPException(status_code=400, detail="Invalid media stage")

    content = await read_upload_limited(file, max_bytes=8 * 1024 * 1024)
    ext = validate_image_upload(file.filename or "", content, max_bytes=8 * 1024 * 1024)

    safe_name = _safe_filename(file.filename or f"parcel{ext}")
    stored_name = _build_media_filename(shipment.id, stage_clean, safe_name)
    dest = MEDIA_DIR / stored_name
    dest.write_bytes(content)

    media = ShipmentMedia(
        shipment_id=shipment.id,
        stage=stage_clean,
        filename=safe_name,
        stored_path=str(dest),
        content_type=file.content_type or "image/jpeg",
        size_bytes=len(content),
        caption=caption,
        uploaded_by_name=actor.user.full_name if actor.user else actor.username,
    )
    db.add(media)
    db.flush()

    log_audit(
        db,
        action="SHIPMENT_PHOTO_UPLOADED",
        object_type="Shipment",
        object_id=shipment.insurance_ref,
        actor=actor,
        after={"stage": stage_clean, "filename": safe_name, "media_id": media.id},
    )
    db.commit()
    db.refresh(media)
    return {
        "id": media.id,
        "stage": media.stage,
        "filename": media.filename,
        "url": f"/api/v1/media/{stored_name}",
        "caption": media.caption,
        "uploaded_by_name": media.uploaded_by_name,
        "uploaded_at": media.uploaded_at,
    }


@router.get("/media/{filename}")
def serve_shipment_media(filename: str):
    media_root = MEDIA_DIR.resolve()
    safe = Path(filename).name
    path = (MEDIA_DIR / safe).resolve()
    if media_root not in path.parents or not path.exists() or not path.is_file():
        raise HTTPException(status_code=404, detail="Media file not found")
    if path.suffix.lower() not in ALLOWED_IMAGE_EXTS:
        raise HTTPException(status_code=404, detail="Media file not found")
    return FileResponse(
        path,
        headers={
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "sandbox",
            "Cache-Control": "no-store, private",
        },
    )


@router.post("/shipments/{shipment_id}/transit-status")
def update_transit_status(
    shipment_id: int,
    payload: TransitStatusRequest,
    actor: ActorContext = Depends(
        require_roles("posta_branch", "posta_admin", "posta_api", "lowe_ops", "super_admin", "sys_admin")
    ),
    db: Session = Depends(get_db),
):
    shipment = db.query(Shipment).filter(Shipment.id == shipment_id).first()
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    if shipment.delivery_status in {"DELIVERED_OK", "DELIVERY_DISPUTED"}:
        raise HTTPException(
            status_code=400,
            detail=f"Shipment delivery is already finalized as '{shipment.delivery_status}'.",
        )

    before = shipment.delivery_status
    shipment.delivery_status = payload.delivery_status
    now = datetime.now(timezone.utc)

    db.add(
        ShipmentEvent(
            shipment_id=shipment.id,
            event_type=payload.delivery_status,
            location=payload.location or shipment.destination,
            notes=payload.notes or f"Transit milestone updated to {payload.delivery_status}",
            source=actor.role,
            event_timestamp=now,
        )
    )
    log_audit(
        db,
        action="TRANSIT_STATUS_UPDATED",
        object_type="Shipment",
        object_id=shipment.insurance_ref,
        actor=actor,
        before={"delivery_status": before},
        after={"delivery_status": payload.delivery_status, "location": payload.location},
    )
    db.commit()
    return {"shipment_id": shipment.id, "delivery_status": shipment.delivery_status}


def _resolve_eservice_base(request: Request) -> str:
    """Resolve customer-reachable e-Service verification/claim link base URL.
    In production, NEVER trust client-controlled Origin/Referer/X-Forwarded-Host (prevents SMS phishing poisoning).
    """
    if settings.is_production:
        return settings.PUBLIC_ESERVICE_BASE_URL
    from urllib.parse import urlparse

    for hdr in ("origin", "referer"):
        val = request.headers.get(hdr)
        if val:
            parsed = urlparse(val)
            if parsed.scheme and parsed.netloc:
                return f"{parsed.scheme}://{parsed.netloc}/e-service"

    xf_host = request.headers.get("x-forwarded-host")
    if xf_host:
        xf_proto = request.headers.get("x-forwarded-proto") or "https"
        return f"{xf_proto}://{xf_host}/e-service"

    return settings.PUBLIC_ESERVICE_BASE_URL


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


def _resolve_handover_base(request: Request) -> str:
    """Resolve phone-reachable handover base URL.
    In production, NEVER trust client-controlled Origin/Referer/X-Forwarded-Host (prevents QR phishing poisoning).
    """
    if settings.is_production:
        return settings.PUBLIC_HANDOVER_BASE_URL
    from urllib.parse import urlparse

    for hdr in ("origin", "referer"):
        val = request.headers.get(hdr)
        if val:
            parsed = urlparse(val)
            if parsed.scheme and parsed.netloc:
                return f"{parsed.scheme}://{parsed.netloc}/handover"

    xf_host = request.headers.get("x-forwarded-host")
    if xf_host:
        xf_proto = request.headers.get("x-forwarded-proto") or "http"
        return f"{xf_proto}://{xf_host}/handover"

    return settings.PUBLIC_HANDOVER_BASE_URL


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


@router.get("/shipments/{shipment_id}/label.pdf")
def download_parcel_sticker_label(
    shipment_id: int,
    request: Request,
    _actor: ActorContext = Depends(
        require_roles(
            "posta_branch",
            "posta_admin",
            "lowe_ops",
            "underwriter",
            "senior_underwriter",
            "finance",
            "lowe_admin",
            "super_admin",
            "sys_admin",
        )
    ),
    db: Session = Depends(get_db),
):
    """Printable 105x148mm (A6) Insured Parcel/Cargo Label with permanent scannable handover QR."""
    s = db.query(Shipment).filter(Shipment.id == shipment_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Shipment not found")

    w, h = 105 * mm, 148 * mm
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=(w, h))

    primary = colors.HexColor("#183B56")
    secondary = colors.HexColor("#246B9E")
    bg = colors.HexColor("#F3F5F7")
    ink = colors.HexColor("#102A43")
    muted = colors.HexColor("#52667A")

    # Outer label frame
    c.setStrokeColor(primary)
    c.setLineWidth(1.6)
    c.rect(5 * mm, 5 * mm, w - 10 * mm, h - 10 * mm)

    # Top header band
    c.setFillColor(primary)
    c.rect(5 * mm, h - 22 * mm, w - 10 * mm, 17 * mm, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(9 * mm, h - 13 * mm, "POSTA x LOWE INSURED PARCEL LABEL")
    c.setFont("Helvetica", 7.5)
    c.drawString(9 * mm, h - 18.5 * mm, f"PRODUCT: {s.product_code}  |  PLAN: {s.plan_code}  |  {s.territory.upper()} {s.shipment_type.upper()}")

    # Tracking block
    c.setFillColor(bg)
    c.rect(8 * mm, h - 38 * mm, w - 16 * mm, 13 * mm, fill=1, stroke=0)
    c.setFillColor(muted)
    c.setFont("Helvetica-Bold", 6.5)
    c.drawString(11 * mm, h - 29 * mm, "POSTA TRACKING NUMBER")
    c.setFillColor(primary)
    c.setFont("Helvetica-Bold", 13)
    c.drawString(11 * mm, h - 35.5 * mm, s.posta_tracking_id)

    # Fragile warning pill if fragile
    if s.commodity == "Fragile goods" or s.product_code == "FCG" or s.plan_code == "FRAGILE_SHIELD":
        c.setFillColor(secondary)
        c.roundRect(w - 37 * mm, h - 35.5 * mm, 26 * mm, 7 * mm, 2, fill=1, stroke=0)
        c.setFillColor(colors.white)
        c.setFont("Helvetica-Bold", 7.5)
        c.drawCentredString(w - 24 * mm, h - 33.2 * mm, "FRAGILE")

    # Details
    y = h - 45 * mm
    lines = [
        ("INSURANCE REF", s.insurance_ref),
        ("POLICY NO", s.policy.policy_no if s.policy else "PENDING ISSUANCE"),
        ("ROUTE", f"{s.origin} -> {s.destination}"),
        ("SENDER", s.sender.full_name),
        ("RECEIVER", f"{s.receiver.full_name} ({s.receiver.phone or 'N/A'})"),
        ("COMMODITY / WT", f"{s.commodity} | {s.weight_kg:.2f} kg"),
    ]
    for lbl, val in lines:
        c.setFillColor(muted)
        c.setFont("Helvetica-Bold", 6.5)
        c.drawString(9 * mm, y, lbl)
        c.setFillColor(ink)
        c.setFont("Helvetica", 8)
        c.drawString(34 * mm, y, str(val)[:42])
        y -= 6.5 * mm

    # Permanent Parcel QR Code pointing to /handover/track/{tracking_id}
    parcel_qr_url = f"{_resolve_handover_base(request)}/track/{s.posta_tracking_id}"
    qr = qrcode.QRCode(box_size=6, border=1)
    qr.add_data(parcel_qr_url)
    qr.make(fit=True)
    qr_img = qr.make_image(fill_color="#183B56", back_color="white")
    qr_buf = io.BytesIO()
    qr_img.save(qr_buf)
    qr_buf.seek(0)

    c.setFillColor(bg)
    c.roundRect(8 * mm, 12 * mm, w - 16 * mm, 42 * mm, 3, fill=1, stroke=0)
    c.drawImage(ImageReader(qr_buf), 11 * mm, 15 * mm, width=36 * mm, height=36 * mm)

    c.setFillColor(primary)
    c.setFont("Helvetica-Bold", 8.5)
    c.drawString(50 * mm, 45 * mm, "SCAN AT POSTA PICKUP")
    c.setFillColor(ink)
    c.setFont("Helvetica", 7)
    c.drawString(50 * mm, 39 * mm, "1. Inspect parcel before leaving")
    c.drawString(50 * mm, 34 * mm, "2. Scan QR with smartphone")
    c.drawString(50 * mm, 29 * mm, "3. Enter 6-digit POSTA OTP")
    c.drawString(50 * mm, 24 * mm, "4. Approve OR photo-claim")
    c.setFillColor(muted)
    c.setFont("Helvetica", 6.2)
    c.drawString(50 * mm, 17 * mm, "No smartphone? POSTA clerk")
    c.drawString(50 * mm, 13.5 * mm, "completes Assisted Handover.")

    c.setFillColor(muted)
    c.setFont("Helvetica", 6)
    c.drawCentredString(w / 2, 7.5 * mm, "LÖWE  |  Attach visibly on outer parcel / cargo packaging")

    c.showPage()
    c.save()
    return Response(
        content=buf.getvalue(),
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="LABEL-{s.posta_tracking_id}.pdf"'},
    )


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
    handover = db.query(DeliveryHandover).filter(DeliveryHandover.token == token).first()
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

    handover = db.query(DeliveryHandover).filter(DeliveryHandover.token == token).first()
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
    if len(photos) > 5:
        raise HTTPException(status_code=400, detail="A maximum of 5 photos may be uploaded per submission.")
    valid_photos: list[tuple[str, str, bytes]] = []
    for f in photos:
        if not f.filename:
            continue
        raw = await read_upload_limited(f, max_bytes=8 * 1024 * 1024)
        validate_image_upload(f.filename, raw, max_bytes=8 * 1024 * 1024)
        valid_photos.append((_safe_filename(f.filename), f.content_type or "image/jpeg", raw))

    if cond == "ISSUE" and len(valid_photos) == 0:
        raise HTTPException(
            status_code=400,
            detail="At least one photo of the damaged/missing parcel is required before leaving POSTA.",
        )

    client_ip = request.client.host if request.client else None
    signed_name = receiver_name.strip()
    stage_label = "DELIVERY_OK" if cond == "GOOD" else "DELIVERY_DISPUTE"

    saved_media_paths: list[tuple[str, str, int, bytes]] = []
    for fname, ctype, raw in valid_photos:
        stored_name = _build_media_filename(shipment.id, stage_label, fname)
        dest = MEDIA_DIR / stored_name
        dest.write_bytes(raw)
        db.add(
            ShipmentMedia(
                shipment_id=shipment.id,
                stage=stage_label,
                filename=fname,
                stored_path=str(dest),
                content_type=ctype,
                size_bytes=len(raw),
                caption=notes or f"Customer counter handover ({cond})",
                uploaded_by_name=f"Customer: {signed_name}",
            )
        )
        saved_media_paths.append((fname, ctype, len(raw), raw))

    claim_no: Optional[str] = None
    if cond == "GOOD":
        handover.status = "CONFIRMED_OK"
        handover.receiver_name_signed = signed_name
        handover.condition_notes = notes or "Parcel inspected at POSTA counter and confirmed in good condition."
        handover.confirmed_at = now
        handover.client_ip = client_ip
        shipment.delivery_status = "DELIVERED_OK"

        db.add(
            ShipmentEvent(
                shipment_id=shipment.id,
                event_type="DELIVERED_CONFIRMED_BY_CUSTOMER",
                location=shipment.destination,
                notes=f"Signed off in GOOD condition by {signed_name} via QR/OTP verification.",
                source="customer_handover",
                event_timestamp=now,
            )
        )
        log_audit(
            db,
            action="DELIVERY_CONFIRMED_OK",
            object_type="Shipment",
            object_id=shipment.insurance_ref,
            actor_username=f"customer:{signed_name}",
            actor_role="customer",
            after={
                "delivery_status": "DELIVERED_OK",
                "receiver_signed": signed_name,
                "photos_count": len(saved_media_paths),
            },
        )
    else:
        handover.status = "DISPUTED"
        handover.receiver_name_signed = signed_name
        handover.condition_notes = notes or "Issue reported by customer at POSTA counter."
        handover.confirmed_at = now
        handover.client_ip = client_ip
        shipment.delivery_status = "DELIVERY_DISPUTED"

        valid_loss = loss_type if loss_type in {"Lost", "Damaged", "Delayed", "Short delivery"} else "Damaged"
        claim = Claim(
            claim_no=generate_claim_no(db),
            shipment_id=shipment.id,
            policy_id=shipment.policy.id if shipment.policy else None,
            loss_type=valid_loss,
            incident_date=now,
            cause="Reported at POSTA Counter Handover (QR/OTP Verified)",
            description=f"[Customer Handover Dispute by {signed_name}] {notes or 'Damage/discrepancy observed at pickup counter.'}",
            submitted_portal="handover_qr",
            status="Notice Received",
        )
        db.add(claim)
        db.flush()
        claim_no = claim.claim_no
        handover.claim_no = claim_no

        for fname, ctype, size_b, raw in saved_media_paths:
            clm_stored = f"{claim.claim_no}_{uuid.uuid4().hex[:8]}_{fname}"
            clm_dest = UPLOADS_DIR / clm_stored
            clm_dest.write_bytes(raw)
            db.add(
                ClaimDocument(
                    claim_id=claim.id,
                    filename=fname,
                    stored_path=str(clm_dest),
                    content_type=ctype,
                    size_bytes=size_b,
                )
            )

        db.add(
            ShipmentEvent(
                shipment_id=shipment.id,
                event_type="DELIVERY_DISPUTED_CLAIM_OPENED",
                location=shipment.destination,
                notes=f"Customer {signed_name} reported {valid_loss} with {len(saved_media_paths)} photo(s). Auto-opened claim {claim_no}.",
                source="customer_handover",
                event_timestamp=now,
            )
        )
        log_audit(
            db,
            action="DELIVERY_DISPUTED_AUTO_CLAIM",
            object_type="Claim",
            object_id=claim.claim_no,
            actor_username=f"customer:{signed_name}",
            actor_role="customer",
            after={
                "shipment_ref": shipment.insurance_ref,
                "claim_no": claim.claim_no,
                "loss_type": valid_loss,
                "photos_attached": len(saved_media_paths),
            },
        )
        queue_notification(
            db,
            shipment_id=shipment.id,
            recipient_phone=shipment.sender.phone or shipment.receiver.phone,
            recipient_name=signed_name,
            event_type="CLAIM_OPENED",
            message_body=(
                f"LIPCAMS Claims: Claim {claim.claim_no} opened for parcel {shipment.posta_tracking_id} ({valid_loss}) "
                f"with {len(saved_media_paths)} counter photo(s). LOWE Claims will contact you shortly."
            ),
        )

    db.commit()
    return {
        "status": handover.status,
        "delivery_status": shipment.delivery_status,
        "confirmed_at": handover.confirmed_at,
        "claim_no": claim_no,
        "photos_saved": len(saved_media_paths),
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

    handover = next((h for h in shipment.handovers if h.status == "ACTIVE"), None)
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
        raise HTTPException(status_code=400, detail="Incorrect 6-digit pickup verification code.")

    cond = condition.strip().upper()
    if cond not in {"GOOD", "ISSUE"}:
        raise HTTPException(status_code=400, detail="Condition must be GOOD or ISSUE")

    if len(photos) > 5:
        raise HTTPException(status_code=400, detail="A maximum of 5 photos may be uploaded per submission.")
    valid_photos: list[tuple[str, str, bytes]] = []
    for f in photos:
        if not f.filename:
            continue
        raw = await read_upload_limited(f, max_bytes=8 * 1024 * 1024)
        validate_image_upload(f.filename, raw, max_bytes=8 * 1024 * 1024)
        valid_photos.append((_safe_filename(f.filename), f.content_type or "image/jpeg", raw))

    if cond == "ISSUE" and len(valid_photos) == 0:
        raise HTTPException(
            status_code=400,
            detail="At least one photo of the damaged/missing parcel must be uploaded at the POSTA counter.",
        )

    officer_name = actor.user.full_name if actor.user else actor.username
    signed_name = receiver_name.strip()
    id_no = receiver_id_number.strip()
    stage_label = "DELIVERY_OK" if cond == "GOOD" else "DELIVERY_DISPUTE"

    saved_media_paths: list[tuple[str, str, int, bytes]] = []
    for fname, ctype, raw in valid_photos:
        stored_name = _build_media_filename(shipment.id, stage_label, fname)
        dest = MEDIA_DIR / stored_name
        dest.write_bytes(raw)
        db.add(
            ShipmentMedia(
                shipment_id=shipment.id,
                stage=stage_label,
                filename=fname,
                stored_path=str(dest),
                content_type=ctype,
                size_bytes=len(raw),
                caption=notes or f"POSTA Assisted Handover ({cond}) — ID {id_no}",
                uploaded_by_name=f"POSTA Assisted ({officer_name})",
            )
        )
        saved_media_paths.append((fname, ctype, len(raw), raw))

    handover.handover_mode = "POSTA_ASSISTED"
    handover.assisted_by_name = officer_name
    handover.receiver_name_signed = signed_name
    handover.receiver_id_number = id_no
    handover.confirmed_at = now
    handover.client_ip = request.client.host if request.client else None

    claim_no: Optional[str] = None
    if cond == "GOOD":
        handover.status = "CONFIRMED_OK"
        handover.condition_notes = (
            notes or f"Confirmed in good condition via POSTA Assisted Counter Handover (ID: {id_no})."
        )
        shipment.delivery_status = "DELIVERED_OK"
        db.add(
            ShipmentEvent(
                shipment_id=shipment.id,
                event_type="DELIVERED_POSTA_ASSISTED_OK",
                location=shipment.destination,
                notes=f"No-smartphone customer {signed_name} (ID: {id_no}) assisted by {officer_name}; parcel signed off GOOD.",
                source=actor.role,
                event_timestamp=now,
            )
        )
        log_audit(
            db,
            action="DELIVERY_POSTA_ASSISTED_OK",
            object_type="Shipment",
            object_id=shipment.insurance_ref,
            actor=actor,
            after={
                "handover_mode": "POSTA_ASSISTED",
                "receiver_signed": signed_name,
                "receiver_id_number": id_no,
                "assisted_by": officer_name,
            },
        )
    else:
        handover.status = "DISPUTED"
        handover.condition_notes = (
            notes or f"Dispute recorded via POSTA Assisted Counter Handover (ID: {id_no})."
        )
        shipment.delivery_status = "DELIVERY_DISPUTED"
        valid_loss = loss_type if loss_type in {"Lost", "Damaged", "Delayed", "Short delivery"} else "Damaged"
        claim = Claim(
            claim_no=generate_claim_no(db),
            shipment_id=shipment.id,
            policy_id=shipment.policy.id if shipment.policy else None,
            loss_type=valid_loss,
            incident_date=now,
            cause=f"POSTA Assisted Handover Dispute (Officer: {officer_name}, Receiver ID: {id_no})",
            description=f"[POSTA Assisted Counter Dispute for {signed_name}, ID {id_no}] {notes or 'Damage/shortage inspected at counter.'}",
            submitted_portal="posta_assisted",
            submitted_by_id=actor.actor_id,
            status="Notice Received",
        )
        db.add(claim)
        db.flush()
        claim_no = claim.claim_no
        handover.claim_no = claim_no

        for fname, ctype, size_b, raw in saved_media_paths:
            clm_stored = f"{claim.claim_no}_{uuid.uuid4().hex[:8]}_{fname}"
            clm_dest = UPLOADS_DIR / clm_stored
            clm_dest.write_bytes(raw)
            db.add(
                ClaimDocument(
                    claim_id=claim.id,
                    filename=fname,
                    stored_path=str(clm_dest),
                    content_type=ctype,
                    size_bytes=size_b,
                    uploaded_by_id=actor.actor_id,
                )
            )

        db.add(
            ShipmentEvent(
                shipment_id=shipment.id,
                event_type="DELIVERY_POSTA_ASSISTED_DISPUTE",
                location=shipment.destination,
                notes=f"POSTA officer {officer_name} assisted {signed_name} (ID: {id_no}) to report {valid_loss}; auto-opened {claim_no}.",
                source=actor.role,
                event_timestamp=now,
            )
        )
        log_audit(
            db,
            action="DELIVERY_POSTA_ASSISTED_DISPUTE",
            object_type="Claim",
            object_id=claim.claim_no,
            actor=actor,
            after={
                "handover_mode": "POSTA_ASSISTED",
                "receiver_signed": signed_name,
                "receiver_id_number": id_no,
                "claim_no": claim.claim_no,
                "photos_attached": len(saved_media_paths),
            },
        )

    db.commit()
    return {
        "status": handover.status,
        "handover_mode": handover.handover_mode,
        "delivery_status": shipment.delivery_status,
        "confirmed_at": handover.confirmed_at,
        "claim_no": claim_no,
        "photos_saved": len(saved_media_paths),
    }
