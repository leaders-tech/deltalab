/* Checks graph editing and faithful rendering. Edit when plot behavior changes; copy for a graph interaction test. */
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { ManualChart, ManualChartPlot, readOff } from "./ManualChart";
import { blank, importWorkspace, type Workspace } from "./workspace";
function Editor({ initial }: { initial: Workspace }) {
  const [state, update] = useState(initial);
  return <ManualChart state={state} update={update} />;
}
describe("manual graph", () => {
  it("requires finite coordinates and keeps distinct point and anchor controls", () => {
    render(<Editor initial={blank()} />);
    const add = screen.getByRole("button", { name: "Добавить точку" });
    expect(add).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Добавить точку X"), { target: { value: "0,5" } });
    fireEvent.change(screen.getByLabelText("Добавить точку Y"), { target: { value: "2" } });
    fireEvent.click(add);
    expect(screen.getByLabelText("Точка 1 X")).toHaveValue("0,5");
    expect(screen.getByLabelText("Первая опора X")).toBeInTheDocument();
    expect(screen.getByLabelText("Вторая опора X")).toBeInTheDocument();
  });

  it("keeps manual points visible when filtering imported series", () => {
    const state = importWorkspace({
      v: 1,
      measurements: [{ id: "1", L_cm: 40, N: 10, t: 12, angle: null, bob: "steel30", at: "" }],
      graph: { kind: "T2", bob: "wood30" },
    });
    state.graph.points.push({ x: "0.6", y: "1.5" });
    state.graph.xcell = "0.1";
    state.graph.ycell = "1";
    const { container } = render(<ManualChartPlot state={state} />);
    expect(container.querySelectorAll("circle")).toHaveLength(1);
  });
  it("draws the correct square-root curve and clipped visible points", () => {
    const measurements = [25, 50, 75].map((L_cm, i) => ({
      id: String(i),
      L_cm,
      N: 10,
      t: 10 * Math.sqrt(2 * (L_cm / 100) + 0.5),
      angle: null,
      bob: "steel30",
      at: "",
    }));
    const state = importWorkspace({ v: 1, measurements, graph: { kind: "T", bob: "all", throughOrigin: false } });
    state.graph.xcell = "0,1";
    state.graph.ycell = "0,5";
    const { container } = render(<ManualChartPlot state={state} />);
    const path = container.querySelector("path[stroke='#1d6bc1']")!;
    expect(path.getAttribute("d")).toMatch(/^M60 /); // x=0 starts at sqrt(intercept)
    // 5 cells of 0,5 s are 250 px high, from y = 280 up.
    expect(Number(path.getAttribute("d")!.match(/^M60 ([\d.]+)/)![1])).toBeCloseTo(280 - (Math.sqrt(0.5) / 2.5) * 250);
    expect(container.querySelectorAll("circle")).toHaveLength(3);
    expect(container.querySelector("clipPath")).toBeInTheDocument();
  });

  it("has no numbers on the axes and no points until the student chooses the scale (report #21)", () => {
    const state = blank();
    state.graph.points.push({ x: "0,5", y: "2" });
    const { container, rerender } = render(<ManualChartPlot state={state} />);
    const labels = () => [...container.querySelectorAll("text")].map((node) => node.textContent);
    expect(labels()).toContain("Задайте, чему равна одна клетка по каждой оси");
    expect(labels().some((text) => /^\d/.test(text ?? ""))).toBe(false);
    expect(container.querySelectorAll("circle")).toHaveLength(0);
    rerender(<ManualChartPlot state={{ ...state, graph: { ...state.graph, xcell: "0,1", ycell: "0,5" } }} />);
    // 10 cells of 0,1 across, 5 cells of 0,5 up, written with a comma.
    expect(labels()).toEqual(expect.arrayContaining(["0", "0,1", "0,5", "1", "2", "2,5"]));
    expect(labels()).not.toContain("1,1");
    const point = container.querySelector("circle")!;
    expect(Number(point.getAttribute("cx"))).toBeCloseTo(60 + 0.5 * 500);
    expect(Number(point.getAttribute("cy"))).toBeCloseTo(280 - (2 / 2.5) * 250);
  });

  it("reads a clicked point off the paper to a tenth of a cell, not to 16 digits", () => {
    expect(readOff(0.7128055135494973, 0.1)).toBe("0,71");
    expect(readOff(0.9235442914387155, 0.5)).toBe("0,90");
    expect(readOff(12.34, 5)).toBe("12,5");
    expect(readOff(3.04, 1)).toBe("3,0");
  });

  it("asks for the value of one cell on each axis", () => {
    render(<Editor initial={blank()} />);
    fireEvent.change(screen.getByLabelText("Одна клетка по X"), { target: { value: "0,1" } });
    fireEvent.change(screen.getByLabelText("Одна клетка по Y"), { target: { value: "-1" } });
    expect(screen.getByLabelText("Одна клетка по X")).toHaveAttribute("aria-invalid", "false");
    expect(screen.getByLabelText("Одна клетка по Y")).toHaveAttribute("aria-invalid", "true");
  });
});
