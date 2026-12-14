from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.entities import SequenceCounter


def next_sequence(db: Session, prefix_key: str) -> int:
    counter = (
        db.query(SequenceCounter)
        .filter(SequenceCounter.prefix_key == prefix_key)
        .with_for_update()
        .first()
    )
    if not counter:
        counter = SequenceCounter(prefix_key=prefix_key, last_value=1)
        db.add(counter)
        db.flush()
        return 1
    counter.last_value += 1
    db.flush()
    return counter.last_value


def generate_insurance_ref(db: Session, product_code: str) -> str:
    """Spec Section 3: LOWE-POSTA-[PRODUCT CODE]-[YYYYMMDD]-[SEQUENCE]"""
    today = datetime.now(timezone.utc).strftime("%Y%m%d")
    key = f"SHIP-{product_code}-{today}"
    seq = next_sequence(db, key)
    return f"LOWE-POSTA-{product_code}-{today}-{seq:06d}"


def generate_quote_ref(db: Session) -> str:
    today = datetime.now(timezone.utc).strftime("%Y%m%d")
    seq = next_sequence(db, f"QT-{today}")
    return f"QT-{today}-{seq:06d}"


def generate_policy_no(db: Session) -> str:
    year = datetime.now(timezone.utc).strftime("%Y")
    seq = next_sequence(db, f"POL-{year}")
    return f"LIP-{year}-{seq:06d}"


def generate_payment_ref(db: Session) -> str:
    today = datetime.now(timezone.utc).strftime("%Y%m%d")
    seq = next_sequence(db, f"PAY-{today}")
    return f"PAY-{today}-{seq:06d}"


def generate_claim_no(db: Session) -> str:
    year = datetime.now(timezone.utc).strftime("%Y")
    seq = next_sequence(db, f"CLM-{year}")
    return f"CLM-{year}-{seq:06d}"


def generate_posta_tracking_id(db: Session) -> str:
    """Atomic unique POSTA tracking number when not supplied by external POSTA counter system."""
    from app.models.entities import Shipment

    today = datetime.now(timezone.utc).strftime("%Y%m%d")
    while True:
        seq = next_sequence(db, f"TRK-{today}")
        candidate = f"TZP{today}-{seq:04d}"
        exists = db.query(Shipment.id).filter(Shipment.posta_tracking_id == candidate).first()
        if not exists:
            return candidate
