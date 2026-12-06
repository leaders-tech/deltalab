/*
This file tests the main view of the topic § 2.1 (#55): the "Вид сверху" button puts the camera almost straight above the
box, with the ruler scale on the far side, and inside the angles the mouse is allowed to reach. The picture itself needs WebGL.
Edit this file when the main view in MatchboxScene.ts changes.
Copy a test pattern here when another 3D scene has a fixed camera view.
*/

import { describe, expect, it } from "vitest";
import { TOP_VIEW_POLAR, topViewDirection } from "./MatchboxScene";

describe("top view of the box", () => {
  it("looks almost straight down: the camera is above the box, not in front of it", () => {
    const direction = topViewDirection();
    expect(direction.length()).toBeCloseTo(1, 10);
    expect(direction.y).toBeGreaterThan(0.99);
    expect(Math.abs(direction.x)).toBe(0);
  });

  it("tilts a little towards the student, so the scale on the far edge stays at the top of the picture", () => {
    expect(topViewDirection().z).toBeGreaterThan(0);
    expect(TOP_VIEW_POLAR).toBeGreaterThanOrEqual(0.05); // not above the highest angle the mouse reaches
    expect(TOP_VIEW_POLAR).toBeLessThan(0.2);
  });
});
