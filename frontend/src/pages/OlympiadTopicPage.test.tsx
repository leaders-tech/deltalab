/*
This file tests one olympiad topic page: § 2.1, § 2.2 and § 2.3 open with their heading and experiment, an unknown topic says so.
Edit this file when OlympiadTopicPage.tsx changes or a topic is added. Copy a test pattern here for another topic.
*/

import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { OlympiadTopicPage } from "./OlympiadTopicPage";

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/olympiad/:topicId" element={<OlympiadTopicPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("OlympiadTopicPage", () => {
  it("opens § 2.1 with the theory, the experiment and the table", () => {
    open("/olympiad/2-1");
    expect(screen.getByRole("heading", { level: 1, name: "Таблицы" })).toBeInTheDocument();
    expect(screen.getByText("§ 2.1")).toBeInTheDocument();
    expect(screen.getByText("Измерьте объём спичечного коробка.")).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Таблица 1" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Все темы/ })).toHaveAttribute("href", "/olympiad");
  });

  it("opens § 2.2 with the vase, Table 2 and the millimetre paper", () => {
    open("/olympiad/2-2");
    expect(screen.getByRole("heading", { level: 1, name: "Графики" })).toBeInTheDocument();
    expect(screen.getByText("§ 2.2")).toBeInTheDocument();
    expect(screen.getByText("Постройте график зависимости высоты уровня воды в вазе от объёма налитой воды.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Таблица 2" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Лист миллиметровой бумаги/ })).toBeInTheDocument();
  });

  it("opens § 2.3 with the rules of the record and the calculator exercise", () => {
    open("/olympiad/2-3");
    expect(screen.getByRole("heading", { level: 1, name: "Запись результата" })).toBeInTheDocument();
    expect(screen.getByText("§ 2.3")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Как записывают результат" })).toBeInTheDocument();
    expect(screen.getByRole("form", { name: "Запись результата" })).toBeInTheDocument();
  });

  it("says when there is no such topic", () => {
    open("/olympiad/9-9");
    expect(screen.getByRole("heading", { name: "Такой темы пока нет." })).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
