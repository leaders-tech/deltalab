"""Translate the server's error messages into the language the visitor picked on the site.

Edit this file when you add or change a user-facing backend message: every Russian text has to be listed here with
its English and Kazakh versions.
The frontend saves the chosen language in the `deltalab_lang` cookie; without it the answer stays in Russian.
"""

from __future__ import annotations

from typing import Any

from aiohttp import web

LANG_COOKIE = "deltalab_lang"
LANGS = ("ru", "en", "kk")

# Russian text (the key, also what tests check) -> translations. `{name}` parts are filled in after translating.
MESSAGES: dict[str, dict[str, str]] = {
    "Математический маятник": {
        "en": "Simple pendulum",
        "kk": "Математикалық маятник",
    },
    "Свободная лаборатория": {
        "en": "Free lab",
        "kk": "Еркін зертхана",
    },
    "Нужен номер проекта.": {
        "en": "Project number is missing.",
        "kk": "Жоба нөмірі керек.",
    },
    "Название проекта должно быть текстом.": {
        "en": "The project name must be text.",
        "kk": "Жоба атауы мәтін болуы керек.",
    },
    "Введите название проекта.": {
        "en": "Enter a project name.",
        "kk": "Жоба атауын енгізіңіз.",
    },
    "Название длиннее {n} символов.": {
        "en": "The name is longer than {n} characters.",
        "kk": "Атауы {n} таңбадан ұзын.",
    },
    "Состояние проекта должно быть JSON-объектом.": {
        "en": "The project state must be a JSON object.",
        "kk": "Жоба күйі JSON-объект болуы керек.",
    },
    "Проект слишком большой. Удалите часть измерений.": {
        "en": "The project is too large. Delete some measurements.",
        "kk": "Жоба тым үлкен. Өлшеулердің бір бөлігін жойыңыз.",
    },
    "Такого шаблона нет.": {
        "en": "There is no such template.",
        "kk": "Мұндай үлгі жоқ.",
    },
    "Можно создать не больше {n} проектов.": {
        "en": "You can create at most {n} projects.",
        "kk": "{n} жобадан артық құруға болмайды.",
    },
    "Проект не найден.": {
        "en": "Project not found.",
        "kk": "Жоба табылмады.",
    },
    "Слишком много попыток. Подождите несколько минут и попробуйте снова.": {
        "en": "Too many attempts. Wait a few minutes and try again.",
        "kk": "Әрекет тым көп. Бірнеше минут күтіп, қайталап көріңіз.",
    },
    "Запрос не удался.": {
        "en": "The request failed.",
        "kk": "Сұрау орындалмады.",
    },
    "Ошибка сервера.": {
        "en": "Server error.",
        "kk": "Сервер қатесі.",
    },
    "Запрос с чужого сайта отклонён.": {
        "en": "A request from another site was rejected.",
        "kk": "Басқа сайттан келген сұрау қабылданбады.",
    },
    "Нужны номер пользователя и новая роль.": {
        "en": "User number and new role are required.",
        "kk": "Пайдаланушы нөмірі мен жаңа рөл керек.",
    },
    "Пользователь не найден.": {
        "en": "User not found.",
        "kk": "Пайдаланушы табылмады.",
    },
    "Роль главного админа изменить нельзя.": {
        "en": "The main admin's role cannot be changed.",
        "kk": "Бас админнің рөлін өзгертуге болмайды.",
    },
    "Нужно войти.": {
        "en": "Please log in.",
        "kk": "Кіру керек.",
    },
    "Нужны права администратора.": {
        "en": "Admin rights are required.",
        "kk": "Админ құқықтары керек.",
    },
    "Это может только главный админ.": {
        "en": "Only the main admin can do this.",
        "kk": "Мұны тек бас админ жасай алады.",
    },
    "Пароль должен быть не короче {n} символов.": {
        "en": "The password must be at least {n} characters long.",
        "kk": "Құпиясөз кемінде {n} таңбадан тұруы керек.",
    },
    "Пароль должен быть не длиннее {n} символов.": {
        "en": "The password must be at most {n} characters long.",
        "kk": "Құпиясөз {n} таңбадан аспауы керек.",
    },
    "Пароль не должен совпадать с логином.": {
        "en": "The password must not be the same as the username.",
        "kk": "Құпиясөз логинмен бірдей болмауы керек.",
    },
    "Введите логин и пароль.": {
        "en": "Enter your username and password.",
        "kk": "Логин мен құпиясөзді енгізіңіз.",
    },
    "Неверный логин или пароль.": {
        "en": "Wrong username or password.",
        "kk": "Логин немесе құпиясөз қате.",
    },
    "Логин: от 3 до 32 символов, латинские буквы, цифры, точка, дефис или _.": {
        "en": "Username: 3 to 32 characters, Latin letters, digits, dot, hyphen or _.",
        "kk": "Логин: 3-тен 32-ге дейін таңба, латын әріптері, сандар, нүкте, дефис немесе _.",
    },
    "Этот логин уже занят.": {
        "en": "This username is already taken.",
        "kk": "Бұл логин бос емес.",
    },
    "Сессия недействительна. Войдите снова.": {
        "en": "The session is invalid. Please log in again.",
        "kk": "Сессия жарамсыз. Қайта кіріңіз.",
    },
    "Сессия истекла. Войдите снова.": {
        "en": "The session has expired. Please log in again.",
        "kk": "Сессия мерзімі өтті. Қайта кіріңіз.",
    },
    "Пароль аккаунта admin меняется только в секрете ADMIN_PASSWORD на tlfpaas.": {
        "en": "The admin account password can only be changed in the ADMIN_PASSWORD secret on tlfpaas.",
        "kk": "admin аккаунтының құпиясөзі тек tlfpaas-тағы ADMIN_PASSWORD құпиясында өзгертіледі.",
    },
    "Текущий пароль введён неверно.": {
        "en": "The current password is wrong.",
        "kk": "Ағымдағы құпиясөз қате енгізілді.",
    },
    "Новый пароль совпадает со старым.": {
        "en": "The new password is the same as the old one.",
        "kk": "Жаңа құпиясөз ескісімен бірдей.",
    },
    "Ожидался JSON.": {
        "en": "JSON was expected.",
        "kk": "JSON күтілген еді.",
    },
    "Некорректный JSON.": {
        "en": "Invalid JSON.",
        "kk": "JSON қате.",
    },
    "Ожидался JSON-объект.": {
        "en": "A JSON object was expected.",
        "kk": "JSON-объект күтілген еді.",
    },
    "Нужен номер репорта.": {
        "en": "Report number is missing.",
        "kk": "Хабарлама нөмірі керек.",
    },
    "Ожидалась форма с полями репорта.": {
        "en": "A form with report fields was expected.",
        "kk": "Хабарлама өрістері бар форма күтілген еді.",
    },
    "Файлы вместе больше {mb} МБ.": {
        "en": "The files together are larger than {mb} MB.",
        "kk": "Файлдар бірге {mb} МБ-тан үлкен.",
    },
    "Некорректная форма.": {
        "en": "Invalid form.",
        "kk": "Форма қате.",
    },
    "Можно прикрепить не больше {n} файлов.": {
        "en": "You can attach at most {n} files.",
        "kk": "{n} файлдан артық тіркеуге болмайды.",
    },
    "Файл больше {mb} МБ.": {
        "en": "The file is larger than {mb} MB.",
        "kk": "Файл {mb} МБ-тан үлкен.",
    },
    "Файл «{name}» нельзя прикрепить. Можно картинки, PDF, видео (MP4, WebM, MOV) и текстовые файлы.": {
        "en": "The file “{name}” can’t be attached. Images, PDF, videos (MP4, WebM, MOV) and text files are allowed.",
        "kk": "«{name}» файлын тіркеуге болмайды. Суреттер, PDF, бейне (MP4, WebM, MOV) және мәтіндік файлдар болады.",
    },
    "Сообщение слишком длинное.": {
        "en": "The message is too long.",
        "kk": "Хабар тым ұзын.",
    },
    "Поля репорта должны быть текстом.": {
        "en": "Report fields must be text.",
        "kk": "Хабарлама өрістері мәтін болуы керек.",
    },
    "Опишите проблему хотя бы парой слов.": {
        "en": "Describe the problem in at least a few words.",
        "kk": "Мәселені кем дегенде бірнеше сөзбен сипаттаңыз.",
    },
    "Сообщение длиннее {n} символов.": {
        "en": "The message is longer than {n} characters.",
        "kk": "Хабар {n} таңбадан ұзын.",
    },
    "Место для файлов закончилось. Отправьте сообщение без файлов.": {
        "en": "There is no more space for files. Send the message without files.",
        "kk": "Файлдарға орын бітті. Хабарды файлсыз жіберіңіз.",
    },
    "Слишком много сообщений. Подождите несколько минут и попробуйте снова.": {
        "en": "Too many messages. Wait a few minutes and try again.",
        "kk": "Хабар тым көп. Бірнеше минут күтіп, қайталап көріңіз.",
    },
    "Неизвестный статус.": {
        "en": "Unknown status.",
        "kk": "Белгісіз мәртебе.",
    },
    "Файл не найден.": {
        "en": "File not found.",
        "kk": "Файл табылмады.",
    },
    "Нужен список номеров репортов (от 1 до {n}).": {
        "en": "A list of report numbers is required (1 to {n}).",
        "kk": "Хабарлама нөмірлерінің тізімі керек (1-ден {n}-ге дейін).",
    },
    "Нужен текст репортов.": {
        "en": "The reports text is required.",
        "kk": "Хабарламалар мәтіні керек.",
    },
    "Репорты со статусом «позже» не отправляются Claude.": {
        "en": "Reports marked “later” are not sent to Claude.",
        "kk": "«Кейінге» деп белгіленген хабарламалар Claude-қа жіберілмейді.",
    },
    "Репорты не найдены.": {
        "en": "Reports not found.",
        "kk": "Хабарламалар табылмады.",
    },
    "Файлов слишком много для одного архива. Отметьте часть репортов исправленными.": {
        "en": "Too many files for one archive. Mark some reports as fixed.",
        "kk": "Бір мұрағат үшін файл тым көп. Хабарламалардың бір бөлігін түзетілген деп белгілеңіз.",
    },
    "Репорт не найден.": {
        "en": "Report not found.",
        "kk": "Хабарлама табылмады.",
    },
    "Нужен номер пользователя.": {
        "en": "User number is missing.",
        "kk": "Пайдаланушы нөмірі керек.",
    },
    "Свой аккаунт удалить нельзя.": {
        "en": "You cannot delete your own account.",
        "kk": "Өз аккаунтыңызды жоюға болмайды.",
    },
    "Главного админа удалить нельзя.": {
        "en": "A main admin cannot be deleted.",
        "kk": "Бас админді жоюға болмайды.",
    },
    "Аккаунт админа может удалить только главный админ.": {
        "en": "Only a main admin can delete an admin's account.",
        "kk": "Админ аккаунтын тек бас админ жоя алады.",
    },
}


def request_lang(request: web.Request) -> str:
    lang = request.cookies.get(LANG_COOKIE, "")
    return lang if lang in LANGS else "ru"


def translate(text: str, lang: str, **params: Any) -> str:
    """Return `text` in `lang` with params filled in. Unknown texts and languages fall back to Russian."""
    template = MESSAGES.get(text, {}).get(lang, text)
    return template.format(**params) if params else template
