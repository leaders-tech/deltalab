"""Handle the JSON endpoints for a user's lab projects.

Edit this file when project endpoints, project templates, or project limits change.
Copy the route pattern here when you add another endpoint group that owns user data.
"""

from __future__ import annotations

import json
from typing import Any

from aiohttp import web

from backend.app_keys import DB
from backend.auth.access import require_user
from backend.db.projects import copy_project, count_projects, create_project, delete_project, get_project, list_projects, rename_project, save_project_state
from backend.http.json_api import AppError, ok, read_json
from backend.http.middleware import require_allowed_origin
from backend.i18n import request_lang, translate

# Lab templates a project can start from. Only the pendulum exists for now.
TEMPLATES = {"pendulum": "Математический маятник", "pendulum-v2": "Математический маятник"}
MAX_TITLE_LENGTH = 80
MAX_STATE_BYTES = 256 * 1024
MAX_PROJECTS_PER_USER = 200


def read_project_id(payload: dict[str, Any]) -> int:
    project_id = payload.get("id")
    if type(project_id) is not int or project_id <= 0:
        raise AppError(400, "bad_request", "Нужен номер проекта.")
    return project_id


def read_title(payload: dict[str, Any], default: str | None = None) -> str:
    raw = payload.get("title", default)
    if not isinstance(raw, str):
        raise AppError(400, "bad_request", "Название проекта должно быть текстом.")
    title = " ".join(raw.split())
    if not title:
        raise AppError(400, "bad_request", "Введите название проекта.")
    if len(title) > MAX_TITLE_LENGTH:
        raise AppError(400, "bad_request", "Название длиннее {n} символов.", n=MAX_TITLE_LENGTH)
    return title


def dump_state(state: Any) -> str:
    if not isinstance(state, dict):
        raise AppError(400, "bad_request", "Состояние проекта должно быть JSON-объектом.")
    text = json.dumps(state, ensure_ascii=False, separators=(",", ":"))
    if len(text.encode("utf-8")) > MAX_STATE_BYTES:
        raise AppError(413, "too_large", "Проект слишком большой. Удалите часть измерений.")
    return text


def project_for_client(project: dict[str, Any]) -> dict[str, Any]:
    data = {key: value for key, value in project.items() if key not in {"user_id", "state"}}
    data["template_name"] = TEMPLATES.get(project["template"], project["template"])
    if "state" in project:
        data["state"] = json.loads(project["state"])
    return data


async def projects_list(request: web.Request) -> web.Response:
    user = require_user(request)
    projects = await list_projects(request.app[DB], user["id"])
    return ok({"projects": [project_for_client(project) for project in projects]})


async def projects_create(request: web.Request) -> web.Response:
    require_allowed_origin(request)
    user = require_user(request)
    payload = await read_json(request)
    template = payload.get("template")
    if template not in TEMPLATES:
        raise AppError(400, "bad_request", "Такого шаблона нет.")
    title = read_title(payload, translate(TEMPLATES[template], request_lang(request)))
    db = request.app[DB]
    if await count_projects(db, user["id"]) >= MAX_PROJECTS_PER_USER:
        raise AppError(400, "too_many", "Можно создать не больше {n} проектов.", n=MAX_PROJECTS_PER_USER)
    project = await create_project(db, user["id"], title, template, '{"v":2}' if template == "pendulum-v2" else "{}")
    return ok({"project": project_for_client(project)})


async def projects_copy(request: web.Request) -> web.Response:
    require_allowed_origin(request)
    user = require_user(request)
    payload = await read_json(request)
    db = request.app[DB]
    source = await get_project(db, user["id"], read_project_id(payload))
    if source is None:
        raise AppError(404, "not_found", "Проект не найден.")
    suffix = translate("Копия", request_lang(request))
    title = f"{source['title'][: MAX_TITLE_LENGTH - len(suffix) - 3].rstrip()} ({suffix})"
    project = await copy_project(db, user["id"], source["id"], title, MAX_PROJECTS_PER_USER)
    if project is None:
        if await get_project(db, user["id"], source["id"]) is None:
            raise AppError(404, "not_found", "Проект не найден.")
        raise AppError(400, "too_many", "Можно создать не больше {n} проектов.", n=MAX_PROJECTS_PER_USER)
    return ok({"project": project_for_client(project)})


async def projects_get(request: web.Request) -> web.Response:
    user = require_user(request)
    payload = await read_json(request)
    project = await get_project(request.app[DB], user["id"], read_project_id(payload))
    if project is None:
        raise AppError(404, "not_found", "Проект не найден.")
    return ok({"project": project_for_client(project)})


async def projects_save(request: web.Request) -> web.Response:
    require_allowed_origin(request)
    user = require_user(request)
    payload = await read_json(request)
    project_id = read_project_id(payload)
    updated_at = await save_project_state(request.app[DB], user["id"], project_id, dump_state(payload.get("state")))
    if updated_at is None:
        raise AppError(404, "not_found", "Проект не найден.")
    return ok({"id": project_id, "updated_at": updated_at})


async def projects_rename(request: web.Request) -> web.Response:
    require_allowed_origin(request)
    user = require_user(request)
    payload = await read_json(request)
    project_id = read_project_id(payload)
    title = read_title(payload)
    updated_at = await rename_project(request.app[DB], user["id"], project_id, title)
    if updated_at is None:
        raise AppError(404, "not_found", "Проект не найден.")
    return ok({"id": project_id, "title": title, "updated_at": updated_at})


async def projects_delete(request: web.Request) -> web.Response:
    require_allowed_origin(request)
    user = require_user(request)
    payload = await read_json(request)
    project_id = read_project_id(payload)
    if not await delete_project(request.app[DB], user["id"], project_id):
        raise AppError(404, "not_found", "Проект не найден.")
    return ok({"deleted": True, "id": project_id})


def setup_project_routes(app: web.Application) -> None:
    app.router.add_post("/api/projects/list", projects_list)
    app.router.add_post("/api/projects/create", projects_create)
    app.router.add_post("/api/projects/get", projects_get)
    app.router.add_post("/api/projects/copy", projects_copy)
    app.router.add_post("/api/projects/save", projects_save)
    app.router.add_post("/api/projects/rename", projects_rename)
    app.router.add_post("/api/projects/delete", projects_delete)
