/*
This file keeps small rules for login pages: where to go after login and the sign-up checks done in the browser.
Edit this file when the sign-up rules change (keep them the same as in backend/auth/routes.py).
Copy a helper here when another form needs a shared check.
*/

/** Only allow redirects inside the app, never to another site. */
export function safeNext(raw: string | null): string {
  if (raw && raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/\\")) {
    return raw;
  }
  return "/projects";
}

const USERNAME = /^[A-Za-z0-9_.-]{3,32}$/;

/** The same rules as the backend, checked first in the browser for a quick answer. */
export function checkSignUp(username: string, password: string, repeat: string): string {
  if (!USERNAME.test(username)) {
    return "Логин: от 3 до 32 символов — латинские буквы, цифры, точка, дефис или _.";
  }
  if (password.length < 8) {
    return "Пароль должен быть не короче 8 символов.";
  }
  if (password.toLowerCase() === username.toLowerCase()) {
    return "Пароль не должен совпадать с логином.";
  }
  if (password !== repeat) {
    return "Пароли не совпадают.";
  }
  return "";
}
