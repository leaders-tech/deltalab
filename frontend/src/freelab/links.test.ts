/*
This file checks the threads and springs of the free lab in a whole world (links.ts): a weight on a spring from a stand
swings with T = 2π√(m/k) around the stretch mg/k, a ball on a thread from a stand swings with the period of the pendulum
(by the exact model), weights over a pulley move as Atwood's machine, a bar on a hinge at a stand swings as a physical
pendulum, and after "back to the start" the links leave the world.
Edit this file when links.ts changes.
*/

import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { ball, block, pulleyStand, stand, weight } from "../lab3d/catalog";
import type { LabBody } from "../lab3d/LabBody";
import { LabWorld } from "../lab3d/LabWorld";
import { G, loadPhysics, STEP } from "../lab3d/physics";
import type { FreeLink, FreeObject } from "./layout";
import { addLinks, HINGE, hingePin, hookLocal, hookWorld, removeLinks, wheelOf } from "./links";

beforeAll(async () => {
  await loadPhysics();
});

const object = (id: string, kind: FreeObject["kind"], size: number[]): FreeObject => ({
  id,
  kind,
  material: kind === "ball" ? "steel" : kind === "weight" ? "brass" : "steel",
  size,
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
});

/** A stand 600 mm high at the middle of the table and a body hanging under the end of its arm, its top `below` m under it. */
function hanging(make: () => LabBody, kind: FreeObject["kind"], size: number[], below: number) {
  const lab = new LabWorld({ width: 1.4, depth: 0.9 });
  const standObject = object("s", "stand", [600]);
  const standBody = lab.add(stand(600));
  standBody.place(0, 0);
  const hook = hookWorld(standObject, standBody);
  const thing = object("w", kind, size);
  const body = lab.add(make());
  body.place(hook.x, hook.z, 0, hook.y - below - body.spec.height / 1000);
  const bodies: Record<string, { object: FreeObject; body: LabBody }> = { s: { object: standObject, body: standBody }, w: { object: thing, body } };
  return { lab, body, hook, find: (id: string) => bodies[id] ?? null };
}

function periodOf(times: number[], xs: number[]): number {
  const up: number[] = [];
  for (let i = 1; i < xs.length; i += 1)
    if (xs[i - 1] < 0 && xs[i] >= 0) up.push(times[i - 1] + ((times[i] - times[i - 1]) * -xs[i - 1]) / (xs[i] - xs[i - 1]));
  return (up[up.length - 1] - up[0]) / (up.length - 1);
}

describe("threads and springs of the free lab", () => {
  it("a weight of 100 g on a spring k = 20 N/m from a stand: hangs mg/k lower and swings with T = 2π√(m/k) (within 0.1 %)", () => {
    const { lab, body, hook, find } = hanging(() => weight(100), "weight", [100], 0.15);
    const link: FreeLink = { id: "p", kind: "spring", a: "s", b: "w", length: 150, k: 20 };
    addLinks(lab, [link], find);
    const m = body.totalMass();
    const top = (): number => body.rigid!.translation().y + body.spec.height / 1000;
    const middle = hook.y - 0.15 - (m * G) / 20;
    const times: number[] = [];
    const ys: number[] = [];
    let low = Infinity;
    let high = -Infinity;
    for (let i = 0; i < 6 / STEP; i += 1) {
      lab.step(STEP);
      times.push(lab.time);
      ys.push(top() - middle);
      low = Math.min(low, top());
      high = Math.max(high, top());
    }
    const T = periodOf(times, ys);
    const formula = 2 * Math.PI * Math.sqrt(m / 20);
    console.log(
      `free lab spring: ${((100 * (T - formula)) / formula).toFixed(4)} % of the period; the middle of the swing ${(((low + high) / 2 - middle) * 1000).toFixed(3)} mm from rest + mg/k`,
    );
    expect(Math.abs(T - formula) / formula).toBeLessThan(0.001);
    expect(Math.abs((low + high) / 2 - middle)).toBeLessThan(0.0005);
  });

  it("a steel ball of 25 mm on a thread of 300 mm from a stand swings as the pendulum (exact model, within 0.05 %)", () => {
    const { lab, body, hook, find } = hanging(() => ball("steel", 25), "ball", [25], 0.3);
    const link: FreeLink = { id: "t", kind: "thread", a: "w", b: "s", length: 300, k: 20 };
    const added = addLinks(lab, [link], find);
    expect(added).toHaveLength(2);
    // Pull it 10° aside on the tight thread.
    const l = 0.3 + 0.0125;
    const a = (10 * Math.PI) / 180;
    body.rigid!.setTranslation({ x: hook.x + l * Math.sin(a), y: hook.y - l * Math.cos(a) - 0.0125, z: hook.z }, true);
    body.rigid!.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a), true);
    body.spec.air = { drag: 0, area: 0 };
    const times: number[] = [];
    const xs: number[] = [];
    for (let i = 0; i < 8 / STEP; i += 1) {
      lab.step(STEP);
      times.push(lab.time);
      xs.push(body.rigid!.worldCom().x - hook.x);
    }
    const T = periodOf(times, xs);
    const m = body.totalMass();
    const inertia = m * l * l + 0.4 * m * 0.0125 ** 2;
    const formula = 2 * Math.PI * Math.sqrt(inertia / (m * G * l)) * (1 + (a * a) / 16 + (11 * a ** 4) / 3072);
    console.log(`free lab thread pendulum: ${((100 * (T - formula)) / formula).toFixed(4)} % of the period`);
    expect(Math.abs(T - formula) / formula).toBeLessThan(0.0005);
  });

  it("weights of 150 g and 100 g over a pulley 450 mm high: a = (m₁ − m₂)g/(m₁ + m₂) within 0.5 %", () => {
    const lab = new LabWorld({ width: 1.4, depth: 0.9 });
    const wheelObject = object("p", "pulley", [450]);
    const wheelBody = lab.add(pulleyStand(450));
    wheelBody.place(0, 0);
    const wheel = wheelOf(wheelObject, wheelBody);
    const heavy = object("a", "weight", [150]);
    const light = object("b", "weight", [100]);
    const heavyBody = lab.add(weight(150));
    const lightBody = lab.add(weight(100));
    // Both hang 20 cm under the wheel, on either side of it.
    heavyBody.place(wheel.centre.x - wheel.radius, wheel.centre.z, 0, 0.2);
    lightBody.place(wheel.centre.x + wheel.radius, wheel.centre.z, 0, 0.2);
    const bodies: Record<string, { object: FreeObject; body: LabBody }> = { p: { object: wheelObject, body: wheelBody }, a: { object: heavy, body: heavyBody }, b: { object: light, body: lightBody } };
    const strands = hookWorld(heavy, heavyBody).distanceTo(wheel.centre.clone().setX(wheel.centre.x - wheel.radius)) + hookWorld(light, lightBody).distanceTo(wheel.centre.clone().setX(wheel.centre.x + wheel.radius));
    addLinks(lab, [{ id: "t", kind: "pulley", a: "a", b: "b", via: "p", length: strands * 1000, k: 20 }], (id) => bodies[id] ?? null);
    const start = heavyBody.rigid!.worldCom().y;
    const t = 0.4;
    for (let i = 0; i < t / STEP; i += 1) lab.step(STEP);
    const drop = start - heavyBody.rigid!.worldCom().y;
    const m1 = heavyBody.totalMass();
    const m2 = lightBody.totalMass();
    const formula = (((m1 - m2) * G) / (m1 + m2)) * t * t * 0.5;
    console.log(`free lab pulley: ${((100 * (drop - formula)) / formula).toFixed(3)} % of the drop`);
    expect(Math.abs(drop - formula) / formula).toBeLessThan(0.005);
  });

  it("a beech bar 20×200×20 mm on a hinge at the arm of a stand swings as a physical pendulum, T = 2π√(I/mgd) (within 0.05 %)", () => {
    const lab = new LabWorld({ width: 1.4, depth: 0.9 });
    const standObject = object("s", "stand", [600]);
    const standBody = lab.add(stand(600));
    standBody.place(0, 0);
    const hook = hookWorld(standObject, standBody);
    const bar = { ...object("w", "block", [20, 200, 20]), material: "wood" as const };
    const barBody = lab.add(block("wood", [20, 200, 20]));
    // Its top 10 mm under the arm; the axle 5 mm under its top.
    barBody.place(hook.x, hook.z, 0, hook.y - HINGE.gap - 0.2);
    expect(hookLocal(bar, barBody).y).toBeCloseTo(0.2, 9);
    const pin = hingePin(standObject, standBody);
    expect(hookWorld(bar, barBody).y - pin.y).toBeCloseTo(HINGE.pin, 9);
    barBody.spec.air = { drag: 0, area: 0 };
    const bodies: Record<string, { object: FreeObject; body: LabBody }> = { s: { object: standObject, body: standBody }, w: { object: bar, body: barBody } };
    addLinks(lab, [{ id: "h", kind: "hinge", a: "w", b: "s", length: 10, k: 20 }], (id) => bodies[id] ?? null);
    // Push it to swing about 6° (the hinge turns about z, so in the x–y plane).
    const m = barBody.totalMass();
    const d = 0.1 - HINGE.pin;
    const inertia = (m * (0.02 ** 2 + 0.2 ** 2)) / 12 + m * d * d;
    barBody.rigid!.setAngvel({ x: 0, y: 0, z: 0.6 }, true);
    barBody.rigid!.setLinvel({ x: -0.6 * d, y: 0, z: 0 }, true);
    const times: number[] = [];
    const xs: number[] = [];
    for (let i = 0; i < 8 / STEP; i += 1) {
      lab.step(STEP);
      times.push(lab.time);
      xs.push(barBody.rigid!.worldCom().x - pin.x);
    }
    const T = periodOf(times, xs);
    const small = 2 * Math.PI * Math.sqrt(inertia / (m * G * d));
    // The amplitude from the push: ω₀ = 0.6 rad/s → θ₀ from energy; the period grows by θ₀²/16.
    const theta = Math.acos(1 - (inertia * 0.36) / (2 * m * G * d));
    const formula = small * (1 + (theta * theta) / 16);
    console.log(`free lab hinge: ${((100 * (T - formula)) / formula).toFixed(4)} % of the period of the physical pendulum`);
    expect(Math.abs(T - formula) / formula).toBeLessThan(0.0005);
  });

  it("after the experiment the links leave the world again", () => {
    const { lab, find } = hanging(() => weight(100), "weight", [100], 0.15);
    const start = lab.snapshot();
    const added = addLinks(
      lab,
      [
        { id: "p", kind: "spring", a: "s", b: "w", length: 150, k: 20 },
        { id: "t", kind: "thread", a: "w", b: "s", length: 160, k: 20 },
      ],
      find,
    );
    expect(lab.links.length).toBe(3);
    for (let i = 0; i < 120; i += 1) lab.step(STEP);
    removeLinks(lab, added);
    expect(lab.links).toHaveLength(0);
    let joints = 0;
    lab.world.impulseJoints.forEach(() => (joints += 1));
    expect(joints).toBe(0);
    lab.restore(start);
  });
});

describe("the bodies of the objects", () => {
  it("a surface of its own replaces that of the material, the rest stays", async () => {
    const { bodyFor } = await import("./FreeScene");
    const plain = bodyFor(object("a", "block", [60, 30, 40]));
    const own = bodyFor({ ...object("b", "block", [60, 30, 40]), friction: 0.1, bounce: 0.8 });
    expect(own.spec.surface).toEqual({ ...plain.spec.surface, friction: 0.1, restitution: 0.8 });
    const lab = new LabWorld({ width: 1, depth: 1 });
    lab.add(own);
    expect(own.rigid!.collider(0).friction()).toBeCloseTo(0.1, 6);
    expect(own.rigid!.collider(0).restitution()).toBeCloseTo(0.8, 6);
  });

  it("every kind of the catalogue makes a body that stands on the table", async () => {
    const { bodyFor } = await import("./FreeScene");
    const { DEFAULTS, KINDS } = await import("./layout");
    for (const kind of KINDS) {
      const spec = DEFAULTS[kind];
      const lab = new LabWorld({ width: 1.4, depth: 0.9 });
      const body = lab.add(bodyFor({ ...object(kind, kind, [...spec.size]), material: spec.material }));
      body.place(0, 0, 0, 0);
      const start = body.position.clone();
      lab.step(0.5);
      // Standing still (a roller and a tube lie on their side and may roll a little on a level table: not more than 1 mm).
      expect(body.position.distanceTo(start), kind).toBeLessThan(0.001);
    }
  });
});
