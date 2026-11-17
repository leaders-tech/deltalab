/*
This file checks the main browser flows: sign-up, the project list, assembling the pendulum, a measurement, the graph, saving, and logout.
Edit this file when the real user flow changes across pages, cookies, or redirects.
Copy a test pattern here when you add another end-to-end browser flow.
*/

import { expect, test, type Page } from "@playwright/test";

async function signUp(page: Page) {
  const username = `e2e${Date.now() % 1_000_000}${Math.floor(Math.random() * 100)}`;
  await page.goto("/register");
  await page.getByLabel("Логин").fill(username);
  await page.getByLabel("Пароль", { exact: true }).fill("pendulum-2026");
  await page.getByLabel("Пароль ещё раз").fill("pendulum-2026");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page.getByRole("heading", { name: "Мои проекты" })).toBeVisible();
  return username;
}

test("landing page links to sign-up", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Лаборатория физики в браузере." })).toBeVisible();
  await page.getByRole("link", { name: "Начать бесплатно" }).click();
  await expect(page.getByRole("heading", { name: "Регистрация" })).toBeVisible();
});

test("student signs up, builds a pendulum, measures, and the project is saved", async ({ page }) => {
  await signUp(page);
  await expect(page.getByText("Пока нет ни одного проекта")).toBeVisible();

  await page.getByRole("button", { name: "Создать новый проект" }).first().click();
  await page.getByLabel("Название проекта").fill("Маятник e2e");
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/\d+$/);

  // The order matters: the string needs the clamp first.
  await page.getByRole("button", { name: "Поставить: Нить" }).click();
  await expect(page.getByText("сначала закрепите муфту")).toBeVisible();
  for (const item of ["Штатив лабораторный", "Муфта с лапкой", "Нить"]) {
    await page.getByRole("button", { name: `Поставить: ${item}` }).click();
  }
  await page.getByRole("button", { name: /Стальной шар/ }).click();
  for (const item of ["Рулетка", "Транспортир", "Секундомер"]) {
    await page.getByRole("button", { name: `Поставить: ${item}` }).click();
  }
  await expect(page.getByText("Маятник собран.")).toBeVisible();
  await page.getByRole("button", { name: "К измерениям →" }).click();

  const slider = page.getByRole("slider", { name: "Оттянуть шар" });
  await slider.fill("8");
  await expect(slider).toHaveAttribute("aria-valuetext", "8 градусов");
  await page.getByRole("button", { name: "Отпустить" }).click();
  await page.getByRole("button", { name: "Старт" }).click();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Стоп" }).click();

  await page.getByRole("button", { name: "Записать в журнал" }).click();
  await expect(page.getByText("Введите длину маятника")).toBeVisible();
  await page.getByLabel("l =").fill("62,2");
  await page.getByRole("button", { name: "Записать в журнал" }).click();
  await expect(page.getByText(/Записано: T = t \/ N/)).toBeVisible();
  await expect(page.getByRole("table").getByText("62,2")).toBeVisible();

  await page.getByRole("button", { name: "3. График" }).click();
  await expect(page.getByText(/хотя бы при 3 разных длинах/)).toBeVisible();

  await expect(page.getByText("Сохранено")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "3. График" })).toHaveAttribute("aria-current", "step");
  await expect(page.getByRole("table").getByText("62,2")).toBeVisible();

  await page.getByRole("link", { name: "← Проекты" }).click();
  await expect(page.getByText("1 измерение")).toBeVisible();
});

test("refresh cookie restores the session, logout ends it", async ({ page, context }) => {
  await signUp(page);
  const cookies = await context.cookies();
  expect(cookies.find((cookie) => cookie.name === "deltalab_access")).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });
  expect(cookies.find((cookie) => cookie.name === "deltalab_refresh")).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/api/auth" });
  await context.clearCookies({ name: "deltalab_access" });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Мои проекты" })).toBeVisible();

  await page.getByRole("button", { name: "Выйти" }).click();
  await page.goto("/projects");
  await expect(page.getByRole("heading", { name: "Вход" })).toBeVisible();
});
