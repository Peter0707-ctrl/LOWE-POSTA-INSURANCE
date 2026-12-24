from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.deps import ActorContext, require_user_roles
from app.core.security import hash_password, validate_password_strength
from app.db.database import get_db
from app.models.entities import User, UserSession
from app.services.audit import log_audit


def _revoke_user_sessions(db: Session, user_id: int, reason: str) -> int:
    now = datetime.now(timezone.utc)
    active = (
        db.query(UserSession)
        .filter(UserSession.user_id == user_id, UserSession.revoked_at.is_(None))
        .all()
    )
    for s in active:
        s.revoked_at = now
        s.revoked_reason = reason
    return len(active)


router = APIRouter(prefix="/api/v1/users", tags=["User & Role Management"])

POSTA_ROLES = ["posta_branch", "posta_admin"]
LOWE_ROLES = [
    "lowe_ops",
    "underwriter",
    "senior_underwriter",
    "finance",
    "claims_officer",
    "auditor",
    "lowe_admin",
]
SUPER_ROLES = ["super_admin"]
ALL_MANAGED_ROLES = POSTA_ROLES + LOWE_ROLES + SUPER_ROLES

ROLES_CATALOG = [
    {
        "role": "posta_branch",
        "portal": "posta",
        "title": "POSTA Branch Officer",
        "duties": "Register shipments, calculate indicative premiums, track cover status, retrieve certificates, and submit claim notices.",
    },
    {
        "role": "posta_admin",
        "portal": "posta",
        "title": "POSTA Operations Admin",
        "duties": "Manage POSTA branch staff accounts, monitor all POSTA shipments & claims notices, and export POSTA shipment registers.",
    },
    {
        "role": "lowe_ops",
        "portal": "lowe",
        "title": "LÖWE Operations",
        "duties": "Support cover requests, coordinate with POSTA branches, and issue approved/paid certificates.",
    },
    {
        "role": "underwriter",
        "portal": "lowe",
        "title": "LÖWE Underwriter",
        "duties": "Review risk queue, approve/decline risks within delegated authority (<= TZS 5M, Risk A-C), refer high-value/restricted risks.",
    },
    {
        "role": "senior_underwriter",
        "portal": "lowe",
        "title": "LÖWE Senior Underwriter",
        "duties": "Handle referred & Risk D/E escalations, exercise senior delegated authority, and act as Maker-Checker approver.",
    },
    {
        "role": "finance",
        "portal": "lowe",
        "title": "LÖWE Finance",
        "duties": "Record & reconcile premium payments, gate-check and issue active certificates, approve refunds/cancellations, export reconciliation reports.",
    },
    {
        "role": "claims_officer",
        "portal": "lowe",
        "title": "LÖWE Claims Officer",
        "duties": "Manage claims register, upload/review evidence documents, set reserves, assess claims, and record settlement decisions.",
    },
    {
        "role": "auditor",
        "portal": "lowe",
        "title": "Compliance Auditor",
        "duties": "Read-only access to immutable audit trail, reconciled portfolio summaries, and CSV/management reports.",
    },
    {
        "role": "lowe_admin",
        "portal": "lowe",
        "title": "LÖWE / LIPCAMS Admin",
        "duties": "Manage LÖWE staff accounts & delegated limits, propose/approve tariff & authority updates via Maker-Checker, oversee LÖWE operations.",
    },
    {
        "role": "super_admin",
        "portal": "both",
        "title": "System Super Admin",
        "duties": "Unrestricted system-wide oversight across POSTA & LÖWE portals, all users, all roles, governance, certificates, claims, and audit logs.",
    },
]


class ManagedUserOut(BaseModel):
    id: int
    username: str
    email: str
    full_name: str
    role: str
    portal: str
    branch_name: Optional[str] = None
    avatar_url: Optional[str] = None
    is_active: bool
    mfa_enabled: bool
    delegated_max_value_tzs: Optional[float] = None


class UserCreateRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=64)
    email: str = Field(..., min_length=5, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=128)
    password: str = Field(..., min_length=8, max_length=128)
    role: str
    branch_name: Optional[str] = None
    delegated_max_value_tzs: Optional[float] = Field(default=None, gt=0)


class UserAdminUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=128)
    email: Optional[str] = Field(default=None, min_length=5, max_length=128)
    role: Optional[str] = None
    branch_name: Optional[str] = None
    is_active: Optional[bool] = None
    delegated_max_value_tzs: Optional[float] = Field(default=None, ge=0)


class AdminResetPasswordRequest(BaseModel):
    new_password: str = Field(..., min_length=8, max_length=128)


def _allowed_roles_for_admin(admin_role: str) -> List[str]:
    if admin_role in {"super_admin", "sys_admin"}:
        return ALL_MANAGED_ROLES
    if admin_role == "posta_admin":
        return POSTA_ROLES
    if admin_role == "lowe_admin":
        return LOWE_ROLES
    return []


def _portal_for_role(role: str) -> str:
    if role in POSTA_ROLES:
        return "posta"
    if role in SUPER_ROLES or role == "sys_admin":
        return "both"
    return "lowe"


def _serialize_managed(u: User) -> ManagedUserOut:
    return ManagedUserOut(
        id=u.id,
        username=u.username,
        email=u.email,
        full_name=u.full_name,
        role=u.role,
        portal=u.portal,
        branch_name=u.branch_name,
        avatar_url=u.avatar_url,
        is_active=u.is_active,
        mfa_enabled=u.mfa_enabled,
        delegated_max_value_tzs=u.delegated_max_value_tzs,
    )


def _assert_can_manage_target(actor: ActorContext, target: User) -> None:
    if target.is_primary_admin and (
        not actor.user or not actor.user.is_primary_admin or actor.user.id != target.id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Protected administrator account cannot be viewed or modified by other users.",
        )
    allowed = _allowed_roles_for_admin(actor.role)
    if target.role not in allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Your role '{actor.role}' cannot manage user '{target.username}' ({target.role}).",
        )


@router.get("/roles-matrix")
def get_roles_matrix(
    actor: ActorContext = Depends(require_user_roles("posta_admin", "lowe_admin", "super_admin", "sys_admin")),
):
    allowed = set(_allowed_roles_for_admin(actor.role))
    return {
        "assignable_roles": [r for r in ROLES_CATALOG if r["role"] in allowed],
        "all_roles": ROLES_CATALOG if actor.role in {"super_admin", "sys_admin"} else [
            r for r in ROLES_CATALOG if r["role"] in allowed
        ],
    }


@router.get("", response_model=List[ManagedUserOut])
def list_managed_users(
    portal_filter: Optional[str] = Query(default=None, alias="portal"),
    actor: ActorContext = Depends(require_user_roles("posta_admin", "lowe_admin", "super_admin", "sys_admin")),
    db: Session = Depends(get_db),
):
    q = db.query(User)
    if not (actor.user and actor.user.is_primary_admin):
        q = q.filter(User.is_primary_admin == False)  # noqa: E712
    if actor.role == "posta_admin":
        q = q.filter(User.role.in_(POSTA_ROLES))
    elif actor.role == "lowe_admin":
        q = q.filter(User.role.in_(LOWE_ROLES))
    else:
        if portal_filter in {"posta", "lowe", "both"}:
            q = q.filter(User.portal == portal_filter)

    rows = q.order_by(User.id.asc()).all()
    return [_serialize_managed(u) for u in rows]


@router.post("", response_model=ManagedUserOut, status_code=201)
def create_managed_user(
    payload: UserCreateRequest,
    actor: ActorContext = Depends(require_user_roles("posta_admin", "lowe_admin", "super_admin", "sys_admin")),
    db: Session = Depends(get_db),
):
    allowed = _allowed_roles_for_admin(actor.role)
    if payload.role not in allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Your role '{actor.role}' is only authorized to create roles: {', '.join(allowed)}.",
        )

    uname = payload.username.strip().lower()
    email = payload.email.strip().lower()
    existing_uname = db.query(User).filter(User.username == uname).first()
    if existing_uname:
        if existing_uname.is_primary_admin:
            raise HTTPException(status_code=409, detail="An account with those details cannot be created.")
        raise HTTPException(status_code=409, detail=f"Username '{uname}' already exists")
    existing_email = db.query(User).filter(User.email == email).first()
    if existing_email:
        if existing_email.is_primary_admin:
            raise HTTPException(status_code=409, detail="An account with those details cannot be created.")
        raise HTTPException(status_code=409, detail=f"Email '{email}' is already registered")

    validate_password_strength(payload.password)
    user = User(
        username=uname,
        email=email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        portal=_portal_for_role(payload.role),
        branch_name=payload.branch_name.strip() if payload.branch_name else None,
        delegated_max_value_tzs=payload.delegated_max_value_tzs,
        is_active=True,
    )
    db.add(user)
    db.flush()

    log_audit(
        db,
        action="USER_CREATED",
        object_type="User",
        object_id=str(user.id),
        actor=actor,
        after={
            "username": user.username,
            "role": user.role,
            "portal": user.portal,
            "branch_name": user.branch_name,
        },
    )
    db.commit()
    db.refresh(user)
    return _serialize_managed(user)


@router.patch("/{user_id}", response_model=ManagedUserOut)
def update_managed_user(
    user_id: int,
    payload: UserAdminUpdateRequest,
    actor: ActorContext = Depends(require_user_roles("posta_admin", "lowe_admin", "super_admin", "sys_admin")),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    _assert_can_manage_target(actor, target)

    if payload.is_active is False and actor.actor_id == target.id:
        raise HTTPException(status_code=400, detail="You cannot deactivate your own active account")

    before = {
        "full_name": target.full_name,
        "email": target.email,
        "role": target.role,
        "branch_name": target.branch_name,
        "is_active": target.is_active,
        "delegated_max_value_tzs": target.delegated_max_value_tzs,
    }

    if payload.role is not None:
        if target.is_primary_admin and payload.role != "super_admin":
            raise HTTPException(
                status_code=400,
                detail="Principal administrator role cannot be downgraded.",
            )
        allowed = _allowed_roles_for_admin(actor.role)
        if payload.role not in allowed:
            raise HTTPException(
                status_code=403,
                detail=f"Cannot assign role '{payload.role}' under your admin scope.",
            )
        target.role = payload.role
        target.portal = _portal_for_role(payload.role)

    if payload.full_name is not None:
        target.full_name = payload.full_name.strip()
    if payload.email is not None:
        email_clean = payload.email.strip().lower()
        dup = db.query(User).filter(User.email == email_clean, User.id != target.id).first()
        if dup:
            raise HTTPException(status_code=409, detail="Email already in use")
        target.email = email_clean
    if payload.branch_name is not None:
        target.branch_name = payload.branch_name.strip() or None
    if payload.is_active is not None:
        target.is_active = payload.is_active
    if payload.delegated_max_value_tzs is not None:
        target.delegated_max_value_tzs = payload.delegated_max_value_tzs or None

    revoked_count = 0
    if payload.is_active is False:
        revoked_count += _revoke_user_sessions(db, target.id, "ACCOUNT_DEACTIVATED")
    elif payload.role is not None and payload.role != before["role"]:
        revoked_count += _revoke_user_sessions(db, target.id, "ROLE_CHANGED")

    after = {
        "full_name": target.full_name,
        "email": target.email,
        "role": target.role,
        "branch_name": target.branch_name,
        "is_active": target.is_active,
        "delegated_max_value_tzs": target.delegated_max_value_tzs,
        "revoked_sessions": revoked_count,
    }
    log_audit(
        db,
        action="USER_UPDATED",
        object_type="User",
        object_id=str(target.id),
        actor=actor,
        before=before,
        after=after,
    )
    db.commit()
    db.refresh(target)
    return _serialize_managed(target)


@router.post("/{user_id}/reset-password")
def admin_reset_password(
    user_id: int,
    payload: AdminResetPasswordRequest,
    actor: ActorContext = Depends(require_user_roles("posta_admin", "lowe_admin", "super_admin", "sys_admin")),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    _assert_can_manage_target(actor, target)
    validate_password_strength(payload.new_password)

    target.password_hash = hash_password(payload.new_password)
    target.failed_login_attempts = 0
    target.locked_until = None
    revoked_count = _revoke_user_sessions(db, target.id, "ADMIN_PASSWORD_RESET")
    log_audit(
        db,
        action="USER_PASSWORD_RESET",
        object_type="User",
        object_id=str(target.id),
        actor=actor,
        after={"target_username": target.username, "revoked_sessions": revoked_count},
    )
    db.commit()
    return {"status": "ok", "message": f"Password reset for {target.username}"}
