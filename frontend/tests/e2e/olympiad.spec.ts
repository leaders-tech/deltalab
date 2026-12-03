/*
This file checks the olympiad preparation in the browser: a student goes from "Мои проекты" by the separate button
to the topic list, opens § 2.1, moves the ruler, fills Table 1 by the rules, checks it and checks the volume.
Edit this file when the olympiad pages or the § 2.1 flow change.
Copy a test pattern here when another olympiad topic gets its own flow.
*/

import { expect, test } from "@playwright/test";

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

  await page.getByRole("link", { name: "Подготовка к олимпиадам" }).click();
  await expect(page).toHaveURL(/\/olympiad$/);
  await expect(page.getByRole("heading", { name: "Подготовка к экспериментальной части олимпиад по физике" })).toBeVisible();
  await page.getByRole("link", { name: "Таблицы" }).click();
  await expect(page).toHaveURL(/\/olympiad\/2-1$/);

  // The ruler moves by dragging and by the arrow keys; the magnifiers follow it.
  const scene = page.getByRole("img", { name: "Спичечный коробок и линейка" });
  await expect(scene).toBeVisible();
  const ruler = page.locator(".olymp-ruler-drag > g[transform]");
  const before = await ruler.getAttribute("transform");
  await scene.scrollIntoViewIfNeeded();
  const box = (await scene.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.35, { steps: 5 });
  await page.mouse.up();
  await expect(ruler).not.toHaveAttribute("transform", before!);
  await page.getByRole("button", { name: /Высота/ }).click();
  await expect(page.getByRole("img", { name: "Лупа: правый край" })).toBeVisible();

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

  // The work stays after a reload.
  await page.reload();
  await expect(page.getByLabel("b, измерение 2")).toHaveValue("37,0");
});
