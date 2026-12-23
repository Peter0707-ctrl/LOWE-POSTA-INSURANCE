import json
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import List, Optional, Tuple

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.entities import AuthorityRule, CustomerParty, Shipment, TariffVersion, User


DEFAULT_RESTRICTED_COMMODITIES = [
    "Cash / Currency",
    "Dangerous Goods / Explosives",
    "Firearms / Weapons",
    "Perishable Unrefrigerated",
    "Restricted / Excluded",
]

DEFAULT_RESTRICTED_DESTINATIONS = [
    "Somalia",
    "Syria",
    "North Korea",
    "Yemen",
]

COVERAGE_PLANS: dict[str, dict] = {
    "STANDARD": {
        "code": "STANDARD",
        "name_en": "Standard Transit Cover",
        "name_sw": "Bima ya Msingi ya Usafirishaji",
        "rate_adjustment": 0.0,
        "excess_terms": "5% of claim amount, minimum TZS 25,000",
        "covered_perils_en": [
            "Total loss of parcel/cargo while in POSTA custody",
            "Theft or hijacking during insured transit",
            "Fire, flood, or vehicle accident during carriage",
        ],
        "covered_perils_sw": [
            "Upotevu kamili wa kifurushi/mzigo ukiwa chini ya POSTA",
            "Wizi au utekaji wakati wa usafirishaji uliolindwa",
            "Moto, mafuriko, au ajali ya chombo cha usafiri",
        ],
        "exclusions_en": [
            "Inadequate or unverified packaging for fragile goods",
            "Inherent vice, perishable spoilage, or undeclared restricted items",
            "Damage reported after customer QR/OTP handover sign-off at POSTA counter",
        ],
        "exclusions_sw": [
            "Ufungashaji dhaifu usiohakikiwa kwa bidhaa zinazovunjika",
            "Kuharibika kiasili au bidhaa zilizopigwa marufuku zisizotangazwa",
            "Uharibifu unaoripotiwa baada ya mteja kusaini kupokea mzigo kwa QR/OTP",
        ],
    },
    "COMPREHENSIVE": {
        "code": "COMPREHENSIVE",
        "name_en": "Comprehensive All-Risks Cover",
        "name_sw": "Bima Kamili ya Hatari Zote",
        "rate_adjustment": 0.0035,
        "excess_terms": "5% of claim amount, minimum TZS 25,000",
        "covered_perils_en": [
            "All Standard Transit Cover perils",
            "Partial accidental damage & handling breakage during transit",
            "Short delivery, pilferage, and verified transit delay loss",
        ],
        "covered_perils_sw": [
            "Ulinzi wote wa Bima ya Msingi",
            "Uharibifu wa sehemu na kuvunjika wakati wa kushughulikia mzigo",
            "Upungufu wa mzigo (Short delivery) na wizi wa sehemu",
        ],
        "exclusions_en": [
            "Inadequate or unverified packaging for fragile goods",
            "Consequential commercial loss or undeclared restricted goods",
            "Damage reported after customer QR/OTP handover sign-off at POSTA counter",
        ],
        "exclusions_sw": [
            "Ufungashaji dhaifu usiohakikiwa kwa bidhaa nyeti",
            "Hasara ya kibiashara isiyo ya moja kwa moja au bidhaa zilizozuiliwa",
            "Uharibifu unaoripotiwa baada ya mteja kusaini kupokea kwa QR/OTP",
        ],
    },
    "FRAGILE_SHIELD": {
        "code": "FRAGILE_SHIELD",
        "name_en": "Fragile & High-Value Shield",
        "name_sw": "Ulinzi Maalum wa Mizigo Nyeti & Thamani Kubwa",
        "rate_adjustment": 0.0050,
        "excess_terms": "10% of claim amount, minimum TZS 50,000 (Mandatory Dispatch Photo Inspection)",
        "covered_perils_en": [
            "Enhanced All-Risks transit protection for glassware, electronics, medical & high-value goods",
            "Tamper-evident seal & pre-dispatch photographic condition guarantee",
            "Priority claims assessment on QR/OTP counter-verified dispute",
        ],
        "covered_perils_sw": [
            "Ulinzi wa ziada kwa vioo, vifaa vya kielektroniki, maabara na mizigo ya thamani kubwa",
            "Uthibitisho wa picha za ufungashaji kabla ya mzigo kuondoka POSTA",
            "Kipaumbele cha tathmini ya dai likiripotiwa kupitia QR/OTP kaunta ya POSTA",
        ],
        "exclusions_en": [
            "Absence of mandatory pre-dispatch packaging photos at POSTA origin",
            "Pre-existing defects visible in dispatch photos or mechanical internal failure",
            "Any damage claimed after customer signs Good Condition via QR/OTP handover",
        ],
        "exclusions_sw": [
            "Kukosekana kwa picha za lazima za ufungashaji kabla ya mzigo kuondoka POSTA",
            "Kasoro za awali zinazoonekana kwenye picha za dispatch au hitilafu ya ndani ya kiufundi",
            "Madai yoyote baada ya mteja kuthibitisha mzigo uko sawa kupitia QR/OTP",
        ],
    },
}


@dataclass
class QuoteCalculation:
    tariff: TariffVersion
    product_code: str
    plan_code: str
    base_rate: float
    loading_rate: float
    plan_rate: float
    net_premium_tzs: float
    min_premium_applied: bool
    vat_tzs: float
    stamp_duty_tzs: float
    levy_tzs: float
    total_premium_tzs: float
    risk_class: str
    referral_flags: List[str]
    excess_terms: str
    assumptions: dict


def get_active_tariff(db: Session) -> TariffVersion:
    tariff = (
        db.query(TariffVersion)
        .filter(TariffVersion.status == "Active")
        .order_by(TariffVersion.id.desc())
        .first()
    )
    if not tariff:
        raise HTTPException(status_code=500, detail="No active tariff version configured")
    return tariff


def get_plan(plan_code: Optional[str]) -> dict:
    key = (plan_code or "STANDARD").strip().upper()
    return COVERAGE_PLANS.get(key, COVERAGE_PLANS["STANDARD"])


def derive_product_code(
    *,
    requested_code: Optional[str],
    shipment_type: str,
    territory: str,
    commodity: str,
    declared_value_tzs: float,
    high_value_threshold_tzs: float,
    restricted_commodities: List[str],
) -> str:
    if requested_code:
        return requested_code.upper()
    if shipment_type == "Letter":
        return "LTR"
    if commodity in restricted_commodities or commodity == "Special / Restricted":
        return "SPC"
    if declared_value_tzs >= high_value_threshold_tzs or commodity == "High-value goods":
        return "HVC"
    if commodity == "Fragile goods" and shipment_type == "Cargo":
        return "FCG"
    if shipment_type == "Parcel":
        return "LPA" if territory == "Local" else "IPA"
    return "LCG" if territory == "Local" else "ICG"


def check_daily_accumulation(
    db: Session,
    *,
    sender_name: Optional[str],
    new_value_tzs: float,
    accumulation_limit_tzs: float,
) -> Tuple[bool, float]:
    if not sender_name or not sender_name.strip():
        return False, new_value_tzs
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    existing = (
        db.query(Shipment)
        .join(CustomerParty, Shipment.sender_id == CustomerParty.id)
        .filter(
            CustomerParty.full_name.ilike(sender_name.strip()),
            Shipment.created_at >= today_start,
            Shipment.status.notin_(["Declined", "Cancelled"]),
        )
        .all()
    )
    cumulative = sum(float(s.declared_value_tzs) for s in existing) + float(new_value_tzs)
    return cumulative > accumulation_limit_tzs, cumulative


def classify_risk(
    *,
    product_code: str,
    commodity: str,
    territory: str,
    declared_value_tzs: float,
    high_value_threshold_tzs: float,
    restricted_commodities: List[str],
    destination: Optional[str] = None,
    restricted_destinations: Optional[List[str]] = None,
    accumulation_exceeded: bool = False,
) -> Tuple[str, List[str]]:
    flags: List[str] = []
    lower_restricted = {c.lower() for c in restricted_commodities}
    dest_lower = (destination or "").strip().lower()
    restricted_dests = [d.lower() for d in (restricted_destinations or DEFAULT_RESTRICTED_DESTINATIONS)]

    route_restricted = bool(dest_lower and any(rd in dest_lower for rd in restricted_dests))
    if route_restricted:
        flags.append("RESTRICTED_ROUTE")

    if accumulation_exceeded:
        flags.append("ACCUMULATION_LIMIT_EXCEEDED")

    if (
        commodity.lower() in lower_restricted
        or commodity == "Special / Restricted"
        or product_code == "SPC"
        or route_restricted
    ):
        if not route_restricted:
            flags.append("RESTRICTED_OR_SPECIAL_CARGO")
        if declared_value_tzs >= high_value_threshold_tzs:
            flags.append("HIGH_VALUE_THRESHOLD_EXCEEDED")
        return "E", flags

    if (
        declared_value_tzs >= high_value_threshold_tzs
        or commodity == "High-value goods"
        or product_code == "HVC"
        or accumulation_exceeded
    ):
        if declared_value_tzs >= high_value_threshold_tzs or commodity == "High-value goods" or product_code == "HVC":
            flags.append("HIGH_VALUE_THRESHOLD_EXCEEDED")
        if territory == "International":
            flags.append("CROSS_BORDER_HIGH_VALUE")
        return "D", flags

    if commodity in {"Fragile goods", "Electronics", "Machinery / equipment"} or product_code == "FCG":
        if commodity == "Fragile goods" or product_code == "FCG":
            flags.append("FRAGILE_DISPATCH_PHOTO_REQUIRED")
        return "C", flags

    if commodity == "Documents":
        return "A", flags

    return "B", flags


def calculate_quote(
    db: Session,
    *,
    requested_product_code: Optional[str],
    shipment_type: str,
    territory: str,
    commodity: str,
    declared_value_tzs: float,
    plan_code: Optional[str] = "STANDARD",
    item_count: int = 1,
    sender_name: Optional[str] = None,
    destination: Optional[str] = None,
) -> QuoteCalculation:
    from app.core.config import settings

    tariff = get_active_tariff(db)
    rules = json.loads(tariff.rules_json)
    product_rates: dict = rules.get("product_rates", {})
    restricted: List[str] = rules.get("restricted_commodities", DEFAULT_RESTRICTED_COMMODITIES)
    restricted_dests: List[str] = rules.get("restricted_destinations", DEFAULT_RESTRICTED_DESTINATIONS)
    accum_limit = float(rules.get("daily_accumulation_limit_tzs", 15000000.0))
    letter_fee = float(rules.get("letter_flat_fee_tzs", settings.LETTER_FLAT_FEE_TZS))
    qty = max(1, int(item_count or 1))

    plan = get_plan(plan_code)

    product_code = derive_product_code(
        requested_code=requested_product_code,
        shipment_type=shipment_type,
        territory=territory,
        commodity=commodity,
        declared_value_tzs=declared_value_tzs,
        high_value_threshold_tzs=tariff.high_value_threshold_tzs,
        restricted_commodities=restricted,
    )

    # Letter ("Barua") flat-rate charge: TZS 550 per letter
    if shipment_type == "Letter" or product_code == "LTR":
        base_rate = 0.0
        loading_rate = 0.0
        plan_rate = 0.0
        min_applied = False
        net_premium = round(letter_fee * qty, 2)
        vat_tzs = round(net_premium * float(tariff.vat_rate), 2)
        levy_tzs = round(net_premium * float(tariff.regulatory_levy_rate), 2)
        stamp_duty_tzs = round(float(tariff.stamp_duty_tzs), 2)
        total_premium = round(net_premium + vat_tzs + levy_tzs + stamp_duty_tzs, 2)
        excess_terms = "Fixed flat fee of TZS 550 per letter (Barua)"
        assumptions = {
            "tariff_version": tariff.version_code,
            "is_illustrative": tariff.is_illustrative,
            "plan_code": plan["code"],
            "letter_flat_fee_tzs": letter_fee,
            "item_count": qty,
            "base_rate": 0.0,
            "loading_rate": 0.0,
            "plan_rate": 0.0,
            "min_premium_tzs": letter_fee,
            "vat_rate": tariff.vat_rate,
            "regulatory_levy_rate": tariff.regulatory_levy_rate,
            "stamp_duty_tzs": tariff.stamp_duty_tzs,
            "excess_terms": excess_terms,
        }
        return QuoteCalculation(
            tariff=tariff,
            product_code="LTR",
            plan_code=plan["code"],
            base_rate=0.0,
            loading_rate=0.0,
            plan_rate=0.0,
            net_premium_tzs=net_premium,
            min_premium_applied=False,
            vat_tzs=vat_tzs,
            stamp_duty_tzs=stamp_duty_tzs,
            levy_tzs=levy_tzs,
            total_premium_tzs=total_premium,
            risk_class="A",
            referral_flags=[],
            excess_terms=excess_terms,
            assumptions=assumptions,
        )

    if product_code in product_rates:
        base_rate = float(product_rates[product_code])
    else:
        fallback_code = (
            ("LPA" if territory == "Local" else "IPA")
            if shipment_type == "Parcel"
            else ("LCG" if territory == "Local" else "ICG")
        )
        base_rate = float(product_rates.get(fallback_code, 0.01))

    # Separate realistic actuarial loadings for Fragile vs Electronics
    fragile_loading = float(rules.get("fragile_loading", 0.010))
    electronics_loading = float(rules.get("electronics_loading", 0.005))

    loading_rate = 0.0
    if commodity == "Fragile goods" or product_code == "FCG":
        loading_rate = fragile_loading
    elif commodity == "Electronics":
        loading_rate = electronics_loading

    plan_rate = float(plan["rate_adjustment"])
    effective_rate = base_rate + loading_rate + plan_rate

    raw_net = round(declared_value_tzs * effective_rate)
    min_applied = raw_net < tariff.min_premium_tzs
    net_premium = float(max(raw_net, tariff.min_premium_tzs))

    vat_tzs = round(net_premium * float(tariff.vat_rate), 2)
    levy_tzs = round(net_premium * float(tariff.regulatory_levy_rate), 2)
    stamp_duty_tzs = round(float(tariff.stamp_duty_tzs), 2)
    total_premium = round(net_premium + vat_tzs + levy_tzs + stamp_duty_tzs, 2)

    accum_exceeded, cumulative_val = check_daily_accumulation(
        db,
        sender_name=sender_name,
        new_value_tzs=declared_value_tzs,
        accumulation_limit_tzs=accum_limit,
    )

    risk_class, referral_flags = classify_risk(
        product_code=product_code,
        commodity=commodity,
        territory=territory,
        declared_value_tzs=declared_value_tzs,
        high_value_threshold_tzs=tariff.high_value_threshold_tzs,
        restricted_commodities=restricted,
        destination=destination,
        restricted_destinations=restricted_dests,
        accumulation_exceeded=accum_exceeded,
    )

    excess_terms = plan["excess_terms"]
    if (commodity == "Fragile goods" or product_code == "FCG") and plan["code"] != "FRAGILE_SHIELD":
        excess_terms = "10% of claim amount, minimum TZS 50,000 (Fragile Risk Terms)"

    assumptions = {
        "tariff_version": tariff.version_code,
        "is_illustrative": tariff.is_illustrative,
        "plan_code": plan["code"],
        "base_rate": base_rate,
        "loading_rate": loading_rate,
        "plan_rate": plan_rate,
        "min_premium_tzs": tariff.min_premium_tzs,
        "vat_rate": tariff.vat_rate,
        "regulatory_levy_rate": tariff.regulatory_levy_rate,
        "stamp_duty_tzs": tariff.stamp_duty_tzs,
        "high_value_threshold_tzs": tariff.high_value_threshold_tzs,
        "daily_accumulation_limit_tzs": accum_limit,
        "sender_daily_cumulative_tzs": cumulative_val,
        "excess_terms": excess_terms,
    }

    return QuoteCalculation(
        tariff=tariff,
        product_code=product_code,
        plan_code=plan["code"],
        base_rate=base_rate,
        loading_rate=loading_rate + plan_rate,
        plan_rate=plan_rate,
        net_premium_tzs=net_premium,
        min_premium_applied=min_applied,
        vat_tzs=vat_tzs,
        stamp_duty_tzs=stamp_duty_tzs,
        levy_tzs=levy_tzs,
        total_premium_tzs=total_premium,
        risk_class=risk_class,
        referral_flags=referral_flags,
        excess_terms=excess_terms,
        assumptions=assumptions,
    )


def get_effective_authority(db: Session, user: User) -> Optional[dict]:
    rule = (
        db.query(AuthorityRule)
        .filter(AuthorityRule.role_name == user.role, AuthorityRule.status == "Active")
        .order_by(AuthorityRule.id.desc())
        .first()
    )
    if not rule:
        return None
    max_val = (
        user.delegated_max_value_tzs
        if user.delegated_max_value_tzs is not None
        else rule.max_declared_value_tzs
    )
    products = (
        json.loads(user.allowed_products_json)
        if user.allowed_products_json
        else json.loads(rule.allowed_products_json)
    )
    territories = (
        json.loads(user.allowed_territories_json)
        if user.allowed_territories_json
        else json.loads(rule.allowed_territories_json)
    )
    return {
        "version_code": rule.version_code,
        "role_name": rule.role_name,
        "max_declared_value_tzs": float(max_val),
        "allowed_products": products,
        "allowed_territories": territories,
        "can_approve_risk_d": bool(rule.can_approve_risk_d),
        "can_approve_risk_e": bool(rule.can_approve_risk_e),
    }


def check_approval_authority(
    db: Session,
    *,
    user: User,
    shipment: Shipment,
    risk_class: str,
) -> Tuple[bool, Optional[str], Optional[str]]:
    """Returns (allowed, denial_reason, authority_version)."""
    auth = get_effective_authority(db, user)
    if not auth:
        return False, f"Role '{user.role}' does not hold delegated underwriting approval authority.", None

    version = auth["version_code"]

    if shipment.product_code not in auth["allowed_products"]:
        return (
            False,
            f"Product '{shipment.product_code}' is outside your delegated authority scope ({', '.join(auth['allowed_products'])}).",
            version,
        )

    if shipment.territory not in auth["allowed_territories"]:
        return (
            False,
            f"Territory '{shipment.territory}' is outside your delegated authority scope.",
            version,
        )

    if shipment.declared_value_tzs > auth["max_declared_value_tzs"]:
        return (
            False,
            f"Declared value TZS {shipment.declared_value_tzs:,.0f} exceeds your delegated authority limit of TZS {auth['max_declared_value_tzs']:,.0f}. Refer to Senior Underwriter.",
            version,
        )

    if risk_class == "D" and not auth["can_approve_risk_d"]:
        return (
            False,
            "Risk Class D (High-Value / Accumulation) requires mandatory referral to a Senior Underwriter.",
            version,
        )

    if risk_class == "E" and not auth["can_approve_risk_e"]:
        return (
            False,
            "Risk Class E (Restricted / Special Cargo / Restricted Route) cannot be approved under your authority. Decline or escalate to Senior Underwriter / Principal Insurer.",
            version,
        )

    return True, None, version
