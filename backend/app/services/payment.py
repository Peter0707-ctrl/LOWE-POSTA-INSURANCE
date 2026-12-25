import hashlib
import hmac
import logging
from dataclasses import dataclass
from typing import List, Optional

import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.entities import Payment, Shipment

logger = logging.getLogger("lipcams.payments")


@dataclass
class PaymentAdapterInfo:
    code: str
    display_name: str
    mode: str  # active | stub_ready
    description: str


def _azampay_configured() -> bool:
    return bool(
        settings.AZAMPAY_ENABLED
        and settings.AZAMPAY_APP_NAME
        and settings.AZAMPAY_CLIENT_ID
        and settings.AZAMPAY_CLIENT_SECRET
    )


def get_payment_adapters() -> List[PaymentAdapterInfo]:
    """Return adapter catalog without ever exposing API keys, URLs, or internal secrets."""
    return [
        PaymentAdapterInfo(
            code="azampay",
            display_name="Approved Mobile Money Channels (M-Pesa / Airtel / Tigo / Halopesa)",
            mode="active" if _azampay_configured() else "stub_ready",
            description="Instant mobile money checkout and automated receipt verification.",
        ),
        PaymentAdapterInfo(
            code="posta_settlement",
            display_name="POSTA Branch Settlement Account",
            mode="active",
            description="POSTA counter collects payment at booking and settles via batch reconciliation.",
        ),
        PaymentAdapterInfo(
            code="manual",
            display_name="Bank / Manual Receipt Reconciliation",
            mode="active",
            description="Finance verifies bank slip or EFT reference prior to certificate issuance.",
        ),
        PaymentAdapterInfo(
            code="gepg_stub",
            display_name="GePG Control Number",
            mode="stub_ready",
            description="Government electronic payment gateway integration option.",
        ),
    ]


PAYMENT_ADAPTERS: List[PaymentAdapterInfo] = get_payment_adapters()


def verify_azampay_callback_signature(raw_body: bytes, signature_header: Optional[str]) -> bool:
    """Verify AzamPay webhook callback integrity using server-side secret only."""
    secret = (settings.AZAMPAY_WEBHOOK_SECRET or settings.AZAMPAY_API_KEY or "").strip()
    if not secret:
        # In unconfigured sandbox/dev mode, reject unless explicitly disabled
        return False
    if not signature_header:
        return False
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    provided = signature_header.replace("sha256=", "").strip()
    return hmac.compare_digest(expected, provided)


def initiate_azampay_mno_checkout(
    *,
    account_number: str,
    amount_tzs: float,
    external_id: str,
    provider: str = "Mpesa",
) -> dict:
    """Server-to-server AzamPay MNO checkout. Credentials stay strictly in backend .env."""
    if not _azampay_configured():
        return {
            "initiated": False,
            "mode": "awaiting_configuration",
            "reference": external_id,
            "message": "Payment request recorded for confirmation.",
        }

    base = settings.AZAMPAY_BASE_URL.rstrip("/")
    try:
        with httpx.Client(timeout=20.0) as client:
            auth_resp = client.post(
                f"{base}/AppRegistration/GenerateToken",
                json={
                    "appName": settings.AZAMPAY_APP_NAME,
                    "clientId": settings.AZAMPAY_CLIENT_ID,
                    "clientSecret": settings.AZAMPAY_CLIENT_SECRET,
                },
            )
            auth_resp.raise_for_status()
            token = (auth_resp.json().get("data") or {}).get("accessToken")
            if not token:
                logger.error("AzamPay token missing in auth response for ref=%s", external_id)
                return {
                    "initiated": False,
                    "mode": "unavailable",
                    "reference": external_id,
                    "message": "Unable to complete mobile payment right now. Please try again shortly.",
                }

            headers = {
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            }
            if settings.AZAMPAY_API_KEY:
                headers["X-API-Key"] = settings.AZAMPAY_API_KEY

            pay_resp = client.post(
                f"{base}/azampay/mno/checkout",
                headers=headers,
                json={
                    "accountNumber": account_number,
                    "amount": f"{amount_tzs:.2f}",
                    "currency": "TZS",
                    "externalId": external_id,
                    "provider": provider,
                    "additionalProperties": {"system": "LIPCAMS"},
                },
            )
            pay_resp.raise_for_status()
            data = pay_resp.json()
            return {
                "initiated": bool(data.get("success", True)),
                "mode": "live",
                "reference": external_id,
                "transaction_id": str(data.get("transactionId") or external_id),
                "message": "Payment prompt sent to your phone. Please enter your PIN to confirm.",
            }
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
        # Log internally ONLY — never expose upstream gateway details to the user!
        logger.error("AzamPay request failed for ref=%s: %s", external_id, exc)
        return {
            "initiated": False,
            "mode": "unavailable",
            "reference": external_id,
            "message": "Unable to complete mobile payment right now. Please try again shortly.",
        }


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
