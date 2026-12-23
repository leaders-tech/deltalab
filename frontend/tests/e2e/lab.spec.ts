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
  await page.getByRole("link", { name: "Начать бесплатно" }).first().click();
  await expect(page.getByRole("heading", { name: "Регистрация" })).toBeVisible();
});

test("landing page switches between what there is now and what comes soon", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Свободная лаборатория" })).toBeVisible();
  await page.getByRole("button", { name: "Скоро", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Свободная лаборатория" })).toBeHidden();
  await page.getByRole("button", { name: "Сейчас", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Свободная лаборатория" })).toBeVisible();
});

test("student signs up, builds a pendulum, measures, and the project is saved", async ({ page }) => {
  // The foreword, folding and the full screen add steps with animations: more time on a slow computer.
  test.setTimeout(90_000);
  await signUp(page);
  await expect(page.getByText("Пока нет ни одного проекта")).toBeVisible();

  await page.getByRole("button", { name: "Создать новый проект" }).first().click();
  await page.getByLabel("Название проекта").fill("Маятник e2e");
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/\d+$/);

  // A new project opens with the foreword, as the first sheet of a round (#48).
  const foreword = page.getByRole("dialog", { name: "Математический маятник" });
  await expect(foreword).toBeVisible({ timeout: 20_000 });
  await expect(foreword.getByText(/Определите ускорение свободного падения/)).toBeVisible();
  await expect(foreword.getByText("рулетка, цена деления 1 мм;")).toBeVisible();
  await foreword.getByRole("button", { name: "Начать работу" }).click();
  await expect(foreword).toHaveCount(0);
  // The lab opens wide after it with a short animation.
  await expect(page.locator(".lab-reveal")).toHaveCount(0);
  // It opens again from the top bar and closes with Esc.
  await page.getByRole("button", { name: "Задание" }).click();
  await expect(foreword).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(foreword).toHaveCount(0);

  // The equipment panel folds away and the 3D window takes its place, then it comes back.
  const stage = page.locator(".stage3d");
  const narrow = (await stage.boundingBox())!.width;
  await page.getByRole("button", { name: "Свернуть «Оборудование»" }).click();
  await expect(page.getByRole("button", { name: "Развернуть «Оборудование»" })).toBeVisible();
  await expect.poll(async () => (await stage.boundingBox())!.width).toBeGreaterThan(narrow + 250);
  await expect(page.getByRole("button", { name: "Поставить: Нить" })).not.toBeVisible();
  await page.getByRole("button", { name: "Развернуть «Оборудование»" }).click();
  await expect(page.getByRole("button", { name: "Поставить: Нить" })).toBeVisible();

  // The 3D window with its panel opens on the whole screen.
  await page.getByRole("button", { name: "На весь экран" }).click();
  await expect(page.locator(".lab-grid.lab-full")).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/no-scroll/);
  await page.getByRole("button", { name: "Выйти из полноэкранного режима" }).click();
  await expect(page.locator(".lab-full")).toHaveCount(0);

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
  await page.getByLabel("Длина l, см").fill("62,2");
  await page.getByRole("button", { name: "Записать в журнал" }).click();
  await expect(page.getByText(/Записано:/)).toBeVisible();
  await expect(page.getByRole("table").getByText("62,2")).toBeVisible();

  // The journal folds up to its name and opens again.
  await page.getByRole("button", { name: "Свернуть «Журнал измерений»" }).click();
  await expect(page.getByRole("table").getByText("62,2")).not.toBeVisible();
  await page.getByRole("button", { name: "Развернуть «Журнал измерений»" }).click();
  await expect(page.getByRole("table").getByText("62,2")).toBeVisible();

  await page.getByRole("button", { name: "3. График" }).click();
  await expect(page.getByText(/хотя бы при 3 разных длинах/)).toBeVisible();

  await expect(page.getByText("Сохранено")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "3. График" })).toHaveAttribute("aria-current", "step");
  // The foreword was read: it does not open by itself again.
  await expect(page.getByRole("dialog", { name: "Математический маятник" })).toHaveCount(0);
  await expect(page.getByRole("table").getByText("62,2")).toBeVisible();

  await page.getByRole("link", { name: "← Проекты" }).click();
  await expect(page.getByText("1 измерение")).toBeVisible();
});

type LabDebug = {
  screenPoint: (id: string) => { x: number; y: number };
  mountScreenPoint: (id: string) => { x: number; y: number };
  settled: () => boolean;
};

/** Drag a piece of equipment in the 3D window with the mouse, from where it is to `to` (its mounting place by default). */
async function dragPart(page: Page, id: string, to?: { x: number; y: number }) {
  const canvas = page.locator(".stage3d canvas");
  await expect.poll(() => canvas.evaluate((c) => (c as HTMLCanvasElement & { labDebug: LabDebug }).labDebug.settled()), { timeout: 20_000 }).toBe(true);
  const box = (await canvas.boundingBox())!;
  const point = (fn: "screenPoint" | "mountScreenPoint") =>
    canvas.evaluate((c, [name, part]) => (c as HTMLCanvasElement & { labDebug: LabDebug }).labDebug[name as "screenPoint"](part), [fn, id]);
  const from = await point("screenPoint");
  const target = to ?? (await point("mountScreenPoint"));
  await page.mouse.move(box.x + from.x, box.y + from.y);
  await page.mouse.down();
  await page.mouse.move(box.x + target.x, box.y + target.y, { steps: 12 });
  await page.mouse.up();
}

test("student assembles the pendulum by dragging equipment in 3D", async ({ page }) => {
  // Many drags in a software-rendered 3D window: slow on computers without a graphics card.
  test.setTimeout(180_000);
  await signUp(page);
  await page.getByRole("button", { name: "Создать новый проект" }).first().click();
  await page.getByLabel("Название проекта").fill("Маятник мышью");
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/\d+$/);
  await page.getByRole("button", { name: "Начать работу" }).click();
  // Drags start when the lab has stopped growing after the foreword.
  await expect(page.locator(".lab-reveal")).toHaveCount(0);
  const canvas = page.locator(".stage3d canvas");
  // Only the dev server exposes the 3D positions that this test needs (the Docker e2e run uses a production build).
  test.skip(!(await canvas.evaluate((c) => "labDebug" in c)), "needs the dev server");

  const equipment = page.getByRole("complementary", { name: "Сборка установки" });
  const status = (name: string) => equipment.locator(".equip-item", { hasText: name }).locator(".equip-state");

  // The string cannot go on before the clamp: the 3D window says why, and the coil goes back to the table.
  await expect.poll(() => canvas.evaluate((c) => (c as HTMLCanvasElement & { labDebug: LabDebug }).labDebug.settled()), { timeout: 20_000 }).toBe(true);
  const coil = await canvas.evaluate((c) => (c as HTMLCanvasElement & { labDebug: LabDebug }).labDebug.screenPoint("string"));
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + coil.x, box.y + coil.y);
  await page.mouse.down();
  await page.mouse.move(box.x + coil.x + 40, box.y + coil.y - 120, { steps: 4 });
  await expect(page.locator(".stage-hint")).toContainText("сначала закрепите муфту");
  await page.mouse.up();
  await expect(status("Нить")).toHaveText("на столе");

  for (const [id, name] of [
    ["stand", "Штатив лабораторный"],
    ["clamp", "Муфта с лапкой"],
    ["string", "Нить"],
    ["steel30", "Груз"],
    ["tape", "Рулетка"],
    ["stopwatch", "Секундомер"],
  ]) {
    await dragPart(page, id);
    await expect(status(name)).toHaveText("на месте");
  }
  await expect(page.getByText("Маятник собран.")).toBeVisible();
  await expect(equipment.getByRole("button", { name: /Стальной шар/ })).toHaveAttribute("aria-pressed", "true");

  // Another ball dropped on the string replaces the hanging one.
  await dragPart(page, "wood30");
  await expect(equipment.getByRole("button", { name: /Деревянный шар/ })).toHaveAttribute("aria-pressed", "true");

  // Pulling the stopwatch away from its place puts it back on the table.
  const watch = await canvas.evaluate((c) => (c as HTMLCanvasElement & { labDebug: LabDebug }).labDebug.screenPoint("stopwatch"));
  await dragPart(page, "stopwatch", { x: watch.x + 150, y: watch.y + 30 });
  await expect(status("Секундомер")).toHaveText("на столе");

  // The assembled setup is saved.
  await expect(page.getByText("Сохранено")).toBeVisible();
  await page.reload();
  await expect(status("Рулетка")).toHaveText("на месте", { timeout: 15_000 });
  await expect(status("Секундомер")).toHaveText("на столе");
});

test("refresh cookie restores the session, logout ends it", async ({ page, context }) => {
  await signUp(page);
  const cookies = await context.cookies();
  expect(cookies.find((cookie) => cookie.name === "deltalab_access")).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });
  expect(cookies.find((cookie) => cookie.name === "deltalab_refresh")).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/api/auth" });
  await context.clearCookies({ name: "deltalab_access" });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Мои проекты" })).toBeVisible();

  await page.getByRole("button", { name: "Быстрая панель" }).click();
  await page.getByRole("button", { name: "Выйти" }).click();
  // Wait until the logout has finished: leaving the page at once could cancel the request.
  await expect(page.getByRole("heading", { name: "Вход" })).toBeVisible();
  await page.goto("/projects");
  await expect(page.getByRole("heading", { name: "Вход" })).toBeVisible();
});
