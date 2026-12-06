/*
This file tests the tabs "Проекты | Обучение" (#41, #53): the two links, the open one marked, and the look: both tabs are
white like the cards (not the colour of the page behind them), the open one has a dark frame.
Edit this file when SectionTabs.tsx or the .section-tabs styles change.
Copy a test pattern here when you add other tabs between pages.
*/

import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
// "?raw" gives the file as text (a Vite feature).
import appCss from "../app.css?raw";
import { SectionTabs } from "./SectionTabs";

const rule = (selector: string) => {
  const start = appCss.indexOf(`${selector} {`);
  expect(start).toBeGreaterThanOrEqual(0);
  return appCss.slice(start, appCss.indexOf("}", start));
};

describe("SectionTabs", () => {
  it("links to the projects and to the learning section, and marks the open one", () => {
    render(
      <MemoryRouter initialEntries={["/olympiad"]}>
        <SectionTabs />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Проекты" })).toHaveAttribute("href", "/projects");
    expect(screen.getByRole("link", { name: "Обучение" })).toHaveAttribute("href", "/olympiad");
    expect(screen.getByRole("link", { name: "Обучение" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Проекты" })).not.toHaveAttribute("aria-current");
  });

  it("paints both tabs white like the cards, and the open one with a dark frame, not a black fill (#53)", () => {
    expect(rule(".section-tabs a")).toContain("background: var(--paper);");
    const open = rule(".section-tabs a.active");
    expect(open).toContain("border-color: var(--ink);");
    expect(open).not.toContain("background");
  });
});
