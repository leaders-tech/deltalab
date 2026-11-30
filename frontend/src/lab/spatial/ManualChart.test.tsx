/* Checks graph editing and faithful rendering. Edit when plot behavior changes; copy for a graph interaction test. */
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { ManualChart, ManualChartPlot } from "./ManualChart";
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
    const { container } = render(<ManualChartPlot state={state} />);
    const path = container.querySelector("path")!;
    expect(path.getAttribute("d")).toMatch(/^M60 /); // x=0 starts at sqrt(intercept)
    expect(Number(path.getAttribute("d")!.match(/^M60 ([\d.]+)/)![1])).toBeCloseTo(270 - (Math.sqrt(0.5) / Number(state.graph.ymax)) * 220);
    expect(container.querySelectorAll("circle")).toHaveLength(3);
    expect(container.querySelector("clipPath")).toBeInTheDocument();
  });
});
