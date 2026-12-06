/*
This file tests the main app router and route guards.
Edit this file when top-level routes or auth redirects change.
Copy a test pattern here when you add another route or route guard.
*/

import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";

vi.mock("../pages/ProjectsPage", () => ({
  ProjectsPage: () => <h2>Projects list</h2>,
}));

vi.mock("../pages/LabPage", () => ({
  LabPage: () => <h2>Lab</h2>,
}));

vi.mock("../pages/AdminPage", () => ({
  AdminPage: () => <h2>Admin page</h2>,
}));

// The quick panel asks the server for the project names when it opens.
vi.mock("../shared/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../shared/api")>()),
  postJson: vi.fn().mockResolvedValue({ projects: [] }),
}));

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { App } from "./App";
import { AuthContext } from "./auth";
import type { User } from "../shared/types";

const userValue: User = {
  id: 2,
  username: "danis",
  is_admin: false,
  is_owner: false,
  created_at: "2026-03-06T10:00:00+00:00",
  updated_at: "2026-03-06T10:00:00+00:00",
};

function renderApp(path: string, user: User | null, logout = vi.fn()) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthContext.Provider value={{ user, loading: false, login: vi.fn(), register: vi.fn(), logout }}>
        <App />
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

describe("App routes", () => {
  it("shows the project list and the quick panel button, but no \"Мой аккаунт\" button, to a logged-in user (#54)", () => {
    renderApp("/projects", userValue);
    expect(screen.getByRole("heading", { name: "Projects list" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Быстрая панель" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Мой аккаунт/ })).not.toBeInTheDocument();
  });

  it("shows only the login and sign-up buttons to a guest, with no quick panel and no account button (#54)", () => {
    renderApp("/login", null);
    const bar = screen.getByRole("navigation", { name: "Основная навигация" });
    expect(within(bar).getByRole("link", { name: "Войти" })).toBeInTheDocument();
    expect(within(bar).getByRole("link", { name: "Регистрация" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Быстрая панель" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Мой аккаунт/ })).not.toBeInTheDocument();
  });

  it("opens the quick panel: projects, settings, logout; no admin panel for a normal user", async () => {
    renderApp("/projects", userValue);
    const button = screen.getByRole("button", { name: "Быстрая панель" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("danis")).toBeInTheDocument();
    expect(screen.getByText("ученик")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Мои проекты" })).toHaveAttribute("href", "/projects");
    expect(screen.getByRole("link", { name: "Настройки" })).toHaveAttribute("href", "/settings");
    expect(screen.queryByRole("link", { name: "Пользователи" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Выйти" })).toBeInTheDocument();
  });

  it("shows the admin links to admins and closes the panel with Escape", async () => {
    renderApp("/projects", { ...userValue, is_admin: true });
    await userEvent.click(screen.getByRole("button", { name: "Быстрая панель" }));
    expect(screen.getByRole("link", { name: "Пользователи" })).toHaveAttribute("href", "/admin");
    expect(screen.getByRole("link", { name: "Репорты" })).toHaveAttribute("href", "/admin/reports");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("link", { name: "Пользователи" })).not.toBeInTheDocument();
  });

  it("closes the quick panel after moving to another page", async () => {
    renderApp("/projects", userValue);
    await userEvent.click(screen.getByRole("button", { name: "Быстрая панель" }));
    await userEvent.click(screen.getByRole("link", { name: "Настройки" }));
    expect(screen.getByRole("heading", { name: "Настройки" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Мои проекты" })).not.toBeInTheDocument();
  });

  it("opens the lab full screen, without the shared header", async () => {
    renderApp("/projects/7", userValue);
    expect(await screen.findByRole("heading", { name: "Lab" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Выйти" })).not.toBeInTheDocument();
  });

  it("sends anonymous visitors to login", () => {
    renderApp("/projects/7", null);
    expect(screen.getByRole("heading", { name: "Вход" })).toBeInTheDocument();
  });

  it("opens the olympiad preparation and its topic for a logged-in user, and sends guests to login", async () => {
    const { unmount } = renderApp("/olympiad", userValue);
    expect(screen.getByRole("heading", { name: "Подготовка к экспериментальной части олимпиад по физике" })).toBeInTheDocument();
    unmount();
    const topic = renderApp("/olympiad/2-1", userValue);
    // The topic page is loaded lazily (it brings three.js).
    expect(await screen.findByRole("heading", { level: 1, name: "Таблицы" })).toBeInTheDocument();
    topic.unmount();
    renderApp("/olympiad/2-1", null);
    expect(screen.getByRole("heading", { name: "Вход" })).toBeInTheDocument();
  });

  it("shows sign-up for anonymous visitors", () => {
    renderApp("/register", null);
    expect(screen.getByRole("heading", { name: "Регистрация" })).toBeInTheDocument();
  });

  it("redirects normal users away from the admin page", () => {
    renderApp("/admin", userValue);
    expect(screen.getByRole("heading", { name: "Projects list" })).toBeInTheDocument();
  });

  it("shows the admin page to admins", () => {
    renderApp("/admin", { ...userValue, is_admin: true });
    expect(screen.getByRole("heading", { name: "Admin page" })).toBeInTheDocument();
  });

  it("shows the not found page for unknown addresses", () => {
    renderApp("/no-such-page", null);
    expect(screen.getByRole("heading", { name: "Страница не найдена" })).toBeInTheDocument();
  });

  it("shows a logout failure while keeping the current page", async () => {
    const logout = vi.fn().mockRejectedValueOnce(new Error("Нет связи с сервером."));
    renderApp("/projects", userValue, logout);
    await userEvent.click(screen.getByRole("button", { name: "Быстрая панель" }));
    await userEvent.click(screen.getByRole("button", { name: "Выйти" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Нет связи с сервером.");
    expect(screen.getByRole("heading", { name: "Projects list" })).toBeInTheDocument();
  });

  it("shows the problem report button on every page, the lab included, but not to guests", async () => {
    const { unmount } = renderApp("/projects", userValue);
    expect(screen.getByRole("button", { name: "Сообщить о проблеме" })).toBeInTheDocument();
    unmount();
    const admin = renderApp("/admin", { ...userValue, is_admin: true });
    expect(screen.getByRole("button", { name: "Сообщить о проблеме" })).toBeInTheDocument();
    admin.unmount();
    const missing = renderApp("/no-such-page", userValue);
    expect(screen.getByRole("button", { name: "Сообщить о проблеме" })).toBeInTheDocument();
    missing.unmount();
    const lab = renderApp("/projects/7", userValue);
    expect(await screen.findByRole("heading", { name: "Lab" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Сообщить о проблеме" })).toBeInTheDocument();
    lab.unmount();
    renderApp("/login", null);
    expect(screen.queryByRole("button", { name: "Сообщить о проблеме" })).not.toBeInTheDocument();
  });
});
