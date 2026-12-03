"""Log in with a Google account ("Войти через Google").

How it works (OAuth "authorization code" flow):
1. The button on /login or /register opens GET /api/auth/google/start. The backend remembers a random `state` in a
   short cookie and sends the browser to Google.
2. Google sends the browser back to GET /api/auth/google/callback with a `code`. The backend checks `state`, trades
   the code for the user's Google id straight with Google, finds or creates the account, sets the usual login cookies,
   and sends the browser to "Мои проекты".
A new Google user gets a login made from the email name; when it is taken, a number is added (see create_google_user).
On any problem the browser goes back to /login?google_error=<reason>, and the login page shows a message.
The button is off while GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not set.

Edit this file when the Google login flow changes.
Copy this file as a starting point when you add login with another provider.
"""

from __future__ import annotations

import base64
import hmac
import json
import logging
import time
from secrets import token_urlsafe
from typing import Any
from urllib.parse import urlencode

import aiohttp
from aiohttp import web

from backend.app_keys import AUTH_LIMITER, DB, SETTINGS
from backend.auth.rate_limit import check_rate_limit
from backend.auth.routes import RESERVED_USERNAMES, start_session_on
from backend.config import Settings
from backend.db.users import create_google_user, get_user_by_google_sub
from backend.http.json_api import AppError, ok

LOGGER = logging.getLogger("backend.auth.google")

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_ISSUERS = ("accounts.google.com", "https://accounts.google.com")
STATE_COOKIE = "deltalab_google_state"
STATE_PATH = "/api/auth/google"


def _redirect(url: str) -> web.Response:
    return web.Response(status=302, headers={"Location": url})


def _back_to(settings: Settings, path: str) -> web.Response:
    return _redirect(f"{settings.frontend_origin.rstrip('/')}{path}")


def _fail(settings: Settings, reason: str) -> web.Response:
    response = _back_to(settings, f"/login?google_error={reason}")
    response.del_cookie(STATE_COOKIE, path=STATE_PATH)
    return response


async def google_providers(request: web.Request) -> web.Response:
    """Tells the login and sign-up pages whether to show the Google button."""
    return ok({"google": request.app[SETTINGS].google_enabled})


async def google_start(request: web.Request) -> web.StreamResponse:
    settings = request.app[SETTINGS]
    if not settings.google_enabled:
        return _fail(settings, "off")
    state = token_urlsafe(24)
    query = urlencode(
        {
            "client_id": settings.google_client_id,
            "redirect_uri": settings.google_redirect_uri,
            "response_type": "code",
            "scope": "openid email",
            "state": state,
            "prompt": "select_account",
        }
    )
    response = _redirect(f"{GOOGLE_AUTH_URL}?{query}")
    # Lax: the cookie still comes back when Google sends the browser to the callback (a normal top-level link).
    response.set_cookie(STATE_COOKIE, state, max_age=10 * 60, httponly=True, samesite="Lax", secure=settings.secure_cookies, path=STATE_PATH)
    return response


async def exchange_code(settings: Settings, code: str) -> dict[str, Any]:
    """Trade the code from the callback for the user's Google id token. Tests replace this function."""
    form = {
        "code": code,
        "client_id": settings.google_client_id,
        "client_secret": settings.google_client_secret,
        "redirect_uri": settings.google_redirect_uri,
        "grant_type": "authorization_code",
    }
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=15)) as session:
        async with session.post(GOOGLE_TOKEN_URL, data=form) as response:
            payload = await response.json(content_type=None)
            if response.status != 200 or "id_token" not in payload:
                raise ValueError(f"Google token answer {response.status}: {payload.get('error', 'no id_token')}")
    return read_id_token(settings, payload["id_token"])


def read_id_token(settings: Settings, id_token: str) -> dict[str, Any]:
    """Read the id token. It came straight from Google over HTTPS, so its signature need not be checked again,
    but who it is for, who issued it, and how long it lives are checked."""
    body = id_token.split(".")[1]
    claims = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
    if claims.get("aud") != settings.google_client_id:
        raise ValueError("id token is for another client")
    if claims.get("iss") not in GOOGLE_ISSUERS:
        raise ValueError("id token is not from Google")
    if int(claims.get("exp", 0)) < time.time():
        raise ValueError("id token has expired")
    if not claims.get("sub"):
        raise ValueError("id token has no user id")
    return claims


async def google_callback(request: web.Request) -> web.StreamResponse:
    settings = request.app[SETTINGS]
    if not settings.google_enabled:
        return _fail(settings, "off")
    try:
        check_rate_limit(request, request.app[AUTH_LIMITER], "google")
    except AppError:
        return _fail(settings, "limit")
    if request.query.get("error"):
        return _fail(settings, "cancelled")
    state = request.query.get("state", "")
    saved = request.cookies.get(STATE_COOKIE, "")
    code = request.query.get("code", "")
    if not state or not saved or not code or not hmac.compare_digest(state, saved):
        return _fail(settings, "failed")
    try:
        claims = await exchange_code(settings, code)
    except Exception:
        LOGGER.exception("Google login failed while trading the code.")
        return _fail(settings, "failed")

    db = request.app[DB]
    user_row = await get_user_by_google_sub(db, str(claims["sub"]))
    if user_row is None:
        user_row = await create_google_user(db, str(claims["sub"]), str(claims.get("email", "")), RESERVED_USERNAMES)
    response = _back_to(settings, "/projects")
    response.del_cookie(STATE_COOKIE, path=STATE_PATH)
    await start_session_on(request, user_row, response)
    return response


def setup_google_routes(app: web.Application) -> None:
    app.router.add_post("/api/auth/providers", google_providers)
    app.router.add_get("/api/auth/google/start", google_start)
    app.router.add_get("/api/auth/google/callback", google_callback)
