/*
This file tests the sizes of the lab table of the topic § 2.2 (#49): the objects stand apart when the table is set, the 50 ml
scale fits on the measuring cylinder with room above it, and the jug holds enough for several portions. The motion and
the water are tested in src/lab3d/ (fluid, LabBody, Vessel); the picture itself needs WebGL and is checked in the browser test.
Edit this file when the sizes in VaseScene.ts change.
Copy a test pattern here when another 3D scene needs its objects to stand apart and fit their scales.
*/

import { describe, expect, it } from "vitest";
import { CYL, JUG, JUG_FULL_ML, VaseScene } from "./VaseScene";
import { CYLINDER_MAX_ML, CYLINDER_SCALE_ML, MAX_PORTIONS, OUTER_MAX, PORTION_ML } from "./vase";

describe("the table is set", () => {
  it("with the jug, the cylinder and the vase standing apart", () => {
    expect(Math.abs(CYL.x) - CYL.outer).toBeGreaterThan(OUTER_MAX);
    expect(CYL.x - (JUG.x + JUG.radius + 4)).toBeGreaterThan(CYL.outer);
  });

  it("with the jug's spout on the side of the cylinder", () => {
    expect(JUG.spout).toBeGreaterThan(JUG.radius);
    expect(JUG.x).toBeLessThan(CYL.x);
  });
});

describe("the measuring cylinder", () => {
  const height = CYL.top - CYL.bottom;
  const capacity = (Math.PI * CYL.inner ** 2 * height) / 1000;

  it("has the 50 ml scale with room above it, and holds a little more than the scale (the stored maximum)", () => {
    expect(CYLINDER_SCALE_ML * VaseScene.mmPerMl).toBeLessThan(height - 10);
    expect(capacity).toBeGreaterThan(CYLINDER_MAX_ML);
    expect(CYLINDER_MAX_ML).toBeGreaterThan(CYLINDER_SCALE_ML);
  });

  it("has a stroke every millilitre that is more than a millimetre apart, so it can be read", () => {
    expect(VaseScene.mmPerMl).toBeCloseTo(1000 / (Math.PI * CYL.inner ** 2), 9);
    expect(VaseScene.mmPerMl).toBeGreaterThan(1);
  });
});

describe("the jug", () => {
  it("holds several portions before it is filled again, and the portion fits the cylinder", () => {
    expect(JUG_FULL_ML).toBeGreaterThanOrEqual(5 * PORTION_ML);
    expect(PORTION_ML).toBeLessThan(CYLINDER_SCALE_ML);
    expect(MAX_PORTIONS * PORTION_ML).toBeGreaterThan(JUG_FULL_ML);
  });
});
