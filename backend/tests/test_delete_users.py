"""Test deleting accounts from the admin panel: any admin deletes a normal account with its projects, only the main
admin deletes another admin, nobody deletes a main admin or their own account, and a deleted account stops working
at once, even with a login cookie that has not expired yet.

Edit this file when the account-deletion rules change.
Copy a test pattern here when you add another admin action on users.
"""

from __future__ import annotations

import asyncio

import aiohttp
import pytest

from backend.tests.conftest import login


async def delete(client, headers, user_id):
    response = await client.post("/api/admin/users/delete", json={"id": user_id}, headers=headers)
    return response, await response.json()


async def ids(client, headers):
    payload = await (await client.post("/api/admin/users/list", json={}, headers=headers)).json()
    return {user["username"]: user["id"] for user in payload["data"]["users"]}


@pytest.fixture
async def people(client, create_user, auth_headers):
    await create_user("admin", "owner-pass-123", True)
    await create_user("boss", "boss-pass-123", True)
    await create_user("helper", "helper-pass-123", True)
    await create_user("student", "student-pass")
    await login(client, "admin", "owner-pass-123", auth_headers)
    return await ids(client, auth_headers)


@pytest.mark.asyncio
async def test_admin_deletes_a_student_with_projects_and_reports_stay(client, people, auth_headers, db) -> None:
    await login(client, "student", "student-pass", auth_headers)
    assert (await client.post("/api/projects/create", json={"template": "pendulum"}, headers=auth_headers)).status == 200
    form = aiohttp.FormData(quote_fields=False, default_to_multipart=True)
    form.add_field("message", "Кнопка не работает")
    report = await client.post("/api/reports/create", data=form, headers=auth_headers)
    assert report.status == 200

    await login(client, "boss", "boss-pass-123", auth_headers)
    response, payload = await delete(client, auth_headers, people["student"])
    assert response.status == 200
    assert payload["data"]["deleted"] is True
    assert "student" not in await ids(client, auth_headers)

    cursor = await db.execute("SELECT count(*) FROM projects")
    assert (await cursor.fetchone())[0] == 0
    cursor = await db.execute("SELECT user_id, username FROM reports")
    row = await cursor.fetchone()
    assert (row[0], row[1]) == (None, "student")


@pytest.mark.asyncio
async def test_deleted_account_stops_working_at_once(client, people, auth_headers) -> None:
    await login(client, "student", "student-pass", auth_headers)
    student_cookies = client.session.cookie_jar.filter_cookies(client.make_url("/api/auth/refresh"))
    saved = {name: morsel.value for name, morsel in student_cookies.items()}

    await login(client, "admin", "owner-pass-123", auth_headers)
    assert (await delete(client, auth_headers, people["student"]))[0].status == 200

    client.session.cookie_jar.clear()
    client.session.cookie_jar.update_cookies(saved)
    assert (await client.post("/api/projects/list", json={}, headers=auth_headers)).status == 401
    assert (await client.post("/api/auth/refresh", json={}, headers=auth_headers)).status == 401


@pytest.mark.asyncio
async def test_old_cookie_does_not_open_a_new_account_with_the_same_id(client, create_user, auth_headers) -> None:
    await create_user("admin", "owner-pass-123", True)
    await create_user("last", "last-pass-123")
    await login(client, "last", "last-pass-123", auth_headers)
    access = client.session.cookie_jar.filter_cookies(client.make_url("/api/projects/list"))["deltalab_access"].value

    await login(client, "admin", "owner-pass-123", auth_headers)
    last_id = (await ids(client, auth_headers))["last"]
    assert (await delete(client, auth_headers, last_id))[0].status == 200

    # SQLite gives the freed biggest id to the next account. The sign-up time is kept to the second, so wait a moment.
    await asyncio.sleep(1.1)
    client.session.cookie_jar.clear()
    response = await client.post("/api/auth/register", json={"username": "last", "password": "other-pass-123"}, headers=auth_headers)
    assert response.status == 200
    assert (await response.json())["data"]["user"]["id"] == last_id

    client.session.cookie_jar.clear()
    client.session.cookie_jar.update_cookies({"deltalab_access": access})
    assert (await client.post("/api/projects/list", json={}, headers=auth_headers)).status == 401


@pytest.mark.asyncio
async def test_only_main_admin_deletes_another_admin(client, people, auth_headers) -> None:
    await login(client, "boss", "boss-pass-123", auth_headers)
    response, payload = await delete(client, auth_headers, people["helper"])
    assert response.status == 403
    assert payload["error"]["message"] == "Аккаунт админа может удалить только главный админ."

    await login(client, "admin", "owner-pass-123", auth_headers)
    assert (await delete(client, auth_headers, people["helper"]))[0].status == 200


@pytest.mark.asyncio
async def test_main_admin_and_own_account_cannot_be_deleted(client, people, auth_headers) -> None:
    response, payload = await delete(client, auth_headers, people["admin"])
    assert response.status == 400
    assert payload["error"]["message"] == "Свой аккаунт удалить нельзя."

    await login(client, "boss", "boss-pass-123", auth_headers)
    response, payload = await delete(client, auth_headers, people["admin"])
    assert response.status == 400
    assert payload["error"]["message"] == "Главного админа удалить нельзя."


@pytest.mark.asyncio
async def test_student_cannot_delete_and_bad_requests(client, people, auth_headers) -> None:
    await login(client, "student", "student-pass", auth_headers)
    assert (await delete(client, auth_headers, people["boss"]))[0].status == 403

    await login(client, "admin", "owner-pass-123", auth_headers)
    assert (await delete(client, auth_headers, "1"))[0].status == 400
    assert (await delete(client, auth_headers, 9999))[0].status == 404
