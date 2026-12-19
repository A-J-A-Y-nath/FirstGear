"""Secure private document storage backend (local filesystem, UUID filenames).

Documents are never exposed via a public static route and never stored as large
BLOBs inside PostgreSQL. Files are stored under DOCUMENT_STORAGE_DIR (default:
`<backend>/storage/documents`) using generated UUID filenames with strict path
traversal checks, MIME allowlisting, and SHA-256 integrity hashing.

The helper methods are isolated here so an S3/GCS object-storage backend can
replace them without modifying routers or services.
"""

from dataclasses import dataclass
import hashlib
import os
from pathlib import Path
import re
from typing import Iterable, Tuple
from uuid import uuid4

from fastapi import UploadFile, status

from app.core.exceptions import AppError

_BACKEND_ROOT = Path(__file__).resolve().parents[3]
_SAFE_FILENAME_RE = re.compile(r"[^A-Za-z0-9._-]+")

_MIME_TO_EXT = {
    "application/pdf": ".pdf",
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}

_ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png", ".webp"}


@dataclass(frozen=True)
class StoredDocumentFile:
    original_filename: str
    stored_filename: str
    mime_type: str
    file_size_bytes: int
    checksum_sha256: str
    storage_backend: str = "local_private"


def get_storage_root() -> Path:
    configured = os.getenv("DOCUMENT_STORAGE_DIR", "").strip()
    root = Path(configured) if configured else _BACKEND_ROOT / "storage" / "documents"
    root.mkdir(parents=True, exist_ok=True)
    return root.resolve()


def sanitize_filename(filename: str) -> str:
    base = Path(filename or "document").name
    cleaned = _SAFE_FILENAME_RE.sub("_", base).strip("._")
    return (cleaned or "document")[:200]


def _resolve_safe_path(stored_filename: str) -> Path:
    if "/" in stored_filename or "\\" in stored_filename or ".." in stored_filename:
        raise AppError(
            code="INVALID_STORAGE_PATH",
            message="Invalid document storage identifier.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    root = get_storage_root()
    candidate = (root / stored_filename).resolve()
    if root not in candidate.parents:
        raise AppError(
            code="INVALID_STORAGE_PATH",
            message="Document path escapes secure storage directory.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    return candidate


async def save_private_upload(
    upload: UploadFile,
    allowed_mime_types: Iterable[str],
    max_size_mb: int,
) -> StoredDocumentFile:
    """Validate and persist an uploaded file into private storage."""
    allowed_set = {m.lower() for m in allowed_mime_types}
    content_type = (upload.content_type or "application/octet-stream").lower().strip()
    original_name = sanitize_filename(upload.filename or "document")
    ext = Path(original_name).suffix.lower()

    if content_type not in allowed_set:
        raise AppError(
            code="UNSUPPORTED_FILE_TYPE",
            message=f"File type '{content_type}' is not allowed for this document type.",
            status_code=status.HTTP_400_BAD_REQUEST,
            details={"allowed_mime_types": sorted(allowed_set)},
        )

    if ext and ext not in _ALLOWED_EXTENSIONS:
        raise AppError(
            code="UNSUPPORTED_FILE_EXTENSION",
            message=f"File extension '{ext}' is not permitted.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    if not ext:
        ext = _MIME_TO_EXT.get(content_type, ".bin")

    max_bytes = max(1, max_size_mb) * 1024 * 1024
    raw = await upload.read(max_bytes + 1)
    if len(raw) == 0:
        raise AppError(
            code="EMPTY_FILE",
            message="Uploaded file is empty.",
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    if len(raw) > max_bytes:
        raise AppError(
            code="FILE_TOO_LARGE",
            message=f"File exceeds the maximum allowed size of {max_size_mb} MB.",
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
        )

    sha256 = hashlib.sha256(raw).hexdigest()
    stored_filename = f"{uuid4().hex}{ext}"
    dest = _resolve_safe_path(stored_filename)
    dest.write_bytes(raw)

    return StoredDocumentFile(
        original_filename=original_name,
        stored_filename=stored_filename,
        mime_type=content_type,
        file_size_bytes=len(raw),
        checksum_sha256=sha256,
    )


def get_private_file_path(stored_filename: str) -> Tuple[Path, bool]:
    path = _resolve_safe_path(stored_filename)
    return path, path.is_file()


def delete_private_file(stored_filename: str) -> None:
    try:
        path = _resolve_safe_path(stored_filename)
        if path.is_file():
            path.unlink()
    except AppError:
        return
