import gzip
import logging
import mimetypes
import uuid
from contextlib import asynccontextmanager
from functools import lru_cache
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response

logger = logging.getLogger("lipcams.app")

from app.core.config import settings
from app.core.deps import ActorContext, require_user_roles
from app.core.observability import configure_logging, init_sentry_if_configured
from app.core.security_middleware import security_headers_and_rate_limit_middleware
from app.db.database import Base, SessionLocal, engine
from app.db.migrations import get_current_alembic_revision, run_startup_migrations, run_with_seed_lock
from app.db.seed import seed_database
from app.services.storage import r2_enabled
from app.routers import admin_reports, auth, claims, handover, handover_media, integrations, payments_policies, shipments, users

configure_logging()
init_sentry_if_configured()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if settings.RUN_DB_MIGRATIONS_ON_STARTUP:
        run_startup_migrations(engine)
    else:
        Base.metadata.create_all(bind=engine)

    def _run_seed() -> None:
        db = SessionLocal()
        try:
            seed_database(db)
        finally:
            db.close()

    run_with_seed_lock(engine, _run_seed)
    if settings.is_production:
        if "change-in-production" in settings.SECRET_KEY or len(settings.SECRET_KEY.strip()) < 32:
            logger.critical("FATAL: Production SECRET_KEY is missing, weak, or using default placeholder.")
            raise RuntimeError("Insecure SECRET_KEY configuration prevented startup.")
        if settings.ENABLE_DEMO_QUICK_LOGIN:
            logger.error("SECURITY ALERT: ENABLE_DEMO_QUICK_LOGIN is True in production. Disable immediately.")
        if "sandbox" in settings.POSTA_DEMO_API_KEY or "webhook_hmac_secret_2026" in settings.POSTA_WEBHOOK_SECRET:
            logger.warning("SECURITY WARNING: Replace default POSTA API/webhook secrets in production .env.")
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=(
        "Parcel, Letter & Cargo Insurance Management System for LÖWE Insurance Agency and "
        "Tanzania Posts Corporation (POSTA)."
    ),
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None if settings.is_production else "/redoc",
    openapi_url=None if settings.is_production else "/openapi.json",
    lifespan=lifespan,
)


@app.exception_handler(RequestValidationError)
async def safe_validation_exception_handler(request: Request, exc: RequestValidationError):
    """Never expose internal field schemas, regexes, or Pydantic internals to end users."""
    logger.info("Validation error on %s: %s", request.url.path, exc.errors())
    return JSONResponse(
        status_code=422,
        content={"detail": "Please review your details and try again."},
    )


@app.exception_handler(HTTPException)
async def safe_http_exception_handler(request: Request, exc: HTTPException):
    """Mask any 5xx or technical HTTPException detail so internal issues are never revealed."""
    if exc.status_code >= 500:
        logger.error("HTTP %s on %s: %s", exc.status_code, request.url.path, exc.detail)
        return JSONResponse(
            status_code=500,
            content={"detail": "Something went wrong. Please try again shortly."},
        )
    return JSONResponse(status_code=exc.status_code, content={"detail": str(exc.detail)})


@app.exception_handler(Exception)
async def safe_unhandled_exception_handler(request: Request, exc: Exception):
    """Zero-leak catch-all: log internally, return calm generic message to client."""
    logger.exception("Unhandled error on %s: %s", request.url.path, exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "We could not complete your request right now. Please try again shortly."},
    )


origins = [o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()]
cors_regex = (
    None
    if settings.is_production
    else (
        r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$"
        r"|^https://[a-zA-Z0-9.-]+\.(devtunnels\.ms|trycloudflare\.com)$"
    )
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=cors_regex,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "X-API-Key", "X-Correlation-ID", "X-Signature"],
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
    if settings.is_production:
        return {"status": "ok"}
    return {
        "status": "ok",
        "service": "lipcams-api",
        "version": settings.APP_VERSION,
        "demo_mode": settings.ENABLE_DEMO_QUICK_LOGIN,
    }


@app.get("/api/v1/health/deep")
def deep_health(
    _actor: ActorContext = Depends(require_user_roles("lowe_admin", "super_admin", "sys_admin")),
):
    """Authenticated platform diagnostics for authorized administrators."""
    import time as _time
    from sqlalchemy import text as _text

    t0 = _time.perf_counter()
    db_ok = False
    rev = None
    try:
        with engine.connect() as conn:
            conn.execute(_text("SELECT 1"))
            db_ok = True
            rev = get_current_alembic_revision(conn)
    except Exception:
        db_ok = False
    db_latency_ms = round((_time.perf_counter() - t0) * 1000, 2)
    return {
        "status": "ok" if db_ok else "degraded",
        "db_ok": db_ok,
        "db_latency_ms": db_latency_ms,
        "alembic_revision": rev or "unknown",
        "object_storage": "remote" if r2_enabled() else "local",
        "sms_dispatch": "enabled" if settings.SMS_ENABLED else "preview",
        "tracing_ready": True,
    }


app.include_router(auth.router)
app.include_router(users.router)
app.include_router(handover.router)
app.include_router(handover_media.router)
app.include_router(integrations.router)
app.include_router(shipments.router)
app.include_router(payments_policies.router)
app.include_router(claims.router)
app.include_router(admin_reports.router)

# Serve built production React frontend from FastAPI using direct Response (exact Content-Length,
# avoids BaseHTTPMiddleware + FileResponse streaming stalls over devtunnels.ms proxies) with
# cached per-asset gzip compression (~72% smaller transfers on slow mobile networks).
FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
COMPRESSIBLE_SUFFIXES = {".js", ".css", ".html", ".svg", ".json"}


@lru_cache(maxsize=128)
def _read_asset_bytes(file_path: str, _mtime_ns: int, compress: bool) -> bytes:
    raw = Path(file_path).read_bytes()
    return gzip.compress(raw, compresslevel=6) if compress else raw


def _build_static_response(file_path: Path, media_type: str, cache: str, request: Request) -> Response:
    accepts_gzip = "gzip" in (request.headers.get("accept-encoding") or "").lower()
    use_gzip = accepts_gzip and file_path.suffix.lower() in COMPRESSIBLE_SUFFIXES
    mtime_ns = file_path.stat().st_mtime_ns
    body = _read_asset_bytes(str(file_path), mtime_ns, use_gzip)
    headers = {
        "Cache-Control": cache,
        "Vary": "Accept-Encoding",
    }
    if use_gzip:
        headers["Content-Encoding"] = "gzip"
    return Response(content=body, media_type=media_type, headers=headers)


@app.get("/{full_path:path}", include_in_schema=False)
def serve_spa(full_path: str, request: Request):
    if full_path.startswith(("api/", "api", "docs", "redoc", "openapi.json")):
        raise HTTPException(status_code=404, detail="Not found")
    index_html = FRONTEND_DIST / "index.html"
    if not index_html.is_file():
        raise HTTPException(status_code=404, detail="Frontend build not found")
    dist_root = FRONTEND_DIST.resolve()
    if full_path:
        candidate = (FRONTEND_DIST / full_path).resolve()
        if candidate.is_file() and dist_root in candidate.parents:
            media_type, _ = mimetypes.guess_type(str(candidate))
            if candidate.suffix == ".js":
                media_type = "application/javascript; charset=utf-8"
            elif candidate.suffix == ".css":
                media_type = "text/css; charset=utf-8"
            elif candidate.suffix == ".ico":
                media_type = "image/x-icon"
            elif candidate.suffix == ".png":
                media_type = "image/png"
            if full_path.startswith("assets/"):
                cache = "public, max-age=31536000, immutable"
            elif candidate.suffix in {".png", ".ico", ".svg", ".webp"}:
                cache = "public, max-age=86400"
            else:
                cache = "no-cache"
            return _build_static_response(
                candidate,
                media_type or "application/octet-stream",
                cache,
                request,
            )
    return _build_static_response(index_html, "text/html; charset=utf-8", "no-cache", request)
