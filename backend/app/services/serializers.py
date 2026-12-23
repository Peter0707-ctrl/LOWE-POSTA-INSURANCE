import json
from pathlib import Path
from typing import Optional

from app.core.config import settings

from app.models.entities import (
    AuditEvent,
    Claim,
    MakerCheckerRequest,
    Payment,
    PolicyCertificate,
    Quote,
    Shipment,
    UnderwritingDecision,
    User,
)
from app.schemas.schemas import (
    AuditEventOut,
    ClaimDocumentOut,
    ClaimOut,
    DecisionOut,
    HandoverSummaryOut,
    MakerCheckerOut,
    PaymentOut,
    PolicyOut,
    PolicyVerificationOut,
    QuoteOut,
    ShipmentDetailOut,
    ShipmentEventOut,
    ShipmentMediaOut,
    UserSummary,
)
from app.services.certificate import mask_name


def serialize_user(u: User) -> UserSummary:
    return UserSummary(
        id=u.id,
        username=u.username,
        email=u.email,
        full_name=u.full_name,
        role=u.role,
        portal=u.portal,
        branch_name=u.branch_name,
        avatar_url=u.avatar_url,
        mfa_enabled=u.mfa_enabled,
        delegated_max_value_tzs=u.delegated_max_value_tzs,
    )


def serialize_quote(q: Quote, risk_class: str = "B", referral_flags: Optional[list[str]] = None) -> QuoteOut:
    return QuoteOut(
        id=q.id,
        quote_ref=q.quote_ref,
        tariff_version_code=q.tariff_version.version_code if q.tariff_version else "UNKNOWN",
        tariff_is_illustrative=q.tariff_version.is_illustrative if q.tariff_version else True,
        product_code=q.shipment.product_code if q.shipment else "LPA",
        base_rate=q.base_rate,
        loading_rate=q.loading_rate,
        net_premium_tzs=q.net_premium_tzs,
        min_premium_applied=q.min_premium_applied,
        vat_tzs=q.vat_tzs,
        stamp_duty_tzs=q.stamp_duty_tzs,
        levy_tzs=q.levy_tzs,
        total_premium_tzs=q.total_premium_tzs,
        currency=q.currency,
        risk_class=risk_class,
        referral_flags=referral_flags or [],
        valid_until=q.valid_until,
        created_at=q.created_at,
    )


def serialize_decision(d: UnderwritingDecision) -> DecisionOut:
    return DecisionOut(
        id=d.id,
        risk_class=d.risk_class,
        referral_flags=json.loads(d.referral_flags_json or "[]"),
        decision=d.decision,
        reason_code=d.reason_code,
        reason_notes=d.reason_notes,
        decider_name=d.decider.full_name if d.decider else None,
        decider_role=d.decider.role if d.decider else None,
        authority_rule_version=d.authority_rule_version,
        escalated_to_role=d.escalated_to_role,
        decided_at=d.decided_at,
    )


def serialize_payment(p: Payment) -> PaymentOut:
    return PaymentOut(
        id=p.id,
        payment_ref=p.payment_ref,
        shipment_id=p.shipment_id,
        insurance_ref=p.shipment.insurance_ref if p.shipment else None,
        payer_name=p.payer_name,
        channel=p.channel,
        adapter_code=p.adapter_code,
        external_tx_id=p.external_tx_id,
        amount_tzs=p.amount_tzs,
        currency=p.currency,
        reconciliation_status=p.reconciliation_status,
        reconciled_by_name=p.reconciled_by.full_name if p.reconciled_by else None,
        reconciled_at=p.reconciled_at,
        notes=p.notes,
        created_at=p.created_at,
    )


def serialize_policy(pol: PolicyCertificate) -> PolicyOut:
    return PolicyOut(
        id=pol.id,
        policy_no=pol.policy_no,
        shipment_id=pol.shipment_id,
        insurance_ref=pol.shipment.insurance_ref,
        posta_tracking_id=pol.shipment.posta_tracking_id,
        product_code=pol.shipment.product_code,
        insurer_name=pol.insurer_name,
        insured_name=pol.insured_name,
        cover_start=pol.cover_start,
        cover_end=pol.cover_end,
        insured_value_tzs=pol.insured_value_tzs,
        liability_limit_tzs=pol.liability_limit_tzs,
        excess_terms=pol.excess_terms,
        wording_version=pol.wording_version,
        status=pol.status,
        verification_token=pol.verification_token,
        issued_at=pol.issued_at,
        cancelled_at=pol.cancelled_at,
        cancellation_reason=pol.cancellation_reason,
    )


def serialize_policy_verification(pol: PolicyCertificate) -> PolicyVerificationOut:
    return PolicyVerificationOut(
        policy_no=pol.policy_no,
        status=pol.status,
        valid=pol.status == "Active",
        product_code=pol.shipment.product_code,
        territory=pol.shipment.territory,
        cover_start=pol.cover_start,
        cover_end=pol.cover_end,
        insured_masked=mask_name(pol.insured_name),
        insurer_name=pol.insurer_name,
        wording_version=pol.wording_version,
        issued_at=pol.issued_at,
    )


def serialize_shipment(s: Shipment) -> ShipmentDetailOut:
    latest_dec = s.decisions[0] if s.decisions else None
    risk_class = latest_dec.risk_class if latest_dec else "B"
    flags = json.loads(latest_dec.referral_flags_json or "[]") if latest_dec else []
    latest_q = serialize_quote(s.quotes[0], risk_class=risk_class, referral_flags=flags) if s.quotes else None
    latest_ho = s.handovers[0] if s.handovers else None
    return ShipmentDetailOut(
        id=s.id,
        insurance_ref=s.insurance_ref,
        posta_tracking_id=s.posta_tracking_id,
        product_code=s.product_code,
        plan_code=s.plan_code,
        contract_accepted=s.contract_accepted,
        contract_version=s.contract_version,
        contract_accepted_at=s.contract_accepted_at,
        delivery_status=s.delivery_status,
        shipment_type=s.shipment_type,
        territory=s.territory,
        commodity=s.commodity,
        weight_kg=s.weight_kg,
        item_count=getattr(s, "item_count", 1) or 1,
        origin=s.origin,
        destination=s.destination,
        declared_value_tzs=s.declared_value_tzs,
        description=s.description,
        packaging_notes=s.packaging_notes,
        branch_name=s.branch_name,
        status=s.status,
        sender_name=s.sender.full_name,
        sender_phone=s.sender.phone,
        sender_email=s.sender.email,
        receiver_name=s.receiver.full_name,
        receiver_phone=s.receiver.phone,
        receiver_email=s.receiver.email,
        created_at=s.created_at,
        updated_at=s.updated_at,
        latest_quote=latest_q,
        latest_decision=serialize_decision(latest_dec) if latest_dec else None,
        decisions=[serialize_decision(d) for d in s.decisions],
        payments=[serialize_payment(p) for p in s.payments],
        policy=serialize_policy(s.policy) if s.policy else None,
        events=[
            ShipmentEventOut(
                id=e.id,
                event_type=e.event_type,
                location=e.location,
                notes=e.notes,
                source=e.source,
                event_timestamp=e.event_timestamp,
                received_at=e.received_at,
            )
            for e in s.events
        ],
        media=[
            ShipmentMediaOut(
                id=m.id,
                stage=m.stage,
                filename=m.filename,
                url=f"/api/v1/media/{Path(m.stored_path).name}",
                caption=m.caption,
                uploaded_by_name=m.uploaded_by_name,
                uploaded_at=m.uploaded_at,
            )
            for m in s.media
        ],
        latest_handover=(
            HandoverSummaryOut(
                id=latest_ho.id,
                token=latest_ho.token,
                otp_code=latest_ho.otp_code,
                status=latest_ho.status,
                expires_at=latest_ho.expires_at,
                handover_url=f"{settings.PUBLIC_HANDOVER_BASE_URL}/{latest_ho.token}",
                qr_image_url=f"/api/v1/handover/{latest_ho.token}/qr.png",
                receiver_name_signed=latest_ho.receiver_name_signed,
                condition_notes=latest_ho.condition_notes,
                claim_no=latest_ho.claim_no,
                confirmed_at=latest_ho.confirmed_at,
            )
            if latest_ho
            else None
        ),
    )


def serialize_claim(c: Claim) -> ClaimOut:
    return ClaimOut(
        id=c.id,
        claim_no=c.claim_no,
        shipment_id=c.shipment_id,
        insurance_ref=c.shipment.insurance_ref,
        posta_tracking_id=c.shipment.posta_tracking_id,
        policy_no=c.policy.policy_no if c.policy else None,
        loss_type=c.loss_type,
        incident_date=c.incident_date,
        cause=c.cause,
        description=c.description,
        submitted_portal=c.submitted_portal,
        reserve_tzs=c.reserve_tzs,
        approved_amount_tzs=c.approved_amount_tzs,
        assessment_notes=c.assessment_notes,
        status=c.status,
        documents=[
            ClaimDocumentOut(
                id=doc.id,
                filename=doc.filename,
                content_type=doc.content_type,
                size_bytes=doc.size_bytes,
                uploaded_at=doc.uploaded_at,
            )
            for doc in c.documents
        ],
        created_at=c.created_at,
        updated_at=c.updated_at,
    )


def serialize_mc(mc: MakerCheckerRequest) -> MakerCheckerOut:
    return MakerCheckerOut(
        id=mc.id,
        request_type=mc.request_type,
        target_entity_type=mc.target_entity_type,
        target_entity_id=mc.target_entity_id,
        payload=json.loads(mc.payload_json),
        reason=mc.reason,
        status=mc.status,
        maker_name=mc.maker.full_name if mc.maker else "Unknown",
        maker_role=mc.maker.role if mc.maker else "unknown",
        checker_name=mc.checker.full_name if mc.checker else None,
        checker_notes=mc.checker_notes,
        created_at=mc.created_at,
        decided_at=mc.decided_at,
    )


def serialize_audit(ev: AuditEvent) -> AuditEventOut:
    return AuditEventOut(
        id=ev.id,
        actor_username=ev.actor_username,
        actor_role=ev.actor_role,
        action=ev.action,
        object_type=ev.object_type,
        object_id=ev.object_id,
        before=json.loads(ev.before_json) if ev.before_json else None,
        after=json.loads(ev.after_json) if ev.after_json else None,
        correlation_id=ev.correlation_id,
        ip_address=ev.ip_address,
        created_at=ev.created_at,
    )
