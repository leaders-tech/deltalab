"""Build the zip archive the admin downloads with "Скопировать для Claude": the copied text plus every attached file.

Inside the zip: `reports.txt` (the same text that goes to the clipboard) and one folder `report-<id>` per report
with its files. Pictures, PDFs and videos are already compressed, so they are stored as they are.
Edit this file when the archive layout changes. Copy it when another feature needs to hand out several files at once.
"""

from __future__ import annotations

import io
import zipfile
from typing import Any

# These types are already compressed; squeezing them again only wastes time.
STORED_TYPES = {"image/png", "image/jpeg", "image/gif", "image/webp", "video/mp4", "video/webm", "video/quicktime"}


def report_folder(report_id: int) -> str:
    return f"report-{report_id}"


def unique_name(name: str, used: set[str]) -> str:
    """Two files of one report may have the same name; the second becomes "name (2).ext"."""
    if name not in used:
        used.add(name)
        return name
    stem, dot, ext = name.rpartition(".")
    if not dot or not stem:
        stem, ext = name, ""
    number = 2
    while True:
        candidate = f"{stem} ({number}){'.' + ext if ext else ''}"
        if candidate not in used:
            used.add(candidate)
            return candidate
        number += 1


def build_reports_zip(text: str, reports: list[dict[str, Any]]) -> bytes:
    """Return the zip bytes. `reports` come from get_reports_with_file_data (files include `data`)."""
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("reports.txt", text)
        for report in reports:
            used: set[str] = set()
            for file in report["files"]:
                path = f"{report_folder(report['id'])}/{unique_name(file['filename'], used)}"
                method = zipfile.ZIP_STORED if file["content_type"] in STORED_TYPES else zipfile.ZIP_DEFLATED
                archive.writestr(path, file["data"], compress_type=method)
    return buffer.getvalue()
