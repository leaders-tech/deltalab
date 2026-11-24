/*
This file checks the problem report flow: a logged-in user sends a report from the landing page and the admin sees it.
Edit this file when the report button, the report form, or the admin report log changes.
Copy a test pattern here when you add another flow where a user writes something and the admin reads it.
*/

import { expect, test } from "@playwright/test";

test("guests do not see the report button", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Лаборатория физики в браузере." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Сообщить о проблеме" })).toBeHidden();
});

test("a user sends a report and the admin sees it in the log", async ({ page }) => {
  const username = `rep${Date.now() % 1_000_000}${Math.floor(Math.random() * 100)}`;
  const text = `Шар улетает за край экрана ${username}`;

  await page.goto("/register");
  await page.getByLabel("Логин").fill(username);
  await page.getByLabel("Пароль", { exact: true }).fill("pendulum-2026");
  await page.getByLabel("Пароль ещё раз").fill("pendulum-2026");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page.getByRole("heading", { name: "Мои проекты" })).toBeVisible();

  await page.goto("/");
  await page.getByRole("button", { name: "Сообщить о проблеме" }).click();
  const dialog = page.getByRole("dialog", { name: "Что-то не так?" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Сообщение").fill("ой");
  await dialog.getByRole("button", { name: "Отправить" }).click();
  await expect(dialog.getByText("Опишите проблему хотя бы парой слов.")).toBeVisible();
  await dialog.getByLabel("Сообщение").fill(text);
  await dialog.getByLabel(/Как с вами связаться/).fill("@tester");
  await dialog.getByRole("button", { name: "Отправить" }).click();
  await expect(dialog.getByText("Спасибо! Мы получили сообщение и посмотрим.")).toBeVisible();

  await page.goto("/projects");
  await page.getByRole("button", { name: "Выйти" }).click();
  await page.goto("/login");
  await page.getByLabel("Логин").fill("admin");
  await page.getByLabel("Пароль").fill("admin");
  await page.getByRole("button", { name: "Войти" }).click();
  await page.getByRole("link", { name: "Репорты" }).click();
  await expect(page.getByRole("heading", { name: "Репорты" })).toBeVisible();
  const item = page.getByRole("listitem").filter({ hasText: text });
  await expect(item).toBeVisible();
  await expect(item.getByText(username, { exact: true })).toBeVisible();
  await expect(item.getByText("Контакт: @tester")).toBeVisible();

  await item.getByRole("button", { name: "Исправлено" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: text })).toHaveCount(0);
  await page.getByRole("button", { name: "Исправленные" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: text })).toBeVisible();
});
