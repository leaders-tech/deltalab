"""Store and load problem reports that users send from the site, and the files attached to them.

Edit this file when the reports or report_files tables or their queries change.
Copy this file as a starting point when you add queries for another table, or another table with attached files.
"""

from __future__ import annotations

from typing import Any

import aiosqlite

from backend.db.connection import utc_now_text

COLUMNS = "id, user_id, username, message, contact, page, user_agent, status, created_at"
# List queries never select `data`: the bytes are loaded only when one file is opened or the zip archive is built.
FILE_COLUMNS = "id, report_id, filename, content_type, size"


async def create_report(
    db: aiosqlite.Connection,
    user_id: int | None,
    username: str | None,
    message: str,
    contact: str,
    page: str,
    user_agent: str,
    files: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Save a report and its files in one transaction. Each file is {"filename", "content_type", "data"}."""
    now = utc_now_text()
    try:
        cursor = await db.execute(
            f"""
            INSERT INTO reports (user_id, username, message, contact, page, user_agent, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 'new', ?)
            RETURNING {COLUMNS}
            """,
            (user_id, username, message, contact, page, user_agent, now),
        )
        row = await cursor.fetchone()
        assert row is not None
        report = dict(row)
        for file in files or []:
            await db.execute(
                """
                INSERT INTO report_files (report_id, filename, content_type, size, data, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (report["id"], file["filename"], file["content_type"], len(file["data"]), file["data"], now),
            )
        await db.commit()
    except Exception:
        await db.rollback()
        raise
    return report


async def list_reports(db: aiosqlite.Connection, status: str | None = None) -> list[dict[str, Any]]:
    """Newest reports first, each with a `files` list (no bytes). Pass status='new', 'later' or 'done' to see only one kind."""
    if status is None:
        cursor = await db.execute(f"SELECT {COLUMNS} FROM reports ORDER BY id DESC")
    else:
        cursor = await db.execute(f"SELECT {COLUMNS} FROM reports WHERE status = ? ORDER BY id DESC", (status,))
    reports = [dict(row) for row in await cursor.fetchall()]
    by_id = {report["id"]: report for report in reports}
    for report in reports:
        report["files"] = []
    if reports:
        marks = ",".join("?" * len(by_id))
        cursor = await db.execute(
            f"SELECT {FILE_COLUMNS} FROM report_files WHERE report_id IN ({marks}) ORDER BY id",
            tuple(by_id),
        )
        for row in await cursor.fetchall():
            file = dict(row)
            by_id[file.pop("report_id")]["files"].append(file)
    return reports


async def get_report_file(db: aiosqlite.Connection, file_id: int) -> dict[str, Any] | None:
    cursor = await db.execute("SELECT id, filename, content_type, size, data FROM report_files WHERE id = ?", (file_id,))
    row = await cursor.fetchone()
    return dict(row) if row else None


async def get_reports_with_file_data(db: aiosqlite.Connection, report_ids: list[int]) -> list[dict[str, Any]]:
    """The given reports, newest first, each with a `files` list that includes the bytes (`data`). For the zip archive."""
    if not report_ids:
        return []
    marks = ",".join("?" * len(report_ids))
    cursor = await db.execute(f"SELECT {COLUMNS} FROM reports WHERE id IN ({marks}) ORDER BY id DESC", tuple(report_ids))
    reports = [dict(row) for row in await cursor.fetchall()]
    by_id = {report["id"]: report for report in reports}
    for report in reports:
        report["files"] = []
    if reports:
        marks = ",".join("?" * len(by_id))
        cursor = await db.execute(
            f"SELECT {FILE_COLUMNS}, data FROM report_files WHERE report_id IN ({marks}) ORDER BY id",
            tuple(by_id),
        )
        for row in await cursor.fetchall():
            file = dict(row)
            by_id[file.pop("report_id")]["files"].append(file)
    return reports


async def total_report_file_bytes(db: aiosqlite.Connection) -> int:
    cursor = await db.execute("SELECT COALESCE(SUM(size), 0) FROM report_files")
    row = await cursor.fetchone()
    return int(row[0]) if row else 0


async def set_report_status(db: aiosqlite.Connection, report_id: int, status: str) -> bool:
    cursor = await db.execute("UPDATE reports SET status = ? WHERE id = ?", (status, report_id))
    await db.commit()
    return cursor.rowcount > 0


async def update_report_text(db: aiosqlite.Connection, report_id: int, message: str, contact: str) -> bool:
    """Change the text and the contact of a report (an admin fixes or clarifies it); files and status stay."""
    cursor = await db.execute("UPDATE reports SET message = ?, contact = ? WHERE id = ?", (message, contact, report_id))
    await db.commit()
    return cursor.rowcount > 0


async def delete_report(db: aiosqlite.Connection, report_id: int) -> bool:
    """Delete a report. Its files go with it (ON DELETE CASCADE)."""
    cursor = await db.execute("DELETE FROM reports WHERE id = ?", (report_id,))
    await db.commit()
    return cursor.rowcount > 0
