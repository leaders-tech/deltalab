/*
This file tests the vase of the topic § 2.2 against formulas: the curve goes through its points, the water volume is
the sum of discs πr²·dy (checked by an independent fine sum), the level comes back from the volume, and the vase holds
all 20 portions with the readings inside 10…130 mm (the graph of the topic is planned for that range).
Edit this file when vase.ts changes.
Copy a test pattern here when another olympiad topic gets its own equipment model.
*/

import { describe, expect, it } from "vitest";
import {
  BOTTOM,
  capacityMl,
  depthOf,
  INNER_HEIGHT,
  innerRadius,
  CYLINDER_MAX_ML,
  CYLINDER_SCALE_ML,
  cylinderPourFrom,
  cylinderRate,
  fillCylinder,
  JUG_POUR_FROM,
  JUG_RATE_MAX,
  jugRate,
  levelAboveTable,
  levelAt,
  MAX_PORTIONS,
  OUTER_MAX,
  PORTION_ML,
  PROFILE,
  pourCylinder,
  readingAt,
  RULER_ZERO,
  tiltStep,
  trueReading,
  VASE_SPARE_ML,
  volumeBelow,
  WALL,
} from "./vase";
import { RULER_START } from "./matchboxTextures";

/** An independent sum of thin discs with the midpoint rule and a much finer step. */
function discs(depth: number): number {
  const step = 0.001;
  let sum = 0;
  for (let y = step / 2; y < depth; y += step) sum += Math.PI * innerRadius(y) ** 2 * step;
  return sum;
}

describe("vase", () => {
  it("has a smooth inner shape that goes through its points", () => {
    for (const [y, r] of PROFILE) expect(innerRadius(y)).toBeCloseTo(r, 9);
    // No jumps: neighbouring tenths of a millimetre differ by much less than a millimetre.
    for (let y = 0.1; y <= INNER_HEIGHT; y += 0.1) expect(Math.abs(innerRadius(y) - innerRadius(y - 0.1))).toBeLessThan(0.1);
    expect(OUTER_MAX).toBeGreaterThanOrEqual(Math.max(...PROFILE.map(([, r]) => r)) + WALL);
  });

  it("counts the water volume as discs πr²·dy and finds the level back from it", () => {
    for (const depth of [5, 37.3, 80, 121.7, INNER_HEIGHT]) {
      expect(volumeBelow(depth) / discs(depth)).toBeCloseTo(1, 5);
      expect(depthOf(volumeBelow(depth))).toBeCloseTo(depth, 4);
    }
    expect(depthOf(0)).toBe(0);
    expect(depthOf(1e9)).toBe(INNER_HEIGHT);
  });

  it("holds all portions with room to spare, and the readings fit an axis from 10 to 130 mm", () => {
    expect(capacityMl()).toBeGreaterThan(MAX_PORTIONS * PORTION_ML + 50);
    expect(levelAboveTable(MAX_PORTIONS)).toBeLessThan(BOTTOM + INNER_HEIGHT - 8);
    expect(trueReading(1)).toBeGreaterThan(10.5);
    expect(trueReading(MAX_PORTIONS)).toBeLessThan(129.5);
    // An axis from 0 with 1 cm = 10 mm (12 cm long) does not hold them: the axis need not start at zero.
    expect(trueReading(MAX_PORTIONS)).toBeGreaterThan(120.5);
    for (let n = 1; n <= MAX_PORTIONS; n += 1) expect(trueReading(n)).toBeGreaterThan(trueReading(n - 1));
  });

  it("gives back the radius from two neighbouring levels: ΔV = πr²·Δh", () => {
    for (let n = 1; n < MAX_PORTIONS; n += 1) {
      const dh = levelAboveTable(n + 1) - levelAboveTable(n);
      const r = Math.sqrt((PORTION_ML * 1000) / (Math.PI * dh));
      const middle = (levelAboveTable(n + 1) + levelAboveTable(n)) / 2 - BOTTOM;
      expect(Math.abs(r - innerRadius(middle)) / innerRadius(middle)).toBeLessThan(0.02);
    }
  });

  it("reads the level from the ruler zero, which is the margin of the ruler above the table", () => {
    expect(RULER_ZERO).toBe(RULER_START);
    expect(trueReading(3)).toBeCloseTo(levelAboveTable(3) - RULER_ZERO, 9);
  });

  it("gives the level for any volume, not only for whole portions of 40 ml (#49)", () => {
    expect(levelAt(120)).toBeCloseTo(levelAboveTable(3), 9);
    expect(readingAt(118.5)).toBeLessThan(readingAt(120));
    expect(readingAt(0)).toBeCloseTo(BOTTOM - RULER_ZERO, 9);
  });

  it("fills the cylinder from the jug, never over its brim", () => {
    expect(fillCylinder(0, 12, 3)).toBeCloseTo(36, 9);
    expect(fillCylinder(36, 1, 4)).toBeCloseTo(40, 9);
    expect(fillCylinder(60, 12, 10)).toBe(CYLINDER_MAX_ML);
    expect(fillCylinder(10, 12, -1)).toBe(10);
    // Above the scale there is a little room, so 50 ml can be read without spilling.
    expect(CYLINDER_MAX_ML).toBeGreaterThan(CYLINDER_SCALE_ML + 5);
  });

  it("turns a vessel with the arrow keys: slowly with Shift, never past upright or past full tilt (#56)", () => {
    expect(tiltStep(0, 1, 1, false)).toBeCloseTo(0.6, 9);
    expect(tiltStep(0, 1, 1, true)).toBeCloseTo(0.15, 9);
    expect(tiltStep(0.5, -1, 0.5, false)).toBeCloseTo(0.2, 9);
    expect(tiltStep(0.5, 0, 1, false)).toBe(0.5);
    expect(tiltStep(0.9, 1, 5, false)).toBe(1);
    expect(tiltStep(0.1, -1, 5, false)).toBe(0);
  });

  it("makes the jug pour only when tilted enough, more the more it is tilted, drops just past the start (#56)", () => {
    expect(jugRate(0)).toBe(0);
    expect(jugRate(JUG_POUR_FROM)).toBe(0);
    expect(jugRate(JUG_POUR_FROM + 0.05)).toBeGreaterThan(0);
    expect(jugRate(JUG_POUR_FROM + 0.05)).toBeLessThan(1);
    expect(jugRate(0.8)).toBeGreaterThan(jugRate(0.75));
    expect(jugRate(1)).toBe(JUG_RATE_MAX);
    expect(jugRate(1.5)).toBe(JUG_RATE_MAX);
  });

  it("makes the cylinder pour later when less water is left in it, and run dry at full tilt (#56)", () => {
    expect(cylinderPourFrom(0)).toBeGreaterThan(cylinderPourFrom(CYLINDER_MAX_ML));
    expect(cylinderRate(0.3, 40)).toBe(0);
    expect(cylinderRate(1, 40)).toBeGreaterThan(cylinderRate(0.7, 40));
    expect(cylinderRate(1, 0)).toBe(0);
    // A cylinder held at full tilt empties completely, also the last drops.
    let state = { vase: 0, cylinder: 40 };
    for (let i = 0; i < 400 && state.cylinder > 0; i += 1) state = pourCylinder(state.vase, state.cylinder, 1, 0.05);
    expect(state.cylinder).toBe(0);
    expect(state.vase).toBeCloseTo(40, 9);
    // Tilted a little, it keeps what is below the pouring tilt.
    const held = pourCylinder(0, 40, 0.5, 10);
    expect(held.cylinder).toBeGreaterThan(0);
    expect(held.vase + held.cylinder).toBeCloseTo(40, 9);
  });

  it("never lets the vase fill closer than the spare to the rim", () => {
    const full = capacityMl() - VASE_SPARE_ML;
    const state = pourCylinder(full - 10, 40, 1, 5);
    expect(state.vase).toBeCloseTo(full, 6);
    expect(state.cylinder).toBeCloseTo(30, 6);
    expect(pourCylinder(full, 40, 1, 5)).toEqual({ vase: full, cylinder: 40 });
    expect(MAX_PORTIONS).toBe(20);
  });
});
