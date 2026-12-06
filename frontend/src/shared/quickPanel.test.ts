/*
This file tests the quick panel on the left: which links it shows to a student and to an admin, the project names,
opening and closing, moving inside the app, and logout.
Edit this file when quickPanel.ts changes (for example a new page in the panel).
Copy a test pattern here when you add another vanilla DOM widget.
*/

import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectSummary, User } from "./types";
// "?raw" gives the file as text (a Vite feature).
import panelCss from "./quickPanel.css?raw";

const postJson = vi.fn();
vi.mock("./api", () => ({ postJson: (...args: unknown[]) => postJson(...args) }));

const { mountQuickPanel, quickSections } = await import("./quickPanel");

const base = { created_at: "2026-11-17T08:43:00+00:00", updated_at: "2026-11-17T08:43:00+00:00" };
const student: User = { ...base, id: 3, username: "danis", is_admin: false, is_owner: false };
const admin: User = { ...base, id: 1, username: "admin", is_admin: true, is_owner: true };
const project = (id: number, title: string): ProjectSummary => ({
  ...base,
  id,
  title,
  template: "pendulum",
  template_name: "Математический маятник",
  measurement_count: 0,
});

describe("quickSections", () => {
  it("gives a student the account (with the olympiad preparation) and the project names, no admin panel", () => {
    const sections = quickSections(student, [project(7, "Маятник 1"), project(5, "Маятник 0")]);
    expect(sections.map((s) => s.title)).toEqual(["Аккаунт", "Проекты"]);
    expect(sections[0].links.map((l) => l.href)).toEqual(["/", "/projects", "/olympiad", "/settings", "/privacy"]);
    expect(sections[0].links[2].label).toBe("Подготовка к олимпиадам");
    expect(sections[1].links).toEqual([
      { label: "Маятник 1", href: "/projects/7" },
      { label: "Маятник 0", href: "/projects/5" },
    ]);
  });

  it("adds the admin panel (users and reports) for admins", () => {
    const sections = quickSections(admin, []);
    expect(sections[2]).toEqual({
      title: "Панель админа",
      links: [
        { label: "Пользователи", href: "/admin" },
        { label: "Репорты", href: "/admin/reports" },
      ],
    });
    expect(sections[1].empty).toBe("Проектов пока нет.");
  });

  it("says the projects are loading before the list comes", () => {
    expect(quickSections(student, null)[1].empty).toBe("Загружаем…");
  });
});

describe("mountQuickPanel", () => {
  let host: HTMLElement;
  let destroy: () => void;

  beforeEach(() => {
    postJson.mockReset();
    host = document.createElement("div");
    document.body.append(host);
  });

  afterEach(() => {
    destroy?.();
    host.remove();
  });

  it("opens with the project names and closes with Escape", async () => {
    postJson.mockResolvedValue({ projects: [project(7, "Мой маятник")] });
    ({ destroy } = mountQuickPanel(host, { user: student, onLogout: vi.fn() }));
    const button = screen.getByRole("button", { name: "Быстрая панель" });
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();

    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    const panel = screen.getByRole("complementary", { name: "Быстрая панель" });
    expect(within(panel).getByText("danis")).toBeInTheDocument();
    expect(within(panel).getByText("ученик")).toBeInTheDocument();
    expect(await within(panel).findByRole("link", { name: "Мой маятник" })).toHaveAttribute("href", "/projects/7");
    expect(postJson).toHaveBeenCalledWith("/projects/list");
    expect(within(panel).queryByRole("link", { name: "Репорты" })).not.toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("moves inside the app without a reload, but the landing page link stays normal", async () => {
    postJson.mockResolvedValue({ projects: [] });
    const navigate = vi.fn();
    ({ destroy } = mountQuickPanel(host, { user: admin, navigate, onLogout: vi.fn() }));
    fireEvent.click(screen.getByRole("button", { name: "Быстрая панель" }));
    fireEvent.click(screen.getByRole("link", { name: "Репорты" }));
    expect(navigate).toHaveBeenCalledWith("/admin/reports");
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Быстрая панель" }));
    const home = screen.getByRole("link", { name: "Главная" });
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    home.dispatchEvent(click);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(click.defaultPrevented).toBe(false);
  });

  it("logs out and shows an empty project list when loading fails", async () => {
    postJson.mockRejectedValue(new Error("offline"));
    const onLogout = vi.fn();
    ({ destroy } = mountQuickPanel(host, { user: student, onLogout }));
    fireEvent.click(screen.getByRole("button", { name: "Быстрая панель" }));
    await waitFor(() => expect(screen.getByText("Проектов пока нет.")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Выйти" }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it("removes the button and the panel on destroy", () => {
    const panel = mountQuickPanel(host, { user: student, onLogout: vi.fn() });
    panel.destroy();
    destroy = () => undefined;
    expect(screen.queryByRole("button", { name: "Быстрая панель" })).not.toBeInTheDocument();
    expect(document.getElementById("quick-panel")).toBeNull();
  });
});

describe("quick panel section titles (#52)", () => {
  const block = (selector: string) => {
    const start = panelCss.indexOf(`${selector} {`);
    expect(start).toBeGreaterThanOrEqual(0);
    return panelCss.slice(start, panelCss.indexOf("}", start));
  };

  it("makes the titles dark and bold, not the grey of the links around them", () => {
    const title = block(".qp-section h2");
    expect(title).toContain("color: var(--ink);");
    expect(title).toContain("font-weight: 700;");
    expect(title).toContain("border-left: 3px solid var(--ink);");
    expect(title).not.toContain("#86868b");
  });

  it("separates the sections with a line and indents the links under a title", () => {
    expect(block(".qp-section + .qp-section")).toContain("border-top: 1px solid");
    expect(block(".qp-section a")).toContain("padding: 8px 8px 8px 18px;");
  });
});
