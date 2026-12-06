/*
This file tests where the jug and the measuring cylinder of the topic § 2.2 pour (#49): the tilted jug holds its spout
over the opening of the cylinder, the lifted cylinder holds its mouth over the opening of the vase, above the rim, and
both stand on the table when resting. Only the poses are tested here; the picture itself needs WebGL.
Edit this file when the poses in VaseScene.ts change.
Copy a test pattern here when another 3D scene moves a piece of equipment to pour or to measure.
*/

import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { CYL, CYLINDER_POSE, JUG, JUG_POSE, MOUTH, pointAt, SPOUT } from "./VaseScene";
import { BOTTOM, INNER_HEIGHT, innerRadius, JUG_POUR_FROM, OUTER_MAX } from "./vase";

const MM = 0.001;

describe("pouring poses", () => {
  it("rest on the table and do not stand in the vase", () => {
    expect(CYLINDER_POSE.rest.y).toBe(0);
    expect(JUG_POSE.rest.y).toBe(0);
    // The jug, the cylinder and the vase stand apart.
    expect(Math.abs(CYL.x) - CYL.outer).toBeGreaterThan(OUTER_MAX);
    expect(CYL.x - (JUG.x + JUG.radius + 4)).toBeGreaterThan(CYL.outer);
  });

  it("tilt the jug with its spout over the opening of the cylinder, above its rim", () => {
    const spout = pointAt(JUG_POSE, SPOUT, 1, 1);
    const fromAxis = Math.hypot(spout.x / MM - CYL.x, spout.z / MM - CYL.z);
    expect(fromAxis).toBeLessThan(CYL.inner - 4);
    expect(spout.y / MM).toBeGreaterThan(CYL.top + 5);
    // Resting, the spout is not over the cylinder.
    const resting = pointAt(JUG_POSE, SPOUT, 0, 0);
    expect(Math.hypot(resting.x / MM - CYL.x, resting.z / MM - CYL.z)).toBeGreaterThan(CYL.outer);
  });

  it("lift the cylinder with its mouth over the opening of the vase, above the rim, turned down", () => {
    const mouth = pointAt(CYLINDER_POSE, MOUTH, 1, 1);
    const rim = innerRadius(INNER_HEIGHT);
    expect(Math.hypot(mouth.x, mouth.z) / MM).toBeLessThan(rim - 10);
    expect(mouth.y / MM).toBeGreaterThan(BOTTOM + INNER_HEIGHT + 10);
    // The bottom of the cylinder is higher than its mouth: the water runs out.
    const bottom = pointAt(CYLINDER_POSE, new THREE.Vector3(0, CYL.bottom * MM, 0), 1, 1);
    expect(bottom.y).toBeGreaterThan(mouth.y);
  });

  it("hold the jug over its place upright, clear of the cylinder, then turn it about its foot (#56)", () => {
    const upright = pointAt(JUG_POSE, SPOUT, 1, 0);
    // Held upright, the jug is raised a little off the table and its spout is well to the left of the cylinder.
    expect(upright.y / MM).toBeGreaterThan(JUG.height);
    expect(CYL.x - upright.x / MM).toBeGreaterThan(CYL.outer + 10);
    // The jug stands on the table before it is taken, and is lifted off it when held.
    expect(pointAt(JUG_POSE, new THREE.Vector3(0, 0, 0), 0, 0).y).toBe(0);
    expect(pointAt(JUG_POSE, new THREE.Vector3(0, 0, 0), 1, 0).y / MM).toBeGreaterThan(30);
  });

  it("start the stream of the jug when its spout is already over the opening of the cylinder (#56)", () => {
    const spout = pointAt(JUG_POSE, SPOUT, 1, JUG_POUR_FROM);
    expect(Math.hypot(spout.x / MM - CYL.x, spout.z / MM - CYL.z)).toBeLessThan(CYL.inner);
  });

  it("hold the cylinder upright beside the vase, above the rim, and turn it over the vase (#56)", () => {
    const rim = innerRadius(INNER_HEIGHT);
    for (let k = 0; k <= 1; k += 0.25) {
      const body = pointAt(CYLINDER_POSE, new THREE.Vector3(0, CYL.top * MM, 0), 1, k);
      // The top of the cylinder never goes into the vase.
      expect(body.y / MM).toBeGreaterThan(BOTTOM + INNER_HEIGHT);
    }
    const upright = pointAt(CYLINDER_POSE, MOUTH, 1, 0);
    expect(Math.abs(upright.x / MM)).toBeGreaterThan(rim + CYL.outer);
    // From the tilt where the cylinder starts to pour, its mouth is over the vase.
    const pouring = pointAt(CYLINDER_POSE, MOUTH, 1, 0.45);
    expect(Math.hypot(pouring.x, pouring.z) / MM).toBeLessThan(rim - 10);
  });
});
