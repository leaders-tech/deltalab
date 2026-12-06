/*
This file tests the objects of the 3D lab tables (LabBody.ts): a body is taken by a point and follows the hand, leans and turns
as the keys say, never goes under the table, falls and stands upright when let go, shoves what stands in its way only
when it is not higher than that, and the bodies on the table do not go through each other.
Edit this file when LabBody.ts changes.
Copy a test pattern here when another kind of object is added to the lab.
*/

import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { boxHull, keepOnTable, LabBody, LEAN_MAX, MM, roundHull, separate, shove, type BodySpec } from "./LabBody";

function block(name: string, mass: number, radius: number, height: number): LabBody {
  const spec: BodySpec = { name, mass, footprint: [[0, 0, radius]], height, lift: 20, hull: roundHull(radius, radius, height) };
  return new LabBody(spec);
}

function run(body: LabBody, seconds: number, step = 1 / 60): void {
  for (let t = 0; t < seconds; t += step) {
    if (body.state === "held") body.stepHeld(step);
    else body.stepFree(step);
  }
}

describe("LabBody in the hand", () => {
  it("is taken by a point, rises by its lift and follows the hand", () => {
    const body = block("a", 0.2, 30, 100);
    body.grab(new THREE.Vector3(0, 0.05, 0));
    expect(body.state).toBe("held");
    expect(body.handGoal.y).toBeCloseTo(0.05 + 20 * MM, 9);
    body.handGoal.set(0.1, 0.12, -0.05);
    run(body, 1);
    // The held point is where the hand is.
    expect(body.hand.x).toBeCloseTo(0.1, 3);
    expect(body.position.x).toBeCloseTo(0.1, 3);
    expect(body.position.z).toBeCloseTo(-0.05, 3);
    expect(body.position.y).toBeCloseTo(0.12 - 0.05, 3);
  });

  it("never goes under the table, the hand gives way", () => {
    const body = block("a", 0.2, 30, 100);
    body.grab(new THREE.Vector3(0, 0.05, 0));
    body.handGoal.y = 0;
    run(body, 1);
    expect(body.lowest()).toBeGreaterThanOrEqual(-1e-6);
  });

  it("leans in the given direction, at most LEAN_MAX, and the lowest point stays on the table", () => {
    const body = block("a", 0.2, 30, 100);
    body.grab(new THREE.Vector3(0, 0.05, 0));
    body.handGoal.set(0, 0.2, 0);
    body.leanBy(1, 0);
    body.orient();
    // The top goes toward +x: the local up axis points to +x.
    const top = new THREE.Vector3(0, 1, 0).applyQuaternion(body.quaternion);
    expect(top.x).toBeGreaterThan(0.5);
    body.leanBy(10, 0);
    expect(body.lean.length()).toBeCloseTo(LEAN_MAX, 9);
    run(body, 1);
    expect(body.lowest()).toBeGreaterThanOrEqual(-1e-6);
  });

  it("turns about the vertical axis with yaw and keeps its footprint circles on the right place", () => {
    const body = new LabBody({ name: "ruler", mass: 0.06, footprint: [[100, 0, 10]], height: 5, lift: 10, hull: boxHull(200, 5, 30) });
    body.position.set(0.5, 0, 0.2);
    body.yaw = Math.PI / 2;
    const [[x, z, r]] = body.circles();
    expect(x).toBeCloseTo(0.5, 6);
    expect(z).toBeCloseTo(0.2 - 0.1, 6);
    expect(r).toBeCloseTo(0.01, 9);
  });
});

describe("LabBody let go", () => {
  it("falls to the table, stands upright and is at rest", () => {
    const body = block("a", 0.2, 30, 100);
    body.grab(new THREE.Vector3(0, 0.05, 0));
    body.handGoal.set(0, 0.3, 0);
    body.leanBy(0.8, 0.2);
    run(body, 1);
    body.release();
    expect(body.state).toBe("falling");
    run(body, 3);
    expect(body.state).toBe("rest");
    expect(body.lean.length()).toBe(0);
    expect(body.lowest()).toBeCloseTo(0, 4);
    expect(body.position.y).toBeCloseTo(0, 4);
  });

  it("falls with gravity: a drop of 0.2 m takes about √(2h/g)", () => {
    const body = block("a", 0.2, 30, 100);
    body.position.y = 0.2;
    body.state = "falling";
    let time = 0;
    const step = 1 / 240;
    while ((body.state as string) !== "rest" && time < 2) {
      body.stepFree(step);
      time += step;
    }
    expect(time).toBeGreaterThan(Math.sqrt((2 * 0.2) / 9.81) - 0.03);
    expect(time).toBeLessThan(Math.sqrt((2 * 0.2) / 9.81) + 0.15);
  });
});

describe("bodies among themselves", () => {
  it("do not stand through each other: the lighter one is pushed away more", () => {
    const heavy = block("heavy", 1, 30, 100);
    const light = block("light", 0.1, 30, 100);
    heavy.position.set(0, 0, 0);
    light.position.set(0.05, 0, 0);
    for (let i = 0; i < 120; i += 1) separate([heavy, light], 1 / 60);
    const distance = light.position.distanceTo(heavy.position);
    expect(distance).toBeGreaterThan(0.06 - 1e-3);
    expect(Math.abs(light.position.x - 0.05)).toBeGreaterThan(Math.abs(heavy.position.x));
  });

  it("do not touch when one is above the other", () => {
    const low = block("low", 1, 30, 50);
    const above = block("above", 1, 30, 50);
    above.position.set(0.01, 0.2, 0);
    expect(separate([low, above], 1)).toBe(false);
  });

  it("are shoved by a body in the hand that is not higher than they are, and left alone when it passes over", () => {
    const standing = block("standing", 1, 25, 112);
    standing.position.set(0, 0, 0);
    const carried = block("carried", 0.4, 30, 100);
    carried.position.set(0.03, 0.02, 0);
    carried.state = "held";
    expect(shove(carried, [standing, carried])).toBe(true);
    expect(standing.position.x).toBeLessThan(0);
    const over = block("over", 0.4, 30, 100);
    over.position.set(0.03, 0.2, 0);
    over.state = "held";
    const rest = block("rest", 1, 25, 112);
    expect(shove(over, [rest, over])).toBe(false);
    expect(rest.position.x).toBe(0);
  });

  it("stay on the table", () => {
    const body = block("a", 0.2, 30, 100);
    body.position.set(5, 0, -5);
    keepOnTable(body, 0.4, 0.3);
    expect(body.position.x).toBe(0.4);
    expect(body.position.z).toBe(-0.3);
  });
});
