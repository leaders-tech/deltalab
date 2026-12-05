/*
This file tests the topic § 2.2 page block: the rules of a graph, pouring water without WebGL (the table still gets its
columns, the page never prints a water level), checking Table 2, the axes on the millimetre paper, a line kept from the
last visit, the shape of the vase rebuilt from it, and keeping or clearing the work.
Edit this file when GraphsTopic.tsx, VaseStage.tsx, VaseTable.tsx, GraphPaper.tsx or VaseShape.tsx change.
Copy a test pattern here when you add the block of another olympiad topic.
*/

import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { GraphsTopic, loadSaved } from "./GraphsTopic";
import { BOTTOM, depthOf, RULER_ZERO, trueReading } from "./vase";
import type { LinePoint } from "./graphCheck";

const STORAGE_KEY = "deltalab_olymp_2-2";

/** What a careful student writes after n portions. */
function reading(n: number): string {
  return (Math.round(trueReading(n) * 2) / 2).toFixed(1).replace(".", ",");
}

/** The real curve h(V) of the vase: the line a perfect hand would draw (V in 10² cm³, h in mm). */
function trueLine(): LinePoint[] {
  const line: LinePoint[] = [];
  for (let V = 0.3; V <= 8.1; V += 0.05) line.push([V, BOTTOM + depthOf(V * 1e5) - RULER_ZERO]);
  return line;
}

beforeEach(() => {
  localStorage.removeItem(STORAGE_KEY);
});

describe("GraphsTopic", () => {
  it("explains how to draw a graph and how to lay out the table", () => {
    render(<GraphsTopic />);
    expect(screen.getByRole("heading", { name: "Как построить график" })).toBeInTheDocument();
    expect(screen.getByText(/не меньше половины тетрадного листа/)).toBeInTheDocument();
    expect(screen.getByText(/Ось не обязана начинаться с нуля/)).toBeInTheDocument();
    expect(screen.getByText(/Через каждую точку линия проходить не обязана/)).toBeInTheDocument();
    expect(screen.getByText(/Общий множитель выносят в заголовок строки/)).toBeInTheDocument();
    expect(screen.getByText(/§ 2\.2\./)).toBeInTheDocument();
  });

  it("pours 40 ml at a time without WebGL and never prints the water level", async () => {
    const { container } = render(<GraphsTopic />);
    expect(await screen.findByText(/браузер не поддерживает WebGL/)).toBeInTheDocument();
    expect(screen.getByText(/Налейте первую порцию/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Проверить таблицу" })).toBeDisabled();
    for (let i = 0; i < 3; i += 1) await userEvent.click(screen.getByRole("button", { name: "Долить 40 мл" }));
    expect(screen.getByRole("status")).toHaveTextContent("В вазе 120 мл: 3 × 40 мл");
    for (const v of ["0,40", "0,80", "1,20"]) expect(screen.getByText(v)).toBeInTheDocument();
    expect(screen.queryByText("1,60")).not.toBeInTheDocument();
    const text = container.textContent ?? "";
    for (let n = 1; n <= 3; n += 1) expect(text).not.toContain(trueReading(n).toFixed(1).replace(".", ","));
    // Pouring the water out keeps the readings already written.
    fireEvent.change(screen.getByLabelText(/^Уровень h после порции 1 /), { target: { value: reading(1) } });
    await userEvent.click(screen.getByRole("button", { name: "Вылить воду" }));
    expect(screen.getByLabelText(/^Уровень h после порции 1 /)).toHaveValue(reading(1));
  });

  it("checks Table 2: eight readings to 0,5 mm, and a warning for a reading that does not fit", async () => {
    render(<GraphsTopic />);
    for (let n = 1; n <= 8; n += 1) await userEvent.click(screen.getByRole("button", { name: "Долить 40 мл" }));
    for (let n = 1; n <= 8; n += 1) {
      fireEvent.change(screen.getByLabelText(new RegExp(`^Уровень h после порции ${n} `)), { target: { value: reading(n) } });
    }
    fireEvent.change(screen.getByLabelText(/^Уровень h после порции 3 /), { target: { value: "27" } });
    await userEvent.click(screen.getByRole("button", { name: "Проверить таблицу" }));
    expect(screen.getByText(/«27» \(порция 3\)/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Уровень h после порции 3 /), { target: { value: "40,0" } });
    await userEvent.click(screen.getByRole("button", { name: "Проверить таблицу" }));
    const list = screen.getByText(/«40,0» \(порция 3\) выше/).closest("ul")!;
    expect(within(list).getByText("Таблица готова. Теперь постройте график.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Уровень h после порции 3 /), { target: { value: reading(3) } });
    await userEvent.click(screen.getByRole("button", { name: "Проверить таблицу" }));
    expect(screen.getByText("Отсчёты похожи на уровни воды в этой вазе.")).toBeInTheDocument();
  });

  it("puts the points on the paper once the axes are set and checks the axes", async () => {
    const readings = Array.from({ length: 20 }, (_, i) => reading(i + 1));
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ portions: 20, readings }));
    const { container } = render(<GraphsTopic />);
    const paper = screen.getByRole("img", { name: /Лист миллиметровой бумаги/ });
    expect(paper.querySelectorAll("circle")).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Провести линию" })).toBeDisabled();

    await userEvent.selectOptions(screen.getByLabelText("Горизонтальная ось: величина"), "V");
    fireEvent.change(screen.getByLabelText("Горизонтальная ось: начало"), { target: { value: "0" } });
    await userEvent.selectOptions(screen.getByLabelText("Горизонтальная ось: цена клетки 1 см"), "0.5");
    await userEvent.selectOptions(screen.getByLabelText("Вертикальная ось: величина"), "h");
    fireEvent.change(screen.getByLabelText("Вертикальная ось: начало"), { target: { value: "0" } });
    await userEvent.selectOptions(screen.getByLabelText("Вертикальная ось: цена клетки 1 см"), "20");
    // Each point: a dot in a circle.
    expect(paper.querySelectorAll("circle")).toHaveLength(40);
    expect(screen.getByRole("button", { name: "Провести линию" })).toBeEnabled();

    await userEvent.click(screen.getByRole("button", { name: "Проверить график" }));
    expect(screen.getByText(/Вертикальная ось: точки занимают только 48 % длины оси/)).toBeInTheDocument();
    expect(screen.getByText(/Проведите линию: нажмите/)).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText("Вертикальная ось: цена клетки 1 см"), "10");
    await userEvent.click(screen.getByRole("button", { name: "Проверить график" }));
    expect(screen.getByText(/Вертикальная ось: не все точки помещаются на листе/)).toBeInTheDocument();
    expect(container.textContent).toContain("Ось не обязана начинаться с нуля");
  });

  it("checks a good graph and rebuilds the shape of the vase from its line", async () => {
    const readings = Array.from({ length: 20 }, (_, i) => reading(i + 1));
    const axes = { x: { quantity: "V", start: "0", scale: "0.5" }, y: { quantity: "h", start: "10", scale: "10" } };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ portions: 20, readings, ...axes, line: trueLine() }));
    render(<GraphsTopic />);
    expect(screen.getByRole("button", { name: "Провести заново" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Проверить график" }));
    expect(screen.getByText("График построен по правилам. Ниже — что по нему можно узнать.")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Форма вазы, восстановленная по графику/ })).toBeInTheDocument();
    expect(screen.getByText(/По вашей линии радиус вазы в среднем отличается от настоящего на [01],\d %/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Стереть линию" }));
    expect(screen.getByText("Проведите линию на графике — по ней построим форму вазы.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Провести линию" })).toBeEnabled();
  });

  it("keeps the work in this browser and clears all of it", async () => {
    render(<GraphsTopic />);
    await userEvent.click(screen.getByRole("button", { name: "Долить 40 мл" }));
    fireEvent.change(screen.getByLabelText(/^Уровень h после порции 1 /), { target: { value: reading(1) } });
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(saved.portions).toBe(1);
    expect(saved.readings[0]).toBe(reading(1));
    await userEvent.click(screen.getByRole("button", { name: "Очистить всё" }));
    expect(screen.getByText(/Налейте первую порцию/)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).portions).toBe(0);
  });

  it("starts again from anything broken in the saved work", () => {
    expect(loadSaved("{oops").portions).toBe(0);
    const odd = loadSaved(JSON.stringify({ portions: 99, readings: [5, "14,5"], x: { quantity: "Z", start: 1, scale: "3" }, line: [[1, 2], ["a", 3], [4]] }));
    expect(odd.portions).toBe(20);
    expect(odd.readings.slice(0, 2)).toEqual(["", "14,5"]);
    expect(odd.x).toEqual({ quantity: "", start: "", scale: "" });
    expect(odd.line).toEqual([[1, 2]]);
  });
});
