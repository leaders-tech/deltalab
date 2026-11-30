/* Checks manual measurement behavior. Edit with the instruments; copy for another measurement control. */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MechanicsInstruments } from "./MechanicsInstruments";
import { MechanicsForceGauge } from "./MechanicsForceGauge";

describe("manual instruments", () => {
  it("measures only after the student starts and stops the stopwatch", () => {
    const { rerender } = render(<MechanicsInstruments position={0} time={0} running />);
    const output = screen.getByText("0,00 с");
    rerender(<MechanicsInstruments position={0.1} time={2} running />);
    expect(output.textContent).toBe("0,00 с");
    fireEvent.click(screen.getByRole("button", { name: /Запустить секундомер/i }));
    rerender(<MechanicsInstruments position={0.2} time={3.5} running />);
    expect(output.textContent).toBe("1,50 с");
    fireEvent.click(screen.getByRole("button", { name: /Остановить секундомер/i }));
    rerender(<MechanicsInstruments position={0.3} time={5} running />);
    expect(output.textContent).toBe("1,50 с");
  });
  it("moves the spring balance pointer in proportion to force and limits its range", () => {
    const { container, rerender } = render(<MechanicsForceGauge force={0} />);
    const pointer = () => container.querySelectorAll("path")[1].getAttribute("d");
    expect(pointer()).toContain("85 55");
    rerender(<MechanicsForceGauge force={5} />);
    expect(pointer()).toContain("85 155");
    rerender(<MechanicsForceGauge force={20} />);
    expect(pointer()).toContain("85 255");
  });
});
