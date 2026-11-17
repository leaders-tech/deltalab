"""Handle small JSON endpoints outside auth and projects: the health check and the admin user list.

Edit this file when these endpoints change.
Copy the route pattern here when you add another endpoint group backed by backend/db code.
"""

from __future__ import annotations

from aiohttp import web

from backend.app_keys import DB
from backend.auth.access import require_admin
from backend.db.projects import count_projects_by_user
from backend.db.users import list_users
from backend.http.json_api import ok


async def health(request: web.Request) -> web.Response:
    return ok({"status": "ok"})


async def admin_users_list(request: web.Request) -> web.Response:
    require_admin(request)
    db = request.app[DB]
    users = await list_users(db)
    counts = await count_projects_by_user(db)
    for user in users:
        user["project_count"] = counts.get(user["id"], 0)
    return ok({"users": users})


def setup_api_routes(app: web.Application) -> None:
    app.router.add_get("/api/health", health)
    app.router.add_post("/api/admin/users/list", admin_users_list)
