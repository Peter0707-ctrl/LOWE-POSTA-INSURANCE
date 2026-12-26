from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    email: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(128), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    portal: Mapped[str] = mapped_column(String(20), nullable=False)  # posta | lowe | both
    branch_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    avatar_url: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_primary_admin: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    # MFA (TOTP)
    mfa_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    mfa_secret: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)

    # Brute-force protection
    failed_login_attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    locked_until: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    # Delegated authority overrides (optional per user; defaults come from AuthorityRule)
    delegated_max_value_tzs: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    allowed_products_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    allowed_territories_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class ApiClient(Base):
    __tablename__ = "api_clients"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    client_name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    key_prefix: Mapped[str] = mapped_column(String(20), nullable=False)
    api_key_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    webhook_secret: Mapped[str] = mapped_column(String(255), nullable=False)
    scopes_json: Mapped[str] = mapped_column(
        Text, nullable=False, default='["shipments","quotes","policies","claims","webhooks"]'
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class SequenceCounter(Base):
    __tablename__ = "sequence_counters"

    prefix_key: Mapped[str] = mapped_column(String(80), primary_key=True)
    last_value: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class TariffVersion(Base):
    __tablename__ = "tariff_versions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    version_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="Draft")
    is_illustrative: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    effective_from: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    effective_to: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    min_premium_tzs: Mapped[float] = mapped_column(Float, nullable=False, default=5000.0)
    vat_rate: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    stamp_duty_tzs: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    regulatory_levy_rate: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    fragile_electronics_loading: Mapped[float] = mapped_column(Float, nullable=False, default=0.0025)
    high_value_threshold_tzs: Mapped[float] = mapped_column(Float, nullable=False, default=10000000.0)

    rules_json: Mapped[str] = mapped_column(Text, nullable=False)

    created_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    approved_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    activated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class AuthorityRule(Base):
    __tablename__ = "authority_rules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    version_code: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    role_name: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    max_declared_value_tzs: Mapped[float] = mapped_column(Float, nullable=False)
    allowed_products_json: Mapped[str] = mapped_column(Text, nullable=False)
    allowed_territories_json: Mapped[str] = mapped_column(Text, nullable=False)
    can_approve_risk_d: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    can_approve_risk_e: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="Active", nullable=False)
    effective_from: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    created_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    approved_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class CustomerParty(Base):
    __tablename__ = "customer_parties"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    party_type: Mapped[str] = mapped_column(String(20), nullable=False)  # sender | receiver
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    phone: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    email: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    consent_given: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    consent_recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Shipment(Base):
    __tablename__ = "shipments"
    __table_args__ = (
        UniqueConstraint("posta_tracking_id", name="uq_shipments_posta_tracking_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    insurance_ref: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    posta_tracking_id: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    product_code: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    shipment_type: Mapped[str] = mapped_column(String(20), nullable=False)
    territory: Mapped[str] = mapped_column(String(20), nullable=False)
    commodity: Mapped[str] = mapped_column(String(80), nullable=False)
    weight_kg: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    item_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    origin: Mapped[str] = mapped_column(String(120), nullable=False)
    destination: Mapped[str] = mapped_column(String(120), nullable=False)
    declared_value_tzs: Mapped[float] = mapped_column(Float, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    packaging_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    branch_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)

    sender_id: Mapped[int] = mapped_column(Integer, ForeignKey("customer_parties.id"), nullable=False)
    receiver_id: Mapped[int] = mapped_column(Integer, ForeignKey("customer_parties.id"), nullable=False)

    status: Mapped[str] = mapped_column(String(30), nullable=False, default="Pending", index=True)
    plan_code: Mapped[str] = mapped_column(String(30), nullable=False, default="STANDARD")
    contract_accepted: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    contract_version: Mapped[str] = mapped_column(String(60), nullable=False, default="LIPCAMS-CONTRACT-v1.0")
    contract_accepted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    delivery_status: Mapped[str] = mapped_column(String(30), nullable=False, default="BOOKED", index=True)
    idempotency_key: Mapped[Optional[str]] = mapped_column(String(120), unique=True, nullable=True)
    created_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    sender: Mapped["CustomerParty"] = relationship("CustomerParty", foreign_keys=[sender_id])
    receiver: Mapped["CustomerParty"] = relationship("CustomerParty", foreign_keys=[receiver_id])
    quotes: Mapped[List["Quote"]] = relationship("Quote", back_populates="shipment", order_by="desc(Quote.id)")
    decisions: Mapped[List["UnderwritingDecision"]] = relationship(
        "UnderwritingDecision", back_populates="shipment", order_by="desc(UnderwritingDecision.id)"
    )
    payments: Mapped[List["Payment"]] = relationship(
        "Payment", back_populates="shipment", order_by="desc(Payment.id)"
    )
    policy: Mapped[Optional["PolicyCertificate"]] = relationship(
        "PolicyCertificate", back_populates="shipment", uselist=False
    )
    claims: Mapped[List["Claim"]] = relationship("Claim", back_populates="shipment", order_by="desc(Claim.id)")
    events: Mapped[List["ShipmentEvent"]] = relationship(
        "ShipmentEvent", back_populates="shipment", order_by="desc(ShipmentEvent.id)"
    )
    media: Mapped[List["ShipmentMedia"]] = relationship(
        "ShipmentMedia", back_populates="shipment", order_by="desc(ShipmentMedia.id)"
    )
    handovers: Mapped[List["DeliveryHandover"]] = relationship(
        "DeliveryHandover", back_populates="shipment", order_by="desc(DeliveryHandover.id)"
    )


class Quote(Base):
    __tablename__ = "quotes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    quote_ref: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    shipment_id: Mapped[int] = mapped_column(Integer, ForeignKey("shipments.id"), nullable=False, index=True)
    tariff_version_id: Mapped[int] = mapped_column(Integer, ForeignKey("tariff_versions.id"), nullable=False)

    base_rate: Mapped[float] = mapped_column(Float, nullable=False)
    loading_rate: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    net_premium_tzs: Mapped[float] = mapped_column(Float, nullable=False)
    min_premium_applied: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    vat_tzs: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    stamp_duty_tzs: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    levy_tzs: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    total_premium_tzs: Mapped[float] = mapped_column(Float, nullable=False)
    currency: Mapped[str] = mapped_column(String(10), nullable=False, default="TZS")
    assumptions_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    valid_until: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    shipment: Mapped["Shipment"] = relationship("Shipment", back_populates="quotes")
    tariff_version: Mapped["TariffVersion"] = relationship("TariffVersion")


class UnderwritingDecision(Base):
    __tablename__ = "underwriting_decisions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    shipment_id: Mapped[int] = mapped_column(Integer, ForeignKey("shipments.id"), nullable=False, index=True)
    risk_class: Mapped[str] = mapped_column(String(5), nullable=False)
    referral_flags_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    decision: Mapped[str] = mapped_column(String(30), nullable=False)
    reason_code: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    reason_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    decider_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    authority_rule_version: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    escalated_to_role: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    decided_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    shipment: Mapped["Shipment"] = relationship("Shipment", back_populates="decisions")
    decider: Mapped[Optional["User"]] = relationship("User")


class Payment(Base):
    __tablename__ = "payments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    payment_ref: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    shipment_id: Mapped[int] = mapped_column(Integer, ForeignKey("shipments.id"), nullable=False, index=True)
    payer_name: Mapped[str] = mapped_column(String(150), nullable=False)
    channel: Mapped[str] = mapped_column(String(60), nullable=False)
    adapter_code: Mapped[str] = mapped_column(String(40), nullable=False, default="manual")
    external_tx_id: Mapped[str] = mapped_column(String(120), nullable=False)
    amount_tzs: Mapped[float] = mapped_column(Float, nullable=False)
    currency: Mapped[str] = mapped_column(String(10), nullable=False, default="TZS")
    reconciliation_status: Mapped[str] = mapped_column(String(30), nullable=False, default="Pending")
    reconciled_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    reconciled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    shipment: Mapped["Shipment"] = relationship("Shipment", back_populates="payments")
    reconciled_by: Mapped[Optional["User"]] = relationship("User")


class PolicyCertificate(Base):
    __tablename__ = "policies_certificates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    policy_no: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    shipment_id: Mapped[int] = mapped_column(Integer, ForeignKey("shipments.id"), unique=True, nullable=False)
    insurer_name: Mapped[str] = mapped_column(String(180), nullable=False)
    insured_name: Mapped[str] = mapped_column(String(150), nullable=False)
    cover_start: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    cover_end: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    insured_value_tzs: Mapped[float] = mapped_column(Float, nullable=False)
    liability_limit_tzs: Mapped[float] = mapped_column(Float, nullable=False)
    excess_terms: Mapped[str] = mapped_column(String(255), nullable=False)
    wording_version: Mapped[str] = mapped_column(String(80), nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="Active")
    verification_token: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    issued_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    cancelled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    cancellation_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    shipment: Mapped["Shipment"] = relationship("Shipment", back_populates="policy")
    issued_by: Mapped[Optional["User"]] = relationship("User")


class Claim(Base):
    __tablename__ = "claims"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    claim_no: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    shipment_id: Mapped[int] = mapped_column(Integer, ForeignKey("shipments.id"), nullable=False, index=True)
    policy_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("policies_certificates.id"), nullable=True)
    loss_type: Mapped[str] = mapped_column(String(40), nullable=False)
    incident_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    cause: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    submitted_portal: Mapped[str] = mapped_column(String(20), nullable=False, default="posta")
    submitted_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    reserve_tzs: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    approved_amount_tzs: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    assessment_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="Notice Received")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    shipment: Mapped["Shipment"] = relationship("Shipment", back_populates="claims")
    policy: Mapped[Optional["PolicyCertificate"]] = relationship("PolicyCertificate")
    documents: Mapped[List["ClaimDocument"]] = relationship(
        "ClaimDocument", back_populates="claim", order_by="desc(ClaimDocument.id)"
    )


class ClaimDocument(Base):
    __tablename__ = "claim_documents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    claim_id: Mapped[int] = mapped_column(Integer, ForeignKey("claims.id"), nullable=False, index=True)
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_path: Mapped[str] = mapped_column(String(500), nullable=False)
    content_type: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    uploaded_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    claim: Mapped["Claim"] = relationship("Claim", back_populates="documents")


class ShipmentEvent(Base):
    __tablename__ = "shipment_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    shipment_id: Mapped[int] = mapped_column(Integer, ForeignKey("shipments.id"), nullable=False, index=True)
    event_type: Mapped[str] = mapped_column(String(60), nullable=False)
    location: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(String(40), nullable=False, default="posta_webhook")
    event_timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    shipment: Mapped["Shipment"] = relationship("Shipment", back_populates="events")


class ShipmentMedia(Base):
    __tablename__ = "shipment_media"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    shipment_id: Mapped[int] = mapped_column(Integer, ForeignKey("shipments.id"), nullable=False, index=True)
    stage: Mapped[str] = mapped_column(String(30), nullable=False, default="DISPATCH")
    # DISPATCH | TRANSIT | DELIVERY_OK | DELIVERY_DISPUTE
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_path: Mapped[str] = mapped_column(String(500), nullable=False)
    content_type: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    caption: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    uploaded_by_name: Mapped[str] = mapped_column(String(120), nullable=False, default="POSTA Officer")
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    shipment: Mapped["Shipment"] = relationship("Shipment", back_populates="media")


class DeliveryHandover(Base):
    __tablename__ = "delivery_handovers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    shipment_id: Mapped[int] = mapped_column(Integer, ForeignKey("shipments.id"), nullable=False, index=True)
    token: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    otp_code: Mapped[str] = mapped_column(String(12), nullable=False)
    failed_attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="ACTIVE", index=True)
    # ACTIVE | EXPIRED | CONFIRMED_OK | DISPUTED | SUPERSEDED
    receiver_name_signed: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    receiver_id_number: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    handover_mode: Mapped[str] = mapped_column(String(30), nullable=False, default="CUSTOMER_QR")
    # CUSTOMER_QR | POSTA_ASSISTED
    assisted_by_name: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    condition_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    claim_no: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    created_by_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    confirmed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    client_ip: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)

    shipment: Mapped["Shipment"] = relationship("Shipment", back_populates="handovers")


class MakerCheckerRequest(Base):
    __tablename__ = "maker_checker_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    request_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    target_entity_type: Mapped[str] = mapped_column(String(40), nullable=False)
    target_entity_id: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    payload_json: Mapped[str] = mapped_column(Text, nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="Pending", index=True)
    maker_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False)
    checker_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    checker_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    decided_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    maker: Mapped["User"] = relationship("User", foreign_keys=[maker_id])
    checker: Mapped[Optional["User"]] = relationship("User", foreign_keys=[checker_id])


class AuditEvent(Base):
    __tablename__ = "audit_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    actor_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    actor_username: Mapped[str] = mapped_column(String(80), nullable=False)
    actor_role: Mapped[str] = mapped_column(String(40), nullable=False)
    action: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    object_type: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    object_id: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    before_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    after_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    correlation_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    ip_address: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)


class NotificationLog(Base):
    __tablename__ = "notification_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    shipment_id: Mapped[Optional[int]] = mapped_column(Integer, ForeignKey("shipments.id"), nullable=True, index=True)
    channel: Mapped[str] = mapped_column(String(20), nullable=False, default="SMS")  # SMS | WHATSAPP
    recipient_phone: Mapped[str] = mapped_column(String(60), nullable=False)
    recipient_name: Mapped[str] = mapped_column(String(150), nullable=False)
    event_type: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    message_body: Mapped[str] = mapped_column(Text, nullable=False)
    provider_adapter: Mapped[str] = mapped_column(String(50), nullable=False, default="beem_africa_ready")
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="PREVIEW_LOGGED")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)


class CommissionConfig(Base):
    __tablename__ = "commission_configs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    # Mapped to existing DB column for seamless SQLite compatibility; represents LÖWE Claims Reserve Pool
    claims_reserve_rate: Mapped[float] = mapped_column("nic_share_rate", Float, nullable=False, default=0.70)
    lowe_share_rate: Mapped[float] = mapped_column(Float, nullable=False, default=0.20)
    posta_share_rate: Mapped[float] = mapped_column(Float, nullable=False, default=0.10)
    updated_by_name: Mapped[str] = mapped_column(String(120), nullable=False, default="System Default")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class UserSession(Base):
    __tablename__ = "user_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    session_id: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    ip_address: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    user_agent: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    last_activity_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    revoked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_reason: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)


class RateLimitHit(Base):
    __tablename__ = "rate_limit_hits"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    bucket_key: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    window_start: Mapped[int] = mapped_column(Integer, nullable=False)
    hit_count: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    __table_args__ = (UniqueConstraint("bucket_key", name="uq_rate_limit_bucket_key"),)

