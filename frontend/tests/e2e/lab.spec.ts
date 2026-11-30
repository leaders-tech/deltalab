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

async function createLegacy(page: Page, title: string) {
  const id = await page.evaluate(async (name) => {
    const response = await fetch("/api/projects/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ template: "pendulum", title: name }),
    });
    if (!response.ok) throw new Error("Could not create legacy fixture");
    return (await response.json()).data.project.id as number;
  }, title);
  await page.goto(`/projects/${id}`);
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

  await createLegacy(page, "Маятник e2e");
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
  await page.getByLabel("Длина l, см").fill("62,2");
  await page.getByRole("button", { name: "Записать в журнал" }).click();
  await expect(page.getByText(/Записано:/)).toBeVisible();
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
  await createLegacy(page, "Маятник мышью");
  await expect(page).toHaveURL(/\/projects\/\d+$/);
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

  await page.getByRole("button", { name: /Мой аккаунт/ }).click();
  await page.getByRole("button", { name: "Выйти" }).click();
  // Wait for the logout to finish: leaving the page at once can cancel the request (a slow run failed this way).
  await expect(page.getByRole("button", { name: /Мой аккаунт/ })).toBeHidden();
  await page.goto("/projects");
  await expect(page.getByRole("heading", { name: "Вход" })).toBeVisible();
});

test("legacy project can be copied explicitly and new projects use v2", async ({ page }) => {
  await signUp(page);
  const source = await page.evaluate(async () => {
    const post = async (path: string, data: object) => {
      const response = await fetch(`/api/projects/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      if (!response.ok) throw new Error(`Fixture ${path} failed`);
      return (await response.json()).data;
    };
    const { project } = await post("create", { template: "pendulum", title: "Старый опыт" });
    await post("save", { id: project.id, state: { v: 1, measurements: [], note: "original" } });
    return (await post("get", { id: project.id })).project;
  });
  const saves: number[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/projects/save")) {
      const data = request.postDataJSON() as { id: number };
      saves.push(data.id);
    }
  });
  const readOriginal = async () =>
    page.evaluate(async (id) => {
      const response = await fetch("/api/projects/get", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      return (await response.json()).data.project;
    }, source.id);
  await page.goto(`/projects/${source.id}`);
  await expect(page.locator(".labbar")).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1000); // Beyond the autosave debounce.
  expect(saves).not.toContain(source.id);
  expect(await readOriginal()).toEqual(source);
  await page.reload();
  await expect(page.locator(".labbar")).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1000);
  expect(saves).not.toContain(source.id);
  expect(await readOriginal()).toEqual(source);
  await page.goto("/projects");
  const card = page.locator("article.project-card", { hasText: "Старый опыт" });
  const copyResponse = page.waitForResponse((response) => response.url().endsWith("/api/projects/copy"));
  await card.getByRole("button", { name: "Создать копию в новом дизайне" }).click();
  const copied = (await (await copyResponse).json()).data.project;
  expect(copied.id).not.toBe(source.id);
  expect(copied.template).toBe("pendulum-v2");
  expect(copied.state).toEqual(source.state);
  await expect(page).toHaveURL(new RegExp(`/projects/${copied.id}$`));
  await page.getByRole("button", { name: /Начать эксперимент/ }).click();
  await page.getByRole("button", { name: /Таблица/ }).click();
  await page.getByRole("button", { name: "Добавить строку" }).click();
  await expect.poll(() => saves.includes(copied.id)).toBe(true);
  expect(saves).not.toContain(source.id);
  expect(await readOriginal()).toEqual(source);

  await page.goto("/projects");
  await page.getByRole("button", { name: "Новый проект" }).click();
  const createResponse = page.waitForResponse((response) => response.url().endsWith("/api/projects/create"));
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  const fresh = (await (await createResponse).json()).data.project;
  expect(fresh.template).toBe("pendulum-v2");
  expect(fresh.state).toEqual({ v: 2 });
  await expect(page).toHaveURL(new RegExp(`/projects/${fresh.id}$`));
});

test("v2 manual work survives reload", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: "Новый проект" }).click();
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  await page.getByRole("button", { name: /Начать эксперимент/ }).click();
  await page.getByRole("button", { name: /Таблица/ }).click();
  await expect(page.getByRole("table").locator("tbody tr")).toHaveCount(0);
  await page.getByRole("button", { name: "Добавить столбец" }).click();
  await page.getByRole("button", { name: "Добавить строку" }).click();
  await page.getByLabel("Длина 1").fill("0,25");
  await page.getByRole("button", { name: /График/ }).click();
  await expect(page.locator(".v2-chart circle")).toHaveCount(0);
  await page.getByLabel("Добавить точку X").fill("0,25");
  await page.getByLabel("Добавить точку Y").fill("1,006");
  await page.getByRole("button", { name: "Добавить точку" }).click();
  await page.getByLabel("Первая опора X").fill("0");
  await page.getByLabel("Первая опора Y").fill("0");
  await page.getByLabel("Вторая опора X").fill("1");
  await page.getByLabel("Вторая опора Y").fill("4");
  await page.getByRole("button", { name: /Вывод/ }).click();
  const example = page.getByRole("button", { name: "Открыть пример решения" });
  await expect(example).toBeDisabled();
  await page.getByLabel("Результат", { exact: true }).fill("9,8");
  await page.getByLabel("Что повлияло на точность?").fill("Время реакции");
  await expect(example).toBeEnabled();
  await example.click();
  await expect(page.getByText("Пример использует отдельные данные, не ваши измерения.")).toBeVisible();
  await expect(page.getByText("Сохранено", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Результат", { exact: true })).toHaveValue("9,8");
  await page.getByRole("button", { name: /Таблица/ }).click();
  await expect(page.getByLabel("Длина 1")).toHaveValue("0,25");
  await page.getByRole("button", { name: /График/ }).click();
  await expect(page.getByLabel("Точка 1 X")).toHaveValue("0,25");
  await expect(page.getByLabel("Вторая опора Y")).toHaveValue("4");
});

test("v2 lab: the usual logo, a panel that folds away, and a graph scale chosen by the student", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: "Новый проект" }).click();
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/\d+$/);

  // Report #17: the same logo as in the top bar of the site, next to the quick panel button.
  const header = page.locator(".v2-header");
  await expect(header.getByRole("link", { name: "К моим проектам" }).locator("svg.logo-full")).toBeVisible();
  await expect(header.getByRole("button", { name: "Быстрая панель" })).toBeVisible();
  await expect(header).not.toContainText("Δ");

  // Report #19: the panel over the 3D scene folds into a button and comes back.
  await page.getByRole("button", { name: /Начать эксперимент/ }).click();
  const panel = page.locator("#v2-panel");
  await expect(panel.getByRole("heading", { name: "Оборудование" })).toBeVisible();
  await panel.getByRole("button", { name: "Свернуть панель" }).click();
  await expect(panel).toBeHidden();
  const expand = page.getByRole("button", { name: "Оборудование — развернуть" });
  await expect(expand).toBeVisible();
  await expect(expand).toBeFocused();
  await expand.click();
  await expect(panel.getByRole("heading", { name: "Оборудование" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Свернуть панель" })).toBeFocused();
  await expect(expand).toBeHidden();

  // Report #21: no numbers on the axes until the student says what one cell is worth; a click is read off the paper.
  await page.getByRole("button", { name: /График/ }).click();
  const chart = page.locator("svg.v2-chart");
  await expect(chart.getByText("Задайте, чему равна одна клетка по каждой оси")).toBeVisible();
  await chart.click({ position: { x: 200, y: 100 } });
  await expect(page.getByLabel("Точка 1 X")).toHaveCount(0);
  await page.getByLabel("Одна клетка по X").fill("0,1");
  await page.getByLabel("Одна клетка по Y").fill("0,5");
  await expect(chart.getByText("Задайте, чему равна одна клетка по каждой оси")).toHaveCount(0);
  await expect(chart.getByText("2,5", { exact: true })).toBeVisible();
  const box = (await chart.boundingBox())!;
  // The middle of the paper: x = 5 cells of 0,1, y = 2,5 cells of 0,5.
  await chart.click({ position: { x: box.width * (310 / 600), y: box.height * (155 / 330) } });
  await expect(page.getByLabel("Точка 1 X")).toHaveValue(/^0,5\d$/);
  await expect(page.getByLabel("Точка 1 Y")).toHaveValue(/^1,2\d$/);
});
