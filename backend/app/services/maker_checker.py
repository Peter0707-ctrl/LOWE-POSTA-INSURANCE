import json
from datetime import datetime, timezone
from typing import Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.deps import ActorContext
from app.models.entities import (
    AuthorityRule,
    MakerCheckerRequest,
    Payment,
    PolicyCertificate,
    TariffVersion,
)
from app.services.audit import log_audit


def create_mc_request(
    db: Session,
    *,
    request_type: str,
    target_entity_type: str,
    target_entity_id: Optional[str],
    payload: dict,
    reason: str,
    actor: ActorContext,
) -> MakerCheckerRequest:
    if not actor.actor_id:
        raise HTTPException(status_code=403, detail="Authenticated user account required for maker-checker requests")
    req = MakerCheckerRequest(
        request_type=request_type,
        target_entity_type=target_entity_type,
        target_entity_id=target_entity_id,
        payload_json=json.dumps(payload, default=str),
        reason=reason,
        status="Pending",
        maker_id=actor.actor_id,
    )
    db.add(req)
    db.flush()

    log_audit(
        db,
        action=f"MAKER_CHECKER_SUBMITTED:{request_type}",
        object_type="MakerCheckerRequest",
        object_id=str(req.id),
        actor=actor,
        after={"request_type": request_type, "target": target_entity_id, "reason": reason},
    )
    return req


def decide_mc_request(
    db: Session,
    *,
    req: MakerCheckerRequest,
    approve: bool,
    notes: Optional[str],
    actor: ActorContext,
) -> MakerCheckerRequest:
    if req.status != "Pending":
        raise HTTPException(status_code=400, detail=f"Request #{req.id} is already '{req.status}'")

    # Strict maker != checker control (Spec Section 6 & 10)
    if actor.actor_id == req.maker_id:
        raise HTTPException(
            status_code=403,
            detail="Maker-checker violation: the user who submitted this request cannot approve or reject it.",
        )

    now = datetime.now(timezone.utc)
    payload = json.loads(req.payload_json)
    before_state = {"status": req.status}

    if not approve:
        req.status = "Rejected"
        req.checker_id = actor.actor_id
        req.checker_notes = notes
        req.decided_at = now
        log_audit(
            db,
            action=f"MAKER_CHECKER_REJECTED:{req.request_type}",
            object_type="MakerCheckerRequest",
            object_id=str(req.id),
            actor=actor,
            before=before_state,
            after={"status": "Rejected", "notes": notes},
        )
        return req

    # Execute approved change atomically
    if req.request_type == "TARIFF_CHANGE":
        # Archive existing active tariff(s)
        existing_active = db.query(TariffVersion).filter(TariffVersion.status == "Active").all()
        for t in existing_active:
            t.status = "Archived"
            t.effective_to = now
        new_tariff = TariffVersion(
            version_code=payload["version_code"],
            name=payload["name"],
            status="Active",
            is_illustrative=bool(payload.get("is_illustrative", False)),
            effective_from=now,
            min_premium_tzs=float(payload["min_premium_tzs"]),
            vat_rate=float(payload.get("vat_rate", 0.0)),
            stamp_duty_tzs=float(payload.get("stamp_duty_tzs", 0.0)),
            regulatory_levy_rate=float(payload.get("regulatory_levy_rate", 0.0)),
            fragile_electronics_loading=float(payload.get("fragile_electronics_loading", 0.0025)),
            high_value_threshold_tzs=float(payload.get("high_value_threshold_tzs", 10000000.0)),
            rules_json=json.dumps(
                {
                    "product_rates": payload["product_rates"],
                    "restricted_commodities": payload.get("restricted_commodities", []),
                }
            ),
            created_by_id=req.maker_id,
            approved_by_id=actor.actor_id,
            activated_at=now,
        )
        db.add(new_tariff)
        db.flush()
        req.target_entity_id = new_tariff.version_code

    elif req.request_type == "AUTHORITY_CHANGE":
        role_name = payload["role_name"]
        existing_rules = (
            db.query(AuthorityRule)
            .filter(AuthorityRule.role_name == role_name, AuthorityRule.status == "Active")
            .all()
        )
        for r in existing_rules:
            r.status = "Archived"
        new_rule = AuthorityRule(
            version_code=payload["version_code"],
            role_name=role_name,
            max_declared_value_tzs=float(payload["max_declared_value_tzs"]),
            allowed_products_json=json.dumps(payload["allowed_products"]),
            allowed_territories_json=json.dumps(payload["allowed_territories"]),
            can_approve_risk_d=bool(payload.get("can_approve_risk_d", False)),
            can_approve_risk_e=bool(payload.get("can_approve_risk_e", False)),
            status="Active",
            effective_from=now,
            created_by_id=req.maker_id,
            approved_by_id=actor.actor_id,
        )
        db.add(new_rule)
        db.flush()
        req.target_entity_id = f"{role_name}:{new_rule.version_code}"

    elif req.request_type == "POLICY_CANCEL":
        policy = db.query(PolicyCertificate).filter(PolicyCertificate.policy_no == payload["policy_no"]).first()
        if not policy:
            raise HTTPException(status_code=404, detail="Policy not found")
        policy.status = "Cancelled"
        policy.cancelled_at = now
        policy.cancellation_reason = req.reason
        if policy.shipment:
            policy.shipment.status = "Cancelled"

    elif req.request_type == "PAYMENT_REFUND":
        payment = db.query(Payment).filter(Payment.id == int(payload["payment_id"])).first()
        if not payment:
            raise HTTPException(status_code=404, detail="Payment not found")
        payment.reconciliation_status = "Refunded"
        payment.notes = (payment.notes or "") + f" | Refunded via MC#{req.id}: {req.reason}"

    req.status = "Approved"
    req.checker_id = actor.actor_id
    req.checker_notes = notes
    req.decided_at = now

    log_audit(
        db,
        action=f"MAKER_CHECKER_APPROVED:{req.request_type}",
        object_type=req.target_entity_type,
        object_id=str(req.target_entity_id or req.id),
        actor=actor,
        before=before_state,
        after={"status": "Approved", "payload": payload, "notes": notes},
    )
    return req
