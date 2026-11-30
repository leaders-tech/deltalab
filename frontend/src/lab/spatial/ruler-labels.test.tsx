/* Check the spatial ruler labels in the real equipment panel. Edit when instrument text changes. */
import "@testing-library/jest-dom/vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SetupPanel } from "../ui/SetupPanel";
import { DEFAULT_SETUP } from "../state";

it("names the spatial ruler consistently in instructions, errors and accessibility text", () => {
  const view = render(<SetupPanel spatial setup={{ ...DEFAULT_SETUP, stand: true }} onChange={vi.fn()} onNext={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Поставить: Металлическая линейка" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Линейку");
  view.rerender(
    <SetupPanel spatial setup={{ ...DEFAULT_SETUP, stand: true, clamp: true, string: true, bob: "steel30" }} onChange={vi.fn()} onNext={vi.fn()} />,
  );
  expect(screen.getByText(/линейка — измерить длину/)).toBeInTheDocument();
  expect(screen.getByRole("slider", { name: /Длина нити/ })).toHaveAttribute("aria-valuetext", "длина нити — измерьте её линейкой");
  expect(view.container).not.toHaveTextContent(/рулетк/i);
});
