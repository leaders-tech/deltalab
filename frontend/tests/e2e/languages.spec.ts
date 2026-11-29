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
  test.use({ locale: "kk-KZ" });

  test("first visit follows the browser language", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Браузердегі физика зертханасы." })).toBeVisible(AFTER_RELOAD);
    await expect(page.locator("html")).toHaveAttribute("lang", "kk");
  });
});

test.describe("a browser language the site does not have", () => {
  test.use({ locale: "de-DE" });

  test("falls back to Russian", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Лаборатория физики в браузере." })).toBeVisible(AFTER_RELOAD);
    await expect(page.locator("html")).toHaveAttribute("lang", "ru");
  });
});

test("the language menu switches the site and the choice is remembered", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Лаборатория физики в браузере." })).toBeVisible();

  await page.getByRole("button", { name: "Язык: Русский" }).click();
  const menu = page.getByRole("menu", { name: "Язык" });
  await expect(menu.getByRole("menuitemradio")).toHaveText(["Русский", "English", "Қазақша"]);
  await expect(menu.locator(".flag svg")).toHaveCount(3);
  await menu.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en", AFTER_RELOAD);
  await expect(page.getByRole("heading", { name: "A physics lab in your browser." })).toBeVisible(AFTER_RELOAD);
  const cookies = await context.cookies();
  expect(cookies.find((cookie) => cookie.name === "deltalab_lang")?.value).toBe("en");

  // The app reads the same choice, and the server answers in English too.
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
  // The menu stays closed until the button is pressed (the app has no global [hidden] rule).
  await expect(page.getByRole("menu")).toBeHidden();
  await page.getByLabel("Username").fill("nobody-here");
  await page.getByLabel("Password").fill("wrong-pass-1");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("alert")).toHaveText("Wrong username or password.");

  await page.getByRole("button", { name: "Language: English" }).click();
  await page.getByRole("menuitemradio", { name: "Қазақша" }).click();
  await expect(page.getByRole("heading", { name: "Кіру" })).toBeVisible(AFTER_RELOAD);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Кіру" })).toBeVisible();

  // The keyboard works too: open with the arrow, pick with Enter.
  await page.getByRole("button", { name: "Тіл: Қазақша" }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitemradio", { name: "Русский" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Вход" })).toBeVisible(AFTER_RELOAD);
});
