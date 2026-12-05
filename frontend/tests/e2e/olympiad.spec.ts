/*
This file checks the olympiad preparation in the browser: a student goes from "Мои проекты" by the tab "Обучение"
to the topic list, opens § 2.1, moves the ruler, gets the magnifiers only as a hint after a reading that does not fit
the box, fills Table 1 by the rules, checks it and checks the volume.
Edit this file when the olympiad pages or the § 2.1 flow change.
Copy a test pattern here when another olympiad topic gets its own flow.
*/

import { expect, test, type Locator } from "@playwright/test";

type Place = { zero: number; across: number };
type OlympDebug = { rulerScreenPoint: () => { x: number; y: number }; place: () => Place; settled: () => boolean };
type DebugCanvas = HTMLCanvasElement & { olympDebug: OlympDebug };

const place = (canvas: Locator) => canvas.evaluate((c) => (c as DebugCanvas).olympDebug.place());
const settled = (canvas: Locator) => canvas.evaluate((c) => (c as DebugCanvas).olympDebug.settled());

const COLUMNS = [
  { hint: "длина", name: "a", values: ["51,5", "52,0", "51,5"], mean: "51,7" },
  { hint: "ширина", name: "b", values: ["36,0", "37,0", "36,5"], mean: "36,5" },
  { hint: "высота", name: "c", values: ["15,0", "14,5", "15,0"], mean: "14,8" },
];

test("student fills the table of § 2.1 and gets the volume of the matchbox", async ({ page }) => {
  const username = `ol${Date.now() % 1_000_000}${Math.floor(Math.random() * 100)}`;
  await page.goto("/register");
  await page.getByLabel("Логин").fill(username);
  await page.getByLabel("Пароль", { exact: true }).fill("matchbox-2026");
  await page.getByLabel("Пароль ещё раз").fill("matchbox-2026");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page.getByRole("heading", { name: "Мои проекты" })).toBeVisible();

  // Projects and learning are two tabs (#41).
  await page.getByRole("navigation", { name: "Разделы" }).getByRole("link", { name: "Обучение" }).click();
  await expect(page).toHaveURL(/\/olympiad$/);
  await expect(page.getByRole("heading", { name: "Подготовка к экспериментальной части олимпиад по физике" })).toBeVisible();
  await page.getByRole("link", { name: "Таблицы" }).click();
  await expect(page).toHaveURL(/\/olympiad\/2-1$/);

  // The ruler is dragged in 3D and moved by the arrow keys; the box turns onto its side for the height.
  const canvas = page.locator(".olymp-stage canvas");
  await canvas.scrollIntoViewIfNeeded();
  // No magnifiers in a real experiment: they are hidden until the readings do not fit the box (#38).
  await expect(page.getByText("Лупа: левый край")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Показать лупы" })).toHaveCount(0);
  // Only the dev server exposes the ruler position (the Docker e2e run uses a production build).
  if (await canvas.evaluate((c) => "olympDebug" in c)) {
    await expect.poll(() => settled(canvas), { timeout: 20_000 }).toBe(true);
    const before = await place(canvas);
    const point = await canvas.evaluate((c) => (c as DebugCanvas).olympDebug.rulerScreenPoint());
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + point.x, box.y + point.y);
    await page.mouse.down();
    await page.mouse.move(box.x + point.x + 40, box.y + point.y + 25, { steps: 8 });
    await page.mouse.up();
    const dragged = await place(canvas);
    expect(dragged.zero).toBeGreaterThan(before.zero + 2);
    expect(Math.abs(dragged.across - before.across)).toBeGreaterThan(1);
    await canvas.focus();
    await page.keyboard.press("ArrowRight");
    expect((await place(canvas)).zero).toBeCloseTo(dragged.zero + 0.1, 5);
  }
  await page.getByRole("button", { name: /Высота/ }).click();
  await expect(page.getByText("Для высоты коробок положили на бок")).toBeVisible();

  // The mouse over the first row lights up neither the row nor the merged cell «Результаты измерений» (#42).
  const results = page.locator(".olymp-data th[rowspan]");
  await page.locator(".olymp-data tbody tr").first().locator("th.olymp-n").hover();
  await expect(page.locator(".olymp-data tbody tr").first()).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(results).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

  // An empty table gets no ticks (#36), and the volume message keeps a gap from the form (#37).
  await page.getByRole("button", { name: "Проверить таблицу" }).click();
  await expect(page.locator(".olymp-check li.ok")).toHaveCount(0);
  await page.getByRole("textbox", { name: /Объём/ }).fill("17");
  await page.getByRole("button", { name: "Проверить объём" }).click();
  const needTable = page.getByText("Сначала заполните таблицу без ошибок: объём считают по средним из неё.");
  await expect(needTable).toBeVisible();
  const form = (await page.locator(".olymp-volume").boundingBox())!;
  expect((await needTable.boundingBox())!.y - (form.y + form.height)).toBeGreaterThanOrEqual(12);

  // A reading that cannot be this box offers the magnifiers as a hint.
  await page.getByLabel("Обозначение величины, столбец «длина»").fill("a");
  await page.getByLabel("Единица измерения, столбец «длина»").selectOption("mm");
  await page.getByLabel("a, измерение 1").fill("61,5");
  await page.getByRole("button", { name: "Проверить таблицу" }).click();
  // Only a warning «!» that says which way the reading is off (#44, #45).
  const warning = page.locator(".olymp-check li.warn", { hasText: "«61,5» в столбце «a» больше, чем этот коробок в любом месте" });
  await expect(warning).toBeVisible();
  await page.getByRole("button", { name: "Показать лупы" }).click();
  await expect(page.getByText("Лупа: левый край")).toBeVisible();
  await expect(page.getByText("Лупа: правый край")).toBeVisible();

  for (const column of COLUMNS) {
    await page.getByLabel(`Обозначение величины, столбец «${column.hint}»`).fill(column.name);
    await page.getByLabel(`Единица измерения, столбец «${column.hint}»`).selectOption("mm");
    for (let n = 0; n < 3; n += 1) await page.getByLabel(`${column.name}, измерение ${n + 1}`).fill(column.values[n]);
    await page.getByLabel(`${column.name}, среднее`).fill(column.mean);
    await page.getByLabel(`${column.name}, приборная погрешность`).fill("0,5");
  }
  await page.getByRole("button", { name: "Проверить таблицу" }).click();
  await expect(page.getByText("Таблица оформлена правильно. Теперь посчитайте объём.")).toBeVisible();

  await page.getByRole("textbox", { name: /Объём/ }).fill("28,0");
  await page.getByRole("button", { name: "Проверить объём" }).click();
  await expect(page.getByText(/Настоящий объём коробка попадает в ваш интервал/)).toBeVisible();

  // The review of the result is by the table, and the button under the volume leads to it (#45).
  const review = page.getByRole("region", { name: "Разбор результата" });
  await expect(review).toBeVisible();
  await expect(review.getByText(/Больше всего в погрешность объёма вносит «c»/)).toBeVisible();
  await page.getByRole("button", { name: "Разбор результата — у таблицы" }).click();
  await expect(review).toBeFocused();
  await expect(review).toBeInViewport();

  // The work stays after a reload.
  await page.reload();
  // The topic page and three.js load again after the reload: give them time on a slow computer.
  await expect(page.getByLabel("b, измерение 2")).toHaveValue("37,0", { timeout: 20_000 });
});
