"""Handle problem reports: a logged-in user sends one (with optional files) from the site,
admins read the log, open the files, download the shown reports as a zip, mark reports as fixed or "later", and edit a report's
text and contact (for example to make it clearer before copying it for Claude); only the main admin deletes reports.

Edit this file when report fields, limits, or the admin report actions change.
Copy the route pattern here when you add another endpoint group where users write and the admin reads.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any
from urllib.parse import quote

from aiohttp import BodyPartReader, web

from backend.app_keys import DB, REPORT_LIMITER
from backend.auth.access import require_admin, require_owner, require_user
from backend.db.reports import (
    create_report,
    delete_report,
    get_report_file,
    get_reports_with_file_data,
    list_reports,
    set_report_status,
    total_report_file_bytes,
    update_report_text,
)
from backend.http.json_api import AppError, ok, read_json
from backend.http.middleware import require_allowed_origin
from backend.reports.archive import build_reports_zip
from backend.reports.files import (
    INLINE_TYPES,
    MAX_FILE_BYTES,
    MAX_FILES,
    MAX_STORED_BYTES,
    MAX_TOTAL_BYTES,
    clean_filename,
    detect_content_type,
    size_mb,
)

MIN_MESSAGE_LENGTH = 5
MAX_MESSAGE_LENGTH = 3000
MAX_CONTACT_LENGTH = 120
MAX_PAGE_LENGTH = 500
MAX_USER_AGENT_LENGTH = 300
MAX_TEXT_FIELD_BYTES = 16 * 1024
STATUSES = {"new", "later", "done"}
MAX_ARCHIVE_REPORTS = 200
MAX_ARCHIVE_TEXT_LENGTH = 500_000
# The zip is built in memory, so it has a ceiling. 10 reports with the most files each still fit.
MAX_ARCHIVE_BYTES = 100 * 1024 * 1024
TEXT_FIELDS = {"message", "contact", "page"}


def read_report_id(payload: dict[str, Any]) -> int:
    report_id = payload.get("id")
    if type(report_id) is not int or report_id <= 0:
        raise AppError(400, "bad_request", "Нужен номер репорта.")
    return report_id


async def read_part(part: BodyPartReader, limit: int, too_big: AppError) -> bytes:
    """Read one form part in chunks and stop as soon as it grows past `limit`."""
    data = bytearray()
    while chunk := await part.read_chunk():
        data.extend(chunk)
        if len(data) > limit:
            raise too_big
    return bytes(data)


async def read_report_form(request: web.Request) -> tuple[dict[str, str], list[dict[str, Any]]]:
    """Read the multipart form: text fields and up to MAX_FILES files named "files"."""
    if request.content_type != "multipart/form-data":
        raise AppError(400, "bad_request", "Ожидалась форма с полями репорта.")
    if request.content_length is not None and request.content_length > MAX_TOTAL_BYTES + MAX_TEXT_FIELD_BYTES * 4:
        raise AppError(413, "too_large", "Файлы вместе больше {mb} МБ.", mb=size_mb(MAX_TOTAL_BYTES))
    fields: dict[str, str] = {}
    files: list[dict[str, Any]] = []
    total = 0
    reader = await request.multipart()
    while (part := await reader.next()) is not None:
        if not isinstance(part, BodyPartReader):
            raise AppError(400, "bad_request", "Некорректная форма.")
        if part.name == "files" and part.filename is not None:
            if len(files) >= MAX_FILES:
                raise AppError(400, "too_many_files", "Можно прикрепить не больше {n} файлов.", n=MAX_FILES)
            too_big = AppError(413, "too_large", "Файл больше {mb} МБ.", mb=size_mb(MAX_FILE_BYTES))
            data = await read_part(part, MAX_FILE_BYTES, too_big)
            if not data:
                continue
            total += len(data)
            if total > MAX_TOTAL_BYTES:
                raise AppError(413, "too_large", "Файлы вместе больше {mb} МБ.", mb=size_mb(MAX_TOTAL_BYTES))
            filename = clean_filename(part.filename, len(files) + 1)
            content_type = detect_content_type(data)
            if content_type is None:
                raise AppError(
                    400,
                    "bad_file_type",
                    "Файл «{name}» нельзя прикрепить. Можно картинки, PDF, видео (MP4, WebM, MOV) и текстовые файлы.",
                    name=filename,
                )
            files.append({"filename": filename, "content_type": content_type, "data": data})
        elif part.name in TEXT_FIELDS:
            raw = await read_part(part, MAX_TEXT_FIELD_BYTES, AppError(413, "too_large", "Сообщение слишком длинное."))
            try:
                fields[part.name] = raw.decode("utf-8")
            except UnicodeDecodeError:
                raise AppError(400, "bad_request", "Поля репорта должны быть текстом.") from None
        else:
            await part.release()
    return fields, files


async def reports_create(request: web.Request) -> web.Response:
    require_allowed_origin(request)
    # Only registered users may send reports, so every report has an author and the log is hard to spam.
    user = await require_user(request)
    fields, files = await read_report_form(request)
    message = fields.get("message", "").strip()
    if len(message) < MIN_MESSAGE_LENGTH:
        raise AppError(400, "bad_request", "Опишите проблему хотя бы парой слов.")
    if len(message) > MAX_MESSAGE_LENGTH:
        raise AppError(400, "bad_request", "Сообщение длиннее {n} символов.", n=MAX_MESSAGE_LENGTH)
    db = request.app[DB]
    if files and await total_report_file_bytes(db) + sum(len(file["data"]) for file in files) > MAX_STORED_BYTES:
        raise AppError(400, "storage_full", "Место для файлов закончилось. Отправьте сообщение без файлов.")
    if not request.app[REPORT_LIMITER].hit(f"report:{user['id']}"):
        raise AppError(429, "too_many_attempts", "Слишком много сообщений. Подождите несколько минут и попробуйте снова.")
    report = await create_report(
        db,
        user["id"],
        user["username"],
        message,
        fields.get("contact", "").strip()[:MAX_CONTACT_LENGTH],
        fields.get("page", "").strip()[:MAX_PAGE_LENGTH],
        request.headers.get("User-Agent", "")[:MAX_USER_AGENT_LENGTH],
        files,
    )
    return ok({"id": report["id"], "files": len(files)})


async def admin_reports_list(request: web.Request) -> web.Response:
    await require_admin(request)
    payload = await read_json(request)
    status = payload.get("status")
    if status is not None and status not in STATUSES:
        raise AppError(400, "bad_request", "Неизвестный статус.")
    return ok({"reports": await list_reports(request.app[DB], status)})


async def admin_report_file(request: web.Request) -> web.StreamResponse:
    """GET /api/admin/reports/files/<id>: the bytes of one attached file, so <img src> and links work."""
    await require_admin(request)
    try:
        file_id = int(request.match_info["file_id"])
    except ValueError:
        raise AppError(404, "not_found", "Файл не найден.") from None
    file = await get_report_file(request.app[DB], file_id)
    if file is None:
        raise AppError(404, "not_found", "Файл не найден.")
    disposition = "inline" if file["content_type"] in INLINE_TYPES else "attachment"
    content_type = file["content_type"] + ("; charset=utf-8" if file["content_type"] == "text/plain" else "")
    return web.Response(
        body=file["data"],
        headers={
            "Content-Type": content_type,
            "Content-Disposition": f"{disposition}; filename*=UTF-8''{quote(file['filename'])}",
            "X-Content-Type-Options": "nosniff",
            # Even if a file is opened directly, it cannot run scripts on our site.
            "Content-Security-Policy": "sandbox",
            "Cache-Control": "private, max-age=3600",
        },
    )


async def admin_reports_archive(request: web.Request) -> web.Response:
    """POST {"ids": [...], "text": "..."} -> a zip with the copied Markdown (reports.md) and the files of those reports."""
    await require_admin(request)
    payload = await read_json(request)
    ids = payload.get("ids")
    if not isinstance(ids, list) or not ids or len(ids) > MAX_ARCHIVE_REPORTS or any(type(report_id) is not int or report_id <= 0 for report_id in ids):
        raise AppError(400, "bad_request", "Нужен список номеров репортов (от 1 до {n}).", n=MAX_ARCHIVE_REPORTS)
    text = payload.get("text")
    if not isinstance(text, str) or len(text) > MAX_ARCHIVE_TEXT_LENGTH:
        raise AppError(400, "bad_request", "Нужен текст репортов.")
    reports = await get_reports_with_file_data(request.app[DB], sorted(set(ids)))
    if not reports:
        raise AppError(404, "not_found", "Репорты не найдены.")
    # Reports marked "later" are only a to-do list for the owner: they are never handed to Claude.
    if any(report["status"] == "later" for report in reports):
        raise AppError(400, "bad_request", "Репорты со статусом «позже» не отправляются Claude.")
    if sum(file["size"] for report in reports for file in report["files"]) > MAX_ARCHIVE_BYTES:
        raise AppError(400, "too_large", "Файлов слишком много для одного архива. Отметьте часть репортов исправленными.")
    filename = f"deltalab-reports-{datetime.now(UTC):%Y-%m-%d}.zip"
    return web.Response(
        body=build_reports_zip(text, reports),
        headers={
            "Content-Type": "application/zip",
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )


async def admin_reports_status(request: web.Request) -> web.Response:
    require_allowed_origin(request)
    await require_admin(request)
    payload = await read_json(request)
    report_id = read_report_id(payload)
    status = payload.get("status")
    if status not in STATUSES:
        raise AppError(400, "bad_request", "Неизвестный статус.")
    if not await set_report_status(request.app[DB], report_id, status):
        raise AppError(404, "not_found", "Репорт не найден.")
    return ok({"id": report_id, "status": status})


def read_message(value: Any) -> str:
    """The report text from a JSON field, checked like a new report."""
    if not isinstance(value, str):
        raise AppError(400, "bad_request", "Поля репорта должны быть текстом.")
    message = value.strip()
    if len(message) < MIN_MESSAGE_LENGTH:
        raise AppError(400, "bad_request", "Опишите проблему хотя бы парой слов.")
    if len(message) > MAX_MESSAGE_LENGTH:
        raise AppError(400, "bad_request", "Сообщение длиннее {n} символов.", n=MAX_MESSAGE_LENGTH)
    return message


async def admin_reports_update(request: web.Request) -> web.Response:
    require_allowed_origin(request)
    await require_admin(request)
    payload = await read_json(request)
    report_id = read_report_id(payload)
    message = read_message(payload.get("message"))
    contact = payload.get("contact", "")
    if not isinstance(contact, str):
        raise AppError(400, "bad_request", "Поля репорта должны быть текстом.")
    contact = contact.strip()[:MAX_CONTACT_LENGTH]
    if not await update_report_text(request.app[DB], report_id, message, contact):
        raise AppError(404, "not_found", "Репорт не найден.")
    return ok({"id": report_id, "message": message, "contact": contact})


async def admin_reports_delete(request: web.Request) -> web.Response:
    require_allowed_origin(request)
    # Only the main admin deletes; other admins can read and mark reports.
    await require_owner(request)
    payload = await read_json(request)
    report_id = read_report_id(payload)
    if not await delete_report(request.app[DB], report_id):
        raise AppError(404, "not_found", "Репорт не найден.")
    return ok({"deleted": True, "id": report_id})


def setup_report_routes(app: web.Application) -> None:
    app.router.add_post("/api/reports/create", reports_create)
    app.router.add_post("/api/admin/reports/list", admin_reports_list)
    app.router.add_get("/api/admin/reports/files/{file_id}", admin_report_file)
    app.router.add_post("/api/admin/reports/archive", admin_reports_archive)
    app.router.add_post("/api/admin/reports/status", admin_reports_status)
    app.router.add_post("/api/admin/reports/update", admin_reports_update)
    app.router.add_post("/api/admin/reports/delete", admin_reports_delete)
