"""Test the password change on the settings page: the checks, the new password working, and other browsers logged out.

Edit this file when the password change rules change.
Copy a test pattern here when you add another settings action.
"""

from __future__ import annotations

import pytest

from backend.db.refresh_sessions import count_sessions
from backend.tests.conftest import login


async def change(client, headers, current: str, new: str):
    response = await client.post("/api/auth/change-password", json={"current_password": current, "new_password": new}, headers=headers)
    return response, await response.json()


@pytest.mark.asyncio
async def test_change_password_works(client, create_user, auth_headers) -> None:
    await create_user("student", "old-pass-123")
    await login(client, "student", "old-pass-123", auth_headers)
    response, payload = await change(client, auth_headers, "old-pass-123", "new-pass-456")
    assert response.status == 200
    assert payload["data"]["changed"] is True
    # This browser stays logged in.
    assert (await client.post("/api/auth/me", json={})).status == 200

    await client.post("/api/auth/logout", json={}, headers=auth_headers)
    old = await client.post("/api/auth/login", json={"username": "student", "password": "old-pass-123"}, headers=auth_headers)
    assert old.status == 401
    await login(client, "student", "new-pass-456", auth_headers)


@pytest.mark.asyncio
async def test_change_password_logs_out_other_browsers(client, create_user, auth_headers, db) -> None:
    await create_user("student", "old-pass-123")
    await login(client, "student", "old-pass-123", auth_headers)
    # A second login from "another browser": the first refresh session stays in the table.
    client.session.cookie_jar.clear()
    await login(client, "student", "old-pass-123", auth_headers)
    assert await count_sessions(db) == 2
    response, _ = await change(client, auth_headers, "old-pass-123", "new-pass-456")
    assert response.status == 200
    assert await count_sessions(db) == 1
    assert (await client.post("/api/auth/refresh", json={}, headers=auth_headers)).status == 200


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("current", "new", "message"),
    [
        ("wrong-pass", "new-pass-456", "Текущий пароль введён неверно."),
        ("", "new-pass-456", "Текущий пароль введён неверно."),
        ("old-pass-123", "short", "Пароль должен быть не короче 8 символов."),
        ("old-pass-123", "Student", "Пароль должен быть не короче 8 символов."),
        ("old-pass-123", "old-pass-123", "Новый пароль совпадает со старым."),
    ],
)
async def test_change_password_checks(client, create_user, auth_headers, current, new, message) -> None:
    await create_user("student", "old-pass-123")
    await login(client, "student", "old-pass-123", auth_headers)
    response, payload = await change(client, auth_headers, current, new)
    assert response.status == 400
    assert payload["error"]["message"] == message


@pytest.mark.asyncio
async def test_password_same_as_login_is_rejected(client, create_user, auth_headers) -> None:
    await create_user("student-long", "old-pass-123")
    await login(client, "student-long", "old-pass-123", auth_headers)
    response, payload = await change(client, auth_headers, "old-pass-123", "STUDENT-LONG")
    assert response.status == 400
    assert payload["error"]["message"] == "Пароль не должен совпадать с логином."


@pytest.mark.asyncio
async def test_admin_password_comes_only_from_the_secret(client, create_user, auth_headers) -> None:
    await create_user("admin", "owner-pass-123", True)
    await login(client, "admin", "owner-pass-123", auth_headers)
    response, payload = await change(client, auth_headers, "owner-pass-123", "new-pass-456")
    assert response.status == 400
    assert "ADMIN_PASSWORD" in payload["error"]["message"]


@pytest.mark.asyncio
async def test_change_password_needs_login(client, auth_headers) -> None:
    response, _ = await change(client, auth_headers, "a", "b")
    assert response.status == 401


@pytest.mark.asyncio
async def test_change_password_from_other_site_is_rejected(client, create_user, auth_headers) -> None:
    await create_user("student", "old-pass-123")
    await login(client, "student", "old-pass-123", auth_headers)
    response, _ = await change(client, {"Origin": "https://evil.example"}, "old-pass-123", "new-pass-456")
    assert response.status == 403
