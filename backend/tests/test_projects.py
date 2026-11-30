"""Test the lab project endpoints: create, list, open, save, rename, delete, and owner checks.

Edit this file when project endpoints or project limits change.
Copy a test pattern here when you add another project endpoint.
"""

from __future__ import annotations

import pytest

from backend.tests.conftest import login


@pytest.fixture
async def logged_in(client, create_user, auth_headers):
    await create_user("student", "student-pass")
    await login(client, "student", "student-pass", auth_headers)
    return client


async def create(client, headers, **body):
    response = await client.post("/api/projects/create", json={"template": "pendulum", **body}, headers=headers)
    return response, await response.json()


@pytest.mark.asyncio
async def test_projects_need_login(client, auth_headers) -> None:
    for path in ["list", "create", "get", "save", "rename", "delete", "copy"]:
        response = await client.post(f"/api/projects/{path}", json={}, headers=auth_headers)
        assert response.status == 401, path


@pytest.mark.asyncio
async def test_create_list_get_project(logged_in, auth_headers) -> None:
    response, payload = await create(logged_in, auth_headers, title="  Маятник   9Б ")
    assert response.status == 200
    project = payload["data"]["project"]
    assert project["title"] == "Маятник 9Б"
    assert project["template"] == "pendulum"
    assert project["template_name"] == "Математический маятник"
    assert project["state"] == {}
    assert "user_id" not in project

    listed = await (await logged_in.post("/api/projects/list", json={})).json()
    assert [p["id"] for p in listed["data"]["projects"]] == [project["id"]]
    assert listed["data"]["projects"][0]["measurement_count"] == 0
    assert "state" not in listed["data"]["projects"][0]

    got = await (await logged_in.post("/api/projects/get", json={"id": project["id"]})).json()
    assert got["data"]["project"]["title"] == "Маятник 9Б"


@pytest.mark.asyncio
async def test_create_uses_template_name_when_title_missing(logged_in, auth_headers) -> None:
    _, payload = await create(logged_in, auth_headers)
    assert payload["data"]["project"]["title"] == "Математический маятник"


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "body", [{"template": "spring"}, {"template": None}, {"template": "pendulum", "title": ""}, {"template": "pendulum", "title": "x" * 81}]
)
async def test_create_rejects_bad_input(logged_in, auth_headers, body) -> None:
    response = await logged_in.post("/api/projects/create", json=body, headers=auth_headers)
    assert response.status == 400


@pytest.mark.asyncio
async def test_save_state_and_count_measurements(logged_in, auth_headers) -> None:
    _, payload = await create(logged_in, auth_headers)
    project_id = payload["data"]["project"]["id"]
    state = {"v": 1, "measurements": [{"L_cm": 50.2, "N": 10, "t": 14.21}, {"L_cm": 70.0, "N": 10, "t": 16.8}]}
    saved = await logged_in.post("/api/projects/save", json={"id": project_id, "state": state}, headers=auth_headers)
    assert saved.status == 200

    got = await (await logged_in.post("/api/projects/get", json={"id": project_id})).json()
    assert got["data"]["project"]["state"] == state
    listed = await (await logged_in.post("/api/projects/list", json={})).json()
    assert listed["data"]["projects"][0]["measurement_count"] == 2


@pytest.mark.asyncio
@pytest.mark.parametrize("state", [None, [], "text", 5])
async def test_save_rejects_non_object_state(logged_in, auth_headers, state) -> None:
    _, payload = await create(logged_in, auth_headers)
    response = await logged_in.post("/api/projects/save", json={"id": payload["data"]["project"]["id"], "state": state}, headers=auth_headers)
    assert response.status == 400


@pytest.mark.asyncio
async def test_save_rejects_huge_state(logged_in, auth_headers) -> None:
    _, payload = await create(logged_in, auth_headers)
    huge = {"conclusion": "x" * 300_000}
    response = await logged_in.post("/api/projects/save", json={"id": payload["data"]["project"]["id"], "state": huge}, headers=auth_headers)
    assert response.status == 413


@pytest.mark.asyncio
async def test_rename_and_delete(logged_in, auth_headers) -> None:
    _, payload = await create(logged_in, auth_headers)
    project_id = payload["data"]["project"]["id"]
    renamed = await logged_in.post("/api/projects/rename", json={"id": project_id, "title": "Серия 2"}, headers=auth_headers)
    assert (await renamed.json())["data"]["title"] == "Серия 2"

    deleted = await logged_in.post("/api/projects/delete", json={"id": project_id}, headers=auth_headers)
    assert deleted.status == 200
    missing = await logged_in.post("/api/projects/get", json={"id": project_id})
    assert missing.status == 404


@pytest.mark.asyncio
async def test_other_users_cannot_touch_my_project(client, create_user, auth_headers) -> None:
    await create_user("owner", "owner-pass")
    await create_user("other", "other-pass")
    await login(client, "owner", "owner-pass", auth_headers)
    _, payload = await create(client, auth_headers)
    project_id = payload["data"]["project"]["id"]

    await client.post("/api/auth/logout", json={}, headers=auth_headers)
    await login(client, "other", "other-pass", auth_headers)
    assert (await client.post("/api/projects/get", json={"id": project_id})).status == 404
    assert (await client.post("/api/projects/copy", json={"id": project_id}, headers=auth_headers)).status == 404
    assert (await client.post("/api/projects/save", json={"id": project_id, "state": {}}, headers=auth_headers)).status == 404
    assert (await client.post("/api/projects/rename", json={"id": project_id, "title": "x"}, headers=auth_headers)).status == 404
    assert (await client.post("/api/projects/delete", json={"id": project_id}, headers=auth_headers)).status == 404
    listed = await (await client.post("/api/projects/list", json={})).json()
    assert listed["data"]["projects"] == []


@pytest.mark.asyncio
@pytest.mark.parametrize("project_id", [None, "1", 0, -3, 1.5, True])
async def test_bad_project_ids(logged_in, auth_headers, project_id) -> None:
    response = await logged_in.post("/api/projects/get", json={"id": project_id})
    assert response.status == 400


@pytest.mark.asyncio
async def test_admin_list_shows_project_counts(client, create_user, auth_headers) -> None:
    await create_user("boss", "boss-pass", True)
    await login(client, "boss", "boss-pass", auth_headers)
    await create(client, auth_headers)
    await create(client, auth_headers)
    users = (await (await client.post("/api/admin/users/list", json={})).json())["data"]["users"]
    assert users[0]["project_count"] == 2


@pytest.mark.asyncio
@pytest.mark.parametrize("state", [{}, {"v": 1, "measurements": [{"length": 42}], "extra": {"note": "данные"}}])
async def test_copy_keeps_source_and_snapshots_saved_state(logged_in, auth_headers, state) -> None:
    _, payload = await create(logged_in, auth_headers, title="Опыт")
    source_id = payload["data"]["project"]["id"]
    await logged_in.post("/api/projects/save", json={"id": source_id, "state": state}, headers=auth_headers)
    before = (await (await logged_in.post("/api/projects/get", json={"id": source_id})).json())["data"]["project"]
    response = await logged_in.post("/api/projects/copy", json={"id": source_id}, headers=auth_headers)
    copy = (await response.json())["data"]["project"]
    assert response.status == 200
    assert copy["id"] != source_id
    assert copy["template"] == "pendulum-v2"
    assert copy["title"] == "Опыт (Копия)"
    assert copy["state"] == state
    after = (await (await logged_in.post("/api/projects/get", json={"id": source_id})).json())["data"]["project"]
    assert after == before
    await logged_in.post("/api/projects/save", json={"id": copy["id"], "state": {"v": 2}}, headers=auth_headers)
    assert (await (await logged_in.post("/api/projects/get", json={"id": source_id})).json())["data"]["project"] == before


@pytest.mark.asyncio
async def test_new_v2_and_copy_errors(logged_in, auth_headers, monkeypatch) -> None:
    response, payload = await create(logged_in, auth_headers, template="pendulum-v2", title="x" * 80)
    assert response.status == 200
    assert payload["data"]["project"]["state"] == {"v": 2}
    project_id = payload["data"]["project"]["id"]
    assert (await logged_in.post("/api/projects/copy", json={"id": 999999}, headers=auth_headers)).status == 404
    assert (await logged_in.post("/api/projects/copy", json={"id": project_id}, headers={"Origin": "https://evil.example"})).status == 403
    copied = await logged_in.post("/api/projects/copy", json={"id": project_id}, headers=auth_headers)
    assert len((await copied.json())["data"]["project"]["title"]) <= 80
    monkeypatch.setattr("backend.projects.routes.MAX_PROJECTS_PER_USER", 2)
    assert (await logged_in.post("/api/projects/copy", json={"id": project_id}, headers=auth_headers)).status == 400


@pytest.mark.asyncio
async def test_copy_title_is_localized(logged_in, auth_headers) -> None:
    _, payload = await create(logged_in, auth_headers, title="Lab")
    logged_in.session.cookie_jar.update_cookies({"deltalab_lang": "en"})
    response = await logged_in.post("/api/projects/copy", json={"id": payload["data"]["project"]["id"]}, headers=auth_headers)
    assert (await response.json())["data"]["project"]["title"] == "Lab (Copy)"


@pytest.mark.asyncio
async def test_parallel_creates_respect_project_limit(logged_in, auth_headers, monkeypatch) -> None:
    import asyncio

    monkeypatch.setattr("backend.projects.routes.MAX_PROJECTS_PER_USER", 3)
    results = await asyncio.gather(*(create(logged_in, auth_headers, title=f"Project {i}") for i in range(8)))
    assert sum(response.status == 200 for response, _ in results) == 3
    assert sum(response.status == 400 for response, _ in results) == 5
    listed = await (await logged_in.post("/api/projects/list", json={})).json()
    assert len(listed["data"]["projects"]) == 3
