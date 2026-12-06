/*
This file tests the topic § 2.2 page block: the rules of a graph, pouring water by hand without WebGL (take the jug,
tilt it with the arrow keys, the cylinder fills; take the cylinder, tilt it over the vase; the table gets its columns, the
page never prints a volume or a water level, #49, #56), checking Table 2 against the water really poured, the axes on the millimetre paper, a line kept from the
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

const fakeFrames = () => vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout"] });

/** Holds an arrow key for `ms` milliseconds of fake time (with Shift: the slow tilt) and lets it go; the tilt stays. */
function tilt(ms: number, shift = false, key = "ArrowRight"): void {
  act(() => {
    fireEvent.keyDown(window, { key, shiftKey: shift });
  });
  act(() => {
    vi.advanceTimersByTime(ms);
  });
  act(() => {
    fireEvent.keyUp(window, { key, shiftKey: shift });
  });
}

/** Lets fake time pass with the vessel in the hand and the tilt kept. */
function wait(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

const press = (name: string | RegExp) =>
  act(() => {
    fireEvent.click(screen.getByRole("button", { name }));
  });

/** Takes the jug, tilts it as far as it goes until the cylinder holds about 40 ml and puts the jug down with Esc. */
function fillCylinderWithJug(): void {
  press("Взять кувшин");
  tilt(1700);
  wait(2650);
  act(() => {
    fireEvent.keyDown(window, { key: "Escape" });
  });
}

/** Takes the cylinder, tilts it over the vase until it is empty and puts it down: one portion. */
function pourCylinderIntoVase(): void {
  press("Взять мензурку");
  tilt(1700);
  wait(3000);
  act(() => {
    fireEvent.keyDown(window, { key: "Escape" });
  });
}

const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!);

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

  it("lets the student pour by hand: tilting the jug fills the cylinder, tilting the cylinder fills the vase (#56)", () => {
    fakeFrames();
    const { container } = render(<GraphsTopic />);
    expect(screen.getByText(/браузер не поддерживает WebGL/)).toBeInTheDocument();
    expect(screen.getByText(/Перелейте первую порцию/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Взять мензурку" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Проверить таблицу" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Долить|Наливать|По капле|Перелить/ })).not.toBeInTheDocument();
    expect(container.textContent).toMatch(/Стрелки/);

    // A jug tilted only a little does not pour at all.
    press("Взять кувшин");
    expect(screen.getByRole("button", { name: "Поставить кувшин" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Кувшин в руке");
    tilt(600);
    press("Поставить кувшин");
    expect(saved().cylinder).toBe(0);

    fillCylinderWithJug();
    const cylinder = saved().cylinder;
    expect(cylinder).toBeGreaterThan(35);
    expect(cylinder).toBeLessThan(50);
    // The page never tells how much is in the cylinder or in the vase.
    expect(container.querySelector(".olymp-pour")!.textContent).not.toMatch(/мл|\d{2}/);

    pourCylinderIntoVase();
    expect(screen.getByRole("status")).toHaveTextContent("Порций в вазе: 1");
    expect(saved().pours).toHaveLength(1);
    expect(saved().pours[0]).toBeCloseTo(cylinder, 6);
    expect(saved().cylinder).toBe(0);
    expect(screen.getByLabelText("Объём V после порции 1")).toHaveValue("");
    expect(container.textContent).not.toContain(level(cylinder));

    // Pouring the water out keeps the numbers already written.
    fireEvent.change(screen.getByLabelText("Уровень h после порции 1"), { target: { value: level(cylinder) } });
    press("Вылить воду из вазы");
    expect(screen.getByLabelText("Уровень h после порции 1")).toHaveValue(level(cylinder));
    expect(saved().pours).toEqual([]);
  });

  it("tilts slowly with Shift for drops, and a cylinder tilted a little keeps part of its water (#56)", () => {
    fakeFrames();
    render(<GraphsTopic />);
    press("Взять кувшин");
    tilt(1700);
    // The arrow keys back turn the jug upright again: the stream stops where it stands.
    tilt(1700, false, "ArrowLeft");
    wait(3000);
    press("Поставить кувшин");
    const little = saved().cylinder;
    expect(little).toBeGreaterThan(0);
    expect(little).toBeLessThan(15);

    // With Shift the tilt grows four times slower: a jug tilted by a second does not pour yet, and a little more gives drops.
    press("Взять кувшин");
    tilt(1000, true);
    wait(2000);
    press("Поставить кувшин");
    expect(saved().cylinder).toBe(little);
    press("Взять кувшин");
    tilt(4800, true);
    wait(4000);
    press("Поставить кувшин");
    expect(saved().cylinder).toBeGreaterThan(little);
    expect(saved().cylinder).toBeLessThan(little + 5);

    // The cylinder turned only to where it just begins to pour gives part of its water; the rest stays.
    fillCylinderWithJug();
    const before = saved().cylinder;
    expect(before).toBeGreaterThan(35);
    press("Взять мензурку");
    tilt(1200);
    wait(1000);
    act(() => {
      fireEvent.keyDown(window, { key: "Escape" });
    });
    const state = saved();
    expect(state.pours).toHaveLength(1);
    expect(state.cylinder).toBeGreaterThan(0);
    expect(state.cylinder).toBeLessThan(before);
    expect(state.pours[0] + state.cylinder).toBeCloseTo(before, 6);
  });

  it("stops the jug at the brim of the cylinder and empties the cylinder", () => {
    fakeFrames();
    render(<GraphsTopic />);
    press("Взять кувшин");
    tilt(1700);
    wait(8000);
    expect(screen.getByRole("status")).toHaveTextContent("Мензурка полна");
    press("Поставить кувшин");
    expect(saved().cylinder).toBe(CYLINDER_MAX_ML);
    expect(screen.getByRole("status")).toHaveTextContent("Мензурка полна");
    press("Вылить из мензурки");
    expect(saved().cylinder).toBe(0);
    expect(screen.getByRole("button", { name: "Взять кувшин" })).toBeEnabled();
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
    fakeFrames();
    render(<GraphsTopic />);
    fillCylinderWithJug();
    pourCylinderIntoVase();
    fireEvent.change(screen.getByLabelText("Уровень h после порции 1"), { target: { value: reading(1) } });
    expect(saved().pours).toHaveLength(1);
    expect(saved().readings[0]).toBe(reading(1));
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
