import logging
import httpx

from app.core.config import settings

logger = logging.getLogger("lipcams.turnstile")
SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"


def is_turnstile_enforced() -> bool:
    if settings.TURNSTILE_SECRET.strip():
        return True
    if settings.is_production and settings.TURNSTILE_SITE_KEY.strip():
        return True
    return False


def verify_turnstile_token(
    token: str | None,
    expected_action: str,
    remote_ip: str | None = None,
) -> bool:
    """Verify a single-use Cloudflare Turnstile token server-side."""
    secret = settings.TURNSTILE_SECRET.strip()
    if not secret:
        return not is_turnstile_enforced()

    if not token or not isinstance(token, str) or len(token) > 2048:
        return False

    allowed_hosts = {
        h.strip().lower()
        for h in (settings.TURNSTILE_HOSTNAMES or "").split(",")
        if h.strip()
    }
    if not allowed_hosts:
        return False

    form = {
        "secret": secret,
        "response": token,
    }
    if remote_ip and remote_ip != "unknown":
        form["remoteip"] = remote_ip

    try:
        with httpx.Client(timeout=10.0) as client:
            resp = client.post(SITEVERIFY_URL, data=form)
        if resp.status_code != 200:
            return False
        data = resp.json()
        hostname = str(data.get("hostname") or "").lower()
        return (
            data.get("success") is True
            and data.get("action") == expected_action
            and hostname in allowed_hosts
        )
    except Exception as exc:
        logger.warning("Turnstile verification request failed: %s", exc)
        return False
