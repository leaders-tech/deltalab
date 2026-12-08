/*
This file tests the objects of the free lab (catalog.ts) in a whole lab world (LabWorld.ts) against the formulas: the mass
is density × volume, a ball rolls down the incline of the catalogue with a = 5/7·g·(sinα − (k/r)·cosα) (k: the
rolling resistance), a block slides with
a = g(sinα − μcosα) and stays put when μ > tgα (without sinking into the wedge), the air slows a body by F = ½ρC·A·v².
It also tests running an experiment: a paused world does not move, and a world brought back to a snapshot runs again
exactly the same way, bit for bit.
Edit this file when catalog.ts or the experiment control of LabWorld.ts change.
Copy a test here for a new object of the catalogue.
*/

import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { ball, block, cylinder, incline, MATERIALS, weight, WEIGHT_DIAMETER } from "./catalog";
import { hullVolume, LabBody, SURFACES, TABLE_ROLLING } from "./LabBody";
import { LabWorld } from "./LabWorld";
import { AIR, G, loadPhysics, STEP } from "./physics";

beforeAll(async () => {
  await loadPhysics();
});

const DEG = Math.PI / 180;

function run(lab: LabWorld, seconds: number): void {
  for (let i = 0; i < Math.round(seconds / STEP); i += 1) lab.step(STEP);
}

describe("masses of the catalogue: density × volume", () => {
  it("a steel ball 20 mm across weighs 32.9 g, a block of beech 50×20×30 mm 21 g", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const steel = lab.add(ball("steel", 20));
    const wood = lab.add(block("wood", [50, 20, 30]));
    expect(steel.totalMass()).toBeCloseTo((4 / 3) * Math.PI * 0.01 ** 3 * 7850, 6);
    expect(wood.totalMass()).toBeCloseTo(0.05 * 0.02 * 0.03 * 700, 6);
  });

  it("a weight of 100 g is a brass cylinder 25 mm across, 24 mm high", () => {
    const body = weight(100);
    expect(body.mass).toBeCloseTo(0.1, 6);
    const h = body.spec.height;
    expect(h).toBeCloseTo(0.1 / (MATERIALS.brass.density * Math.PI * (WEIGHT_DIAMETER / 2000) ** 2) / 0.001, 3);
    expect(h).toBeGreaterThan(23);
    expect(h).toBeLessThan(25);
  });

  it("the wedge of an incline has the volume ½·length·height·width", () => {
    const body = incline({ angle: 30, length: 300, width: 80 });
    const height = 300 * Math.tan(30 * DEG);
    expect(hullVolume([...(body.spec.parts[0] as { points: [number, number, number][] }).points])).toBeCloseTo(0.5 * 300 * height * 80, -2);
    expect(body.mass).toBeCloseTo(0.5 * 0.3 * height * 0.001 * 0.08 * 700, 3);
  });
});

/**
A world with an incline of the angle (fixed, low edge at x = −0.2 m) and a body put on its slope, its foot 100 mm from the
top edge. Returns the distance its centre of mass went down the slope after `seconds` (m) and how much farther from the
slope the centre is than `centre` (m): negative if the body sank into the wedge.
*/
function downTheSlope(angle: number, make: () => ReturnType<typeof ball>, centre: number, seconds: number): { s: number; gap: number } {
  const lab = new LabWorld({ width: 1.2, depth: 0.6 });
  const length = 400;
  lab.add(incline({ angle, length, width: 120 })).place(0, 0);
  const body = make();
  lab.add(body);
  const a = angle * DEG;
  const n = new THREE.Vector3(-Math.sin(a), Math.cos(a), 0);
  const along = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
  // A point of the slope 100 mm (along the slope) below its top edge.
  const top = new THREE.Vector3(length / 2000, (length / 1000) * Math.tan(a), 0);
  const contact = top.clone().addScaledVector(along, -0.1);
  // The foot of the body (its origin) touches the slope: the body is turned with the slope.
  body.lean.set(0, 0);
  body.place(contact.x, 0, 0, contact.y);
  body.rigid!.setRotation({ x: 0, y: 0, z: Math.sin(a / 2), w: Math.cos(a / 2) }, true);
  body.sync();
  // The origin of a body is its foot, which turns with a rolling ball: the centre of mass is what goes down the slope.
  const start = body.rigid!.worldCom();
  run(lab, seconds);
  const end = body.rigid!.worldCom();
  const moved = new THREE.Vector3(end.x - start.x, end.y - start.y, end.z - start.z);
  const gap = new THREE.Vector3(end.x, end.y, end.z).sub(contact).dot(n) - centre;
  return { s: -moved.dot(along), gap };
}

describe("the incline of the catalogue", () => {
  it("a steel ball rolls down 20° of wood by s = (5/7)·g·(sinα − (k/r)·cosα)·t²/2 (within 1 %): k the rolling length", () => {
    const t = 0.35;
    const { s } = downTheSlope(20, () => ball("steel", 20), 0.01, t);
    const k = ((MATERIALS.steel.surface.rolling ?? 0) + (MATERIALS.wood.surface.rolling ?? 0)) / 2;
    const formula = ((5 / 7) * G * (Math.sin(20 * DEG) - (k / 0.01) * Math.cos(20 * DEG)) * t * t) / 2;
    console.log(`catalogue: steel ball rolling 20°: ${((100 * (s - formula)) / formula).toFixed(3)} %`);
    expect(Math.abs(s - formula) / formula).toBeLessThan(0.01);
  });

  it("an aluminium block slides down 35° by s = g(sinα − μcosα)·t²/2, μ the mean of aluminium and wood (within 1 %)", () => {
    const t = 0.3;
    const { s } = downTheSlope(35, () => block("aluminium", [30, 20, 30]), 0.01, t);
    const mu = (MATERIALS.aluminium.surface.friction + MATERIALS.wood.surface.friction) / 2;
    const formula = (G * (Math.sin(35 * DEG) - mu * Math.cos(35 * DEG)) * t * t) / 2;
    console.log(`catalogue: aluminium block sliding 35°: ${((100 * (s - formula)) / formula).toFixed(3)} %`);
    expect(Math.abs(s - formula) / formula).toBeLessThan(0.01);
  });

  it("a block stays on 15° (μ > tgα): it creeps less than 0.3 mm in 5 s and does not sink into the wedge", () => {
    const { s, gap } = downTheSlope(15, () => block("wood", [30, 20, 30]), 0.01, 5);
    console.log(`catalogue: wooden block on 15°: crept ${(s * 1000).toFixed(3)} mm in 5 s, gap ${(gap * 1000).toFixed(3)} mm`);
    expect(Math.abs(s)).toBeLessThan(0.0003);
    expect(Math.abs(gap)).toBeLessThan(0.0003);
  });

  it("a fixed incline does not move when a heavy cylinder hits it", () => {
    const lab = new LabWorld({ width: 1.2, depth: 0.6 });
    const wedge = lab.add(incline({ angle: 30, length: 300, width: 100 }));
    wedge.place(0, 0);
    const brass = lab.add(cylinder("brass", 30, 40));
    brass.place(-0.3, 0);
    run(lab, 0.1);
    brass.rigid!.setLinvel({ x: 1.5, y: 0, z: 0 }, true);
    run(lab, 1);
    const p = wedge.rigid!.translation();
    expect(Math.hypot(p.x, p.y, p.z)).toBe(0);
  });
});

describe("rolling resistance", () => {
  it("a wooden ball of 40 mm rolled at 0.3 m/s over the table stops after s = v₀²/(2a), a = (5/7)·g·k/r (within 3 %)", () => {
    const lab = new LabWorld({ width: 1.2, depth: 0.6 });
    const body = lab.add(ball("wood", 40));
    body.place(-0.45, 0);
    run(lab, 0.2);
    const start = body.rigid!.worldCom().x;
    // Rolling without slipping: v = ωr.
    body.rigid!.setLinvel({ x: 0.3, y: 0, z: 0 }, true);
    body.rigid!.setAngvel({ x: 0, y: 0, z: -0.3 / 0.02 }, true);
    run(lab, 6);
    const s = body.rigid!.worldCom().x - start;
    const k = ((MATERIALS.wood.surface.rolling ?? 0) + TABLE_ROLLING) / 2;
    const a = (5 / 7) * G * (k / 0.02);
    const formula = (0.3 * 0.3) / (2 * a);
    console.log(`catalogue: rolling resistance: stopped after ${(s * 1000).toFixed(1)} mm, formula ${(formula * 1000).toFixed(1)} mm, ${((100 * (s - formula)) / formula).toFixed(2)} %`);
    expect(Math.abs(s - formula) / formula).toBeLessThan(0.03);
    expect(Math.hypot(body.rigid!.linvel().x, body.rigid!.linvel().z)).toBeLessThan(1e-3);
  });
});

describe("air drag F = ½ρC·A·v²", () => {
  it("a plastic ball of 40 mm thrown at 10 m/s in the air without gravity slows as v = v₀/(1 + k·v₀·t/m) (within 0.5 %)", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const body = lab.add(ball("plastic", 40));
    body.place(0, 0, 0, 1);
    body.rigid!.setGravityScale(0, true);
    body.rigid!.setLinvel({ x: 10, y: 0, z: 0 }, true);
    run(lab, 1);
    const k = 0.5 * AIR.density * 0.47 * Math.PI * 0.02 ** 2;
    const formula = 10 / (1 + (k * 10 * 1) / body.totalMass());
    const v = body.rigid!.linvel().x;
    console.log(`catalogue: air drag: ${v.toFixed(4)} m/s, formula ${formula.toFixed(4)} m/s, ${((100 * (v - formula)) / formula).toFixed(3)} %`);
    expect(formula).toBeLessThan(9.6);
    expect(Math.abs(v - formula) / formula).toBeLessThan(0.005);
  });

  it("no body is damped by the engine any more; a body without its own air drag gets C = 1 and a quarter of its surface", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const free = lab.add(ball("plastic", 40));
    expect(free.rigid!.linearDamping()).toBe(0);
    expect(free.rigid!.angularDamping()).toBe(0);
    const old = lab.add(new LabBody({ name: "old", parts: [{ kind: "box", size: [20, 20, 20], at: [0, 10, 0], mass: 0.05 }], surface: SURFACES.wood, height: 20, lift: 10 }));
    expect(old.rigid!.linearDamping()).toBe(0);
    expect(old.rigid!.angularDamping()).toBe(0);
    expect(old.air()).toEqual({ drag: 1, area: (6 * 20 * 20) / 4 });
  });
});

/** A small scene where things fall, hit and roll over each other: the hardest case for an exact repeat. */
function busyWorld(): LabWorld {
  const lab = new LabWorld({ width: 1, depth: 0.6 });
  lab.add(incline({ angle: 25, length: 300, width: 120 })).place(0.15, 0);
  const things = [ball("steel", 25), ball("wood", 40), block("wood", [40, 30, 40]), weight(100), cylinder("rubber", 30, 30)];
  things.forEach((thing, i) => {
    lab.add(thing);
    thing.place(0.2 - i * 0.03, (i - 2) * 0.01, i * 0.4, 0.25 + i * 0.06);
  });
  return lab;
}

const positions = (lab: LabWorld): number[] =>
  lab.bodies.flatMap((body) => {
    const t = body.rigid!.translation();
    const r = body.rigid!.rotation();
    return [t.x, t.y, t.z, r.x, r.y, r.z, r.w];
  });

describe("running an experiment", () => {
  it("a paused world does not move", () => {
    const lab = busyWorld();
    lab.paused = true;
    const before = positions(lab);
    run(lab, 1);
    expect(positions(lab)).toEqual(before);
    expect(lab.time).toBe(0);
  });

  it("brought back to a snapshot, the world runs again exactly the same way (bit for bit)", () => {
    const lab = busyWorld();
    run(lab, 0.2);
    const start = lab.snapshot();
    const time = lab.time;
    run(lab, 1.5);
    const first = positions(lab);
    lab.restore(start);
    expect(lab.time).toBe(time);
    run(lab, 1.5);
    expect(positions(lab)).toEqual(first);
    // Things really moved, the test is not about a world at rest.
    lab.restore(start);
    expect(positions(lab)).not.toEqual(first);
  });

  it("two worlds built the same way move the same way", () => {
    const a = busyWorld();
    const b = busyWorld();
    run(a, 1.5);
    run(b, 1.5);
    expect(positions(a)).toEqual(positions(b));
  });
});
