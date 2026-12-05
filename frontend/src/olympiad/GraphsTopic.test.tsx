/*
This file tests the topic § 2.2 page block: the rules of a graph, pouring water by hand without WebGL (hold the button,
the jug fills the cylinder, pour it into the vase; the table gets its columns, the page never prints a volume or a water
level, #49), checking Table 2 against the water really poured, the axes on the millimetre paper, a line kept from the
last visit, the shape of the vase rebuilt from it, keeping or clearing the work and reading work saved before #49.
Edit this file when GraphsTopic.tsx, VaseStage.tsx, VaseTable.tsx, GraphPaper.tsx or VaseShape.tsx change.
Copy a test pattern here when you add the block of another olympiad topic.
*/

import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GraphsTopic, loadSaved } from "./GraphsTopic";
import { BOTTOM, CYLINDER_MAX_ML, depthOf, readingAt, RULER_ZERO, trueReading } from "./vase";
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

/** Holds a pouring button for `ms` milliseconds of fake time and lets it go. */
function hold(name: string, ms: number): void {
  const button = screen.getByRole("button", { name });
  act(() => {
    fireEvent.pointerDown(button);
  });
  act(() => {
    vi.advanceTimersByTime(ms);
  });
  act(() => {
    fireEvent.pointerUp(button);
  });
}

/** Uneven portions as a real hand pours them: 38, 41, 40, 39, … ml in the vase after each. */
function unevenPours(count: number): number[] {
  const portions = [38, 41, 40, 39, 42, 40];
  const pours: number[] = [];
  let total = 0;
  for (let i = 0; i < count; i += 1) pours.push((total += portions[i % portions.length]));
  return pours;
}

const level = (ml: number) => (Math.round(readingAt(ml) * 2) / 2).toFixed(1).replace(".", ",");
const volume = (ml: number) => (ml / 100).toFixed(2).replace(".", ",");

beforeEach(() => {
  localStorage.removeItem(STORAGE_KEY);
});

afterEach(() => {
  vi.useRealTimers();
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

  it("lets the student pour by hand: the jug fills the cylinder while the button is held (#49)", async () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout"] });
    const { container } = render(<GraphsTopic />);
    expect(screen.getByText(/браузер не поддерживает WebGL/)).toBeInTheDocument();
    expect(screen.getByText(/Перелейте первую порцию/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Перелить в вазу" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Проверить таблицу" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Долить/ })).not.toBeInTheDocument();

    hold("Наливать в мензурку", 3000);
    hold("По капле", 4000);
    const cylinder = JSON.parse(localStorage.getItem(STORAGE_KEY)!).cylinder;
    expect(cylinder).toBeGreaterThan(39);
    expect(cylinder).toBeLessThan(41);
    // The page never tells how much is in the cylinder or in the vase.
    expect(container.querySelector(".olymp-pour")!.textContent).not.toMatch(/мл|\d{2}/);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Перелить в вазу" }));
    });
    expect(screen.getByRole("status")).toHaveTextContent("Порций в вазе: 1");
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(saved.pours).toEqual([cylinder]);
    expect(saved.cylinder).toBe(0);
    expect(screen.getByLabelText("Объём V после порции 1")).toHaveValue("");
    expect(container.textContent).not.toContain(level(cylinder));

    // Pouring the water out keeps the numbers already written.
    fireEvent.change(screen.getByLabelText("Уровень h после порции 1"), { target: { value: level(cylinder) } });
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Вылить воду из вазы" }));
    });
    expect(screen.getByLabelText("Уровень h после порции 1")).toHaveValue(level(cylinder));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).pours).toEqual([]);
  });

  it("stops the jug at the brim of the cylinder and empties the cylinder", () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout"] });
    render(<GraphsTopic />);
    hold("Наливать в мензурку", 10000);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).cylinder).toBe(CYLINDER_MAX_ML);
    expect(screen.getByRole("status")).toHaveTextContent("Мензурка полна");
    expect(screen.getByRole("button", { name: "Наливать в мензурку" })).toBeDisabled();
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Вылить из мензурки" }));
    });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).cylinder).toBe(0);
    expect(screen.getByRole("button", { name: "Наливать в мензурку" })).toBeEnabled();
  });

  it("checks Table 2 against the water really poured: V and h, eight columns, 0,5 mm", async () => {
    const pours = unevenPours(8);
    const volumes = pours.map(volume);
    const readings = pours.map(level);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ pours, cylinder: 0, volumes, readings }));
    render(<GraphsTopic />);
    fireEvent.change(screen.getByLabelText("Уровень h после порции 3"), { target: { value: "27" } });
    await userEvent.click(screen.getByRole("button", { name: "Проверить таблицу" }));
    expect(screen.getByText(/«27» \(порция 3\)/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Уровень h после порции 3"), { target: { value: "40,0" } });
    // Millilitres written into the row of 10² cm³.
    fireEvent.change(screen.getByLabelText("Объём V после порции 1"), { target: { value: "0,48" } });
    await userEvent.click(screen.getByRole("button", { name: "Проверить таблицу" }));
    const list = screen.getByText(/«40,0» \(порция 3\) выше/).closest("ul")!;
    expect(within(list).getByText(/«0,48» \(порция 1\) больше, чем воды в вазе на самом деле/)).toBeInTheDocument();
    expect(within(list).getByText("Таблица готова. Теперь постройте график.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Уровень h после порции 3"), { target: { value: readings[2] } });
    fireEvent.change(screen.getByLabelText("Объём V после порции 1"), { target: { value: volumes[0] } });
    await userEvent.click(screen.getByRole("button", { name: "Проверить таблицу" }));
    expect(screen.getByText("Отсчёты похожи на уровни воды в этой вазе.")).toBeInTheDocument();
    expect(screen.getByText("Объём записан после каждой порции и растёт.")).toBeInTheDocument();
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

  it("keeps the work in this browser and clears all of it", () => {
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout"] });
    render(<GraphsTopic />);
    hold("Наливать в мензурку", 3000);
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Перелить в вазу" }));
    });
    fireEvent.change(screen.getByLabelText("Уровень h после порции 1"), { target: { value: reading(1) } });
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(saved.pours).toHaveLength(1);
    expect(saved.readings[0]).toBe(reading(1));
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Очистить всё" }));
    });
    expect(screen.getByText(/Перелейте первую порцию/)).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).pours).toEqual([]);
  });

  it("starts again from anything broken in the saved work", () => {
    expect(loadSaved("{oops").pours).toEqual([]);
    const odd = loadSaved(JSON.stringify({ pours: [40, 30, "x"], cylinder: 999, readings: [5, "14,5"], x: { quantity: "Z", start: 1, scale: "3" }, line: [[1, 2], ["a", 3], [4]] }));
    expect(odd.pours).toEqual([40]);
    expect(odd.cylinder).toBe(CYLINDER_MAX_ML);
    expect(odd.readings.slice(0, 2)).toEqual(["", "14,5"]);
    expect(odd.x).toEqual({ quantity: "", start: "", scale: "" });
    expect(odd.line).toEqual([[1, 2]]);
  });

  it("reads work saved before #49 as portions of exactly 40 ml with the volume row filled", () => {
    const old = loadSaved(JSON.stringify({ portions: 99, readings: ["14,5", "18,0"] }));
    expect(old.pours).toHaveLength(20);
    expect(old.pours[1]).toBe(80);
    expect(old.volumes.slice(0, 3)).toEqual(["0,40", "0,80", "1,20"]);
    expect(old.cylinder).toBe(0);
  });
});
