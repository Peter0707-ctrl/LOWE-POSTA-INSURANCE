from __future__ import annotations

import re
import secrets
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from fastapi import HTTPException, Request, UploadFile
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import ActorContext
from app.core.file_validation import read_upload_limited, validate_image_upload
from app.models.entities import (
    Claim,
    ClaimDocument,
    DeliveryHandover,
    Shipment,
    ShipmentEvent,
    ShipmentMedia,
)
from app.services.audit import log_audit
from app.services.notifications import queue_notification
from app.services.sequence import generate_claim_no
from app.services.storage import save_object

ALLOWED_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
VALID_LOSS_TYPES = {"Lost", "Damaged", "Delayed", "Short delivery"}


def safe_filename(name: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9._-]", "_", Path(name or "photo.jpg").name)
    return cleaned[:100] or "photo.jpg"


def build_media_filename(shipment_id: int, stage_label: str, safe_name: str) -> str:
    return f"ship_{shipment_id}_{stage_label.lower()}_{secrets.token_hex(12)}_{safe_name}"


def as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _resolve_public_url(request: Request, subpath: str, prod_default: str, default_proto: str) -> str:
    if settings.is_production:
        return prod_default
    from urllib.parse import urlparse

    for hdr in ("origin", "referer"):
        val = request.headers.get(hdr)
        if val:
            parsed = urlparse(val)
            if parsed.scheme and parsed.netloc:
                return f"{parsed.scheme}://{parsed.netloc}/{subpath}"

    xf_host = request.headers.get("x-forwarded-host")
    if xf_host:
        xf_proto = request.headers.get("x-forwarded-proto") or default_proto
        return f"{xf_proto}://{xf_host}/{subpath}"

    return prod_default


def resolve_eservice_base(request: Request) -> str:
    return _resolve_public_url(request, "e-service", settings.PUBLIC_ESERVICE_BASE_URL, "https")


def resolve_handover_base(request: Request) -> str:
    return _resolve_public_url(request, "handover", settings.PUBLIC_HANDOVER_BASE_URL, "http")


async def validate_handover_photos(
    photos: List[UploadFile],
    cond: str,
    missing_issue_detail: str,
) -> list[tuple[str, str, bytes]]:
    if len(photos) > 5:
        raise HTTPException(status_code=400, detail="A maximum of 5 photos may be uploaded per submission.")
    valid_photos: list[tuple[str, str, bytes]] = []
    for f in photos:
        if not f.filename:
            continue
        raw = await read_upload_limited(f, max_bytes=8 * 1024 * 1024)
        validate_image_upload(f.filename, raw, max_bytes=8 * 1024 * 1024)
        valid_photos.append((safe_filename(f.filename), f.content_type or "image/jpeg", raw))
    if cond == "ISSUE" and len(valid_photos) == 0:
        raise HTTPException(status_code=400, detail=missing_issue_detail)
    return valid_photos


def persist_handover_outcome(
    db: Session,
    *,
    shipment: Shipment,
    handover: DeliveryHandover,
    cond: str,
    signed_name: str,
    loss_type: Optional[str],
    notes: Optional[str],
    valid_photos: list[tuple[str, str, bytes]],
    now: datetime,
    client_ip: Optional[str],
    assisted: bool = False,
    officer_name: Optional[str] = None,
    receiver_id_number: Optional[str] = None,
    actor: Optional[ActorContext] = None,
) -> tuple[Optional[str], int]:
    """Save handover evidence media, transition shipment delivery state, and auto-open dispute claim."""
    stage_label = "DELIVERY_OK" if cond == "GOOD" else "DELIVERY_DISPUTE"
    id_no = (receiver_id_number or "").strip()
    media_caption = notes or (
        f"POSTA Assisted Handover ({cond}) — ID {id_no}" if assisted else f"Customer counter handover ({cond})"
    )
    media_uploader = f"POSTA Assisted ({officer_name})" if assisted else f"Customer: {signed_name}"

    saved_media: list[tuple[str, str, int, bytes]] = []
    for fname, ctype, raw in valid_photos:
        stored_name = build_media_filename(shipment.id, stage_label, fname)
        stored_path = save_object("shipment_media", stored_name, raw, ctype)
        db.add(
            ShipmentMedia(
                shipment_id=shipment.id,
                stage=stage_label,
                filename=fname,
                stored_path=stored_path,
                content_type=ctype,
                size_bytes=len(raw),
                caption=media_caption,
                uploaded_by_name=media_uploader,
            )
        )
        saved_media.append((fname, ctype, len(raw), raw))

    handover.receiver_name_signed = signed_name
    handover.confirmed_at = now
    handover.client_ip = client_ip
    if assisted:
        handover.handover_mode = "POSTA_ASSISTED"
        handover.assisted_by_name = officer_name
        handover.receiver_id_number = id_no

    claim_no: Optional[str] = None
    if cond == "GOOD":
        handover.status = "CONFIRMED_OK"
        handover.condition_notes = notes or (
            f"Confirmed in good condition via POSTA Assisted Counter Handover (ID: {id_no})."
            if assisted
            else "Parcel inspected at POSTA counter and confirmed in good condition."
        )
        shipment.delivery_status = "DELIVERED_OK"
        db.add(
            ShipmentEvent(
                shipment_id=shipment.id,
                event_type="DELIVERED_POSTA_ASSISTED_OK" if assisted else "DELIVERED_CONFIRMED_BY_CUSTOMER",
                location=shipment.destination,
                notes=(
                    f"No-smartphone customer {signed_name} (ID: {id_no}) assisted by {officer_name}; parcel signed off GOOD."
                    if assisted
                    else f"Signed off in GOOD condition by {signed_name} via QR/OTP verification."
                ),
                source=actor.role if assisted and actor else "customer_handover",
                event_timestamp=now,
            )
        )
        log_audit(
            db,
            action="DELIVERY_POSTA_ASSISTED_OK" if assisted else "DELIVERY_CONFIRMED_OK",
            object_type="Shipment",
            object_id=shipment.insurance_ref,
            actor=actor if assisted else None,
            actor_username=None if assisted else f"customer:{signed_name}",
            actor_role=None if assisted else "customer",
            after=(
                {
                    "handover_mode": "POSTA_ASSISTED",
                    "receiver_signed": signed_name,
                    "receiver_id_number": id_no,
                    "assisted_by": officer_name,
                }
                if assisted
                else {
                    "delivery_status": "DELIVERED_OK",
                    "receiver_signed": signed_name,
                    "photos_count": len(saved_media),
                }
            ),
        )
    else:
        handover.status = "DISPUTED"
        handover.condition_notes = notes or (
            f"Dispute recorded via POSTA Assisted Counter Handover (ID: {id_no})."
            if assisted
            else "Issue reported by customer at POSTA counter."
        )
        shipment.delivery_status = "DELIVERY_DISPUTED"
        valid_loss = loss_type if loss_type in VALID_LOSS_TYPES else "Damaged"
        claim = Claim(
            claim_no=generate_claim_no(db),
            shipment_id=shipment.id,
            policy_id=shipment.policy.id if shipment.policy else None,
            loss_type=valid_loss,
            incident_date=now,
            cause=(
                f"POSTA Assisted Handover Dispute (Officer: {officer_name}, Receiver ID: {id_no})"
                if assisted
                else "Reported at POSTA Counter Handover (QR/OTP Verified)"
            ),
            description=(
                f"[POSTA Assisted Counter Dispute for {signed_name}, ID {id_no}] {notes or 'Damage/shortage inspected at counter.'}"
                if assisted
                else f"[Customer Handover Dispute by {signed_name}] {notes or 'Damage/discrepancy observed at pickup counter.'}"
            ),
            submitted_portal="posta_assisted" if assisted else "handover_qr",
            submitted_by_id=actor.actor_id if assisted and actor else None,
            status="Notice Received",
        )
        db.add(claim)
        db.flush()
        claim_no = claim.claim_no
        handover.claim_no = claim_no

        for fname, ctype, size_b, raw in saved_media:
            clm_stored = f"{claim.claim_no}_{uuid.uuid4().hex[:8]}_{fname}"
            clm_path = save_object("claim_documents", clm_stored, raw, ctype)
            db.add(
                ClaimDocument(
                    claim_id=claim.id,
                    filename=fname,
                    stored_path=clm_path,
                    content_type=ctype,
                    size_bytes=size_b,
                    uploaded_by_id=actor.actor_id if assisted and actor else None,
                )
            )

        db.add(
            ShipmentEvent(
                shipment_id=shipment.id,
                event_type="DELIVERY_POSTA_ASSISTED_DISPUTE" if assisted else "DELIVERY_DISPUTED_CLAIM_OPENED",
                location=shipment.destination,
                notes=(
                    f"POSTA officer {officer_name} assisted {signed_name} (ID: {id_no}) to report {valid_loss}; auto-opened {claim_no}."
                    if assisted
                    else f"Customer {signed_name} reported {valid_loss} with {len(saved_media)} photo(s). Auto-opened claim {claim_no}."
                ),
                source=actor.role if assisted and actor else "customer_handover",
                event_timestamp=now,
            )
        )
        log_audit(
            db,
            action="DELIVERY_POSTA_ASSISTED_DISPUTE" if assisted else "DELIVERY_DISPUTED_AUTO_CLAIM",
            object_type="Claim",
            object_id=claim.claim_no,
            actor=actor if assisted else None,
            actor_username=None if assisted else f"customer:{signed_name}",
            actor_role=None if assisted else "customer",
            after=(
                {
                    "handover_mode": "POSTA_ASSISTED",
                    "receiver_signed": signed_name,
                    "receiver_id_number": id_no,
                    "claim_no": claim.claim_no,
                    "photos_attached": len(saved_media),
                }
                if assisted
                else {
                    "shipment_ref": shipment.insurance_ref,
                    "claim_no": claim.claim_no,
                    "loss_type": valid_loss,
                    "photos_attached": len(saved_media),
                }
            ),
        )
        if not assisted:
            queue_notification(
                db,
                shipment_id=shipment.id,
                recipient_phone=shipment.sender.phone or shipment.receiver.phone,
                recipient_name=signed_name,
                event_type="CLAIM_OPENED",
                message_body=(
                    f"LIPCAMS Claims: Claim {claim.claim_no} opened for parcel {shipment.posta_tracking_id} ({valid_loss}) "
                    f"with {len(saved_media)} counter photo(s). LOWE Claims will contact you shortly."
                ),
            )

    return claim_no, len(saved_media)
