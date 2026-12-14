from dataclasses import dataclass
from typing import List

from sqlalchemy.orm import Session

from app.models.entities import Payment, Shipment


@dataclass
class PaymentAdapterInfo:
    code: str
    display_name: str
    mode: str  # active | stub_ready
    description: str


PAYMENT_ADAPTERS: List[PaymentAdapterInfo] = [
    PaymentAdapterInfo(
        code="manual",
        display_name="Bank / Manual Receipt Reconciliation",
        mode="active",
        description="Finance records bank slip / EFT reference and reconciles funds before certificate issuance.",
    ),
    PaymentAdapterInfo(
        code="posta_settlement",
        display_name="POSTA Branch Settlement Account",
        mode="active",
        description="POSTA counter collects premium at parcel booking and settles via periodic batch reconciliation.",
    ),
    PaymentAdapterInfo(
        code="gepg_stub",
        display_name="GePG Control Number (Adapter Ready)",
        mode="stub_ready",
        description="Pre-wired GePG adapter hook for post-award production activation.",
    ),
    PaymentAdapterInfo(
        code="mobile_money_stub",
        display_name="M-Pesa / Tigo Pesa / Airtel Money (Adapter Ready)",
        mode="stub_ready",
        description="Pre-wired Mobile Money / Selcom / AzamPay webhook adapter for post-award activation.",
    ),
]


def get_reconciled_total_tzs(db: Session, shipment_id: int) -> float:
    payments = (
        db.query(Payment)
        .filter(
            Payment.shipment_id == shipment_id,
            Payment.reconciliation_status == "Reconciled",
        )
        .all()
    )
    return float(sum(p.amount_tzs for p in payments))


def is_payment_satisfied(db: Session, shipment: Shipment) -> tuple[bool, float, float]:
    required = float(shipment.quotes[0].total_premium_tzs) if shipment.quotes else 0.0
    paid = get_reconciled_total_tzs(db, shipment.id)
    return (required > 0 and paid >= required), paid, required
