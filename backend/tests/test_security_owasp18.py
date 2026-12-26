import hashlib
import hmac
import json
import os
import tempfile
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import settings
from app.core.security import create_access_token
from app.core.security_middleware import rate_limiter
from app.db.database import Base, get_db
from app.db.seed import seed_database
from app.main import app
from app.models.entities import ApiClient, DeliveryHandover, Shipment, User, UserSession
from app.routers.handover import _resolve_handover_base


@pytest.fixture()
def sec_env():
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
        yield c, TestingSession
    app.dependency_overrides.clear()
    test_engine.dispose()
    if os.path.exists(path):
        os.remove(path)


def _login(client: TestClient, username: str, password: str = "Password123!") -> str:
    res = client.post("/api/v1/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_01_sqli_parameterized_queries(sec_env):
    client, _ = sec_env
    token = _login(client, "lowe_admin")
    payloads = [
        "' OR '1'='1",
        "TZP-1'; DROP TABLE users; --",
        "1 UNION SELECT 1,username,password_hash FROM users --",
    ]
    for p in payloads:
        r1 = client.get("/api/v1/public/track", params={"q": p})
        assert r1.status_code == 404
        r2 = client.get("/api/v1/policies/verify", params={"policy_no": p})
        assert r2.status_code == 404
        r3 = client.get("/api/v1/shipments", params={"search": p}, headers=_auth(token))
        assert r3.status_code == 200
        assert r3.json() == []


def test_02_xss_security_headers_and_csv_sanitization(sec_env):
    client, _ = sec_env
    r = client.get("/api/v1/policies/verify", params={"policy_no": "<script>alert(1)</script>"})
    assert r.status_code == 404
    assert r.headers.get("content-type", "").startswith("application/json")
    assert r.headers.get("x-content-type-options") == "nosniff"
    assert r.headers.get("x-frame-options") == "DENY"
    csp = r.headers.get("content-security-policy", "")
    assert "object-src 'none'" in csp
    assert "frame-ancestors 'none'" in csp

    # CSV formula injection must be prefixed so Excel never executes it
    token = _login(client, "posta_officer")
    created = client.post(
        "/api/v1/shipments",
        json={
            "shipment_type": "Parcel",
            "territory": "Local",
            "commodity": "Clothes",
            "sender_name": "=CMD|' /C calc'!A0",
            "receiver_name": "Safe Receiver",
            "origin": "Dar es Salaam",
            "destination": "Arusha",
            "declared_value_tzs": 100000,
        },
        headers=_auth(token),
    )
    assert created.status_code == 201
    admin_tok = _login(client, "lowe_admin")
    csv_res = client.get("/api/v1/reports/shipments.csv", headers=_auth(admin_tok))
    assert csv_res.status_code == 200
    assert "'=CMD" in csv_res.text


def test_03_and_05_csrf_and_strict_cors(sec_env):
    client, _ = sec_env
    # Spoofed cookies / headers never authenticate bearer-only endpoints
    client.cookies.set("access_token", "forged")
    client.cookies.set("session", "admin")
    res = client.get(
        "/api/v1/users",
        headers={"X-Forwarded-User": "super_admin"},
    )
    client.cookies.clear()
    assert res.status_code == 401

    # Untrusted evil origin never receives ACAO or ACAC
    preflight = client.options(
        "/api/v1/auth/login",
        headers={
            "Origin": "https://evil-attacker.example.com",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert preflight.status_code == 400
    assert preflight.headers.get("access-control-allow-origin") is None


def test_04_ssrf_handover_host_pinning(sec_env):
    client, _ = sec_env
    from starlette.requests import Request as StarletteRequest

    orig_env = settings.ENVIRONMENT
    try:
        settings.ENVIRONMENT = "production"
        scope = {
            "type": "http",
            "method": "GET",
            "path": "/api/v1/handover/abc/qr.png",
            "headers": [
                (b"origin", b"https://169.254.169.254"),
                (b"x-forwarded-host", b"evil-ssrf.example.com"),
            ],
        }
        req = StarletteRequest(scope)
        assert _resolve_handover_base(req) == settings.PUBLIC_HANDOVER_BASE_URL
    finally:
        settings.ENVIRONMENT = orig_env


def test_08_session_hijacking_and_jwt_hardening(sec_env):
    client, SessionLocal = sec_env
    # 1. alg=none JWT must fail
    import base64

    h = base64.urlsafe_b64encode(b'{"alg":"none","typ":"JWT"}').decode().rstrip("=")
    p = base64.urlsafe_b64encode(
        json.dumps({"sub": "lowe_admin", "uid": 1, "role": "lowe_admin", "sid": "fake", "exp": 9999999999, "iat": 1700000000}).encode()
    ).decode().rstrip("=")
    assert client.get("/api/v1/users", headers=_auth(f"{h}.{p}.")).status_code == 401

    # 2. Signed JWT missing mandatory sid claim must fail
    db = SessionLocal()
    u = db.query(User).filter(User.username == "lowe_admin").first()
    uid = u.id
    db.close()
    no_sid_token = create_access_token(subject="lowe_admin", role="lowe_admin", user_id=uid, portal="lowe", session_id="")
    assert client.get("/api/v1/users", headers=_auth(no_sid_token)).status_code == 401

    # 3. Logout immediately revokes valid JWT session server-side
    tok = _login(client, "lowe_admin")
    assert client.get("/api/v1/auth/me", headers=_auth(tok)).status_code == 200
    assert client.post("/api/v1/auth/logout", headers=_auth(tok)).status_code == 200
    assert client.get("/api/v1/auth/me", headers=_auth(tok)).status_code == 401

    # 4. Idle timeout rejects stale session
    tok2 = _login(client, "lowe_admin")
    db = SessionLocal()
    sess = db.query(UserSession).filter(UserSession.revoked_at.is_(None)).order_by(UserSession.id.desc()).first()
    sess.last_activity_at = datetime.now(timezone.utc) - timedelta(minutes=settings.SESSION_IDLE_TIMEOUT_MINUTES + 2)
    db.commit()
    db.close()
    assert client.get("/api/v1/auth/me", headers=_auth(tok2)).status_code == 401


def test_09_exposed_sandbox_keys_blocked_in_production(sec_env):
    client, SessionLocal = sec_env
    orig_env = settings.ENVIRONMENT
    try:
        settings.ENVIRONMENT = "production"
        # Known sandbox API key MUST be rejected even if present in DB from earlier seeding
        res = client.get("/api/v1/shipments", headers={"X-API-Key": "lipcams_posta_sandbox_key_2026"})
        assert res.status_code == 401

        # Production seed_database deactivates default sandbox client and never activates it
        db = SessionLocal()
        seed_database(db, include_sample_shipments=False)
        sandbox_row = db.query(ApiClient).filter(ApiClient.client_name == "POSTA-ICT-SANDBOX").first()
        assert sandbox_row is None or sandbox_row.is_active is False
        db.close()

        # Login/user payloads must never leak secret fields
        login_res = client.post("/api/v1/auth/login", json={"username": "lowe_admin", "password": "Password123!"})
        assert login_res.status_code == 200
        body_text = json.dumps(login_res.json())
        assert "password_hash" not in body_text
        assert "mfa_secret" not in body_text
        assert "SECRET_KEY" not in body_text
    finally:
        settings.ENVIRONMENT = orig_env


def test_10_unauthenticated_endpoints_and_discovery_hidden(sec_env):
    client, _ = sec_env
    for path in (
        "/api/v1/shipments",
        "/api/v1/users",
        "/api/v1/claims",
        "/api/v1/payments",
        "/api/v1/audit",
        "/api/v1/tariffs",
        "/api/v1/authority-rules",
        "/api/v1/integrations/overview",
        "/api/v1/reports/summary",
    ):
        assert client.get(path).status_code == 401, path

    orig_env = settings.ENVIRONMENT
    try:
        settings.ENVIRONMENT = "production"
        for hidden in ("/docs", "/redoc", "/openapi.json", "/swagger", "/swagger-ui", "/api-docs", "/graphql", "/metrics"):
            assert client.get(hidden).status_code == 404, hidden
    finally:
        settings.ENVIRONMENT = orig_env


def test_11_mass_assignment_blocked(sec_env):
    client, SessionLocal = sec_env
    posta_tok = _login(client, "posta_officer")
    # Extra privileged / server-computed fields cannot tamper shipment status or totals
    s_res = client.post(
        "/api/v1/shipments",
        json={
            "shipment_type": "Parcel",
            "territory": "Local",
            "commodity": "Books",
            "sender_name": "Sender One",
            "receiver_name": "Receiver One",
            "origin": "Dar es Salaam",
            "destination": "Dodoma",
            "declared_value_tzs": 2000000,
            "status": "Approved",
            "total_premium_tzs": 1.0,
            "is_primary_admin": True,
        },
        headers=_auth(posta_tok),
    )
    assert s_res.status_code == 201
    assert s_res.json()["latest_quote"]["total_premium_tzs"] >= 5000.0

    # User creation cannot assign privileged primary flag or cross portal boundaries
    admin_tok = _login(client, "lowe_admin")
    cross_portal = client.post(
        "/api/v1/users",
        json={
            "username": "cross_portal_probe",
            "email": "cross@example.com",
            "full_name": "Cross Portal Probe",
            "password": "StrongPass!2026",
            "role": "posta_branch",
            "portal": "posta",
            "is_primary_admin": True,
        },
        headers=_auth(admin_tok),
    )
    assert cross_portal.status_code == 403

    u_res = client.post(
        "/api/v1/users",
        json={
            "username": "mass_assign_probe",
            "email": "mass@example.com",
            "full_name": "Mass Probe",
            "password": "StrongPass!2026",
            "role": "underwriter",
            "portal": "lowe",
            "is_primary_admin": True,
        },
        headers=_auth(admin_tok),
    )
    assert u_res.status_code in (200, 201)
    db = SessionLocal()
    u = db.query(User).filter(User.username == "mass_assign_probe").first()
    assert u is not None and u.is_primary_admin is False
    db.close()


def test_12_unverified_webhooks_rejected(sec_env):
    client, _ = sec_env
    payload = {"tracking_id": "TZP-NONE", "event_type": "IN_TRANSIT", "location": "DAR"}
    raw = json.dumps(payload).encode()

    # Unsigned webhook blocked
    assert client.post("/api/v1/webhooks/shipment-events", content=raw, headers={"Content-Type": "application/json"}).status_code == 401

    # In production, default sandbox HMAC secret MUST NOT verify webhooks
    orig_env = settings.ENVIRONMENT
    try:
        settings.ENVIRONMENT = "production"
        default_sig = "sha256=" + hmac.new(b"lipcams_posta_webhook_hmac_secret_2026", raw, hashlib.sha256).hexdigest()
        res = client.post(
            "/api/v1/webhooks/shipment-events",
            content=raw,
            headers={"Content-Type": "application/json", "X-Posta-Signature": default_sig},
        )
        assert res.status_code == 401
    finally:
        settings.ENVIRONMENT = orig_env

    # Forged AzamPay callback signature rejected
    cb = client.post(
        "/api/v1/payments/azampay/callback",
        json={"utilityref": "PAY-NONE", "transactionstatus": "success"},
        headers={"X-Callback-Signature": "deadbeef"},
    )
    assert cb.status_code in (401, 403)


def test_14_input_validation_bounds(sec_env):
    client, _ = sec_env
    tok = _login(client, "lowe_admin")
    # Negative or out-of-range product rate rejected
    bad_tariff = client.post(
        "/api/v1/maker-checker/tariff",
        json={
            "version_code": "T-BAD-1",
            "name": "Negative Rate Test",
            "min_premium_tzs": 5000,
            "product_rates": {"LPA": -0.25},
            "reason": "Testing input validation",
        },
        headers=_auth(tok),
    )
    assert bad_tariff.status_code == 422

    # Rate > 100% rejected
    high_tariff = client.post(
        "/api/v1/maker-checker/tariff",
        json={
            "version_code": "T-BAD-2",
            "name": "Excessive Rate Test",
            "min_premium_tzs": 5000,
            "product_rates": {"LPA": 2.5},
            "reason": "Testing input validation",
        },
        headers=_auth(tok),
    )
    assert high_tariff.status_code == 422

    # Oversized claim description (>5000 chars) rejected
    bad_claim = client.post(
        "/api/v1/claims/notices",
        json={
            "reference": "TZP-123",
            "loss_type": "Damaged",
            "description": "X" * 5500,
        },
        headers=_auth(tok),
    )
    assert bad_claim.status_code == 422

    # Negative declared value rejected
    bad_quote = client.post(
        "/api/v1/quotes/estimate",
        json={
            "shipment_type": "Parcel",
            "territory": "Local",
            "commodity": "Books",
            "declared_value_tzs": -5000,
        },
        headers=_auth(tok),
    )
    assert bad_quote.status_code == 422


def test_15_file_upload_validation_and_path_traversal(sec_env):
    client, SessionLocal = sec_env
    tok = _login(client, "posta_officer")
    created = client.post(
        "/api/v1/shipments",
        json={
            "shipment_type": "Parcel",
            "territory": "Local",
            "commodity": "Goods",
            "sender_name": "Alpha",
            "receiver_name": "Beta",
            "origin": "Dar es Salaam",
            "destination": "Mwanza",
            "declared_value_tzs": 250000,
        },
        headers=_auth(tok),
    )
    assert created.status_code == 201
    sid = created.json()["id"]

    # Fake PNG containing HTML/script payload must fail magic-byte validation
    bad_img = client.post(
        f"/api/v1/shipments/{sid}/media",
        data={"stage": "DISPATCH", "caption": "spoof"},
        files={"file": ("shell.png", b"<html><script>alert(1)</script></html>", "image/png")},
        headers=_auth(tok),
    )
    assert bad_img.status_code == 400

    # SVG upload must fail
    bad_svg = client.post(
        f"/api/v1/shipments/{sid}/media",
        data={"stage": "DISPATCH"},
        files={"file": ("xss.svg", b"<svg onload=alert(1)>", "image/svg+xml")},
        headers=_auth(tok),
    )
    assert bad_svg.status_code == 400

    # Valid tiny PNG succeeds and serves with Cache-Control: no-store, private + CSP sandbox
    minimal_png = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc```\x00\x00\x00\x04\x00\x01\xf6\x178U\x00\x00\x00\x00IEND\xaeB`\x82"
    )
    ok_img = client.post(
        f"/api/v1/shipments/{sid}/media",
        data={"stage": "DISPATCH"},
        files={"file": ("valid.png", minimal_png, "image/png")},
        headers=_auth(tok),
    )
    assert ok_img.status_code == 201
    served = client.get(ok_img.json()["url"])
    assert served.status_code == 200
    assert "object-src 'none'" in served.headers.get("content-security-policy", "")
    assert "no-store" in served.headers.get("cache-control", "")

    # Assisted counter handover rejects > 5 photos
    ho_gen = client.post(f"/api/v1/shipments/{sid}/handover/generate", json={}, headers=_auth(tok))
    assert ho_gen.status_code == 201
    otp = ho_gen.json()["otp_code"]
    too_many = [("photos", (f"p{i}.png", minimal_png, "image/png")) for i in range(6)]
    ho_fail = client.post(
        f"/api/v1/shipments/{sid}/handover/assisted",
        data={"otp_code": otp, "condition": "ISSUE", "receiver_name": "Beta", "receiver_id_number": "NIDA-123"},
        files=too_many,
        headers=_auth(tok),
    )
    assert ho_fail.status_code == 400
    assert "maximum of 5 photos" in ho_fail.json()["detail"].lower()

    # Path traversal blocked on media and avatars
    assert client.get("/api/v1/media/..%2F..%2Fapp%2Fmain.py").status_code == 404
    assert client.get("/api/v1/auth/avatars/..%2F..%2F.env").status_code == 404


def test_17_privilege_escalation_and_hidden_primary_admin(sec_env):
    client, _ = sec_env
    branch_tok = _login(client, "posta_officer")
    # Branch clerk cannot access admin users or propose tariff changes
    assert client.get("/api/v1/users", headers=_auth(branch_tok)).status_code == 403
    assert client.get("/api/v1/audit", headers=_auth(branch_tok)).status_code == 403
    assert (
        client.post(
            "/api/v1/maker-checker/tariff",
            json={
                "version_code": "T-ESC-1",
                "name": "Unauthorized Tariff",
                "min_premium_tzs": 5000,
                "product_rates": {"LPA": 0.01},
                "reason": "Escalation probe",
            },
            headers=_auth(branch_tok),
        ).status_code
        == 403
    )


def test_18_auth_bypass_edge_secret_and_turnstile_and_honeypot(sec_env):
    client, _ = sec_env
    # Bot honeypot filled -> 403
    hp = client.post(
        "/api/v1/auth/login",
        json={"username": "lowe_admin", "password": "Password123!", "website_hp": "https://bot.spam"},
    )
    assert hp.status_code == 403

    # Edge secret enforcement blocks spoofed or direct requests when enabled
    orig_edge = settings.EDGE_ORIGIN_SECRET
    orig_env = settings.ENVIRONMENT
    orig_ts = settings.TURNSTILE_SECRET
    try:
        settings.EDGE_ORIGIN_SECRET = "edge-verify-secret-xyz"
        assert client.get("/api/v1/public/track", params={"q": "NONE"}).status_code == 403
        assert client.get("/api/v1/public/track", params={"q": "NONE"}, headers={"X-Edge-Secret": "wrong"}).status_code == 403
        assert client.get("/api/v1/public/track", params={"q": "NONE"}, headers={"X-Edge-Secret": "edge-verify-secret-xyz"}).status_code == 404

        # Turnstile enforcement rejects login without challenge token in production
        settings.EDGE_ORIGIN_SECRET = ""
        settings.ENVIRONMENT = "production"
        settings.TURNSTILE_SECRET = "turnstile-secret-test"
        no_ts = client.post("/api/v1/auth/login", json={"username": "lowe_admin", "password": "Password123!"})
        assert no_ts.status_code == 403
    finally:
        settings.EDGE_ORIGIN_SECRET = orig_edge
        settings.ENVIRONMENT = orig_env
        settings.TURNSTILE_SECRET = orig_ts


def test_19_no_raw_error_details_leaked(sec_env):
    client, _ = sec_env
    branch_tok = _login(client, "posta_officer")
    lowe_admin_tok = _login(client, "lowe_admin")

    # 1. Forbidden response must never leak internal role slug
    r_forbidden = client.get("/api/v1/users", headers=_auth(branch_tok))
    assert r_forbidden.status_code == 403
    assert "posta_branch" not in r_forbidden.text
    assert "role '" not in r_forbidden.text.lower()

    # 2. Cross-portal role error must not enumerate allowed role slugs
    r_cross = client.post(
        "/api/v1/users",
        json={
            "username": "role_leak_probe",
            "email": "leak@example.com",
            "full_name": "Leak Probe",
            "password": "StrongPass!2026",
            "role": "posta_branch",
            "portal": "posta",
        },
        headers=_auth(lowe_admin_tok),
    )
    assert r_cross.status_code == 403
    assert "posta_branch" not in r_cross.text
    assert "lowe_admin" not in r_cross.text

    # 3. Validation error masks Pydantic internals/field schemas
    r_val = client.post(
        "/api/v1/shipments",
        json={"shipment_type": "InvalidType"},
        headers=_auth(branch_tok),
    )
    assert r_val.status_code == 422
    assert r_val.json() == {"detail": "Please review your details and try again."}
    assert "pydantic" not in r_val.text.lower()
    assert "value_error" not in r_val.text.lower()
