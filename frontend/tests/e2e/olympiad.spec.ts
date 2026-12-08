/*
This file checks the olympiad preparation in the browser: a student goes from "Мои проекты" by the tab "Обучение"
to the topic list, opens § 2.1, moves the ruler, gets the magnifiers only as a hint after a reading that does not fit
the box, fills Table 1 by the rules, checks it and checks the volume. In § 2.2 the student takes the jug with the mouse
held on it, tilts it with the arrow keys and puts it down (the pouring itself is tested in src/lab3d/ and by hand in the
browser; here the saved portions are put into the browser), opens the 3D window on the whole screen, fills Table 2, sets the
axes on the millimetre paper, draws the line by hand and gets the shape of the vase. In § 2.3 the student presses the keys
of the calculator with the mouse and from the keyboard, takes the pencil, and writes the right record.
Edit this file when the olympiad pages or the § 2.1, § 2.2 or § 2.3 flow change.
Copy a test pattern here when another olympiad topic gets its own flow.
*/

import { expect, test, type Locator, type Page } from "@playwright/test";
import { readingAt } from "../../src/olympiad/vase";

type Place = { zero: number; across: number };
type OlympDebug = { rulerScreenPoint: () => { x: number; y: number }; place: () => Place; settled: () => boolean };
type DebugCanvas = HTMLCanvasElement & { olympDebug: OlympDebug };

type BodyState = { x: number; y: number; z: number; lean: number; state: string };
type VaseDebug = {
  volume: () => number;
  level: () => number;
  settled: () => boolean;
  screen: (name: string, local?: [number, number, number]) => { x: number; y: number } | null;
  body: (name: string) => BodyState | null;
};
type VaseCanvas = HTMLCanvasElement & { vaseDebug: VaseDebug };

const place = (canvas: Locator) => canvas.evaluate((c) => (c as DebugCanvas).olympDebug.place());
const settled = (canvas: Locator) => canvas.evaluate((c) => (c as DebugCanvas).olympDebug.settled());

const COLUMNS = [
  { hint: "длина", name: "a", values: ["51,5", "52,0", "51,5"], mean: "51,7" },
  { hint: "ширина", name: "b", values: ["36,0", "37,0", "36,5"], mean: "36,5" },
  { hint: "высота", name: "c", values: ["15,0", "14,5", "15,0"], mean: "14,8" },
];

async function register(page: Page, prefix: string) {
  const username = `${prefix}${Date.now() % 1_000_000}${Math.floor(Math.random() * 100)}`;
  await page.goto("/register");
  await page.getByLabel("Логин").fill(username);
  await page.getByLabel("Пароль", { exact: true }).fill("matchbox-2026");
  await page.getByLabel("Пароль ещё раз").fill("matchbox-2026");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page.getByRole("heading", { name: "Мои проекты" })).toBeVisible();
}

test("student fills the table of § 2.1 and gets the volume of the matchbox", async ({ page }) => {
  await register(page, "ol");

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

test("student pours water into the vase of § 2.2, draws the graph and gets the shape of the vase", async ({ page }) => {
  // Eight portions poured by tilting the vessels take their real time.
  test.setTimeout(240_000);
  await register(page, "gr");
  await page.getByRole("navigation", { name: "Разделы" }).getByRole("link", { name: "Обучение" }).click();
  await page.getByRole("link", { name: "Графики" }).click();
  await expect(page).toHaveURL(/\/olympiad\/2-2$/);

  // Every thing is taken with the mouse held on it and leaned with the arrow keys; letting go puts it on the table.
  const canvas = page.locator(".olymp-stage canvas");
  await canvas.scrollIntoViewIfNeeded();
  const debug = await canvas.evaluate((c) => "vaseDebug" in c);
  if (debug) {
    const box = (await canvas.boundingBox())!;
    const at = await canvas.evaluate((c) => (c as VaseCanvas).vaseDebug.screen("jug", [0, 60, 0]));
    await page.mouse.move(box.x + at!.x, box.y + at!.y);
    await page.mouse.down();
    await expect(page.getByRole("status").filter({ hasText: "В руке" })).toHaveText("В руке: кувшин");
    await page.mouse.move(box.x + at!.x + 90, box.y + at!.y - 40, { steps: 8 });
    await page.keyboard.down("ArrowLeft");
    await page.waitForTimeout(600);
    await page.keyboard.up("ArrowLeft");
    await expect.poll(() => canvas.evaluate((c) => (c as VaseCanvas).vaseDebug.body("jug")!.state)).toBe("held");
    expect(await canvas.evaluate((c) => (c as VaseCanvas).vaseDebug.body("jug")!.lean)).toBeGreaterThan(0.2);
    await page.mouse.up();
    await expect.poll(() => canvas.evaluate((c) => (c as VaseCanvas).vaseDebug.settled()), { timeout: 20_000 }).toBe(true);
    expect(await canvas.evaluate((c) => (c as VaseCanvas).vaseDebug.body("jug")!.y)).toBeCloseTo(0, 3);
  }
  await expect(page.getByRole("button", { name: /Взять|Поставить/ })).toHaveCount(0);

  // Eight portions as a student pours them (each a little different): the work kept in this browser is read again.
  const portions = [40, 41, 39, 40, 42, 38, 40, 41];
  const pours = portions.map((_, i) => portions.slice(0, i + 1).reduce((sum, value) => sum + value, 0) + 0.3 * i);
  await page.evaluate((list) => {
    const state = JSON.parse(localStorage.getItem("deltalab_olymp_2-2") ?? "{}");
    localStorage.setItem("deltalab_olymp_2-2", JSON.stringify({ ...state, pours: list, vase: list[list.length - 1], cylinder: 0 }));
  }, pours);
  await page.reload();
  await expect(page.getByRole("status").filter({ hasText: "Порций в вазе" })).toHaveText("Порций в вазе: 8");
  await canvas.scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Глаза на уровень воды в вазе" }).click();
  // Only the dev server exposes the water level (the Docker e2e run uses a production build).
  if (await canvas.evaluate((c) => "vaseDebug" in c)) {
    await expect.poll(() => canvas.evaluate((c) => (c as VaseCanvas).vaseDebug.settled()), { timeout: 20_000 }).toBe(true);
    const level = await canvas.evaluate((c) => (c as VaseCanvas).vaseDebug.level());
    expect(level - 5).toBeCloseTo(readingAt(pours[7]), 1);
  }

  // The 3D window opens on the whole screen with its controls, and the page under it does not scroll.
  await page.getByRole("button", { name: "На весь экран" }).first().click();
  await expect(page.locator(".olymp-ruler.olymp-full")).toBeVisible();
  await expect(page.locator(".olymp-full").getByRole("button", { name: "Расставить стол" })).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/no-scroll/);
  await page.getByRole("button", { name: "Выйти из полноэкранного режима" }).click();
  await expect(page.locator(".olymp-full")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveClass(/no-scroll/);

  // Table 2: the volume added up from the cylinder (10² cm³) and the levels read to 0,5 mm.
  const volumes = pours.map((ml) => (ml / 100).toFixed(2).replace(".", ","));
  const readings = pours.map((ml) => (Math.round(readingAt(ml) * 2) / 2).toFixed(1).replace(".", ","));
  for (let n = 1; n <= 8; n += 1) {
    await page.getByLabel(`Объём V после порции ${n}`).fill(volumes[n - 1]);
    await page.getByLabel(`Уровень h после порции ${n}`).fill(readings[n - 1]);
  }
  await page.getByRole("button", { name: "Проверить таблицу" }).click();
  await expect(page.getByText("Таблица готова. Теперь постройте график.")).toBeVisible();
  await expect(page.getByText("Отсчёты похожи на уровни воды в этой вазе.")).toBeVisible();

  // The axes: V from 0, 1 cm = 0,2 · 10² cm³; h from 10 mm, 1 cm = 5 mm.
  await page.getByLabel("Горизонтальная ось: величина").selectOption("V");
  await page.getByLabel("Горизонтальная ось: начало").fill("0");
  await page.getByLabel("Горизонтальная ось: цена клетки 1 см").selectOption("0.2");
  await page.getByLabel("Вертикальная ось: величина").selectOption("h");
  await page.getByLabel("Вертикальная ось: начало").fill("10");
  await page.getByLabel("Вертикальная ось: цена клетки 1 см").selectOption("5");
  await expect(page.locator(".olymp-paper svg circle")).toHaveCount(16);

  // The line is drawn by hand along the points.
  await page.getByRole("button", { name: "Провести линию" }).click();
  const svg = page.locator(".olymp-paper svg");
  await svg.scrollIntoViewIfNeeded();
  const box = (await svg.boundingBox())!;
  const k = box.width / 200;
  const points = readings.map((text, i) => [20 + (pours[i] / 100 / 0.2) * 10, 130 - ((Number(text.replace(",", ".")) - 10) / 5) * 10]);
  await page.mouse.move(box.x + (points[0][0] - 2) * k, box.y + (points[0][1] + 1) * k);
  await page.mouse.down();
  for (const [x, y] of points) await page.mouse.move(box.x + x * k, box.y + y * k, { steps: 8 });
  await page.mouse.move(box.x + (points[7][0] + 2) * k, box.y + (points[7][1] - 1) * k, { steps: 4 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Проверить график" }).click();
  await expect(page.getByText("График построен по правилам. Ниже — что по нему можно узнать.")).toBeVisible();

  // The shape of the vase from the line, next to the real vase.
  await expect(page.getByRole("img", { name: /Форма вазы, восстановленная по графику/ })).toBeVisible();
  await expect(page.getByText(/По вашей линии радиус вазы в среднем отличается от настоящего на/)).toBeVisible();

  // The work stays after a reload.
  await page.reload();
  await expect(page.getByLabel("Уровень h после порции 8")).toHaveValue(readings[7], { timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Провести заново" })).toBeVisible();
});

type CalcCanvas = HTMLCanvasElement & {
  calcDebug: {
    display: () => string;
    key: (key: string) => { x: number; y: number } | null;
    screen: (name: string, local?: [number, number, number]) => { x: number; y: number } | null;
    body: (name: string) => BodyState | null;
  };
};

test("student presses the keys of the calculator, takes the pencil and writes the right record in § 2.3", async ({ page }) => {
  await register(page, "rc");
  await page.getByRole("navigation", { name: "Разделы" }).getByRole("link", { name: "Обучение" }).click();
  await page.getByRole("link", { name: "Запись результата" }).click();
  await expect(page).toHaveURL(/\/olympiad\/2-3$/);

  const canvas = page.locator(".olymp-stage canvas");
  await canvas.scrollIntoViewIfNeeded();
  // Only the dev server exposes the display and the places of the keys (the Docker e2e run uses a production build).
  if (await canvas.evaluate((c) => "calcDebug" in c)) {
    const box = (await canvas.boundingBox())!;
    const display = () => canvas.evaluate((c) => (c as CalcCanvas).calcDebug.display());
    // The relative error of the first exercise, ΔV / V · 100 %, with the mouse on the keys of the calculator.
    for (const key of ["2", ".", "7", "1", "8", "÷", "8", "7", ".", "4", "5", "1", "9", "×", "1", "0", "0", "="]) {
      const at = await canvas.evaluate((c, name) => (c as CalcCanvas).calcDebug.key(name), key);
      await page.mouse.move(box.x + at!.x, box.y + at!.y);
      await page.mouse.down();
      await page.mouse.up();
    }
    await expect.poll(display).toBe("3.107994223");

    // The keyboard works while the picture has the focus.
    await canvas.focus();
    await page.keyboard.type("C12+3.5=");
    await expect.poll(display).toBe("15.5");

    // The pencil is taken with the mouse held on it, and lies on the table again when let go.
    const pencil = await canvas.evaluate((c) => (c as CalcCanvas).calcDebug.screen("pencil", [0, 3, 0]));
    await page.mouse.move(box.x + pencil!.x, box.y + pencil!.y);
    await page.mouse.down();
    await expect(page.getByRole("status").filter({ hasText: "В руке" })).toHaveText("В руке: карандаш");
    await page.mouse.move(box.x + pencil!.x - 80, box.y + pencil!.y - 30, { steps: 8 });
    await page.mouse.up();
    await expect.poll(() => canvas.evaluate((c) => (c as CalcCanvas).calcDebug.body("pencil")!.state), { timeout: 10_000 }).toBe("rest");
  }

  // The record of the first exercise: the error to one digit, the number to the same place, the unit.
  await page.getByLabel("Число").fill("87");
  await page.getByLabel("Погрешность").fill("3");
  await page.getByLabel("Единица").selectOption("cm3");
  await page.getByRole("button", { name: "Проверить запись" }).click();
  await expect(page.getByText(/Запись верна/)).toBeVisible();
  await expect(page.getByText("Верных записей: 1 из 6")).toBeVisible();
});
