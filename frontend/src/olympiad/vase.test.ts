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
  canTransfer,
  CYLINDER_MAX_ML,
  CYLINDER_SCALE_ML,
  fillCylinder,
  JUG_RATE,
  levelAboveTable,
  levelAt,
  MAX_PORTIONS,
  OUTER_MAX,
  PORTION_ML,
  PROFILE,
  readingAt,
  RULER_ZERO,
  trueReading,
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

  it("fills the cylinder from the jug while the button is held, never over its brim", () => {
    expect(fillCylinder(0, JUG_RATE.stream, 3)).toBeCloseTo(36, 9);
    expect(fillCylinder(36, JUG_RATE.drops, 4)).toBeCloseTo(40, 9);
    expect(fillCylinder(60, JUG_RATE.stream, 10)).toBe(CYLINDER_MAX_ML);
    expect(fillCylinder(10, JUG_RATE.stream, -1)).toBe(10);
    // Above the scale there is a little room, so 50 ml can be read without spilling.
    expect(CYLINDER_MAX_ML).toBeGreaterThan(CYLINDER_SCALE_ML + 5);
  });

  it("lets the cylinder be poured into the vase only when there is water and room", () => {
    expect(canTransfer(0, 40, 0)).toBe(true);
    expect(canTransfer(0, 0, 0)).toBe(false);
    expect(canTransfer(760, 40, MAX_PORTIONS)).toBe(false);
    expect(canTransfer(capacityMl() - 40, 40, 5)).toBe(false);
  });
});
