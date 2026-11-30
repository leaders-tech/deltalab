/*
This file checks the quick panel on the left in the browser: a student opens it on the landing page and in the app,
sees the names of the projects and opens one; the admin also sees the admin panel (users, reports).
It also checks the white text of the accent top-bar button on the landing page (report #13).
Edit this file when the quick panel or the top bar changes.
Copy a test pattern here when you add another panel that must work on the landing page and in the app.
*/

import { expect, test, type Page } from "@playwright/test";

async function logIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Логин").fill(username);
  await page.getByLabel("Пароль").fill(password);
  await page.getByRole("button", { name: "Войти" }).click();
  await expect(page.getByRole("heading", { name: "Мои проекты" })).toBeVisible();
}

test("student opens a project from the quick panel on the landing page and in the app", async ({ page }) => {
  const username = `qp${Date.now() % 1_000_000}${Math.floor(Math.random() * 100)}`;
  await page.goto("/register");
  await page.getByLabel("Логин").fill(username);
  await page.getByLabel("Пароль", { exact: true }).fill("pendulum-2026");
  await page.getByLabel("Пароль ещё раз").fill("pendulum-2026");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await page.getByRole("button", { name: "Создать новый проект" }).click();
  await page.getByLabel("Название проекта").fill("Маятник для панели");
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/\d+$/);
  const projectUrl = page.url();

  // Landing page: the accent "Мои проекты" button in the top bar has white text.
  await page.goto("/");
  const topButton = page.locator(".nav-auth .pill", { hasText: "Мои проекты" });
  await expect(topButton).toBeVisible();
  await expect(topButton).toHaveCSS("color", "rgb(255, 255, 255)");

  await page.getByRole("button", { name: "Быстрая панель" }).click();
  const panel = page.getByRole("complementary", { name: "Быстрая панель" });
  await expect(panel.getByText(username)).toBeVisible();
  await expect(panel.getByRole("link", { name: "Настройки" })).toBeVisible();
  await expect(panel.getByRole("link", { name: "Пользователи" })).toHaveCount(0);
  await panel.getByRole("link", { name: "Маятник для панели" }).click();
  await expect(page).toHaveURL(projectUrl);

  // In the app (the project list page) the same panel moves without a page reload.
  await page.goto("/projects");
  await page.getByRole("button", { name: "Быстрая панель" }).click();
  await page.getByRole("complementary", { name: "Быстрая панель" }).getByRole("link", { name: "Настройки" }).click();
  await expect(page.getByRole("heading", { name: "Настройки" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Быстрая панель" })).toHaveCount(0);
});

test("admin reaches the reports from the quick panel", async ({ page }) => {
  await logIn(page, "admin", "admin");
  await page.getByRole("button", { name: "Быстрая панель" }).click();
  const panel = page.getByRole("complementary", { name: "Быстрая панель" });
  await expect(panel.getByText("главный админ")).toBeVisible();
  await expect(panel.getByRole("link", { name: "Пользователи" })).toBeVisible();
  await panel.getByRole("link", { name: "Репорты" }).click();
  await expect(page).toHaveURL(/\/admin\/reports$/);
  await expect(page.getByRole("heading", { name: "Репорты" })).toBeVisible();
});
