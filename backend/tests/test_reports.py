"""Test problem reports: only logged-in users send them, only the admin reads, marks, and deletes them.

Edit this file when report endpoints or report limits change.
Copy a test pattern here when you add another endpoint where users write and the admin reads.
"""

from __future__ import annotations

import pytest

from backend.tests.conftest import login


async def send(client, headers, **body):
    response = await client.post("/api/reports/create", json={"message": "Маятник не качается", **body}, headers=headers)
    return response, await response.json()


@pytest.fixture
async def student(client, create_user, auth_headers):
    await create_user("student", "student-pass")
    await login(client, "student", "student-pass", auth_headers)
    return client


@pytest.fixture
async def admin(client, create_user, auth_headers):
    await create_user("boss", "boss-pass-123", True)
    await login(client, "boss", "boss-pass-123", auth_headers)
    return client


@pytest.mark.asyncio
async def test_guest_cannot_send_report(client, auth_headers, db) -> None:
    response, payload = await send(client, auth_headers)
    assert response.status == 401
    assert payload["error"]["code"] == "not_authenticated"
    cursor = await db.execute("SELECT COUNT(*) FROM reports")
    assert (await cursor.fetchone())[0] == 0


@pytest.mark.asyncio
async def test_user_sends_report(student, auth_headers, db) -> None:
    response, payload = await send(student, auth_headers, contact=" @tg_user ", page="https://site/#lab")
    assert response.status == 200
    cursor = await db.execute("SELECT username, message, contact, page, status FROM reports WHERE id = ?", (payload["data"]["id"],))
    row = await cursor.fetchone()
    assert tuple(row) == ("student", "Маятник не качается", "@tg_user", "https://site/#lab", "new")


@pytest.mark.asyncio
@pytest.mark.parametrize("message", ["", "   ", "ой", None, 42, "x" * 3001])
async def test_bad_message_is_rejected(student, auth_headers, message) -> None:
    response = await student.post("/api/reports/create", json={"message": message}, headers=auth_headers)
    assert response.status == 400


@pytest.mark.asyncio
async def test_report_from_other_site_is_rejected(student) -> None:
    response, _ = await send(student, {"Origin": "https://evil.example"})
    assert response.status == 403


@pytest.mark.asyncio
async def test_reports_are_rate_limited(student, auth_headers) -> None:
    for _ in range(10):
        response, _ = await send(student, auth_headers)
        assert response.status == 200
    response, payload = await send(student, auth_headers)
    assert response.status == 429
    assert payload["error"]["code"] == "too_many_attempts"


@pytest.mark.asyncio
async def test_only_admin_reads_reports(client, create_user, auth_headers) -> None:
    for path in ["list", "status", "delete"]:
        response = await client.post(f"/api/admin/reports/{path}", json={}, headers=auth_headers)
        assert response.status == 401, path
    await create_user("student", "student-pass")
    await login(client, "student", "student-pass", auth_headers)
    for path in ["list", "status", "delete"]:
        response = await client.post(f"/api/admin/reports/{path}", json={}, headers=auth_headers)
        assert response.status == 403, path


@pytest.mark.asyncio
async def test_admin_lists_marks_and_deletes(admin, auth_headers) -> None:
    _, first = await send(admin, auth_headers, message="Первая проблема")
    _, second = await send(admin, auth_headers, message="Вторая проблема")
    first_id, second_id = first["data"]["id"], second["data"]["id"]

    listed = await (await admin.post("/api/admin/reports/list", json={}, headers=auth_headers)).json()
    reports = listed["data"]["reports"]
    assert [r["id"] for r in reports] == [second_id, first_id]
    assert reports[0]["username"] == "boss"
    assert reports[0]["status"] == "new"

    marked = await admin.post("/api/admin/reports/status", json={"id": first_id, "status": "done"}, headers=auth_headers)
    assert marked.status == 200
    new_only = await (await admin.post("/api/admin/reports/list", json={"status": "new"}, headers=auth_headers)).json()
    assert [r["id"] for r in new_only["data"]["reports"]] == [second_id]
    done_only = await (await admin.post("/api/admin/reports/list", json={"status": "done"}, headers=auth_headers)).json()
    assert [r["id"] for r in done_only["data"]["reports"]] == [first_id]

    deleted = await admin.post("/api/admin/reports/delete", json={"id": second_id}, headers=auth_headers)
    assert deleted.status == 200
    everything = await (await admin.post("/api/admin/reports/list", json={}, headers=auth_headers)).json()
    assert [r["id"] for r in everything["data"]["reports"]] == [first_id]


@pytest.mark.asyncio
async def test_admin_actions_check_input(admin, auth_headers) -> None:
    bad_status = await admin.post("/api/admin/reports/list", json={"status": "weird"}, headers=auth_headers)
    assert bad_status.status == 400
    missing = await admin.post("/api/admin/reports/status", json={"id": 999, "status": "done"}, headers=auth_headers)
    assert missing.status == 404
    wrong = await admin.post("/api/admin/reports/status", json={"id": 1, "status": "maybe"}, headers=auth_headers)
    assert wrong.status == 400
    gone = await admin.post("/api/admin/reports/delete", json={"id": 999}, headers=auth_headers)
    assert gone.status == 404
