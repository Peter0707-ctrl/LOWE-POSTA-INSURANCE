import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.deps import ActorContext, get_current_actor, require_roles, require_user_roles
from app.core.file_validation import read_upload_limited, validate_claim_evidence_upload
from app.db.database import get_db
from app.db.queries import claim_eager_options
from app.models.entities import Claim, ClaimDocument, PolicyCertificate, Shipment
from app.schemas.schemas import ClaimNoticeRequest, ClaimOut, ClaimUpdateRequest
from app.services.audit import log_audit
from app.services.sequence import generate_claim_no
from app.services.serializers import serialize_claim
from app.services.storage import load_object, save_object


router = APIRouter(prefix="/api/v1/claims", tags=["Claims Management"])


def _safe_filename(name: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9._-]", "_", Path(name or "attachment").name)
    return cleaned[:120] or "attachment"


@router.post("/notices", response_model=ClaimOut, status_code=201)
def submit_claim_notice(
    payload: ClaimNoticeRequest,
    actor: ActorContext = Depends(
        require_roles(
            "posta_branch",
            "posta_admin",
            "posta_api",
            "claims_officer",
            "lowe_ops",
            "underwriter",
            "senior_underwriter",
            "lowe_admin",
            "super_admin",
            "sys_admin",
        )
    ),
    db: Session = Depends(get_db),
):
    """Spec Section 7 & 10: Claims notice linked to valid shipment/policy with audit log."""
    ref = payload.reference.strip()
    policy = db.query(PolicyCertificate).filter(PolicyCertificate.policy_no.ilike(ref)).first()
    shipment = policy.shipment if policy else None

    if not shipment:
        shipment = (
            db.query(Shipment)
            .filter(
                or_(
                    Shipment.insurance_ref.ilike(ref),
                    Shipment.posta_tracking_id.ilike(ref),
                )
            )
            .first()
        )
        if shipment and shipment.policy:
            policy = shipment.policy

    if not shipment:
        raise HTTPException(
            status_code=404,
            detail=f"No matching shipment or policy found for reference '{ref}'. Claim must link to a valid shipment or policy.",
        )

    claim = Claim(
        claim_no=generate_claim_no(db),
        shipment_id=shipment.id,
        policy_id=policy.id if policy else None,
        loss_type=payload.loss_type,
        incident_date=payload.incident_date or datetime.now(timezone.utc),
        cause=payload.cause,
        description=payload.description.strip(),
        submitted_portal="api" if actor.role == "posta_api" else actor.portal,
        submitted_by_id=actor.actor_id,
        status="Notice Received",
    )
    db.add(claim)
    db.flush()

    log_audit(
        db,
        action="CLAIM_NOTICE_CREATED",
        object_type="Claim",
        object_id=claim.claim_no,
        actor=actor,
        after={
            "claim_no": claim.claim_no,
            "shipment_ref": shipment.insurance_ref,
            "policy_no": policy.policy_no if policy else None,
            "loss_type": claim.loss_type,
            "status": claim.status,
        },
    )
    db.commit()
    db.refresh(claim)
    return serialize_claim(claim)


@router.get("", response_model=List[ClaimOut])
def list_claims(
    _actor: ActorContext = Depends(get_current_actor),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Claim)
        .options(*claim_eager_options())
        .order_by(Claim.id.desc())
        .limit(250)
        .all()
    )
    return [serialize_claim(c) for c in rows]


@router.patch("/{claim_id}", response_model=ClaimOut)
def update_claim(
    claim_id: int,
    payload: ClaimUpdateRequest,
    actor: ActorContext = Depends(
        require_user_roles("claims_officer", "senior_underwriter", "lowe_admin", "super_admin", "sys_admin")
    ),
    db: Session = Depends(get_db),
):
    claim = db.query(Claim).filter(Claim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")

    before = {
        "status": claim.status,
        "reserve_tzs": claim.reserve_tzs,
        "approved_amount_tzs": claim.approved_amount_tzs,
        "assessment_notes": claim.assessment_notes,
    }
    if payload.status is not None:
        claim.status = payload.status
    if payload.reserve_tzs is not None:
        claim.reserve_tzs = payload.reserve_tzs
    if payload.approved_amount_tzs is not None:
        claim.approved_amount_tzs = payload.approved_amount_tzs
    if payload.assessment_notes is not None:
        claim.assessment_notes = payload.assessment_notes

    after = {
        "status": claim.status,
        "reserve_tzs": claim.reserve_tzs,
        "approved_amount_tzs": claim.approved_amount_tzs,
        "assessment_notes": claim.assessment_notes,
    }
    log_audit(
        db,
        action="CLAIM_UPDATED",
        object_type="Claim",
        object_id=claim.claim_no,
        actor=actor,
        before=before,
        after=after,
    )
    db.commit()
    db.refresh(claim)
    return serialize_claim(claim)


@router.post("/{claim_id}/documents", response_model=ClaimOut, status_code=201)
async def upload_claim_document(
    claim_id: int,
    file: UploadFile = File(...),
    actor: ActorContext = Depends(
        require_roles("posta_branch", "posta_admin", "claims_officer", "lowe_ops", "lowe_admin", "super_admin", "sys_admin")
    ),
    db: Session = Depends(get_db),
):
    claim = db.query(Claim).filter(Claim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")

    content = await read_upload_limited(file, max_bytes=10 * 1024 * 1024)
    validate_claim_evidence_upload(file.filename or "", content, max_bytes=10 * 1024 * 1024)

    safe_name = _safe_filename(file.filename or "evidence.bin")
    stored_name = f"{claim.claim_no}_{uuid.uuid4().hex[:8]}_{safe_name}"
    stored_path = save_object("claim_documents", stored_name, content, file.content_type)

    doc = ClaimDocument(
        claim_id=claim.id,
        filename=safe_name,
        stored_path=stored_path,
        content_type=file.content_type,
        size_bytes=len(content),
        uploaded_by_id=actor.actor_id,
    )
    db.add(doc)
    log_audit(
        db,
        action="CLAIM_DOCUMENT_UPLOADED",
        object_type="Claim",
        object_id=claim.claim_no,
        actor=actor,
        after={"filename": safe_name, "size_bytes": len(content)},
    )
    db.commit()
    db.refresh(claim)
    return serialize_claim(claim)


@router.get("/{claim_id}/documents/{doc_id}")
def download_claim_document(
    claim_id: int,
    doc_id: int,
    _actor: ActorContext = Depends(get_current_actor),
    db: Session = Depends(get_db),
):
    doc = (
        db.query(ClaimDocument)
        .filter(ClaimDocument.claim_id == claim_id, ClaimDocument.id == doc_id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Claim document not found")
    raw = load_object("claim_documents", doc.stored_path)
    if raw is None:
        raise HTTPException(status_code=404, detail="Claim document not found")
    safe_dl = Path(doc.filename).name.replace('"', "")
    return Response(
        content=raw,
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_dl}"',
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "sandbox",
            "Cache-Control": "no-store, private",
        },
    )
