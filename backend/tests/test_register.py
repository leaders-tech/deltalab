"""Test sign-up: new accounts, username rules, password rules, and the attempt limit.

Edit this file when sign-up rules or the auth rate limit change.
Copy a test pattern here when you add another sign-up rule.
"""

from __future__ import annotations

import pytest

from backend.app_keys import AUTH_LIMITER
from backend.auth.rate_limit import RateLimiter


async def register(client, username: str, password: str, headers: dict[str, str]):
    return await client.post("/api/auth/register", json={"username": username, "password": password}, headers=headers)


@pytest.mark.asyncio
async def test_register_creates_user_and_logs_in(client, auth_headers) -> None:
    response = await register(client, "Danis", "pendulum-2026", auth_headers)
    assert response.status == 200
    payload = await response.json()
    assert payload["data"]["user"]["username"] == "Danis"
    assert payload["data"]["user"]["is_admin"] is False

    me = await client.post("/api/auth/me", json={})
    assert me.status == 200
    assert (await me.json())["data"]["user"]["username"] == "Danis"


@pytest.mark.asyncio
async def test_registered_user_can_log_in_with_any_letter_case(client, auth_headers) -> None:
    await register(client, "Danis", "pendulum-2026", auth_headers)
    await client.post("/api/auth/logout", json={}, headers=auth_headers)
    response = await client.post("/api/auth/login", json={"username": "danis", "password": "pendulum-2026"}, headers=auth_headers)
    assert response.status == 200


@pytest.mark.asyncio
async def test_register_rejects_taken_username_in_any_case(client, auth_headers) -> None:
    assert (await register(client, "student", "password-one", auth_headers)).status == 200
    response = await register(client, "STUDENT", "password-two", auth_headers)
    assert response.status == 409
    assert (await response.json())["error"]["code"] == "username_taken"


@pytest.mark.asyncio
@pytest.mark.parametrize("username", ["ab", "x" * 33, "имя", "with space", "a/b", ""])
async def test_register_rejects_bad_usernames(client, auth_headers, username) -> None:
    response = await register(client, username, "good-password", auth_headers)
    assert response.status == 400
    assert (await response.json())["error"]["code"] == "bad_username"


@pytest.mark.asyncio
@pytest.mark.parametrize("username", ["admin", "Admin", "root"])
async def test_register_rejects_reserved_usernames(client, auth_headers, username) -> None:
    response = await register(client, username, "good-password", auth_headers)
    assert response.status == 409


@pytest.mark.asyncio
@pytest.mark.parametrize("password", ["short", "1234567", "x" * 129, "student1"])
async def test_register_rejects_weak_passwords(client, auth_headers, password) -> None:
    response = await register(client, "student1", password, auth_headers)
    assert response.status == 400
    assert (await response.json())["error"]["code"] == "weak_password"


@pytest.mark.asyncio
async def test_register_rejects_foreign_origin(client) -> None:
    response = await register(client, "student", "good-password", {"Origin": "https://evil.example"})
    assert response.status == 403


@pytest.mark.asyncio
async def test_too_many_login_attempts_are_blocked(client, app, auth_headers) -> None:
    app[AUTH_LIMITER].limit = 3
    for _ in range(3):
        response = await client.post("/api/auth/login", json={"username": "nobody", "password": "wrong-pass"}, headers=auth_headers)
        assert response.status == 401
    blocked = await client.post("/api/auth/login", json={"username": "nobody", "password": "wrong-pass"}, headers=auth_headers)
    assert blocked.status == 429
    assert (await blocked.json())["error"]["code"] == "too_many_attempts"


def test_rate_limiter_window_slides() -> None:
    limiter = RateLimiter(limit=2, window_seconds=10)
    assert limiter.hit("a", now=0)
    assert limiter.hit("a", now=1)
    assert not limiter.hit("a", now=2)
    assert limiter.hit("b", now=2)
    assert limiter.hit("a", now=11.5)


@pytest.mark.asyncio
async def test_login_sets_session_marker_and_failed_refresh_clears_it(client, auth_headers) -> None:
    response = await register(client, "marker", "pendulum-2026", auth_headers)
    marker = response.cookies.get("deltalab_session")
    assert marker is not None and marker.value == "1"
    assert marker["httponly"] == ""

    broken = await client.post("/api/auth/refresh", json={}, headers=auth_headers, cookies={"deltalab_refresh": "bad.token"})
    assert broken.status == 401
    cleared = broken.cookies.get("deltalab_session")
    assert cleared is not None and cleared.value == ""


@pytest.mark.asyncio
async def test_concurrent_registration_and_session_writes_use_isolated_connections(client, auth_headers) -> None:
    """Different requests must not commit another request's unfinished RETURNING statement."""
    import asyncio

    # Concurrent sign-ups each create both a user and a refresh session.
    responses = await asyncio.gather(*(register(client, f"parallel{i}", "pendulum-2026", auth_headers) for i in range(12)))
    assert [response.status for response in responses] == [200] * 12
    usernames = {(await response.json())["data"]["user"]["username"] for response in responses}
    assert usernames == {f"parallel{i}" for i in range(12)}
