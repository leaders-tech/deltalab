"""Test that server error messages follow the site language from the `deltalab_lang` cookie.

Edit this file when the backend translation rules or the message list change.
Copy a test pattern here when you add another translated backend message.
"""

from __future__ import annotations

import ast
import re
from pathlib import Path

import pytest

from backend.i18n import LANGS, MESSAGES, translate
from backend.tests.conftest import login

BACKEND = Path(__file__).resolve().parents[1]
CYRILLIC = re.compile(r"[А-Яа-яЁё]")
PLACEHOLDER = re.compile(r"\{(\w+)\}")


def russian_texts_in_code() -> set[str]:
    texts: set[str] = set()
    for path in BACKEND.rglob("*.py"):
        if "tests" in path.parts or path.name == "i18n.py":
            continue
        tree = ast.parse(path.read_text(encoding="utf-8"))
        docstrings = {
            id(node.body[0].value)
            for node in ast.walk(tree)
            if isinstance(node, (ast.Module, ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)) and node.body and isinstance(node.body[0], ast.Expr)
        }
        for node in ast.walk(tree):
            is_text = isinstance(node, ast.Constant) and isinstance(node.value, str) and id(node) not in docstrings
            if is_text and CYRILLIC.search(node.value):
                texts.add(node.value)
            if isinstance(node, ast.JoinedStr) and CYRILLIC.search(ast.unparse(node)):
                texts.add("f-string: " + ast.unparse(node))
    return texts


def test_every_russian_text_in_code_has_translations() -> None:
    missing = sorted(text for text in russian_texts_in_code() if text not in MESSAGES)
    assert missing == []


@pytest.mark.parametrize("text", sorted(MESSAGES))
def test_translations_are_complete(text: str) -> None:
    for lang in LANGS[1:]:
        translated = MESSAGES[text][lang]
        assert translated.strip()
        assert set(PLACEHOLDER.findall(translated)) == set(PLACEHOLDER.findall(text))
        if lang in {"en", "de"}:
            assert not CYRILLIC.search(translated)


def test_translate_fills_params_and_falls_back() -> None:
    assert translate("Название длиннее {n} символов.", "de", n=80) == "Der Name ist länger als 80 Zeichen."
    assert translate("Название длиннее {n} символов.", "ru", n=80) == "Название длиннее 80 символов."
    assert translate("Неизвестный текст.", "en") == "Неизвестный текст."
    # Braces inside a param stay as they are.
    assert "{x}" in translate("Файл «{name}» нельзя прикрепить. Можно картинки, PDF, видео (MP4, WebM, MOV) и текстовые файлы.", "en", name="{x}")


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("lang", "message"),
    [
        (None, "Неверный логин или пароль."),
        ("ru", "Неверный логин или пароль."),
        ("en", "Wrong username or password."),
        ("kk", "Логин немесе құпиясөз қате."),
        ("tt", "Логин яки серсүз дөрес түгел."),
        ("de", "Benutzername oder Passwort ist falsch."),
        ("xx", "Неверный логин или пароль."),
    ],
)
async def test_error_follows_language_cookie(client, auth_headers, lang, message) -> None:
    headers = dict(auth_headers)
    if lang is not None:
        headers["Cookie"] = f"deltalab_lang={lang}"
    response = await client.post("/api/auth/login", json={"username": "nobody", "password": "wrong-pass"}, headers=headers)
    assert response.status == 401
    assert (await response.json())["error"]["message"] == message


@pytest.mark.asyncio
async def test_message_with_number_and_logged_out_refresh(client, create_user, auth_headers) -> None:
    await create_user("student", "old-pass-123")
    await login(client, "student", "old-pass-123", auth_headers)
    client.session.cookie_jar.update_cookies({"deltalab_lang": "en"})
    response = await client.post("/api/auth/change-password", json={"current_password": "old-pass-123", "new_password": "short"}, headers=auth_headers)
    assert (await response.json())["error"]["message"] == "The password must be at least 8 characters long."

    client.session.cookie_jar.clear()
    client.session.cookie_jar.update_cookies({"deltalab_lang": "tt"})
    refreshed = await client.post("/api/auth/refresh", json={}, headers=auth_headers)
    assert refreshed.status == 401
    assert (await refreshed.json())["error"]["message"] == "Керергә кирәк."


@pytest.mark.asyncio
async def test_unknown_route_is_translated(client) -> None:
    response = await client.post("/api/no-such-route", json={}, headers={"Cookie": "deltalab_lang=de"})
    assert response.status == 404
    assert (await response.json())["error"]["message"] == "Die Anfrage ist fehlgeschlagen."


@pytest.mark.asyncio
async def test_default_project_title_follows_language(client, create_user, auth_headers) -> None:
    await create_user("student", "old-pass-123")
    await login(client, "student", "old-pass-123", auth_headers)
    client.session.cookie_jar.update_cookies({"deltalab_lang": "en"})
    response = await client.post("/api/projects/create", json={"template": "pendulum"}, headers=auth_headers)
    assert (await response.json())["data"]["project"]["title"] == "Simple pendulum"
