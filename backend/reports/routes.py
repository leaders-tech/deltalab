"""Handle problem reports: a logged-in user sends one from the site, the admin reads the log and marks reports as fixed.

Edit this file when report fields, limits, or the admin report actions change.
Copy the route pattern here when you add another endpoint group where users write and the admin reads.
"""

from __future__ import annotations

from typing import Any

from aiohttp import web

from backend.app_keys import DB, REPORT_LIMITER
from backend.auth.access import require_admin, require_user
from backend.db.reports import create_report, delete_report, list_reports, set_report_status
from backend.http.json_api import AppError, ok, read_json
from backend.http.middleware import require_allowed_origin

MIN_MESSAGE_LENGTH = 5
MAX_MESSAGE_LENGTH = 3000
MAX_CONTACT_LENGTH = 120
MAX_PAGE_LENGTH = 500
MAX_USER_AGENT_LENGTH = 300
STATUSES = {"new", "done"}


def read_text(payload: dict[str, Any], key: str, limit: int) -> str:
    raw = payload.get(key, "")
    if raw is None:
        return ""
    if not isinstance(raw, str):
        raise AppError(400, "bad_request", "Поля репорта должны быть текстом.")
    return raw.strip()[:limit]


def read_report_id(payload: dict[str, Any]) -> int:
    report_id = payload.get("id")
    if type(report_id) is not int or report_id <= 0:
        raise AppError(400, "bad_request", "Нужен номер репорта.")
    return report_id


async def reports_create(request: web.Request) -> web.Response:
    require_allowed_origin(request)
    # Only registered users may send reports, so every report has an author and the log is hard to spam.
    user = require_user(request)
    payload = await read_json(request)
    message = payload.get("message")
    if not isinstance(message, str) or len(message.strip()) < MIN_MESSAGE_LENGTH:
        raise AppError(400, "bad_request", "Опишите проблему хотя бы парой слов.")
    message = message.strip()
    if len(message) > MAX_MESSAGE_LENGTH:
        raise AppError(400, "bad_request", f"Сообщение длиннее {MAX_MESSAGE_LENGTH} символов.")
    if not request.app[REPORT_LIMITER].hit(f"report:{user['id']}"):
        raise AppError(429, "too_many_attempts", "Слишком много сообщений. Подождите несколько минут и попробуйте снова.")
    report = await create_report(
        request.app[DB],
        user["id"],
        user["username"],
        message,
        read_text(payload, "contact", MAX_CONTACT_LENGTH),
        read_text(payload, "page", MAX_PAGE_LENGTH),
        request.headers.get("User-Agent", "")[:MAX_USER_AGENT_LENGTH],
    )
    return ok({"id": report["id"]})


async def admin_reports_list(request: web.Request) -> web.Response:
    require_admin(request)
    payload = await read_json(request)
    status = payload.get("status")
    if status is not None and status not in STATUSES:
        raise AppError(400, "bad_request", "Неизвестный статус.")
    return ok({"reports": await list_reports(request.app[DB], status)})


async def admin_reports_status(request: web.Request) -> web.Response:
    require_allowed_origin(request)
    require_admin(request)
    payload = await read_json(request)
    report_id = read_report_id(payload)
    status = payload.get("status")
    if status not in STATUSES:
        raise AppError(400, "bad_request", "Неизвестный статус.")
    if not await set_report_status(request.app[DB], report_id, status):
        raise AppError(404, "not_found", "Репорт не найден.")
    return ok({"id": report_id, "status": status})


async def admin_reports_delete(request: web.Request) -> web.Response:
    require_allowed_origin(request)
    require_admin(request)
    payload = await read_json(request)
    report_id = read_report_id(payload)
    if not await delete_report(request.app[DB], report_id):
        raise AppError(404, "not_found", "Репорт не найден.")
    return ok({"deleted": True, "id": report_id})


def setup_report_routes(app: web.Application) -> None:
    app.router.add_post("/api/reports/create", reports_create)
    app.router.add_post("/api/admin/reports/list", admin_reports_list)
    app.router.add_post("/api/admin/reports/status", admin_reports_status)
    app.router.add_post("/api/admin/reports/delete", admin_reports_delete)
