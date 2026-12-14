import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.security_middleware import security_headers_and_rate_limit_middleware
from app.db.database import Base, SessionLocal, engine
from app.db.seed import seed_database
from app.routers import admin_reports, auth, claims, handover, integrations, payments_policies, shipments, users


from sqlalchemy import text


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    # Safe additive column migration for existing local SQLite databases
    if settings.DATABASE_URL.startswith("sqlite"):
        with engine.begin() as conn:
            cols = [row[1] for row in conn.execute(text("PRAGMA table_info(users)")).fetchall()]
            if "avatar_url" not in cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN avatar_url VARCHAR(255)"))
            if "failed_login_attempts" not in cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN failed_login_attempts INTEGER NOT NULL DEFAULT 0"))
            if "locked_until" not in cols:
                conn.execute(text("ALTER TABLE users ADD COLUMN locked_until DATETIME"))
            s_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(shipments)")).fetchall()]
            if "plan_code" not in s_cols:
                conn.execute(text("ALTER TABLE shipments ADD COLUMN plan_code VARCHAR(30) NOT NULL DEFAULT 'STANDARD'"))
            if "contract_accepted" not in s_cols:
                conn.execute(text("ALTER TABLE shipments ADD COLUMN contract_accepted BOOLEAN NOT NULL DEFAULT 1"))
            if "contract_version" not in s_cols:
                conn.execute(
                    text("ALTER TABLE shipments ADD COLUMN contract_version VARCHAR(60) NOT NULL DEFAULT 'LIPCAMS-CONTRACT-v1.0'")
                )
            if "contract_accepted_at" not in s_cols:
                conn.execute(text("ALTER TABLE shipments ADD COLUMN contract_accepted_at DATETIME"))
            if "delivery_status" not in s_cols:
                conn.execute(text("ALTER TABLE shipments ADD COLUMN delivery_status VARCHAR(30) NOT NULL DEFAULT 'BOOKED'"))
            h_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(delivery_handovers)")).fetchall()]
            if h_cols:
                if "receiver_id_number" not in h_cols:
                    conn.execute(text("ALTER TABLE delivery_handovers ADD COLUMN receiver_id_number VARCHAR(80)"))
                if "handover_mode" not in h_cols:
                    conn.execute(
                        text("ALTER TABLE delivery_handovers ADD COLUMN handover_mode VARCHAR(30) NOT NULL DEFAULT 'CUSTOMER_QR'")
                    )
                if "assisted_by_name" not in h_cols:
                    conn.execute(text("ALTER TABLE delivery_handovers ADD COLUMN assisted_by_name VARCHAR(150)"))
                if "failed_attempts" not in h_cols:
                    conn.execute(
                        text("ALTER TABLE delivery_handovers ADD COLUMN failed_attempts INTEGER NOT NULL DEFAULT 0")
                    )
            us_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(user_sessions)")).fetchall()]
            if us_cols and "session_id" not in us_cols:
                conn.execute(text("DROP TABLE user_sessions"))
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=(
        "Parcel & Cargo Insurance Management System for LÖWE Insurance Agency and "
        "Tanzania Posts Corporation (POSTA) integration."
    ),
    lifespan=lifespan,
)

origins = [o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def security_middleware(request: Request, call_next):
    return await security_headers_and_rate_limit_middleware(request, call_next)


@app.middleware("http")
async def correlation_id_middleware(request: Request, call_next):
    corr = request.headers.get("X-Correlation-ID") or uuid.uuid4().hex[:16]
    request.state.correlation_id = corr
    response = await call_next(request)
    response.headers["X-Correlation-ID"] = corr
    return response


@app.get("/api/health", tags=["System"])
def health():
    return {
        "status": "ok",
        "service": "lipcams-api",
        "version": settings.APP_VERSION,
        "demo_mode": settings.ENABLE_DEMO_QUICK_LOGIN,
    }


app.include_router(auth.router)
app.include_router(users.router)
app.include_router(handover.router)
app.include_router(integrations.router)
app.include_router(shipments.router)
app.include_router(payments_policies.router)
app.include_router(claims.router)
app.include_router(admin_reports.router)
