"""Store and load lab projects. Each project belongs to one user and keeps its lab state as JSON text.

Edit this file when the projects table or project queries change.
Copy this file as a starting point when you add queries for another table.
"""

from __future__ import annotations

from typing import Any

import aiosqlite

from backend.db.connection import utc_now_text

# The list view does not need the whole state, only a few numbers for the project card.
LIST_COLUMNS = """
    id, title, template, created_at, updated_at,
    COALESCE(json_array_length(state, '$.measurements'), 0) AS measurement_count
"""
FULL_COLUMNS = "id, user_id, title, template, state, created_at, updated_at"


def row_to_project(row: aiosqlite.Row) -> dict[str, Any]:
    return dict(row)


async def list_projects(db: aiosqlite.Connection, user_id: int) -> list[dict[str, Any]]:
    cursor = await db.execute(
        f"""
        SELECT {LIST_COLUMNS}
        FROM projects
        WHERE user_id = ?
        ORDER BY updated_at DESC, id DESC
        """,
        (user_id,),
    )
    rows = await cursor.fetchall()
    return [row_to_project(row) for row in rows]


async def count_projects(db: aiosqlite.Connection, user_id: int) -> int:
    cursor = await db.execute("SELECT COUNT(*) FROM projects WHERE user_id = ?", (user_id,))
    row = await cursor.fetchone()
    return int(row[0]) if row else 0


async def create_project(db: aiosqlite.Connection, user_id: int, title: str, template: str, state: str, limit: int) -> dict[str, Any] | None:
    now = utc_now_text()
    cursor = await db.execute(
        f"""
        INSERT INTO projects (user_id, title, template, state, created_at, updated_at)
        SELECT ?, ?, ?, ?, ?, ?
        WHERE (SELECT COUNT(*) FROM projects WHERE user_id = ?) < ?
        RETURNING {FULL_COLUMNS}
        """,
        (user_id, title, template, state, now, now, user_id, limit),
    )
    row = await cursor.fetchone()
    await db.commit()
    return row_to_project(row) if row else None


async def copy_project(db: aiosqlite.Connection, user_id: int, project_id: int, title: str, limit: int) -> dict[str, Any] | None:
    """Copy the latest saved state in one statement, without updating the source."""
    now = utc_now_text()
    cursor = await db.execute(
        f"""
        INSERT INTO projects (user_id, title, template, state, created_at, updated_at)
        SELECT user_id, ?, 'pendulum-v2', state, ?, ? FROM projects
        WHERE id = ? AND user_id = ?
          AND (SELECT COUNT(*) FROM projects WHERE user_id = ?) < ?
        RETURNING {FULL_COLUMNS}
        """,
        (title, now, now, project_id, user_id, user_id, limit),
    )
    row = await cursor.fetchone()
    await db.commit()
    return row_to_project(row) if row else None


async def get_project(db: aiosqlite.Connection, user_id: int, project_id: int) -> dict[str, Any] | None:
    cursor = await db.execute(
        f"""
        SELECT {FULL_COLUMNS}
        FROM projects
        WHERE id = ? AND user_id = ?
        """,
        (project_id, user_id),
    )
    row = await cursor.fetchone()
    return row_to_project(row) if row else None


async def save_project_state(db: aiosqlite.Connection, user_id: int, project_id: int, state: str) -> str | None:
    """Save the lab state. Returns the new updated_at time, or None when the project does not exist."""
    now = utc_now_text()
    cursor = await db.execute(
        """
        UPDATE projects
        SET state = ?, updated_at = ?
        WHERE id = ? AND user_id = ?
        """,
        (state, now, project_id, user_id),
    )
    await db.commit()
    return now if cursor.rowcount > 0 else None


async def rename_project(db: aiosqlite.Connection, user_id: int, project_id: int, title: str) -> str | None:
    now = utc_now_text()
    cursor = await db.execute(
        """
        UPDATE projects
        SET title = ?, updated_at = ?
        WHERE id = ? AND user_id = ?
        """,
        (title, now, project_id, user_id),
    )
    await db.commit()
    return now if cursor.rowcount > 0 else None


async def delete_project(db: aiosqlite.Connection, user_id: int, project_id: int) -> bool:
    cursor = await db.execute("DELETE FROM projects WHERE id = ? AND user_id = ?", (project_id, user_id))
    await db.commit()
    return cursor.rowcount > 0


async def count_projects_by_user(db: aiosqlite.Connection) -> dict[int, int]:
    cursor = await db.execute("SELECT user_id, COUNT(*) FROM projects GROUP BY user_id")
    rows = await cursor.fetchall()
    return {int(row[0]): int(row[1]) for row in rows}
