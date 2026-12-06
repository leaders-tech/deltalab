/*
This file tests the admin report log: loading, filters, attached files, marking as fixed or "later", deleting, and the text and zip
archive (Markdown with the fixing instructions) copied for Claude.
Edit this file when the report log page changes.
Copy a test pattern here when you add another admin page with a list and actions.
*/

import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "../app/auth";
import type { Report, User } from "../shared/types";
import { ReportsPage, forClaude, reportsToMarkdown, sizeText, zipNames } from "./ReportsPage";
import { FIX_PROMPT } from "./reportPrompt";

const postJson = vi.fn();
const postForFile = vi.fn();
vi.mock("../shared/api", () => ({
  postJson: (...args: unknown[]) => postJson(...args),
  postForFile: (...args: unknown[]) => postForFile(...args),
  apiUrl: (path: string) => `/api${path}`,
}));

const owner: User = { id: 1, username: "admin", is_admin: true, is_owner: true, created_at: "", updated_at: "" };
const helper: User = { ...owner, id: 2, username: "boss", is_owner: false };

function renderPage(user: User = owner) {
  return render(
    <AuthContext.Provider value={{ user, loading: false, login: vi.fn(), register: vi.fn(), logout: vi.fn() }}>
      <MemoryRouter initialEntries={["/admin/reports"]}>
        <ReportsPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

function report(overrides: Partial<Report> = {}): Report {
  return {
    id: 7,
    user_id: 3,
    username: "student",
    message: "Шар не тянется\nна телефоне",
    contact: "@tg_user",
    page: "https://deltalab.example/#lab",
    user_agent: "Safari",
    status: "new",
    created_at: "2026-11-24T08:00:00+00:00",
    files: [],
    ...overrides,
  };
}

describe("ReportsPage", () => {
  beforeEach(() => {
    postJson.mockReset();
    postForFile.mockReset();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads new reports first and shows them", async () => {
    postJson.mockResolvedValueOnce({ reports: [report()] });
    renderPage();
    expect(await screen.findByText(/Шар не тянется/)).toBeInTheDocument();
    expect(postJson).toHaveBeenCalledWith("/admin/reports/list", { status: "new" });
    expect(screen.getByText("student")).toBeInTheDocument();
    expect(screen.getByText("Контакт: @tg_user")).toBeInTheDocument();
  });

  it("switches filters", async () => {
    postJson.mockResolvedValue({ reports: [] });
    renderPage();
    await screen.findByText("Здесь пусто.");
    await userEvent.click(screen.getByRole("button", { name: "Все" }));
    await waitFor(() => expect(postJson).toHaveBeenLastCalledWith("/admin/reports/list", {}));
    await userEvent.click(screen.getByRole("button", { name: "Исправленные" }));
    await waitFor(() => expect(postJson).toHaveBeenLastCalledWith("/admin/reports/list", { status: "done" }));
  });

  it("marks a report as fixed and reloads the list", async () => {
    postJson.mockResolvedValueOnce({ reports: [report()] });
    postJson.mockResolvedValueOnce({ id: 7, status: "done" });
    postJson.mockResolvedValueOnce({ reports: [] });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Исправлено" }));
    expect(postJson).toHaveBeenCalledWith("/admin/reports/status", { id: 7, status: "done" });
    expect(await screen.findByText("Здесь пусто.")).toBeInTheDocument();
  });

  it("has a Later filter and marks a new report as later", async () => {
    postJson.mockResolvedValueOnce({ reports: [report()] });
    postJson.mockResolvedValueOnce({ id: 7, status: "later" });
    postJson.mockResolvedValueOnce({ reports: [] });
    renderPage();
    // "Позже" is also the filter tab, so the button is looked up inside the report itself.
    const item = (await screen.findByText(/Шар не тянется/)).closest("li") as HTMLElement;
    await userEvent.click(within(item).getByRole("button", { name: "Позже" }));
    expect(postJson).toHaveBeenCalledWith("/admin/reports/status", { id: 7, status: "later" });
    expect(await screen.findByText("Здесь пусто.")).toBeInTheDocument();
  });

  it("shows later reports under their own filter and lets them go back to new or to fixed", async () => {
    postJson.mockResolvedValueOnce({ reports: [] });
    postJson.mockResolvedValueOnce({ reports: [report({ status: "later" })] });
    renderPage();
    await screen.findByText("Здесь пусто.");
    await userEvent.click(screen.getByRole("button", { name: "Позже" }));
    await waitFor(() => expect(postJson).toHaveBeenLastCalledWith("/admin/reports/list", { status: "later" }));
    expect(await screen.findByText(/Шар не тянется/)).toBeInTheDocument();
    expect(screen.getByText(/не копируются для Claude/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Вернуть в новые" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Исправлено" })).toBeInTheDocument();
    // Only later reports are shown, so there is nothing to copy for Claude.
    expect(screen.getByRole("button", { name: "Скопировать для Claude" })).toBeDisabled();
  });

  it("never copies later reports for Claude, even under the All filter", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    postJson.mockResolvedValueOnce({ reports: [] });
    postJson.mockResolvedValueOnce({
      reports: [report({ id: 7, message: "Сделать сейчас" }), report({ id: 8, status: "later", message: "Сделать потом" })],
    });
    postForFile.mockResolvedValueOnce({ blob: new Blob(["zip"]), filename: "deltalab-reports-2026-12-06.zip" });
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() }));
    renderPage();
    await screen.findByText("Здесь пусто.");
    await userEvent.click(screen.getByRole("button", { name: "Все" }));
    await screen.findByText(/Сделать потом/);
    await userEvent.click(screen.getByRole("button", { name: "Скопировать для Claude" }));
    await waitFor(() => expect(postForFile).toHaveBeenCalled());
    const copied = writeText.mock.calls[0][0] as string;
    expect(copied).toContain("## Репорт #7");
    expect(copied).not.toContain("## Репорт #8");
    expect(copied).not.toContain("Сделать потом");
    expect(postForFile).toHaveBeenCalledWith("/admin/reports/archive", { ids: [7], text: copied });
  });

  it("edits the text and contact of a report, or cancels the edit (report #25)", async () => {
    postJson.mockResolvedValueOnce({ reports: [report()] });
    postJson.mockResolvedValueOnce({ id: 7, message: "Шар не тянется мышкой на телефоне", contact: "@new" });
    postJson.mockResolvedValueOnce({ reports: [report({ message: "Шар не тянется мышкой на телефоне", contact: "@new" })] });
    renderPage(helper);
    await userEvent.click(await screen.findByRole("button", { name: "Изменить репорт #7" }));
    const text = screen.getByLabelText("Текст репорта");
    expect(text).toHaveValue("Шар не тянется\nна телефоне");
    await userEvent.click(screen.getByRole("button", { name: "Отмена" }));
    expect(screen.queryByLabelText("Текст репорта")).not.toBeInTheDocument();
    expect(postJson).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole("button", { name: "Изменить репорт #7" }));
    await userEvent.clear(screen.getByLabelText("Текст репорта"));
    await userEvent.type(screen.getByLabelText("Текст репорта"), "Шар не тянется мышкой на телефоне");
    await userEvent.clear(screen.getByLabelText("Контакт"));
    await userEvent.type(screen.getByLabelText("Контакт"), "@new");
    await userEvent.click(screen.getByRole("button", { name: "Сохранить" }));
    expect(postJson).toHaveBeenCalledWith("/admin/reports/update", { id: 7, message: "Шар не тянется мышкой на телефоне", contact: "@new" });
    expect(await screen.findByText("Шар не тянется мышкой на телефоне")).toBeInTheDocument();
    expect(screen.getByText("Контакт: @new")).toBeInTheDocument();
    expect(screen.queryByLabelText("Текст репорта")).not.toBeInTheDocument();
  });

  it("keeps the edit open and shows the server error when saving fails", async () => {
    postJson.mockResolvedValueOnce({ reports: [report()] });
    postJson.mockRejectedValueOnce(new Error("Опишите проблему хотя бы парой слов."));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Изменить репорт #7" }));
    await userEvent.clear(screen.getByLabelText("Текст репорта"));
    await userEvent.type(screen.getByLabelText("Текст репорта"), "ой");
    await userEvent.click(screen.getByRole("button", { name: "Сохранить" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Опишите проблему хотя бы парой слов.");
    expect(screen.getByLabelText("Текст репорта")).toHaveValue("ой");
  });

  it("deletes only after confirmation", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    postJson.mockResolvedValueOnce({ reports: [report()] });
    postJson.mockResolvedValueOnce({ deleted: true, id: 7 });
    postJson.mockResolvedValueOnce({ reports: [] });
    renderPage();
    const button = await screen.findByRole("button", { name: "Удалить" });
    await userEvent.click(button);
    expect(postJson).not.toHaveBeenCalledWith("/admin/reports/delete", { id: 7 });
    await userEvent.click(button);
    expect(postJson).toHaveBeenCalledWith("/admin/reports/delete", { id: 7 });
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it("shows attached files: pictures as previews, other files as links", async () => {
    const files = [
      { id: 11, filename: "screen.png", content_type: "image/png", size: 2048 },
      { id: 12, filename: "log.txt", content_type: "text/plain", size: 300 },
    ];
    postJson.mockResolvedValueOnce({ reports: [report({ files })] });
    renderPage();
    const picture = await screen.findByRole("img", { name: "screen.png" });
    expect(picture).toHaveAttribute("src", "/api/admin/reports/files/11");
    expect(screen.getByRole("link", { name: /log\.txt · 1 КБ/ })).toHaveAttribute("href", "/api/admin/reports/files/12");
    // Two file links inside the report; the other two links are the admin panel tabs.
    expect(within(screen.getByRole("list", { name: /Файлы репорта/ })).getAllByRole("link")).toHaveLength(2);
  });

  it("hides the delete button from admins who are not the main admin", async () => {
    postJson.mockResolvedValueOnce({ reports: [report()] });
    renderPage(helper);
    expect(await screen.findByRole("button", { name: "Исправлено" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Удалить" })).not.toBeInTheDocument();
  });

  it("shows a server error", async () => {
    postJson.mockRejectedValueOnce(new Error("Нужны права администратора."));
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent("Нужны права администратора.");
  });

  it("builds Markdown for Claude: the fixing instructions first, then every report", () => {
    const text = reportsToMarkdown([report(), report({ id: 8, username: "anna", contact: "", status: "done", message: "Опечатка" })]);
    expect(text.startsWith("# Репорты DeltaLab: 2\n\n## Задание")).toBe(true);
    expect(text).toContain(FIX_PROMPT);
    expect(text.indexOf(FIX_PROMPT)).toBeLessThan(text.indexOf("## Репорт #7"));
    expect(text).toContain("## Репорт #7");
    expect(text).toContain("- Пользователь: student");
    expect(text).toContain("- Статус: новый");
    expect(text).toContain("- Страница: https://deltalab.example/#lab");
    expect(text).toContain("- Контакт: @tg_user");
    expect(text).toContain("- Браузер: Safari");
    expect(text).toContain("Сообщение:\n\n> Шар не тянется\n> на телефоне");
    expect(text).toContain("## Репорт #8");
    expect(text).toContain("- Статус: исправлено");
    expect(text.split("\n---\n")).toHaveLength(3);
    expect(text).not.toContain("- Файлы");
  });

  it("leaves later reports out of what is copied for Claude", () => {
    const later = report({ id: 9, status: "later" });
    expect(forClaude([report(), later, report({ id: 8, status: "done" })]).map((item) => item.id)).toEqual([7, 8]);
    expect(reportsToMarkdown([later])).toContain("- Статус: позже");
  });

  it("links attached files to their folder in the zip", () => {
    const text = reportsToMarkdown([report({ files: [{ id: 1, filename: "Снимок экрана.png", content_type: "image/png", size: 3 * 1024 * 1024 }] })]);
    expect(text).toContain("- Файлы (папка `report-7/`): [Снимок экрана.png](<report-7/Снимок экрана.png>) (3,0 МБ)");
  });

  it("names repeated files like the zip does", () => {
    expect(zipNames(["a.png", "a.png", "a.png", "README", "README", ".env", ".env"])).toEqual([
      "a.png",
      "a (2).png",
      "a (3).png",
      "README",
      "README (2)",
      ".env",
      ".env (2)",
    ]);
  });

  it("the fixing instructions ask for git pull, tests, and no push", () => {
    expect(FIX_PROMPT).toContain("git pull");
    expect(FIX_PROMPT).toContain("make test");
    expect(FIX_PROMPT).toContain("Не делай `git push` без разрешения");
    expect(FIX_PROMPT).toContain("report-<номер>/");
  });

  function mockDownload() {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const createObjectURL = vi.fn(() => "blob:zip");
    Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: vi.fn(), configurable: true });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    return { writeText, createObjectURL, click };
  }

  it("copies the text and downloads a zip with the files of the shown reports", async () => {
    const { writeText, createObjectURL, click } = mockDownload();
    const blob = new Blob(["zip"], { type: "application/zip" });
    postJson.mockResolvedValueOnce({ reports: [report(), report({ id: 8, message: "Опечатка" })] });
    postForFile.mockResolvedValueOnce({ blob, filename: "deltalab-reports-2026-11-25.zip" });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Скопировать для Claude" }));

    expect(await screen.findByText(/Скачан архив deltalab-reports-2026-11-25\.zip/)).toHaveTextContent("Скопировано репортов: 2.");
    const text = writeText.mock.calls[0][0] as string;
    expect(text).toContain("# Репорты DeltaLab: 2");
    expect(postForFile).toHaveBeenCalledWith("/admin/reports/archive", { ids: [7, 8], text });
    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("keeps the copied text when the zip fails", async () => {
    mockDownload();
    postJson.mockResolvedValueOnce({ reports: [report()] });
    postForFile.mockRejectedValueOnce(new Error("Файлов слишком много для одного архива."));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Скопировать для Claude" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Файлов слишком много для одного архива.");
    expect(screen.getByText("Скопировано репортов: 1, но архив с файлами не скачался.")).toBeInTheDocument();
  });

  it("formats sizes", () => {
    expect(sizeText(10)).toBe("1 КБ");
    expect(sizeText(5000)).toBe("5 КБ");
    expect(sizeText(1536 * 1024)).toBe("1,5 МБ");
  });
});
