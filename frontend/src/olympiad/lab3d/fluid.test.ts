/*
This file tests the water of the 3D lab tables (fluid.ts) against formulas: the area of a disc cut by a line, the volume
of a tilted round vessel against the exact cylinder cut by a plane, the plane found back from a volume, the lowest point of the
rim, the water held by a tilted vessel, the spilling over the lip and the path of a thrown drop.
Edit this file when fluid.ts changes.
Copy a test pattern here when another 3D scene gets its own liquid.
*/

import { describe, expect, it } from "vitest";
import { Basin, discArea, fall, lowestLip, ring, spill, volumeHeld } from "./fluid";

const R = 20;
const H = 100;
const tube = new Basin({ height: H, radius: () => R });
const unit = (x: number, y: number) => {
  const length = Math.hypot(x, y);
  return { x: x / length, y: y / length, z: 0 };
};

describe("discArea", () => {
  it("is the half, the whole and nothing for a line through the centre, outside, and beyond", () => {
    expect(discArea(10, 0)).toBeCloseTo((Math.PI * 100) / 2, 9);
    expect(discArea(10, 10)).toBeCloseTo(Math.PI * 100, 9);
    expect(discArea(10, 99)).toBeCloseTo(Math.PI * 100, 9);
    expect(discArea(10, -10)).toBe(0);
    expect(discArea(0, 1)).toBe(0);
  });

  it("adds up with the opposite side to the whole disc", () => {
    for (const x of [-7, -2.5, 0.3, 4, 9.9]) expect(discArea(10, x) + discArea(10, -x)).toBeCloseTo(Math.PI * 100, 9);
  });
});

describe("Basin of a straight cylinder", () => {
  it("holds πR²H and gives the upright volume πR²·depth", () => {
    expect(tube.capacity()).toBeCloseTo(Math.PI * R * R * H, 3);
    expect(tube.volumeBelow({ x: 0, y: 1, z: 0 }, 40)).toBeCloseTo(Math.PI * R * R * 40, 3);
    expect(tube.volumeBelow({ x: 0, y: 1, z: 0 }, 0)).toBe(0);
    expect(tube.volumeBelow({ x: 0, y: 1, z: 0 }, 500)).toBeCloseTo(tube.capacity(), 3);
  });

  it("gives the exact volume of a cylinder cut by a tilted plane (the middle of the surface stays at the mean level)", () => {
    // A plane through the middle of the cylinder at the height 50 cuts it in two equal halves, whatever the tilt.
    for (const tilt of [0.05, 0.2, 0.5, 0.8]) {
      const u = unit(Math.sin(tilt), Math.cos(tilt));
      const d = u.y * 50;
      expect(tube.volumeBelow(u, d)).toBeCloseTo((Math.PI * R * R * H) / 2, -1);
    }
  });

  it("has no jump of the volume between upright and a tiny tilt", () => {
    const upright = tube.volumeBelow({ x: 0, y: 1, z: 0 }, 30);
    for (const s of [0.0005, 0.002, 0.01, 0.04, 0.06]) {
      const u = unit(s, 1);
      expect(Math.abs(tube.volumeBelow(u, 30 * u.y) - upright)).toBeLessThan(upright * 0.01);
    }
  });

  it("finds the plane back from the volume (planeFor is the inverse of volumeBelow)", () => {
    for (const [x, y] of [[0, 1], [0.3, 1], [1, 1], [1, -0.2]] as const) {
      const u = unit(x, y);
      for (const volume of [2000, 20000, 60000, 100000]) {
        const d = tube.planeFor(u, volume);
        expect(tube.volumeBelow(u, d)).toBeCloseTo(volume, -1);
      }
    }
    expect(tube.planeFor({ x: 0, y: 1, z: 0 }, 0)).toBeLessThan(-R);
    expect(tube.planeFor({ x: 0, y: 1, z: 0 }, 1e9)).toBeGreaterThan(H);
  });

  it("works upside down: an inverted vessel holds the same as the rest below the plane", () => {
    const down = { x: 0, y: -1, z: 0 };
    expect(tube.volumeBelow(down, -H)).toBeCloseTo(0, 3);
    expect(tube.volumeBelow(down, 0)).toBeCloseTo(tube.capacity(), 3);
    // The plane at the depth 30 from the rim of the inverted vessel leaves 30 mm of water at the "top" (inner bottom): none, the vessel is open downwards.
    expect(tube.volumeBelow(down, -70)).toBeCloseTo(Math.PI * R * R * 30, 2);
  });

  it("contains the points inside and not those outside", () => {
    expect(tube.contains({ x: 0, y: 50, z: 0 })).toBe(true);
    expect(tube.contains({ x: R + 1, y: 50, z: 0 })).toBe(false);
    expect(tube.contains({ x: 0, y: -1, z: 0 })).toBe(false);
    expect(tube.contains({ x: 0, y: H + 1, z: 0 })).toBe(false);
  });

  it("outlines the surface in the plane, inside the vessel", () => {
    const u = unit(0.3, 1);
    const d = tube.planeFor(u, 60000);
    const outline = tube.surface(u, d);
    expect(outline.length).toBeGreaterThan(10);
    for (const p of outline) {
      expect(u.x * p.x + u.y * p.y + u.z * p.z).toBeCloseTo(d, 3);
      expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(R + 1e-6);
    }
    expect(tube.surface({ x: 0, y: 1, z: 0 }, 500)).toHaveLength(0);
  });
});

describe("Basin of a cone", () => {
  const cone = new Basin({ height: 60, radius: (y) => 10 + y / 3 });
  it("is wider at the top, so the first half of the depth holds less than half", () => {
    const half = cone.volumeBelow({ x: 0, y: 1, z: 0 }, 30);
    expect(half).toBeLessThan(cone.capacity() / 2);
    // A frustum of height 30 with radii 10 and 20.
    expect(half).toBeCloseTo((Math.PI * 30 * (10 * 10 + 10 * 20 + 20 * 20)) / 3, 0);
  });
});

describe("rim and spilling", () => {
  const lips = ring(R, H);
  it("finds the lowest point of the rim: all of it at the same level when upright, the downhill side when tilted", () => {
    const upright = lowestLip(lips, { x: 0, y: 1, z: 0 });
    expect(upright.level).toBeCloseTo(H, 9);
    const u = unit(0.5, 1);
    const tilted = lowestLip(lips, u);
    expect(tilted.point.x).toBeCloseTo(-R, 9);
    expect(tilted.level).toBeCloseTo(u.y * H - u.x * R, 9);
  });

  it("holds all water when upright and what is below the lip when tilted", () => {
    expect(volumeHeld(tube, lips, { x: 0, y: 1, z: 0 })).toBeCloseTo(tube.capacity(), 2);
    const u = unit(1, 1);
    expect(volumeHeld(tube, lips, u)).toBeLessThan(tube.capacity());
    expect(volumeHeld(tube, lips, u)).toBeGreaterThan(0);
  });

  it("lets the water above the lip run out with the time constant, and keeps what is below", () => {
    expect(spill(100, 120, 0.3, 1)).toEqual({ left: 100, gone: 0 });
    expect(spill(100, 40, 0.3, 0)).toEqual({ left: 100, gone: 0 });
    const step = spill(100, 40, 0.3, 0.3);
    expect(step.left).toBeCloseTo(40 + 60 / Math.E, 9);
    expect(step.gone + step.left).toBeCloseTo(100, 9);
    // Many short steps give the same as one long step (the law does not depend on the frame rate).
    let volume = 100;
    for (let i = 0; i < 30; i += 1) volume = spill(volume, 40, 0.3, 0.01).left;
    expect(volume).toBeCloseTo(step.left, 9);
  });
});

describe("fall", () => {
  it("drops straight down from rest: s = gt²/2", () => {
    const { points, end } = fall({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0 }, (p) => p.y <= 0, 0.001);
    const time = (points.length - 1) * 0.001;
    expect(end.y).toBeLessThanOrEqual(0);
    expect(time).toBeCloseTo(Math.sqrt(2 / 9.81), 1);
    expect(end.x).toBe(0);
  });

  it("is thrown forward with a constant horizontal velocity", () => {
    const { points, end } = fall({ x: 0, y: 0.5, z: 0 }, { x: 1, y: 0, z: 0 }, (p) => p.y <= 0, 0.001);
    const time = (points.length - 1) * 0.001;
    expect(end.x).toBeCloseTo(1 * time, 2);
    expect(end.x).toBeCloseTo(Math.sqrt((2 * 0.5) / 9.81), 1);
  });

  it("stops when the stop function says so and does not run forever", () => {
    expect(fall({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 0 }, () => true).points).toHaveLength(2);
    expect(fall({ x: 0, y: 1000, z: 0 }, { x: 0, y: 0, z: 0 }, () => false, 0.01, 0.5).points.length).toBeLessThanOrEqual(52);
  });
});
