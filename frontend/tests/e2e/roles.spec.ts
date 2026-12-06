/*
This file checks roles in the browser (through the quick panel on the left): the main admin makes a user an admin, the new admin sees users and reports
but cannot delete or change roles, and loses access as soon as the rights are taken away.
Edit this file when the admin pages or the role rules change.
Copy a test pattern here when you add another flow that depends on who is logged in.
*/

import { expect, test, type Page } from "@playwright/test";

async function logIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Логин").fill(username);
  await page.getByLabel("Пароль").fill(password);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByRole("button", { name: "Быстрая панель" })).toBeVisible();
}

// Logout and the admin links live in the quick panel on the left (the "Мой аккаунт" button was removed, #54).
async function openAccount(page: Page) {
  await page.getByRole("button", { name: "Быстрая панель" }).click();
}

async function logOut(page: Page) {
  await openAccount(page);
  await page.getByRole("button", { name: "Выйти" }).click();
  await expect(page.getByRole("link", { name: "Войти" })).toBeVisible();
}

async function openAdminPanel(page: Page) {
  await openAccount(page);
  await page.getByRole("complementary", { name: "Быстрая панель" }).getByRole("link", { name: "Пользователи" }).click();
}

test("the main admin gives and takes admin rights", async ({ page }) => {
  const username = `adm${Date.now() % 1_000_000}${Math.floor(Math.random() * 100)}`;
  await page.goto("/register");
  await page.getByLabel("Логин").fill(username);
  await page.getByLabel("Пароль", { exact: true }).fill("pendulum-2026");
  await page.getByLabel("Пароль ещё раз").fill("pendulum-2026");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page.getByRole("heading", { name: "Мои проекты" })).toBeVisible();
  await openAccount(page);
  await expect(page.getByRole("link", { name: "Пользователи" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await logOut(page);

  await logIn(page, "admin", "admin");
  await openAdminPanel(page);
  await page.getByRole("button", { name: `Сделать админом ${username}` }).click();
  await expect(page.getByRole("button", { name: `Забрать админку у ${username}` })).toBeVisible();
  await logOut(page);

  await logIn(page, username, "pendulum-2026");
  await openAdminPanel(page);
  await expect(page.getByRole("heading", { name: "Пользователи" })).toBeVisible();
  await expect(page.getByText("Вы админ: можете смотреть пользователей и репорты", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: /Сделать админом|Забрать админку/ })).toHaveCount(0);
  await page.getByRole("link", { name: "Репорты" }).click();
  await expect(page.getByRole("heading", { name: "Репорты" })).toBeVisible();
  await page.getByRole("button", { name: "Все" }).click();
  await expect(page.getByRole("button", { name: "Удалить" })).toHaveCount(0);
  await logOut(page);

  await logIn(page, "admin", "admin");
  await openAdminPanel(page);
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: `Забрать админку у ${username}` }).click();
  await expect(page.getByRole("button", { name: `Сделать админом ${username}` })).toBeVisible();
  await logOut(page);

  await logIn(page, username, "pendulum-2026");
  await openAccount(page);
  await expect(page.getByRole("link", { name: "Пользователи" })).toHaveCount(0);
});
