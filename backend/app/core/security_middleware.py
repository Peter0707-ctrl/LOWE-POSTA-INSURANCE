import hmac
import logging
import os
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timezone
from typing import Deque, Dict

from fastapi import Request
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.core.config import settings
from app.db.database import SessionLocal, engine
from app.models.entities import RateLimitHit

logger = logging.getLogger("lipcams.security")


class SlidingWindowRateLimiter:
    """Thread-safe rate limiter backed by PostgreSQL across workers with in-memory fallback."""

    def __init__(self, max_buckets: int = 10000) -> None:
        self._lock = threading.Lock()
        self._buckets: Dict[str, Deque[float]] = defaultdict(deque)
        self._max_buckets = max_buckets
        self._last_prune = time.monotonic()

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()

    def _prune(self, now: float, window_seconds: int) -> None:
        if now - self._last_prune < 60 and len(self._buckets) < self._max_buckets:
            return
        cutoff = now - window_seconds
        dead_keys = [k for k, dq in self._buckets.items() if not dq or dq[-1] < cutoff]
        for k in dead_keys:
            self._buckets.pop(k, None)
        # Hard cap safeguard against rotating-IP memory exhaustion
        if len(self._buckets) > self._max_buckets:
            overflow = len(self._buckets) - self._max_buckets
            for k in list(self._buckets.keys())[:overflow]:
                self._buckets.pop(k, None)
        self._last_prune = now

    def _check_memory(self, key: str, max_requests: int, window_seconds: int) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            self._prune(now, window_seconds)
            q = self._buckets[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= max_requests:
                retry_after = max(1, int(window_seconds - (now - q[0])) + 1)
                return False, retry_after
            q.append(now)
            return True, 0

    def _check_db(
        self,
        key: str,
        max_requests: int,
        window_seconds: int,
        session_factory=SessionLocal,
    ) -> tuple[bool, int]:
        now_int = int(time.time())
        now_dt = datetime.now(timezone.utc)
        truncated_key = key[:160]
        with session_factory() as s:
            bind = s.get_bind()
            dialect = bind.dialect.name if bind is not None else "sqlite"
            if dialect == "postgresql":
                row = s.execute(
                    text(
                        """
                        INSERT INTO rate_limit_hits (bucket_key, window_start, hit_count, updated_at)
                        VALUES (:k, :now, 1, :ts)
                        ON CONFLICT (bucket_key) DO UPDATE SET
                            hit_count = CASE
                                WHEN rate_limit_hits.window_start + :win <= :now THEN 1
                                ELSE rate_limit_hits.hit_count + 1
                            END,
                            window_start = CASE
                                WHEN rate_limit_hits.window_start + :win <= :now THEN :now
                                ELSE rate_limit_hits.window_start
                            END,
                            updated_at = :ts
                        RETURNING hit_count, window_start
                        """
                    ),
                    {"k": truncated_key, "now": now_int, "win": int(window_seconds), "ts": now_dt},
                ).one()
                hit_count, win_start = int(row[0]), int(row[1])
            else:
                rec = (
                    s.query(RateLimitHit)
                    .filter(RateLimitHit.bucket_key == truncated_key)
                    .with_for_update()
                    .first()
                )
                if rec is None:
                    rec = RateLimitHit(
                        bucket_key=truncated_key,
                        window_start=now_int,
                        hit_count=1,
                        updated_at=now_dt,
                    )
                    s.add(rec)
                elif rec.window_start + window_seconds <= now_int:
                    rec.window_start = now_int
                    rec.hit_count = 1
                    rec.updated_at = now_dt
                else:
                    rec.hit_count += 1
                    rec.updated_at = now_dt
                hit_count, win_start = rec.hit_count, rec.window_start
            s.commit()

        if hit_count > max_requests:
            retry_after = max(1, (win_start + window_seconds) - now_int)
            return False, retry_after
        return True, 0

    def check(self, key: str, max_requests: int, window_seconds: int = 60) -> tuple[bool, int]:
        use_shared = (
            engine.dialect.name == "postgresql"
            and not settings.is_testing
            and not os.environ.get("PYTEST_CURRENT_TEST")
        )
        if use_shared:
            try:
                return self._check_db(key, max_requests, window_seconds)
            except Exception as exc:
                logger.warning("Shared DB rate limiter unavailable (%s); using local window.", type(exc).__name__)
        return self._check_memory(key, max_requests, window_seconds)


rate_limiter = SlidingWindowRateLimiter()


def get_client_ip(request: Request) -> str:
    """Resolve client IP safely behind Cloudflare / reverse proxy (resist left-side XFF spoofing)."""
    cf_ip = request.headers.get("cf-connecting-ip")
    if cf_ip and cf_ip.strip():
        return cf_ip.strip()[:64]
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        parts = [p.strip() for p in forwarded.split(",") if p.strip()]
        if parts:
            return parts[-1][:64]
    return (request.client.host if request.client else "unknown")[:64]


_get_client_ip = get_client_ip


_DISCOVERY_EXACT_PATHS = {
    "/docs",
    "/redoc",
    "/openapi.json",
    "/openapi.yaml",
    "/swagger",
    "/swagger-ui",
    "/swagger-ui.html",
    "/api-docs",
    "/graphql",
    "/metrics",
    "/healthz",
    "/actuator",
    "/server-status",
    "/.well-known/openapi.json",
    "/api/v1/openapi.json",
    "/docs/oauth2-redirect",
}


def _is_strict_endpoint(path: str, method: str) -> bool:
    if path.startswith("/api/v1/auth/login"):
        return True
    if path.startswith("/api/v1/handover/"):
        return True
    if path.startswith("/api/v1/e-service/"):
        return True
    if path.startswith("/api/v1/payments/azampay/callback"):
        return True
    return False


def _is_public_lookup_endpoint(path: str, method: str) -> bool:
    if path.startswith("/api/v1/public/track"):
        return True
    if path.startswith("/api/v1/policies/") and method == "GET" and not path.endswith("/pdf") and not path.endswith("/detail"):
        return True
    return False


async def security_headers_and_rate_limit_middleware(request: Request, call_next):
    path = request.url.path
    method = request.method
    client_ip = _get_client_ip(request)

    # 1. Block API docs/schema/framework discovery completely in production
    path_lower = path.lower().rstrip("/") or "/"
    if settings.is_production and (
        path in _DISCOVERY_EXACT_PATHS
        or path_lower in _DISCOVERY_EXACT_PATHS
        or path_lower.startswith(("/swagger", "/api-docs", "/actuator"))
    ):
        return JSONResponse(status_code=404, content={"detail": "Resource not found."})

    # 1b. Enforce shared edge-origin secret when configured (blocks direct origin bypass & spoofed IP headers)
    if settings.EDGE_ORIGIN_SECRET and path != "/api/health" and method != "OPTIONS":
        provided_edge = request.headers.get("x-edge-secret") or ""
        if not hmac.compare_digest(provided_edge, settings.EDGE_ORIGIN_SECRET):
            return JSONResponse(status_code=403, content={"detail": "Request not authorized."})

    # 2. Rate limiting (skip health check & CORS preflight)
    if settings.RATE_LIMIT_ENABLED and path.startswith("/api/") and path != "/api/health" and method != "OPTIONS":
        if _is_strict_endpoint(path, method):
            bucket_name = path.split("/")[3] if len(path.split("/")) > 3 else path
            bucket = f"strict:{client_ip}:{bucket_name}"
            allowed, retry_after = rate_limiter.check(bucket, settings.RATE_LIMIT_AUTH_PER_MIN, 60)
        elif _is_public_lookup_endpoint(path, method):
            bucket = f"lookup:{client_ip}"
            allowed, retry_after = rate_limiter.check(bucket, settings.RATE_LIMIT_PUBLIC_LOOKUP_PER_MIN, 60)
        else:
            bucket = f"api:{client_ip}"
            allowed, retry_after = rate_limiter.check(bucket, settings.RATE_LIMIT_API_PER_MIN, 60)

        if not allowed:
            return JSONResponse(
                status_code=429,
                content={
                    "detail": f"Too many requests. Please wait {retry_after} seconds and try again.",
                },
                headers={"Retry-After": str(retry_after)},
            )

    response = await call_next(request)

    # 3. Strip server/technology fingerprinting headers completely
    for leak_header in ("server", "x-powered-by", "x-aspnet-version", "x-aspnetmvc-version", "via"):
        if leak_header in response.headers:
            del response.headers[leak_header]

    # 4. Defense-in-depth OWASP HTTP security headers
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=(self), payment=(), usb=()"
    response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
    response.headers["Cross-Origin-Resource-Policy"] = "same-origin"
    response.headers["X-Permitted-Cross-Domain-Policies"] = "none"
    response.headers["X-XSS-Protection"] = "0"

    if settings.is_production or not path.startswith(("/docs", "/openapi.json", "/redoc")):
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; "
            "img-src 'self' data: blob:; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com; "
            "script-src 'self' https://challenges.cloudflare.com; "
            "frame-src https://challenges.cloudflare.com; "
            "connect-src 'self' https://challenges.cloudflare.com; "
            "object-src 'none'; "
            "base-uri 'self'; "
            "form-action 'self'; "
            "frame-ancestors 'none';"
        )

    if path.startswith("/api/v1/auth/") or path.startswith("/api/v1/policies/") or path.startswith("/api/v1/payments/"):
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, private"
        response.headers["Pragma"] = "no-cache"

    if settings.is_production:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains; preload"

    return response
