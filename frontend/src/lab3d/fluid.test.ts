/*
This file tests the water of the 3D lab tables (fluid.ts) against formulas: the area of a disc cut by a line, the volume
of a tilted round vessel against the exact cylinder cut by a plane, the plane found back from a volume, the lowest point of the
rim, the water held by a tilted vessel, the centre of mass of the liquid, the weir law of the flow over the rim, the
frequency of sloshing, and the radius and the break-up of a falling stream.
Edit this file when fluid.ts changes.
Copy a test pattern here when another 3D scene gets its own liquid.
*/

import { describe, expect, it } from "vitest";
import { Basin, breakupTime, crest, crestSpeed, discArea, lowestLip, ring, sloshFrequency, streamRadius, volumeHeld, WEIR } from "./fluid";
import { G } from "./physics";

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

  it("lets nothing over a rim that is all above the surface", () => {
    expect(crest(lips, { x: 0, y: 1, z: 0 }, H - 1).rate).toBe(0);
  });

  it("runs over a level rim by the weir law Q = C·⅔·√(2g)·L·h^{3/2}, L the whole rim", () => {
    for (const h of [0.5, 1, 2, 4]) {
      const flow = crest(ring(R, H, 720), { x: 0, y: 1, z: 0 }, H + h);
      const expected = WEIR * (2 / 3) * Math.sqrt(2 * G) * 2 * Math.PI * R * 1e-3 * (h * 1e-3) ** 1.5;
      expect(flow.rate / expected).toBeCloseTo(1, 3);
      expect(flow.head).toBeCloseTo(h, 6);
      expect(flow.width).toBeCloseTo(2 * Math.PI * R, 0);
    }
  });

  it("runs over the lowest side of a tilted rim only, and more as the surface rises", () => {
    const u = unit(0.3, 1);
    const low = lowestLip(lips, u).level;
    const a = crest(lips, u, low + 0.5);
    const b = crest(lips, u, low + 2);
    expect(a.rate).toBeGreaterThan(0);
    expect(b.rate).toBeGreaterThan(a.rate * Math.pow(4, 1.5));
    expect(a.point.x).toBeLessThan(-0.9 * R);
    expect(a.width).toBeLessThan(b.width);
  });

  it("throws the water off the rim at √(g·⅔h)", () => {
    expect(crestSpeed(0)).toBe(0);
    expect(crestSpeed(3)).toBeCloseTo(Math.sqrt(G * 0.002), 9);
  });
});

describe("the liquid inside", () => {
  it("has its centre of mass at half the depth in an upright tube, and toward the low side when tilted", () => {
    const up = tube.centroid({ x: 0, y: 1, z: 0 }, 40);
    expect(up.y).toBeCloseTo(20, 0);
    expect(Math.hypot(up.x, up.z)).toBeLessThan(1e-9);
    const u = unit(0.4, 1);
    const d = tube.planeFor(u, Math.PI * R * R * 40);
    const tilted = tube.centroid(u, d);
    // The water lies toward −x (the low side), its centre of mass by the exact cut cylinder: x̄ = −R² tanθ / (4h̄).
    expect(tilted.x).toBeCloseTo((-R * R * 0.4) / (4 * 40), 1);
    expect(tilted.y).toBeCloseTo(20 + (R * R * 0.16) / (8 * 40), 1);
  });

  it("sloshes with ω² = (1.841g/R)·tanh(1.841h/R): faster in a narrow vessel, slower when shallow", () => {
    const deep = sloshFrequency(20, 100);
    expect(deep).toBeCloseTo(Math.sqrt((1.841 * G) / 0.02), 6);
    expect(sloshFrequency(10, 100)).toBeGreaterThan(deep);
    expect(sloshFrequency(20, 3)).toBeLessThan(deep);
  });
});

describe("a falling stream", () => {
  it("narrows as it speeds up: πr²v = Q", () => {
    const q = 5e-6;
    for (const v of [0.2, 1, 2]) expect(Math.PI * streamRadius(q, v) ** 2 * v).toBeCloseTo(q, 12);
    expect(streamRadius(q, 2)).toBeLessThan(streamRadius(q, 0.2));
  });

  it("breaks into drops later the thicker it is (time ∝ r^{3/2})", () => {
    expect(breakupTime(0.002) / breakupTime(0.001)).toBeCloseTo(Math.pow(2, 1.5), 6);
  });
});
