"""Store and load problem reports that visitors send from the site.

Edit this file when the reports table or report queries change.
Copy this file as a starting point when you add queries for another table.
"""

from __future__ import annotations

from typing import Any

import aiosqlite

from backend.db.connection import utc_now_text

COLUMNS = "id, user_id, username, message, contact, page, user_agent, status, created_at"


async def create_report(
    db: aiosqlite.Connection,
    user_id: int | None,
    username: str | None,
    message: str,
    contact: str,
    page: str,
    user_agent: str,
) -> dict[str, Any]:
    cursor = await db.execute(
        f"""
        INSERT INTO reports (user_id, username, message, contact, page, user_agent, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'new', ?)
        RETURNING {COLUMNS}
        """,
        (user_id, username, message, contact, page, user_agent, utc_now_text()),
    )
    row = await cursor.fetchone()
    await db.commit()
    assert row is not None
    return dict(row)


async def list_reports(db: aiosqlite.Connection, status: str | None = None) -> list[dict[str, Any]]:
    """Newest reports first. Pass status='new' or 'done' to see only one kind."""
    if status is None:
        cursor = await db.execute(f"SELECT {COLUMNS} FROM reports ORDER BY id DESC")
    else:
        cursor = await db.execute(f"SELECT {COLUMNS} FROM reports WHERE status = ? ORDER BY id DESC", (status,))
    rows = await cursor.fetchall()
    return [dict(row) for row in rows]


async def set_report_status(db: aiosqlite.Connection, report_id: int, status: str) -> bool:
    cursor = await db.execute("UPDATE reports SET status = ? WHERE id = ?", (status, report_id))
    await db.commit()
    return cursor.rowcount > 0


async def delete_report(db: aiosqlite.Connection, report_id: int) -> bool:
    cursor = await db.execute("DELETE FROM reports WHERE id = ?", (report_id,))
    await db.commit()
    return cursor.rowcount > 0
