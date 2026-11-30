/* Exercises each mechanics assignment and its saved student notes in all languages. Edit when the bench or tasks change. */
import { expect, test, type Page } from "@playwright/test";
import { ru } from "../../src/shared/locales/ru";
import { en } from "../../src/shared/locales/en";
import { kk } from "../../src/shared/locales/kk";

type Messages = typeof en;
const cases = [
  { id: "spring", lang: "ru", m: ru },
  { id: "friction", lang: "en", m: en },
  { id: "lever", lang: "kk", m: kk },
  { id: "incline", lang: "ru", m: ru },
] as const;

async function openProject(page: Page, lang: string) {
  await page.goto("/register");
  await page.getByLabel("Логин").fill(`task${Date.now() % 10000000}${Math.floor(Math.random() * 1000)}`);
  await page.getByLabel("Пароль", { exact: true }).fill("pendulum-2026");
  await page.getByLabel("Пароль ещё раз").fill("pendulum-2026");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await page.getByRole("button", { name: "Создать новый проект" }).click();
  await page.getByRole("button", { name: /Свободная механика/ }).click();
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  await expect(page.locator(".mechanics-canvas canvas")).toBeVisible();
  if (lang !== "ru") {
    await page.evaluate((value) => localStorage.setItem("deltalab_lang", value), lang);
    await page.reload();
  }
}
async function add(page: Page, m: Messages, key: keyof Messages) {
  await page.getByRole("button", { name: `${m[key]} +`, exact: true }).click();
}

for (const scenario of cases) {
  test(`${scenario.id}: operate equipment and restore a manual record (${scenario.lang})`, async ({ page }) => {
    const { m, id, lang } = scenario;
    await openProject(page, lang);
    await page.getByRole("combobox", { name: m["mechanics.chooseTask"], exact: true }).selectOption(id);
    if (id === "spring") {
      for (const item of ["mechanics.item.stand", "mechanics.item.clamp", "mechanics.item.hooks", "mechanics.item.weights", "mechanics.item.springs", "mechanics.item.ruler"] as const) await add(page, m, item);
      const selection = page.getByLabel(m["mechanics.selection"]);
      const weightOption = selection.locator("option").filter({ hasText: m["mechanics.item.weights"] }).first();
      await selection.selectOption(await weightOption.getAttribute("value") ?? "");
      await page.getByLabel(m["mechanics.weightTarget"]).selectOption("spring");
      await page.getByRole("button", { name: m["mechanics.attachWeight"], exact: true }).click();
      await page.getByRole("button", { name: m["mechanics.springConnect"] }).click();
      await expect(page.getByText(/1 × 100/)).toBeVisible();
      await page.getByRole("button", { name: m["mechanics.spring.start"], exact: true }).click();
      await expect(page.getByRole("img", { name: m["mechanics.spring.apparatus"] })).toBeVisible();
    } else if (id === "lever") {
      await add(page, m, "mechanics.item.lever");
      await add(page, m, "mechanics.item.ruler");
      await add(page, m, "mechanics.item.weights");
      await page.getByLabel(m["mechanics.weightTarget"]).selectOption("leverLeft");
      await page.getByRole("button", { name: m["mechanics.attachWeight"], exact: true }).click();
      await page.getByLabel(m["mechanics.lever.armLeft"]).fill("3");
      await expect(page.getByLabel(m["mechanics.lever.armLeft"])).toHaveValue("3");
      await page.getByRole("button", { name: m["mechanics.start"], exact: true }).last().click();
    } else {
      for (const item of ["mechanics.item.incline", "mechanics.item.block", "mechanics.item.dynamometer", "mechanics.item.ruler"] as const) await add(page, m, item);
      await page.getByRole("button", { name: m["mechanics.connect"], exact: true }).click();
      await page.getByRole("button", { name: m["mechanics.gaugeConnect"], exact: true }).click();
      if (id === "friction") await page.getByLabel(m["mechanics.angle"]).fill("0");
      await expect(page.getByRole("img", { name: m["mechanics.gauge.label"] })).toBeVisible();
      await page.getByRole("button", { name: m["mechanics.start"], exact: true }).first().click();
    }
    // Record an observed setup setting, not a fabricated measurement or calculated result.
    const observed = id === "spring" ? "1" : id === "lever" ? "3" : await page.getByLabel(m["mechanics.angle"]).inputValue();
    const task = page.locator(".mechanics-tasks");
    await task.getByRole("button", { name: m["mechanics.addColumn"] }).click();
    await task.getByLabel(`${m["mechanics.column"]} 1`).fill("setup");
    await task.getByRole("button", { name: m["mechanics.addRow"] }).click();
    await task.getByLabel("setup 1").fill(observed);
    await expect(page.getByText(m["mechanics.saved"], { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("combobox", { name: m["mechanics.chooseTask"], exact: true })).toHaveValue(id);
    await expect(page.getByLabel("setup 1")).toHaveValue(observed);
  });
}
