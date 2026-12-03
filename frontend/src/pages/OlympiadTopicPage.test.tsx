/*
This file tests one olympiad topic page: § 2.1 opens with its heading and its experiment, an unknown topic says so.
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

  it("says when there is no such topic", () => {
    open("/olympiad/9-9");
    expect(screen.getByRole("heading", { name: "Такой темы пока нет." })).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
