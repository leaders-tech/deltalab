"""Test problem reports: only logged-in users send them (with optional files); admins read, open files, download them
as a zip, and mark them as new, later or fixed; only the main admin deletes them.

Edit this file when report endpoints, attachment rules, or report limits change.
Copy a test pattern here when you add another endpoint where users write and the admin reads, or another file upload.
"""

from __future__ import annotations

import io
import stat
import zipfile

import aiohttp
import pytest

from backend.reports.archive import unique_name
from backend.reports.files import MAX_FILE_BYTES, clean_filename, detect_content_type
from backend.tests.conftest import login

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
PDF = b"%PDF-1.7\n%test\n"


def form(message: str | None = "Маятник не качается", files: list[tuple[str, bytes]] = (), **fields: str) -> aiohttp.FormData:
    # Like a browser: always multipart (even without files) and file names sent as they are.
    data = aiohttp.FormData(quote_fields=False, default_to_multipart=True)
    if message is not None:
        data.add_field("message", message)
    for key, value in fields.items():
        data.add_field(key, value)
    for filename, content in files:
        data.add_field("files", content, filename=filename, content_type="application/octet-stream")
    return data


async def send(client, headers, **kwargs):
    response = await client.post("/api/reports/create", data=form(**kwargs), headers=headers)
    return response, await response.json()


async def list_all(client, headers, **body):
    return (await (await client.post("/api/admin/reports/list", json=body, headers=headers)).json())["data"]["reports"]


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


@pytest.fixture
async def owner(client, create_user, auth_headers):
    # The main admin is the account named "admin".
    await create_user("admin", "owner-pass-123", True)
    await login(client, "admin", "owner-pass-123", auth_headers)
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
    assert payload["data"]["files"] == 0
    cursor = await db.execute("SELECT username, message, contact, page, status FROM reports WHERE id = ?", (payload["data"]["id"],))
    row = await cursor.fetchone()
    assert tuple(row) == ("student", "Маятник не качается", "@tg_user", "https://site/#lab", "new")


@pytest.mark.asyncio
async def test_json_body_is_rejected(student, auth_headers) -> None:
    response = await student.post("/api/reports/create", json={"message": "Маятник не качается"}, headers=auth_headers)
    assert response.status == 400


@pytest.mark.asyncio
@pytest.mark.parametrize("message", [None, "", "   ", "ой", "x" * 3001])
async def test_bad_message_is_rejected(student, auth_headers, message) -> None:
    response, _ = await send(student, auth_headers, message=message)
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
async def test_user_attaches_files_and_admin_opens_them(client, create_user, auth_headers) -> None:
    await create_user("student", "student-pass")
    await create_user("boss", "boss-pass-123", True)
    await login(client, "student", "student-pass", auth_headers)
    files = [("../../screen shot.png", PNG), ("отчёт.pdf", PDF), ("log.txt", "ошибка в консоли".encode())]
    response, payload = await send(client, auth_headers, files=files)
    assert response.status == 200
    assert payload["data"]["files"] == 3

    # A student cannot open files, even their own: the log belongs to the admin.
    attached = await client.get("/api/admin/reports/files/1")
    assert attached.status == 403

    await login(client, "boss", "boss-pass-123", auth_headers)
    reports = await list_all(client, auth_headers)
    listed = reports[0]["files"]
    assert [(f["filename"], f["content_type"], f["size"]) for f in listed] == [
        ("screen shot.png", "image/png", len(PNG)),
        ("отчёт.pdf", "application/pdf", len(PDF)),
        ("log.txt", "text/plain", len("ошибка в консоли".encode())),
    ]
    assert all("data" not in f for f in listed)

    png = await client.get(f"/api/admin/reports/files/{listed[0]['id']}")
    assert png.status == 200
    assert png.headers["Content-Type"] == "image/png"
    assert png.headers["X-Content-Type-Options"] == "nosniff"
    assert png.headers["Content-Security-Policy"] == "sandbox"
    assert png.headers["Content-Disposition"].startswith("inline;")
    assert await png.read() == PNG

    pdf = await client.get(f"/api/admin/reports/files/{listed[1]['id']}")
    assert "filename*=UTF-8''%D0%BE%D1%82%D1%87%D1%91%D1%82.pdf" in pdf.headers["Content-Disposition"]

    text = await client.get(f"/api/admin/reports/files/{listed[2]['id']}")
    assert text.headers["Content-Type"] == "text/plain; charset=utf-8"

    missing = await client.get("/api/admin/reports/files/999")
    assert missing.status == 404
    not_a_number = await client.get("/api/admin/reports/files/abc")
    assert not_a_number.status == 404


@pytest.mark.asyncio
async def test_guest_cannot_open_files(client) -> None:
    response = await client.get("/api/admin/reports/files/1")
    assert response.status == 401


@pytest.mark.asyncio
async def test_wrong_file_type_is_rejected(student, auth_headers, db) -> None:
    binary = b"MZ\x90\x00\x03\x00\x00\x00"
    response, payload = await send(student, auth_headers, files=[("virus.exe", binary)])
    assert response.status == 400
    assert payload["error"]["code"] == "bad_file_type"
    assert "virus.exe" in payload["error"]["message"]
    cursor = await db.execute("SELECT COUNT(*) FROM reports")
    assert (await cursor.fetchone())[0] == 0


@pytest.mark.asyncio
async def test_too_big_file_is_rejected(student, auth_headers) -> None:
    big = PNG + b"\x00" * MAX_FILE_BYTES
    response, payload = await send(student, auth_headers, files=[("big.png", big)])
    assert response.status == 413
    assert payload["error"]["code"] == "too_large"


@pytest.mark.asyncio
async def test_too_many_files_are_rejected(student, auth_headers) -> None:
    response, payload = await send(student, auth_headers, files=[(f"{i}.png", PNG) for i in range(6)])
    assert response.status == 400
    assert payload["error"]["code"] == "too_many_files"


@pytest.mark.asyncio
async def test_storage_limit(student, auth_headers, monkeypatch) -> None:
    monkeypatch.setattr("backend.reports.routes.MAX_STORED_BYTES", len(PNG) + 1)
    first, _ = await send(student, auth_headers, files=[("a.png", PNG)])
    assert first.status == 200
    second, payload = await send(student, auth_headers, files=[("b.png", PNG)])
    assert second.status == 400
    assert payload["error"]["code"] == "storage_full"
    # A report without files still goes through.
    third, _ = await send(student, auth_headers)
    assert third.status == 200


@pytest.mark.asyncio
async def test_only_admin_reads_reports(client, create_user, auth_headers) -> None:
    for path in ["list", "status", "update", "delete"]:
        response = await client.post(f"/api/admin/reports/{path}", json={}, headers=auth_headers)
        assert response.status == 401, path
    await create_user("student", "student-pass")
    await login(client, "student", "student-pass", auth_headers)
    for path in ["list", "status", "update", "delete"]:
        response = await client.post(f"/api/admin/reports/{path}", json={}, headers=auth_headers)
        assert response.status == 403, path


@pytest.mark.asyncio
async def test_later_reports_are_listed_apart_and_never_archived(owner, auth_headers) -> None:
    _, first = await send(owner, auth_headers, message="Сделать сейчас")
    _, second = await send(owner, auth_headers, message="Сделать позже", files=[("a.png", PNG)])
    first_id, second_id = first["data"]["id"], second["data"]["id"]

    marked = await owner.post("/api/admin/reports/status", json={"id": second_id, "status": "later"}, headers=auth_headers)
    assert marked.status == 200
    assert [r["id"] for r in await list_all(owner, auth_headers, status="new")] == [first_id]
    later = await list_all(owner, auth_headers, status="later")
    assert [r["id"] for r in later] == [second_id]
    assert len(later[0]["files"]) == 1
    assert [r["id"] for r in await list_all(owner, auth_headers)] == [second_id, first_id]

    refused = await owner.post("/api/admin/reports/archive", json={"ids": [first_id, second_id], "text": "x"}, headers=auth_headers)
    assert refused.status == 400
    allowed = await owner.post("/api/admin/reports/archive", json={"ids": [first_id], "text": "x"}, headers=auth_headers)
    assert allowed.status == 200

    back = await owner.post("/api/admin/reports/status", json={"id": second_id, "status": "new"}, headers=auth_headers)
    assert back.status == 200
    assert [r["id"] for r in await list_all(owner, auth_headers, status="new")] == [second_id, first_id]
    bad = await owner.post("/api/admin/reports/status", json={"id": first_id, "status": "someday"}, headers=auth_headers)
    assert bad.status == 400


@pytest.mark.asyncio
async def test_owner_lists_marks_and_deletes(owner, auth_headers, db) -> None:
    _, first = await send(owner, auth_headers, message="Первая проблема")
    _, second = await send(owner, auth_headers, message="Вторая проблема", files=[("a.png", PNG)])
    first_id, second_id = first["data"]["id"], second["data"]["id"]

    reports = await list_all(owner, auth_headers)
    assert [r["id"] for r in reports] == [second_id, first_id]
    assert reports[0]["username"] == "admin"
    assert reports[0]["status"] == "new"
    assert len(reports[0]["files"]) == 1
    assert reports[1]["files"] == []

    marked = await owner.post("/api/admin/reports/status", json={"id": first_id, "status": "done"}, headers=auth_headers)
    assert marked.status == 200
    assert [r["id"] for r in await list_all(owner, auth_headers, status="new")] == [second_id]
    assert [r["id"] for r in await list_all(owner, auth_headers, status="done")] == [first_id]

    deleted = await owner.post("/api/admin/reports/delete", json={"id": second_id}, headers=auth_headers)
    assert deleted.status == 200
    assert [r["id"] for r in await list_all(owner, auth_headers)] == [first_id]
    # The files of a deleted report are deleted too.
    cursor = await db.execute("SELECT COUNT(*) FROM report_files")
    assert (await cursor.fetchone())[0] == 0


@pytest.mark.asyncio
async def test_admin_reads_and_marks_but_cannot_delete(admin, auth_headers, db) -> None:
    _, sent = await send(admin, auth_headers, files=[("a.png", PNG)])
    report_id = sent["data"]["id"]
    reports = await list_all(admin, auth_headers)
    assert [r["id"] for r in reports] == [report_id]
    picture = await admin.get(f"/api/admin/reports/files/{reports[0]['files'][0]['id']}")
    assert picture.status == 200
    marked = await admin.post("/api/admin/reports/status", json={"id": report_id, "status": "done"}, headers=auth_headers)
    assert marked.status == 200
    deleted = await admin.post("/api/admin/reports/delete", json={"id": report_id}, headers=auth_headers)
    assert deleted.status == 403
    assert (await deleted.json())["error"]["message"] == "Это может только главный админ."
    cursor = await db.execute("SELECT COUNT(*) FROM reports")
    assert (await cursor.fetchone())[0] == 1


@pytest.mark.asyncio
async def test_admin_edits_report_text_and_contact(admin, auth_headers, db) -> None:
    """Report #25: an admin can fix or clarify a report; its files, author and status stay."""
    _, sent = await send(admin, auth_headers, message="Окна не сворачиваются", contact="@old", files=[("a.png", PNG)])
    report_id = sent["data"]["id"]
    body = {"id": report_id, "message": "  Панель лаборатории (v2) не сворачивается  ", "contact": " @new "}
    response = await admin.post("/api/admin/reports/update", json=body, headers=auth_headers)
    assert response.status == 200
    assert (await response.json())["data"] == {"id": report_id, "message": "Панель лаборатории (v2) не сворачивается", "contact": "@new"}
    [report] = await list_all(admin, auth_headers)
    assert report["message"] == "Панель лаборатории (v2) не сворачивается"
    assert report["contact"] == "@new"
    assert report["username"] == "boss"
    assert report["status"] == "new"
    assert len(report["files"]) == 1


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("body", "status", "message"),
    [
        ({"id": 1, "message": "ой"}, 400, "Опишите проблему хотя бы парой слов."),
        ({"id": 1, "message": "я" * 3001}, 400, "Сообщение длиннее 3000 символов."),
        ({"id": 1, "message": 5}, 400, "Поля репорта должны быть текстом."),
        ({"id": 1, "message": "Нормальный текст", "contact": ["x"]}, 400, "Поля репорта должны быть текстом."),
        ({"id": 999, "message": "Нормальный текст"}, 404, "Репорт не найден."),
        ({"message": "Нормальный текст"}, 400, "Нужен номер репорта."),
    ],
)
async def test_report_edit_checks_input(admin, auth_headers, body, status, message) -> None:
    await send(admin, auth_headers)
    response = await admin.post("/api/admin/reports/update", json=body, headers=auth_headers)
    assert response.status == status
    assert (await response.json())["error"]["message"] == message
    other_site = await admin.post("/api/admin/reports/update", json={"id": 1, "message": "Текст"}, headers={"Origin": "https://evil.example"})
    assert other_site.status == 403


@pytest.mark.asyncio
async def test_admin_actions_check_input(owner, auth_headers) -> None:
    bad_status = await owner.post("/api/admin/reports/list", json={"status": "weird"}, headers=auth_headers)
    assert bad_status.status == 400
    missing = await owner.post("/api/admin/reports/status", json={"id": 999, "status": "done"}, headers=auth_headers)
    assert missing.status == 404
    wrong = await owner.post("/api/admin/reports/status", json={"id": 1, "status": "maybe"}, headers=auth_headers)
    assert wrong.status == 400
    gone = await owner.post("/api/admin/reports/delete", json={"id": 999}, headers=auth_headers)
    assert gone.status == 404


@pytest.mark.parametrize(
    ("data", "expected"),
    [
        (PNG, "image/png"),
        (b"\xff\xd8\xff\xe0rest", "image/jpeg"),
        (b"GIF89a....", "image/gif"),
        (b"RIFF\x00\x00\x00\x00WEBPVP8 ", "image/webp"),
        (PDF, "application/pdf"),
        (b"\x00\x00\x00\x18ftypmp42", "video/mp4"),
        (b"\x00\x00\x00\x14ftypqt  ", "video/quicktime"),
        (b"\x1a\x45\xdf\xa3\x01", "video/webm"),
        ("просто текст".encode(), "text/plain"),
        (b"MZ\x90\x00", None),
        (b"\xff\xfe\x00bad", None),
    ],
)
def test_detect_content_type(data, expected) -> None:
    assert detect_content_type(data) == expected


def test_clean_filename() -> None:
    assert clean_filename("C:\\Users\\me\\shot.png", 1) == "shot.png"
    assert clean_filename("../../etc/passwd", 1) == "passwd"
    assert clean_filename("bad\x00\nname.txt", 1) == "badname.txt"
    assert clean_filename("", 3) == "file-3"
    long_name = clean_filename("a" * 300 + ".png", 1)
    assert len(long_name) == 120 and long_name.endswith(".png")


async def archive(client, headers, **body):
    return await client.post("/api/admin/reports/archive", json=body, headers=headers)


@pytest.mark.asyncio
async def test_admin_downloads_reports_as_zip(client, create_user, auth_headers) -> None:
    await create_user("student", "student-pass")
    await create_user("boss", "boss-pass-123", True)
    await login(client, "student", "student-pass", auth_headers)
    # Two files with the same name in one report must both end up in the zip.
    first, _ = await send(client, auth_headers, files=[("screen.png", PNG), ("screen.png", PNG + b"2"), ("log.txt", "ошибка".encode())])
    assert first.status == 200
    second, _ = await send(client, auth_headers, message="Без файлов, просто текст")
    assert second.status == 200

    # A student cannot download the archive.
    assert (await archive(client, auth_headers, ids=[1], text="x")).status == 403

    await login(client, "boss", "boss-pass-123", auth_headers)
    response = await archive(client, auth_headers, ids=[1, 2, 999], text="Репорты DeltaLab: 2")
    assert response.status == 200
    assert response.headers["Content-Type"] == "application/zip"
    assert response.headers["Content-Disposition"].startswith('attachment; filename="deltalab-reports-')
    with zipfile.ZipFile(io.BytesIO(await response.read())) as zipped:
        assert sorted(zipped.namelist()) == [
            "report-1/",
            "report-1/log.txt",
            "report-1/screen (2).png",
            "report-1/screen.png",
            "reports.md",
        ]
        assert zipped.testzip() is None
        # Normal file and folder marks, so unzip programs make ordinary readable files.
        assert zipped.getinfo("report-1/screen.png").external_attr >> 16 == stat.S_IFREG | 0o644
        assert zipped.getinfo("report-1/").is_dir()
        assert zipped.read("reports.md").decode() == "Репорты DeltaLab: 2"
        assert zipped.read("report-1/screen.png") == PNG
        assert zipped.read("report-1/screen (2).png") == PNG + b"2"
        assert zipped.read("report-1/log.txt").decode() == "ошибка"


@pytest.mark.asyncio
async def test_archive_checks_input(admin, auth_headers, monkeypatch) -> None:
    assert (await archive(admin, auth_headers, ids=[], text="x")).status == 400
    assert (await archive(admin, auth_headers, ids=["1"], text="x")).status == 400
    assert (await archive(admin, auth_headers, ids=[0], text="x")).status == 400
    assert (await archive(admin, auth_headers, ids=list(range(1, 202)), text="x")).status == 400
    assert (await archive(admin, auth_headers, ids=[1])).status == 400
    missing = await archive(admin, auth_headers, ids=[42], text="x")
    assert missing.status == 404

    response, _ = await send(admin, auth_headers, files=[("a.png", PNG)])
    assert response.status == 200
    monkeypatch.setattr("backend.reports.routes.MAX_ARCHIVE_BYTES", len(PNG) - 1)
    too_big = await archive(admin, auth_headers, ids=[1], text="x")
    assert too_big.status == 400
    assert (await too_big.json())["error"]["code"] == "too_large"


@pytest.mark.asyncio
async def test_guest_cannot_download_archive(client, auth_headers) -> None:
    assert (await archive(client, auth_headers, ids=[1], text="x")).status == 401


def test_unique_name() -> None:
    used: set[str] = set()
    assert [unique_name(name, used) for name in ["a.png", "a.png", "a.png", "README", "README", ".env", ".env"]] == [
        "a.png",
        "a (2).png",
        "a (3).png",
        "README",
        "README (2)",
        ".env",
        ".env (2)",
    ]
