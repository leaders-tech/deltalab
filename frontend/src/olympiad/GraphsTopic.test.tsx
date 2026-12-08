/*
This file tests the topic § 2.2 page block: the rules of a graph, the portions the 3D table reports when everything stands
still (the scene is replaced by a stand-in here, WebGL is tested in the browser), the table getting its columns, the page
never printing a volume or a water level (#49, #56), checking Table 2 against the water really poured, the axes on the
millimetre paper, a line kept from the last visit, the shape of the vase rebuilt from it, keeping or clearing the work and
reading work saved before #49.
Edit this file when GraphsTopic.tsx, VaseStage.tsx, VaseTable.tsx, GraphPaper.tsx or VaseShape.tsx change.
Copy a test pattern here when you add the block of another olympiad topic.
*/

import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GraphsTopic, loadSaved, settle } from "./GraphsTopic";
import { BOTTOM, capacityMl, CYLINDER_MAX_ML, depthOf, readingAt, RULER_ZERO, trueReading } from "./vase";
import type { LinePoint } from "./graphCheck";

/** The 3D table without WebGL: it records what the page asks and lets the tests say what happened on the table. */
const stage = vi.hoisted(() => ({
  fail: false,
  events: null as null | { onSettle: (water: { vase: number; cylinder: number }) => void; onHold?: (name: string | null) => void },
  liquid: [] as [number, number][],
  calls: [] as string[],
  touch: [] as number[][],
}));

// The physics engine (WebAssembly) is not needed by a stand-in scene.
vi.mock("../lab3d/physics", () => ({ loadPhysics: () => Promise.resolve(), physicsLoaded: () => true }));

vi.mock("./VaseScene", () => ({
  VaseScene: class {
    static mmPerMl = 1;
    constructor(_canvas: unknown, events: NonNullable<typeof stage.events>) {
      if (stage.fail) throw new Error("no webgl");
      stage.events = events;
    }
    setLiquid(vase: number, cylinder: number) {
      stage.liquid.push([vase, cylinder]);
    }
    resetTable() {
      stage.calls.push("resetTable");
    }
    resetView() {
      stage.calls.push("resetView");
    }
    eyeLevel() {
      stage.calls.push("eyeLevel");
    }
    eyeLevelCylinder() {
      stage.calls.push("eyeLevelCylinder");
    }
    setTouch(x: number, z: number, turn: number) {
      stage.touch.push([x, z, turn]);
    }
    dispose() {}
  },
}));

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

/** The table stands still again with this much water in the vase and the cylinder (ml). */
function stillWith(vase: number, cylinder: number): void {
  act(() => {
    stage.events!.onSettle({ vase, cylinder });
  });
}

const press = (name: string | RegExp) =>
  act(() => {
    fireEvent.click(screen.getByRole("button", { name }));
  });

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
  stage.fail = false;
  stage.events = null;
  stage.liquid = [];
  stage.calls = [];
  stage.touch = [];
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

  it("makes a portion of the water that came into the vase when the table stands still, and never prints a volume (#56)", () => {
    const { container } = render(<GraphsTopic />);
    expect(screen.getByText(/Перелейте первую порцию/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Проверить таблицу" })).toBeDisabled();
    // Nothing to take or tilt by buttons: the objects are taken with the mouse.
    expect(screen.queryByRole("button", { name: /Взять|Поставить|Долить|Наливать|Перелить/ })).not.toBeInTheDocument();
    expect(container.textContent).toMatch(/Зажмите кнопку мыши/);

    // The jug poured into the cylinder: no portion yet, the water is only remembered.
    stillWith(0, 42.5);
    expect(saved().cylinder).toBe(42.5);
    expect(saved().pours).toEqual([]);
    expect(container.querySelector(".olymp-pour")!.textContent).not.toMatch(/мл|\d{2}/);

    // The cylinder poured into the vase: one portion.
    stillWith(40.1, 2.4);
    expect(screen.getByRole("status")).toHaveTextContent("Порций в вазе: 1");
    expect(saved().pours).toEqual([40.1]);
    expect(saved().cylinder).toBe(2.4);
    expect(screen.getByLabelText("Объём V после порции 1")).toHaveValue("");
    expect(container.textContent).not.toContain(level(40.1));

    // Pouring the water out of the vase keeps the numbers already written and starts the table again.
    fireEvent.change(screen.getByLabelText("Уровень h после порции 1"), { target: { value: level(40.1) } });
    stillWith(0, 2.4);
    expect(screen.getByLabelText("Уровень h после порции 1")).toHaveValue(level(40.1));
    expect(saved().pours).toEqual([]);
    expect(saved().vase).toBe(0);
  });

  it("adds a portion of whatever size was poured, however many times, and starts again if water is taken out (#56)", () => {
    render(<GraphsTopic />);
    stillWith(38, 0);
    stillWith(79.5, 3);
    stillWith(119, 1);
    expect(saved().pours).toEqual([38, 79.5, 119]);
    // Only the cylinder changed (it was filled again): not a portion.
    stillWith(119, 44);
    expect(saved().pours).toEqual([38, 79.5, 119]);
    expect(saved().cylinder).toBe(44);
    // The vase was tilted and some water ran out: the table starts again from what is left.
    stillWith(100, 44);
    expect(saved().pours).toEqual([]);
    expect(saved().vase).toBe(100);
    stillWith(140, 4);
    expect(saved().pours).toEqual([140]);
  });

  it("says that the table is full after 20 portions and takes no more", () => {
    render(<GraphsTopic />);
    for (let i = 1; i <= 22; i += 1) stillWith(i * 30, 0);
    expect(saved().pours).toHaveLength(20);
    expect(screen.getByRole("status")).toHaveTextContent("таблица заполнена");
  });

  it("tells what is in the hand and gives the controls around the picture to the scene", () => {
    render(<GraphsTopic />);
    act(() => {
      stage.events!.onHold?.("jug");
    });
    expect(screen.getByRole("status")).toHaveTextContent("В руке: кувшин");
    act(() => {
      stage.events!.onHold?.(null);
    });
    expect(screen.getByRole("status")).toHaveTextContent("Порций в вазе: 0");

    press("Расставить стол");
    press("Сбросить камеру");
    expect(stage.calls).toEqual(["resetTable", "resetView"]);
    // Eye levels need water to look at.
    expect(screen.getByRole("button", { name: "Глаза на уровень мензурки" })).toBeDisabled();
    stillWith(40, 30);
    press("Глаза на уровень мензурки");
    press("Глаза на уровень воды в вазе");
    expect(stage.calls.slice(-2)).toEqual(["eyeLevelCylinder", "eyeLevel"]);
    // The page shows the scene the water it saved.
    expect(stage.liquid[stage.liquid.length - 1]).toEqual([40, 30]);

    // The buttons of a touch screen lean and turn the body in the hand while pressed.
    const right = screen.getByRole("button", { name: "Наклонить вправо" });
    fireEvent.pointerDown(right);
    fireEvent.pointerUp(right);
    const turn = screen.getByRole("button", { name: "Повернуть влево" });
    fireEvent.pointerDown(turn);
    fireEvent.pointerLeave(turn);
    expect(stage.touch).toEqual([
      [1, 0, 0],
      [0, 0, 0],
      [0, 0, -1],
      [0, 0, 0],
    ]);
  });

  it("empties the cylinder and the vase on request", () => {
    render(<GraphsTopic />);
    stillWith(80, 30);
    press("Вылить из мензурки");
    expect(saved().cylinder).toBe(0);
    expect(saved().pours).toEqual([80]);
    press("Вылить воду из вазы");
    expect(saved().vase).toBe(0);
    expect(saved().pours).toEqual([]);
    expect(screen.getByRole("button", { name: "Вылить воду из вазы" })).toBeDisabled();
  });

  it("says so when the browser has no WebGL, and the table cannot be filled", () => {
    stage.fail = true;
    render(<GraphsTopic />);
    expect(screen.getByText(/браузер не поддерживает WebGL/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Расставить стол" })).toBeDisabled();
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
    render(<GraphsTopic />);
    stillWith(0, 40);
    stillWith(40, 0);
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
    // The water in the vase is what the last portion left, unless the saved work says otherwise (and never more than the vase holds).
    expect(odd.vase).toBe(40);
    expect(loadSaved(JSON.stringify({ pours: [40], vase: 12 })).vase).toBe(12);
    expect(loadSaved(JSON.stringify({ vase: 1e9 })).vase).toBe(capacityMl());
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

describe("settle", () => {
  const start = loadSaved(null);

  it("returns the same state when nothing changed", () => {
    expect(settle(start, { vase: 0, cylinder: 0 })).toBe(start);
  });

  it("adds a portion for a gain of more than 0.05 ml, restarts for a loss, ignores a tiny change", () => {
    const one = settle(start, { vase: 41, cylinder: 0 });
    expect(one.pours).toEqual([41]);
    expect(settle(one, { vase: 41.03, cylinder: 0 }).pours).toEqual([41]);
    expect(settle(one, { vase: 30, cylinder: 0 }).pours).toEqual([]);
  });

  it("keeps the cylinder within what it holds", () => {
    expect(settle(start, { vase: 0, cylinder: 500 }).cylinder).toBe(CYLINDER_MAX_ML);
    expect(settle(start, { vase: 0, cylinder: -3 }).cylinder).toBe(0);
  });
});
