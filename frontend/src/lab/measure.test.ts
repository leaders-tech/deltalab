/*
This file checks the rules for writing a measurement into the journal, the stopwatch text, axis ticks, and card texts.
Edit this file when measure.ts, ticks.ts, or shared/projects.ts change.
Copy a test pattern here when you add another small helper.
*/

import { formatStopwatch, prepareMeasurement } from "./measure";
import { niceTicks } from "./ticks";
import { measurementsLabel } from "../shared/projects";

const good = { lengthText: "62,4", oscillations: 10, stopwatch: 15.83, running: false, angle: 7, bob: "steel30" as const };

describe("writing a measurement", () => {
  it("accepts a complete measurement", () => {
    expect(prepareMeasurement(good)).toEqual({ L_cm: 62.4, N: 10, t: 15.83, angle: 7, bob: "steel30" });
  });

  it("explains what is missing", () => {
    expect(prepareMeasurement({ ...good, running: true })).toMatch(/Остановите секундомер/);
    expect(prepareMeasurement({ ...good, stopwatch: 0 })).toMatch(/секундомером/);
    expect(prepareMeasurement({ ...good, lengthText: "" })).toMatch(/длину/);
    expect(prepareMeasurement({ ...good, lengthText: "0,624" })).toMatch(/сантиметрах/);
    expect(prepareMeasurement({ ...good, oscillations: 0 })).toMatch(/колебаний/);
    expect(prepareMeasurement({ ...good, bob: null })).toMatch(/груз/);
  });
});

describe("small helpers", () => {
  it("shows the stopwatch like a real one", () => {
    expect(formatStopwatch(0)).toBe("0:00,00");
    expect(formatStopwatch(15.83)).toBe("0:15,83");
    expect(formatStopwatch(75.2)).toBe("1:15,20");
  });

  it("picks round axis ticks", () => {
    expect(niceTicks(1.1)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1, 1.2]);
    expect(niceTicks(4.6, 5)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("writes the number of measurements in Russian", () => {
    expect(measurementsLabel(0)).toBe("Нет измерений");
    expect(measurementsLabel(1)).toBe("1 измерение");
    expect(measurementsLabel(3)).toBe("3 измерения");
    expect(measurementsLabel(12)).toBe("12 измерений");
    expect(measurementsLabel(21)).toBe("21 измерение");
  });
});
