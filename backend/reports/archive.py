"""Build the zip archive the admin downloads with "Скопировать для Claude": the copied text plus every attached file.

Inside the zip: `reports.md` (the same Markdown that goes to the clipboard: the fixing instructions and the reports) and one folder `report-<id>` per report
with its files. Pictures, PDFs and videos are already compressed, so they are stored as they are.
Edit this file when the archive layout changes. Copy it when another feature needs to hand out several files at once.
"""

from __future__ import annotations

import io
import stat
import time
import zipfile
from typing import Any

# These types are already compressed; squeezing them again only wastes time.
# Mark entries as a normal file (readable by everyone) and a normal folder, like zips made by Finder or Explorer do.
# Without these marks some unzip programs make files that the picture viewer cannot open.
FILE_ATTRS = (stat.S_IFREG | 0o644) << 16
FOLDER_ATTRS = (stat.S_IFDIR | 0o755) << 16 | 0x10  # 0x10 = the Windows "folder" flag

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


def entry(path: str, now: tuple[int, ...], attrs: int, method: int) -> zipfile.ZipInfo:
    info = zipfile.ZipInfo(path, date_time=now[:6])
    info.create_system = 3  # Unix, so the attributes above are read
    info.external_attr = attrs
    info.compress_type = method
    return info


def build_reports_zip(text: str, reports: list[dict[str, Any]]) -> bytes:
    """Return the zip bytes. `reports` come from get_reports_with_file_data (files include `data`)."""
    now = time.localtime()
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr(entry("reports.md", now, FILE_ATTRS, zipfile.ZIP_DEFLATED), text.encode())
        for report in reports:
            if not report["files"]:
                continue
            folder = report_folder(report["id"])
            archive.writestr(entry(f"{folder}/", now, FOLDER_ATTRS, zipfile.ZIP_STORED), b"")
            used: set[str] = set()
            for file in report["files"]:
                path = f"{folder}/{unique_name(file['filename'], used)}"
                method = zipfile.ZIP_STORED if file["content_type"] in STORED_TYPES else zipfile.ZIP_DEFLATED
                archive.writestr(entry(path, now, FILE_ATTRS, method), file["data"])
    return buffer.getvalue()
