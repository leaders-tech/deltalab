/*
This file tests the "My projects" page: the "New project" card, removed labs, and the tabs "Проекты | Обучение".
Edit this file when the project list page changes. Copy a test pattern here when you add another project list check.
*/

import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "../app/auth";
import type { ProjectSummary, User } from "../shared/types";
import { ProjectsPage } from "./ProjectsPage";

const project: ProjectSummary = {
  id: 7,
  title: "Маятник",
  template: "pendulum",
  template_name: "Математический маятник",
  created_at: "2026-11-30T20:00:00Z",
  updated_at: "2026-11-30T20:00:00Z",
  measurement_count: 0,
};

// A project of a lab removed by the rollback of 30.11: its template id is unknown to this version.
const removed: ProjectSummary = { ...project, id: 8, title: "Механика", template: "mechanics", template_name: "mechanics" };

vi.mock("../shared/api", () => ({
  postJson: vi.fn(async () => ({ projects: [project, removed] })),
}));

const user: User = { id: 1, username: "admin", is_admin: true, is_owner: true, created_at: "", updated_at: "" };

describe("ProjectsPage", () => {
  it("draws the plus of the new project card as two strokes crossing at the centre, not a '+' letter (report #28)", async () => {
    render(
      <AuthContext.Provider value={{ user, loading: false, login: vi.fn(), register: vi.fn(), logout: vi.fn() }}>
        <MemoryRouter>
          <ProjectsPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    const card = await screen.findByRole("button", { name: "Новый проект" });
    const plus = card.querySelector(".plus")!;
    expect(plus.textContent).toBe("");
    const svg = plus.querySelector("svg")!;
    expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
    // Both strokes go through the middle of the 24×24 box and are as long on each side of it.
    expect(svg.querySelector("path")!.getAttribute("d")).toBe("M12 5v14M5 12h14");
  });

  it("has the tabs «Проекты | Обучение» instead of a separate olympiad button (report #41)", async () => {
    render(
      <AuthContext.Provider value={{ user, loading: false, login: vi.fn(), register: vi.fn(), logout: vi.fn() }}>
        <MemoryRouter>
          <ProjectsPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    const tabs = await screen.findByRole("navigation", { name: "Разделы" });
    const projects = screen.getByRole("link", { name: "Проекты" });
    const learning = screen.getByRole("link", { name: "Обучение" });
    expect(tabs).toContainElement(projects);
    expect(projects).toHaveAttribute("href", "/projects");
    expect(learning).toHaveAttribute("href", "/olympiad");
    expect(screen.queryByRole("link", { name: "Подготовка к олимпиадам" })).not.toBeInTheDocument();
  });

  it("marks projects of a removed lab as unavailable instead of showing their raw template id", async () => {
    render(
      <AuthContext.Provider value={{ user, loading: false, login: vi.fn(), register: vi.fn(), logout: vi.fn() }}>
        <MemoryRouter>
          <ProjectsPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(await screen.findByText("Механика")).toBeInTheDocument();
    expect(screen.getByText("Недоступно")).toBeInTheDocument();
    expect(screen.queryByText("mechanics")).not.toBeInTheDocument();
    expect(screen.getAllByText("Математический маятник").length).toBeGreaterThan(0);
  });
});
