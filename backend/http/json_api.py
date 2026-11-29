"""Build the shared JSON API response shape and read JSON request bodies.

Edit this file when the common success or error envelope changes.
Copy the helper style here when you add another small shared HTTP utility.
"""

from __future__ import annotations

import json
from typing import Any

from aiohttp import web


class AppError(Exception):
    """`message` is the Russian text from backend/i18n.py; `params` fill its `{name}` parts after translating."""

    def __init__(self, status: int, code: str, message: str, **params: Any) -> None:
        self.status = status
        self.code = code
        self.template = message
        self.params = params
        self.message = message.format(**params) if params else message
        super().__init__(self.message)


def ok(data: Any, status: int = 200) -> web.Response:
    return web.json_response({"ok": True, "data": data}, status=status)


def fail(status: int, code: str, message: str) -> web.Response:
    return web.json_response({"ok": False, "error": {"code": code, "message": message}}, status=status)


async def read_json(request: web.Request) -> dict[str, Any]:
    if request.content_type != "application/json":
        raise AppError(400, "bad_request", "Ожидался JSON.")
    try:
        data = await request.json()
    except json.JSONDecodeError, UnicodeDecodeError:
        raise AppError(400, "bad_request", "Некорректный JSON.") from None
    if not isinstance(data, dict):
        raise AppError(400, "bad_request", "Ожидался JSON-объект.")
    return data
