import io
import mimetypes
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

import qrcode
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, Field
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import ActorContext, require_roles
from app.core.file_validation import read_upload_limited, validate_image_upload
from app.db.database import get_db
from app.models.entities import Shipment, ShipmentEvent, ShipmentMedia
from app.services.audit import log_audit
from app.services.handover_service import (
    ALLOWED_IMAGE_EXTS,
    build_media_filename,
    resolve_handover_base,
    safe_filename,
)
from app.services.storage import load_object, save_object
from app.services.underwriting import COVERAGE_PLANS

router = APIRouter(prefix="/api/v1", tags=["Coverage Plans, Media & Parcel Labels"])


class TransitStatusRequest(BaseModel):
    delivery_status: str = Field(..., pattern="^(BOOKED|DISPATCHED|IN_TRANSIT|ARRIVED_BRANCH)$")
    location: Optional[str] = None
    notes: Optional[str] = None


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

    safe_name = safe_filename(file.filename or f"parcel{ext}")
    stored_name = build_media_filename(shipment.id, stage_clean, safe_name)
    stored_path = save_object("shipment_media", stored_name, content, file.content_type or "image/jpeg")

    media = ShipmentMedia(
        shipment_id=shipment.id,
        stage=stage_clean,
        filename=safe_name,
        stored_path=stored_path,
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
    safe = Path(filename).name
    if safe != filename or ".." in safe or "/" in safe or "\\" in safe:
        raise HTTPException(status_code=404, detail="Media file not found")
    if Path(safe).suffix.lower() not in ALLOWED_IMAGE_EXTS:
        raise HTTPException(status_code=404, detail="Media file not found")
    data = load_object("shipment_media", safe)
    if data is None:
        raise HTTPException(status_code=404, detail="Media file not found")
    media_type, _ = mimetypes.guess_type(safe)
    return Response(
        content=data,
        media_type=media_type or "image/jpeg",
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

    c.setStrokeColor(primary)
    c.setLineWidth(1.6)
    c.rect(5 * mm, 5 * mm, w - 10 * mm, h - 10 * mm)

    c.setFillColor(primary)
    c.rect(5 * mm, h - 22 * mm, w - 10 * mm, 17 * mm, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(9 * mm, h - 13 * mm, "POSTA x LOWE INSURED PARCEL LABEL")
    c.setFont("Helvetica", 7.5)
    c.drawString(
        9 * mm,
        h - 18.5 * mm,
        f"PRODUCT: {s.product_code}  |  PLAN: {s.plan_code}  |  {s.territory.upper()} {s.shipment_type.upper()}",
    )

    c.setFillColor(bg)
    c.rect(8 * mm, h - 38 * mm, w - 16 * mm, 13 * mm, fill=1, stroke=0)
    c.setFillColor(muted)
    c.setFont("Helvetica-Bold", 6.5)
    c.drawString(11 * mm, h - 29 * mm, "POSTA TRACKING NUMBER")
    c.setFillColor(primary)
    c.setFont("Helvetica-Bold", 13)
    c.drawString(11 * mm, h - 35.5 * mm, s.posta_tracking_id)

    if s.commodity == "Fragile goods" or s.product_code == "FCG" or s.plan_code == "FRAGILE_SHIELD":
        c.setFillColor(secondary)
        c.roundRect(w - 37 * mm, h - 35.5 * mm, 26 * mm, 7 * mm, 2, fill=1, stroke=0)
        c.setFillColor(colors.white)
        c.setFont("Helvetica-Bold", 7.5)
        c.drawCentredString(w - 24 * mm, h - 33.2 * mm, "FRAGILE")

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

    parcel_qr_url = f"{resolve_handover_base(request)}/track/{s.posta_tracking_id}"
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
