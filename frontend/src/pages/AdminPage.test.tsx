/*
This file tests the admin user list: roles, giving or taking admin rights (only the main admin sees those buttons),
and deleting accounts (any admin deletes a student; only the main admin deletes another admin).
Edit this file when the admin page or the role rules change.
Copy a test pattern here when you add another admin page that depends on the viewer's role.
*/

import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "../app/auth";
import type { User } from "../shared/types";
import { AdminPage, roleName } from "./AdminPage";

const postJson = vi.fn();
vi.mock("../shared/api", () => ({ postJson: (...args: unknown[]) => postJson(...args) }));

const base = { created_at: "2026-11-24T08:00:00+00:00", updated_at: "2026-11-24T08:00:00+00:00", project_count: 0 };
const owner: User = { ...base, id: 1, username: "admin", is_admin: true, is_owner: true };
const boss: User = { ...base, id: 2, username: "boss", is_admin: true, is_owner: false };
const student: User = { ...base, id: 3, username: "student", is_admin: false, is_owner: false, project_count: 4 };

function renderPage(viewer: User) {
  return render(
    <AuthContext.Provider value={{ user: viewer, loading: false, login: vi.fn(), register: vi.fn(), logout: vi.fn() }}>
      <MemoryRouter initialEntries={["/admin"]}>
        <AdminPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

function row(name: string) {
  return screen.getByRole("row", { name: new RegExp(`^${name} `) });
}

describe("AdminPage", () => {
  beforeEach(() => {
    postJson.mockReset();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("names the three roles", () => {
    expect(roleName(owner)).toBe("главный админ");
    expect(roleName(boss)).toBe("админ");
    expect(roleName(student)).toBe("ученик");
  });

  it("lets the main admin give admin rights", async () => {
    postJson.mockResolvedValueOnce({ users: [owner, boss, student] });
    postJson.mockResolvedValueOnce({ user: { ...student, is_admin: true } });
    renderPage(owner);
    expect(await screen.findByText("student")).toBeInTheDocument();
    expect(within(row("admin")).queryByRole("button")).not.toBeInTheDocument();
    expect(within(row("student")).getByText("ученик")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Сделать админом student" }));
    expect(postJson).toHaveBeenLastCalledWith("/admin/users/set-admin", { id: 3, is_admin: true });
    expect(await within(row("student")).findByText("админ")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Забрать админку у student" })).toBeInTheDocument();
  });

  it("asks before taking admin rights away", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    postJson.mockResolvedValueOnce({ users: [owner, boss] });
    postJson.mockResolvedValueOnce({ user: { ...boss, is_admin: false } });
    renderPage(owner);
    const button = await screen.findByRole("button", { name: "Забрать админку у boss" });
    await userEvent.click(button);
    expect(postJson).toHaveBeenCalledTimes(1);
    await userEvent.click(button);
    expect(postJson).toHaveBeenLastCalledWith("/admin/users/set-admin", { id: 2, is_admin: false });
    expect(await within(row("boss")).findByText("ученик")).toBeInTheDocument();
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it("shows other admins the list without role buttons, they delete only students", async () => {
    const helper: User = { ...boss, id: 4, username: "helper" };
    postJson.mockResolvedValueOnce({ users: [owner, boss, student, helper] });
    renderPage(boss);
    expect(await screen.findByText("student")).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Права" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual(["Удалить аккаунт student"]);
    expect(screen.getByText(/Назначать админов и удалять их аккаунты может только главный админ/)).toBeInTheDocument();
  });

  it("lets the main admin delete an admin but never a main admin or himself", async () => {
    postJson.mockResolvedValueOnce({ users: [owner, boss, student] });
    renderPage(owner);
    expect(await screen.findByRole("button", { name: "Удалить аккаунт boss" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Удалить аккаунт student" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Удалить аккаунт admin" })).not.toBeInTheDocument();
  });

  it("asks before deleting and removes the row", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    postJson.mockResolvedValueOnce({ users: [owner, student] });
    postJson.mockResolvedValueOnce({ deleted: true });
    renderPage(owner);
    const button = await screen.findByRole("button", { name: "Удалить аккаунт student" });
    await userEvent.click(button);
    expect(postJson).toHaveBeenCalledTimes(1);
    await userEvent.click(button);
    expect(postJson).toHaveBeenLastCalledWith("/admin/users/delete", { id: 3 });
    expect(confirm).toHaveBeenLastCalledWith("Удалить аккаунт student вместе с его проектами? Это нельзя отменить.");
    expect(screen.queryByText("student")).not.toBeInTheDocument();
  });

  it("marks accounts made with Google", async () => {
    postJson.mockResolvedValueOnce({ users: [owner, { ...student, has_google: true }] });
    renderPage(owner);
    expect(await within(await screen.findByRole("row", { name: /^student/ })).findByText("Google")).toBeInTheDocument();
  });

  it("shows a server error", async () => {
    postJson.mockResolvedValueOnce({ users: [owner, student] });
    postJson.mockRejectedValueOnce(new Error("Это может только главный админ."));
    renderPage(owner);
    await userEvent.click(await screen.findByRole("button", { name: "Сделать админом student" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Это может только главный админ.");
  });
  it("shows the admin panel tabs: users and reports", async () => {
    postJson.mockResolvedValue({ users: [owner] });
    renderPage(owner);
    const tabs = screen.getByRole("navigation", { name: "Панель админа" });
    expect(within(tabs).getByRole("link", { name: "Пользователи" })).toHaveAttribute("href", "/admin");
    expect(within(tabs).getByRole("link", { name: "Репорты" })).toHaveAttribute("href", "/admin/reports");
    expect(await screen.findByText("главный админ")).toBeInTheDocument();
  });
});
