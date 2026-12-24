from pathlib import Path
from typing import Set

from fastapi import HTTPException, UploadFile


async def read_upload_limited(upload: UploadFile, max_bytes: int, chunk_size: int = 65536) -> bytes:
    """Read an UploadFile in fixed chunks and abort immediately if size exceeds max_bytes (prevents OOM DoS)."""
    buf = bytearray()
    while True:
        chunk = await upload.read(chunk_size)
        if not chunk:
            break
        buf.extend(chunk)
        if len(buf) > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"File exceeds {max_bytes // (1024 * 1024)} MB limit.",
            )
    return bytes(buf)


# Magic-byte signatures to prevent spoofed Content-Type / extension uploads (e.g. HTML/JS/SVG XSS disguised as PNG)
def _is_valid_image_bytes(data: bytes) -> bool:
    if len(data) < 12:
        return False
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return True
    if data.startswith(b"\xff\xd8\xff"):
        return True
    if data.startswith(b"GIF87a") or data.startswith(b"GIF89a"):
        return True
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return True
    return False


def _is_valid_pdf_bytes(data: bytes) -> bool:
    return data.startswith(b"%PDF-")


def validate_image_upload(filename: str, content: bytes, max_bytes: int = 8 * 1024 * 1024) -> str:
    allowed_exts: Set[str] = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
    ext = Path(filename or "").suffix.lower()
    if ext not in allowed_exts:
        raise HTTPException(
            status_code=400,
            detail="Only PNG, JPG, WEBP, or GIF image files are allowed (SVG and scripts are blocked).",
        )
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > max_bytes:
        raise HTTPException(status_code=413, detail=f"File exceeds {max_bytes // (1024 * 1024)} MB limit.")
    if not _is_valid_image_bytes(content):
        raise HTTPException(
            status_code=400,
            detail="File content does not match a valid image signature (blocked for security).",
        )
    return ext


def validate_claim_evidence_upload(filename: str, content: bytes, max_bytes: int = 10 * 1024 * 1024) -> str:
    allowed_exts: Set[str] = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".pdf"}
    ext = Path(filename or "").suffix.lower()
    if ext not in allowed_exts:
        raise HTTPException(
            status_code=400,
            detail="Only PNG, JPG, WEBP, GIF images or PDF documents are accepted as claim evidence.",
        )
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > max_bytes:
        raise HTTPException(status_code=413, detail=f"File exceeds {max_bytes // (1024 * 1024)} MB limit.")
    if ext == ".pdf":
        if not _is_valid_pdf_bytes(content):
            raise HTTPException(status_code=400, detail="Invalid PDF file header.")
    else:
        if not _is_valid_image_bytes(content):
            raise HTTPException(status_code=400, detail="Invalid image binary signature.")
    return ext


def sanitize_csv_cell(value: object) -> str:
    """Neutralize Excel/Sheets CSV Formula Injection (=, +, -, @, tab, CR)."""
    s = str(value if value is not None else "")
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + s
    return s
