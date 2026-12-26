import csv
import hashlib
import hmac
import io
import json
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from sqlalchemy import case, func, or_
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.config import settings
from app.core.deps import ActorContext, get_current_actor, require_user_roles
from app.core.file_validation import sanitize_csv_cell
from app.db.database import get_db
from app.models.entities import (
    ApiClient,
    Claim,
    CommissionConfig,
    NotificationLog,
    Payment,
    PolicyCertificate,
    Quote,
    Shipment,
    ShipmentEvent,
)
from app.services.audit import log_audit
from app.services.certificate import mask_name
from app.services.notifications import SMS_ADAPTERS, queue_notification
from app.services.payment import get_payment_adapters
from app.services.underwriting import get_plan


router = APIRouter(prefix="/api/v1", tags=["Notifications, Settlement, Analytics & Integrations"])


class CommissionConfigRequest(BaseModel):
    claims_reserve_pct: float = Field(..., ge=0, le=100)
    lowe_share_pct: float = Field(..., ge=0, le=100)
    posta_share_pct: float = Field(..., ge=0, le=100)


class TestSmsRequest(BaseModel):
    recipient_phone: str = Field(..., min_length=6, max_length=40)
    recipient_name: str = Field(..., min_length=2, max_length=120)
    channel: str = Field(default="SMS", pattern="^(SMS|WHATSAPP)$")
    message_body: str = Field(..., min_length=5, max_length=500)


class SimulateWebhookRequest(BaseModel):
    tracking_id: str = Field(..., min_length=3, max_length=80)
    event_type: str = Field(..., min_length=2, max_length=60)
    location: str = Field(..., min_length=2, max_length=120)
    notes: Optional[str] = None


def _get_or_init_commission(db: Session) -> CommissionConfig:
    cfg = db.query(CommissionConfig).order_by(CommissionConfig.id.desc()).first()
    if not cfg:
        cfg = CommissionConfig(
            claims_reserve_rate=0.70,
            lowe_share_rate=0.20,
            posta_share_rate=0.10,
            updated_by_name="System Default (Configurable)",
        )
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


def _parse_date(date_str: Optional[str], end_of_day: bool = False) -> Optional[datetime]:
    if not date_str:
        return None
    try:
        dt = datetime.strptime(date_str.strip(), "%Y-%m-%d").replace(tzinfo=timezone.utc)
        if end_of_day:
            dt = dt.replace(hour=23, minute=59, second=59)
        return dt
    except ValueError:
        raise HTTPException(status_code=400, detail="Dates must be in YYYY-MM-DD format")


def _compute_settlement(
    db: Session, from_date: Optional[str] = None, to_date: Optional[str] = None
) -> dict:
    cfg = _get_or_init_commission(db)
    start_dt = _parse_date(from_date, end_of_day=False)
    end_dt = _parse_date(to_date, end_of_day=True)

    q = db.query(Payment).options(
        joinedload(Payment.shipment).selectinload(Shipment.quotes),
        joinedload(Payment.shipment).joinedload(Shipment.policy),
    ).filter(Payment.reconciliation_status == "Reconciled")
    payments = q.order_by(Payment.id.desc()).all()

    rows = []
    total_reconciled = 0.0
    total_net_basis = 0.0
    total_taxes = 0.0
    total_reserve = 0.0
    total_lowe = 0.0
    total_posta = 0.0

    for p in payments:
        rec_ts = p.reconciled_at or p.created_at
        if rec_ts.tzinfo is None:
            rec_ts = rec_ts.replace(tzinfo=timezone.utc)
        if start_dt and rec_ts < start_dt:
            continue
        if end_dt and rec_ts > end_dt:
            continue

        s = p.shipment
        quote = s.quotes[0] if s and s.quotes else None
        taxes = float((quote.vat_tzs + quote.levy_tzs + quote.stamp_duty_tzs) if quote else 0.0)
        net_basis = max(0.0, float(p.amount_tzs) - taxes)

        reserve_amt = round(net_basis * cfg.claims_reserve_rate, 2)
        lowe_amt = round(net_basis * cfg.lowe_share_rate, 2)
        posta_amt = round(net_basis - reserve_amt - lowe_amt, 2)

        total_reconciled += float(p.amount_tzs)
        total_net_basis += net_basis
        total_taxes += taxes
        total_reserve += reserve_amt
        total_lowe += lowe_amt
        total_posta += posta_amt

        rows.append(
            {
                "payment_ref": p.payment_ref,
                "reconciled_at": rec_ts.isoformat(),
                "insurance_ref": s.insurance_ref if s else "",
                "posta_tracking_id": s.posta_tracking_id if s else "",
                "policy_no": s.policy.policy_no if s and s.policy else "PENDING",
                "branch_name": (s.branch_name or "POSTA Branch") if s else "",
                "product_code": s.product_code if s else "",
                "channel": p.channel,
                "amount_tzs": round(float(p.amount_tzs), 2),
                "taxes_levies_tzs": round(taxes, 2),
                "net_premium_basis_tzs": round(net_basis, 2),
                "claims_reserve_tzs": reserve_amt,
                "lowe_commission_tzs": lowe_amt,
                "posta_share_tzs": posta_amt,
            }
        )

    return {
        "from_date": from_date,
        "to_date": to_date,
        "split_config": {
            "claims_reserve_pct": round(cfg.claims_reserve_rate * 100, 2),
            "lowe_share_pct": round(cfg.lowe_share_rate * 100, 2),
            "posta_share_pct": round(cfg.posta_share_rate * 100, 2),
            "updated_by_name": cfg.updated_by_name,
        },
        "summary": {
            "reconciled_count": len(rows),
            "total_reconciled_tzs": round(total_reconciled, 2),
            "total_taxes_levies_tzs": round(total_taxes, 2),
            "total_net_basis_tzs": round(total_net_basis, 2),
            "claims_reserve_total_tzs": round(total_reserve, 2),
            "lowe_commission_tzs": round(total_lowe, 2),
            "posta_distribution_share_tzs": round(total_posta, 2),
        },
        "items": rows,
    }


# ============================================================
# 1. SMS / WHATSAPP NOTIFICATION OUTBOX
# ============================================================

@router.get("/notifications")
def list_notifications(
    limit: int = Query(default=100, le=300),
    _actor: ActorContext = Depends(
        require_user_roles(
            "posta_branch",
            "posta_admin",
            "lowe_ops",
            "claims_officer",
            "lowe_admin",
            "super_admin",
            "sys_admin",
            "auditor",
            "finance",
        )
    ),
    db: Session = Depends(get_db),
):
    rows = db.query(NotificationLog).order_by(NotificationLog.id.desc()).limit(limit).all()
    return [
        {
            "id": n.id,
            "shipment_id": n.shipment_id,
            "channel": n.channel,
            "recipient_phone": n.recipient_phone,
            "recipient_name": n.recipient_name,
            "event_type": n.event_type,
            "message_body": n.message_body,
            "provider_adapter": n.provider_adapter,
            "status": n.status,
            "created_at": n.created_at,
        }
        for n in rows
    ]


@router.post("/notifications/test", status_code=201)
def send_test_notification(
    payload: TestSmsRequest,
    actor: ActorContext = Depends(require_user_roles("posta_admin", "lowe_admin", "super_admin", "sys_admin")),
    db: Session = Depends(get_db),
):
    entry = queue_notification(
        db,
        shipment_id=None,
        recipient_phone=payload.recipient_phone,
        recipient_name=payload.recipient_name,
        event_type="MANUAL_TEST_DISPATCH",
        message_body=payload.message_body,
        channel=payload.channel,
    )
    db.flush()
    log_audit(
        db,
        action="NOTIFICATION_TEST_QUEUED",
        object_type="NotificationLog",
        object_id=str(entry.id),
        actor=actor,
        after={"channel": entry.channel, "recipient_phone": entry.recipient_phone},
    )
    db.commit()
    db.refresh(entry)
    return {
        "id": entry.id,
        "status": entry.status,
        "channel": entry.channel,
        "recipient_phone": entry.recipient_phone,
        "created_at": entry.created_at,
    }


# ============================================================
# 2. PREMIUM ALLOCATION & SETTLEMENT STATEMENT (LOWE x POSTA)
# ============================================================

@router.get("/reports/commission-config")
def get_commission_config(_actor: ActorContext = Depends(get_current_actor), db: Session = Depends(get_db)):
    cfg = _get_or_init_commission(db)
    return {
        "claims_reserve_pct": round(cfg.claims_reserve_rate * 100, 2),
        "lowe_share_pct": round(cfg.lowe_share_rate * 100, 2),
        "posta_share_pct": round(cfg.posta_share_rate * 100, 2),
        "updated_by_name": cfg.updated_by_name,
        "updated_at": cfg.updated_at,
    }


@router.put("/reports/commission-config")
def update_commission_config(
    payload: CommissionConfigRequest,
    actor: ActorContext = Depends(require_user_roles("finance", "lowe_admin", "super_admin", "sys_admin")),
    db: Session = Depends(get_db),
):
    total_pct = round(payload.claims_reserve_pct + payload.lowe_share_pct + payload.posta_share_pct, 2)
    if abs(total_pct - 100.0) > 0.01:
        raise HTTPException(
            status_code=400,
            detail=f"Revenue allocation percentages must sum to 100% (currently {total_pct:.2f}%).",
        )
    cfg = CommissionConfig(
        claims_reserve_rate=payload.claims_reserve_pct / 100.0,
        lowe_share_rate=payload.lowe_share_pct / 100.0,
        posta_share_rate=payload.posta_share_pct / 100.0,
        updated_by_name=actor.user.full_name if actor.user else actor.username,
    )
    db.add(cfg)
    db.flush()
    log_audit(
        db,
        action="COMMISSION_SPLIT_UPDATED",
        object_type="CommissionConfig",
        object_id=str(cfg.id),
        actor=actor,
        after=payload.model_dump(),
    )
    db.commit()
    return {
        "claims_reserve_pct": payload.claims_reserve_pct,
        "lowe_share_pct": payload.lowe_share_pct,
        "posta_share_pct": payload.posta_share_pct,
        "updated_by_name": cfg.updated_by_name,
    }


@router.get("/reports/settlement")
def get_settlement_statement(
    from_date: Optional[str] = Query(default=None),
    to_date: Optional[str] = Query(default=None),
    _actor: ActorContext = Depends(
        require_user_roles("finance", "posta_admin", "lowe_admin", "auditor", "super_admin", "sys_admin")
    ),
    db: Session = Depends(get_db),
):
    return _compute_settlement(db, from_date=from_date, to_date=to_date)


@router.get("/reports/settlement.csv")
def export_settlement_csv(
    from_date: Optional[str] = Query(default=None),
    to_date: Optional[str] = Query(default=None),
    _actor: ActorContext = Depends(
        require_user_roles("finance", "posta_admin", "lowe_admin", "auditor", "super_admin", "sys_admin")
    ),
    db: Session = Depends(get_db),
):
    data = _compute_settlement(db, from_date=from_date, to_date=to_date)
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(
        [
            "Payment Ref",
            "Reconciled At",
            "Insurance Ref",
            "POSTA Tracking",
            "Policy No",
            "Branch",
            "Product",
            "Channel",
            "Reconciled Amount TZS",
            "Taxes & Levies TZS",
            "Net Basis TZS",
            f"LOWE Claims Reserve ({data['split_config']['claims_reserve_pct']}%) TZS",
            f"LOWE Operations ({data['split_config']['lowe_share_pct']}%) TZS",
            f"POSTA Share ({data['split_config']['posta_share_pct']}%) TZS",
        ]
    )
    for r in data["items"]:
        writer.writerow(
            [
                sanitize_csv_cell(v)
                for v in [
                    r["payment_ref"],
                    r["reconciled_at"],
                    r["insurance_ref"],
                    r["posta_tracking_id"],
                    r["policy_no"],
                    r["branch_name"],
                    r["product_code"],
                    r["channel"],
                    f"{r['amount_tzs']:.2f}",
                    f"{r['taxes_levies_tzs']:.2f}",
                    f"{r['net_premium_basis_tzs']:.2f}",
                    f"{r['claims_reserve_tzs']:.2f}",
                    f"{r['lowe_commission_tzs']:.2f}",
                    f"{r['posta_share_tzs']:.2f}",
                ]
            ]
        )
    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="lipcams-settlement-statement.csv"'},
    )


@router.get("/reports/settlement.pdf")
def export_settlement_pdf(
    from_date: Optional[str] = Query(default=None),
    to_date: Optional[str] = Query(default=None),
    _actor: ActorContext = Depends(
        require_user_roles("finance", "posta_admin", "lowe_admin", "auditor", "super_admin", "sys_admin")
    ),
    db: Session = Depends(get_db),
):
    data = _compute_settlement(db, from_date=from_date, to_date=to_date)
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    w, h = A4

    primary = colors.HexColor("#183B56")
    bg = colors.HexColor("#F3F5F7")
    ink = colors.HexColor("#102A43")
    muted = colors.HexColor("#52667A")

    c.setFillColor(primary)
    c.rect(0, h - 34 * mm, w, 34 * mm, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(18 * mm, h - 16 * mm, "LIPCAMS PREMIUM ALLOCATION & SETTLEMENT STATEMENT")
    c.setFont("Helvetica", 9)
    period_str = f"{from_date or 'All-Time'} to {to_date or 'Present'}"
    c.drawString(18 * mm, h - 24 * mm, f"LOWE Insurance Agency x POSTA Tanzania (TIRA Regulated)  |  Period: {period_str}")
    c.drawRightString(w - 18 * mm, h - 24 * mm, f"Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}")

    # Executive totals band
    s = data["summary"]
    cfg = data["split_config"]
    c.setFillColor(bg)
    c.roundRect(18 * mm, h - 72 * mm, w - 36 * mm, 30 * mm, 4, fill=1, stroke=0)
    c.setFillColor(primary)
    c.setFont("Helvetica-Bold", 10)
    c.drawString(24 * mm, h - 50 * mm, f"Reconciled Total: TZS {s['total_reconciled_tzs']:,.0f}  ({s['reconciled_count']} receipts)")
    c.setFillColor(ink)
    c.setFont("Helvetica", 9.5)
    c.drawString(24 * mm, h - 58 * mm, f"LOWE Claims Reserve ({cfg['claims_reserve_pct']}%): TZS {s['claims_reserve_total_tzs']:,.0f}")
    c.drawString(108 * mm, h - 58 * mm, f"LOWE Operations ({cfg['lowe_share_pct']}%): TZS {s['lowe_commission_tzs']:,.0f}")
    c.drawString(24 * mm, h - 66 * mm, f"POSTA Partner Share ({cfg['posta_share_pct']}%): TZS {s['posta_distribution_share_tzs']:,.0f}")
    c.drawString(108 * mm, h - 66 * mm, f"Taxes & Levies: TZS {s['total_taxes_levies_tzs']:,.0f}")

    # Line items table
    y = h - 84 * mm
    c.setFillColor(muted)
    c.setFont("Helvetica-Bold", 8)
    c.drawString(18 * mm, y, "PAYMENT REF")
    c.drawString(52 * mm, y, "TRACKING / POLICY")
    c.drawString(96 * mm, y, "TOTAL TZS")
    c.drawString(124 * mm, y, "RESERVE TZS")
    c.drawString(150 * mm, y, "LOWE OPS")
    c.drawString(174 * mm, y, "POSTA TZS")
    y -= 6 * mm

    c.setFont("Helvetica", 8)
    c.setFillColor(ink)
    for item in data["items"][:28]:
        c.drawString(18 * mm, y, item["payment_ref"][:16])
        c.drawString(52 * mm, y, f"{item['posta_tracking_id']} / {item['policy_no']}"[:24])
        c.drawString(96 * mm, y, f"{item['amount_tzs']:,.0f}")
        c.drawString(124 * mm, y, f"{item['claims_reserve_tzs']:,.0f}")
        c.drawString(150 * mm, y, f"{item['lowe_commission_tzs']:,.0f}")
        c.drawString(174 * mm, y, f"{item['posta_share_tzs']:,.0f}")
        y -= 6 * mm
        if y < 24 * mm:
            break

    c.setFillColor(muted)
    c.setFont("Helvetica", 7.5)
    c.drawCentredString(w / 2, 14 * mm, "LIPCAMS Settlement Statement  |  LOWE Insurance Agency (Direct Risk Carrier) x POSTA Tanzania · TIRA Regulated")
    c.showPage()
    c.save()
    return Response(
        content=buf.getvalue(),
        media_type="application/pdf",
        headers={"Content-Disposition": 'inline; filename="lipcams-settlement-statement.pdf"'},
    )


# ============================================================
# 3. ANALYTICS & POSTA BRANCH LOSS RATIO
# ============================================================

@router.get("/reports/analytics")
def get_portfolio_analytics(_actor: ActorContext = Depends(get_current_actor), db: Session = Depends(get_db)):
    latest_q_id_sub = (
        db.query(Quote.shipment_id.label("shipment_id"), func.max(Quote.id).label("max_qid"))
        .group_by(Quote.shipment_id)
        .subquery()
    )
    latest_q_sub = (
        db.query(Quote.shipment_id.label("shipment_id"), Quote.total_premium_tzs.label("total_premium_tzs"))
        .join(latest_q_id_sub, Quote.id == latest_q_id_sub.c.max_qid)
        .subquery()
    )

    product_agg = (
        db.query(
            Shipment.product_code,
            func.count(Shipment.id),
            func.coalesce(func.sum(Shipment.declared_value_tzs), 0.0),
            func.coalesce(func.sum(latest_q_sub.c.total_premium_tzs), 0.0),
        )
        .outerjoin(latest_q_sub, Shipment.id == latest_q_sub.c.shipment_id)
        .group_by(Shipment.product_code)
        .all()
    )
    product_rows = [
        {
            "product_code": code,
            "count": int(cnt or 0),
            "declared_value_tzs": float(dec or 0.0),
            "quoted_premium_tzs": float(prem or 0.0),
        }
        for code, cnt, dec, prem in product_agg
    ]
    product_rows.sort(key=lambda x: x["quoted_premium_tzs"], reverse=True)

    delivery_funnel: dict[str, int] = {
        "BOOKED": 0,
        "IN_TRANSIT": 0,
        "ARRIVED_BRANCH": 0,
        "DELIVERED_OK": 0,
        "DELIVERY_DISPUTED": 0,
    }
    for ds_val, cnt in (
        db.query(Shipment.delivery_status, func.count(Shipment.id))
        .group_by(Shipment.delivery_status)
        .all()
    ):
        bucket = ds_val if ds_val in delivery_funnel else "BOOKED"
        delivery_funnel[bucket] += int(cnt or 0)

    by_branch: dict[str, dict] = {}

    def _branch_bucket(raw_name: Optional[str]) -> dict:
        bname = (raw_name or "Dar es Salaam GPO").strip() or "Dar es Salaam GPO"
        return by_branch.setdefault(
            bname,
            {
                "branch_name": bname,
                "shipment_count": 0,
                "declared_value_tzs": 0.0,
                "reconciled_premium_tzs": 0.0,
                "claims_count": 0,
                "disputed_deliveries": 0,
                "claims_reserve_tzs": 0.0,
            },
        )

    for raw_b, cnt, dec_sum, disp_cnt in (
        db.query(
            Shipment.branch_name,
            func.count(Shipment.id),
            func.coalesce(func.sum(Shipment.declared_value_tzs), 0.0),
            func.coalesce(func.sum(case((Shipment.delivery_status == "DELIVERY_DISPUTED", 1), else_=0)), 0),
        )
        .group_by(Shipment.branch_name)
        .all()
    ):
        bb = _branch_bucket(raw_b)
        bb["shipment_count"] += int(cnt or 0)
        bb["declared_value_tzs"] += float(dec_sum or 0.0)
        bb["disputed_deliveries"] += int(disp_cnt or 0)

    for raw_b, pay_sum in (
        db.query(
            Shipment.branch_name,
            func.coalesce(func.sum(Payment.amount_tzs), 0.0),
        )
        .join(Payment, Payment.shipment_id == Shipment.id)
        .filter(Payment.reconciliation_status == "Reconciled")
        .group_by(Shipment.branch_name)
        .all()
    ):
        bb = _branch_bucket(raw_b)
        bb["reconciled_premium_tzs"] += float(pay_sum or 0.0)

    for raw_b, c_cnt, c_res in (
        db.query(
            Shipment.branch_name,
            func.count(Claim.id),
            func.coalesce(func.sum(Claim.reserve_tzs), 0.0),
        )
        .join(Claim, Claim.shipment_id == Shipment.id)
        .group_by(Shipment.branch_name)
        .all()
    ):
        bb = _branch_bucket(raw_b)
        bb["claims_count"] += int(c_cnt or 0)
        bb["claims_reserve_tzs"] += float(c_res or 0.0)

    branch_rows = []
    for bb in by_branch.values():
        ship_n = max(1, bb["shipment_count"])
        rec_p = bb["reconciled_premium_tzs"]
        damage_rate = round((bb["claims_count"] / ship_n) * 100, 1)
        loss_ratio = round((bb["claims_reserve_tzs"] / rec_p) * 100, 1) if rec_p > 0 else 0.0
        bb["damage_rate_pct"] = damage_rate
        bb["loss_ratio_pct"] = loss_ratio
        bb["high_risk_alert"] = damage_rate > 15.0 or loss_ratio > 50.0
        branch_rows.append(bb)

    branch_rows.sort(key=lambda x: x["shipment_count"], reverse=True)

    return {
        "by_product": product_rows,
        "delivery_funnel": delivery_funnel,
        "branches": branch_rows,
    }


# ============================================================
# 4. POSTA ICT WEBHOOK SIMULATOR & TIRA / TIRAMIS READINESS
# ============================================================

@router.get("/integrations/overview")
def integrations_overview(
    _actor: ActorContext = Depends(require_user_roles("posta_admin", "lowe_admin", "super_admin", "sys_admin")),
    db: Session = Depends(get_db),
):
    clients = db.query(ApiClient).all()
    return {
        "posta_api_clients": [
            {
                "client_name": c.client_name,
                "key_prefix": c.key_prefix + "********",
                "is_active": c.is_active,
                "scopes": json.loads(c.scopes_json or "[]"),
                "webhook_endpoint": "/api/v1/webhooks/shipment-events",
                "webhook_signature_header": "X-Posta-Signature (HMAC-SHA256)",
            }
            for c in clients
        ],
        "payment_adapters": [
            {"code": a.code, "display_name": a.display_name, "mode": a.mode, "description": a.description}
            for a in get_payment_adapters()
        ],
        "sms_adapters": SMS_ADAPTERS,
        "tiramis_readiness": {
            "regulator": "Tanzania Insurance Regulatory Authority (TIRA)",
            "system": "TIRAMIS Cover-Note & Sticker API",
            "status": "payload_ready_pending_credentials",
            "insurer_placeholder": settings.PRINCIPAL_INSURER_NAME,
            "contract_version": settings.DEFAULT_CONTRACT_VERSION,
        },
    }


@router.post("/integrations/simulate-webhook")
def simulate_posta_webhook(
    payload: SimulateWebhookRequest,
    actor: ActorContext = Depends(require_user_roles("posta_admin", "lowe_admin", "super_admin", "sys_admin")),
    db: Session = Depends(get_db),
):
    if settings.is_production:
        raise HTTPException(status_code=404, detail="Resource not found.")
    shipment = (
        db.query(Shipment)
        .filter(Shipment.posta_tracking_id == payload.tracking_id.strip().upper())
        .first()
    )
    if not shipment:
        raise HTTPException(status_code=404, detail=f"Shipment '{payload.tracking_id}' not found")

    client = db.query(ApiClient).filter(ApiClient.is_active == True).first()  # noqa: E712
    secret = client.webhook_secret if client else settings.POSTA_WEBHOOK_SECRET
    raw_json = json.dumps(payload.model_dump()).encode("utf-8")
    sig = hmac.new(secret.encode("utf-8"), raw_json, hashlib.sha256).hexdigest()

    now = datetime.now(timezone.utc)
    ev = ShipmentEvent(
        shipment_id=shipment.id,
        event_type=payload.event_type.strip().upper(),
        location=payload.location.strip(),
        notes=payload.notes or "Simulated signed POSTA ICT tracking webhook event",
        source="posta_webhook_sim",
        event_timestamp=now,
    )
    db.add(ev)

    evt_up = payload.event_type.strip().upper()
    if evt_up in {"IN_TRANSIT", "OUT_FOR_DELIVERY", "CUSTOMS_CLEARED"} and shipment.delivery_status == "BOOKED":
        shipment.delivery_status = "IN_TRANSIT"
    elif evt_up in {"ARRIVED_HUB", "ARRIVED_BRANCH"} and shipment.delivery_status in {"BOOKED", "IN_TRANSIT"}:
        shipment.delivery_status = "ARRIVED_BRANCH"

    log_audit(
        db,
        action="WEBHOOK_SIMULATED",
        object_type="Shipment",
        object_id=shipment.insurance_ref,
        actor=actor,
        after={"event_type": evt_up, "location": payload.location, "hmac_prefix": sig[:16]},
    )
    db.commit()
    return {
        "status": "accepted",
        "shipment_ref": shipment.insurance_ref,
        "delivery_status": shipment.delivery_status,
        "hmac_signature": f"sha256={sig}",
    }


@router.get("/integrations/tiramis-preview/{policy_no}")
def tiramis_cover_note_preview(
    policy_no: str,
    _actor: ActorContext = Depends(
        require_user_roles("posta_admin", "lowe_admin", "super_admin", "sys_admin", "finance", "auditor")
    ),
    db: Session = Depends(get_db),
):
    pol = db.query(PolicyCertificate).filter(PolicyCertificate.policy_no == policy_no.strip().upper()).first()
    if not pol:
        raise HTTPException(status_code=404, detail="Policy not found")

    s = pol.shipment
    q = s.quotes[0] if s.quotes else None
    return {
        "tiramis_schema_version": "TIRA-CN-2026-PREVIEW",
        "submission_mode": "DRY_RUN_PENDING_LIVE_CREDENTIALS",
        "payload": {
            "CoverNoteReferenceNumber": pol.policy_no,
            "AgencyReference": s.insurance_ref,
            "ExternalCourierTrackingId": s.posta_tracking_id,
            "CompanyCode": "LOWE-TIRA-TZ",
            "RegulatorCode": "TIRA-TZ",
            "ProductCode": s.product_code,
            "CoveragePlan": s.plan_code,
            "Territory": s.territory,
            "CurrencyCode": "TZS",
            "SumInsured": pol.insured_value_tzs,
            "NetPremium": q.net_premium_tzs if q else 0.0,
            "VatAmount": q.vat_tzs if q else 0.0,
            "RegulatoryLevy": q.levy_tzs if q else 0.0,
            "StampDuty": q.stamp_duty_tzs if q else 0.0,
            "TotalPremiumPaid": q.total_premium_tzs if q else 0.0,
            "CoverStartDate": pol.cover_start.isoformat(),
            "CoverEndDate": pol.cover_end.isoformat(),
            "PolicyStatus": pol.status.upper(),
            "ContractVersion": s.contract_version,
            "VerificationToken": pol.verification_token[:16].upper(),
        },
    }


# ============================================================
# 5. PUBLIC CUSTOMER SELF-SERVICE PARCEL TRACKING (/track)
# ============================================================

def _build_public_track_response(tracking_id: str, db: Session) -> dict:
    clean = (tracking_id or "").strip()
    if len(clean) < 3:
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid tracking number, insurance reference, or certificate number.",
        )

    s = (
        db.query(Shipment)
        .options(
            joinedload(Shipment.sender),
            joinedload(Shipment.receiver),
            joinedload(Shipment.policy),
            selectinload(Shipment.events),
        )
        .filter(
            or_(
                Shipment.posta_tracking_id.ilike(clean),
                Shipment.insurance_ref.ilike(clean),
            )
        )
        .first()
    )
    if not s:
        pol = (
            db.query(PolicyCertificate)
            .options(
                joinedload(PolicyCertificate.shipment).joinedload(Shipment.sender),
                joinedload(PolicyCertificate.shipment).joinedload(Shipment.receiver),
                joinedload(PolicyCertificate.shipment).joinedload(Shipment.policy),
                joinedload(PolicyCertificate.shipment).selectinload(Shipment.events),
            )
            .filter(PolicyCertificate.policy_no.ilike(clean))
            .first()
        )
        if pol and pol.shipment:
            s = pol.shipment

    if not s:
        raise HTTPException(
            status_code=404,
            detail="No insured parcel matched that tracking number, insurance reference, or certificate number.",
        )

    plan = get_plan(s.plan_code)
    step_map = {
        "BOOKED": 1,
        "DISPATCHED": 2,
        "IN_TRANSIT": 2,
        "ARRIVED_BRANCH": 3,
        "HANDED_OVER": 3,
        "DELIVERED_OK": 4,
        "DELIVERY_DISPUTED": 4,
    }
    return {
        "posta_tracking_id": s.posta_tracking_id,
        "insurance_ref": s.insurance_ref,
        "product_code": s.product_code,
        "territory": s.territory,
        "shipment_type": s.shipment_type,
        "commodity": s.commodity,
        "origin": s.origin,
        "destination": s.destination,
        "sender_masked": mask_name(s.sender.full_name),
        "receiver_masked": mask_name(s.receiver.full_name),
        "plan_code": plan["code"],
        "plan_name_en": plan["name_en"],
        "plan_name_sw": plan["name_sw"],
        "underwriting_status": s.status,
        "policy_no": s.policy.policy_no if s.policy else None,
        "policy_status": s.policy.status if s.policy else "Pending",
        "delivery_status": s.delivery_status,
        "progress_step": step_map.get(s.delivery_status, 1),
        "events": [
            {
                "event_type": ev.event_type,
                "location": ev.location,
                "notes": ev.notes,
                "event_timestamp": ev.event_timestamp,
            }
            for ev in s.events
        ],
    }


@router.get("/public/track")
def public_track_parcel_query(
    q: str = Query(..., min_length=1, max_length=120),
    db: Session = Depends(get_db),
):
    """Data-minimized public customer tracking via query param (supports tracking IDs with slashes)."""
    return _build_public_track_response(q, db)


@router.get("/public/track/{tracking_id:path}")
def public_track_parcel(tracking_id: str, db: Session = Depends(get_db)):
    """Data-minimized public customer tracking by POSTA Tracking ID, Insurance Ref, or Policy No."""
    return _build_public_track_response(tracking_id, db)
