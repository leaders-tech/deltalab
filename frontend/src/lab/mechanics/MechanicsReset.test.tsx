/* Checks that starting a fresh run resets the manual stopwatch. Edit when reset behavior changes. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MechanicsCart } from "./MechanicsCart";

afterEach(() => vi.unstubAllGlobals());
it("resets the stopwatch when the cart is reset", () => {
  let frame: FrameRequestCallback | undefined;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { frame = callback; return 1; });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  render(<MechanicsCart data={{ angle: 5, force: 0 }} onChange={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Отпустить" }));
  fireEvent.click(screen.getByRole("button", { name: "Запустить секундомер" }));
  act(() => { frame?.(performance.now() + 1000); });
  expect(screen.getByText(/0,0[1-9] с/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Сбросить" }));
  expect(screen.getByText("0,00 с")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Остановить секундомер" })).toBeDisabled();
});
