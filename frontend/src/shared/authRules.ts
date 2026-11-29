/*
This file keeps small rules for login pages: where to go after login and the sign-up checks done in the browser.
Edit this file when the sign-up rules change (keep them the same as in backend/auth/routes.py).
Copy a helper here when another form needs a shared check.
*/

import { t } from "./i18n";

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
    return t("rules.username");
  }
  if (password.length < 8) {
    return t("rules.passwordShort");
  }
  if (password.toLowerCase() === username.toLowerCase()) {
    return t("rules.passwordIsLogin");
  }
  if (password !== repeat) {
    return t("rules.passwordsDiffer");
  }
  return "";
}
