"""Translate the server's error messages into the language the visitor picked on the site.

Edit this file when you add or change a user-facing backend message: every Russian text has to be listed here with
its English, Kazakh, Tatar and German versions. Tatar uses the Cyrillic alphabet, like on the frontend.
The frontend saves the chosen language in the `deltalab_lang` cookie; without it the answer stays in Russian.
"""

from __future__ import annotations

from typing import Any

from aiohttp import web

LANG_COOKIE = "deltalab_lang"
LANGS = ("ru", "en", "kk", "tt", "de")

# Russian text (the key, also what tests check) -> translations. `{name}` parts are filled in after translating.
MESSAGES: dict[str, dict[str, str]] = {
    "Математический маятник": {
        "en": "Simple pendulum",
        "kk": "Математикалық маятник",
        "tt": "Математик маятник",
        "de": "Fadenpendel",
    },
    "Нужен номер проекта.": {
        "en": "Project number is missing.",
        "kk": "Жоба нөмірі керек.",
        "tt": "Проект номеры кирәк.",
        "de": "Die Projektnummer fehlt.",
    },
    "Название проекта должно быть текстом.": {
        "en": "The project name must be text.",
        "kk": "Жоба атауы мәтін болуы керек.",
        "tt": "Проект исеме текст булырга тиеш.",
        "de": "Der Projektname muss Text sein.",
    },
    "Введите название проекта.": {
        "en": "Enter a project name.",
        "kk": "Жоба атауын енгізіңіз.",
        "tt": "Проект исемен кертегез.",
        "de": "Gib einen Projektnamen ein.",
    },
    "Название длиннее {n} символов.": {
        "en": "The name is longer than {n} characters.",
        "kk": "Атауы {n} таңбадан ұзын.",
        "tt": "Исем {n} билгедән озынрак.",
        "de": "Der Name ist länger als {n} Zeichen.",
    },
    "Состояние проекта должно быть JSON-объектом.": {
        "en": "The project state must be a JSON object.",
        "kk": "Жоба күйі JSON-объект болуы керек.",
        "tt": "Проект халәте JSON-объект булырга тиеш.",
        "de": "Der Projektzustand muss ein JSON-Objekt sein.",
    },
    "Проект слишком большой. Удалите часть измерений.": {
        "en": "The project is too large. Delete some measurements.",
        "kk": "Жоба тым үлкен. Өлшеулердің бір бөлігін жойыңыз.",
        "tt": "Проект артык зур. Үлчәүләрнең бер өлешен бетерегез.",
        "de": "Das Projekt ist zu groß. Lösche einige Messungen.",
    },
    "Такого шаблона нет.": {
        "en": "There is no such template.",
        "kk": "Мұндай үлгі жоқ.",
        "tt": "Мондый шаблон юк.",
        "de": "Diese Vorlage gibt es nicht.",
    },
    "Можно создать не больше {n} проектов.": {
        "en": "You can create at most {n} projects.",
        "kk": "{n} жобадан артық құруға болмайды.",
        "tt": "{n} проекттан артык ясап булмый.",
        "de": "Du kannst höchstens {n} Projekte anlegen.",
    },
    "Проект не найден.": {
        "en": "Project not found.",
        "kk": "Жоба табылмады.",
        "tt": "Проект табылмады.",
        "de": "Projekt nicht gefunden.",
    },
    "Слишком много попыток. Подождите несколько минут и попробуйте снова.": {
        "en": "Too many attempts. Wait a few minutes and try again.",
        "kk": "Әрекет тым көп. Бірнеше минут күтіп, қайталап көріңіз.",
        "tt": "Омтылышлар артык күп. Берничә минут көтегез дә яңадан карагыз.",
        "de": "Zu viele Versuche. Warte ein paar Minuten und versuche es noch einmal.",
    },
    "Запрос не удался.": {
        "en": "The request failed.",
        "kk": "Сұрау орындалмады.",
        "tt": "Сорау үтәлмәде.",
        "de": "Die Anfrage ist fehlgeschlagen.",
    },
    "Ошибка сервера.": {
        "en": "Server error.",
        "kk": "Сервер қатесі.",
        "tt": "Сервер хатасы.",
        "de": "Serverfehler.",
    },
    "Запрос с чужого сайта отклонён.": {
        "en": "A request from another site was rejected.",
        "kk": "Басқа сайттан келген сұрау қабылданбады.",
        "tt": "Башка сайттан килгән сорау кире кагылды.",
        "de": "Eine Anfrage von einer fremden Website wurde abgelehnt.",
    },
    "Нужны номер пользователя и новая роль.": {
        "en": "User number and new role are required.",
        "kk": "Пайдаланушы нөмірі мен жаңа рөл керек.",
        "tt": "Кулланучы номеры һәм яңа роль кирәк.",
        "de": "Benutzernummer und neue Rolle sind erforderlich.",
    },
    "Пользователь не найден.": {
        "en": "User not found.",
        "kk": "Пайдаланушы табылмады.",
        "tt": "Кулланучы табылмады.",
        "de": "Benutzer nicht gefunden.",
    },
    "Роль главного админа изменить нельзя.": {
        "en": "The main admin's role cannot be changed.",
        "kk": "Бас админнің рөлін өзгертуге болмайды.",
        "tt": "Баш админның ролен үзгәртеп булмый.",
        "de": "Die Rolle des Haupt-Admins kann nicht geändert werden.",
    },
    "Нужно войти.": {
        "en": "Please log in.",
        "kk": "Кіру керек.",
        "tt": "Керергә кирәк.",
        "de": "Bitte melde dich an.",
    },
    "Нужны права администратора.": {
        "en": "Admin rights are required.",
        "kk": "Админ құқықтары керек.",
        "tt": "Админ хокуклары кирәк.",
        "de": "Dafür brauchst du Adminrechte.",
    },
    "Это может только главный админ.": {
        "en": "Only the main admin can do this.",
        "kk": "Мұны тек бас админ жасай алады.",
        "tt": "Моны баш админ гына эшли ала.",
        "de": "Das darf nur der Haupt-Admin.",
    },
    "Пароль должен быть не короче {n} символов.": {
        "en": "The password must be at least {n} characters long.",
        "kk": "Құпиясөз кемінде {n} таңбадан тұруы керек.",
        "tt": "Серсүз ким дигәндә {n} билгедән торырга тиеш.",
        "de": "Das Passwort muss mindestens {n} Zeichen lang sein.",
    },
    "Пароль должен быть не длиннее {n} символов.": {
        "en": "The password must be at most {n} characters long.",
        "kk": "Құпиясөз {n} таңбадан аспауы керек.",
        "tt": "Серсүз {n} билгедән артмаска тиеш.",
        "de": "Das Passwort darf höchstens {n} Zeichen lang sein.",
    },
    "Пароль не должен совпадать с логином.": {
        "en": "The password must not be the same as the username.",
        "kk": "Құпиясөз логинмен бірдей болмауы керек.",
        "tt": "Серсүз логин белән бер үк булмаска тиеш.",
        "de": "Das Passwort darf nicht mit dem Benutzernamen übereinstimmen.",
    },
    "Введите логин и пароль.": {
        "en": "Enter your username and password.",
        "kk": "Логин мен құпиясөзді енгізіңіз.",
        "tt": "Логин һәм серсүзне кертегез.",
        "de": "Gib Benutzername und Passwort ein.",
    },
    "Неверный логин или пароль.": {
        "en": "Wrong username or password.",
        "kk": "Логин немесе құпиясөз қате.",
        "tt": "Логин яки серсүз дөрес түгел.",
        "de": "Benutzername oder Passwort ist falsch.",
    },
    "Логин: от 3 до 32 символов, латинские буквы, цифры, точка, дефис или _.": {
        "en": "Username: 3 to 32 characters, Latin letters, digits, dot, hyphen or _.",
        "kk": "Логин: 3-тен 32-ге дейін таңба, латын әріптері, сандар, нүкте, дефис немесе _.",
        "tt": "Логин: 3 тән 32 гә кадәр билге, латин хәрефләре, саннар, нокта, сызык яки _.",
        "de": "Benutzername: 3 bis 32 Zeichen, lateinische Buchstaben, Ziffern, Punkt, Bindestrich oder _.",
    },
    "Этот логин уже занят.": {
        "en": "This username is already taken.",
        "kk": "Бұл логин бос емес.",
        "tt": "Бу логин инде алынган.",
        "de": "Dieser Benutzername ist schon vergeben.",
    },
    "Сессия недействительна. Войдите снова.": {
        "en": "The session is invalid. Please log in again.",
        "kk": "Сессия жарамсыз. Қайта кіріңіз.",
        "tt": "Сессия гамәлдә түгел. Яңадан керегез.",
        "de": "Die Sitzung ist ungültig. Melde dich erneut an.",
    },
    "Сессия истекла. Войдите снова.": {
        "en": "The session has expired. Please log in again.",
        "kk": "Сессия мерзімі өтті. Қайта кіріңіз.",
        "tt": "Сессия вакыты чыкты. Яңадан керегез.",
        "de": "Die Sitzung ist abgelaufen. Melde dich erneut an.",
    },
    "Пароль аккаунта admin меняется только в секрете ADMIN_PASSWORD на tlfpaas.": {
        "en": "The admin account password can only be changed in the ADMIN_PASSWORD secret on tlfpaas.",
        "kk": "admin аккаунтының құпиясөзі тек tlfpaas-тағы ADMIN_PASSWORD құпиясында өзгертіледі.",
        "tt": "admin аккаунтының серсүзе tlfpaas’тагы ADMIN_PASSWORD серендә генә үзгәртелә.",
        "de": "Das Passwort des Kontos admin wird nur im Secret ADMIN_PASSWORD auf tlfpaas geändert.",
    },
    "Текущий пароль введён неверно.": {
        "en": "The current password is wrong.",
        "kk": "Ағымдағы құпиясөз қате енгізілді.",
        "tt": "Хәзерге серсүз дөрес кертелмәгән.",
        "de": "Das aktuelle Passwort ist falsch.",
    },
    "Новый пароль совпадает со старым.": {
        "en": "The new password is the same as the old one.",
        "kk": "Жаңа құпиясөз ескісімен бірдей.",
        "tt": "Яңа серсүз искесе белән бер үк.",
        "de": "Das neue Passwort ist dasselbe wie das alte.",
    },
    "Ожидался JSON.": {
        "en": "JSON was expected.",
        "kk": "JSON күтілген еді.",
        "tt": "JSON көтелгән иде.",
        "de": "JSON wurde erwartet.",
    },
    "Некорректный JSON.": {
        "en": "Invalid JSON.",
        "kk": "JSON қате.",
        "tt": "JSON дөрес түгел.",
        "de": "Ungültiges JSON.",
    },
    "Ожидался JSON-объект.": {
        "en": "A JSON object was expected.",
        "kk": "JSON-объект күтілген еді.",
        "tt": "JSON-объект көтелгән иде.",
        "de": "Ein JSON-Objekt wurde erwartet.",
    },
    "Нужен номер репорта.": {
        "en": "Report number is missing.",
        "kk": "Хабарлама нөмірі керек.",
        "tt": "Хәбәр номеры кирәк.",
        "de": "Die Meldungsnummer fehlt.",
    },
    "Ожидалась форма с полями репорта.": {
        "en": "A form with report fields was expected.",
        "kk": "Хабарлама өрістері бар форма күтілген еді.",
        "tt": "Хәбәр кырлары булган форма көтелгән иде.",
        "de": "Ein Formular mit den Feldern der Meldung wurde erwartet.",
    },
    "Файлы вместе больше {mb} МБ.": {
        "en": "The files together are larger than {mb} MB.",
        "kk": "Файлдар бірге {mb} МБ-тан үлкен.",
        "tt": "Файллар бергә {mb} МБ тан зуррак.",
        "de": "Die Dateien sind zusammen größer als {mb} MB.",
    },
    "Некорректная форма.": {
        "en": "Invalid form.",
        "kk": "Форма қате.",
        "tt": "Форма дөрес түгел.",
        "de": "Ungültiges Formular.",
    },
    "Можно прикрепить не больше {n} файлов.": {
        "en": "You can attach at most {n} files.",
        "kk": "{n} файлдан артық тіркеуге болмайды.",
        "tt": "{n} файлдан артык беркетеп булмый.",
        "de": "Du kannst höchstens {n} Dateien anhängen.",
    },
    "Файл больше {mb} МБ.": {
        "en": "The file is larger than {mb} MB.",
        "kk": "Файл {mb} МБ-тан үлкен.",
        "tt": "Файл {mb} МБ тан зуррак.",
        "de": "Die Datei ist größer als {mb} MB.",
    },
    "Файл «{name}» нельзя прикрепить. Можно картинки, PDF, видео (MP4, WebM, MOV) и текстовые файлы.": {
        "en": "The file “{name}” can’t be attached. Images, PDF, videos (MP4, WebM, MOV) and text files are allowed.",
        "kk": "«{name}» файлын тіркеуге болмайды. Суреттер, PDF, бейне (MP4, WebM, MOV) және мәтіндік файлдар болады.",
        "tt": "«{name}» файлын беркетеп булмый. Рәсемнәр, PDF, видео (MP4, WebM, MOV) һәм текст файллары ярый.",
        "de": "Die Datei „{name}“ kann nicht angehängt werden. Erlaubt sind Bilder, PDF, Videos (MP4, WebM, MOV) und Textdateien.",
    },
    "Сообщение слишком длинное.": {
        "en": "The message is too long.",
        "kk": "Хабар тым ұзын.",
        "tt": "Хәбәр артык озын.",
        "de": "Die Nachricht ist zu lang.",
    },
    "Поля репорта должны быть текстом.": {
        "en": "Report fields must be text.",
        "kk": "Хабарлама өрістері мәтін болуы керек.",
        "tt": "Хәбәр кырлары текст булырга тиеш.",
        "de": "Die Felder der Meldung müssen Text sein.",
    },
    "Опишите проблему хотя бы парой слов.": {
        "en": "Describe the problem in at least a few words.",
        "kk": "Мәселені кем дегенде бірнеше сөзбен сипаттаңыз.",
        "tt": "Проблеманы ким дигәндә берничә сүз белән тасвирлагыз.",
        "de": "Beschreibe das Problem wenigstens in ein paar Worten.",
    },
    "Сообщение длиннее {n} символов.": {
        "en": "The message is longer than {n} characters.",
        "kk": "Хабар {n} таңбадан ұзын.",
        "tt": "Хәбәр {n} билгедән озынрак.",
        "de": "Die Nachricht ist länger als {n} Zeichen.",
    },
    "Место для файлов закончилось. Отправьте сообщение без файлов.": {
        "en": "There is no more space for files. Send the message without files.",
        "kk": "Файлдарға орын бітті. Хабарды файлсыз жіберіңіз.",
        "tt": "Файллар өчен урын бетте. Хәбәрне файлсыз җибәрегез.",
        "de": "Der Speicherplatz für Dateien ist voll. Sende die Nachricht ohne Dateien.",
    },
    "Слишком много сообщений. Подождите несколько минут и попробуйте снова.": {
        "en": "Too many messages. Wait a few minutes and try again.",
        "kk": "Хабар тым көп. Бірнеше минут күтіп, қайталап көріңіз.",
        "tt": "Хәбәрләр артык күп. Берничә минут көтегез дә яңадан карагыз.",
        "de": "Zu viele Nachrichten. Warte ein paar Minuten und versuche es noch einmal.",
    },
    "Неизвестный статус.": {
        "en": "Unknown status.",
        "kk": "Белгісіз мәртебе.",
        "tt": "Билгесез статус.",
        "de": "Unbekannter Status.",
    },
    "Файл не найден.": {
        "en": "File not found.",
        "kk": "Файл табылмады.",
        "tt": "Файл табылмады.",
        "de": "Datei nicht gefunden.",
    },
    "Нужен список номеров репортов (от 1 до {n}).": {
        "en": "A list of report numbers is required (1 to {n}).",
        "kk": "Хабарлама нөмірлерінің тізімі керек (1-ден {n}-ге дейін).",
        "tt": "Хәбәр номерлары исемлеге кирәк (1 дән {n} гә кадәр).",
        "de": "Eine Liste von Meldungsnummern ist erforderlich (1 bis {n}).",
    },
    "Нужен текст репортов.": {
        "en": "The reports text is required.",
        "kk": "Хабарламалар мәтіні керек.",
        "tt": "Хәбәрләр тексты кирәк.",
        "de": "Der Text der Meldungen ist erforderlich.",
    },
    "Репорты не найдены.": {
        "en": "Reports not found.",
        "kk": "Хабарламалар табылмады.",
        "tt": "Хәбәрләр табылмады.",
        "de": "Meldungen nicht gefunden.",
    },
    "Файлов слишком много для одного архива. Отметьте часть репортов исправленными.": {
        "en": "Too many files for one archive. Mark some reports as fixed.",
        "kk": "Бір мұрағат үшін файл тым көп. Хабарламалардың бір бөлігін түзетілген деп белгілеңіз.",
        "tt": "Бер архив өчен файллар артык күп. Хәбәрләрнең бер өлешен төзәтелгән дип билгеләгез.",
        "de": "Zu viele Dateien für ein Archiv. Markiere einige Meldungen als behoben.",
    },
    "Репорт не найден.": {
        "en": "Report not found.",
        "kk": "Хабарлама табылмады.",
        "tt": "Хәбәр табылмады.",
        "de": "Meldung nicht gefunden.",
    },
}


def request_lang(request: web.Request) -> str:
    lang = request.cookies.get(LANG_COOKIE, "")
    return lang if lang in LANGS else "ru"


def translate(text: str, lang: str, **params: Any) -> str:
    """Return `text` in `lang` with params filled in. Unknown texts and languages fall back to Russian."""
    template = MESSAGES.get(text, {}).get(lang, text)
    return template.format(**params) if params else template
