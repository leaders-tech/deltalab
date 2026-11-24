/*
This file tests the login and sign-up forms and where they send the user afterwards.
Edit this file when login or sign-up form behavior changes.
Copy a test pattern here when you add tests for another page with a form.
*/

import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { LoginPage } from "./LoginPage";
import { RegisterPage } from "./RegisterPage";
import { checkSignUp, safeNext } from "../shared/authRules";
import { AuthContext } from "../app/auth";
import type { User } from "../shared/types";

const anonymous = {
  user: null as User | null,
  loading: false,
  login: vi.fn().mockResolvedValue(undefined),
  register: vi.fn().mockResolvedValue(undefined),
  logout: vi.fn(),
};

const someone: User = { id: 1, username: "danis", is_admin: false, is_owner: false, created_at: "", updated_at: "" };

function renderAt(path: string, value = anonymous) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthContext.Provider value={value}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/projects" element={<h2>Projects list</h2>} />
          <Route path="/projects/:id" element={<h2>Lab page</h2>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

describe("LoginPage", () => {
  it("logs in and opens the project list", async () => {
    const login = vi.fn().mockResolvedValue(undefined);
    renderAt("/login", { ...anonymous, login });
    await userEvent.type(screen.getByLabelText("Логин"), " danis ");
    await userEvent.type(screen.getByLabelText("Пароль"), "pendulum-2026");
    await userEvent.click(screen.getByRole("button", { name: "Войти" }));
    expect(login).toHaveBeenCalledWith("danis", "pendulum-2026");
    expect(await screen.findByRole("heading", { name: "Projects list" })).toBeInTheDocument();
  });

  it("returns to the page the user wanted", async () => {
    renderAt("/login?next=%2Fprojects%2F5");
    await userEvent.type(screen.getByLabelText("Логин"), "danis");
    await userEvent.type(screen.getByLabelText("Пароль"), "pendulum-2026");
    await userEvent.click(screen.getByRole("button", { name: "Войти" }));
    expect(await screen.findByRole("heading", { name: "Lab page" })).toBeInTheDocument();
  });

  it("shows the error and keeps the username", async () => {
    const login = vi.fn().mockRejectedValue(new Error("Неверный логин или пароль."));
    renderAt("/login", { ...anonymous, login });
    await userEvent.type(screen.getByLabelText("Логин"), "danis");
    await userEvent.type(screen.getByLabelText("Пароль"), "wrong-pass");
    await userEvent.click(screen.getByRole("button", { name: "Войти" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Неверный логин или пароль.");
    expect(screen.getByLabelText("Логин")).toHaveValue("danis");
  });

  it("sends a logged-in user straight to the projects", () => {
    renderAt("/login", { ...anonymous, user: someone });
    expect(screen.getByRole("heading", { name: "Projects list" })).toBeInTheDocument();
  });

  it("never redirects to another site", () => {
    expect(safeNext("https://evil.example")).toBe("/projects");
    expect(safeNext("//evil.example")).toBe("/projects");
    expect(safeNext("/projects/3")).toBe("/projects/3");
    expect(safeNext(null)).toBe("/projects");
  });
});

describe("RegisterPage", () => {
  it("creates the account and opens the project list", async () => {
    const register = vi.fn().mockResolvedValue(undefined);
    renderAt("/register", { ...anonymous, register });
    await userEvent.type(screen.getByLabelText("Логин"), "danis");
    await userEvent.type(screen.getByLabelText("Пароль"), "pendulum-2026");
    await userEvent.type(screen.getByLabelText("Пароль ещё раз"), "pendulum-2026");
    await userEvent.click(screen.getByRole("button", { name: "Создать аккаунт" }));
    expect(register).toHaveBeenCalledWith("danis", "pendulum-2026");
    expect(await screen.findByRole("heading", { name: "Projects list" })).toBeInTheDocument();
  });

  it("checks the passwords before asking the server", async () => {
    const register = vi.fn();
    renderAt("/register", { ...anonymous, register });
    await userEvent.type(screen.getByLabelText("Логин"), "danis");
    await userEvent.type(screen.getByLabelText("Пароль"), "pendulum-2026");
    await userEvent.type(screen.getByLabelText("Пароль ещё раз"), "pendulum-2027");
    await userEvent.click(screen.getByRole("button", { name: "Создать аккаунт" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Пароли не совпадают.");
    expect(register).not.toHaveBeenCalled();
  });

  it("shows the server answer, for example a taken username", async () => {
    const register = vi.fn().mockRejectedValue(new Error("Этот логин уже занят."));
    renderAt("/register", { ...anonymous, register });
    await userEvent.type(screen.getByLabelText("Логин"), "danis");
    await userEvent.type(screen.getByLabelText("Пароль"), "pendulum-2026");
    await userEvent.type(screen.getByLabelText("Пароль ещё раз"), "pendulum-2026");
    await userEvent.click(screen.getByRole("button", { name: "Создать аккаунт" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Этот логин уже занят.");
  });

  it("uses the same username and password rules as the server", () => {
    expect(checkSignUp("ab", "long-enough", "long-enough")).toMatch(/Логин/);
    expect(checkSignUp("имя", "long-enough", "long-enough")).toMatch(/Логин/);
    expect(checkSignUp("danis", "short", "short")).toMatch(/8/);
    expect(checkSignUp("danis123", "DANIS123", "DANIS123")).toMatch(/совпадать/);
    expect(checkSignUp("danis", "long-enough", "long-enough")).toBe("");
  });
});
