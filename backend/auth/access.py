"""Read the signed access cookie and enforce logged-in, admin, or main-admin access.

The access cookie lives for hours, so every check reads the account from the database: when the main admin takes
away admin rights, they stop working at once, and a deleted account stops working at once too (the cookie also
carries the sign-up time, so a new account that later gets the same id is not mistaken for the deleted one).
Edit this file when access-cookie checks or role rules change.
Copy the helper pattern here when you add another small auth guard.
"""

from __future__ import annotations

from typing import Any

from aiohttp import web

from backend.app_keys import CURRENT_USER, DB, SETTINGS
from backend.auth.tokens import read_access_token
from backend.db.users import get_user_by_id, row_to_user
from backend.http.json_api import AppError


def current_user(request: web.Request) -> dict[str, Any] | None:
    cached_user = request.get(CURRENT_USER)
    if cached_user is not None:
        return cached_user
    settings = request.app[SETTINGS]
    token = request.cookies.get(settings.access_cookie_name)
    if not token:
        return None
    user = read_access_token(settings, token)
    request[CURRENT_USER] = user
    return user


async def require_user(request: web.Request) -> dict[str, Any]:
    """A logged-in user whose account still exists. Returns the fresh user from the database (with is_owner)."""
    user = current_user(request)
    if user is None:
        raise AppError(401, "not_authenticated", "Нужно войти.")
    fresh = row_to_user(await get_user_by_id(request.app[DB], user["id"]))
    # 401 makes the pages try the refresh cookie once; a deleted account has no refresh sessions left.
    if fresh is None or fresh["username"].lower() != user["username"].lower() or fresh["created_at"] != user["created_at"]:
        raise AppError(401, "not_authenticated", "Нужно войти.")
    return fresh


async def require_admin(request: web.Request) -> dict[str, Any]:
    """An admin or the main admin. Returns the fresh user from the database (with is_owner)."""
    fresh = await require_user(request)
    if not fresh["is_admin"]:
        raise AppError(403, "not_allowed", "Нужны права администратора.")
    return fresh


async def require_owner(request: web.Request) -> dict[str, Any]:
    """Only the main admin: giving and taking admin rights, deleting another admin's account."""
    user = await require_admin(request)
    if not user["is_owner"]:
        raise AppError(403, "not_allowed", "Это может только главный админ.")
    return user
