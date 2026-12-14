import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict

from fastapi import Request
from fastapi.responses import JSONResponse

from app.core.config import settings


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter to mitigate bots, brute-force & scraping."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: Dict[str, Deque[float]] = defaultdict(deque)

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()

    def check(self, key: str, max_requests: int, window_seconds: int = 60) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            q = self._buckets[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= max_requests:
                retry_after = max(1, int(window_seconds - (now - q[0])) + 1)
                return False, retry_after
            q.append(now)
            return True, 0


rate_limiter = SlidingWindowRateLimiter()


STRICT_RATE_PREFIXES = (
    "/api/v1/auth/login",
    "/api/v1/handover/",
    "/api/v1/public/track/",
)


def _is_strict_endpoint(path: str, method: str) -> bool:
    if path.startswith("/api/v1/auth/login"):
        return True
    if path.startswith("/api/v1/handover/") and method == "POST":
        return True
    if path.startswith("/api/v1/public/track/"):
        return True
    if path.startswith("/api/v1/policies/") and method == "GET" and not path.endswith("/pdf") and not path.endswith("/detail"):
        return True
    return False


async def security_headers_and_rate_limit_middleware(request: Request, call_next):
    path = request.url.path
    method = request.method
    client_ip = request.client.host if request.client else "unknown"

    # 1. Rate limiting (skip health check & static options)
    if settings.RATE_LIMIT_ENABLED and path.startswith("/api/") and path != "/api/health" and method != "OPTIONS":
        if _is_strict_endpoint(path, method):
            bucket = f"strict:{client_ip}:{path.split('/')[3] if len(path.split('/')) > 3 else path}"
            allowed, retry_after = rate_limiter.check(bucket, settings.RATE_LIMIT_AUTH_PER_MIN, 60)
        else:
            bucket = f"api:{client_ip}"
            allowed, retry_after = rate_limiter.check(bucket, settings.RATE_LIMIT_API_PER_MIN, 60)

        if not allowed:
            return JSONResponse(
                status_code=429,
                content={
                    "detail": f"Too many requests detected. Please wait {retry_after} seconds and try again.",
                },
                headers={"Retry-After": str(retry_after)},
            )

    response = await call_next(request)

    # 2. OWASP Secure HTTP Response Headers
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=(self)"
    response.headers["X-XSS-Protection"] = "0"
    if not path.startswith("/docs") and not path.startswith("/openapi.json") and not path.startswith("/redoc"):
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; img-src 'self' data: blob:; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "font-src 'self' https://fonts.gstatic.com; frame-ancestors 'none';"
        )
    if path.startswith("/api/v1/auth/") or path.startswith("/api/v1/policies/"):
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
        response.headers["Pragma"] = "no-cache"
    if settings.ENVIRONMENT == "production":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"

    return response
