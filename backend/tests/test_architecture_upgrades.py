import os
import tempfile
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, inspect
from sqlalchemy.orm import sessionmaker

from app.core.config import settings
from app.core.security_middleware import SlidingWindowRateLimiter, rate_limiter
from app.db.database import Base, get_db
from app.db.migrations import get_current_alembic_revision, run_startup_migrations
from app.db.seed import seed_database
from app.main import app
from app.models.entities import DeliveryHandover, Payment, Shipment
from app.services import notifications, storage


@pytest.fixture()
def upgrade_env():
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
    seed_database(db, include_sample_shipments=True)
    db.close()

    def override_get_db():
        s = TestingSession()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c, test_engine, TestingSession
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


def test_storage_local_and_mocked_r2(monkeypatch):
    # Local filesystem fallback
    monkeypatch.setattr(settings, "R2_ENDPOINT", "")
    monkeypatch.setattr(settings, "R2_BUCKET", "")
    monkeypatch.setattr(settings, "R2_ACCESS_KEY_ID", "")
    monkeypatch.setattr(settings, "R2_SECRET_ACCESS_KEY", "")
    assert storage.r2_enabled() is False

    local_name = "test_arch_local.txt"
    storage.save_object("shipment_media", local_name, b"hello-local", "text/plain")
    assert storage.load_object("shipment_media", local_name) == b"hello-local"
    storage.delete_object("shipment_media", local_name)
    assert storage.load_object("shipment_media", local_name) is None

    # Mocked Cloudflare R2 S3 client
    bucket_store: dict[tuple[str, str], bytes] = {}

    class _FakeBody:
        def __init__(self, data: bytes):
            self._data = data

        def read(self) -> bytes:
            return self._data

    class _FakeS3:
        def put_object(self, *, Bucket: str, Key: str, Body: bytes, ContentType: str = ""):
            bucket_store[(Bucket, Key)] = Body

        def get_object(self, *, Bucket: str, Key: str):
            if (Bucket, Key) not in bucket_store:
                raise KeyError("NoSuchKey")
            return {"Body": _FakeBody(bucket_store[(Bucket, Key)])}

        def delete_object(self, *, Bucket: str, Key: str):
            bucket_store.pop((Bucket, Key), None)

    monkeypatch.setattr(settings, "R2_ENDPOINT", "https://example.r2.cloudflarestorage.com")
    monkeypatch.setattr(settings, "R2_BUCKET", "lowe-test-bucket")
    monkeypatch.setattr(settings, "R2_ACCESS_KEY_ID", "test-key")
    monkeypatch.setattr(settings, "R2_SECRET_ACCESS_KEY", "test-secret")
    monkeypatch.setattr(storage, "_get_s3_client", lambda: _FakeS3())

    assert storage.r2_enabled() is True
    path_ref = storage.save_object("claim_documents", "proof.jpg", b"\xff\xd8\xff\xe0MOCK", "image/jpeg")
    assert path_ref == "r2:claim_documents/proof.jpg"
    assert storage.load_object("claim_documents", "proof.jpg") == b"\xff\xd8\xff\xe0MOCK"
    assert storage.load_object("claim_documents", path_ref) == b"\xff\xd8\xff\xe0MOCK"
    storage.delete_object("claim_documents", path_ref)
    assert ("lowe-test-bucket", "claim_documents/proof.jpg") not in bucket_store


def test_alembic_startup_migrations_fresh_and_legacy():
    fd1, p1 = tempfile.mkstemp(suffix=".db")
    os.close(fd1)
    fd2, p2 = tempfile.mkstemp(suffix=".db")
    os.close(fd2)
    try:
        e_fresh = create_engine(f"sqlite:///{p1}", future=True)
        rev1 = run_startup_migrations(e_fresh)
        assert rev1 == "0001_baseline"
        tables1 = set(inspect(e_fresh).get_table_names())
        assert {"users", "shipments", "rate_limit_hits", "alembic_version"}.issubset(tables1)
        assert get_current_alembic_revision(e_fresh) == "0001_baseline"
        e_fresh.dispose()

        e_legacy = create_engine(f"sqlite:///{p2}", future=True)
        Base.metadata.create_all(bind=e_legacy)
        rev2 = run_startup_migrations(e_legacy)
        assert rev2 == "0001_baseline"
        tables2 = set(inspect(e_legacy).get_table_names())
        assert "alembic_version" in tables2
        e_legacy.dispose()
    finally:
        for p in (p1, p2):
            if os.path.exists(p):
                os.remove(p)


def test_shipments_list_eliminates_n_plus_one(upgrade_env):
    client, test_engine, TestingSession = upgrade_env
    token = _login(client, "posta_officer")

    # Create several extra shipments so any N+1 per-shipment queries stand out clearly
    for idx in range(7):
        res = client.post(
            "/api/v1/shipments",
            headers=_auth(token),
            json={
                "posta_tracking_id": f"TZP-N1-{1000 + idx}",
                "shipment_type": "Parcel",
                "territory": "Local",
                "commodity": "Electronics",
                "weight_kg": 1.5,
                "item_count": 1,
                "origin": "Dar es Salaam GPO",
                "destination": "Arusha",
                "declared_value_tzs": 400000,
                "plan_code": "STANDARD",
                "contract_accepted": True,
                "consent_given": True,
                "sender_name": f"Sender {idx}",
                "sender_phone": "+255712000001",
                "receiver_name": f"Receiver {idx}",
                "receiver_phone": "+255713000002",
            },
        )
        assert res.status_code == 201, res.text

    sql_count = 0

    def _count_queries(_conn, _cursor, statement, _parameters, _context, _executemany):
        nonlocal sql_count
        if statement.lstrip().upper().startswith("SELECT"):
            sql_count += 1

    event.listen(test_engine, "before_cursor_execute", _count_queries)
    try:
        list_res = client.get("/api/v1/shipments", headers=_auth(token))
        assert list_res.status_code == 200
        assert len(list_res.json()) >= 10
    finally:
        event.remove(test_engine, "before_cursor_execute", _count_queries)

    # Eager loading should execute a bounded fixed number of queries (~6-10) rather than N*10 (100+).
    assert sql_count <= 15, f"Expected <=15 SQL SELECTs with eager loading, observed {sql_count}"


def test_sql_reports_summary_and_analytics_accuracy(upgrade_env):
    client, _eng, TestingSession = upgrade_env
    token = _login(client, "lowe_admin")

    sum_res = client.get("/api/v1/reports/summary", headers=_auth(token))
    assert sum_res.status_code == 200
    summary = sum_res.json()

    an_res = client.get("/api/v1/reports/analytics", headers=_auth(token))
    assert an_res.status_code == 200
    analytics = an_res.json()

    with TestingSession() as db:
        total_shipments = db.query(Shipment).count()
        reconciled_sum = sum(
            p.amount_tzs for p in db.query(Payment).filter(Payment.reconciliation_status == "Reconciled").all()
        )
    assert summary["shipment_count"] == total_shipments
    assert summary["reconciled_premium_tzs"] == pytest.approx(reconciled_sum, abs=0.05)
    assert sum(p["count"] for p in analytics["by_product"]) == total_shipments
    assert sum(analytics["delivery_funnel"].values()) == total_shipments


def test_double_payment_reconciliation_and_assisted_otp_lock(upgrade_env):
    client, _eng, TestingSession = upgrade_env
    posta_tok = _login(client, "posta_officer")
    fin_tok = _login(client, "lowe_finance")

    with TestingSession() as db:
        s = db.query(Shipment).first()
        assert s is not None
        sid = s.id

    pay_res = client.post(
        "/api/v1/payments",
        headers=_auth(posta_tok),
        json={
            "shipment_id": sid,
            "payer_name": "Test Customer",
            "channel": "POSTA Counter Cash",
            "adapter_code": "posta_settlement",
            "external_tx_id": "PST-LOCK-991",
            "amount_tzs": 12000,
        },
    )
    assert pay_res.status_code == 201
    pid = pay_res.json()["id"]

    rec1 = client.post(f"/api/v1/payments/{pid}/reconcile", headers=_auth(fin_tok), json={"notes": "OK"})
    assert rec1.status_code == 200
    rec2 = client.post(f"/api/v1/payments/{pid}/reconcile", headers=_auth(fin_tok), json={"notes": "Dup"})
    assert rec2.status_code == 400

    # Generate handover OTP and verify assisted handover enforces MAX_OTP_ATTEMPTS lockout
    ho_res = client.post(
        f"/api/v1/shipments/{sid}/handover/generate",
        headers=_auth(posta_tok),
        json={"ttl_minutes": 30},
    )
    assert ho_res.status_code == 201

    statuses = []
    for _ in range(settings.MAX_OTP_ATTEMPTS):
        r = client.post(
            f"/api/v1/shipments/{sid}/handover/assisted",
            headers=_auth(posta_tok),
            data={
                "otp_code": "000000",
                "condition": "GOOD",
                "receiver_name": "Receiver Check",
                "receiver_id_number": "NIDA-123456",
            },
        )
        statuses.append(r.status_code)

    assert statuses[:-1] == [400] * (settings.MAX_OTP_ATTEMPTS - 1)
    assert statuses[-1] == 429

    with TestingSession() as db:
        locked = (
            db.query(DeliveryHandover)
            .filter(DeliveryHandover.shipment_id == sid)
            .order_by(DeliveryHandover.id.desc())
            .first()
        )
        assert locked is not None and locked.status == "OTP_LOCKED"


def test_shared_db_rate_limiter_across_workers(monkeypatch, upgrade_env):
    _client, _eng, TestingSession = upgrade_env
    worker_a = SlidingWindowRateLimiter()
    worker_b = SlidingWindowRateLimiter()

    ok1, _ = worker_a._check_db("login:198.51.100.77", max_requests=2, window_seconds=60, session_factory=TestingSession)
    ok2, _ = worker_b._check_db("login:198.51.100.77", max_requests=2, window_seconds=60, session_factory=TestingSession)
    ok3, retry = worker_a._check_db("login:198.51.100.77", max_requests=2, window_seconds=60, session_factory=TestingSession)

    assert ok1 is True
    assert ok2 is True
    assert ok3 is False
    assert retry >= 1

    # Verify check() production/postgresql routing branch evaluates without AttributeError
    from app.core import security_middleware as sm

    orig_check_db = worker_a._check_db
    monkeypatch.setattr(sm.engine.dialect, "name", "postgresql")
    monkeypatch.delenv("PYTEST_CURRENT_TEST", raising=False)
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(
        worker_a,
        "_check_db",
        lambda key, max_requests, window_seconds: orig_check_db(
            key, max_requests, window_seconds, session_factory=TestingSession
        ),
    )
    ok4, _ = worker_a.check("api:203.0.113.5", max_requests=2, window_seconds=60)
    assert ok4 is True


def test_sms_gateway_dispatch_beem_nextsms_and_fallback(monkeypatch, upgrade_env):
    _client, _eng, TestingSession = upgrade_env

    # Default SMS_ENABLED=False keeps PREVIEW_LOGGED
    monkeypatch.setattr(settings, "SMS_ENABLED", False)
    with TestingSession() as db:
        entry_prev = notifications.queue_notification(
            db,
            shipment_id=None,
            recipient_phone="0712345678",
            recipient_name="Test",
            event_type="TEST_EVENT",
            message_body="Preview test message",
        )
        assert entry_prev.status == "PREVIEW_LOGGED"

    calls: list[tuple[str, dict, tuple[str, str]]] = []

    class _FakeResp:
        def __init__(self, status_code: int):
            self.status_code = status_code

    class _FakeClient:
        def __init__(self, timeout: float = 6.0):
            self.timeout = timeout

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url: str, *, auth=None, json=None):
            calls.append((url, json, auth))
            return _FakeResp(200)

    monkeypatch.setattr(settings, "SMS_ENABLED", True)
    monkeypatch.setattr(settings, "BEEM_API_KEY", "beem_key")
    monkeypatch.setattr(settings, "BEEM_SECRET_KEY", "beem_secret")
    monkeypatch.setattr(settings, "NEXTSMS_USERNAME", "next_u")
    monkeypatch.setattr(settings, "NEXTSMS_PASSWORD", "next_p")
    monkeypatch.setattr(notifications.httpx, "Client", _FakeClient)

    assert notifications.normalize_tz_msisdn("0712345678") == "255712345678"
    assert notifications.dispatch_sms("0712345678", "Beem hello", "beem_africa_ready") == "SENT"
    assert calls[-1][0] == "https://apisms.beem.africa/v1/send"
    assert calls[-1][1]["recipients"][0]["dest_addr"] == "255712345678"

    assert notifications.dispatch_sms("+255754000111", "Next hello", "nextsms_ready") == "SENT"
    assert calls[-1][0] == "https://messaging-service.co.tz/api/sms/v1/text/single"
    assert calls[-1][1]["to"] == "255754000111"

    class _FailingClient(_FakeClient):
        def post(self, url: str, *, auth=None, json=None):
            raise RuntimeError("Gateway timeout")

    monkeypatch.setattr(notifications.httpx, "Client", _FailingClient)
    assert notifications.dispatch_sms("0712345678", "Fail safely", "beem_africa_ready") == "FAILED"


def test_deep_health_requires_admin_and_hides_vendors(upgrade_env):
    client, _eng, _TS = upgrade_env
    anon = client.get("/api/v1/health/deep")
    assert anon.status_code == 401

    posta_tok = _login(client, "posta_officer")
    forbidden = client.get("/api/v1/health/deep", headers=_auth(posta_tok))
    assert forbidden.status_code == 403

    admin_tok = _login(client, "lowe_admin")
    ok = client.get("/api/v1/health/deep", headers=_auth(admin_tok))
    assert ok.status_code == 200
    body = ok.json()
    assert body["status"] == "ok"
    assert body["db_ok"] is True
    assert "object_storage" in body
    raw_text = str(body).lower()
    for vendor in ("cloudflare", "railway", "beem", "nextsms", "azampay"):
        assert vendor not in raw_text
