/*
This file tests the rigid bodies of the 3D lab tables (LabBody.ts in LabWorld.ts) against the laws they must obey:
free fall s = gt²/2, rest on the table without creeping, sliding to a stop after v²/(2μg), tipping over beyond the
angle where the centre of mass passes the edge of the foot (and standing up again before it), standing on another body,
falling into a hollow glass, the hand that carries and turns a body but cannot push it through the table, and the table
edges that keep everything on it.
Edit this file when LabBody.ts or LabWorld.ts change.
Copy a test pattern here when another kind of body is added.
*/

import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { LabBody, latheWall, MM, SURFACES, type BodySpec } from "./LabBody";
import { LabWorld } from "./LabWorld";
import { G, loadPhysics } from "./physics";

beforeAll(async () => {
  await loadPhysics();
});

const box = (name: string, size: [number, number, number], mass: number, extra: Partial<BodySpec> = {}): LabBody =>
  new LabBody({ name, parts: [{ kind: "box", size, at: [0, size[1] / 2, 0], mass }], surface: SURFACES.wood, height: size[1], lift: 10, ...extra });

function run(lab: LabWorld, seconds: number, each?: () => void): void {
  for (let t = 0; t < seconds; t += 1 / 60) {
    each?.();
    lab.step(1 / 60);
  }
}

describe("a body on the table", () => {
  it("falls freely by s = gt²/2 before it touches anything", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const body = lab.add(box("b", [30, 30, 30], 0.1));
    body.place(0, 0, 0, 0.3);
    run(lab, 0.15);
    const t = lab.time;
    expect(t).toBeGreaterThan(0.14);
    expect(body.position.y).toBeCloseTo(0.3 - (G * t * t) / 2, 3);
  });

  it("lands, stands still on the table and does not creep (rest within a fraction of a millimetre)", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const body = lab.add(box("b", [40, 20, 60], 0.2));
    body.place(0.05, -0.02, 0.3, 0.05);
    run(lab, 2);
    expect(body.state).toBe("rest");
    expect(Math.abs(body.position.y)).toBeLessThan(0.0005);
    const before = body.position.clone();
    run(lab, 2);
    expect(body.position.distanceTo(before)).toBeLessThan(1e-4);
    expect(body.tilt()).toBeLessThan(0.01);
  });

  it("slides to a stop after v²/(2μg), μ the mean of the two surfaces", () => {
    const lab = new LabWorld({ width: 2, depth: 1 });
    const body = lab.add(box("b", [40, 20, 40], 0.2));
    body.place(-0.5, 0, 0);
    run(lab, 0.2);
    body.rigid!.setLinvel({ x: 0.5, y: 0, z: 0 }, true);
    run(lab, 1.5);
    const mu = (SURFACES.wood.friction + 0.5) / 2;
    const expected = (0.5 * 0.5) / (2 * mu * G);
    expect(Math.abs(body.position.x + 0.5 - expected) / expected).toBeLessThan(0.15);
  });

  it("tips over when leaned past the edge of its foot (atan r/h of the centre), and stands up again before it", () => {
    // A cylinder 20 mm wide, 100 mm tall: the critical lean is atan(10/50) ≈ 11.3°.
    const tall = (): LabBody => new LabBody({ name: "c", parts: [{ kind: "cylinder", radius: 10, height: 100, at: [0, 50, 0], mass: 0.08 }], surface: SURFACES.wood, height: 100, lift: 10 });
    for (const [lean, falls] of [
      [0.14, false],
      [0.24, true],
    ] as const) {
      const lab = new LabWorld({ width: 1, depth: 1 });
      const body = lab.add(tall());
      body.place(0, 0);
      // Turned about its edge on the table, standing still at that lean.
      body.lean.set(lean, 0);
      body.orient();
      const edge = new THREE.Vector3(10 * MM, 0, 0).applyQuaternion(body.quaternion);
      body.rigid!.setRotation({ x: body.quaternion.x, y: body.quaternion.y, z: body.quaternion.z, w: body.quaternion.w }, true);
      body.rigid!.setTranslation({ x: 10 * MM - edge.x, y: -edge.y + 0.0002, z: 0 }, true);
      run(lab, 2.5);
      if (falls) expect(body.tilt()).toBeGreaterThan(1.3);
      else expect(body.tilt()).toBeLessThan(0.02);
    }
  });

  it("stands on another body it is let go over (a pencil on a calculator), not in it", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const base = lab.add(box("calculator", [80, 14, 140], 0.1, { surface: SURFACES.rubber }));
    const pencil = lab.add(box("pencil", [150, 7, 7], 0.006, { ccd: true }));
    base.place(0, 0);
    pencil.place(0, 0, 0, 0.08);
    run(lab, 2);
    expect(pencil.position.y).toBeGreaterThan(0.0135);
    expect(pencil.position.y).toBeLessThan(0.0150);
  });

  it("falls into a hollow glass and lies on its bottom, inside the wall", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const glass = lab.add(
      new LabBody({
        name: "glass",
        parts: [{ kind: "cylinder", radius: 33, height: 8, at: [0, 4, 0], mass: 0.15 }, ...latheWall(() => 30, 8, 100, { bands: 6, sectors: 14, mass: 0.15, thick: 3 })],
        surface: SURFACES.glass,
        height: 100,
        lift: 10,
      }),
    );
    const cube = lab.add(box("cube", [12, 12, 12], 0.01, { ccd: true }));
    glass.place(0, 0);
    cube.place(0.004, 0.003, 0, 0.2);
    run(lab, 2);
    expect(cube.position.y).toBeGreaterThan(0.0075);
    expect(cube.position.y).toBeLessThan(0.0095);
    expect(Math.hypot(cube.position.x - glass.position.x, cube.position.z - glass.position.z)).toBeLessThan(0.03);
    expect(glass.tilt()).toBeLessThan(0.01);
  });
});

describe("the hand", () => {
  it("carries the body by the point it took, after the hand, and turns it to the lean asked", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const body = lab.add(box("b", [30, 60, 30], 0.2));
    body.place(0, 0);
    run(lab, 0.3);
    const point = body.toWorld(new THREE.Vector3(0, 0.03, 0));
    body.grab(point);
    expect(body.state).toBe("held");
    body.handGoal.set(0.1, 0.12, -0.05);
    body.lean.set(0.5, 0);
    run(lab, 1.5);
    const held = body.toWorld(body.pivot);
    expect(held.distanceTo(new THREE.Vector3(0.1, 0.12, -0.05))).toBeLessThan(0.002);
    expect(body.tilt()).toBeCloseTo(0.5, 2);
    // The top went toward +x.
    expect(new THREE.Vector3(0, 1, 0).applyQuaternion(body.quaternion).x).toBeGreaterThan(0.4);
  });

  it("cannot push a body through the table: it stops on it", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const body = lab.add(box("b", [30, 30, 30], 0.2));
    body.place(0, 0);
    run(lab, 0.2);
    body.grab(body.toWorld(new THREE.Vector3(0, 0.03, 0)));
    body.handGoal.set(0, -0.05, 0);
    run(lab, 1);
    expect(body.position.y).toBeGreaterThan(-0.001);
  });

  it("takes a body as it lies and can stand it upright (R)", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const body = lab.add(box("b", [20, 80, 20], 0.05));
    body.place(0, 0);
    body.rigid!.setRotation({ x: 0, y: 0, z: Math.sin(Math.PI / 4), w: Math.cos(Math.PI / 4) }, true);
    body.rigid!.setTranslation({ x: 0, y: 0.02, z: 0 }, true);
    run(lab, 1.5);
    expect(body.tilt()).toBeGreaterThan(1.4);
    body.grab(body.toWorld(new THREE.Vector3(0, 0.04, 0)));
    expect(body.lean.length()).toBeGreaterThan(1.4);
    run(lab, 0.3);
    expect(body.tilt()).toBeGreaterThan(1.3);
    run(lab, 1.5, () => body.straighten(1 / 60));
    expect(body.tilt()).toBeLessThan(0.03);
    body.handGoal.y = body.hand.y - 0.2;
    run(lab, 0.5);
    body.release();
    run(lab, 1.5);
    expect(body.state).toBe("rest");
    expect(body.tilt()).toBeLessThan(0.03);
  });

  it("puts a tall body held upright down gently: lowered until it stands, then let go, upright and at rest", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const jug = lab.add(new LabBody({ name: "jug", parts: [{ kind: "cylinder", radius: 34, height: 128, at: [0, 64, 0], mass: 0.4 }], surface: SURFACES.china, height: 128, lift: 20 }));
    jug.place(0, 0);
    run(lab, 0.2);
    jug.grab(jug.toWorld(new THREE.Vector3(0, 0.06, 0)));
    jug.handGoal.set(0, 0.16, 0);
    run(lab, 1);
    jug.lean.set(0.05, 0);
    run(lab, 0.5);
    jug.release();
    expect(jug.state).toBe("placing");
    run(lab, 2);
    expect(jug.state).toBe("rest");
    expect(Math.abs(jug.position.y)).toBeLessThan(0.0005);
    expect(jug.tilt()).toBeLessThan(0.01);
  });

  it("lets go: the body falls and lands at rest", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const body = lab.add(box("b", [30, 30, 30], 0.2));
    body.place(0, 0);
    run(lab, 0.2);
    body.grab(body.toWorld(new THREE.Vector3(0, 0.03, 0)));
    run(lab, 0.5);
    expect(body.position.y).toBeGreaterThan(0.005);
    body.release();
    run(lab, 1.5);
    expect(body.state).toBe("rest");
    expect(Math.abs(body.position.y)).toBeLessThan(0.0005);
  });
});

describe("the table", () => {
  it("keeps the bodies on it: a body pushed to the edge stops at the edge", () => {
    const lab = new LabWorld({ width: 0.6, depth: 0.4 });
    const body = lab.add(box("b", [30, 30, 30], 0.2));
    body.place(0.2, 0);
    body.rigid!.setLinvel({ x: 3, y: 0, z: 0 }, true);
    run(lab, 2);
    expect(body.position.x).toBeLessThan(0.3);
    expect(body.position.y).toBeGreaterThan(-0.001);
  });
});
