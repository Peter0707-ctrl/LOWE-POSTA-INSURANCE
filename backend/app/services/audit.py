import json
import uuid
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.core.deps import ActorContext
from app.models.entities import AuditEvent


def _to_json(val: Any) -> Optional[str]:
    if val is None:
        return None
    return json.dumps(val, default=str, ensure_ascii=False)


def log_audit(
    db: Session,
    *,
    action: str,
    object_type: str,
    object_id: str,
    actor: Optional[ActorContext] = None,
    actor_username: str = "system",
    actor_role: str = "system",
    before: Any = None,
    after: Any = None,
    correlation_id: Optional[str] = None,
) -> AuditEvent:
    event = AuditEvent(
        actor_id=actor.actor_id if actor else None,
        actor_username=actor.username if actor else actor_username,
        actor_role=actor.role if actor else actor_role,
        action=action,
        object_type=object_type,
        object_id=str(object_id),
        before_json=_to_json(before),
        after_json=_to_json(after),
        correlation_id=(actor.correlation_id if actor and actor.correlation_id else None)
        or correlation_id
        or uuid.uuid4().hex[:16],
        ip_address=actor.ip_address if actor else None,
    )
    db.add(event)
    return event
