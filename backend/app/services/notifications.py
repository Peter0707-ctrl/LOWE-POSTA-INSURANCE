from typing import Optional

from sqlalchemy.orm import Session

from app.models.entities import NotificationLog


SMS_ADAPTERS = [
    {
        "code": "beem_africa_ready",
        "name": "Beem Africa SMS / WhatsApp (Tanzania)",
        "mode": "preview_ready",
        "description": "Pre-wired Tanzanian SMS/WhatsApp gateway for live OTP and policy alerts post-award.",
    },
    {
        "code": "nextsms_ready",
        "name": "NextSMS Tanzania",
        "mode": "preview_ready",
        "description": "Local Tanzanian bulk & transactional SMS adapter hook.",
    },
    {
        "code": "africas_talking_ready",
        "name": "Africa's Talking SMS",
        "mode": "preview_ready",
        "description": "Regional East Africa SMS & USSD delivery adapter hook.",
    },
]


def queue_notification(
    db: Session,
    *,
    shipment_id: Optional[int],
    recipient_phone: Optional[str],
    recipient_name: str,
    event_type: str,
    message_body: str,
    channel: str = "SMS",
    provider_adapter: str = "beem_africa_ready",
) -> NotificationLog:
    phone = (recipient_phone or "").strip() or "+255-UNLISTED"
    entry = NotificationLog(
        shipment_id=shipment_id,
        channel=channel,
        recipient_phone=phone,
        recipient_name=recipient_name,
        event_type=event_type,
        message_body=message_body,
        provider_adapter=provider_adapter,
        status="PREVIEW_LOGGED",
    )
    db.add(entry)
    return entry
