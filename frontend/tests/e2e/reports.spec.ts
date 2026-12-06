/*
This file checks the problem report flow: a logged-in user sends a report with a file from the landing page, the admin sees both
and copies them for Claude (text plus a zip with the files),
and the same button works on the app pages and inside the lab.
Edit this file when the report button, the report form, or the admin report log changes.
Copy a test pattern here when you add another flow where a user writes something and the admin reads it.
*/

import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

// A real 1x1 PNG, so the admin page can show it as a picture.
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test("guests do not see the report button", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Лаборатория физики в браузере." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Сообщить о проблеме" })).toBeHidden();
});

test("a user sends a report and the admin sees it in the log", async ({ page, context }) => {
  const username = `rep${Date.now() % 1_000_000}${Math.floor(Math.random() * 100)}`;
  const text = `Шар улетает за край экрана ${username}`;

  await page.goto("/register");
  await page.getByLabel("Логин").fill(username);
  await page.getByLabel("Пароль", { exact: true }).fill("pendulum-2026");
  await page.getByLabel("Пароль ещё раз").fill("pendulum-2026");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page.getByRole("heading", { name: "Мои проекты" })).toBeVisible();

  await page.goto("/");
  await page.getByRole("button", { name: "Сообщить о проблеме" }).click();
  const dialog = page.getByRole("dialog", { name: "Что-то не так?" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Сообщение").fill("ой");
  await dialog.getByRole("button", { name: "Отправить" }).click();
  await expect(dialog.getByText("Опишите проблему хотя бы парой слов.")).toBeVisible();
  await dialog.getByLabel("Сообщение").fill(text);
  await dialog.getByLabel(/Как с вами связаться/).fill("@tester");
  await dialog.getByLabel("Прикрепить файлы").setInputFiles([
    { name: "screen.png", mimeType: "image/png", buffer: PIXEL },
    { name: "app.exe", mimeType: "application/octet-stream", buffer: Buffer.from("MZ\u0090\u0000") },
  ]);
  const attached = dialog.getByRole("list", { name: "Прикреплённые файлы" });
  await expect(attached.getByRole("listitem")).toHaveCount(2);
  // Report #20: every file has a preview (the picture itself, or its type), and files can be dragged onto the form.
  const preview = attached.getByRole("img", { name: "Предпросмотр: screen.png" });
  await expect(preview).toBeVisible();
  await expect.poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
  await expect(attached.getByText("EXE", { exact: true })).toBeVisible();
  const drag = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["hello"], "notes.txt", { type: "text/plain" }));
    return transfer;
  });
  await dialog.dispatchEvent("dragenter", { dataTransfer: drag });
  await expect(dialog).toHaveClass(/dragging/);
  await dialog.dispatchEvent("drop", { dataTransfer: drag });
  await expect(dialog).not.toHaveClass(/dragging/);
  await expect(attached.getByRole("listitem")).toHaveCount(3);
  await expect(attached.getByText(/notes\.txt/)).toBeVisible();
  await dialog.getByRole("button", { name: "Убрать файл notes.txt" }).click();
  await expect(attached.getByRole("listitem")).toHaveCount(2);
  await dialog.getByRole("button", { name: "Отправить" }).click();
  await expect(dialog.getByText(/«app\.exe» нельзя прикрепить/)).toBeVisible();
  await dialog.getByRole("button", { name: "Убрать файл app.exe" }).click();
  await expect(attached.getByRole("listitem")).toHaveCount(1);
  await dialog.getByRole("button", { name: "Отправить" }).click();
  await expect(dialog.getByText("Спасибо! Мы получили сообщение и посмотрим.")).toBeVisible();

  await page.goto("/projects");
  await page.getByRole("button", { name: "Быстрая панель" }).click();
  await page.getByRole("button", { name: "Выйти" }).click();
  // Wait until the logout has finished: leaving the page at once could cancel the request.
  await expect(page.getByRole("heading", { name: "Вход" })).toBeVisible();
  await page.goto("/login");
  await page.getByLabel("Логин").fill("admin");
  await page.getByLabel("Пароль").fill("admin");
  await page.getByRole("button", { name: "Войти" }).click();
  await page.getByRole("button", { name: "Быстрая панель" }).click();
  await page.getByRole("link", { name: "Репорты" }).click();
  await expect(page.getByRole("heading", { name: "Репорты" })).toBeVisible();
  const item = page.getByRole("listitem").filter({ hasText: text });
  await expect(item).toBeVisible();
  await expect(item.getByText(username, { exact: true })).toBeVisible();
  await expect(item.getByText("Контакт: @tester")).toBeVisible();
  const picture = item.getByRole("img", { name: "screen.png" });
  await expect(picture).toBeVisible();
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);

  // "Скопировать для Claude" puts the text on the clipboard and downloads a zip with the text and the files.
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Скопировать для Claude" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^deltalab-reports-\d{4}-\d{2}-\d{2}\.zip$/);
  const zip = (await readFile((await download.path())!)).toString("latin1");
  expect(zip.startsWith("PK")).toBe(true);
  expect(zip).toContain("reports.md");
  expect(zip).toMatch(/report-\d+\/screen\.png/);
  await expect(page.getByText(/Скачан архив deltalab-reports-/)).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain(text);
  expect(copied).toContain("## Задание");
  expect(copied).toMatch(/- Файлы \(папка `report-\d+\/`\): \[screen\.png\]/);

  // Report #25: the admin clarifies the text before fixing; the files stay.
  const clearer = `${text} (на главной, при прокрутке)`;
  await item.getByRole("button", { name: /Изменить репорт #\d+/ }).click();
  await item.getByLabel("Текст репорта").fill(clearer);
  await item.getByRole("button", { name: "Сохранить" }).click();
  const edited = page.getByRole("listitem").filter({ hasText: clearer });
  await expect(edited.getByText(clearer)).toBeVisible();
  await expect(edited.getByRole("img", { name: "screen.png" })).toBeVisible();

  await edited.getByRole("button", { name: "Исправлено" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: text })).toHaveCount(0);
  await page.getByRole("button", { name: "Исправленные" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: text })).toBeVisible();
});

test("the report button works on the app pages and inside the lab", async ({ page }) => {
  const username = `rpa${Date.now() % 1_000_000}${Math.floor(Math.random() * 100)}`;

  await page.goto("/register");
  await page.getByLabel("Логин").fill(username);
  await page.getByLabel("Пароль", { exact: true }).fill("pendulum-2026");
  await page.getByLabel("Пароль ещё раз").fill("pendulum-2026");
  await page.getByRole("button", { name: "Создать аккаунт" }).click();
  await expect(page.getByRole("heading", { name: "Мои проекты" })).toBeVisible();

  // From the project list, with a picture.
  await page.getByRole("button", { name: "Сообщить о проблеме" }).click();
  let dialog = page.getByRole("dialog", { name: "Что-то не так?" });
  await dialog.getByLabel("Сообщение").fill(`Список проектов ${username}`);
  await dialog.getByLabel("Прикрепить файлы").setInputFiles({ name: "list.png", mimeType: "image/png", buffer: PIXEL });
  await expect(dialog.getByRole("list", { name: "Прикреплённые файлы" }).getByRole("listitem")).toHaveCount(1);
  await dialog.getByRole("button", { name: "Отправить" }).click();
  await expect(dialog.getByText("Спасибо! Мы получили сообщение и посмотрим.")).toBeVisible();
  await expect(dialog).toBeHidden();

  // Inside the lab the same button sits in the corner.
  await page.getByRole("button", { name: "Создать новый проект" }).first().click();
  await page.getByLabel("Название проекта").fill("Маятник для репорта");
  await page.getByRole("button", { name: "Создать", exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/\d+$/);
  await page.getByRole("button", { name: "Начать работу" }).click();
  const labUrl = page.url();
  await page.getByRole("button", { name: "Сообщить о проблеме" }).click();
  dialog = page.getByRole("dialog", { name: "Что-то не так?" });
  await expect(dialog).toBeInViewport();
  await dialog.getByLabel("Сообщение").fill(`В лаборатории ${username}`);
  await dialog.getByRole("button", { name: "Отправить" }).click();
  // In the test browser the 3D scene is drawn without a video card and slows the page down, so wait longer here.
  await expect(dialog.getByText("Спасибо! Мы получили сообщение и посмотрим.")).toBeVisible({ timeout: 15_000 });

  await page.goto("/projects");
  await page.getByRole("button", { name: "Быстрая панель" }).click();
  await page.getByRole("button", { name: "Выйти" }).click();
  // Wait until the logout has finished: leaving the page at once could cancel the request.
  await expect(page.getByRole("heading", { name: "Вход" })).toBeVisible();
  await page.goto("/login");
  await page.getByLabel("Логин").fill("admin");
  await page.getByLabel("Пароль").fill("admin");
  await page.getByRole("button", { name: "Войти" }).click();
  await page.getByRole("button", { name: "Быстрая панель" }).click();
  await page.getByRole("link", { name: "Репорты" }).click();
  const fromList = page.getByRole("listitem").filter({ hasText: `Список проектов ${username}` });
  await expect(fromList).toBeVisible();
  await expect(fromList.getByRole("img", { name: "list.png" })).toBeVisible();
  const fromLab = page.getByRole("listitem").filter({ hasText: `В лаборатории ${username}` });
  await expect(fromLab).toBeVisible();
  await expect(fromLab.getByText(labUrl)).toBeVisible();
});
