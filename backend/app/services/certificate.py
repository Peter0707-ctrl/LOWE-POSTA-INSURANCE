import io
from datetime import datetime, timedelta, timezone
from typing import Optional

import qrcode
from fastapi import HTTPException
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas
from sqlalchemy.orm import Session

from app.core.config import CERTIFICATES_DIR, settings
from app.core.deps import ActorContext
from app.core.security import generate_verification_token
from app.models.entities import PolicyCertificate, Shipment
from app.services.audit import log_audit
from app.services.notifications import queue_notification
from app.services.payment import is_payment_satisfied
from app.services.sequence import generate_policy_no
from app.services.underwriting import get_plan


BRAND_PRIMARY = colors.HexColor("#183B56")
BRAND_SECONDARY = colors.HexColor("#246B9E")
BRAND_BG = colors.HexColor("#F3F5F7")
BRAND_INK = colors.HexColor("#102A43")
BRAND_MUTED = colors.HexColor("#52667A")
BRAND_LINE = colors.HexColor("#D9E2EC")


def mask_name(full_name: str) -> str:
    """Data minimization for public verification (Spec Section 10)."""
    parts = [p for p in full_name.strip().split() if p]
    if not parts:
        return "***"
    masked = []
    for p in parts:
        if len(p) <= 2:
            masked.append(p[0] + "*")
        else:
            masked.append(p[0] + ("*" * (len(p) - 2)) + p[-1])
    return " ".join(masked)


def issue_certificate(
    db: Session,
    *,
    shipment: Shipment,
    actor: ActorContext,
    cover_days: int = 30,
    excess_terms: Optional[str] = None,
    insurer_name: Optional[str] = None,
) -> PolicyCertificate:
    if shipment.policy and shipment.policy.status == "Active":
        return shipment.policy

    # Strict Spec Section 4, 6 & 10 enforcement
    if shipment.status in {"Pending", "Referred", "Declined", "Cancelled"}:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot issue certificate while shipment status is '{shipment.status}'. Underwriting approval is mandatory.",
        )

    if shipment.status != "Approved":
        raise HTTPException(
            status_code=400,
            detail=f"Shipment must be in 'Approved' status before certificate issuance (current: '{shipment.status}').",
        )

    latest_decision = shipment.decisions[0] if shipment.decisions else None
    if not latest_decision or latest_decision.decision != "Approved":
        raise HTTPException(
            status_code=400,
            detail="No authorized 'Approved' underwriting decision found for this shipment.",
        )

    paid_ok, paid_tzs, req_tzs = is_payment_satisfied(db, shipment)
    if not paid_ok:
        raise HTTPException(
            status_code=400,
            detail=(
                f"Payment prerequisite not satisfied. Reconciled TZS {paid_tzs:,.0f} of required TZS {req_tzs:,.0f}. "
                "Premium must be reconciled before certificate issuance."
            ),
        )

    now = datetime.now(timezone.utc)

    # Quote expiry enforcement (Spec Section 7 & 8)
    latest_quote = shipment.quotes[0] if shipment.quotes else None
    if latest_quote:
        valid_until = latest_quote.valid_until
        if valid_until.tzinfo is None:
            valid_until = valid_until.replace(tzinfo=timezone.utc)
        if valid_until < now:
            raise HTTPException(
                status_code=400,
                detail="Quotation has expired. Re-quote required before binding policy cover.",
            )

    plan = get_plan(shipment.plan_code)
    default_excess = plan["excess_terms"]
    if shipment.commodity == "Fragile goods" or shipment.product_code == "FCG":
        default_excess = "10% of claim amount, minimum TZS 50,000 (Fragile Risk Terms)"

    policy_no = generate_policy_no(db)
    token = generate_verification_token()

    policy = PolicyCertificate(
        policy_no=policy_no,
        shipment_id=shipment.id,
        insurer_name=insurer_name or settings.PRINCIPAL_INSURER_NAME,
        insured_name=shipment.sender.full_name,
        cover_start=now,
        cover_end=now + timedelta(days=cover_days),
        insured_value_tzs=shipment.declared_value_tzs,
        liability_limit_tzs=shipment.declared_value_tzs,
        excess_terms=excess_terms or default_excess,
        wording_version=settings.DEFAULT_WORDING_VERSION,
        status="Active",
        verification_token=token,
        issued_by_id=actor.actor_id,
        issued_at=now,
    )
    db.add(policy)
    before_status = shipment.status
    shipment.status = "Issued"
    db.flush()

    log_audit(
        db,
        action="CERTIFICATE_ISSUED",
        object_type="PolicyCertificate",
        object_id=policy.policy_no,
        actor=actor,
        before={"shipment_status": before_status},
        after={
            "policy_no": policy.policy_no,
            "shipment_ref": shipment.insurance_ref,
            "insured_value_tzs": policy.insured_value_tzs,
            "status": policy.status,
        },
    )
    queue_notification(
        db,
        shipment_id=shipment.id,
        recipient_phone=shipment.sender.phone,
        recipient_name=shipment.sender.full_name,
        event_type="POLICY_ISSUED",
        message_body=(
            f"LIPCAMS: Your parcel {shipment.posta_tracking_id} is now INSURED under Policy {policy.policy_no} "
            f"(TZS {policy.insured_value_tzs:,.0f}). Verify anytime at {settings.PUBLIC_VERIFY_BASE_URL}/{policy.policy_no}."
        ),
    )
    return policy


def render_certificate_pdf_bytes(policy: PolicyCertificate, shipment: Shipment) -> bytes:
    """Generate a clean, print-ready PDF certificate with QR verification code."""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    width, height = A4

    # Outer border frame
    c.setStrokeColor(BRAND_PRIMARY)
    c.setLineWidth(2)
    c.rect(14 * mm, 14 * mm, width - 28 * mm, height - 28 * mm)

    # Header band
    c.setFillColor(BRAND_PRIMARY)
    c.rect(14 * mm, height - 46 * mm, width - 28 * mm, 32 * mm, fill=1, stroke=0)

    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 19)
    c.drawString(22 * mm, height - 27 * mm, "LOWE INSURANCE AGENCY")
    c.setFont("Helvetica", 9)
    c.drawString(22 * mm, height - 33 * mm, "LIPCAMS  |  PARCEL & CARGO INSURANCE CERTIFICATE")
    c.setFont("Helvetica-Bold", 10)
    c.drawRightString(width - 22 * mm, height - 27 * mm, f"POLICY NO: {policy.policy_no}")
    c.setFont("Helvetica", 9)
    c.drawRightString(width - 22 * mm, height - 33 * mm, f"STATUS: {policy.status.upper()}")
    c.drawRightString(width - 22 * mm, height - 39 * mm, f"ISSUED: {policy.issued_at.strftime('%Y-%m-%d %H:%M UTC')}")

    # Subtitle strip
    c.setFillColor(BRAND_BG)
    c.rect(14 * mm, height - 56 * mm, width - 28 * mm, 10 * mm, fill=1, stroke=0)
    c.setFillColor(BRAND_INK)
    c.setFont("Helvetica-Bold", 9)
    c.drawString(22 * mm, height - 52.5 * mm, f"RISK CARRIER & CLAIMS PAYER: {policy.insurer_name}")

    # Details table
    quote = shipment.quotes[0] if shipment.quotes else None
    decision = shipment.decisions[0] if shipment.decisions else None
    y = height - 68 * mm

    rows = [
        ("Insurance Reference", shipment.insurance_ref),
        ("POSTA Tracking ID", shipment.posta_tracking_id),
        ("Product Code & Territory", f"{shipment.product_code} ({shipment.territory} {shipment.shipment_type})"),
        ("Insured / Sender", f"{shipment.sender.full_name} ({shipment.sender.phone or shipment.sender.email or 'N/A'})"),
        ("Consignee / Receiver", f"{shipment.receiver.full_name} ({shipment.receiver.phone or shipment.receiver.email or 'N/A'})"),
        ("Route", f"{shipment.origin}  ->  {shipment.destination}"),
        ("Commodity & Weight", f"{shipment.commodity}  |  {shipment.weight_kg:.2f} kg"),
        ("Sum Insured / Declared Value", f"TZS {policy.insured_value_tzs:,.0f}"),
        ("Liability Limit", f"TZS {policy.liability_limit_tzs:,.0f}"),
        ("Premium Paid (Reconciled)", f"TZS {quote.total_premium_tzs:,.0f}" if quote else "N/A"),
        ("Tariff & Risk Class", f"{quote.tariff_version.version_code if quote else 'N/A'}  |  Risk Class {decision.risk_class if decision else 'N/A'}"),
        ("Period of Cover", f"{policy.cover_start.strftime('%Y-%m-%d')} to {policy.cover_end.strftime('%Y-%m-%d')}"),
        ("Excess / Deductible", policy.excess_terms),
        ("Policy Wording Version", policy.wording_version),
    ]

    for label, value in rows:
        c.setFont("Helvetica-Bold", 9)
        c.setFillColor(BRAND_MUTED)
        c.drawString(22 * mm, y, label)
        c.setFont("Helvetica", 9.5)
        c.setFillColor(BRAND_INK)
        c.drawString(76 * mm, y, str(value)[:72])
        c.setStrokeColor(BRAND_LINE)
        c.setLineWidth(0.5)
        c.line(22 * mm, y - 3 * mm, width - 22 * mm, y - 3 * mm)
        y -= 9.5 * mm

    # QR code verification block
    verify_url = f"{settings.PUBLIC_VERIFY_BASE_URL}/{policy.policy_no}"
    qr = qrcode.QRCode(box_size=4, border=1)
    qr.add_data(verify_url)
    qr.make(fit=True)
    qr_img = qr.make_image(fill_color="#183B56", back_color="white")
    qr_buf = io.BytesIO()
    qr_img.save(qr_buf)
    qr_buf.seek(0)

    qr_y = 32 * mm
    c.setFillColor(BRAND_BG)
    c.roundRect(22 * mm, qr_y - 4 * mm, width - 44 * mm, 34 * mm, 4, fill=1, stroke=0)
    c.drawImage(ImageReader(qr_buf), 26 * mm, qr_y, width=26 * mm, height=26 * mm)

    c.setFillColor(BRAND_PRIMARY)
    c.setFont("Helvetica-Bold", 10)
    c.drawString(58 * mm, qr_y + 19 * mm, "CERTIFICATE VERIFICATION")
    c.setFillColor(BRAND_INK)
    c.setFont("Helvetica", 8.5)
    c.drawString(58 * mm, qr_y + 13 * mm, f"Verify online: {verify_url}")
    c.drawString(58 * mm, qr_y + 7.5 * mm, f"Verification Token: {policy.verification_token[:16].upper()}")
    c.setFillColor(BRAND_MUTED)
    c.setFont("Helvetica", 7.5)
    c.drawString(
        58 * mm,
        qr_y + 2 * mm,
        "Issued via LIPCAMS under TIRA regulatory guidelines. Claims assessed and settled directly by LOWE.",
    )

    # Footer notice (Page 1)
    c.setFillColor(BRAND_MUTED)
    c.setFont("Helvetica", 7.5)
    c.drawCentredString(
        width / 2,
        19 * mm,
        "LOWE INSURANCE AGENCY  |  Tanzania Posts Corporation (POSTA) Integration  |  Page 1 of 2 (Certificate of Insurance)",
    )

    # === PAGE 2: CONTRACT OF COVER & POLICY TERMS SCHEDULE ===
    c.showPage()
    plan = get_plan(shipment.plan_code)

    c.setStrokeColor(BRAND_PRIMARY)
    c.setLineWidth(2)
    c.rect(14 * mm, 14 * mm, width - 28 * mm, height - 28 * mm)

    c.setFillColor(BRAND_PRIMARY)
    c.rect(14 * mm, height - 38 * mm, width - 28 * mm, 24 * mm, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 14)
    c.drawString(22 * mm, height - 25 * mm, "TRANSIT INSURANCE CONTRACT & POLICY SCHEDULE")
    c.setFont("Helvetica", 8.5)
    c.drawString(
        22 * mm,
        height - 32 * mm,
        f"Plan: {plan['name_en']} ({plan['code']})  |  Contract Version: {shipment.contract_version}  |  Policy: {policy.policy_no}",
    )

    py = height - 48 * mm

    def draw_section(title: str, items: list[str], y_pos: float) -> float:
        c.setFillColor(BRAND_PRIMARY)
        c.setFont("Helvetica-Bold", 10.5)
        c.drawString(22 * mm, y_pos, title)
        y_pos -= 6.5 * mm
        c.setFillColor(BRAND_INK)
        c.setFont("Helvetica", 9)
        for item in items:
            c.drawString(25 * mm, y_pos, f"-  {item}"[:96])
            y_pos -= 5.8 * mm
        return y_pos - 4 * mm

    py = draw_section(
        "1. Contracting Parties & Scope",
        [
            f"Insured (Sender): {shipment.sender.full_name}  |  Consignee: {shipment.receiver.full_name}",
            f"Courier / Distributor: Tanzania Posts Corporation (POSTA)  |  Regulator: TIRA",
            f"Risk Carrier & Claims Payer: {policy.insurer_name}",
            f"Covered Transit: {shipment.origin} -> {shipment.destination} ({shipment.territory} {shipment.shipment_type})",
        ],
        py,
    )
    py = draw_section("2. Covered Perils (Selected Plan)", plan["covered_perils_en"], py)
    py = draw_section("3. Key Exclusions", plan["exclusions_en"], py)
    py = draw_section(
        "4. Customer Obligations & Mandatory Counter Handover Inspection",
        [
            "Truthful value declaration and proper packaging verified via pre-dispatch photos at POSTA origin.",
            "Before leaving the destination POSTA counter, the receiver must scan the expiring Handover QR",
            "and enter the one-time 6-digit OTP code to either sign off Good Condition (closing transit cover)",
            "or report damage/short delivery immediately with photographic evidence for automated claim filing.",
            f"Applicable Excess / Deductible: {policy.excess_terms}",
        ],
        py,
    )

    accepted_ts = (
        shipment.contract_accepted_at.strftime("%Y-%m-%d %H:%M UTC")
        if shipment.contract_accepted_at
        else shipment.created_at.strftime("%Y-%m-%d %H:%M UTC")
    )
    c.setFillColor(BRAND_BG)
    c.roundRect(22 * mm, 28 * mm, width - 44 * mm, 24 * mm, 4, fill=1, stroke=0)
    c.setFillColor(BRAND_PRIMARY)
    c.setFont("Helvetica-Bold", 9.5)
    c.drawString(26 * mm, 45 * mm, "DIGITAL CONTRACT ACCEPTANCE RECORD")
    c.setFillColor(BRAND_INK)
    c.setFont("Helvetica", 8.5)
    c.drawString(
        26 * mm,
        39 * mm,
        f"Accepted by / on behalf of Insured: {'YES' if shipment.contract_accepted else 'NO'}  |  Timestamp: {accepted_ts}",
    )
    c.drawString(
        26 * mm,
        33 * mm,
        f"Insurance Ref: {shipment.insurance_ref}  |  POSTA Tracking: {shipment.posta_tracking_id}",
    )

    c.setFillColor(BRAND_MUTED)
    c.setFont("Helvetica", 7.5)
    c.drawCentredString(
        width / 2,
        19 * mm,
        "LOWE INSURANCE AGENCY  |  Page 2 of 2 (Contract & Terms Schedule)  |  Subject to approved insurer policy wording",
    )

    c.showPage()
    c.save()
    pdf_bytes = buf.getvalue()

    # Persist certificate PDF to R2/object store (with safe local fallback)
    from app.services.storage import save_object

    save_object("certificates", f"{policy.policy_no}.pdf", pdf_bytes, "application/pdf")
    return pdf_bytes
