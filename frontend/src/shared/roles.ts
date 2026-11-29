/*
This file names the three roles in the site language (ученик, админ, главный админ in Russian).
Edit this file when a role is added or renamed.
Do not copy this file. Import roleName from here.
*/

import type { User } from "./types";
import { t } from "./i18n";

export function roleName(user: Pick<User, "is_admin" | "is_owner">): string {
  if (user.is_owner) {
    return t("role.owner");
  }
  return user.is_admin ? t("role.admin") : t("role.student");
}
