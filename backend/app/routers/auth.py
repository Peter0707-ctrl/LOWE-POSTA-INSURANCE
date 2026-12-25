import logging
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

import pyotp
from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.core.config import AVATARS_DIR, settings
from app.core.deps import ActorContext, get_correlation_id, get_current_session_id, get_current_user
from app.core.file_validation import read_upload_limited, validate_image_upload
from app.core.security import (
    create_access_token,
    dummy_password_check,
    generate_mfa_secret,
    generate_session_id,
    hash_password,
    validate_password_strength,
    verify_password,
    verify_totp,
)
from app.core.security_middleware import get_client_ip
from app.core.turnstile import verify_turnstile_token
from app.db.database import get_db

logger = logging.getLogger("lipcams.auth")
_ALLOWED_AVATAR_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
from app.models.entities import User, UserSession
from app.schemas.schemas import (
    ChangePasswordRequest,
    DemoSwitchRequest,
    LoginRequest,
    MfaSetupResponse,
    MfaVerifyRequest,
    ProfileUpdateRequest,
    TokenResponse,
    UserSummary,
)
from app.services.audit import log_audit
from app.services.serializers import serialize_user
from app.services.underwriting import get_effective_authority


router = APIRouter(prefix="/api/v1/auth", tags=["Authentication & RBAC"])


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _actor_from_user(user: User, request: Request) -> ActorContext:
    return ActorContext(
        actor_id=user.id,
        username=user.username,
        role=user.role,
        portal=user.portal,
        user=user,
        correlation_id=get_correlation_id(request),
        ip_address=get_client_ip(request),
    )


def _create_session_and_token(db: Session, user: User, request: Request) -> str:
    sid = generate_session_id()
    ua = (request.headers.get("user-agent") or "")[:250]
    ip = get_client_ip(request)
    sess = UserSession(
        session_id=sid,
        user_id=user.id,
        ip_address=ip,
        user_agent=ua,
    )
    db.add(sess)
    db.flush()
    return create_access_token(
        subject=user.username,
        role=user.role,
        user_id=user.id,
        portal=user.portal,
        session_id=sid,
    )


@router.get("/client-config")
@router.get("/demo-personas")
def list_demo_personas(db: Session = Depends(get_db)):
    site_key = settings.TURNSTILE_SITE_KEY.strip() or None
    if not settings.ENABLE_DEMO_QUICK_LOGIN:
        return {"demo_mode": False, "personas": [], "turnstile_site_key": site_key}
    users = (
        db.query(User)
        .filter(User.is_active == True, User.is_primary_admin == False)  # noqa: E712
        .order_by(User.id.asc())
        .all()
    )
    return {
        "demo_mode": True,
        "personas": [serialize_user(u).model_dump() for u in users],
        "turnstile_site_key": site_key,
    }


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    # Anti-bot honeypot check
    if payload.website_hp and payload.website_hp.strip():
        log_audit(
            db,
            action="BOT_HONEYPOT_TRIGGERED",
            object_type="Auth",
            object_id=payload.username.strip()[:40] or "unknown",
            actor_username="bot_blocked",
            actor_role="anonymous",
            after={"ip": get_client_ip(request)},
        )
        db.commit()
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Automated bot submission blocked.")

    # Anti-bot Turnstile verification (when configured)
    if not verify_turnstile_token(payload.turnstile_token, "login", get_client_ip(request)):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Security verification could not be completed. Please try again.",
        )

    now = datetime.now(timezone.utc)
    ident_lower = payload.username.strip().lower()
    user = (
        db.query(User)
        .filter(
            or_(
                func.lower(User.username) == ident_lower,
                func.lower(User.email) == ident_lower,
            )
        )
        .first()
    )

    if user and user.locked_until and _as_utc(user.locked_until) > now:
        mins_left = max(1, int((_as_utc(user.locked_until) - now).total_seconds() // 60) + 1)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Account temporarily locked after repeated failed attempts. Try again in {mins_left} minute(s).",
        )

    if not user:
        dummy_password_check(payload.password)
        logger.warning("Failed login attempt (unknown user) ip=%s", get_client_ip(request))
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")

    if not user.is_active or not verify_password(payload.password, user.password_hash):
        logger.warning("Failed login attempt for user=%s ip=%s", user.username, get_client_ip(request))
        user.failed_login_attempts += 1
        if user.failed_login_attempts >= settings.MAX_LOGIN_ATTEMPTS:
            lock_until = now + timedelta(minutes=settings.LOGIN_LOCKOUT_MINUTES)
            user.locked_until = lock_until
            log_audit(
                db,
                action="LOGIN_LOCKOUT",
                object_type="User",
                object_id=str(user.id),
                actor_username=user.username,
                actor_role=user.role,
                after={
                    "failed_attempts": user.failed_login_attempts,
                    "locked_until": lock_until.isoformat(),
                    "ip": get_client_ip(request),
                },
            )
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")

    if user.mfa_enabled:
        if not payload.mfa_code or not verify_totp(user.mfa_secret or "", payload.mfa_code):
            user.failed_login_attempts += 1
            if user.failed_login_attempts >= settings.MAX_LOGIN_ATTEMPTS:
                lock_until = now + timedelta(minutes=settings.LOGIN_LOCKOUT_MINUTES)
                user.locked_until = lock_until
                log_audit(
                    db,
                    action="LOGIN_MFA_LOCKOUT",
                    object_type="User",
                    object_id=str(user.id),
                    actor_username=user.username,
                    actor_role=user.role,
                    after={
                        "failed_attempts": user.failed_login_attempts,
                        "locked_until": lock_until.isoformat(),
                        "ip": get_client_ip(request),
                    },
                )
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Valid MFA 6-digit code is required for this account",
            )

    # Reset brute-force counters on successful login
    user.failed_login_attempts = 0
    user.locked_until = None

    token = _create_session_and_token(db, user, request)
    log_audit(
        db,
        action="USER_LOGIN",
        object_type="User",
        object_id=str(user.id),
        actor=_actor_from_user(user, request),
        after={"username": user.username, "role": user.role},
    )
    db.commit()

    return TokenResponse(
        access_token=token,
        user=serialize_user(user),
        demo_mode=settings.ENABLE_DEMO_QUICK_LOGIN,
    )


@router.post("/demo-switch", response_model=TokenResponse)
def demo_switch(payload: DemoSwitchRequest, request: Request, db: Session = Depends(get_db)):
    if not settings.ENABLE_DEMO_QUICK_LOGIN:
        raise HTTPException(status_code=403, detail="Demo quick-login is disabled in this environment")
    user = db.query(User).filter(User.username == payload.username.strip(), User.is_active == True).first()  # noqa: E712
    if not user or user.is_primary_admin:
        raise HTTPException(status_code=404, detail="Demo user not found")

    token = _create_session_and_token(db, user, request)
    log_audit(
        db,
        action="DEMO_ROLE_SWITCH",
        object_type="User",
        object_id=str(user.id),
        actor=_actor_from_user(user, request),
        after={"username": user.username, "role": user.role},
    )
    db.commit()

    return TokenResponse(
        access_token=token,
        user=serialize_user(user),
        demo_mode=True,
    )


@router.post("/logout")
def logout(
    request: Request,
    user: User = Depends(get_current_user),
    sid: Optional[str] = Depends(get_current_session_id),
    db: Session = Depends(get_db),
):
    if sid:
        sess = db.query(UserSession).filter(UserSession.session_id == sid, UserSession.user_id == user.id).first()
        if sess and sess.revoked_at is None:
            sess.revoked_at = datetime.now(timezone.utc)
            sess.revoked_reason = "USER_LOGOUT"
    log_audit(
        db,
        action="USER_LOGOUT",
        object_type="User",
        object_id=str(user.id),
        actor=_actor_from_user(user, request),
    )
    db.commit()
    return {"status": "ok", "message": "Signed out cleanly"}


@router.post("/logout-all")
def logout_all_devices(
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    active = (
        db.query(UserSession)
        .filter(UserSession.user_id == user.id, UserSession.revoked_at.is_(None))
        .all()
    )
    for s in active:
        s.revoked_at = now
        s.revoked_reason = "LOGOUT_ALL_DEVICES"
    log_audit(
        db,
        action="USER_LOGOUT_ALL_DEVICES",
        object_type="User",
        object_id=str(user.id),
        actor=_actor_from_user(user, request),
        after={"revoked_sessions": len(active)},
    )
    db.commit()
    return {"status": "ok", "revoked_count": len(active)}


@router.post("/session/ping")
def ping_session(user: User = Depends(get_current_user)):
    """Explicit session keep-alive called when user confirms 'Stay Signed In'."""
    return {
        "status": "active",
        "username": user.username,
        "idle_timeout_minutes": settings.SESSION_IDLE_TIMEOUT_MINUTES,
    }


@router.get("/sessions")
def list_my_sessions(
    user: User = Depends(get_current_user),
    current_sid: Optional[str] = Depends(get_current_session_id),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    idle_limit = timedelta(minutes=settings.SESSION_IDLE_TIMEOUT_MINUTES)
    rows = (
        db.query(UserSession)
        .filter(UserSession.user_id == user.id, UserSession.revoked_at.is_(None))
        .order_by(UserSession.last_activity_at.desc())
        .limit(20)
        .all()
    )
    active_out = []
    for s in rows:
        last_act = _as_utc(s.last_activity_at)
        if now - last_act > idle_limit:
            continue
        active_out.append(
            {
                "session_id": s.session_id[:10] + "...",
                "is_current": s.session_id == current_sid,
                "ip_address": s.ip_address or "local",
                "user_agent": s.user_agent or "Browser",
                "created_at": s.created_at,
                "last_activity_at": s.last_activity_at,
            }
        )
    return {
        "idle_timeout_minutes": settings.SESSION_IDLE_TIMEOUT_MINUTES,
        "sessions": active_out,
    }


@router.get("/me")
def get_me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {
        "user": serialize_user(user).model_dump(),
        "authority": get_effective_authority(db, user),
        "demo_mode": settings.ENABLE_DEMO_QUICK_LOGIN,
        "idle_timeout_minutes": settings.SESSION_IDLE_TIMEOUT_MINUTES,
    }


@router.patch("/me", response_model=UserSummary)
def update_my_profile(
    payload: ProfileUpdateRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    email_clean = payload.email.strip().lower()
    dup = db.query(User).filter(User.email == email_clean, User.id != user.id).first()
    if dup:
        raise HTTPException(status_code=409, detail="Email address is already in use by another account")

    before = {"full_name": user.full_name, "email": user.email, "branch_name": user.branch_name}
    user.full_name = payload.full_name.strip()
    user.email = email_clean
    user.branch_name = payload.branch_name.strip() if payload.branch_name else None

    log_audit(
        db,
        action="PROFILE_UPDATED",
        object_type="User",
        object_id=str(user.id),
        actor=_actor_from_user(user, request),
        before=before,
        after={"full_name": user.full_name, "email": user.email, "branch_name": user.branch_name},
    )
    db.commit()
    db.refresh(user)
    return serialize_user(user)


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    user: User = Depends(get_current_user),
    current_sid: Optional[str] = Depends(get_current_session_id),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    if payload.current_password == payload.new_password:
        raise HTTPException(status_code=400, detail="New password must be different from current password")

    validate_password_strength(payload.new_password)
    user.password_hash = hash_password(payload.new_password)

    # Immediately revoke all other active sessions so any stolen tokens stop working
    now = datetime.now(timezone.utc)
    q = db.query(UserSession).filter(UserSession.user_id == user.id, UserSession.revoked_at.is_(None))
    if current_sid:
        q = q.filter(UserSession.session_id != current_sid)
    other_sessions = q.all()
    for s in other_sessions:
        s.revoked_at = now
        s.revoked_reason = "PASSWORD_CHANGED"

    log_audit(
        db,
        action="PASSWORD_CHANGED",
        object_type="User",
        object_id=str(user.id),
        actor=_actor_from_user(user, request),
        after={"revoked_other_sessions": len(other_sessions)},
    )
    db.commit()
    return {"status": "ok", "message": "Password updated successfully"}


@router.post("/me/avatar", response_model=UserSummary)
async def upload_my_avatar(
    request: Request,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    content = await read_upload_limited(file, max_bytes=5 * 1024 * 1024)
    ext = validate_image_upload(file.filename or "", content, max_bytes=5 * 1024 * 1024)

    if user.avatar_url and user.avatar_url.startswith("/api/v1/auth/avatars/"):
        old_name = Path(user.avatar_url.rsplit("/", 1)[-1]).name
        old_path = (AVATARS_DIR / old_name).resolve()
        if old_path.is_relative_to(AVATARS_DIR.resolve()) and old_path.exists():
            try:
                old_path.unlink()
            except OSError as exc:
                logger.warning("Could not remove old avatar %s: %s", old_name, exc)

    stored_name = f"user_{user.id}_{uuid.uuid4().hex[:10]}{ext}"
    dest = AVATARS_DIR / stored_name
    dest.write_bytes(content)

    user.avatar_url = f"/api/v1/auth/avatars/{stored_name}"
    log_audit(
        db,
        action="AVATAR_UPDATED",
        object_type="User",
        object_id=str(user.id),
        actor=_actor_from_user(user, request),
        after={"avatar_url": user.avatar_url},
    )
    db.commit()
    db.refresh(user)
    return serialize_user(user)


@router.delete("/me/avatar", response_model=UserSummary)
def remove_my_avatar(
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.avatar_url and user.avatar_url.startswith("/api/v1/auth/avatars/"):
        old_name = Path(user.avatar_url.rsplit("/", 1)[-1]).name
        old_path = (AVATARS_DIR / old_name).resolve()
        if old_path.is_relative_to(AVATARS_DIR.resolve()) and old_path.exists():
            try:
                old_path.unlink()
            except OSError as exc:
                logger.warning("Could not remove old avatar %s: %s", old_name, exc)
    user.avatar_url = None
    log_audit(
        db,
        action="AVATAR_REMOVED",
        object_type="User",
        object_id=str(user.id),
        actor=_actor_from_user(user, request),
    )
    db.commit()
    db.refresh(user)
    return serialize_user(user)


@router.get("/avatars/{filename}")
def get_avatar(filename: str):
    safe_name = Path(filename).name
    if safe_name != filename or ".." in safe_name or "/" in safe_name or "\\" in safe_name:
        raise HTTPException(status_code=404, detail="Avatar not found")
    if Path(safe_name).suffix.lower() not in _ALLOWED_AVATAR_EXTS:
        raise HTTPException(status_code=404, detail="Avatar not found")
    avatars_root = AVATARS_DIR.resolve()
    path = (avatars_root / safe_name).resolve()
    if not path.is_relative_to(avatars_root) or not path.exists() or not path.is_file():
        raise HTTPException(status_code=404, detail="Avatar not found")
    return FileResponse(
        path,
        headers={
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "sandbox",
            "Cache-Control": "no-store, private",
        },
    )


@router.post("/mfa/setup", response_model=MfaSetupResponse)
def setup_mfa(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.mfa_enabled:
        raise HTTPException(
            status_code=400,
            detail="MFA is already enabled on this account. Contact an administrator to reset MFA.",
        )
    secret = generate_mfa_secret()
    user.mfa_secret = secret
    db.commit()
    uri = pyotp.TOTP(secret).provisioning_uri(name=user.email, issuer_name="LÖWE Insurance")
    return MfaSetupResponse(secret=secret, otpauth_uri=uri)


@router.post("/mfa/enable")
def enable_mfa(
    payload: MfaVerifyRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.mfa_enabled:
        raise HTTPException(status_code=400, detail="MFA is already enabled on this account.")
    if not user.mfa_secret or not verify_totp(user.mfa_secret, payload.code):
        raise HTTPException(status_code=400, detail="Invalid TOTP verification code")
    user.mfa_enabled = True
    log_audit(
        db,
        action="MFA_ENABLED",
        object_type="User",
        object_id=str(user.id),
        actor=_actor_from_user(user, request),
    )
    db.commit()
    return {"status": "enabled", "mfa_enabled": True}
