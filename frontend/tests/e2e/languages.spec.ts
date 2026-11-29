/*
This file checks the site languages in the browser: the first visit follows the browser language, the language menu
switches the landing page and the app, the choice is remembered, and server errors come in the same language.
Edit this file when the language menu or the way the language is chosen changes.
Copy a test pattern here when you add another language-dependent flow.
*/

import { expect, test } from "@playwright/test";

// A new language reloads the page, and the landing page with its 3D scene starts slowly in a busy headless browser.
const AFTER_RELOAD = { timeout: 20_000 };

test.describe("browser language", () => {
  test.use({ locale: "de-DE" });

  test("first visit follows the browser language", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Ein Physiklabor im Browser." })).toBeVisible(AFTER_RELOAD);
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
  });
});

test("the language menu switches the site and the choice is remembered", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Лаборатория физики в браузере." })).toBeVisible();

  await page.getByRole("combobox", { name: "Язык" }).selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en", AFTER_RELOAD);
  await expect(page.getByRole("heading", { name: "A physics lab in your browser." })).toBeVisible(AFTER_RELOAD);
  const cookies = await context.cookies();
  expect(cookies.find((cookie) => cookie.name === "deltalab_lang")?.value).toBe("en");

  // The app reads the same choice, and the server answers in English too.
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
  await page.getByLabel("Username").fill("nobody-here");
  await page.getByLabel("Password").fill("wrong-pass-1");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("alert")).toHaveText("Wrong username or password.");

  await page.getByRole("combobox", { name: "Language" }).selectOption("tt");
  await expect(page.getByRole("heading", { name: "Керү" })).toBeVisible(AFTER_RELOAD);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Керү" })).toBeVisible();

  await page.getByRole("combobox", { name: "Тел" }).selectOption("ru");
  await expect(page.getByRole("heading", { name: "Вход" })).toBeVisible(AFTER_RELOAD);
});
