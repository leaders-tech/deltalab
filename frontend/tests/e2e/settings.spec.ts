/*
This file checks the "Мой аккаунт" drop-down and the settings page in the browser: a student changes the password,
logs out, cannot log in with the old password, and logs in with the new one.
Edit this file when the account drop-down or the settings page changes.
Copy a test pattern here when you add another setting that must survive a new login.
*/

import { expect, test } from "@playwright/test";

test("student changes the password on the settings page", async ({ page }) => {
  const username = `set${Date.now() % 1_000_000}${Math.floor(Math.random() * 100)}`;
  await page.goto("/register");
  await page.getByLabel("Логин").fill(username);
  await page.getByLabel("Пароль", { exact: true }).fill("pendulum-2026");
  await page.getByLabel("Пароль ещё раз").fill("pendulum-2026");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page.getByRole("heading", { name: "Мои проекты" })).toBeVisible();
  // Only one way to start a project: the button of the empty list (no second button in the page head).
  await expect(page.getByRole("button", { name: "Создать новый проект" })).toHaveCount(1);

  await page.getByRole("button", { name: /Мой аккаунт/ }).click();
  await expect(page.getByRole("link", { name: "Панель админа" })).toHaveCount(0);
  await page.getByRole("link", { name: "Настройки" }).click();
  await expect(page.getByRole("heading", { name: "Настройки" })).toBeVisible();
  await expect(page.getByText(username, { exact: true })).toBeVisible();

  await page.getByLabel("Текущий пароль").fill("pendulum-2026");
  await page.getByLabel("Новый пароль", { exact: true }).fill("spring-2027");
  await page.getByLabel("Новый пароль ещё раз").fill("spring-2027");
  await page.getByRole("button", { name: "Сменить пароль" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Пароль изменён." })).toBeVisible();

  await page.getByRole("button", { name: /Мой аккаунт/ }).click();
  await page.getByRole("button", { name: "Выйти" }).click();
  await page.goto("/login");
  await page.getByLabel("Логин").fill(username);
  await page.getByLabel("Пароль").fill("pendulum-2026");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByRole("alert")).toHaveText("Неверный логин или пароль.");
  await page.getByLabel("Пароль").fill("spring-2027");
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByRole("heading", { name: "Мои проекты" })).toBeVisible();
});
