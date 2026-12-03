"""Store and load user rows for sign-up, login, and admin features.

Roles: a normal user (ученик), an admin (`is_admin = 1`), and the main admins — the accounts in OWNER_USERNAMES that
are also admins. "admin" gets its password from the ADMIN_PASSWORD secret; "dnxsqw" is a normal account of the team.
Only a main admin may give or take admin rights, and nobody can change a main admin's role.
Any admin may delete an account; another admin's account only the main admin; main admins are never deleted.
An account made with Google keeps the Google id in `google_sub` and has an empty password_hash until a password is set.

Edit this file when the users table or user query behavior changes.
Copy this file as a starting point when you add queries for another table.
"""

from __future__ import annotations

import re
from typing import Any

import aiosqlite

from backend.db.connection import utc_now_text

# A name alone is not enough: the account must also be an admin. A stranger who signs up as "dnxsqw" on an empty
# database stays a normal user, and nobody can make that account an admin (main-admin roles never change).
OWNER_USERNAMES = ("admin", "dnxsqw")

# Every query that builds a user returns these columns.
USER_COLUMNS = "id, username, password_hash, is_admin, google_sub, created_at, updated_at"


def is_owner_username(username: str) -> bool:
    return username.lower() in OWNER_USERNAMES


def row_to_user(row: aiosqlite.Row | None) -> dict[str, Any] | None:
    if row is None:
        return None
    return {
        "id": row["id"],
        "username": row["username"],
        "is_admin": bool(row["is_admin"]),
        "is_owner": bool(row["is_admin"]) and is_owner_username(row["username"]),
        "has_password": bool(row["password_hash"]),
        "has_google": row["google_sub"] is not None,
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


async def get_user_by_username(db: aiosqlite.Connection, username: str) -> aiosqlite.Row | None:
    cursor = await db.execute(
        f"""
        SELECT {USER_COLUMNS}
        FROM users
        WHERE username = ?
        """,
        (username,),
    )
    return await cursor.fetchone()


async def user_exists(db: aiosqlite.Connection, username: str) -> bool:
    cursor = await db.execute(
        """
        SELECT 1
        FROM users
        WHERE username = ?
        """,
        (username,),
    )
    return await cursor.fetchone() is not None


async def get_user_by_id(db: aiosqlite.Connection, user_id: int) -> aiosqlite.Row | None:
    cursor = await db.execute(
        f"""
        SELECT {USER_COLUMNS}
        FROM users
        WHERE id = ?
        """,
        (user_id,),
    )
    return await cursor.fetchone()


async def list_users(db: aiosqlite.Connection) -> list[dict[str, Any]]:
    cursor = await db.execute(
        f"""
        SELECT {USER_COLUMNS}
        FROM users
        ORDER BY id
        """
    )
    rows = await cursor.fetchall()
    return [row_to_user(row) for row in rows if row is not None]


async def create_user_if_missing(db: aiosqlite.Connection, username: str, password_hash: str, is_admin: bool) -> None:
    now = utc_now_text()
    await db.execute(
        """
        INSERT INTO users (username, password_hash, is_admin, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(username) DO NOTHING
        """,
        (username, password_hash, int(is_admin), now, now),
    )
    await db.commit()


async def create_user(db: aiosqlite.Connection, username: str, password_hash: str) -> aiosqlite.Row | None:
    """Add a normal user. Returns the new row, or None when the username is already taken (any letter case)."""
    now = utc_now_text()
    cursor = await db.execute(
        f"""
        INSERT INTO users (username, password_hash, is_admin, created_at, updated_at)
        VALUES (?, ?, 0, ?, ?)
        ON CONFLICT(username) DO NOTHING
        RETURNING {USER_COLUMNS}
        """,
        (username, password_hash, now, now),
    )
    row = await cursor.fetchone()
    await db.commit()
    return row


async def set_user_password(db: aiosqlite.Connection, user_id: int, password_hash: str) -> None:
    await db.execute(
        """
        UPDATE users
        SET password_hash = ?, updated_at = ?
        WHERE id = ?
        """,
        (password_hash, utc_now_text(), user_id),
    )
    await db.commit()


async def set_user_password_and_admin(db: aiosqlite.Connection, user_id: int, password_hash: str, is_admin: bool) -> None:
    await db.execute(
        """
        UPDATE users
        SET password_hash = ?, is_admin = ?, updated_at = ?
        WHERE id = ?
        """,
        (password_hash, int(is_admin), utc_now_text(), user_id),
    )
    await db.commit()


async def set_user_admin(db: aiosqlite.Connection, user_id: int, is_admin: bool) -> dict[str, Any] | None:
    """Give or take admin rights. Never touches a main admin. Returns the updated user, or None when not found."""
    cursor = await db.execute(
        f"""
        UPDATE users
        SET is_admin = ?, updated_at = ?
        WHERE id = ? AND lower(username) NOT IN (?, ?)
        RETURNING {USER_COLUMNS}
        """,
        (int(is_admin), utc_now_text(), user_id, *OWNER_USERNAMES),
    )
    row = await cursor.fetchone()
    await db.commit()
    return row_to_user(row)


async def delete_user(db: aiosqlite.Connection, user_id: int) -> bool:
    """Delete an account with its projects and login sessions; its reports stay without an author.
    Never deletes a main admin. Returns False when nothing was deleted."""
    cursor = await db.execute(
        """
        DELETE FROM users
        WHERE id = ? AND lower(username) NOT IN (?, ?)
        """,
        (user_id, *OWNER_USERNAMES),
    )
    await db.commit()
    return cursor.rowcount > 0


async def get_user_by_google_sub(db: aiosqlite.Connection, google_sub: str) -> aiosqlite.Row | None:
    cursor = await db.execute(
        f"""
        SELECT {USER_COLUMNS}
        FROM users
        WHERE google_sub = ?
        """,
        (google_sub,),
    )
    return await cursor.fetchone()


def google_username_base(email: str) -> str:
    """A login made from the part of the Google email before "@": allowed letters only, 3 to 28 characters."""
    base = re.sub(r"[^a-z0-9_.-]", "", email.split("@", 1)[0].lower())[:28].strip(".-")
    return base if len(base) >= 3 else "user"


async def create_google_user(db: aiosqlite.Connection, google_sub: str, email: str, blocked: set[str]) -> aiosqlite.Row:
    """Add a user for a new Google account. The login is the email name; when it is taken or blocked, a number is
    added (ivan, ivan2, ivan3, ...), so two accounts never share a login."""
    base = google_username_base(email)
    number = 1
    while True:
        username = base if number == 1 else f"{base}{number}"
        number += 1
        if username in blocked or is_owner_username(username):
            continue
        now = utc_now_text()
        cursor = await db.execute(
            f"""
            INSERT INTO users (username, password_hash, is_admin, google_sub, created_at, updated_at)
            VALUES (?, '', 0, ?, ?, ?)
            ON CONFLICT DO NOTHING
            RETURNING {USER_COLUMNS}
            """,
            (username, google_sub, now, now),
        )
        row = await cursor.fetchone()
        await db.commit()
        if row is not None:
            return row
        # The same Google account may have been added a moment ago by another request.
        same = await get_user_by_google_sub(db, google_sub)
        if same is not None:
            return same
