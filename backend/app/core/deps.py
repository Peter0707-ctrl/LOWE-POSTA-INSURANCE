import hmac
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import Depends, Header, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import decode_access_token, verify_api_key
from app.db.database import get_db
from app.models.entities import ApiClient, User, UserSession


bearer_scheme = HTTPBearer(auto_error=False)


ALL_ROLES = {
    "posta_branch",
    "posta_admin",
    "lowe_ops",
    "underwriter",
    "senior_underwriter",
    "finance",
    "claims_officer",
    "auditor",
    "lowe_admin",
    "super_admin",
    "sys_admin",
}


@dataclass
class ActorContext:
    actor_id: Optional[int]
    username: str
    role: str
    portal: str
    user: Optional[User] = None
    api_client: Optional[ApiClient] = None
    session_id: Optional[str] = None
    correlation_id: str = ""
    ip_address: Optional[str] = None


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _validate_and_touch_session(
    db: Session,
    user: User,
    sid: Optional[str],
    payload: Optional[dict] = None,
) -> str:
    # Strictly require server-side session ID — reject stateless/legacy tokens without sid
    if not sid or not isinstance(sid, str):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid session. Please sign in again.",
        )
    sess = db.query(UserSession).filter(UserSession.session_id == sid, UserSession.user_id == user.id).first()
    if not sess:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session not found or expired. Please sign in again.",
        )
    if sess.revoked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been signed out or expired. Please sign in again.",
        )

    now = datetime.now(timezone.utc)

    # Invalidate token immediately if role or portal changed since login
    if payload is not None:
        if payload.get("role") != user.role or payload.get("portal") != user.portal:
            sess.revoked_at = now
            sess.revoked_reason = "ROLE_CHANGED"
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Your account permissions changed. Please sign in again.",
            )

    # Absolute maximum session lifetime (prevents indefinite keep-alive pings)
    max_life = timedelta(hours=settings.SESSION_MAX_LIFETIME_HOURS)
    if sess.created_at and (now - _as_utc(sess.created_at) > max_life):
        sess.revoked_at = now
        sess.revoked_reason = "ABSOLUTE_TIMEOUT"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your session has reached its maximum duration. Please sign in again.",
        )

    # Strict 15-minute server-side idle timeout
    idle_limit = timedelta(minutes=settings.SESSION_IDLE_TIMEOUT_MINUTES)
    last_act = _as_utc(sess.last_activity_at)
    if now - last_act > idle_limit:
        sess.revoked_at = now
        sess.revoked_reason = "IDLE_TIMEOUT"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Session expired after {settings.SESSION_IDLE_TIMEOUT_MINUTES} minutes of inactivity. Please sign in again.",
        )

    # Throttle DB writes to once per 15s during burst requests while preserving strict idle expiry
    if (now - last_act).total_seconds() >= 15:
        sess.last_activity_at = now
        db.commit()
    return sid


def get_correlation_id(request: Request, x_correlation_id: Optional[str] = None) -> str:
    return (
        x_correlation_id
        or request.headers.get("X-Correlation-ID")
        or getattr(request.state, "correlation_id", None)
        or uuid.uuid4().hex[:16]
    )


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    payload = decode_access_token(credentials.credentials)
    if not payload or "uid" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
        )
    user = db.query(User).filter(User.id == payload["uid"], User.is_active == True).first()  # noqa: E712
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive",
        )
    _validate_and_touch_session(db, user, payload.get("sid"), payload)
    return user


def get_current_session_id(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> Optional[str]:
    if not credentials or not credentials.credentials:
        return None
    payload = decode_access_token(credentials.credentials)
    return payload.get("sid") if payload else None


def get_current_actor(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    x_api_key: Optional[str] = Header(default=None, alias="X-API-Key"),
    x_correlation_id: Optional[str] = Header(default=None, alias="X-Correlation-ID"),
    db: Session = Depends(get_db),
) -> ActorContext:
    corr_id = get_correlation_id(request, x_correlation_id)
    ip = request.client.host if request.client else None

    if credentials and credentials.credentials:
        payload = decode_access_token(credentials.credentials)
        if not payload or "uid" not in payload:
            raise HTTPException(status_code=401, detail="Invalid or expired bearer token")
        user = db.query(User).filter(User.id == payload["uid"], User.is_active == True).first()  # noqa: E712
        if not user:
            raise HTTPException(status_code=401, detail="User not found or inactive")
        sid = _validate_and_touch_session(db, user, payload.get("sid"), payload)
        return ActorContext(
            actor_id=user.id,
            username=user.username,
            role=user.role,
            portal=user.portal,
            user=user,
            session_id=sid,
            correlation_id=corr_id,
            ip_address=ip,
        )

    if x_api_key:
        if settings.is_production and hmac.compare_digest(
            x_api_key.strip(), "lipcams_posta_sandbox_key_2026"
        ):
            raise HTTPException(status_code=401, detail="Invalid API key")
        clients = db.query(ApiClient).filter(ApiClient.is_active == True).all()  # noqa: E712
        for client in clients:
            if verify_api_key(x_api_key, client.api_key_hash):
                return ActorContext(
                    actor_id=None,
                    username=f"api:{client.client_name}",
                    role="posta_api",
                    portal="posta",
                    api_client=client,
                    correlation_id=corr_id,
                    ip_address=ip,
                )
        raise HTTPException(status_code=401, detail="Invalid API key")

    raise HTTPException(status_code=401, detail="Authentication required (Bearer token or X-API-Key)")


def require_roles(*allowed_roles: str):
    allowed_set = set(allowed_roles)

    def _checker(actor: ActorContext = Depends(get_current_actor)) -> ActorContext:
        if actor.role not in allowed_set:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{actor.role}' is not authorized for this action",
            )
        return actor

    return _checker


def require_user_roles(*allowed_roles: str):
    allowed_set = set(allowed_roles)

    def _checker(
        request: Request,
        user: User = Depends(get_current_user),
        sid: Optional[str] = Depends(get_current_session_id),
        x_correlation_id: Optional[str] = Header(default=None, alias="X-Correlation-ID"),
    ) -> ActorContext:
        if user.role not in allowed_set:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{user.role}' is not authorized for this action",
            )
        return ActorContext(
            actor_id=user.id,
            username=user.username,
            role=user.role,
            portal=user.portal,
            user=user,
            session_id=sid,
            correlation_id=get_correlation_id(request, x_correlation_id),
            ip_address=request.client.host if request.client else None,
        )

    return _checker
