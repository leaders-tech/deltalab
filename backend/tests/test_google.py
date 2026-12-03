"""Test login with Google: the button is off without keys, the start sends the browser to Google with a state cookie,
the callback checks the state, makes an account with a free login (never a taken one), logs in, and sends the user to
"Мои проекты". The talk with Google itself (exchange_code) is replaced by a fake here.

Edit this file when the Google login flow changes.
Copy a test pattern here when you add login with another provider.
"""

from __future__ import annotations

import base64
import json
import time
from urllib.parse import parse_qs, urlsplit

import pytest

from backend.app_keys import DB
from backend.auth import google
from backend.auth.google import read_id_token
from backend.config import Settings
from backend.main import create_app

FRONT = "http://127.0.0.1:5101"


@pytest.fixture
def google_settings(test_settings: Settings) -> Settings:
    test_settings.google_client_id = "client-123"
    test_settings.google_client_secret = "secret-456"
    return test_settings


@pytest.fixture
async def gclient(aiohttp_client, google_settings):
    return await aiohttp_client(create_app(google_settings))


@pytest.fixture
def fake_google(monkeypatch):
    """Google answers with this account: change `who` in a test to log in as someone else."""
    who = {"sub": "g-1", "email": "ivan.petrov@gmail.com"}

    async def fake_exchange(settings, code):
        assert code == "good-code"
        return dict(who)

    monkeypatch.setattr(google, "exchange_code", fake_exchange)
    return who


async def start(client) -> str:
    response = await client.get("/api/auth/google/start", allow_redirects=False)
    assert response.status == 302
    return parse_qs(urlsplit(response.headers["Location"]).query)["state"][0]


async def callback(client, state: str, code: str = "good-code"):
    return await client.get(f"/api/auth/google/callback?state={state}&code={code}", allow_redirects=False)


def id_token(claims: dict) -> str:
    body = base64.urlsafe_b64encode(json.dumps(claims).encode()).decode().rstrip("=")
    return f"header.{body}.signature"


@pytest.mark.asyncio
async def test_google_button_is_off_without_keys(client) -> None:
    payload = await (await client.post("/api/auth/providers", json={})).json()
    assert payload["data"]["google"] is False
    response = await client.get("/api/auth/google/start", allow_redirects=False)
    assert response.status == 302
    assert response.headers["Location"] == f"{FRONT}/login?google_error=off"


@pytest.mark.asyncio
async def test_start_sends_the_browser_to_google(gclient) -> None:
    payload = await (await gclient.post("/api/auth/providers", json={})).json()
    assert payload["data"]["google"] is True
    response = await gclient.get("/api/auth/google/start", allow_redirects=False)
    location = urlsplit(response.headers["Location"])
    query = parse_qs(location.query)
    assert f"{location.scheme}://{location.netloc}{location.path}" == "https://accounts.google.com/o/oauth2/v2/auth"
    assert query["client_id"] == ["client-123"]
    assert query["redirect_uri"] == [f"{FRONT}/api/auth/google/callback"]
    assert query["scope"] == ["openid email"]
    assert len(query["state"][0]) > 20


@pytest.mark.asyncio
async def test_new_google_user_gets_an_account_and_is_logged_in(gclient, fake_google) -> None:
    response = await callback(gclient, await start(gclient))
    assert response.status == 302
    assert response.headers["Location"] == f"{FRONT}/projects"
    me = await (await gclient.post("/api/auth/me", json={})).json()
    user = me["data"]["user"]
    assert user["username"] == "ivan.petrov"
    assert (user["has_google"], user["has_password"], user["is_admin"]) == (True, False, False)

    # The second time the same Google account opens the same site account.
    gclient.session.cookie_jar.clear()
    await callback(gclient, await start(gclient))
    again = await (await gclient.post("/api/auth/me", json={})).json()
    assert again["data"]["user"]["id"] == user["id"]


@pytest.mark.asyncio
async def test_google_user_never_takes_a_used_or_blocked_login(gclient, fake_google, auth_headers) -> None:
    response = await gclient.post("/api/auth/register", json={"username": "Ivan.Petrov", "password": "pass-12345"}, headers=auth_headers)
    assert response.status == 200
    gclient.session.cookie_jar.clear()
    await callback(gclient, await start(gclient))
    me = await (await gclient.post("/api/auth/me", json={})).json()
    assert me["data"]["user"]["username"] == "ivan.petrov2"

    for sub, email in (("g-2", "admin@gmail.com"), ("g-3", "dnxsqw@gmail.com"), ("g-4", "a@gmail.com")):
        fake_google.update(sub=sub, email=email)
        gclient.session.cookie_jar.clear()
        await callback(gclient, await start(gclient))
    cursor = await gclient.server.app[DB].execute("SELECT username FROM users WHERE google_sub IN ('g-2', 'g-3', 'g-4') ORDER BY google_sub")
    assert [row[0] for row in await cursor.fetchall()] == ["admin2", "dnxsqw2", "user"]


@pytest.mark.asyncio
async def test_google_user_cannot_log_in_with_an_empty_password_and_can_set_one(gclient, fake_google, auth_headers) -> None:
    await callback(gclient, await start(gclient))
    response = await gclient.post("/api/auth/change-password", json={"current_password": "", "new_password": "first-pass-1"}, headers=auth_headers)
    assert response.status == 200
    gclient.session.cookie_jar.clear()
    bad = await gclient.post("/api/auth/login", json={"username": "ivan.petrov", "password": "x"}, headers=auth_headers)
    assert bad.status == 401
    good = await gclient.post("/api/auth/login", json={"username": "ivan.petrov", "password": "first-pass-1"}, headers=auth_headers)
    assert good.status == 200
    # Now the account has a password, so a change needs the current one.
    response = await gclient.post("/api/auth/change-password", json={"current_password": "", "new_password": "second-pass-2"}, headers=auth_headers)
    assert response.status == 400


@pytest.mark.asyncio
async def test_callback_rejects_a_wrong_state_a_cancel_and_a_failed_exchange(gclient, fake_google, monkeypatch) -> None:
    await start(gclient)
    response = await callback(gclient, "forged-state")
    assert response.headers["Location"] == f"{FRONT}/login?google_error=failed"

    response = await gclient.get("/api/auth/google/callback?error=access_denied", allow_redirects=False)
    assert response.headers["Location"] == f"{FRONT}/login?google_error=cancelled"

    async def broken(settings, code):
        raise ValueError("Google said no")

    monkeypatch.setattr(google, "exchange_code", broken)
    response = await callback(gclient, await start(gclient))
    assert response.headers["Location"] == f"{FRONT}/login?google_error=failed"
    assert (await gclient.post("/api/auth/me", json={})).status == 401


def test_id_token_checks(google_settings) -> None:
    good = {"aud": "client-123", "iss": "https://accounts.google.com", "exp": int(time.time()) + 60, "sub": "g-1"}
    assert read_id_token(google_settings, id_token(good))["sub"] == "g-1"
    for broken in ({"aud": "other"}, {"iss": "https://evil.example"}, {"exp": int(time.time()) - 1}, {"sub": ""}):
        with pytest.raises(ValueError):
            read_id_token(google_settings, id_token({**good, **broken}))
