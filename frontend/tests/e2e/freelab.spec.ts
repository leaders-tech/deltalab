/*
This file checks the free lab in the browser: a new project of the free lab, objects put on the table from the catalogue,
moved by the keys and by the mouse, turned by the ring, undone, raised (Ctrl+↑, Shift with a drag, the height field) so it falls when run,
run with the physics and brought back to the start exactly, saved and opened again, removed. Objects never overlap: a taken
place refuses a drag, a turn and a size, and says what is in the way.
Edit this file when the free lab (src/pages/FreeLabPage.tsx, src/freelab/) changes.
*/

import { expect, test, type Page } from "@playwright/test";

type FreeCanvas = HTMLCanvasElement & {
  freeDebug: {
    ids: () => string[];
    kinds: () => string[];
    places: () => Record<string, { x: number; y: number; z: number }>;
    screen: (id: string, foot?: boolean) => { x: number; y: number } | null;
    mode: () => string;
    selected: () => string | null;
    hook: (id: string) => [number, number, number] | null;
    pickAt: (x: number, y: number) => string | null;
    refused: () => { id: string; by: string | null } | null;
    yaw: (id: string) => number | null;
    ringAt: (angle: number) => { x: number; y: number } | null;
  };
};

async function signUp(page: Page) {
  const username = `free${Date.now() % 1_000_000}${Math.floor(Math.random() * 100)}`;
  await page.goto("/register");
  await page.getByLabel("Логин").fill(username);
  await page.getByLabel("Пароль", { exact: true }).fill("freelab-2026");
  await page.getByLabel("Пароль ещё раз").fill("freelab-2026");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page.getByRole("heading", { name: "Мои проекты" })).toBeVisible();
}

test("student builds a free lab: puts objects, moves them, undoes, runs, brings back, and finds it saved", async ({ page }) => {
  test.setTimeout(180_000);
  await signUp(page);
  await page.getByRole("button", { name: "Создать новый проект" }).first().click();
  await page.getByRole("button", { name: /Свободная лаборатория/ }).click();
  await page.getByLabel("Название проекта").fill("Свободная e2e");
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/\d+$/);

  const canvas = page.locator(".free-stage canvas");
  await expect.poll(() => canvas.evaluate((c) => Boolean((c as FreeCanvas).freeDebug)), { timeout: 60_000 }).toBe(true);
  const debug = <T>(f: (d: FreeCanvas["freeDebug"]) => T) =>
    canvas.evaluate((c, src) => new Function("d", `return (${src})(d)`)((c as FreeCanvas).freeDebug), f.toString()) as Promise<T>;
  await expect(page.getByRole("status").filter({ hasText: "Сборка" })).toBeVisible();

  await page.getByRole("button", { name: "Шар", exact: true }).click();
  await page.getByRole("button", { name: "Брусок", exact: true }).click();
  await expect(page.getByText("На столе: 2 из 60")).toBeVisible();
  const [ballId, blockId] = await debug((d) => d.ids());
  await expect.poll(() => debug((d) => d.selected())).toBe(blockId);

  // The arrow keys move the selected block across the picture (from the front: to the right is +x), 5 mm a press.
  const before = (await debug((d) => d.places()))[blockId];
  await canvas.focus();
  for (let i = 0; i < 4; i += 1) await page.keyboard.press("ArrowRight");
  await expect.poll(async () => (await debug((d) => d.places()))[blockId].x - before.x).toBeCloseTo(0.02, 4);
  // Ctrl+Z takes back the last press.
  await page.keyboard.press("Control+z");
  await expect.poll(async () => (await debug((d) => d.places()))[blockId].x - before.x).toBeCloseTo(0.015, 4);

  // The mouse drags the ball over the table.
  const ballBefore = (await debug((d) => d.places()))[ballId];
  const box = (await canvas.boundingBox())!;
  const at = (await canvas.evaluate((c, id) => (c as FreeCanvas).freeDebug.screen(id), ballId))!;
  await page.mouse.move(box.x + at.x, box.y + at.y);
  await page.mouse.down();
  await page.mouse.move(box.x + at.x - 300, box.y + at.y + 10, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => debug((d) => d.selected())).toBe(ballId);
  const ballAfter = (await debug((d) => d.places()))[ballId];
  expect(ballBefore.x - ballAfter.x).toBeGreaterThan(0.05);
  // Snapped to the grid of 1 cm (nothing else is near).
  expect(Math.abs(ballAfter.x * 100 - Math.round(ballAfter.x * 100))).toBeLessThan(1e-6);

  // Ctrl+↑ (Cmd+↑ on a Mac) raises the selected ball by 1 cm a press; it keeps that height over the table.
  await canvas.focus();
  for (let i = 0; i < 10; i += 1) await page.keyboard.press("Control+ArrowUp");
  await expect.poll(async () => (await debug((d) => d.places()))[ballId].y).toBeCloseTo(0.1, 4);
  await expect(page.getByLabel("Высота над столом, мм")).toHaveValue("100");
  // Shift with a drag lifts it further with the mouse.
  const high = (await canvas.evaluate((c, id) => (c as FreeCanvas).freeDebug.screen(id), ballId))!;
  await page.keyboard.down("Shift");
  await page.mouse.move(box.x + high.x, box.y + high.y);
  await page.mouse.down();
  await page.mouse.move(box.x + high.x, box.y + high.y - 60, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect.poll(async () => (await debug((d) => d.places()))[ballId].y).toBeGreaterThan(0.12);
  // The field puts it at an exact height.
  await page.getByLabel("Высота над столом, мм").fill("150");
  await page.getByLabel("Высота над столом, мм").press("Enter");
  await expect.poll(async () => (await debug((d) => d.places()))[ballId].y).toBeCloseTo(0.15, 4);

  // Run the physics, then back to the start: everything is exactly where it was arranged.
  const arranged = await debug((d) => d.places());
  await page.keyboard.press("Space");
  await expect(page.getByRole("status").filter({ hasText: "Идёт опыт" })).toBeVisible();
  await page.waitForTimeout(1500);
  // The raised ball has fallen onto the table.
  await expect.poll(async () => (await debug((d) => d.places()))[ballId].y, { timeout: 15_000 }).toBeLessThan(0.01);
  await page.getByRole("button", { name: "Пауза" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Пауза" })).toBeVisible();
  await page.getByRole("button", { name: "Вернуть к началу" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Сборка" })).toBeVisible();
  const back = await debug((d) => d.places());
  for (const id of [ballId, blockId]) {
    expect(Math.abs(back[id].y - arranged[id].y)).toBeLessThan(1e-6);
    expect(Math.abs(back[id].x - arranged[id].x)).toBeLessThan(1e-6);
    expect(Math.abs(back[id].z - arranged[id].z)).toBeLessThan(1e-6);
  }

  // The arrangement is saved: it is there again after a reload.
  await expect(page.getByText("Сохранено")).toBeVisible({ timeout: 10_000 });
  await page.reload();
  await expect.poll(() => canvas.evaluate((c) => Boolean((c as FreeCanvas).freeDebug)), { timeout: 60_000 }).toBe(true);
  await expect.poll(() => debug((d) => d.ids().length)).toBe(2);
  const saved = await debug((d) => d.places());
  expect(Math.abs(saved[ballId].x - arranged[ballId].x)).toBeLessThan(1e-6);

  // Select the ball by clicking it and remove it with Delete.
  const ballOnScreen = (await canvas.evaluate((c, id) => (c as FreeCanvas).freeDebug.screen(id), ballId))!;
  await page.mouse.click(box.x + ballOnScreen.x, box.y + ballOnScreen.y);
  await expect.poll(() => debug((d) => d.selected())).toBe(ballId);
  await page.keyboard.press("Delete");
  await expect(page.getByText("На столе: 1 из 60")).toBeVisible();
  await page.getByRole("button", { name: "Управление" }).click();
  await expect(page.getByRole("dialog", { name: "Управление столом" })).toContainText("Сборка стола");
  await page.screenshot({ path: "test-results/freelab.png" });
});

test("student hangs a weight on a spring and a ball on a thread from a stand, runs and brings them back", async ({ page }) => {
  test.setTimeout(180_000);
  await signUp(page);
  await page.getByRole("button", { name: "Создать новый проект" }).first().click();
  await page.getByRole("button", { name: /Свободная лаборатория/ }).click();
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  const canvas = page.locator(".free-stage canvas");
  await expect.poll(() => canvas.evaluate((c) => Boolean((c as FreeCanvas).freeDebug)), { timeout: 60_000 }).toBe(true);
  const debug = <T>(f: (d: FreeCanvas["freeDebug"]) => T) =>
    canvas.evaluate((c, src) => new Function("d", `return (${src})(d)`)((c as FreeCanvas).freeDebug), f.toString()) as Promise<T>;
  const screen = async (id: string, foot = false) =>
    (await canvas.evaluate((c, [i, f]) => (c as FreeCanvas).freeDebug.screen(i as string, f as boolean), [id, foot] as const))!;
  const box = (await canvas.boundingBox())!;

  await page.getByRole("button", { name: "Штатив", exact: true }).click();
  await page.getByRole("button", { name: "Груз", exact: true }).click();
  const [standId, weightId] = await debug((d) => d.ids());
  // Lift the weight 15 cm: the spring will hold it.
  await canvas.focus();
  for (let i = 0; i < 3; i += 1) await page.keyboard.press("Control+Shift+ArrowUp");
  await expect.poll(async () => (await debug((d) => d.places()))[weightId].y).toBeCloseTo(0.15, 3);

  // Step back with the wheel so the raised weight and the arm of the stand are in the picture.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 4; i += 1) await page.mouse.wheel(0, 100);
  await page.waitForTimeout(1500);
  await expect.poll(async () => (await screen(weightId)).y).toBeGreaterThan(20);

  // Spring: the tool, the stand, the weight.
  await page.getByRole("button", { name: "Пружина", exact: true }).click();
  await expect(page.getByText("Нажмите на первый предмет")).toBeVisible();
  let at = await screen(standId, true);
  await page.mouse.click(box.x + at.x, box.y + at.y);
  await expect(page.getByText(/Первый конец: Штатив/)).toBeVisible();
  at = await screen(weightId);
  await page.mouse.click(box.x + at.x, box.y + at.y);
  await expect(page.getByText(/Пружина: Штатив — Груз/)).toBeVisible();
  await page.getByLabel("Жёсткость, Н/м").fill("40");
  await page.getByLabel("Жёсткость, Н/м").press("Enter");

  // Run: the weight swings on the spring; the spring holds it, never farther from the arm than its length and a few
  // stretches mg/k (it would fall to the table and lie there without it).
  const arranged = await debug((d) => d.places());
  const rest = Number(await page.getByLabel("Длина без растяжения, мм").inputValue()) / 1000;
  const reach = async () => {
    const [p, q] = await Promise.all([debug((d) => d.hook(d.ids()[0])), debug((d) => d.hook(d.ids()[1]))]);
    return Math.hypot(p![0] - q![0], p![1] - q![1], p![2] - q![2]);
  };
  await page.getByRole("button", { name: "Запустить" }).click();
  let farthest = 0;
  for (let i = 0; i < 12; i += 1) {
    await page.waitForTimeout(200);
    farthest = Math.max(farthest, await reach());
  }
  expect(farthest).toBeGreaterThan(rest);
  expect(farthest).toBeLessThan(rest + 4 * ((0.1 * 9.81) / 40));
  await page.screenshot({ path: "test-results/freelab-spring.png" });
  await page.getByRole("button", { name: "Пауза" }).click();
  await page.getByRole("button", { name: "Вернуть к началу" }).click();
  const back = await debug((d) => d.places());
  expect(Math.abs(back[weightId].y - arranged[weightId].y)).toBeLessThan(1e-6);

  // Undo takes the spring away; Ctrl+Y brings it back.
  await canvas.focus();
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  await expect(page.getByText(/Пружина: Штатив — Груз/)).toHaveCount(0);
  await page.keyboard.press("Control+y");
  await expect(page.getByText(/Пружина: Штатив — Груз/)).toBeVisible();
  // Removing the weight removes its spring.
  await page.mouse.click(box.x + (await screen(weightId)).x, box.y + (await screen(weightId)).y);
  await page.keyboard.press("Delete");
  await expect(page.getByText(/Пружина: Штатив — Груз/)).toHaveCount(0);
});

test("student hangs two weights over a pulley (the heavier goes down) and a bar on a hinge at a stand", async ({ page }) => {
  test.setTimeout(180_000);
  await signUp(page);
  await page.getByRole("button", { name: "Создать новый проект" }).first().click();
  await page.getByRole("button", { name: /Свободная лаборатория/ }).click();
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  const canvas = page.locator(".free-stage canvas");
  await expect.poll(() => canvas.evaluate((c) => Boolean((c as FreeCanvas).freeDebug)), { timeout: 60_000 }).toBe(true);
  const debug = <T>(f: (d: FreeCanvas["freeDebug"]) => T) => canvas.evaluate((c, src) => new Function("d", `return (${src})(d)`)((c as FreeCanvas).freeDebug), f.toString()) as Promise<T>;
  const screen = async (id: string, foot = false) => (await canvas.evaluate((c, [i, f]) => (c as FreeCanvas).freeDebug.screen(i as string, f as boolean), [id, foot] as const))!;
  const box = (await canvas.boundingBox())!;
  // Clicks a point of the object that is not hidden by another one: around its middle and its foot.
  const click = async (id: string, foot = false) => {
    const tries: { x: number; y: number }[] = [];
    for (const base of [await screen(id, foot), await screen(id, !foot)]) {
      for (const [dx, dy] of [[0, 0], [0, -6], [0, 6], [-6, 0], [6, 0], [0, -12], [-10, -10], [10, -10]]) tries.push({ x: base.x + dx, y: base.y + dy });
    }
    for (const at of tries) {
      if ((await canvas.evaluate((c, [x, y]) => (c as FreeCanvas).freeDebug.pickAt(x, y), [at.x, at.y] as const)) === id) {
        // The page may have scrolled since: where the picture is now.
        const now = (await canvas.boundingBox())!;
        await page.mouse.click(now.x + at.x, now.y + at.y);
        return;
      }
    }
    throw new Error(`no visible point of ${id}`);
  };

  // A pulley and two weights; the second weight made heavier.
  await page.getByRole("button", { name: "Блок", exact: true }).click();
  await page.getByRole("button", { name: "Груз", exact: true }).click();
  await page.getByRole("button", { name: "Груз", exact: true }).click();
  await page.getByLabel("Масса, г").fill("150");
  await page.getByLabel("Масса, г").press("Enter");
  const [pulleyId, lightId, heavyId] = await debug((d) => d.ids());
  // Move the heavier weight 15 cm to the right so the two are not one behind the other in the picture.
  await canvas.focus();
  for (let i = 0; i < 6; i += 1) await page.keyboard.press("Shift+ArrowRight");

  // Lift both weights 15 cm: they will hang on the thread.
  for (const id of [lightId, heavyId]) {
    await click(id);
    await expect.poll(() => debug((d) => d.selected())).toBe(id);
    for (let i = 0; i < 3; i += 1) await page.keyboard.press("Control+Shift+ArrowUp");
  }
  await page.getByRole("button", { name: "Нить через блок" }).click();
  await click(lightId);
  await expect(page.getByText("Теперь нажмите на блок")).toBeVisible();
  // A weight is not a pulley.
  await click(heavyId);
  await expect(page.getByText("Нужен блок: нажмите на блок.")).toBeVisible();
  await click(pulleyId, true);
  await expect(page.getByText(/Теперь нажмите на второй предмет/)).toBeVisible();
  await click(heavyId);
  await expect(page.getByText(/Нить через блок: Груз 1 — Груз 2/)).toBeVisible();

  const before = await debug((d) => d.places());
  await page.getByRole("button", { name: "Запустить" }).click();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Пауза" }).click();
  const after = await debug((d) => d.places());
  // The heavier weight went down, the lighter one up (Atwood's machine).
  expect(before[heavyId].y - after[heavyId].y).toBeGreaterThan(0.01);
  expect(after[lightId].y - before[lightId].y).toBeGreaterThan(0.01);
  await page.getByRole("button", { name: "Вернуть к началу" }).click();

  // A stand and a bar on a hinge at its arm: the bar jumps under the arm and swings when pushed.
  await page.getByRole("button", { name: "Штатив", exact: true }).click();
  await page.getByRole("button", { name: "Брусок", exact: true }).click();
  const ids = await debug((d) => d.ids());
  const standId = ids[3];
  const barId = ids[4];
  await page.getByRole("button", { name: "Шарнир", exact: true }).click();
  // A stand cannot swing.
  await click(standId, true);
  await expect(page.getByText(/прикручены к столу и качаться не могут/)).toBeVisible();
  await click(barId);
  await expect(page.getByText(/будет качаться/)).toBeVisible();
  await click(standId, true);
  await expect(page.getByText(/Шарнир: Брусок — Штатив/)).toBeVisible();
  const hook = (await debug((d) => d.hook(d.ids()[3])))!;
  const top = (await debug((d) => d.hook(d.ids()[4])))!;
  expect(Math.abs(top[0] - hook[0])).toBeLessThan(1e-6);
  expect(hook[1] - top[1]).toBeCloseTo(0.01, 5);
  await page.screenshot({ path: "test-results/freelab-hinge.png" });
});

test("student puts the new shapes and a beaker, turns a roller by its ring, sets a surface, and a ball floats in the water", async ({ page }) => {
  test.setTimeout(180_000);
  await signUp(page);
  await page.getByRole("button", { name: "Создать новый проект" }).first().click();
  await page.getByRole("button", { name: /Свободная лаборатория/ }).click();
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  const canvas = page.locator(".free-stage canvas");
  await expect.poll(() => canvas.evaluate((c) => Boolean((c as FreeCanvas).freeDebug)), { timeout: 60_000 }).toBe(true);
  const debug = <T>(f: (d: FreeCanvas["freeDebug"]) => T) => canvas.evaluate((c, src) => new Function("d", `return (${src})(d)`)((c as FreeCanvas).freeDebug), f.toString()) as Promise<T>;

  for (const name of ["Цилиндр лёжа", "Труба", "Конус", "Призма"]) await page.getByRole("button", { name, exact: true }).click();
  await expect(page.getByText("На столе: 4 из 60")).toBeVisible();
  expect(await debug((d) => d.kinds())).toEqual(["roller", "tube", "cone", "prism"]);

  // The prism is selected: a friction of its own, kept after a reload of the field.
  await page.getByLabel("Коэффициент трения").fill("0,2");
  await page.getByLabel("Коэффициент трения").press("Enter");
  await expect(page.getByLabel("Коэффициент трения")).toHaveValue("0.2");

  // The roller: dragged round its ring by a quarter turn it turns by 90° (steps of 15°).
  const rollerId = (await debug((d) => d.ids()))[0];
  const rollerAt = (await canvas.evaluate((c, id) => (c as FreeCanvas).freeDebug.screen(id, false), rollerId))!;
  const box = (await canvas.boundingBox())!;
  await page.mouse.click(box.x + rollerAt.x, box.y + rollerAt.y);
  await expect.poll(() => debug((d) => d.selected())).toBe(rollerId);
  const along = async (angle: number) => (await canvas.evaluate((c, a) => (c as FreeCanvas).freeDebug.ringAt(a), angle))!;
  const start = await along(-Math.PI / 2);
  await page.mouse.move(box.x + start.x, box.y + start.y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i += 1) {
    const p = await along(-Math.PI / 2 + (i / 12) * (Math.PI / 2));
    await page.mouse.move(box.x + p.x, box.y + p.y);
  }
  await page.mouse.up();
  await expect.poll(() => debug((d) => d.yaw(d.ids()[0]))).toBeCloseTo(Math.PI / 2, 5);
  await expect(page.getByLabel("Поворот, °")).toHaveValue("90");
  // The field turns it to any angle.
  await page.getByLabel("Поворот, °").fill("33,5");
  await page.getByLabel("Поворот, °").press("Enter");
  await expect.poll(() => debug((d) => d.yaw(d.ids()[0]))).toBeCloseTo((33.5 * Math.PI) / 180, 5);

  // A beaker of water and a wooden ball raised over it: run, and the ball falls in and floats.
  await page.getByRole("button", { name: "Стакан с водой", exact: true }).click();
  const beakerId = (await debug((d) => d.ids()))[4];
  const beakerPlace = (await debug((d) => d.places()))[beakerId];
  await page.getByRole("button", { name: "Шар", exact: true }).click();
  const ballId = (await debug((d) => d.ids()))[5];
  await page.getByLabel("Материал").selectOption({ label: "Дерево" });
  await page.getByLabel("Диаметр, мм").fill("40");
  await page.getByLabel("Диаметр, мм").press("Enter");
  // Moved over the beaker by the keys (5 mm a press with Shift... 25 mm), then raised over its rim.
  await canvas.focus();
  const ballPlace = (await debug((d) => d.places()))[ballId];
  for (let i = 0; i < Math.round(Math.abs(beakerPlace.x - ballPlace.x) / 0.025); i += 1) await page.keyboard.press(beakerPlace.x > ballPlace.x ? "Shift+ArrowRight" : "Shift+ArrowLeft");
  for (let i = 0; i < Math.round(Math.abs(beakerPlace.z - ballPlace.z) / 0.025); i += 1) await page.keyboard.press(beakerPlace.z > ballPlace.z ? "Shift+ArrowDown" : "Shift+ArrowUp");
  await page.getByLabel("Высота над столом, мм").fill("230");
  await page.getByLabel("Высота над столом, мм").press("Enter");
  await page.getByRole("button", { name: "Запустить" }).click();
  await page.waitForTimeout(4000);
  await page.getByRole("button", { name: "Пауза" }).click();
  const after = (await debug((d) => d.places()))[ballId];
  // Wood (700 kg/m³) floats: its bottom is under the water (above the bottom of the beaker, 6 mm) but not at the bottom.
  expect(Math.hypot(after.x - beakerPlace.x, after.z - beakerPlace.z)).toBeLessThan(0.05);
  expect(after.y).toBeGreaterThan(0.06);
  expect(after.y).toBeLessThan(0.2);
  await page.screenshot({ path: "test-results/freelab-water.png" });
});

test("an incline is not put onto a lying cylinder: the place is taken, the page says so, and nothing hangs in the air", async ({ page }) => {
  test.setTimeout(180_000);
  await signUp(page);
  await page.getByRole("button", { name: "Создать новый проект" }).first().click();
  await page.getByRole("button", { name: /Свободная лаборатория/ }).click();
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  const canvas = page.locator(".free-stage canvas");
  await expect.poll(() => canvas.evaluate((c) => Boolean((c as FreeCanvas).freeDebug)), { timeout: 60_000 }).toBe(true);
  const debug = <T>(f: (d: FreeCanvas["freeDebug"]) => T) =>
    canvas.evaluate((c, src) => new Function("d", `return (${src})(d)`)((c as FreeCanvas).freeDebug), f.toString()) as Promise<T>;
  const screen = async (id: string) => (await canvas.evaluate((c, i) => (c as FreeCanvas).freeDebug.screen(i), id))!;
  const box = (await canvas.boundingBox())!;
  const drag = async (id: string, dx: number, dy: number) => {
    const at = await screen(id);
    await page.mouse.move(box.x + at.x, box.y + at.y);
    await page.mouse.down();
    await page.mouse.move(box.x + at.x + dx, box.y + at.y + dy, { steps: 20 });
    await page.mouse.up();
  };

  await page.getByRole("button", { name: "Цилиндр лёжа", exact: true }).click();
  await page.getByRole("button", { name: "Наклонная плоскость", exact: true }).click();
  const [rollerId, inclineId] = await debug((d) => d.ids());
  const start = await debug((d) => d.places());

  // The incline is dragged at the cylinder: it stops beside it on the table, and the page says what is in the way.
  await drag(inclineId, 0, 70);
  await expect(page.getByRole("alert")).toHaveText("Здесь занято: мешает «Цилиндр лёжа».");
  expect((await debug((d) => d.refused()))?.by).toBe(rollerId);
  await page.screenshot({ path: "test-results/freelab-taken.png" });
  let places = await debug((d) => d.places());
  expect(places[inclineId].y).toBe(0);
  expect(places[rollerId]).toEqual(start[rollerId]);

  // A turn and a width that would go into the cylinder are refused, the fields show the old values again.
  await page.getByLabel("Поворот, °").fill("90");
  await page.getByLabel("Поворот, °").press("Enter");
  await expect(page.getByRole("alert")).toHaveText("Повернуть нельзя: мешает «Цилиндр лёжа».");
  await expect(page.getByLabel("Поворот, °")).toHaveValue("0");
  await page.getByLabel("Ширина, мм").fill("300");
  await page.getByLabel("Ширина, мм").press("Enter");
  await expect(page.getByRole("alert")).toHaveText("Такой размер здесь не помещается: мешает «Цилиндр лёжа».");
  await expect(page.getByLabel("Ширина, мм")).toHaveValue("120");

  // The experiment runs: the incline stands on the table, the cylinder does not jump (it may roll a little: its foot turns).
  places = await debug((d) => d.places());
  await page.getByRole("button", { name: "Запустить" }).click();
  await page.waitForTimeout(1500);
  const after = await debug((d) => d.places());
  expect(after[inclineId].y).toBe(0);
  expect(Math.abs(after[inclineId].z - places[inclineId].z)).toBeLessThan(1e-6);
  expect(after[rollerId].y).toBeLessThan(0.041);
  await page.getByRole("button", { name: "Вернуть к началу" }).click();

  // The cylinder may be put onto the incline: it lies on the slope, the incline stays on the table.
  const at = await screen(rollerId);
  await page.mouse.click(box.x + at.x, box.y + at.y);
  await expect.poll(() => debug((d) => d.selected())).toBe(rollerId);
  for (let i = 0; i < 3; i += 1) await page.keyboard.press("Shift+ArrowUp");
  places = await debug((d) => d.places());
  expect(places[inclineId].y).toBe(0);
  expect(places[rollerId].z).toBeCloseTo(-0.075, 6);
  expect(places[rollerId].y).toBeGreaterThan(0.05);
  expect(places[rollerId].y).toBeLessThan(0.2);
});
