"""Check files attached to a problem report: allowed types, sizes, and safe file names.

The file type is found from the first bytes of the file, never from what the browser says,
so a renamed .html or .svg cannot be stored as a picture.
Edit this file when the allowed attachment types or limits change.
Copy this file as a starting point when another feature needs to accept uploaded files.
"""

from __future__ import annotations

import re
import unicodedata

MAX_FILES = 5
MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_TOTAL_BYTES = 10 * 1024 * 1024
# When all attachments together take this much space, new files are refused until the admin deletes old reports.
MAX_STORED_BYTES = 500 * 1024 * 1024
MAX_FILENAME_LENGTH = 120

# Types the admin page shows right in the browser. Everything else is downloaded.
INLINE_TYPES = {"image/png", "image/jpeg", "image/gif", "image/webp", "application/pdf", "video/mp4", "video/webm", "video/quicktime", "text/plain"}


def detect_content_type(data: bytes) -> str | None:
    """Return the real type of the file from its first bytes, or None when the type is not allowed."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data.startswith(b"%PDF-"):
        return "application/pdf"
    if data[4:8] == b"ftyp":
        return "video/quicktime" if data[8:12] == b"qt  " else "video/mp4"
    if data.startswith(b"\x1a\x45\xdf\xa3"):
        return "video/webm"
    if b"\x00" not in data:
        try:
            data.decode("utf-8")
        except UnicodeDecodeError:
            return None
        return "text/plain"
    return None


def clean_filename(raw: str | None, index: int) -> str:
    """Keep only the last part of the name, drop control characters, and cut it to a sane length."""
    name = (raw or "").replace("\\", "/").split("/")[-1]
    name = "".join(ch for ch in name if unicodedata.category(ch)[0] != "C").strip()
    name = re.sub(r"\s+", " ", name)
    if not name or name in {".", ".."}:
        name = f"file-{index}"
    if len(name) > MAX_FILENAME_LENGTH:
        stem, dot, ext = name.rpartition(".")
        if dot and 0 < len(ext) <= 10:
            name = stem[: MAX_FILENAME_LENGTH - len(ext) - 1] + "." + ext
        else:
            name = name[:MAX_FILENAME_LENGTH]
    return name


def size_text(size: int) -> str:
    return f"{size / (1024 * 1024):.0f} МБ".replace(".", ",")
