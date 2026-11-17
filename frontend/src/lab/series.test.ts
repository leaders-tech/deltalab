/*
This file checks how the journal becomes series, points, and g, and that old or broken saved projects still load.
Edit this file when series.ts or state.ts changes.
Copy a test pattern here when you add another rule for the journal.
*/

import { computeG, groups, points } from "./series";
import { defaultState, missingFor, normalizeState, removeItem, setupProblems, type Measurement } from "./state";
import { BOBS, maxStringLength } from "./physics";

const g = 9.81;

function m(L_cm: number, extra: Partial<Measurement> = {}): Measurement {
  // An ideal measurement: T = 2π√(l/g), 10 oscillations.
  const T = 2 * Math.PI * Math.sqrt(L_cm / 100 / g);
  return { id: `${L_cm}-${Math.random()}`, L_cm, N: 10, t: 10 * T, angle: 5, bob: "steel30", at: "", ...extra };
}

describe("journal processing", () => {
  it("finds g from ideal data", () => {
    const result = computeG([m(30), m(50), m(70), m(90)], { throughOrigin: false, bob: "all" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.g).toBeCloseTo(g, 6);
      expect(result.fit.b).toBeCloseTo(0, 8);
      expect(result.lengths).toBe(4);
    }
  });

  it("needs three different lengths", () => {
    const result = computeG([m(30), m(30), m(50)], { throughOrigin: false, bob: "all" });
    expect(result.ok).toBe(false);
  });

  it("filters by ball", () => {
    const list = [m(30), m(50), m(70), m(40, { bob: "wood30" })];
    expect(points(list, "wood30")).toHaveLength(1);
    expect(computeG(list, { throughOrigin: true, bob: "wood30" }).ok).toBe(false);
  });

  it("groups repeated measurements into series with an average", () => {
    const list = [m(50, { t: 14.2 }), m(50, { t: 14.4 }), m(70)];
    const series = groups(list);
    expect(series).toHaveLength(2);
    expect(series[0].n).toBe(2);
    expect(series[0].T).toBeCloseTo(1.43, 10);
    expect(series[0].sT).toBeCloseTo(0.01, 10);
  });
});

describe("saved state", () => {
  it("turns an empty project into the default state", () => {
    expect(normalizeState({})).toEqual(defaultState());
    expect(normalizeState(null)).toEqual(defaultState());
  });

  it("drops broken measurements and keeps good ones", () => {
    const state = normalizeState({
      stage: "graph",
      measurements: [m(50), { L_cm: -1, N: 10, t: 3, bob: "steel30" }, { L_cm: 50, N: 10, t: 14, bob: "gold" }, "junk"],
    });
    expect(state.stage).toBe("graph");
    expect(state.measurements).toHaveLength(1);
  });

  it("keeps the string short enough for the clamp height", () => {
    const state = normalizeState({ setup: { stand: true, clamp: true, clampHeight: 0.5, string: true, stringLength: 2, bob: "steel30" } });
    expect(state.setup.stringLength).toBeLessThanOrEqual(maxStringLength(0.5, BOBS.steel30));
    expect(setupProblems(state.setup)).toEqual([]);
  });
});

describe("assembly rules", () => {
  it("asks for the stand before the clamp, and so on", () => {
    const setup = defaultState().setup;
    expect(missingFor(setup, "clamp")).toMatch(/штатив/);
    expect(missingFor({ ...setup, stand: true }, "clamp")).toBeNull();
    expect(missingFor({ ...setup, stand: true }, "string")).toMatch(/лапк/);
  });

  it("removes everything that hangs on a removed part", () => {
    const full = { ...defaultState().setup, stand: true, clamp: true, string: true, bob: "steel30" as const, tape: true, protractor: true, stopwatch: true };
    const without = removeItem(full, "stand");
    expect(without).toMatchObject({ stand: false, clamp: false, string: false, bob: null, tape: false, protractor: false, stopwatch: true });
  });

  it("lists what is missing", () => {
    expect(setupProblems(defaultState().setup)).toHaveLength(4);
  });
});
