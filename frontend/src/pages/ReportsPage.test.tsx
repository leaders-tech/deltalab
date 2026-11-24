/*
This file tests the admin report log: loading, filters, attached files, marking as fixed, deleting, and the text copied for Claude.
Edit this file when the report log page changes.
Copy a test pattern here when you add another admin page with a list and actions.
*/

import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "../app/auth";
import type { Report, User } from "../shared/types";
import { ReportsPage, reportsToText, sizeText } from "./ReportsPage";

const postJson = vi.fn();
vi.mock("../shared/api", () => ({
  postJson: (...args: unknown[]) => postJson(...args),
  apiUrl: (path: string) => `/api${path}`,
}));

const owner: User = { id: 1, username: "admin", is_admin: true, is_owner: true, created_at: "", updated_at: "" };
const helper: User = { ...owner, id: 2, username: "boss", is_owner: false };

function renderPage(user: User = owner) {
  return render(
    <AuthContext.Provider value={{ user, loading: false, login: vi.fn(), register: vi.fn(), logout: vi.fn() }}>
      <ReportsPage />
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
    expect(screen.getAllByRole("link")).toHaveLength(2);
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

  it("builds plain text for Claude", () => {
    const text = reportsToText([report(), report({ id: 8, username: "anna", contact: "", status: "done", message: "Опечатка" })]);
    expect(text).toContain("Репорты DeltaLab: 2");
    expect(text).toContain("#7 · ");
    expect(text).toContain("student · новый");
    expect(text).toContain("Страница: https://deltalab.example/#lab");
    expect(text).toContain("Контакт: @tg_user");
    expect(text).toContain("Шар не тянется\nна телефоне");
    expect(text).toContain("anna · исправлено");
    expect(text.split("---")).toHaveLength(3);
    expect(text).not.toContain("Файлы");
  });

  it("lists attached files in the copied text", () => {
    const text = reportsToText([report({ files: [{ id: 1, filename: "shot.png", content_type: "image/png", size: 3 * 1024 * 1024 }] })]);
    expect(text).toContain("Файлы (приложу отдельно): shot.png (3,0 МБ)");
  });

  it("formats sizes", () => {
    expect(sizeText(10)).toBe("1 КБ");
    expect(sizeText(5000)).toBe("5 КБ");
    expect(sizeText(1536 * 1024)).toBe("1,5 МБ");
  });
});
