/* Checks incline measurement marks. Edit with the ruler geometry; copy for another instrument. */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MechanicsGeometryRulers } from "./MechanicsGeometryRulers";

const setup = { angle: 30, armLeft: 30, armRight: 30, incline: true, lever: false, connected: true };
describe("incline measurements", () => {
  it("marks the same two observed positions on the path and height rulers", () => {
    const { container, rerender } = render(<MechanicsGeometryRulers {...setup} position={-.5} />);
    fireEvent.click(screen.getByRole("button", { name: "Начало" }));
    rerender(<MechanicsGeometryRulers {...setup} position={.5} />);
    fireEvent.click(screen.getByRole("button", { name: "Конец" }));
    const path1 = container.querySelector('[data-mark="path-1"]')?.getAttribute("d");
    const path2 = container.querySelector('[data-mark="path-2"]')?.getAttribute("d");
    const height1 = container.querySelector('[data-mark="height-1"]')?.getAttribute("d");
    const height2 = container.querySelector('[data-mark="height-2"]')?.getAttribute("d");
    expect(Number(path1?.split(" ")[1])).toBeCloseTo(50);
    expect(Number(path2?.split(" ")[1])).toBeCloseTo(250);
    expect(Number(height1?.split(" ")[2])).toBeCloseTo(265);
    expect(Number(height2?.split(" ")[2])).toBeCloseTo(165);
    rerender(<MechanicsGeometryRulers {...setup} angle={45} position={.5} />);
    expect(container.querySelector('[data-mark="path-1"]')).toBeNull();
  });
  it("cannot mark positions without an assembled block", () => {
    render(<MechanicsGeometryRulers {...setup} connected={false} position={0} />);
    expect(screen.getByRole("button", { name: "Начало" })).toBeDisabled();
  });
});
