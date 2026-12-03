/*
This file tests the settings page: account facts, the password change form, and the "admin" account without a form.
Edit this file when the settings page changes.
Copy a test pattern here when you add another setting.
*/

import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "../app/auth";
import type { User } from "../shared/types";
import { SettingsPage } from "./SettingsPage";

const postJson = vi.fn();
vi.mock("../shared/api", () => ({ postJson: (...args: unknown[]) => postJson(...args) }));

const base = { created_at: "2026-11-17T08:43:00+00:00", updated_at: "2026-11-17T08:43:00+00:00" };
const student: User = { ...base, id: 3, username: "student", is_admin: false, is_owner: false };
const admin: User = { ...base, id: 1, username: "admin", is_admin: true, is_owner: true };

function renderPage(user: User, reload = vi.fn()) {
  return render(
    <AuthContext.Provider value={{ user, loading: false, login: vi.fn(), register: vi.fn(), logout: vi.fn(), reload }}>
      <SettingsPage />
    </AuthContext.Provider>,
  );
}

async function fill(current: string, next: string, repeat: string) {
  await userEvent.type(screen.getByLabelText("Текущий пароль"), current);
  await userEvent.type(screen.getByLabelText("Новый пароль"), next);
  await userEvent.type(screen.getByLabelText("Новый пароль ещё раз"), repeat);
  await userEvent.click(screen.getByRole("button", { name: "Сменить пароль" }));
}

describe("SettingsPage", () => {
  beforeEach(() => {
    postJson.mockReset();
  });

  it("shows the login and the role", () => {
    renderPage(student);
    expect(screen.getByRole("heading", { name: "Настройки" })).toBeInTheDocument();
    expect(screen.getByText("student")).toBeInTheDocument();
    expect(screen.getByText("ученик")).toBeInTheDocument();
  });

  it("changes the password", async () => {
    postJson.mockResolvedValueOnce({ changed: true });
    renderPage(student);
    await fill("old-pass-123", "new-pass-456", "new-pass-456");
    expect(postJson).toHaveBeenCalledWith("/auth/change-password", { current_password: "old-pass-123", new_password: "new-pass-456" });
    expect(await screen.findByRole("status")).toHaveTextContent("Пароль изменён.");
    expect(screen.getByLabelText("Текущий пароль")).toHaveValue("");
  });

  it("checks the new password in the browser first", async () => {
    renderPage(student);
    await fill("old-pass-123", "new-pass-456", "new-pass-457");
    expect(screen.getByRole("alert")).toHaveTextContent("Новые пароли не совпадают.");
    expect(postJson).not.toHaveBeenCalled();
  });

  it("shows the server error", async () => {
    postJson.mockRejectedValueOnce(new Error("Текущий пароль введён неверно."));
    renderPage(student);
    await fill("wrong-pass", "new-pass-456", "new-pass-456");
    expect(await screen.findByRole("alert")).toHaveTextContent("Текущий пароль введён неверно.");
  });

  it("sets the first password of a Google account without the current one", async () => {
    postJson.mockResolvedValueOnce({ changed: true });
    const reload = vi.fn().mockResolvedValue(undefined);
    renderPage({ ...student, has_password: false, has_google: true }, reload);
    expect(screen.queryByLabelText("Текущий пароль")).not.toBeInTheDocument();
    expect(screen.getByText(/пароля у аккаунта пока нет/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Новый пароль"), "first-pass-1");
    await userEvent.type(screen.getByLabelText("Новый пароль ещё раз"), "first-pass-1");
    await userEvent.click(screen.getByRole("button", { name: "Задать пароль" }));
    expect(postJson).toHaveBeenCalledWith("/auth/change-password", { current_password: "", new_password: "first-pass-1" });
    expect(await screen.findByRole("status")).toHaveTextContent("Пароль задан.");
    expect(reload).toHaveBeenCalled();
  });

  it("has no password form for the account admin", () => {
    renderPage(admin);
    expect(screen.getByText("главный админ")).toBeInTheDocument();
    expect(screen.queryByLabelText("Текущий пароль")).not.toBeInTheDocument();
    expect(screen.getByText(/ADMIN_PASSWORD/)).toBeInTheDocument();
  });
});
