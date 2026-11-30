/* Tests where spatial controls appear as the student changes tabs. Edit when the stage portal changes. */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SpatialStage } from "./SpatialStage";

vi.mock("./RulerZoom", () => ({ RulerZoom: () => <div>Ruler magnification</div> }));
vi.mock("../ui/SetupPanel", () => ({ SetupPanel: () => <div>Setup controls</div> }));

afterEach(() => vi.restoreAllMocks());
it("shows the assembled ruler in the measurements panel without duplicating setup controls", () => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  const panel = document.createElement("div");
  document.body.append(panel);
  const state = { setup: { stand: true, clamp: true, string: true, bob: "steel30", tape: true } };
  const view = render(<SpatialStage initialState={state} panelTarget={panel} panelMode="measurements" />);
  expect(screen.getByText("Ruler magnification")).toBeInTheDocument();
  expect(screen.queryByText("Setup controls")).not.toBeInTheDocument();
  view.rerender(<SpatialStage initialState={state} panelTarget={panel} panelMode="equipment" />);
  expect(screen.getByText("Setup controls")).toBeInTheDocument();
  view.unmount();
  panel.remove();
  errors.mockRestore();
});
