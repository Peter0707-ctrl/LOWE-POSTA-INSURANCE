import json
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.deps import ActorContext
from app.core.security import hash_api_key, hash_password
from app.models.entities import (
    ApiClient,
    AuthorityRule,
    CustomerParty,
    Payment,
    Quote,
    Shipment,
    ShipmentEvent,
    TariffVersion,
    UnderwritingDecision,
    User,
)
from app.services.audit import log_audit
from app.services.certificate import issue_certificate
from app.services.sequence import generate_insurance_ref, generate_payment_ref, generate_quote_ref
from app.services.underwriting import (
    DEFAULT_RESTRICTED_COMMODITIES,
    DEFAULT_RESTRICTED_DESTINATIONS,
    calculate_quote,
)


DEMO_USERS = [
    {
        "username": "posta_officer",
        "email": "branch.dar@posta.co.tz",
        "full_name": "Amina Juma (POSTA Dar Central)",
        "role": "posta_branch",
        "portal": "posta",
        "branch_name": "Dar es Salaam GPO",
    },
    {
        "username": "posta_admin",
        "email": "ict.admin@posta.co.tz",
        "full_name": "Juma Bakari (POSTA Operations Admin)",
        "role": "posta_admin",
        "portal": "posta",
        "branch_name": "POSTA Headquarters",
    },
    {
        "username": "lowe_underwriter",
        "email": "uw@loweinsurance.co.tz",
        "full_name": "Neema Mwakalinga (LÖWE Underwriter)",
        "role": "underwriter",
        "portal": "lowe",
        "branch_name": "LÖWE HQ",
    },
    {
        "username": "lowe_senior_uw",
        "email": "senior.uw@loweinsurance.co.tz",
        "full_name": "David Kessy (LÖWE Senior Underwriter)",
        "role": "senior_underwriter",
        "portal": "lowe",
        "branch_name": "LÖWE HQ",
    },
    {
        "username": "lowe_finance",
        "email": "finance@loweinsurance.co.tz",
        "full_name": "Grace Massawe (LÖWE Finance)",
        "role": "finance",
        "portal": "lowe",
        "branch_name": "LÖWE HQ",
    },
    {
        "username": "lowe_claims",
        "email": "claims@loweinsurance.co.tz",
        "full_name": "Hassan Mfinanga (LÖWE Claims)",
        "role": "claims_officer",
        "portal": "lowe",
        "branch_name": "LÖWE HQ",
    },
    {
        "username": "lowe_auditor",
        "email": "audit@loweinsurance.co.tz",
        "full_name": "Beatrice Shirima (Compliance Auditor)",
        "role": "auditor",
        "portal": "lowe",
        "branch_name": "LÖWE HQ",
    },
    {
        "username": "lowe_admin",
        "email": "admin@loweinsurance.co.tz",
        "full_name": "Emmanuel Nyerere (LÖWE / LIPCAMS Admin)",
        "role": "lowe_admin",
        "portal": "lowe",
        "branch_name": "LÖWE HQ",
    },
    {
        "username": "super_admin",
        "email": "superadmin@lipcams.co.tz",
        "full_name": "System Super Admin",
        "role": "super_admin",
        "portal": "both",
        "branch_name": "LIPCAMS Central",
    },
]


def _resolve_main_admin_hash() -> str:
    raw_hash = settings.MAIN_ADMIN_PASSWORD_HASH.strip()
    if raw_hash and raw_hash.startswith(("$2a$", "$2b$", "$2y$")):
        return raw_hash
    raw_pw = settings.BOOTSTRAP_ADMIN_PASSWORD.strip()
    if raw_pw:
        return hash_password(raw_pw)
    return ""


def _ensure_main_admin(db: Session) -> User | None:
    main_email = settings.MAIN_ADMIN_EMAIL.strip().lower()
    if not main_email:
        return None
    main_username = (settings.MAIN_ADMIN_USERNAME.strip() or main_email).lower()
    resolved_hash = _resolve_main_admin_hash()
    existing = (
        db.query(User)
        .filter(
            or_(
                func.lower(User.email) == main_email,
                func.lower(User.username) == main_username,
            )
        )
        .first()
    )
    if existing:
        existing.email = main_email
        existing.role = "super_admin"
        existing.portal = "both"
        existing.is_active = True
        existing.is_primary_admin = True
        if existing.failed_login_attempts and existing.locked_until is None:
            existing.failed_login_attempts = 0
        return existing
    if not resolved_hash:
        return None
    principal = User(
        username=main_username,
        email=main_email,
        full_name=settings.MAIN_ADMIN_FULL_NAME.strip() or "Principal Administrator",
        password_hash=resolved_hash,
        role="super_admin",
        portal="both",
        branch_name="LÖWE HQ",
        is_active=True,
        is_primary_admin=True,
    )
    db.add(principal)
    db.flush()
    return principal


def seed_database(db: Session, include_sample_shipments: bool = True) -> None:
    now = datetime.now(timezone.utc)

    # 1. Users: NEVER seed weak Password123! demo accounts in production!
    users_by_username: dict[str, User] = {}
    if settings.is_production:
        principal = _ensure_main_admin(db)
        sa = db.query(User).filter(User.username == "super_admin").first()
        if not sa and not principal and settings.BOOTSTRAP_ADMIN_PASSWORD.strip():
            sa = User(
                username="super_admin",
                email="superadmin@loweinsurance.co.tz",
                full_name="System Super Admin",
                password_hash=hash_password(settings.BOOTSTRAP_ADMIN_PASSWORD.strip()),
                role="super_admin",
                portal="both",
                branch_name="LÖWE HQ",
                is_active=True,
            )
            db.add(sa)
            db.flush()
        active_admin = principal or sa
        if active_admin:
            users_by_username[active_admin.username] = active_admin
        admin_id = active_admin.id if active_admin else None
        approver_id = active_admin.id if active_admin else None
        include_sample_shipments = False
    else:
        default_hash = hash_password("Password123!")
        for u in DEMO_USERS:
            existing = db.query(User).filter(User.username == u["username"]).first()
            if not existing:
                existing = User(
                    username=u["username"],
                    email=u["email"],
                    full_name=u["full_name"],
                    password_hash=default_hash,
                    role=u["role"],
                    portal=u["portal"],
                    branch_name=u["branch_name"],
                    is_active=True,
                )
                db.add(existing)
                db.flush()
            elif u["username"] == "lowe_admin" and existing.role == "sys_admin":
                # Upgrade previously seeded lowe_admin to scoped lowe_admin role
                existing.role = "lowe_admin"
                existing.portal = "lowe"
                existing.full_name = u["full_name"]
            users_by_username[u["username"]] = existing
        principal = _ensure_main_admin(db)
        if principal:
            users_by_username[principal.username] = principal
        admin_id = users_by_username["lowe_admin"].id
        approver_id = users_by_username["lowe_senior_uw"].id

    # 2. POSTA API Client (NEVER seed or keep default sandbox keys active in production)
    api_client = db.query(ApiClient).filter(ApiClient.client_name == "POSTA-ICT-SANDBOX").first()
    using_default_sandbox_creds = (
        settings.POSTA_DEMO_API_KEY == "lipcams_posta_sandbox_key_2026"
        or settings.POSTA_WEBHOOK_SECRET == "lipcams_posta_webhook_hmac_secret_2026"
    )
    if settings.is_production and using_default_sandbox_creds:
        if api_client and api_client.is_active:
            api_client.is_active = False
    elif not api_client:
        api_client = ApiClient(
            client_name="POSTA-ICT-SANDBOX",
            key_prefix=settings.POSTA_DEMO_API_KEY[:12],
            api_key_hash=hash_api_key(settings.POSTA_DEMO_API_KEY),
            webhook_secret=settings.POSTA_WEBHOOK_SECRET,
            is_active=True,
        )
        db.add(api_client)

    # 3. Active Realistic Configurable Tariff v1.0
    default_rules = {
        "product_rates": {
            "LPA": 0.010,
            "IPA": 0.015,
            "LCG": 0.008,
            "ICG": 0.012,
            "FCG": 0.018,
            "HVC": 0.015,
            "SPC": 0.025,
            "LTR": 0.0,
        },
        "letter_flat_fee_tzs": 550.0,
        "fragile_loading": 0.010,
        "electronics_loading": 0.005,
        "daily_accumulation_limit_tzs": 15000000.0,
        "restricted_commodities": DEFAULT_RESTRICTED_COMMODITIES,
        "restricted_destinations": DEFAULT_RESTRICTED_DESTINATIONS,
    }
    tariff = db.query(TariffVersion).filter(TariffVersion.version_code == "TARIFF-2026-V1-DEMO").first()
    if not tariff:
        tariff = TariffVersion(
            version_code="TARIFF-2026-V1-DEMO",
            name="Configurable Parcel & Cargo Tariff v1.0 (Realistic Fragile Loadings)",
            status="Active",
            is_illustrative=True,
            effective_from=now,
            min_premium_tzs=5000.0,
            vat_rate=0.0,
            stamp_duty_tzs=0.0,
            regulatory_levy_rate=0.0,
            fragile_electronics_loading=0.010,
            high_value_threshold_tzs=10000000.0,
            rules_json=json.dumps(default_rules),
            created_by_id=admin_id,
            approved_by_id=approver_id,
            activated_at=now,
        )
        db.add(tariff)
    else:
        existing_rules = json.loads(tariff.rules_json or "{}")
        if "fragile_loading" not in existing_rules:
            tariff.fragile_electronics_loading = 0.010
            tariff.rules_json = json.dumps(default_rules)

    # 4. Authority Matrix Rules (Spec Section 6)
    if db.query(AuthorityRule).count() == 0:
        rules = [
            AuthorityRule(
                version_code="DUA-2026-V1",
                role_name="underwriter",
                max_declared_value_tzs=5000000.0,
                allowed_products_json=json.dumps(["LPA", "IPA", "LCG", "ICG", "FCG"]),
                allowed_territories_json=json.dumps(["Local", "International"]),
                can_approve_risk_d=False,
                can_approve_risk_e=False,
                status="Active",
                effective_from=now,
                created_by_id=admin_id,
                approved_by_id=approver_id,
            ),
            AuthorityRule(
                version_code="DUA-2026-V1",
                role_name="senior_underwriter",
                max_declared_value_tzs=100000000.0,
                allowed_products_json=json.dumps(["LPA", "IPA", "LCG", "ICG", "FCG", "HVC", "SPC"]),
                allowed_territories_json=json.dumps(["Local", "International"]),
                can_approve_risk_d=True,
                can_approve_risk_e=True,
                status="Active",
                effective_from=now,
                created_by_id=admin_id,
                approved_by_id=admin_id,
            ),
        ]
        db.add_all(rules)

    db.commit()

    # 5. Realistic Sample Shipments for immediate pitch demonstration
    if include_sample_shipments and db.query(Shipment).count() == 0:
        _seed_sample_shipments(db, users_by_username)


def _seed_sample_shipments(db: Session, users: dict[str, User]) -> None:
    now = datetime.now(timezone.utc)
    posta_actor = ActorContext(
        actor_id=users["posta_officer"].id,
        username=users["posta_officer"].username,
        role=users["posta_officer"].role,
        portal="posta",
        user=users["posta_officer"],
        correlation_id="seed-001",
    )
    uw_actor = ActorContext(
        actor_id=users["lowe_underwriter"].id,
        username=users["lowe_underwriter"].username,
        role=users["lowe_underwriter"].role,
        portal="lowe",
        user=users["lowe_underwriter"],
        correlation_id="seed-002",
    )
    fin_actor = ActorContext(
        actor_id=users["lowe_finance"].id,
        username=users["lowe_finance"].username,
        role=users["lowe_finance"].role,
        portal="lowe",
        user=users["lowe_finance"],
        correlation_id="seed-003",
    )

    samples = [
        {
            "tracking": "TZP2026001045",
            "ship_type": "Parcel",
            "territory": "Local",
            "commodity": "Electronics",
            "sender": ("Kariakoo Tech Supplies Ltd", "+255 713 220 118", "dispatch@ktech.co.tz"),
            "receiver": ("Arusha Medical Clinic", "+255 754 881 204", "procurement@arushamed.or.tz"),
            "origin": "Dar es Salaam",
            "destination": "Arusha",
            "weight": 4.5,
            "value": 2400000.0,
            "desc": "2x Diagnostic tablets in shock-absorbent foam cases",
            "packaging": "Double-walled carton, tamper-evident seal",
            "target_state": "Issued",
        },
        {
            "tracking": "TZP2026001089",
            "ship_type": "Cargo",
            "territory": "International",
            "commodity": "High-value goods",
            "sender": ("Tanzanite Export House", "+255 784 902 331", "ops@tanzanitehouse.co.tz"),
            "receiver": ("Al-Noor Trading LLC", "+971 50 441 9082", "imports@alnoor.ae"),
            "origin": "Arusha, Tanzania",
            "destination": "Dubai, UAE",
            "weight": 12.0,
            "value": 18500000.0,
            "desc": "Precision optical instruments & calibration kits",
            "packaging": "Hard aluminum flight case with silica desiccant",
            "target_state": "Referred",
        },
        {
            "tracking": "TZP2026001102",
            "ship_type": "Parcel",
            "territory": "Local",
            "commodity": "Documents",
            "sender": ("Mwanza Regional Legal Chambers", "+255 767 310 440", "registry@mwanzalegal.co.tz"),
            "receiver": ("Dodoma High Court Registry", "+255 26 232 1900", "registry@judiciary.go.tz"),
            "origin": "Mwanza",
            "destination": "Dodoma",
            "weight": 0.8,
            "value": 350000.0,
            "desc": "Original land title deeds and notarized contracts",
            "packaging": "Waterproof security courier pouch",
            "target_state": "Pending",
        },
    ]

    for s in samples:
        calc = calculate_quote(
            db,
            requested_product_code=None,
            shipment_type=s["ship_type"],
            territory=s["territory"],
            commodity=s["commodity"],
            declared_value_tzs=s["value"],
        )
        sender = CustomerParty(
            party_type="sender",
            full_name=s["sender"][0],
            phone=s["sender"][1],
            email=s["sender"][2],
            consent_given=True,
        )
        receiver = CustomerParty(
            party_type="receiver",
            full_name=s["receiver"][0],
            phone=s["receiver"][1],
            email=s["receiver"][2],
            consent_given=True,
        )
        db.add_all([sender, receiver])
        db.flush()

        ref = generate_insurance_ref(db, calc.product_code)
        shipment = Shipment(
            insurance_ref=ref,
            posta_tracking_id=s["tracking"],
            product_code=calc.product_code,
            shipment_type=s["ship_type"],
            territory=s["territory"],
            commodity=s["commodity"],
            weight_kg=s["weight"],
            origin=s["origin"],
            destination=s["destination"],
            declared_value_tzs=s["value"],
            description=s["desc"],
            packaging_notes=s["packaging"],
            branch_name="Dar es Salaam GPO",
            sender_id=sender.id,
            receiver_id=receiver.id,
            status="Pending",
            created_by_id=users["posta_officer"].id,
        )
        db.add(shipment)
        db.flush()

        quote = Quote(
            quote_ref=generate_quote_ref(db),
            shipment_id=shipment.id,
            tariff_version_id=calc.tariff.id,
            base_rate=calc.base_rate,
            loading_rate=calc.loading_rate,
            net_premium_tzs=calc.net_premium_tzs,
            min_premium_applied=calc.min_premium_applied,
            vat_tzs=calc.vat_tzs,
            stamp_duty_tzs=calc.stamp_duty_tzs,
            levy_tzs=calc.levy_tzs,
            total_premium_tzs=calc.total_premium_tzs,
            currency="TZS",
            assumptions_json=json.dumps(calc.assumptions),
            valid_until=now + timedelta(days=7),
        )
        db.add(quote)

        initial_decision = UnderwritingDecision(
            shipment_id=shipment.id,
            risk_class=calc.risk_class,
            referral_flags_json=json.dumps(calc.referral_flags),
            decision="Pending",
            reason_code="INITIAL_SUBMISSION",
            reason_notes="Auto-evaluated by LIPCAMS underwriting engine",
        )
        db.add(initial_decision)

        db.add(
            ShipmentEvent(
                shipment_id=shipment.id,
                event_type="REGISTERED_AT_POSTA",
                location=s["origin"],
                notes="Shipment booked and insurance cover requested via POSTA Courier Portal",
                source="posta_portal",
                event_timestamp=now,
            )
        )
        db.flush()

        log_audit(
            db,
            action="SHIPMENT_SUBMITTED",
            object_type="Shipment",
            object_id=shipment.insurance_ref,
            actor=posta_actor,
            after={"tracking": shipment.posta_tracking_id, "value_tzs": shipment.declared_value_tzs},
        )

        if s["target_state"] == "Referred":
            shipment.status = "Referred"
            db.add(
                UnderwritingDecision(
                    shipment_id=shipment.id,
                    risk_class=calc.risk_class,
                    referral_flags_json=json.dumps(calc.referral_flags),
                    decision="Referred",
                    reason_code="HIGH_VALUE_ESCALATION",
                    reason_notes="Exceeds standard underwriter limit (TZS 5,000,000); escalated to Senior Underwriter.",
                    decider_id=users["lowe_underwriter"].id,
                    authority_rule_version="DUA-2026-V1",
                    escalated_to_role="senior_underwriter",
                )
            )
        elif s["target_state"] == "Issued":
            shipment.status = "Approved"
            db.add(
                UnderwritingDecision(
                    shipment_id=shipment.id,
                    risk_class=calc.risk_class,
                    referral_flags_json=json.dumps(calc.referral_flags),
                    decision="Approved",
                    reason_code="STANDARD_ACCEPTANCE",
                    reason_notes="Packaging verified; within delegated underwriting authority.",
                    decider_id=users["lowe_underwriter"].id,
                    authority_rule_version="DUA-2026-V1",
                )
            )
            pay = Payment(
                payment_ref=generate_payment_ref(db),
                shipment_id=shipment.id,
                payer_name=s["sender"][0],
                channel="POSTA Settlement",
                adapter_code="posta_settlement",
                external_tx_id="PST-RCPT-884210",
                amount_tzs=quote.total_premium_tzs,
                currency="TZS",
                reconciliation_status="Reconciled",
                reconciled_by_id=users["lowe_finance"].id,
                reconciled_at=now,
                notes="Confirmed against POSTA Dar GPO daily settlement sheet",
            )
            db.add(pay)
            db.flush()
            issue_certificate(db, shipment=shipment, actor=fin_actor)
            log_audit(
                db,
                action="UNDERWRITING_APPROVED",
                object_type="Shipment",
                object_id=shipment.insurance_ref,
                actor=uw_actor,
                after={"status": "Approved"},
            )

    db.commit()
