/*
This file tests the olympiad preparation page: its title, the topic cards with the paragraph number and equipment,
and the tabs "Проекты | Обучение" (report #41).
Edit this file when OlympiadPage.tsx or the topic list changes. Copy a test pattern here for another list page.
*/

import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { OlympiadPage } from "./OlympiadPage";

describe("OlympiadPage", () => {
  it("lists the topics by the paragraphs of the book", () => {
    render(
      <MemoryRouter initialEntries={["/olympiad"]}>
        <OlympiadPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: "Подготовка к экспериментальной части олимпиад по физике" })).toBeInTheDocument();
    expect(screen.getByText(/Жаутыковской олимпиадой/)).toBeInTheDocument();
    expect(screen.getByText("§ 2.1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Таблицы" })).toHaveAttribute("href", "/olympiad/2-1");
    expect(screen.getByText("Оборудование: спичечный коробок, линейка")).toBeInTheDocument();
    expect(screen.getByText("§ 2.2")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Графики" })).toHaveAttribute("href", "/olympiad/2-2");
    expect(screen.getByText("Оборудование: ваза, кувшин с водой, мензурка, линейка, миллиметровая бумага")).toBeInTheDocument();
    expect(screen.getByText("§ 2.3")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Запись результата" })).toHaveAttribute("href", "/olympiad/2-3");
    expect(screen.getByText("Оборудование: калькулятор, листок с числами, карандаш")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Проекты" })).toHaveAttribute("href", "/projects");
    const learning = screen.getByRole("link", { name: "Обучение" });
    expect(learning).toHaveAttribute("href", "/olympiad");
    expect(learning).toHaveClass("active");
  });
});
