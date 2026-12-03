"""Handle sign-up, login, refresh, logout, password change, and current-user auth endpoints.
Login with Google is in backend/auth/google.py and uses start_session_on from here.

Edit this file when auth endpoint behavior, cookies, or refresh-session rules change.
Copy the route and helper pattern here when you add another small auth endpoint group.
"""

from __future__ import annotations

import hmac
import re
from datetime import UTC, datetime, timedelta
from typing import Any

from aiohttp import web

from backend.app_keys import AUTH_LIMITER, DB, SETTINGS
from backend.auth.access import require_user
from backend.auth.passwords import hash_password, verify_password
from backend.auth.rate_limit import check_rate_limit
from backend.auth.tokens import build_access_token, create_refresh_token_pair, hash_refresh_token
from backend.config import Settings
from backend.db.refresh_sessions import create_session, delete_expired_sessions, delete_other_sessions, delete_session, get_session, rotate_session
from backend.db.seed import ADMIN_USERNAME
from backend.db.users import create_user, get_user_by_id, get_user_by_username, row_to_user, set_user_password
from backend.http.json_api import AppError, fail, ok, read_json
from backend.http.middleware import require_allowed_origin
from backend.i18n import request_lang, translate


def _set_auth_cookies(response: web.StreamResponse, settings: Settings, user: dict[str, Any], refresh_cookie_value: str) -> None:
    access_token = build_access_token(settings, user)
    response.set_cookie(
        settings.access_cookie_name,
        access_token,
        max_age=settings.access_ttl_seconds,
        httponly=True,
        samesite="Lax",
        secure=settings.secure_cookies,
        path="/",
    )
    response.set_cookie(
        settings.refresh_cookie_name,
        refresh_cookie_value,
        max_age=settings.refresh_ttl_seconds,
        httponly=True,
        samesite="Lax",
        secure=settings.secure_cookies,
        path="/api/auth",
    )
    response.set_cookie(
        settings.marker_cookie_name,
        "1",
        max_age=settings.refresh_ttl_seconds,
        httponly=False,
        samesite="Lax",
        secure=settings.secure_cookies,
        path="/",
    )


def clear_auth_cookies(response: web.StreamResponse, settings: Settings) -> None:
    response.del_cookie(settings.access_cookie_name, path="/")
    response.del_cookie(settings.refresh_cookie_name, path="/api/auth")
    response.del_cookie(settings.marker_cookie_name, path="/")


def _parse_refresh_cookie(raw_value: str | None) -> tuple[str, str] | None:
    if not raw_value or "." not in raw_value:
        return None
    session_id, raw_token = raw_value.split(".", 1)
    if not session_id or not raw_token:
        return None
    return session_id, raw_token


USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{3,32}$")
RESERVED_USERNAMES = {ADMIN_USERNAME, "root", "deltalab", "support"}
MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_LENGTH = 128


def check_new_password(username: str, password: str) -> None:
    """The same password rules for sign-up and for a password change."""
    if len(password) < MIN_PASSWORD_LENGTH:
        raise AppError(400, "weak_password", "Пароль должен быть не короче {n} символов.", n=MIN_PASSWORD_LENGTH)
    if len(password) > MAX_PASSWORD_LENGTH:
        raise AppError(400, "weak_password", "Пароль должен быть не длиннее {n} символов.", n=MAX_PASSWORD_LENGTH)
    if password.lower() == username.lower():
        raise AppError(400, "weak_password", "Пароль не должен совпадать с логином.")


async def _start_session(request: web.Request, user_row: Any) -> web.Response:
    """Create a refresh session for this user and return a response with both login cookies."""
    response = ok({"user": row_to_user(user_row)})
    await start_session_on(request, user_row, response)
    return response


async def start_session_on(request: web.Request, user_row: Any, response: web.StreamResponse) -> None:
    """Create a refresh session for this user and put the login cookies on the given response (JSON or redirect)."""
    db = request.app[DB]
    settings = request.app[SETTINGS]
    old_cookie = _parse_refresh_cookie(request.cookies.get(settings.refresh_cookie_name))
    if old_cookie is not None:
        await delete_session(db, old_cookie[0])
    # Old sessions that nobody refreshed would stay forever, so remove them on each login.
    await delete_expired_sessions(db)

    session_id, raw_token = create_refresh_token_pair()
    expires_at = (datetime.now(tz=UTC) + timedelta(seconds=settings.refresh_ttl_seconds)).isoformat(timespec="seconds")
    await create_session(db, session_id, user_row["id"], hash_refresh_token(settings, raw_token), expires_at)

    _set_auth_cookies(response, settings, row_to_user(user_row), f"{session_id}.{raw_token}")


async def login(request: web.Request) -> web.Response:
    require_allowed_origin(request)
    check_rate_limit(request, request.app[AUTH_LIMITER], "login")
    payload = await read_json(request)
    username = str(payload.get("username", "")).strip()
    password = str(payload.get("password", ""))
    if not username or not password:
        raise AppError(400, "bad_request", "Введите логин и пароль.")

    user_row = await get_user_by_username(request.app[DB], username)
    if user_row is None or not verify_password(user_row["password_hash"], password):
        raise AppError(401, "invalid_credentials", "Неверный логин или пароль.")
    return await _start_session(request, user_row)


async def register(request: web.Request) -> web.Response:
    require_allowed_origin(request)
    check_rate_limit(request, request.app[AUTH_LIMITER], "register")
    payload = await read_json(request)
    username = str(payload.get("username", "")).strip()
    password = str(payload.get("password", ""))
    if not USERNAME_PATTERN.fullmatch(username):
        raise AppError(400, "bad_username", "Логин: от 3 до 32 символов, латинские буквы, цифры, точка, дефис или _.")
    if username.lower() in RESERVED_USERNAMES:
        raise AppError(409, "username_taken", "Этот логин уже занят.")
    check_new_password(username, password)

    user_row = await create_user(request.app[DB], username, hash_password(password))
    if user_row is None:
        raise AppError(409, "username_taken", "Этот логин уже занят.")
    return await _start_session(request, user_row)


def _logged_out(request: web.Request, message: str) -> web.Response:
    """A failed refresh also removes the login cookies, so the pages stop asking for a session that is gone."""
    response = fail(401, "not_authenticated", translate(message, request_lang(request)))
    clear_auth_cookies(response, request.app[SETTINGS])
    return response


async def refresh(request: web.Request) -> web.Response:
    require_allowed_origin(request)
    settings = request.app[SETTINGS]
    parsed_cookie = _parse_refresh_cookie(request.cookies.get(settings.refresh_cookie_name))
    if parsed_cookie is None:
        return _logged_out(request, "Нужно войти.")

    session_id, raw_token = parsed_cookie
    db = request.app[DB]
    session = await get_session(db, session_id)
    if session is None:
        return _logged_out(request, "Сессия недействительна. Войдите снова.")
    if not hmac.compare_digest(session["token_hash"], hash_refresh_token(settings, raw_token)):
        await delete_session(db, session_id)
        return _logged_out(request, "Сессия недействительна. Войдите снова.")

    if datetime.fromisoformat(session["expires_at"]) <= datetime.now(tz=UTC):
        await delete_session(db, session_id)
        return _logged_out(request, "Сессия истекла. Войдите снова.")

    user_row = await get_user_by_id(db, session["user_id"])
    if user_row is None:
        await delete_session(db, session_id)
        return _logged_out(request, "Пользователь не найден.")

    _, new_raw_token = create_refresh_token_pair()
    expires_at = (datetime.now(tz=UTC) + timedelta(seconds=settings.refresh_ttl_seconds)).isoformat(timespec="seconds")
    await rotate_session(db, session_id, hash_refresh_token(settings, new_raw_token), expires_at)

    user = row_to_user(user_row)
    response = ok({"user": user})
    _set_auth_cookies(response, settings, user, f"{session_id}.{new_raw_token}")
    return response


async def logout(request: web.Request) -> web.Response:
    require_allowed_origin(request)
    settings = request.app[SETTINGS]
    parsed_cookie = _parse_refresh_cookie(request.cookies.get(settings.refresh_cookie_name))
    if parsed_cookie is not None:
        await delete_session(request.app[DB], parsed_cookie[0])
    response = ok({"logged_out": True})
    clear_auth_cookies(response, settings)
    return response


async def me(request: web.Request) -> web.Response:
    user = await require_user(request)
    db = request.app[DB]
    user_row = await get_user_by_id(db, user["id"])
    if user_row is None:
        raise AppError(401, "not_authenticated", "Пользователь не найден.")
    return ok({"user": row_to_user(user_row)})


async def change_password(request: web.Request) -> web.Response:
    """Settings page: a new password. Other browsers of this user are logged out, this one stays logged in."""
    require_allowed_origin(request)
    user = await require_user(request)
    check_rate_limit(request, request.app[AUTH_LIMITER], "password")
    payload = await read_json(request)
    current = str(payload.get("current_password", ""))
    new = str(payload.get("new_password", ""))
    db = request.app[DB]
    user_row = await get_user_by_id(db, user["id"])
    if user_row is None:
        raise AppError(401, "not_authenticated", "Пользователь не найден.")
    if user_row["username"].lower() == ADMIN_USERNAME:
        raise AppError(400, "bad_request", "Пароль аккаунта admin меняется только в секрете ADMIN_PASSWORD на tlfpaas.")
    # An account made with Google has no password yet: the first password is set without the current one.
    has_password = bool(user_row["password_hash"])
    if has_password and (not current or not verify_password(user_row["password_hash"], current)):
        raise AppError(400, "wrong_password", "Текущий пароль введён неверно.")
    check_new_password(user_row["username"], new)
    if has_password and new == current:
        raise AppError(400, "weak_password", "Новый пароль совпадает со старым.")

    await set_user_password(db, user_row["id"], hash_password(new))
    parsed_cookie = _parse_refresh_cookie(request.cookies.get(request.app[SETTINGS].refresh_cookie_name))
    await delete_other_sessions(db, user_row["id"], parsed_cookie[0] if parsed_cookie else "")
    return ok({"changed": True})


def setup_auth_routes(app: web.Application) -> None:
    app.router.add_post("/api/auth/register", register)
    app.router.add_post("/api/auth/login", login)
    app.router.add_post("/api/auth/refresh", refresh)
    app.router.add_post("/api/auth/logout", logout)
    app.router.add_post("/api/auth/me", me)
    app.router.add_post("/api/auth/change-password", change_password)
