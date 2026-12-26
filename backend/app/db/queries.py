from __future__ import annotations

from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.entities import (
    Claim,
    MakerCheckerRequest,
    Payment,
    PolicyCertificate,
    Quote,
    Shipment,
    UnderwritingDecision,
)


def shipment_eager_options():
    """Eager-load all relationships touched by serialize_shipment to avoid N+1 SQL storms."""
    return (
        joinedload(Shipment.sender),
        joinedload(Shipment.receiver),
        joinedload(Shipment.policy),
        selectinload(Shipment.quotes).joinedload(Quote.tariff_version),
        selectinload(Shipment.decisions).joinedload(UnderwritingDecision.decider),
        selectinload(Shipment.payments).joinedload(Payment.reconciled_by),
        selectinload(Shipment.events),
        selectinload(Shipment.media),
        selectinload(Shipment.handovers),
    )


def get_shipment_hydrated(db: Session, shipment_id: int) -> Shipment | None:
    return (
        db.query(Shipment)
        .options(*shipment_eager_options())
        .filter(Shipment.id == shipment_id)
        .first()
    )


def payment_eager_options():
    return (
        joinedload(Payment.shipment),
        joinedload(Payment.reconciled_by),
    )


def policy_eager_options():
    return (joinedload(PolicyCertificate.shipment),)


def claim_eager_options():
    return (
        joinedload(Claim.shipment),
        joinedload(Claim.policy),
        selectinload(Claim.documents),
    )


def mc_eager_options():
    return (
        joinedload(MakerCheckerRequest.maker),
        joinedload(MakerCheckerRequest.checker),
    )
