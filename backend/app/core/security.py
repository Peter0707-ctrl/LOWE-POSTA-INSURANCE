import hashlib
import hmac
import logging
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

import bcrypt
import jwt
import pyotp
from fastapi import HTTPException

from app.core.config import settings

logger = logging.getLogger("lipcams.security")
_DUMMY_BCRYPT_HASH = bcrypt.hashpw(b"lipcams-timing-guard", bcrypt.gensalt()).decode("utf-8")


def validate_password_strength(password: str) -> None:
    """Enforce strong password policy: >=8 chars, upper, lower, and digit/symbol."""
    if len(password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters long.")
    if not re.search(r"[A-Z]", password) or not re.search(r"[a-z]", password):
        raise HTTPException(
            status_code=400,
            detail="Password must include both uppercase and lowercase letters.",
        )
    if not re.search(r"[\d\W_]", password):
        raise HTTPException(
            status_code=400,
            detail="Password must include at least one number or special character.",
        )


def generate_session_id() -> str:
    return secrets.token_hex(20)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except (ValueError, TypeError):
        logger.warning("Password verification failed due to malformed stored hash format.")
        return False


def dummy_password_check(password: str) -> None:
    """Constant-time dummy bcrypt check to mitigate username enumeration timing attacks."""
    try:
        bcrypt.checkpw(password.encode("utf-8"), _DUMMY_BCRYPT_HASH.encode("utf-8"))
    except (ValueError, TypeError):
        return


def hash_api_key(raw_key: str) -> str:
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()


def verify_api_key(raw_key: str, key_hash: str) -> bool:
    return hmac.compare_digest(hash_api_key(raw_key), key_hash)


def verify_webhook_signature(payload_bytes: bytes, signature_header: str, secret: str) -> bool:
    if not signature_header:
        return False
    expected = hmac.new(secret.encode("utf-8"), payload_bytes, hashlib.sha256).hexdigest()
    provided = signature_header.replace("sha256=", "").strip()
    return hmac.compare_digest(expected, provided)


def create_access_token(
    subject: str,
    role: str,
    user_id: int,
    portal: str,
    session_id: Optional[str] = None,
    expires_minutes: Optional[int] = None,
) -> str:
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=expires_minutes or settings.ACCESS_TOKEN_EXPIRE_MINUTES
    )
    payload = {
        "sub": subject,
        "uid": user_id,
        "role": role,
        "portal": portal,
        "sid": session_id or generate_session_id(),
        "exp": expire,
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> Optional[dict]:
    try:
        return jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
            options={
                "verify_signature": True,
                "verify_exp": True,
                "verify_iat": True,
                "require": ["exp", "iat", "sub", "uid", "sid"],
            },
        )
    except jwt.PyJWTError:
        return None


def generate_mfa_secret() -> str:
    return pyotp.random_base32()


def verify_totp(secret: str, code: str) -> bool:
    if not secret or not code:
        return False
    totp = pyotp.TOTP(secret)
    return totp.verify(code.strip(), valid_window=1)


def generate_verification_token() -> str:
    return secrets.token_hex(16)
