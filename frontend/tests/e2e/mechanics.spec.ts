/* Checks a mechanics project from assembly and measurement through saving. Edit when this workflow changes. */
import { expect, test } from "@playwright/test";

test("assemble an incline, observe its motion, and restore the project", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Логин").fill(`mech${Date.now() % 10000000}`);
  await page.getByLabel("Пароль", { exact: true }).fill("pendulum-2026");
  await page.getByLabel("Пароль ещё раз").fill("pendulum-2026");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await page.getByRole("button", { name: "Создать новый проект" }).click();
  await page.getByRole("button", { name: /Свободная механика/ }).click();
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  await expect(page.locator(".mechanics-canvas canvas")).toBeVisible();
  for (const name of ["Наклонная плоскость", "Брусок", "Линейка", "Секундомер"]) await page.getByRole("button", { name: `${name} +` }).click();
  await page.getByRole("button", { name: "Соединить брусок с плоскостью" }).click();
  const ruler = page.getByRole("img", { name: /Линейка/ }).last();
  const pointer = ruler.locator("path");
  const before = await pointer.getAttribute("d");
  await page.getByRole("button", { name: "Запустить", exact: true }).first().click();
  await page.getByRole("button", { name: "Запустить секундомер", exact: true }).click();
  await expect.poll(() => pointer.getAttribute("d")).not.toBe(before);
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Остановить секундомер", exact: true }).click();
  await expect(page.getByText("Сохранено", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Разъединить" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Брусок +" })).toBeDisabled();
});

test("roll a ball and attach a weight to an elastic cord", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Логин").fill(`roll${Date.now() % 10000000}`);
  await page.getByLabel("Пароль", { exact: true }).fill("pendulum-2026");
  await page.getByLabel("Пароль ещё раз").fill("pendulum-2026");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await page.getByRole("button", { name: "Создать новый проект" }).click();
  await page.getByRole("button", { name: /Свободная механика/ }).click();
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  for (const name of ["Желоб", "Шарики", "Линейка"]) await page.getByRole("button", { name: `${name} +` }).click();
  await page.getByRole("button", { name: "Поместить шарик в желоб" }).click();
  const ball = page.getByRole("region", { name: "Шарик в желобе" });
  const pointer = ball.getByRole("img", { name: /Линейка/ }).locator("path");
  const before = await pointer.getAttribute("d");
  await ball.getByRole("button", { name: "Запустить", exact: true }).click();
  await expect.poll(() => pointer.getAttribute("d")).not.toBe(before);
  for (const name of ["Штатив", "Муфта с лапкой", "Крючки и зажимы", "Резиновый жгут", "Набор грузов"]) await page.getByRole("button", { name: `${name} +` }).click();
  await page.getByLabel("Куда прикрепить груз").selectOption("spring");
  await page.getByRole("button", { name: "Прикрепить груз", exact: true }).click();
  await page.getByRole("button", { name: "Прикрепить пружину к штативу" }).click();
  const spring = page.getByRole("region", { name: "Пружина и грузы" });
  await expect(spring.getByText(/1 × 100/)).toBeVisible();
  await spring.getByRole("button", { name: "Отпустить" }).click();
  await expect(page.getByText("Сохранено", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("region", { name: "Пружина и грузы" }).getByText(/1 × 100/)).toBeVisible();
});
