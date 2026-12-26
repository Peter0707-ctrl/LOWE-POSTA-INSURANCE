from __future__ import annotations

import logging
from contextlib import contextmanager
from pathlib import Path
from typing import Callable, Iterator, Optional

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from sqlalchemy import inspect as sa_inspect, text
from sqlalchemy.engine import Connection, Engine

from app.core.config import settings
from app.db.database import Base

logger = logging.getLogger("lipcams.migrations")

_BACKEND_DIR = Path(__file__).resolve().parents[2]
_MIGRATION_LOCK_KEY = 7291042


def _build_alembic_config(conn: Connection) -> Config:
    cfg = Config(str(_BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(_BACKEND_DIR / "alembic"))
    url = str(conn.engine.url.render_as_string(hide_password=False))
    cfg.set_main_option("sqlalchemy.url", url.replace("%", "%%"))
    cfg.attributes["connection"] = conn
    cfg.attributes["skip_log_config"] = True
    return cfg


@contextmanager
def startup_advisory_lock(target_engine: Engine) -> Iterator[Connection]:
    """Serialize startup DDL and seed operations across concurrent Postgres workers."""
    is_pg = target_engine.dialect.name == "postgresql"
    with target_engine.connect() as conn:
        if is_pg:
            conn.execute(text("SELECT pg_advisory_lock(:k)"), {"k": _MIGRATION_LOCK_KEY})
            conn.commit()
        try:
            yield conn
        finally:
            if is_pg:
                try:
                    conn.rollback()
                except Exception:
                    pass
                try:
                    conn.execute(text("SELECT pg_advisory_unlock(:k)"), {"k": _MIGRATION_LOCK_KEY})
                    conn.commit()
                except Exception as exc:
                    logger.warning("Could not release advisory lock: %s", exc)


def _ensure_legacy_additive_columns(conn: Connection) -> None:
    """Backfill columns on pre-Alembic local SQLite or legacy Postgres databases."""
    insp = sa_inspect(conn)
    if insp.has_table("users"):
        u_cols = {c["name"] for c in insp.get_columns("users")}
        if "is_primary_admin" not in u_cols:
            conn.execute(text("ALTER TABLE users ADD COLUMN is_primary_admin BOOLEAN NOT NULL DEFAULT FALSE"))

    if conn.dialect.name != "sqlite":
        return

    cols = [row[1] for row in conn.execute(text("PRAGMA table_info(users)")).fetchall()]
    if cols:
        if "avatar_url" not in cols:
            conn.execute(text("ALTER TABLE users ADD COLUMN avatar_url VARCHAR(255)"))
        if "failed_login_attempts" not in cols:
            conn.execute(text("ALTER TABLE users ADD COLUMN failed_login_attempts INTEGER NOT NULL DEFAULT 0"))
        if "locked_until" not in cols:
            conn.execute(text("ALTER TABLE users ADD COLUMN locked_until DATETIME"))

    s_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(shipments)")).fetchall()]
    if s_cols:
        if "item_count" not in s_cols:
            conn.execute(text("ALTER TABLE shipments ADD COLUMN item_count INTEGER NOT NULL DEFAULT 1"))
        if "plan_code" not in s_cols:
            conn.execute(text("ALTER TABLE shipments ADD COLUMN plan_code VARCHAR(30) NOT NULL DEFAULT 'STANDARD'"))
        if "contract_accepted" not in s_cols:
            conn.execute(text("ALTER TABLE shipments ADD COLUMN contract_accepted BOOLEAN NOT NULL DEFAULT 1"))
        if "contract_version" not in s_cols:
            conn.execute(
                text(
                    "ALTER TABLE shipments ADD COLUMN contract_version VARCHAR(60) NOT NULL DEFAULT 'LIPCAMS-CONTRACT-v1.0'"
                )
            )
        if "contract_accepted_at" not in s_cols:
            conn.execute(text("ALTER TABLE shipments ADD COLUMN contract_accepted_at DATETIME"))
        if "delivery_status" not in s_cols:
            conn.execute(text("ALTER TABLE shipments ADD COLUMN delivery_status VARCHAR(30) NOT NULL DEFAULT 'BOOKED'"))

    h_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(delivery_handovers)")).fetchall()]
    if h_cols:
        if "receiver_id_number" not in h_cols:
            conn.execute(text("ALTER TABLE delivery_handovers ADD COLUMN receiver_id_number VARCHAR(80)"))
        if "handover_mode" not in h_cols:
            conn.execute(
                text("ALTER TABLE delivery_handovers ADD COLUMN handover_mode VARCHAR(30) NOT NULL DEFAULT 'CUSTOMER_QR'")
            )
        if "assisted_by_name" not in h_cols:
            conn.execute(text("ALTER TABLE delivery_handovers ADD COLUMN assisted_by_name VARCHAR(150)"))
        if "failed_attempts" not in h_cols:
            conn.execute(text("ALTER TABLE delivery_handovers ADD COLUMN failed_attempts INTEGER NOT NULL DEFAULT 0"))

    us_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(user_sessions)")).fetchall()]
    if us_cols and "session_id" not in us_cols:
        conn.execute(text("DROP TABLE user_sessions"))

    p_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(policy_certificates)")).fetchall()]
    if p_cols:
        conn.execute(
            text(
                "UPDATE policy_certificates SET insurer_name = :ins "
                "WHERE insurer_name LIKE '%NIC%' OR insurer_name LIKE '%National Insurance%'"
            ),
            {"ins": settings.PRINCIPAL_INSURER_NAME},
        )
    cc_cols = [row[1] for row in conn.execute(text("PRAGMA table_info(commission_configs)")).fetchall()]
    if cc_cols:
        conn.execute(
            text(
                "UPDATE commission_configs SET nic_share_rate = 0.70, lowe_share_rate = 0.20, posta_share_rate = 0.10 "
                "WHERE updated_by_name LIKE 'System Default%' AND ABS(nic_share_rate - 0.75) < 0.001"
            )
        )


def run_startup_migrations(target_engine: Engine, conn: Optional[Connection] = None) -> Optional[str]:
    """Run Alembic migrations cleanly on fresh or pre-existing databases."""
    if conn is None:
        with startup_advisory_lock(target_engine) as locked_conn:
            return run_startup_migrations(target_engine, conn=locked_conn)

    # Import ORM models so Base.metadata includes every table before create_all / inspection.
    import app.models.entities  # noqa: F401

    insp = sa_inspect(conn)
    has_alembic = insp.has_table("alembic_version")
    has_users = insp.has_table("users")
    cfg = _build_alembic_config(conn)

    if not has_alembic and has_users:
        # Existing database created prior to Alembic adoption: backfill missing objects and stamp baseline.
        _ensure_legacy_additive_columns(conn)
        conn.commit()
        Base.metadata.create_all(bind=conn, checkfirst=True)
        conn.commit()
        command.stamp(cfg, "0001_baseline")
        conn.commit()

    command.upgrade(cfg, "head")
    conn.commit()
    return get_current_alembic_revision(conn)


def get_current_alembic_revision(conn_or_engine: Connection | Engine) -> Optional[str]:
    try:
        if isinstance(conn_or_engine, Engine):
            with conn_or_engine.connect() as conn:
                ctx = MigrationContext.configure(conn)
                return ctx.get_current_revision()
        ctx = MigrationContext.configure(conn_or_engine)
        return ctx.get_current_revision()
    except Exception:
        return None


def run_with_seed_lock(target_engine: Engine, callback: Callable[[], None]) -> None:
    """Execute initial database seeding under an advisory lock on PostgreSQL."""
    with startup_advisory_lock(target_engine):
        callback()
