from __future__ import annotations

import logging
import mimetypes
from functools import lru_cache
from pathlib import Path
from typing import Optional

from app.core.config import AVATARS_DIR, CERTIFICATES_DIR, MEDIA_DIR, UPLOADS_DIR, settings

logger = logging.getLogger("lipcams.storage")

_LOCAL_DIRS: dict[str, Path] = {
    "shipment_media": MEDIA_DIR,
    "claim_documents": UPLOADS_DIR,
    "avatars": AVATARS_DIR,
    "certificates": CERTIFICATES_DIR,
}


def r2_enabled() -> bool:
    return bool(
        settings.R2_ENDPOINT.strip()
        and settings.R2_BUCKET.strip()
        and settings.R2_ACCESS_KEY_ID.strip()
        and settings.R2_SECRET_ACCESS_KEY.strip()
    )


@lru_cache(maxsize=1)
def _get_s3_client():
    import boto3
    from botocore.config import Config

    return boto3.client(
        "s3",
        endpoint_url=settings.R2_ENDPOINT.strip(),
        aws_access_key_id=settings.R2_ACCESS_KEY_ID.strip(),
        aws_secret_access_key=settings.R2_SECRET_ACCESS_KEY.strip(),
        region_name="auto",
        config=Config(retries={"max_attempts": 2, "mode": "standard"}, connect_timeout=5, read_timeout=15),
    )


def save_object(category: str, stored_name: str, content: bytes, content_type: Optional[str] = None) -> str:
    """Persist binary object to Cloudflare R2 when configured; otherwise write to local DATA_DIR."""
    safe_name = Path(stored_name).name
    ctype = content_type or mimetypes.guess_type(safe_name)[0] or "application/octet-stream"
    if r2_enabled():
        key = f"{category}/{safe_name}"
        _get_s3_client().put_object(
            Bucket=settings.R2_BUCKET.strip(),
            Key=key,
            Body=content,
            ContentType=ctype,
        )
        return f"r2:{key}"

    target_dir = _LOCAL_DIRS[category]
    target_dir.mkdir(parents=True, exist_ok=True)
    dest = (target_dir / safe_name).resolve()
    if target_dir.resolve() not in dest.parents:
        raise ValueError("Invalid storage target path")
    dest.write_bytes(content)
    return str(dest)


def load_object(category: str, filename_or_path: str) -> Optional[bytes]:
    """Read object from R2 (if stored in R2 or R2 is active and missing locally) with safe local fallback."""
    if not filename_or_path:
        return None
    if filename_or_path.startswith("r2:"):
        if not r2_enabled():
            return None
        key = filename_or_path[3:]
        try:
            obj = _get_s3_client().get_object(Bucket=settings.R2_BUCKET.strip(), Key=key)
            return obj["Body"].read()
        except Exception as exc:
            logger.warning("R2 object read miss for %s: %s", key, type(exc).__name__)
            return None

    safe_name = Path(filename_or_path).name
    local_dir = _LOCAL_DIRS[category].resolve()
    candidate = (local_dir / safe_name).resolve()
    if local_dir in candidate.parents and candidate.is_file():
        return candidate.read_bytes()

    if r2_enabled():
        key = f"{category}/{safe_name}"
        try:
            obj = _get_s3_client().get_object(Bucket=settings.R2_BUCKET.strip(), Key=key)
            return obj["Body"].read()
        except Exception:
            return None
    return None


def delete_object(category: str, filename_or_path: Optional[str]) -> None:
    if not filename_or_path:
        return
    safe_name = Path(filename_or_path.removeprefix("r2:")).name
    local_dir = _LOCAL_DIRS[category].resolve()
    candidate = (local_dir / safe_name).resolve()
    if local_dir in candidate.parents and candidate.is_file():
        try:
            candidate.unlink()
        except OSError as exc:
            logger.warning("Could not delete local object %s: %s", safe_name, exc)

    if r2_enabled():
        key = filename_or_path[3:] if filename_or_path.startswith("r2:") else f"{category}/{safe_name}"
        try:
            _get_s3_client().delete_object(Bucket=settings.R2_BUCKET.strip(), Key=key)
        except Exception as exc:
            logger.warning("Could not delete R2 object %s: %s", key, type(exc).__name__)
