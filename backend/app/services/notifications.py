from __future__ import annotations

import logging
import re
from typing import Optional

import httpx
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.entities import NotificationLog

logger = logging.getLogger("lipcams.notifications")

SMS_ADAPTERS = [
    {
        "code": "beem_africa_ready",
        "name": "Beem Africa SMS / WhatsApp (Tanzania)",
        "mode": "live_ready" if settings.SMS_ENABLED else "preview_ready",
        "description": "Tanzanian SMS/WhatsApp gateway for live OTP and policy alerts.",
    },
    {
        "code": "nextsms_ready",
        "name": "NextSMS Tanzania",
        "mode": "live_ready" if settings.SMS_ENABLED else "preview_ready",
        "description": "Local Tanzanian bulk & transactional SMS delivery adapter.",
    },
    {
        "code": "africas_talking_ready",
        "name": "Africa's Talking SMS",
        "mode": "preview_ready",
        "description": "Regional East Africa SMS & USSD delivery adapter hook.",
    },
]


def normalize_tz_msisdn(phone: Optional[str]) -> Optional[str]:
    digits = re.sub(r"\D+", "", (phone or "").strip())
    if not digits:
        return None
    if digits.startswith("0") and len(digits) == 10:
        return "255" + digits[1:]
    if digits.startswith("255") and len(digits) >= 12:
        return digits
    if len(digits) == 9 and digits[0] in {"6", "7"}:
        return "255" + digits
    return digits if len(digits) >= 9 else None


def dispatch_sms(phone: str, message_body: str, provider_adapter: str = "beem_africa_ready") -> str:
    """Deliver transactional SMS via configured carrier gateway; never raises into caller flow."""
    if not settings.SMS_ENABLED:
        return "PREVIEW_LOGGED"

    msisdn = normalize_tz_msisdn(phone)
    if not msisdn:
        return "PREVIEW_LOGGED"

    selected = (provider_adapter or "").lower()
    if "nextsms" in selected or (settings.SMS_PROVIDER.lower() == "nextsms" and "beem" not in selected):
        user = settings.NEXTSMS_USERNAME.strip()
        pwd = settings.NEXTSMS_PASSWORD.strip()
        if not (user and pwd):
            return "PREVIEW_LOGGED"
        try:
            with httpx.Client(timeout=6.0) as client:
                resp = client.post(
                    "https://messaging-service.co.tz/api/sms/v1/text/single",
                    auth=(user, pwd),
                    json={
                        "from": settings.NEXTSMS_SENDER_ID.strip() or "LOWE-INS",
                        "to": msisdn,
                        "text": message_body,
                    },
                )
            if 200 <= resp.status_code < 300:
                return "SENT"
            logger.warning("SMS gateway status=%s (nextsms)", resp.status_code)
            return "FAILED"
        except Exception as exc:
            logger.warning("SMS dispatch error (%s)", type(exc).__name__)
            return "FAILED"

    api_key = settings.BEEM_API_KEY.strip()
    secret_key = settings.BEEM_SECRET_KEY.strip()
    if not (api_key and secret_key):
        return "PREVIEW_LOGGED"
    try:
        with httpx.Client(timeout=6.0) as client:
            resp = client.post(
                "https://apisms.beem.africa/v1/send",
                auth=(api_key, secret_key),
                json={
                    "source_addr": settings.BEEM_SENDER_ID.strip() or "LOWE-INS",
                    "encoding": 0,
                    "schedule_time": "",
                    "message": message_body,
                    "recipients": [{"recipient_id": 1, "dest_addr": msisdn}],
                },
            )
        if 200 <= resp.status_code < 300:
            return "SENT"
        logger.warning("SMS gateway status=%s (beem)", resp.status_code)
        return "FAILED"
    except Exception as exc:
        logger.warning("SMS dispatch error (%s)", type(exc).__name__)
        return "FAILED"


def queue_notification(
    db: Session,
    *,
    shipment_id: Optional[int],
    recipient_phone: Optional[str],
    recipient_name: str,
    event_type: str,
    message_body: str,
    channel: str = "SMS",
    provider_adapter: Optional[str] = None,
) -> NotificationLog:
    phone = (recipient_phone or "").strip() or "+255-UNLISTED"
    effective_adapter = provider_adapter or (
        "nextsms_ready" if settings.SMS_PROVIDER.lower() == "nextsms" else "beem_africa_ready"
    )
    status_val = "PREVIEW_LOGGED"
    if channel.upper() == "SMS":
        status_val = dispatch_sms(phone, message_body, effective_adapter)

    entry = NotificationLog(
        shipment_id=shipment_id,
        channel=channel,
        recipient_phone=phone,
        recipient_name=recipient_name,
        event_type=event_type,
        message_body=message_body,
        provider_adapter=effective_adapter,
        status=status_val,
    )
    db.add(entry)
    return entry
