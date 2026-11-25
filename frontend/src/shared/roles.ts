/*
This file names the three roles in Russian: ученик, админ, главный админ.
Edit this file when a role is added or renamed.
Do not copy this file. Import roleName from here.
*/

import type { User } from "./types";

export function roleName(user: Pick<User, "is_admin" | "is_owner">): string {
  if (user.is_owner) {
    return "главный админ";
  }
  return user.is_admin ? "админ" : "ученик";
}
