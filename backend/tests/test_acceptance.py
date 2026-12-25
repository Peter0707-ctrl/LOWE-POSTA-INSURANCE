import csv
import hashlib
import hmac
import io
import json
import os
import tempfile

import pyotp
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import settings
from app.core.security_middleware import rate_limiter
from app.db.database import Base, get_db
from app.db.seed import seed_database
from app.main import app
from app.models.entities import UserSession


@pytest.fixture()
def client():
    rate_limiter.reset()
    fd, path = tempfile.mkstemp(suffix=".db")
    os.close(fd)
    test_engine = create_engine(
        f"sqlite:///{path}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=test_engine, future=True)
    Base.metadata.create_all(bind=test_engine)

    db = TestingSession()
    seed_database(db, include_sample_shipments=False)
    db.close()

    def override_get_db():
        s = TestingSession()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
    test_engine.dispose()
    if os.path.exists(path):
        os.remove(path)


def _login(client: TestClient, username: str, password: str = "Password123!") -> dict:
    r = client.post("/api/v1/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.text
    token = r.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _sample_shipment_payload(tracking: str, **overrides) -> dict:
    base = {
        "posta_tracking_id": tracking,
        "shipment_type": "Parcel",
        "territory": "Local",
        "commodity": "Electronics",
        "sender_name": "Asha Mbwana",
        "sender_phone": "+255712000111",
        "receiver_name": "Bakari Selemani",
        "receiver_phone": "+255713000222",
        "origin": "Dar es Salaam",
        "destination": "Mwanza",
        "weight_kg": 2.5,
        "declared_value_tzs": 1000000,
        "description": "Laptop computer in padded box",
        "packaging_notes": "Sealed foam box",
    }
    base.update(overrides)
    return base


def test_1_unique_submission_and_duplicate_tracking_rejected(client: TestClient):
    """Spec 10.1: Valid POSTA submission creates one unique request and prevents duplicate tracking submissions."""
    headers = _login(client, "posta_officer")
    r1 = client.post("/api/v1/shipments", json=_sample_shipment_payload("TZP900001"), headers=headers)
    assert r1.status_code == 201, r1.text
    body = r1.json()
    assert body["insurance_ref"].startswith("LOWE-POSTA-LPA-")
    assert body["posta_tracking_id"] == "TZP900001"

    # Duplicate tracking rejected with 409
    r2 = client.post("/api/v1/shipments", json=_sample_shipment_payload("TZP900001"), headers=headers)
    assert r2.status_code == 409

    # Idempotency-Key returns same shipment cleanly
    idem_headers = {**headers, "Idempotency-Key": "idem-key-001"}
    r3 = client.post("/api/v1/shipments", json=_sample_shipment_payload("TZP900002"), headers=idem_headers)
    r4 = client.post("/api/v1/shipments", json=_sample_shipment_payload("TZP900002"), headers=idem_headers)
    assert r3.status_code == 201
    assert r4.status_code == 201
    assert r3.json()["insurance_ref"] == r4.json()["insurance_ref"]


def test_2_tariff_premium_calculation(client: TestClient):
    """Spec 10.2: Premium calculated using effective tariff version, realistic fragile/electronics loadings & plan factors."""
    headers = _login(client, "posta_officer")
    # Local Parcel (1.00%) + Electronics loading (0.50%) = 1.50% of 1,000,000 = 15,000 TZS
    r = client.post("/api/v1/shipments", json=_sample_shipment_payload("TZP900010"), headers=headers)
    assert r.status_code == 201
    quote = r.json()["latest_quote"]
    assert quote["tariff_version_code"] == "TARIFF-2026-V1-DEMO"
    assert quote["base_rate"] == pytest.approx(0.01)
    assert quote["loading_rate"] == pytest.approx(0.005)
    assert quote["total_premium_tzs"] == pytest.approx(15000.0)
    assert quote["risk_class"] == "C"

    # Fragile goods (Local Parcel 1.00% + Fragile loading 1.00% + FRAGILE_SHIELD 0.50% = 2.50%) -> 25,000 TZS
    r_frag = client.post(
        "/api/v1/shipments",
        json=_sample_shipment_payload("TZP900012", commodity="Fragile goods", plan_code="FRAGILE_SHIELD"),
        headers=headers,
    )
    assert r_frag.status_code == 201
    assert r_frag.json()["latest_quote"]["total_premium_tzs"] == pytest.approx(25000.0)
    assert r_frag.json()["plan_code"] == "FRAGILE_SHIELD"

    # Minimum premium check: Local Parcel Documents value 100,000 -> 1% = 1,000 -> floor 5,000
    r_min = client.post(
        "/api/v1/shipments",
        json=_sample_shipment_payload("TZP900011", commodity="Documents", declared_value_tzs=100000),
        headers=headers,
    )
    assert r_min.status_code == 201
    q_min = r_min.json()["latest_quote"]
    assert q_min["min_premium_applied"] is True
    assert q_min["total_premium_tzs"] == pytest.approx(5000.0)
    assert q_min["risk_class"] == "A"


def test_3_authority_limit_enforcement_and_referral_flow(client: TestClient):
    """Spec 10.3: Risk exceeding configured authority limit cannot be approved by an unauthorized role."""
    posta_h = _login(client, "posta_officer")
    uw_h = _login(client, "lowe_underwriter")
    senior_h = _login(client, "lowe_senior_uw")

    # High-value shipment: 15,000,000 TZS (Risk D, exceeds underwriter 5,000,000 limit)
    r = client.post(
        "/api/v1/shipments",
        json=_sample_shipment_payload(
            "TZP900020",
            shipment_type="Cargo",
            territory="International",
            commodity="High-value goods",
            declared_value_tzs=15000000,
        ),
        headers=posta_h,
    )
    assert r.status_code == 201
    sid = r.json()["id"]
    assert r.json()["product_code"] == "HVC"
    assert r.json()["latest_decision"]["risk_class"] == "D"

    # Standard underwriter attempting direct approval MUST be blocked (403)
    bad = client.post(
        f"/api/v1/shipments/{sid}/decision",
        json={"decision": "Approved", "reason_code": "TRY_APPROVE"},
        headers=uw_h,
    )
    assert bad.status_code == 403

    # Standard underwriter refers to Senior Underwriter
    ref_res = client.post(
        f"/api/v1/shipments/{sid}/decision",
        json={"decision": "Referred", "reason_code": "OVER_LIMIT", "reason_notes": "Exceeds TZS 5M limit"},
        headers=uw_h,
    )
    assert ref_res.status_code == 200
    assert ref_res.json()["status"] == "Referred"

    # Senior Underwriter CAN approve referred Risk D shipment
    ok = client.post(
        f"/api/v1/shipments/{sid}/decision",
        json={"decision": "Approved", "reason_code": "SENIOR_ACCEPT", "reason_notes": "Verified flight case packaging"},
        headers=senior_h,
    )
    assert ok.status_code == 200
    assert ok.json()["status"] == "Approved"


def test_4_and_5_certificate_gating_on_decision_and_payment(client: TestClient):
    """Spec 10.4 & 10.5: Referred/Declined cannot issue certificate; Approved cannot issue until payment reconciled."""
    posta_h = _login(client, "posta_officer")
    uw_h = _login(client, "lowe_underwriter")
    fin_h = _login(client, "lowe_finance")

    # Declined submission cannot issue certificate
    r_dec = client.post("/api/v1/shipments", json=_sample_shipment_payload("TZP900030"), headers=posta_h)
    sid_dec = r_dec.json()["id"]
    client.post(
        f"/api/v1/shipments/{sid_dec}/decision",
        json={"decision": "Declined", "reason_code": "POOR_PACKAGING"},
        headers=uw_h,
    )
    cert_dec = client.post(f"/api/v1/policies/issue/{sid_dec}", json={}, headers=fin_h)
    assert cert_dec.status_code == 400

    # Approved submission WITHOUT payment reconciliation MUST fail issuance
    r_ok = client.post("/api/v1/shipments", json=_sample_shipment_payload("TZP900031"), headers=posta_h)
    sid_ok = r_ok.json()["id"]
    premium = r_ok.json()["latest_quote"]["total_premium_tzs"]

    client.post(
        f"/api/v1/shipments/{sid_ok}/decision",
        json={"decision": "Approved", "reason_code": "STD_ACCEPT"},
        headers=uw_h,
    )
    cert_unpaid = client.post(f"/api/v1/policies/issue/{sid_ok}", json={}, headers=fin_h)
    assert cert_unpaid.status_code == 400

    # Record pending payment -> still cannot issue until reconciled!
    p_res = client.post(
        "/api/v1/payments",
        json={
            "shipment_id": sid_ok,
            "payer_name": "Asha Mbwana",
            "channel": "POSTA Settlement",
            "adapter_code": "posta_settlement",
            "external_tx_id": "PST-99911",
            "amount_tzs": premium,
        },
        headers=posta_h,
    )
    assert p_res.status_code == 201
    pid = p_res.json()["id"]
    cert_pending_pay = client.post(f"/api/v1/policies/issue/{sid_ok}", json={}, headers=fin_h)
    assert cert_pending_pay.status_code == 400

    # Finance reconciles payment -> certificate issuance succeeds + PDF downloads!
    rec = client.post(f"/api/v1/payments/{pid}/reconcile", json={"notes": "Bank confirmed"}, headers=fin_h)
    assert rec.status_code == 200
    assert rec.json()["reconciliation_status"] == "Reconciled"

    cert = client.post(f"/api/v1/policies/issue/{sid_ok}", json={}, headers=fin_h)
    assert cert.status_code == 201, cert.text
    policy_no = cert.json()["policy_no"]
    assert policy_no.startswith("LIP-")

    pdf_res = client.get(f"/api/v1/policies/{policy_no}/pdf", headers=fin_h)
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content[:4] == b"%PDF"


def test_6_policy_verification_data_minimization(client: TestClient):
    """Spec 10.6: Policy verification returns current status without exposing unnecessary personal data."""
    posta_h = _login(client, "posta_officer")
    uw_h = _login(client, "lowe_underwriter")
    fin_h = _login(client, "lowe_finance")

    r = client.post(
        "/api/v1/shipments",
        json=_sample_shipment_payload("TZP900040", sender_email="secret.sender@example.com"),
        headers=posta_h,
    )
    sid = r.json()["id"]
    prem = r.json()["latest_quote"]["total_premium_tzs"]
    client.post(f"/api/v1/shipments/{sid}/decision", json={"decision": "Approved", "reason_code": "OK"}, headers=uw_h)
    p = client.post(
        "/api/v1/payments",
        json={"shipment_id": sid, "payer_name": "Asha Mbwana", "channel": "Bank", "external_tx_id": "BNK-40", "amount_tzs": prem},
        headers=fin_h,
    ).json()
    client.post(f"/api/v1/payments/{p['id']}/reconcile", json={}, headers=fin_h)
    pol = client.post(f"/api/v1/policies/issue/{sid}", json={}, headers=fin_h).json()

    # Public verification (no auth required)
    ver = client.get(f"/api/v1/policies/{pol['policy_no']}")
    assert ver.status_code == 200
    data = ver.json()
    assert data["valid"] is True
    assert data["status"] == "Active"
    assert "sender_phone" not in data
    assert "sender_email" not in data
    assert "receiver_name" not in data
    assert "secret.sender@example.com" not in json.dumps(data)
    assert "*" in data["insured_masked"]


def test_7_and_8_claims_audit_maker_checker_and_csv_reconciliation(client: TestClient):
    """Spec 10.7 & 10.8: Claims linked to shipment/policy + CSV totals reconcile + audit & maker-checker controls."""
    posta_h = _login(client, "posta_officer")
    admin_h = _login(client, "lowe_admin")
    senior_h = _login(client, "lowe_senior_uw")
    auditor_h = _login(client, "lowe_auditor")

    r1 = client.post("/api/v1/shipments", json=_sample_shipment_payload("TZP900050", declared_value_tzs=2000000), headers=posta_h)
    r2 = client.post("/api/v1/shipments", json=_sample_shipment_payload("TZP900051", declared_value_tzs=3000000), headers=posta_h)
    assert r1.status_code == 201 and r2.status_code == 201

    # Invalid claim reference rejected
    bad_claim = client.post(
        "/api/v1/claims/notices",
        json={"reference": "NON-EXISTENT-999", "loss_type": "Lost", "description": "Parcel missing"},
        headers=posta_h,
    )
    assert bad_claim.status_code == 404

    # Valid claim notice linked to shipment
    good_claim = client.post(
        "/api/v1/claims/notices",
        json={"reference": "TZP900050", "loss_type": "Damaged", "description": "Outer carton crushed during transit"},
        headers=posta_h,
    )
    assert good_claim.status_code == 201
    assert good_claim.json()["insurance_ref"] == r1.json()["insurance_ref"]

    # Signed POSTA webhook event
    wh_payload = json.dumps({"tracking_id": "TZP900050", "event_type": "IN_TRANSIT", "location": "Dodoma Hub"}).encode()
    sig = hmac.new(settings.POSTA_WEBHOOK_SECRET.encode(), wh_payload, hashlib.sha256).hexdigest()
    wh_res = client.post(
        "/api/v1/webhooks/shipment-events",
        content=wh_payload,
        headers={"Content-Type": "application/json", "X-Posta-Signature": f"sha256={sig}"},
    )
    assert wh_res.status_code == 200

    # Maker-checker: admin proposes new tariff, cannot self-approve, senior underwriter approves
    mc = client.post(
        "/api/v1/maker-checker/tariff",
        json={
            "version_code": "TARIFF-2026-V2-TIRA",
            "name": "LÖWE Official Tariff v2",
            "is_illustrative": False,
            "min_premium_tzs": 7500,
            "vat_rate": 0.18,
            "stamp_duty_tzs": 500,
            "regulatory_levy_rate": 0.01,
            "fragile_electronics_loading": 0.003,
            "high_value_threshold_tzs": 10000000,
            "product_rates": {"LPA": 0.012, "IPA": 0.018, "LCG": 0.009, "ICG": 0.014, "FCG": 0.015, "HVC": 0.018, "SPC": 0.025},
            "restricted_commodities": ["Cash / Currency"],
            "reason": "Updated official LÖWE tariff aligned with TIRA guidelines",
        },
        headers=admin_h,
    )
    assert mc.status_code == 201
    mc_id = mc.json()["id"]

    # Self-approval MUST fail (403)
    self_app = client.post(f"/api/v1/maker-checker/{mc_id}/decide", json={"approve": True}, headers=admin_h)
    assert self_app.status_code == 403

    # Different authorized checker approves
    ok_app = client.post(
        f"/api/v1/maker-checker/{mc_id}/decide",
        json={"approve": True, "notes": "Verified against TIRA regulatory guidelines"},
        headers=senior_h,
    )
    assert ok_app.status_code == 200
    assert ok_app.json()["status"] == "Approved"

    # Active tariff is now V2
    active_t = client.get("/api/v1/tariffs/active", headers=auditor_h).json()
    assert active_t["version_code"] == "TARIFF-2026-V2-TIRA"
    assert active_t["vat_rate"] == pytest.approx(0.18)

    # CSV totals reconcile with summary report
    summary = client.get("/api/v1/reports/summary", headers=auditor_h).json()
    csv_res = client.get("/api/v1/reports/shipments.csv", headers=auditor_h)
    assert csv_res.status_code == 200
    rows = list(csv.DictReader(io.StringIO(csv_res.text)))
    assert len(rows) == summary["shipment_count"] == 2
    csv_val_sum = sum(float(row["Declared Value TZS"]) for row in rows)
    csv_prem_sum = sum(float(row["Quoted Premium TZS"]) for row in rows)
    assert csv_val_sum == pytest.approx(summary["total_declared_value_tzs"])
    assert csv_prem_sum == pytest.approx(summary["total_quoted_premium_tzs"])

    # Audit log captured privileged changes
    audit_events = client.get("/api/v1/audit", headers=auditor_h).json()
    actions = {ev["action"] for ev in audit_events}
    assert "SHIPMENT_CREATED" in actions
    assert "CLAIM_NOTICE_CREATED" in actions
    assert "MAKER_CHECKER_APPROVED:TARIFF_CHANGE" in actions


def test_mfa_totp_flow(client: TestClient):
    """Spec Section 9: MFA TOTP setup & enforcement for privileged roles."""
    uw_h = _login(client, "lowe_underwriter")
    setup = client.post("/api/v1/auth/mfa/setup", headers=uw_h).json()
    code = pyotp.TOTP(setup["secret"]).now()
    en = client.post("/api/v1/auth/mfa/enable", json={"code": code}, headers=uw_h)
    assert en.status_code == 200

    # Login without MFA code now rejected
    fail = client.post("/api/v1/auth/login", json={"username": "lowe_underwriter", "password": "Password123!"})
    assert fail.status_code == 401

    # Login with valid TOTP succeeds
    ok = client.post(
        "/api/v1/auth/login",
        json={"username": "lowe_underwriter", "password": "Password123!", "mfa_code": pyotp.TOTP(setup["secret"]).now()},
    )
    assert ok.status_code == 200


def test_account_settings_profile_password_and_avatar(client: TestClient):
    """Account settings: profile update, password change, and profile picture upload/removal."""
    headers = _login(client, "posta_officer")

    # 1. Update profile
    prof = client.patch(
        "/api/v1/auth/me",
        json={"full_name": "Amina Juma Updated", "email": "amina.new@posta.co.tz", "branch_name": "Arusha GPO"},
        headers=headers,
    )
    assert prof.status_code == 200
    assert prof.json()["full_name"] == "Amina Juma Updated"

    # 2. Upload avatar (valid minimal 1x1 PNG)
    png_1x1 = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01"
        b"\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
    )
    up = client.post(
        "/api/v1/auth/me/avatar",
        files={"file": ("avatar.png", png_1x1, "image/png")},
        headers=headers,
    )
    assert up.status_code == 200, up.text
    avatar_url = up.json()["avatar_url"]
    assert avatar_url and avatar_url.startswith("/api/v1/auth/avatars/")

    # Serve avatar image
    img_res = client.get(avatar_url)
    assert img_res.status_code == 200
    assert img_res.content[:4] == b"\x89PNG"

    # Remove avatar
    rem = client.delete("/api/v1/auth/me/avatar", headers=headers)
    assert rem.status_code == 200
    assert rem.json()["avatar_url"] is None

    # 3. Change password
    bad_pw = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "WrongPassword", "new_password": "NewSecurePassword1!"},
        headers=headers,
    )
    assert bad_pw.status_code == 400

    ok_pw = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "Password123!", "new_password": "NewSecurePassword1!"},
        headers=headers,
    )
    assert ok_pw.status_code == 200

    # Old password fails, new password works
    assert client.post("/api/v1/auth/login", json={"username": "posta_officer", "password": "Password123!"}).status_code == 401
    assert client.post("/api/v1/auth/login", json={"username": "posta_officer", "password": "NewSecurePassword1!"}).status_code == 200


def test_admin_hierarchy_user_scoping(client: TestClient):
    """POSTA Admin manages POSTA staff only; LÖWE Admin manages LÖWE staff only; Super Admin sees & manages all."""
    posta_admin_h = _login(client, "posta_admin")
    lowe_admin_h = _login(client, "lowe_admin")
    super_admin_h = _login(client, "super_admin")

    # POSTA Admin sees only POSTA users
    p_users = client.get("/api/v1/users", headers=posta_admin_h)
    assert p_users.status_code == 200
    assert all(u["portal"] == "posta" for u in p_users.json())

    # POSTA Admin can create a posta_branch user, but is blocked from creating underwriter or super_admin
    ok_p = client.post(
        "/api/v1/users",
        json={
            "username": "posta_arusha",
            "email": "arusha@posta.co.tz",
            "full_name": "Juma Arusha",
            "password": "Password123!",
            "role": "posta_branch",
            "branch_name": "Arusha GPO",
        },
        headers=posta_admin_h,
    )
    assert ok_p.status_code == 201
    bad_p = client.post(
        "/api/v1/users",
        json={
            "username": "rogue_uw",
            "email": "rogue@lowe.co.tz",
            "full_name": "Rogue UW",
            "password": "Password123!",
            "role": "underwriter",
        },
        headers=posta_admin_h,
    )
    assert bad_p.status_code == 403

    # LÖWE Admin sees only LÖWE users & cannot create POSTA or Super Admin users
    l_users = client.get("/api/v1/users", headers=lowe_admin_h)
    assert l_users.status_code == 200
    assert all(u["portal"] == "lowe" for u in l_users.json())
    assert (
        client.post(
            "/api/v1/users",
            json={
                "username": "rogue_posta",
                "email": "rogue@posta.co.tz",
                "full_name": "Rogue Posta",
                "password": "Password123!",
                "role": "posta_branch",
            },
            headers=lowe_admin_h,
        ).status_code
        == 403
    )

    # Super Admin sees ALL users across POSTA, LÖWE, and System
    s_users = client.get("/api/v1/users", headers=super_admin_h)
    assert s_users.status_code == 200
    portals = {u["portal"] for u in s_users.json()}
    assert {"posta", "lowe", "both"}.issubset(portals)


def test_delivery_handover_qr_otp_photos_and_auto_claim(client: TestClient):
    """End-to-end: Dispatch photo -> Expiring QR/OTP -> Customer Good Sign-off & Disputed Auto-Claim + Accumulation."""
    posta_h = _login(client, "posta_officer")
    claims_h = _login(client, "lowe_claims")

    png_1x1 = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01"
        b"\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
    )

    # 1. Contract must be accepted
    no_contract = client.post(
        "/api/v1/shipments",
        json=_sample_shipment_payload("TZP999001", contract_accepted=False),
        headers=posta_h,
    )
    assert no_contract.status_code == 400

    # 2. Shipment 1: Good condition customer handover
    s1 = client.post("/api/v1/shipments", json=_sample_shipment_payload("TZP999002"), headers=posta_h).json()
    up = client.post(
        f"/api/v1/shipments/{s1['id']}/media",
        data={"stage": "DISPATCH", "caption": "Sealed box before leaving Dar"},
        files={"file": ("dispatch.png", png_1x1, "image/png")},
        headers=posta_h,
    )
    assert up.status_code == 201

    ho1 = client.post(
        f"/api/v1/shipments/{s1['id']}/handover/generate",
        json={"ttl_minutes": 30},
        headers=posta_h,
    )
    assert ho1.status_code == 201
    token1 = ho1.json()["token"]
    otp1 = ho1.json()["otp_code"]

    # QR PNG renders cleanly
    qr_res = client.get(f"/api/v1/handover/{token1}/qr.png")
    assert qr_res.status_code == 200
    assert qr_res.content[:4] == b"\x89PNG"

    # Wrong OTP rejected
    bad_otp = client.post(
        f"/api/v1/handover/{token1}/confirm",
        data={"otp_code": "000000", "condition": "GOOD", "receiver_name": "Bakari"},
    )
    assert bad_otp.status_code == 400

    # Valid OTP Good Condition sign-off
    ok_ho = client.post(
        f"/api/v1/handover/{token1}/confirm",
        data={"otp_code": otp1, "condition": "GOOD", "receiver_name": "Bakari Selemani"},
    )
    assert ok_ho.status_code == 200
    assert ok_ho.json()["delivery_status"] == "DELIVERED_OK"

    # Reuse of one-time code rejected
    reuse = client.post(
        f"/api/v1/handover/{token1}/confirm",
        data={"otp_code": otp1, "condition": "GOOD", "receiver_name": "Bakari"},
    )
    assert reuse.status_code == 400

    # 3. Shipment 2: Disputed handover requires photo -> auto-creates Claim + ClaimDocument
    s2 = client.post(
        "/api/v1/shipments",
        json=_sample_shipment_payload("TZP999003", commodity="Fragile goods", plan_code="FRAGILE_SHIELD"),
        headers=posta_h,
    ).json()
    ho2 = client.post(
        f"/api/v1/shipments/{s2['id']}/handover/generate",
        json={"ttl_minutes": 30},
        headers=posta_h,
    ).json()

    # Dispute WITHOUT photo rejected
    no_pic = client.post(
        f"/api/v1/handover/{ho2['token']}/confirm",
        data={"otp_code": ho2["otp_code"], "condition": "ISSUE", "receiver_name": "Bakari", "loss_type": "Damaged"},
    )
    assert no_pic.status_code == 400

    # Dispute WITH photo auto-opens Claim with attached evidence!
    dispute = client.post(
        f"/api/v1/handover/{ho2['token']}/confirm",
        data={
            "otp_code": ho2["otp_code"],
            "condition": "ISSUE",
            "receiver_name": "Bakari Selemani",
            "loss_type": "Damaged",
            "notes": "Glass cracked upon opening at Mwanza counter",
        },
        files={"photos": ("broken.png", png_1x1, "image/png")},
    )
    assert dispute.status_code == 200, dispute.text
    claim_no = dispute.json()["claim_no"]
    assert claim_no and claim_no.startswith("CLM-")

    claims = client.get("/api/v1/claims", headers=claims_h).json()
    linked = next((c for c in claims if c["claim_no"] == claim_no), None)
    assert linked is not None
    assert len(linked["documents"]) == 1

    # 4. Daily accumulation check: sender accumulates > TZS 15M across two shipments -> flagged Risk D
    a1 = client.post(
        "/api/v1/shipments",
        json=_sample_shipment_payload("TZP999004", sender_name="Bulk Exporter Ltd", declared_value_tzs=8000000),
        headers=posta_h,
    )
    a2 = client.post(
        "/api/v1/shipments",
        json=_sample_shipment_payload("TZP999005", sender_name="Bulk Exporter Ltd", declared_value_tzs=8000000),
        headers=posta_h,
    )
    assert a1.status_code == 201 and a2.status_code == 201
    assert "ACCUMULATION_LIMIT_EXCEEDED" in a2.json()["latest_decision"]["referral_flags"]
    assert a2.json()["latest_decision"]["risk_class"] == "D"

    # 5. Printable Parcel/Cargo Label PDF with permanent QR + POSTA Assisted Handover (no smartphone)
    s3 = client.post("/api/v1/shipments", json=_sample_shipment_payload("TZP999006"), headers=posta_h).json()
    label_pdf = client.get(f"/api/v1/shipments/{s3['id']}/label.pdf", headers=posta_h)
    assert label_pdf.status_code == 200
    assert label_pdf.content[:4] == b"%PDF"

    # Scanning permanent parcel QR before pickup code is active
    pre_scan = client.get("/api/v1/handover/track/TZP999006")
    assert pre_scan.status_code == 200
    assert pre_scan.json()["status"] == "AWAITING_PICKUP_CODE"

    # Officer generates OTP and assists non-smartphone customer with NIDA ID
    ho3 = client.post(
        f"/api/v1/shipments/{s3['id']}/handover/generate",
        json={"ttl_minutes": 30},
        headers=posta_h,
    ).json()
    assisted = client.post(
        f"/api/v1/shipments/{s3['id']}/handover/assisted",
        data={
            "otp_code": ho3["otp_code"],
            "condition": "GOOD",
            "receiver_name": "Juma Ramadhani",
            "receiver_id_number": "19900101-11102-00001-15",
            "notes": "Feature-phone customer verified with NIDA at Mwanza counter",
        },
        headers=posta_h,
    )
    assert assisted.status_code == 200, assisted.text
    assert assisted.json()["handover_mode"] == "POSTA_ASSISTED"
    assert assisted.json()["delivery_status"] == "DELIVERED_OK"


def test_enterprise_pitch_features_sms_settlement_analytics_integrations_and_public_track(client: TestClient):
    """Verify SMS outbox, LOWE Claims Reserve/Ops + POSTA settlement split + CSV/PDF, analytics, webhook sim, TIRAMIS & public /track."""
    posta_h = _login(client, "posta_officer")
    uw_h = _login(client, "lowe_underwriter")
    fin_h = _login(client, "lowe_finance")
    super_h = _login(client, "super_admin")

    # Create, approve, pay, reconcile, issue policy
    s = client.post(
        "/api/v1/shipments",
        json=_sample_shipment_payload("TZP888001", sender_phone="+255712111222", sender_email="private@test.tz"),
        headers=posta_h,
    ).json()
    sid = s["id"]
    prem = s["latest_quote"]["total_premium_tzs"]

    client.post(f"/api/v1/shipments/{sid}/decision", json={"decision": "Approved", "reason_code": "OK"}, headers=uw_h)
    pay = client.post(
        "/api/v1/payments",
        json={"shipment_id": sid, "payer_name": "Asha", "channel": "POSTA Settlement", "external_tx_id": "SET-1", "amount_tzs": prem},
        headers=fin_h,
    ).json()
    client.post(f"/api/v1/payments/{pay['id']}/reconcile", json={}, headers=fin_h)
    pol = client.post(f"/api/v1/policies/issue/{sid}", json={}, headers=fin_h).json()

    # 1. SMS Outbox captured booking + policy issued notifications
    notifs = client.get("/api/v1/notifications", headers=super_h).json()
    events = {n["event_type"] for n in notifs}
    assert "BOOKING_CONFIRMED" in events
    assert "POLICY_ISSUED" in events

    # 2. Settlement Statement math (70% LOWE Claims Reserve, 20% LOWE Ops, 10% POSTA) + CSV + PDF
    settle = client.get("/api/v1/reports/settlement", headers=fin_h).json()
    summ = settle["summary"]
    assert summ["total_reconciled_tzs"] == pytest.approx(prem)
    assert (
        summ["claims_reserve_total_tzs"] + summ["lowe_commission_tzs"] + summ["posta_distribution_share_tzs"]
        == pytest.approx(summ["total_net_basis_tzs"])
    )
    assert client.get("/api/v1/reports/settlement.csv", headers=fin_h).status_code == 200
    pdf_s = client.get("/api/v1/reports/settlement.pdf", headers=fin_h)
    assert pdf_s.status_code == 200 and pdf_s.content[:4] == b"%PDF"

    # 3. Analytics & Branch Loss Ratio
    an = client.get("/api/v1/reports/analytics", headers=super_h).json()
    assert len(an["by_product"]) >= 1
    assert len(an["branches"]) >= 1

    # 4. Simulated HMAC Webhook & TIRAMIS Preview
    sim = client.post(
        "/api/v1/integrations/simulate-webhook",
        json={"tracking_id": "TZP888001", "event_type": "IN_TRANSIT", "location": "Dodoma Sorting Hub"},
        headers=super_h,
    )
    assert sim.status_code == 200
    assert sim.json()["hmac_signature"].startswith("sha256=")

    tiramis = client.get(f"/api/v1/integrations/tiramis-preview/{pol['policy_no']}", headers=super_h)
    assert tiramis.status_code == 200
    assert tiramis.json()["payload"]["CoverNoteReferenceNumber"] == pol["policy_no"]

    # 5. Public self-service tracking (/api/v1/public/track/{trackingId}) hides PII
    pub = client.get("/api/v1/public/track/TZP888001")
    assert pub.status_code == 200
    pub_json = pub.json()
    assert pub_json["delivery_status"] == "IN_TRANSIT"
    assert "private@test.tz" not in json.dumps(pub_json)
    assert "+255712111222" not in json.dumps(pub_json)


def test_security_idle_session_logout_lockout_honeypot_magic_bytes_and_headers(client: TestClient):
    """Verify 15-min idle session kill, logout revocation, brute-force lockout, bot honeypot, magic-byte upload check, OTP lockout & security headers."""
    from datetime import datetime, timedelta, timezone

    # 1. OWASP Security Headers present
    h_res = client.get("/api/health")
    assert h_res.headers.get("x-frame-options") == "DENY"
    assert h_res.headers.get("x-content-type-options") == "nosniff"
    assert "camera=(self)" in (h_res.headers.get("permissions-policy") or "")

    # 2. Bot Honeypot blocks automated login
    bot = client.post(
        "/api/v1/auth/login",
        json={"username": "posta_officer", "password": "Password123!", "website_hp": "http://spam-bot.invalid"},
    )
    assert bot.status_code == 403

    # 3. Server-side Logout immediately revokes JWT session
    auth_h = _login(client, "posta_officer")
    assert client.get("/api/v1/auth/me", headers=auth_h).status_code == 200
    assert client.post("/api/v1/auth/logout", headers=auth_h).status_code == 200
    assert client.get("/api/v1/auth/me", headers=auth_h).status_code == 401

    # 4. 15-Minute Idle Timeout kills inactive session server-side
    auth_h2 = _login(client, "posta_officer")
    db_gen = app.dependency_overrides[get_db]()
    db = next(db_gen)
    latest_sess = db.query(UserSession).order_by(UserSession.id.desc()).first()
    assert latest_sess is not None
    latest_sess.last_activity_at = datetime.now(timezone.utc) - timedelta(minutes=16)
    db.commit()
    db.close()

    expired_res = client.get("/api/v1/auth/me", headers=auth_h2)
    assert expired_res.status_code == 401
    assert "inactivity" in expired_res.json()["detail"].lower()

    # 5. Magic-byte upload check blocks fake PNG containing XSS script
    auth_h3 = _login(client, "posta_officer")
    fake_png = client.post(
        "/api/v1/auth/me/avatar",
        files={"file": ("evil.png", b"<script>alert(1)</script>", "image/png")},
        headers=auth_h3,
    )
    assert fake_png.status_code == 400

    # 6. Brute-force account lockout after 5 wrong passwords
    for _ in range(5):
        r_bad = client.post("/api/v1/auth/login", json={"username": "lowe_auditor", "password": "WrongPassword9!"})
        assert r_bad.status_code == 401
    locked = client.post("/api/v1/auth/login", json={"username": "lowe_auditor", "password": "Password123!"})
    assert locked.status_code == 429

    # 7. Handover OTP brute-force lockout after 5 wrong OTPs
    s = client.post("/api/v1/shipments", json=_sample_shipment_payload("TZP777901"), headers=auth_h3).json()
    ho = client.post(f"/api/v1/shipments/{s['id']}/handover/generate", json={"ttl_minutes": 30}, headers=auth_h3).json()
    for i in range(5):
        bad_o = client.post(
            f"/api/v1/handover/{ho['token']}/confirm",
            data={"otp_code": f"00000{i}", "condition": "GOOD", "receiver_name": "Hacker"},
        )
        assert bad_o.status_code == (429 if i == 4 else 400)
    # Even the real OTP is now rejected because handover is OTP_LOCKED
    after_lock = client.post(
        f"/api/v1/handover/{ho['token']}/confirm",
        data={"otp_code": ho["otp_code"], "condition": "GOOD", "receiver_name": "Real Receiver"},
    )
    assert after_lock.status_code == 400


def test_letter_550_pricing_mark_handed_over_eservice_and_security_hardening(client: TestClient):
    """Verify TZS 550/letter flat fee, Mark Handed Over SMS e-Service claim link, AzamPay signature guard, and zero-leak errors."""
    posta_h = _login(client, "posta_officer")
    super_h = _login(client, "super_admin")

    # 1. Single Letter (Barua) charges strictly TZS 550
    est_1 = client.post(
        "/api/v1/quotes/estimate",
        json={
            "shipment_type": "Letter",
            "territory": "Local",
            "commodity": "Documents",
            "item_count": 1,
            "declared_value_tzs": 550,
        },
        headers=posta_h,
    )
    assert est_1.status_code == 200
    assert est_1.json()["product_code"] == "LTR"
    assert est_1.json()["total_premium_tzs"] == pytest.approx(550.0)

    # 2. Batch of 4 Letters = 4 x 550 = TZS 2,200
    letter_payload = _sample_shipment_payload("TZP-LTR-550")
    letter_payload["shipment_type"] = "Letter"
    letter_payload["commodity"] = "Documents"
    letter_payload["item_count"] = 4
    letter_payload["declared_value_tzs"] = 2200
    created_res = client.post("/api/v1/shipments", json=letter_payload, headers=posta_h)
    assert created_res.status_code == 201
    created = created_res.json()
    assert created["product_code"] == "LTR"
    assert created["item_count"] == 4
    assert created["latest_quote"]["total_premium_tzs"] == pytest.approx(2200.0)

    # 3. Mark as Handed Over sends SMS with e-Service claim/verify link
    ho_res = client.post(f"/api/v1/shipments/{created['id']}/mark-handed-over", headers=posta_h)
    assert ho_res.status_code == 201
    ho_data = ho_res.json()
    assert ho_data["delivery_status"] == "HANDED_OVER"
    assert "/e-service/" in ho_data["eservice_url"]

    notifs = client.get("/api/v1/notifications", headers=super_h).json()
    assert any(n["event_type"] == "HANDOVER_CLAIM_LINK_SMS" for n in notifs)

    # 4. Public e-Service lookup resolves token safely without login
    es_res = client.get(f"/api/v1/e-service/lookup/{ho_data['token']}")
    assert es_res.status_code == 200
    assert es_res.json()["posta_tracking_id"] == "TZP-LTR-550"
    assert es_res.json()["status"] == "ACTIVE"

    # 5. Unsigned AzamPay webhook callback is strictly rejected (403)
    bad_cb = client.post("/api/v1/payments/azampay/callback", json={"externalId": "PAY-FAKE", "status": "success"})
    assert bad_cb.status_code == 403

    # 6. Validation errors never leak Pydantic field schemas or regex internals
    bad_val = client.post("/api/v1/shipments", json={"shipment_type": "InvalidType"}, headers=posta_h)
    assert bad_val.status_code == 422
    assert bad_val.json()["detail"] == "Please review your details and try again."

    # 7. Path traversal / non-image blocked on media endpoint
    bad_media = client.get("/api/v1/media/..env")
    assert bad_media.status_code == 404

    # 8. Strict security headers present & fingerprinting stripped
    hp = client.get("/api/health")
    assert hp.status_code == 200
    assert hp.headers.get("x-content-type-options") == "nosniff"
    assert hp.headers.get("x-frame-options") == "DENY"
    assert hp.headers.get("cross-origin-opener-policy") == "same-origin"
    assert "x-powered-by" not in hp.headers


def test_session_security_revocation_and_traversal_hardening(client: TestClient):
    """Verify strict server-side session expiry, sid requirement, revocation on password/role/deactivation, and avatar traversal block."""
    from datetime import datetime, timedelta, timezone
    import jwt as pyjwt
    from app.db.database import get_db

    # 1. Forged/legacy JWT without `sid` is strictly rejected (401)
    now = datetime.now(timezone.utc)
    no_sid_token = pyjwt.encode(
        {
            "sub": "posta_officer",
            "uid": 1,
            "role": "posta_branch",
            "portal": "posta",
            "iat": now,
            "exp": now + timedelta(minutes=30),
        },
        settings.SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )
    r_nosid = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {no_sid_token}"})
    assert r_nosid.status_code == 401

    # 2. Password change immediately revokes other active sessions while keeping current session alive
    h1 = _login(client, "posta_officer")
    h2 = _login(client, "posta_officer")
    assert client.get("/api/v1/auth/me", headers=h1).status_code == 200
    assert client.get("/api/v1/auth/me", headers=h2).status_code == 200

    cp = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "Password123!", "new_password": "NewStrongPassword!9"},
        headers=h1,
    )
    assert cp.status_code == 200
    assert client.get("/api/v1/auth/me", headers=h1).status_code == 200
    assert client.get("/api/v1/auth/me", headers=h2).status_code == 401

    # 3. Absolute max session lifetime enforced even if last_activity_at is fresh
    override = app.dependency_overrides[get_db]
    db = next(override())
    try:
        sess = db.query(UserSession).filter(UserSession.revoked_at.is_(None)).first()
        assert sess is not None
        sess.created_at = now - timedelta(hours=settings.SESSION_MAX_LIFETIME_HOURS + 1)
        sess.last_activity_at = now
        db.commit()
        sid_expired = sess.session_id
    finally:
        db.close()

    assert client.get("/api/v1/auth/me", headers=h1).status_code == 401
    db = next(override())
    try:
        row = db.query(UserSession).filter(UserSession.session_id == sid_expired).first()
        assert row is not None and row.revoked_reason == "ABSOLUTE_TIMEOUT"
    finally:
        db.close()

    # 4. Admin password reset & deactivation revoke target's active sessions immediately
    super_h = _login(client, "super_admin")
    officer_h = _login(client, "posta_officer", "NewStrongPassword!9")
    officer_id = client.get("/api/v1/auth/me", headers=officer_h).json()["user"]["id"]
    assert client.get("/api/v1/auth/me", headers=officer_h).status_code == 200

    rst = client.post(
        f"/api/v1/users/{officer_id}/reset-password",
        json={"new_password": "Password123!"},
        headers=super_h,
    )
    assert rst.status_code == 200
    assert client.get("/api/v1/auth/me", headers=officer_h).status_code == 401

    officer_h2 = _login(client, "posta_officer", "Password123!")
    deact = client.patch(
        f"/api/v1/users/{officer_id}",
        json={"is_active": False},
        headers=super_h,
    )
    assert deact.status_code == 200
    assert client.get("/api/v1/auth/me", headers=officer_h2).status_code == 401

    # 5. Avatar path traversal blocked cleanly (404)
    assert client.get("/api/v1/auth/avatars/..env").status_code == 404
    assert client.get("/api/v1/auth/avatars/secret.py").status_code == 404


def test_pass2_mfa_overwrite_lockout_and_webhook_hardening(client: TestClient):
    """Verify MFA secret cannot be overwritten once enabled, bad MFA triggers lockout, and oversized/bad webhooks fail safely."""
    h = _login(client, "lowe_underwriter")
    s1 = client.post("/api/v1/auth/mfa/setup", headers=h)
    assert s1.status_code == 200
    secret = s1.json()["secret"]
    code = pyotp.TOTP(secret).now()
    en = client.post("/api/v1/auth/mfa/enable", json={"code": code}, headers=h)
    assert en.status_code == 200

    # Active MFA cannot be silently overwritten via setup or re-enabled
    assert client.post("/api/v1/auth/mfa/setup", headers=h).status_code == 400
    assert client.post("/api/v1/auth/mfa/enable", json={"code": code}, headers=h).status_code == 400

    # Repeated bad MFA codes trigger account lockout (429)
    for _ in range(settings.MAX_LOGIN_ATTEMPTS):
        r = client.post(
            "/api/v1/auth/login",
            json={"username": "lowe_underwriter", "password": "Password123!", "mfa_code": "000000"},
        )
        assert r.status_code == 401
    locked = client.post(
        "/api/v1/auth/login",
        json={"username": "lowe_underwriter", "password": "Password123!", "mfa_code": code},
    )
    assert locked.status_code == 429

    # Oversized webhook body rejected with 413
    big = b"x" * (260 * 1024)
    r_big = client.post(
        "/api/v1/webhooks/shipment-events",
        content=big,
        headers={"Content-Type": "application/json", "X-Posta-Signature": "deadbeef"},
    )
    assert r_big.status_code == 413

    # simulate-webhook blocked (404) when ENVIRONMENT=production
    orig_env = settings.ENVIRONMENT
    try:
        settings.ENVIRONMENT = "production"
        admin_h = _login(client, "super_admin")
        r_sim = client.post(
            "/api/v1/integrations/simulate-webhook",
            json={"tracking_id": "TZP-NONE", "event_type": "IN_TRANSIT", "location": "Dar"},
            headers=admin_h,
        )
        assert r_sim.status_code == 404
    finally:
        settings.ENVIRONMENT = orig_env


def test_pass3_host_phishing_csv_rbac_and_reset_guard(client: TestClient):
    """Verify prod ignores spoofed Origin header for SMS links, restricts CSV dump, blocks reset-demo in prod, and hides vendor name."""
    posta_h = _login(client, "posta_officer")
    super_h = _login(client, "super_admin")

    # 1. posta_branch cannot dump full national shipments CSV (403)
    assert client.get("/api/v1/reports/shipments.csv", headers=posta_h).status_code == 403
    assert client.get("/api/v1/reports/shipments.csv", headers=super_h).status_code == 200

    # 2. posta_branch cannot list all company payments (403)
    assert client.get("/api/v1/payments", headers=posta_h).status_code == 403
    assert client.get("/api/v1/payments", headers=super_h).status_code == 200

    # 3. Create shipment & verify spoofed Origin cannot poison SMS claim link in production
    s = client.post("/api/v1/shipments", json=_sample_shipment_payload("TZP-PHISH-1"), headers=posta_h).json()
    orig_env = settings.ENVIRONMENT
    try:
        settings.ENVIRONMENT = "production"
        ho = client.post(
            f"/api/v1/shipments/{s['id']}/mark-handed-over",
            headers={**posta_h, "Origin": "https://evil-phish.example"},
        )
        assert ho.status_code == 201
        assert "evil-phish.example" not in ho.json()["eservice_url"]
        assert ho.json()["eservice_url"].startswith(settings.PUBLIC_ESERVICE_BASE_URL)

        # 4. reset-demo unconditionally blocked (404) in production
        assert client.post("/api/v1/admin/reset-demo", headers=super_h).status_code == 404
    finally:
        settings.ENVIRONMENT = orig_env


def test_pass4_turnstile_verification_enforced(client: TestClient):
    """Verify login enforces Turnstile token verification (action, hostname, fail-closed in prod)."""
    from unittest.mock import MagicMock, patch

    orig_secret = settings.TURNSTILE_SECRET
    orig_sitekey = settings.TURNSTILE_SITE_KEY
    orig_hosts = settings.TURNSTILE_HOSTNAMES
    orig_env = settings.ENVIRONMENT

    try:
        settings.TURNSTILE_SECRET = "1x0000000000000000000000000000000AA"
        settings.TURNSTILE_SITE_KEY = "0x4AAAAAAHAW-Wdrf-A0ZJTW"
        settings.TURNSTILE_HOSTNAMES = "loweinsurance.co.tz,www.loweinsurance.co.tz"

        # 1. demo-personas exposes configured site key without secret
        meta = client.get("/api/v1/auth/demo-personas")
        assert meta.status_code == 200
        assert meta.json()["turnstile_site_key"] == "0x4AAAAAAHAW-Wdrf-A0ZJTW"

        # 2. Missing turnstile_token rejected with 403
        r_missing = client.post(
            "/api/v1/auth/login",
            json={"username": "posta_officer", "password": "Password123!"},
        )
        assert r_missing.status_code == 403

        # 3. Valid token (mocked Cloudflare siteverify) with wrong action/hostname rejected (403)
        def _mock_client(payload: dict, status_code: int = 200):
            resp = MagicMock()
            resp.status_code = status_code
            resp.json.return_value = payload
            inst = MagicMock()
            inst.post.return_value = resp
            cm = MagicMock()
            cm.__enter__.return_value = inst
            cm.__exit__.return_value = False
            return cm

        with patch("app.core.turnstile.httpx.Client", return_value=_mock_client({"success": False, "error-codes": ["invalid-input-response"]})):
            r_bad = client.post(
                "/api/v1/auth/login",
                json={"username": "posta_officer", "password": "Password123!", "turnstile_token": "bad-token"},
            )
            assert r_bad.status_code == 403

        with patch("app.core.turnstile.httpx.Client", return_value=_mock_client({"success": True, "action": "other", "hostname": "loweinsurance.co.tz"})):
            r_wrong_action = client.post(
                "/api/v1/auth/login",
                json={"username": "posta_officer", "password": "Password123!", "turnstile_token": "tok-action"},
            )
            assert r_wrong_action.status_code == 403

        with patch("app.core.turnstile.httpx.Client", return_value=_mock_client({"success": True, "action": "login", "hostname": "evil.example"})):
            r_wrong_host = client.post(
                "/api/v1/auth/login",
                json={"username": "posta_officer", "password": "Password123!", "turnstile_token": "tok-host"},
            )
            assert r_wrong_host.status_code == 403

        # 4. Matching success + action="login" + allowlisted hostname allows credential login
        with patch("app.core.turnstile.httpx.Client", return_value=_mock_client({"success": True, "action": "login", "hostname": "loweinsurance.co.tz"})):
            r_ok = client.post(
                "/api/v1/auth/login",
                json={"username": "posta_officer", "password": "Password123!", "turnstile_token": "tok-valid"},
            )
            assert r_ok.status_code == 200
            assert r_ok.json()["access_token"]

        # 5. Production fails closed when TURNSTILE_SITE_KEY is configured without TURNSTILE_SECRET
        settings.ENVIRONMENT = "production"
        settings.TURNSTILE_SECRET = ""
        r_fail_closed = client.post(
            "/api/v1/auth/login",
            json={"username": "posta_officer", "password": "Password123!", "turnstile_token": "tok-valid"},
        )
        assert r_fail_closed.status_code == 403
    finally:
        settings.TURNSTILE_SECRET = orig_secret
        settings.TURNSTILE_SITE_KEY = orig_sitekey
        settings.TURNSTILE_HOSTNAMES = orig_hosts
        settings.ENVIRONMENT = orig_env


def test_pass5_main_admin_email_login_stealth_and_public_track(client: TestClient):
    """Verify hidden primary admin bootstrap, email login, stealth against other admins, discovery blocks, and query/policy tracking."""
    from app.core.security import hash_password
    from app.db.database import get_db
    from app.db.seed import seed_database
    from app.main import app

    orig_email = settings.MAIN_ADMIN_EMAIL
    orig_uname = settings.MAIN_ADMIN_USERNAME
    orig_hash = settings.MAIN_ADMIN_PASSWORD_HASH
    orig_env = settings.ENVIRONMENT

    try:
        settings.MAIN_ADMIN_EMAIL = "principal.admin@example.tz"
        settings.MAIN_ADMIN_USERNAME = "principal_stealth_01"
        settings.MAIN_ADMIN_PASSWORD_HASH = hash_password("TestSecret#2026")

        db_gen = app.dependency_overrides[get_db]()
        db = next(db_gen)
        try:
            seed_database(db, include_sample_shipments=False)
        finally:
            try:
                next(db_gen)
            except StopIteration:
                pass

        # 1. Principal admin can log in using EMAIL (case-insensitive) as well as username
        r_login = client.post(
            "/api/v1/auth/login",
            json={"username": "Principal.Admin@Example.TZ", "password": "TestSecret#2026"},
        )
        assert r_login.status_code == 200
        principal_token = r_login.json()["access_token"]
        principal_h = {"Authorization": f"Bearer {principal_token}"}
        principal_id = r_login.json()["user"]["id"]

        # 2. Regular super_admin and lowe_admin CANNOT see or modify principal admin in /users or demo-personas
        sa_h = _login(client, "super_admin")
        la_h = _login(client, "lowe_admin")
        assert all(u["id"] != principal_id for u in client.get("/api/v1/users", headers=sa_h).json())
        assert all(u["id"] != principal_id for u in client.get("/api/v1/users", headers=la_h).json())
        assert all(u["id"] != principal_id for u in client.get("/api/v1/auth/client-config").json()["personas"])
        assert client.patch(f"/api/v1/users/{principal_id}", json={"is_active": False}, headers=sa_h).status_code == 403
        assert (
            client.post(
                f"/api/v1/users/{principal_id}/reset-password",
                json={"new_password": "OverridePassword1!"},
                headers=sa_h,
            ).status_code
            == 403
        )
        # Principal CAN view users including self
        assert any(u["id"] == principal_id for u in client.get("/api/v1/users", headers=principal_h).json())

        # 3. Public Track accepts query param ?q=, slashes, insurance_ref, and policy_no
        posta_h = _login(client, "posta_officer")
        uw_h = _login(client, "lowe_underwriter")
        fin_h = _login(client, "lowe_finance")
        created = client.post(
            "/api/v1/shipments",
            json=_sample_shipment_payload("TZP/2026/404", declared_value_tzs=1200000),
            headers=posta_h,
        )
        assert created.status_code == 201
        sid = created.json()["id"]
        ins_ref = created.json()["insurance_ref"]
        assert client.post(
            f"/api/v1/shipments/{sid}/decision",
            json={"decision": "Approved", "reason_code": "OK"},
            headers=uw_h,
        ).status_code == 200
        pay_res = client.post(
            "/api/v1/payments",
            json={
                "shipment_id": sid,
                "payer_name": "Sender",
                "channel": "Mobile Money",
                "adapter_code": "mpesa",
                "external_tx_id": "TX-TRACK-404",
                "amount_tzs": created.json()["latest_quote"]["total_premium_tzs"],
            },
            headers=fin_h,
        )
        assert pay_res.status_code == 201
        assert (
            client.post(
                f"/api/v1/payments/{pay_res.json()['id']}/reconcile",
                json={"notes": "OK"},
                headers=fin_h,
            ).status_code
            == 200
        )
        pol_res = client.post(f"/api/v1/policies/issue/{sid}", json={}, headers=fin_h)
        assert pol_res.status_code == 201
        pol_no = pol_res.json()["policy_no"]

        t1 = client.get("/api/v1/public/track", params={"q": "tzp/2026/404"})
        t2 = client.get(f"/api/v1/public/track/{ins_ref}")
        t3 = client.get("/api/v1/public/track", params={"q": pol_no})
        assert t1.status_code == 200 and t1.json()["posta_tracking_id"] == "TZP/2026/404"
        assert t2.status_code == 200 and t2.json()["insurance_ref"] == ins_ref
        assert t3.status_code == 200 and t3.json()["policy_no"] == pol_no

        # 4. Production hides API docs/swagger/graphql discovery paths (404)
        settings.ENVIRONMENT = "production"
        for probe in ("/docs", "/redoc", "/openapi.json", "/swagger", "/swagger-ui", "/api-docs", "/graphql", "/metrics"):
            assert client.get(probe).status_code == 404
    finally:
        settings.MAIN_ADMIN_EMAIL = orig_email
        settings.MAIN_ADMIN_USERNAME = orig_uname
        settings.MAIN_ADMIN_PASSWORD_HASH = orig_hash
        settings.ENVIRONMENT = orig_env








