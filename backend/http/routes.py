"""Handle small JSON endpoints outside auth, projects, and reports: the health check and the admin user list,
where the main admin gives and takes admin rights and an admin deletes accounts.

Edit this file when these endpoints or the admin role rules change.
Copy the route pattern here when you add another endpoint group backed by backend/db code.
"""

from __future__ import annotations

from aiohttp import web

from backend.app_keys import DB
from backend.auth.access import require_admin, require_owner
from backend.db.projects import count_projects_by_user
from backend.db.users import delete_user, get_user_by_id, is_owner_username, list_users, set_user_admin
from backend.http.json_api import AppError, ok, read_json
from backend.http.middleware import require_allowed_origin


async def health(request: web.Request) -> web.Response:
    return ok({"status": "ok"})


async def admin_users_list(request: web.Request) -> web.Response:
    await require_admin(request)
    db = request.app[DB]
    users = await list_users(db)
    counts = await count_projects_by_user(db)
    for user in users:
        user["project_count"] = counts.get(user["id"], 0)
    return ok({"users": users})


async def admin_users_set_admin(request: web.Request) -> web.Response:
    """Only the main admin: make a user an admin, or take admin rights away. A main admin's role never changes."""
    require_allowed_origin(request)
    await require_owner(request)
    payload = await read_json(request)
    user_id = payload.get("id")
    is_admin = payload.get("is_admin")
    if type(user_id) is not int or user_id <= 0 or type(is_admin) is not bool:
        raise AppError(400, "bad_request", "Нужны номер пользователя и новая роль.")
    db = request.app[DB]
    target = await get_user_by_id(db, user_id)
    if target is None:
        raise AppError(404, "not_found", "Пользователь не найден.")
    if is_owner_username(target["username"]):
        raise AppError(400, "bad_request", "Роль главного админа изменить нельзя.")
    user = await set_user_admin(db, user_id, is_admin)
    if user is None:
        raise AppError(404, "not_found", "Пользователь не найден.")
    return ok({"user": user})


async def admin_users_delete(request: web.Request) -> web.Response:
    """Any admin deletes an account with its projects; another admin's account only the main admin.
    Main admins and your own account cannot be deleted. Reports of the deleted user stay, without an author."""
    require_allowed_origin(request)
    me = await require_admin(request)
    payload = await read_json(request)
    user_id = payload.get("id")
    if type(user_id) is not int or user_id <= 0:
        raise AppError(400, "bad_request", "Нужен номер пользователя.")
    db = request.app[DB]
    target = await get_user_by_id(db, user_id)
    if target is None:
        raise AppError(404, "not_found", "Пользователь не найден.")
    if target["id"] == me["id"]:
        raise AppError(400, "bad_request", "Свой аккаунт удалить нельзя.")
    if is_owner_username(target["username"]):
        raise AppError(400, "bad_request", "Главного админа удалить нельзя.")
    if target["is_admin"] and not me["is_owner"]:
        raise AppError(403, "not_allowed", "Аккаунт админа может удалить только главный админ.")
    if not await delete_user(db, user_id):
        raise AppError(404, "not_found", "Пользователь не найден.")
    return ok({"deleted": True})


def setup_api_routes(app: web.Application) -> None:
    app.router.add_get("/api/health", health)
    app.router.add_post("/api/admin/users/list", admin_users_list)
    app.router.add_post("/api/admin/users/set-admin", admin_users_set_admin)
    app.router.add_post("/api/admin/users/delete", admin_users_delete)
