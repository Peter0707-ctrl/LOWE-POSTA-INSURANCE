from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BASE_DIR / "data"
UPLOADS_DIR = DATA_DIR / "uploads"
CERTIFICATES_DIR = DATA_DIR / "certificates"
AVATARS_DIR = DATA_DIR / "avatars"
MEDIA_DIR = DATA_DIR / "shipment_media"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=str(BASE_DIR / ".env"), extra="ignore")

    APP_NAME: str = "LIPCAMS — LÖWE Parcel & Cargo Insurance Management System"
    APP_VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"

    DATABASE_URL: str = f"sqlite:///{(DATA_DIR / 'lipcams.db').as_posix()}"
    SECRET_KEY: str = "lipcams-dev-secret-change-in-production-9a8f7c6e5d4b3a21"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    SESSION_IDLE_TIMEOUT_MINUTES: int = 15
    SESSION_MAX_LIFETIME_HOURS: int = 12
    MAX_LOGIN_ATTEMPTS: int = 5
    LOGIN_LOCKOUT_MINUTES: int = 15
    MAX_OTP_ATTEMPTS: int = 5
    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_AUTH_PER_MIN: int = 10
    RATE_LIMIT_PUBLIC_LOOKUP_PER_MIN: int = 30
    RATE_LIMIT_API_PER_MIN: int = 180
    JWT_ALGORITHM: str = "HS256"

    # Anti-bot Cloudflare Turnstile verification (leave empty in local tests unless configured)
    TURNSTILE_SECRET: str = ""
    TURNSTILE_SITE_KEY: str = ""
    TURNSTILE_HOSTNAMES: str = "loweinsurance.co.tz,www.loweinsurance.co.tz"

    # Toggle demo quick-role switcher for POSTA/LÖWE presentations (set False in production)
    ENABLE_DEMO_QUICK_LOGIN: bool = True
    # Optional strong bootstrap password for initial super_admin in production (never use weak defaults)
    BOOTSTRAP_ADMIN_PASSWORD: str = ""
    # Optional protected principal administrator provisioned solely via encrypted runtime env vars
    MAIN_ADMIN_EMAIL: str = ""
    MAIN_ADMIN_USERNAME: str = ""
    MAIN_ADMIN_PASSWORD_HASH: str = ""
    MAIN_ADMIN_FULL_NAME: str = "Principal Administrator"
    # Shared secret between edge proxy and origin API (blocks direct-to-origin bypass & IP spoofing)
    EDGE_ORIGIN_SECRET: str = ""

    # Default POSTA API integration client credentials (configurable in production via .env)
    POSTA_DEMO_API_KEY: str = "lipcams_posta_sandbox_key_2026"
    POSTA_WEBHOOK_SECRET: str = "lipcams_posta_webhook_hmac_secret_2026"

    # AzamPay Mobile Money API credentials (STRICTLY server-side .env — never exposed to clients)
    AZAMPAY_ENABLED: bool = False
    AZAMPAY_APP_NAME: str = ""
    AZAMPAY_CLIENT_ID: str = ""
    AZAMPAY_CLIENT_SECRET: str = ""
    AZAMPAY_API_KEY: str = ""
    AZAMPAY_WEBHOOK_SECRET: str = ""
    AZAMPAY_BASE_URL: str = "https://sandbox.azampay.co.tz"

    # Pricing defaults
    LETTER_FLAT_FEE_TZS: float = 550.0

    # Risk carrier & claims payer (regulated by TIRA guidelines)
    PRINCIPAL_INSURER_NAME: str = "LÖWE Insurance Agency (TIRA Regulated)"
    DEFAULT_WORDING_VERSION: str = "LIPCAMS-PC-WDG-v1.0"
    DEFAULT_CONTRACT_VERSION: str = "LIPCAMS-CONTRACT-v1.0"
    PUBLIC_VERIFY_BASE_URL: str = "http://localhost:5173/verify"
    PUBLIC_HANDOVER_BASE_URL: str = "http://localhost:5173/handover"
    PUBLIC_ESERVICE_BASE_URL: str = "http://localhost:5173/e-service"
    HANDOVER_OTP_TTL_MINUTES: int = 30
    CLAIM_VERIFY_LINK_TTL_HOURS: int = 72

    # Cloudflare R2 Object Storage (S3-compatible; replaces local ephemeral container disk)
    R2_ENDPOINT: str = ""
    R2_BUCKET: str = ""
    R2_ACCESS_KEY_ID: str = ""
    R2_SECRET_ACCESS_KEY: str = ""

    # SMS Gateway Configuration (Beem Africa / NextSMS — strictly server-side credentials)
    SMS_ENABLED: bool = False
    SMS_PROVIDER: str = "beem_africa_ready"
    BEEM_API_KEY: str = ""
    BEEM_SECRET_KEY: str = ""
    BEEM_SENDER_ID: str = "LOWE"
    NEXTSMS_USERNAME: str = ""
    NEXTSMS_PASSWORD: str = ""
    NEXTSMS_SENDER_ID: str = "LOWE"

    # Observability & Startup Migrations
    SENTRY_DSN: str = ""
    RUN_DB_MIGRATIONS_ON_STARTUP: bool = True

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.strip().lower() == "production"

    @property
    def is_testing(self) -> bool:
        return self.ENVIRONMENT.strip().lower() in {"test", "testing"}


settings = Settings()

DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
CERTIFICATES_DIR.mkdir(parents=True, exist_ok=True)
AVATARS_DIR.mkdir(parents=True, exist_ok=True)
MEDIA_DIR.mkdir(parents=True, exist_ok=True)
