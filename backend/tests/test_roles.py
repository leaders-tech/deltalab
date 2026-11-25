"""Test the three roles: a normal user, an admin, and the main admins (the admin accounts "admin" and "dnxsqw").
Only a main admin gives and takes admin rights; taking them away works at once, even with a fresh login cookie.

Edit this file when role rules or the admin user endpoints change.
Copy a test pattern here when you add another action that only the main admin may do.
"""

from __future__ import annotations

import pytest

from backend.tests.conftest import login


async def set_admin(client, headers, user_id, is_admin):
    response = await client.post("/api/admin/users/set-admin", json={"id": user_id, "is_admin": is_admin}, headers=headers)
    return response, await response.json()


async def users_by_name(client, headers):
    payload = await (await client.post("/api/admin/users/list", json={}, headers=headers)).json()
    return {user["username"]: user for user in payload["data"]["users"]}


@pytest.fixture
async def people(client, create_user, auth_headers):
    await create_user("admin", "owner-pass-123", True)
    await create_user("boss", "boss-pass-123", True)
    await create_user("student", "student-pass")
    await login(client, "admin", "owner-pass-123", auth_headers)
    return await users_by_name(client, auth_headers)


@pytest.mark.asyncio
async def test_user_list_shows_roles(client, people, auth_headers) -> None:
    assert (people["admin"]["is_admin"], people["admin"]["is_owner"]) == (True, True)
    assert (people["boss"]["is_admin"], people["boss"]["is_owner"]) == (True, False)
    assert (people["student"]["is_admin"], people["student"]["is_owner"]) == (False, False)
    me = await (await client.post("/api/auth/me", json={}, headers=auth_headers)).json()
    assert me["data"]["user"]["is_owner"] is True


@pytest.mark.asyncio
async def test_owner_gives_and_takes_admin_rights(client, people, auth_headers) -> None:
    student_id = people["student"]["id"]
    response, payload = await set_admin(client, auth_headers, student_id, True)
    assert response.status == 200
    assert payload["data"]["user"]["is_admin"] is True
    assert payload["data"]["user"]["is_owner"] is False

    # The new admin can see the user list right away.
    await login(client, "student", "student-pass", auth_headers)
    assert (await client.post("/api/admin/users/list", json={}, headers=auth_headers)).status == 200

    await login(client, "admin", "owner-pass-123", auth_headers)
    response, payload = await set_admin(client, auth_headers, student_id, False)
    assert response.status == 200
    assert payload["data"]["user"]["is_admin"] is False


@pytest.mark.asyncio
async def test_taking_rights_works_at_once(client, people, auth_headers) -> None:
    await login(client, "boss", "boss-pass-123", auth_headers)
    boss_cookies = client.session.cookie_jar.filter_cookies(client.make_url("/api/admin/users/list"))
    assert (await client.post("/api/admin/users/list", json={}, headers=auth_headers)).status == 200

    await login(client, "admin", "owner-pass-123", auth_headers)
    response, _ = await set_admin(client, auth_headers, people["boss"]["id"], False)
    assert response.status == 200

    # The old login cookie of "boss" is still valid for hours, but the admin pages are closed for it now.
    client.session.cookie_jar.clear()
    client.session.cookie_jar.update_cookies(boss_cookies)
    response = await client.post("/api/admin/users/list", json={}, headers=auth_headers)
    assert response.status == 403


@pytest.mark.asyncio
async def test_plain_admin_cannot_change_roles(client, people, auth_headers) -> None:
    await login(client, "boss", "boss-pass-123", auth_headers)
    response, payload = await set_admin(client, auth_headers, people["student"]["id"], True)
    assert response.status == 403
    assert payload["error"]["message"] == "Это может только главный админ."
    # Not even their own role.
    response, _ = await set_admin(client, auth_headers, people["boss"]["id"], False)
    assert response.status == 403


@pytest.mark.asyncio
async def test_student_cannot_change_roles(client, people, auth_headers) -> None:
    await login(client, "student", "student-pass", auth_headers)
    response, _ = await set_admin(client, auth_headers, people["student"]["id"], True)
    assert response.status == 403


@pytest.mark.asyncio
async def test_owner_role_cannot_change(client, people, auth_headers) -> None:
    response, payload = await set_admin(client, auth_headers, people["admin"]["id"], False)
    assert response.status == 400
    assert payload["error"]["message"] == "Роль главного админа изменить нельзя."
    assert (await users_by_name(client, auth_headers))["admin"]["is_admin"] is True


@pytest.mark.asyncio
@pytest.mark.parametrize("body", [{}, {"id": "2", "is_admin": True}, {"id": 2, "is_admin": 1}, {"id": 0, "is_admin": True}])
async def test_set_admin_checks_input(client, people, auth_headers, body) -> None:
    response = await client.post("/api/admin/users/set-admin", json=body, headers=auth_headers)
    assert response.status == 400


@pytest.mark.asyncio
async def test_set_admin_unknown_user(client, people, auth_headers) -> None:
    response, _ = await set_admin(client, auth_headers, 999, True)
    assert response.status == 404


@pytest.mark.asyncio
async def test_set_admin_from_other_site_is_rejected(client, people) -> None:
    response, _ = await set_admin(client, {"Origin": "https://evil.example"}, people["student"]["id"], True)
    assert response.status == 403


@pytest.mark.asyncio
async def test_dnxsqw_is_a_main_admin(client, create_user, auth_headers) -> None:
    await create_user("dnxsqw", "dnx-pass-123", True)
    await create_user("student", "student-pass")
    await login(client, "dnxsqw", "dnx-pass-123", auth_headers)
    people = await users_by_name(client, auth_headers)
    assert people["dnxsqw"]["is_owner"] is True
    response, payload = await set_admin(client, auth_headers, people["student"]["id"], True)
    assert response.status == 200
    assert payload["data"]["user"]["is_admin"] is True


@pytest.mark.asyncio
async def test_dnxsqw_role_cannot_change(client, people, create_user, auth_headers) -> None:
    await create_user("DnxSqw", "dnx-pass-123", True)
    dnx = (await users_by_name(client, auth_headers))["DnxSqw"]
    response, payload = await set_admin(client, auth_headers, dnx["id"], False)
    assert response.status == 400
    assert payload["error"]["message"] == "Роль главного админа изменить нельзя."


@pytest.mark.asyncio
async def test_owner_name_without_admin_rights_is_a_normal_user(client, people, create_user, auth_headers) -> None:
    # Someone who signs up as "dnxsqw" on an empty database does not become a main admin, and cannot be made one.
    await create_user("dnxsqw", "dnx-pass-123")
    dnx = (await users_by_name(client, auth_headers))["dnxsqw"]
    assert (dnx["is_admin"], dnx["is_owner"]) == (False, False)
    response, _ = await set_admin(client, auth_headers, dnx["id"], True)
    assert response.status == 400
