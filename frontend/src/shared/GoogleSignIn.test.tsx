/*
This file tests the "Войти через Google" button: hidden while the backend has no Google keys, a link to the start of
the Google login when it has them, on both the login and sign-up pages, and the message after a failed Google login.
Edit this file when the Google button or its messages change.
Copy a test pattern here when you add a button for another login provider.
*/

import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "../app/auth";
import { LoginPage } from "../pages/LoginPage";
import { RegisterPage } from "../pages/RegisterPage";
import { googleErrorText } from "./GoogleSignIn";

const postJson = vi.fn();
vi.mock("./api", () => ({ postJson: (...args: unknown[]) => postJson(...args), apiUrl: (path: string) => `/api${path}` }));

const anonymous = { user: null, loading: false, login: vi.fn(), register: vi.fn(), logout: vi.fn() };

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthContext.Provider value={anonymous}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

describe("GoogleSignIn", () => {
  beforeEach(() => {
    postJson.mockReset();
  });

  it("shows the Google button on login and sign-up when the backend has the keys", async () => {
    postJson.mockResolvedValue({ google: true });
    const login = renderAt("/login");
    expect(await screen.findByRole("link", { name: "Войти через Google" })).toHaveAttribute("href", "/api/auth/google/start");
    expect(postJson).toHaveBeenCalledWith("/auth/providers");
    login.unmount();
    renderAt("/register");
    expect(await screen.findByRole("link", { name: "Войти через Google" })).toHaveAttribute("href", "/api/auth/google/start");
  });

  it("hides the button without the keys", async () => {
    postJson.mockResolvedValue({ google: false });
    renderAt("/login");
    await vi.waitFor(() => expect(postJson).toHaveBeenCalled());
    expect(screen.queryByRole("link", { name: "Войти через Google" })).not.toBeInTheDocument();
  });

  it("shows why the Google login failed", async () => {
    postJson.mockResolvedValue({ google: true });
    renderAt("/login?google_error=cancelled");
    expect(screen.getByRole("alert")).toHaveTextContent("Вход через Google отменён.");
  });

  it("knows only its own reasons", () => {
    expect(googleErrorText("failed")).toBe("Не удалось войти через Google. Попробуйте ещё раз.");
    expect(googleErrorText("<script>")).toBe("");
    expect(googleErrorText(null)).toBe("");
  });
});
