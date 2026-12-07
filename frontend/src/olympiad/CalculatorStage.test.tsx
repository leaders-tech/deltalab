/*
This file tests the window of the topic § 2.3 around the 3D table (the scene is replaced by a stand-in here, WebGL is
tested in the browser): the slip gets the numbers of the exercise and is written again when they change, the status line
tells what is in the hand, the table is set again, and the touch buttons lean and turn the thing in the hand.
Edit this file when CalculatorStage.tsx changes.
Copy a test pattern here when another 3D window gets controls.
*/

import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CalculatorStage } from "./CalculatorStage";

const stage = vi.hoisted(() => ({
  fail: false,
  onHold: undefined as undefined | ((name: string | null) => void),
  slips: [] as { symbol: string; text: string }[][],
  calls: [] as string[],
  touch: [] as number[][],
}));

// The physics engine (WebAssembly) is not needed by a stand-in scene.
vi.mock("./lab3d/physics", () => ({ loadPhysics: () => Promise.resolve(), physicsLoaded: () => true }));

vi.mock("./CalculatorScene", () => ({
  CalculatorScene: class {
    constructor(_canvas: unknown, events: { onHold?: (name: string | null) => void }) {
      if (stage.fail) throw new Error("no webgl");
      stage.onHold = events.onHold;
    }
    setSlip(lines: { symbol: string; text: string }[]) {
      stage.slips.push(lines);
    }
    resetTable() {
      stage.calls.push("resetTable");
    }
    resetView() {
      stage.calls.push("resetView");
    }
    closeUp() {
      stage.calls.push("closeUp");
    }
    setTouch(x: number, z: number, turn: number) {
      stage.touch.push([x, z, turn]);
    }
    dispose() {}
  },
}));

const lines = (value: string) => [
  { symbol: "V", text: value },
  { symbol: "ΔV", text: "2,718" },
];

beforeEach(() => {
  stage.fail = false;
  stage.slips = [];
  stage.calls = [];
  stage.touch = [];
});

describe("CalculatorStage", () => {
  it("writes the numbers on the slip, and again only when they change", () => {
    const { rerender } = render(<CalculatorStage lines={lines("87,4519")} />);
    expect(stage.slips).toEqual([lines("87,4519")]);
    rerender(<CalculatorStage lines={lines("87,4519")} />);
    expect(stage.slips).toHaveLength(1);
    rerender(<CalculatorStage lines={lines("0,84193")} />);
    expect(stage.slips).toHaveLength(2);
  });

  it("tells what is in the hand", () => {
    render(<CalculatorStage lines={lines("1")} />);
    expect(screen.getByRole("status")).toHaveTextContent("");
    act(() => stage.onHold?.("pencil"));
    expect(screen.getByRole("status")).toHaveTextContent("В руке: карандаш");
    act(() => stage.onHold?.("calculator"));
    expect(screen.getByRole("status")).toHaveTextContent("В руке: калькулятор");
    act(() => stage.onHold?.(null));
    expect(screen.getByRole("status")).toHaveTextContent("");
  });

  it("gives the buttons around the picture to the scene", () => {
    render(<CalculatorStage lines={lines("1")} />);
    fireEvent.click(screen.getByRole("button", { name: "Расставить стол" }));
    fireEvent.click(screen.getByRole("button", { name: "Вид спереди" }));
    fireEvent.click(screen.getByRole("button", { name: "Крупно: клавиши" }));
    expect(stage.calls).toEqual(["resetTable", "resetView", "closeUp"]);
    const left = screen.getByRole("button", { name: "Наклонить влево" });
    fireEvent.pointerDown(left);
    fireEvent.pointerUp(left);
    const turn = screen.getByRole("button", { name: "Повернуть вправо" });
    fireEvent.pointerDown(turn);
    fireEvent.pointerCancel(turn);
    expect(stage.touch).toEqual([
      [-1, 0, 0],
      [0, 0, 0],
      [0, 0, 1],
      [0, 0, 0],
    ]);
  });

  it("says so when there is no WebGL", () => {
    stage.fail = true;
    render(<CalculatorStage lines={lines("1")} />);
    expect(screen.getByText(/браузер не поддерживает WebGL/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Расставить стол" })).toBeDisabled();
  });
});
