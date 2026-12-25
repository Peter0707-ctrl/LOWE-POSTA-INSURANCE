import math
import re
from datetime import datetime
from typing import Any, List, Optional

from pydantic import BaseModel, Field, field_validator


# --- Auth & Users ---

class LoginRequest(BaseModel):
    username: str
    password: str
    mfa_code: Optional[str] = None
    website_hp: Optional[str] = None  # Invisible anti-bot honeypot field
    turnstile_token: Optional[str] = None


class DemoSwitchRequest(BaseModel):
    username: str


class UserSummary(BaseModel):
    id: int
    username: str
    email: str
    full_name: str
    role: str
    portal: str
    branch_name: Optional[str] = None
    avatar_url: Optional[str] = None
    mfa_enabled: bool = False
    delegated_max_value_tzs: Optional[float] = None


class ProfileUpdateRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=128)
    email: str = Field(..., min_length=5, max_length=128)
    branch_name: Optional[str] = Field(default=None, max_length=120)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserSummary
    demo_mode: bool = True


class MfaSetupResponse(BaseModel):
    secret: str
    otpauth_uri: str


class MfaVerifyRequest(BaseModel):
    code: str


# --- Shipments & Quotes ---

PRODUCT_CODES = {"LPA", "IPA", "LCG", "ICG", "FCG", "HVC", "SPC", "LTR"}


class ShipmentCreateRequest(BaseModel):
    posta_tracking_id: Optional[str] = Field(default=None, max_length=80)
    product_code: Optional[str] = Field(default=None, max_length=10)
    shipment_type: str = Field(..., pattern="^(Parcel|Cargo|Letter)$")
    territory: str = Field(..., pattern="^(Local|International)$")
    commodity: str = Field(..., min_length=2, max_length=80)
    sender_name: str = Field(..., min_length=2, max_length=150)
    sender_phone: Optional[str] = None
    sender_email: Optional[str] = None
    receiver_name: str = Field(..., min_length=2, max_length=150)
    receiver_phone: Optional[str] = None
    receiver_email: Optional[str] = None
    origin: str = Field(..., min_length=2, max_length=120)
    destination: str = Field(..., min_length=2, max_length=120)
    weight_kg: float = Field(default=1.0, ge=0.0)
    item_count: int = Field(default=1, ge=1, le=10000)
    declared_value_tzs: float = Field(..., gt=0)
    description: Optional[str] = None
    packaging_notes: Optional[str] = None
    branch_name: Optional[str] = None
    plan_code: str = Field(default="STANDARD", pattern="^(STANDARD|COMPREHENSIVE|FRAGILE_SHIELD)$")
    contract_accepted: bool = True
    consent_given: bool = True

    @field_validator("posta_tracking_id")
    @classmethod
    def clean_tracking(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip().upper()
        if not cleaned:
            return None
        if len(cleaned) < 3:
            raise ValueError("Tracking ID must be at least 3 characters (or leave blank to auto-generate)")
        return cleaned

    @field_validator("product_code")
    @classmethod
    def validate_product_code(cls, v: Optional[str]) -> Optional[str]:
        if v is None or v == "":
            return None
        v = v.strip().upper()
        if v not in PRODUCT_CODES:
            raise ValueError(f"Unsupported product_code. Must be one of {sorted(PRODUCT_CODES)}")
        return v


class QuoteEstimateRequest(BaseModel):
    product_code: Optional[str] = None
    plan_code: str = Field(default="STANDARD", pattern="^(STANDARD|COMPREHENSIVE|FRAGILE_SHIELD)$")
    shipment_type: str = Field(..., pattern="^(Parcel|Cargo|Letter)$")
    territory: str = Field(..., pattern="^(Local|International)$")
    commodity: str
    item_count: int = Field(default=1, ge=1, le=10000)
    declared_value_tzs: float = Field(..., gt=0)
    sender_name: Optional[str] = None
    destination: Optional[str] = None


class QuoteOut(BaseModel):
    id: int
    quote_ref: str
    tariff_version_code: str
    tariff_is_illustrative: bool
    product_code: str
    base_rate: float
    loading_rate: float
    net_premium_tzs: float
    min_premium_applied: bool
    vat_tzs: float
    stamp_duty_tzs: float
    levy_tzs: float
    total_premium_tzs: float
    currency: str
    risk_class: str
    referral_flags: List[str]
    valid_until: datetime
    created_at: datetime


class DecisionOut(BaseModel):
    id: int
    risk_class: str
    referral_flags: List[str]
    decision: str
    reason_code: Optional[str] = None
    reason_notes: Optional[str] = None
    decider_name: Optional[str] = None
    decider_role: Optional[str] = None
    authority_rule_version: Optional[str] = None
    escalated_to_role: Optional[str] = None
    decided_at: datetime


class PaymentOut(BaseModel):
    id: int
    payment_ref: str
    shipment_id: int
    insurance_ref: Optional[str] = None
    payer_name: str
    channel: str
    adapter_code: str
    external_tx_id: str
    amount_tzs: float
    currency: str
    reconciliation_status: str
    reconciled_by_name: Optional[str] = None
    reconciled_at: Optional[datetime] = None
    notes: Optional[str] = None
    created_at: datetime


class PolicyOut(BaseModel):
    id: int
    policy_no: str
    shipment_id: int
    insurance_ref: str
    posta_tracking_id: str
    product_code: str
    insurer_name: str
    insured_name: str
    cover_start: datetime
    cover_end: datetime
    insured_value_tzs: float
    liability_limit_tzs: float
    excess_terms: str
    wording_version: str
    status: str
    verification_token: str
    issued_at: datetime
    cancelled_at: Optional[datetime] = None
    cancellation_reason: Optional[str] = None


class PolicyVerificationOut(BaseModel):
    """Data-minimized public/API verification response (Spec Section 10)."""
    policy_no: str
    status: str
    valid: bool
    product_code: str
    territory: str
    cover_start: datetime
    cover_end: datetime
    insured_masked: str
    insurer_name: str
    wording_version: str
    issued_at: datetime


class ShipmentEventOut(BaseModel):
    id: int
    event_type: str
    location: Optional[str] = None
    notes: Optional[str] = None
    source: str
    event_timestamp: datetime
    received_at: datetime


class ShipmentMediaOut(BaseModel):
    id: int
    stage: str
    filename: str
    url: str
    caption: Optional[str] = None
    uploaded_by_name: str
    uploaded_at: datetime


class HandoverSummaryOut(BaseModel):
    id: int
    token: str
    otp_code: str
    status: str
    expires_at: datetime
    handover_url: str
    qr_image_url: str
    receiver_name_signed: Optional[str] = None
    condition_notes: Optional[str] = None
    claim_no: Optional[str] = None
    confirmed_at: Optional[datetime] = None


class ShipmentDetailOut(BaseModel):
    id: int
    insurance_ref: str
    posta_tracking_id: str
    product_code: str
    plan_code: str = "STANDARD"
    contract_accepted: bool = True
    contract_version: str = "LIPCAMS-CONTRACT-v1.0"
    contract_accepted_at: Optional[datetime] = None
    delivery_status: str = "BOOKED"
    shipment_type: str
    territory: str
    commodity: str
    weight_kg: float
    item_count: int = 1
    origin: str
    destination: str
    declared_value_tzs: float
    description: Optional[str] = None
    packaging_notes: Optional[str] = None
    branch_name: Optional[str] = None
    status: str
    sender_name: str
    sender_phone: Optional[str] = None
    sender_email: Optional[str] = None
    receiver_name: str
    receiver_phone: Optional[str] = None
    receiver_email: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    latest_quote: Optional[QuoteOut] = None
    latest_decision: Optional[DecisionOut] = None
    decisions: List[DecisionOut] = []
    payments: List[PaymentOut] = []
    policy: Optional[PolicyOut] = None
    events: List[ShipmentEventOut] = []
    media: List[ShipmentMediaOut] = []
    latest_handover: Optional[HandoverSummaryOut] = None


# --- Underwriting Actions ---

class UnderwritingDecisionRequest(BaseModel):
    decision: str = Field(..., pattern="^(Approved|Declined|Referred)$")
    reason_code: str = Field(..., min_length=2, max_length=60)
    reason_notes: Optional[str] = None


# --- Payments & Cover Confirmation ---

class PaymentCreateRequest(BaseModel):
    shipment_id: Optional[int] = None
    insurance_ref: Optional[str] = None
    payer_name: str = Field(..., min_length=2, max_length=150)
    channel: str = Field(..., min_length=2, max_length=60)
    adapter_code: str = Field(default="manual")
    external_tx_id: str = Field(..., min_length=2, max_length=120)
    amount_tzs: float = Field(..., gt=0)
    notes: Optional[str] = None


class PaymentReconcileRequest(BaseModel):
    notes: Optional[str] = None


class CoverConfirmRequest(BaseModel):
    payer_name: Optional[str] = None
    channel: str = "POSTA Settlement"
    adapter_code: str = "posta_settlement"
    external_tx_id: Optional[str] = None
    amount_tzs: Optional[float] = None
    confirm_policy_conditions: bool = True
    issue_certificate_if_ready: bool = True


class CertificateIssueRequest(BaseModel):
    cover_days: int = Field(default=30, ge=1, le=365)
    excess_terms: Optional[str] = None
    insurer_name: Optional[str] = None


# --- Claims ---

class ClaimNoticeRequest(BaseModel):
    reference: str = Field(..., min_length=3, max_length=80)  # policy_no, insurance_ref, or posta_tracking_id
    loss_type: str = Field(..., pattern="^(Lost|Damaged|Delayed|Short delivery)$")
    incident_date: Optional[datetime] = None
    cause: Optional[str] = Field(default=None, max_length=250)
    description: str = Field(..., min_length=5, max_length=5000)


class ClaimUpdateRequest(BaseModel):
    status: Optional[str] = Field(default=None, pattern="^(Notice Received|Under Assessment|Approved|Rejected|Settled)$")
    reserve_tzs: Optional[float] = Field(default=None, ge=0)
    approved_amount_tzs: Optional[float] = Field(default=None, ge=0)
    assessment_notes: Optional[str] = Field(default=None, max_length=5000)


class ClaimDocumentOut(BaseModel):
    id: int
    filename: str
    content_type: Optional[str] = None
    size_bytes: int
    uploaded_at: datetime


class ClaimOut(BaseModel):
    id: int
    claim_no: str
    shipment_id: int
    insurance_ref: str
    posta_tracking_id: str
    policy_no: Optional[str] = None
    loss_type: str
    incident_date: datetime
    cause: Optional[str] = None
    description: str
    submitted_portal: str
    reserve_tzs: float
    approved_amount_tzs: Optional[float] = None
    assessment_notes: Optional[str] = None
    status: str
    documents: List[ClaimDocumentOut] = []
    created_at: datetime
    updated_at: datetime


# --- Webhooks ---

class ShipmentWebhookEventRequest(BaseModel):
    tracking_id: str
    event_type: str
    location: Optional[str] = None
    notes: Optional[str] = None
    event_timestamp: Optional[datetime] = None


# --- Tariffs, Authority, Maker-Checker ---

class TariffProposalRequest(BaseModel):
    version_code: str = Field(..., min_length=2, max_length=40)
    name: str = Field(..., min_length=3, max_length=150)
    is_illustrative: bool = False
    min_premium_tzs: float = Field(..., ge=0)
    vat_rate: float = Field(default=0.0, ge=0, le=1)
    stamp_duty_tzs: float = Field(default=0.0, ge=0)
    regulatory_levy_rate: float = Field(default=0.0, ge=0, le=1)
    fragile_electronics_loading: float = Field(default=0.0025, ge=0, le=0.5)
    high_value_threshold_tzs: float = Field(default=10000000.0, gt=0)
    product_rates: dict[str, float]
    restricted_commodities: List[str] = []
    reason: str = Field(..., min_length=3, max_length=1000)

    @field_validator("product_rates")
    @classmethod
    def validate_product_rates(cls, val: dict[str, float]) -> dict[str, float]:
        if not val:
            raise ValueError("product_rates must contain at least one product rate.")
        for code, rate in val.items():
            if not re.match(r"^[A-Z0-9_]{2,12}$", code):
                raise ValueError(f"Invalid product rate key '{code}'.")
            if not math.isfinite(rate) or rate < 0.0 or rate > 1.0:
                raise ValueError(f"Rate for '{code}' must be between 0.0 and 1.0.")
        return val


class AuthorityProposalRequest(BaseModel):
    version_code: str = Field(..., min_length=2, max_length=40)
    role_name: str
    max_declared_value_tzs: float = Field(..., gt=0)
    allowed_products: List[str]
    allowed_territories: List[str]
    can_approve_risk_d: bool = False
    can_approve_risk_e: bool = False
    reason: str = Field(..., min_length=3)


class PolicyCancelProposalRequest(BaseModel):
    policy_no: str
    reason: str = Field(..., min_length=5)


class PaymentRefundProposalRequest(BaseModel):
    payment_id: int
    reason: str = Field(..., min_length=5)


class MakerCheckerDecisionRequest(BaseModel):
    approve: bool
    notes: Optional[str] = None


class MakerCheckerOut(BaseModel):
    id: int
    request_type: str
    target_entity_type: str
    target_entity_id: Optional[str] = None
    payload: Any
    reason: str
    status: str
    maker_name: str
    maker_role: str
    checker_name: Optional[str] = None
    checker_notes: Optional[str] = None
    created_at: datetime
    decided_at: Optional[datetime] = None


class AuditEventOut(BaseModel):
    id: int
    actor_username: str
    actor_role: str
    action: str
    object_type: str
    object_id: str
    before: Any = None
    after: Any = None
    correlation_id: str
    ip_address: Optional[str] = None
    created_at: datetime
