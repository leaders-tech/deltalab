/*
This file tests the matchbox of the topic § 2.1: its sizes are those of a real matchbox, they differ from place to
place like a crumpled box (so the readings differ), and the true volume is the product of the average sizes.
Edit this file when matchbox.ts changes. Copy a test pattern here when another olympiad topic gets its equipment.
*/

import { describe, expect, it } from "vitest";
import { DIMENSIONS, EDGE_MARGIN, FACES, HALF_DIVISION, sizeAt, sizeRange, trueSize, trueVolume } from "./matchbox";

describe("matchbox", () => {
  it("has the sizes of a usual matchbox: about 52 × 36 × 15 mm", () => {
    expect(trueSize("a")).toBeGreaterThan(50);
    expect(trueSize("a")).toBeLessThan(53);
    expect(trueSize("b")).toBeGreaterThan(35);
    expect(trueSize("b")).toBeLessThan(38);
    expect(trueSize("c")).toBeGreaterThan(14);
    expect(trueSize("c")).toBeLessThan(16.5);
  });

  it("is crumpled: each size changes by more than a half division but by less than 2 mm", () => {
    for (const dim of DIMENSIONS) {
      const { min, max } = sizeRange(dim);
      expect(max - min, dim).toBeGreaterThan(HALF_DIVISION);
      expect(max - min, dim).toBeLessThan(2);
      expect(trueSize(dim)).toBeGreaterThan(min);
      expect(trueSize(dim)).toBeLessThan(max);
    }
  });

  it("is the same every time (no random noise) and the far edge is always beyond the near edge", () => {
    for (const dim of DIMENSIONS) {
      const face = FACES[dim];
      for (let t = 0; t <= face.span; t += 0.5) {
        expect(face.far(t)).toBeGreaterThan(face.near(t) + 10);
        expect(sizeAt(dim, t)).toBe(sizeAt(dim, t));
      }
    }
  });

  it("spans across the face as wide as the other size of the box", () => {
    expect(FACES.a.span).toBeCloseTo(trueSize("b"), 0);
    expect(FACES.b.span).toBeCloseTo(trueSize("a"), 0);
    expect(FACES.c.span).toBeCloseTo(trueSize("a"), 0);
    expect(EDGE_MARGIN).toBeGreaterThan(0);
  });

  it("gives the true volume as the product of the average sizes", () => {
    expect(trueVolume()).toBeCloseTo(trueSize("a") * trueSize("b") * trueSize("c"), 6);
    expect(trueVolume()).toBeGreaterThan(25_000);
    expect(trueVolume()).toBeLessThan(31_000);
  });
});
