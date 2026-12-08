/*
This file checks the free lab in the browser: a new project of the free lab, objects put on the table from the catalogue,
moved by the keys and by the mouse, undone, run with the physics and brought back to the start exactly, saved and opened
again, removed.
Edit this file when the free lab (src/pages/FreeLabPage.tsx, src/freelab/) changes.
*/

import { expect, test, type Page } from "@playwright/test";

type FreeCanvas = HTMLCanvasElement & {
  freeDebug: {
    ids: () => string[];
    kinds: () => string[];
    places: () => Record<string, { x: number; y: number; z: number }>;
    screen: (id: string) => { x: number; y: number } | null;
    mode: () => string;
    selected: () => string | null;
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
  await page.mouse.move(box.x + at.x - 120, box.y + at.y + 10, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => debug((d) => d.selected())).toBe(ballId);
  const ballAfter = (await debug((d) => d.places()))[ballId];
  expect(ballBefore.x - ballAfter.x).toBeGreaterThan(0.05);
  // Snapped to the grid of 1 cm (nothing else is near).
  expect(Math.abs(ballAfter.x * 100 - Math.round(ballAfter.x * 100))).toBeLessThan(1e-6);

  // Run the physics, then back to the start: everything is exactly where it was arranged.
  const arranged = await debug((d) => d.places());
  await page.keyboard.press("Space");
  await expect(page.getByRole("status").filter({ hasText: "Идёт опыт" })).toBeVisible();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Пауза" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Пауза" })).toBeVisible();
  await page.getByRole("button", { name: "Вернуть к началу" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Сборка" })).toBeVisible();
  const back = await debug((d) => d.places());
  for (const id of [ballId, blockId]) {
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
