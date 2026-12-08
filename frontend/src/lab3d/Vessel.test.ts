/*
This file tests the vessels and the water of the 3D lab tables (Vessel.ts, Water.ts, LabWorld.ts) as a whole world:
an upright vessel keeps its water, a tilted one pours over its lowest side and a jug through its spout, the poured water
ends in the vessel under the stream or in a puddle and none is made or lost on the way, a slow flow drips in drops of
0.05 ml, the free surface sloshes with the frequency of the first mode and calms down, the water makes the vessel heavier
and is at its centre of mass, a floating block sinks into the water by ρ_block/ρ_water of its height and a sunk one
raises the level by V/S (Archimedes).
Edit this file when Vessel.ts, Water.ts or LabWorld.ts change.
Copy a test pattern here when another kind of container or liquid is added.
*/

import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { DROP, ring, sloshFrequency } from "./fluid";
import { LabBody, latheWall, MM, SURFACES } from "./LabBody";
import { LabWorld } from "./LabWorld";
import { loadPhysics, WATER } from "./physics";
import { spoutLoop, Vessel, type VesselSpec } from "./Vessel";

beforeAll(async () => {
  await loadPhysics();
});

/** A glass tube of inner radius R and depth H on a 6 mm bottom (mm). */
const R = 25;
const H = 100;
const cup = (name: string, extra: Partial<VesselSpec> = {}): Vessel =>
  new Vessel({
    name,
    parts: [{ kind: "cylinder", radius: R + 3, height: 6, at: [0, 3, 0], mass: 0.1 }, ...latheWall(() => R, 6, 6 + H, { bands: 6, sectors: 16, mass: 0.1, thick: 3 })],
    surface: SURFACES.glass,
    height: 6 + H,
    lift: 20,
    interior: { height: H, radius: () => R },
    bottom: 6,
    wall: 3,
    lips: ring(R, H),
    ...extra,
  });
const ml = (depth: number) => (Math.PI * R * R * depth) / 1000;

function run(lab: LabWorld, seconds: number, each?: () => void): void {
  for (let t = 0; t < seconds; t += 1 / 60) {
    each?.();
    lab.step(1 / 60);
  }
}

describe("a vessel with water", () => {
  it("standing upright keeps all its water, and the surface is level at V/S", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const a = lab.add(cup("a"));
    a.place(0, 0);
    a.volume = ml(60);
    run(lab, 1.5);
    expect(a.volume).toBeCloseTo(ml(60), 6);
    expect(Math.abs(a.surfaceHeight() - (6 + 60) * MM)).toBeLessThan(0.0003);
    expect(lab.water.spilt()).toBe(0);
  });

  it("is heavier by the water, with the centre of mass of the water inside it", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const a = lab.add(cup("a"));
    a.place(0, 0);
    const empty = a.totalMass();
    a.volume = ml(80);
    run(lab, 0.2);
    expect(a.totalMass() - empty).toBeCloseTo(ml(80) * 1e-6 * WATER.density, 3);
    const com = a.rigid!.localCom();
    expect(com.y).toBeGreaterThan(0.02);
  });

  it("tilted in the hand pours over its lowest side into the vessel under it; no water is made or lost", () => {
    const lab = new LabWorld({ width: 1.2, depth: 0.8 });
    const a = lab.add(cup("a"));
    const b = lab.add(cup("b"));
    a.place(-0.03, 0);
    b.place(0.06, 0);
    a.volume = ml(70);
    run(lab, 0.3);
    const total = lab.totalWater();
    // Taken by the rim and carried slowly over the other cup, a little above its mouth.
    a.grab(a.toWorld(new THREE.Vector3(0, 0.106, 0)));
    a.handGoal.set(0.035, 0.17, 0);
    run(lab, 1.5);
    expect(a.volume).toBeCloseTo(ml(70), 3);
    run(lab, 5, () => a.lean.set(Math.min(a.lean.x + 0.008, 1.6), 0));
    expect(a.volume).toBeLessThan(ml(5));
    expect(b.volume).toBeGreaterThan(ml(60));
    expect(lab.totalWater()).toBeCloseTo(total, 6);
  });

  it("let go upside down pours everything out onto the table, and the puddle holds it all", () => {
    const lab = new LabWorld({ width: 1.2, depth: 0.8 });
    const a = lab.add(cup("a"));
    a.place(0, 0);
    a.volume = ml(40);
    run(lab, 0.2);
    a.grab(a.toWorld(new THREE.Vector3(0, 0.05, 0)));
    a.handGoal.y = 0.25;
    run(lab, 3, () => a.lean.set(Math.min(a.lean.x + 0.05, 2.9), 0));
    expect(a.volume).toBeLessThan(0.5);
    run(lab, 1);
    expect(lab.totalWater()).toBeCloseTo(ml(40), 6);
    expect(lab.water.spilt()).toBeGreaterThan(ml(40) - 0.5);
  });

  it("drips drop by drop when barely tilted: each drop is 0.05 ml", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const a = lab.add(cup("a"));
    a.place(0, 0);
    a.volume = ml(H - 0.3);
    run(lab, 0.2);
    a.grab(a.toWorld(new THREE.Vector3(0, 0.05, 0)));
    a.handGoal.y = 0.15;
    run(lab, 0.5);
    a.lean.set(0.012, 0);
    let drops = 0;
    run(lab, 2, () => {
      drops = Math.max(drops, lab.water.inFlight());
    });
    expect(a.volume).toBeLessThan(ml(H - 0.3));
    // Never more than a few drops in the air at once, each DROP.
    expect(drops).toBeLessThan(10 * DROP * 1e6);
  });

  it("a jug pours through its spout: the stream leaves at the notch, not over the rim", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const jug = lab.add(cup("jug", { lips: spoutLoop(R, H, R + 10, 4, 0.35) }));
    jug.place(0, 0);
    jug.volume = ml(85);
    run(lab, 0.2);
    jug.grab(jug.toWorld(new THREE.Vector3(0, 0.05, 0)));
    jug.handGoal.y = 0.2;
    run(lab, 0.5);
    let from: THREE.Vector3 | null = null;
    run(lab, 2, () => {
      jug.lean.set(Math.min(jug.lean.x + 0.01, 0.6), 0);
      if (from) return;
      const out = jug.pour(1 / 240);
      if (out) from = jug.toLocal(out.from);
    });
    expect(from).not.toBeNull();
    expect(from!.x / MM).toBeGreaterThan(R + 5);
    expect(Math.abs(from!.z / MM)).toBeLessThan(6);
  });

  it("sloshes with the frequency of the first mode and calms down", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const a = lab.add(cup("a"));
    a.place(0, 0);
    a.volume = ml(50);
    run(lab, 1);
    a.normal.set(Math.sin(0.08), Math.cos(0.08), 0);
    const crossings: number[] = [];
    let last = a.normal.x;
    for (let i = 0; i < 240 * 1.5; i += 1) {
      lab.step(1 / 240);
      if (last > 0 && a.normal.x <= 0) crossings.push(lab.time);
      last = a.normal.x;
    }
    const period = (crossings[crossings.length - 1] - crossings[0]) / (crossings.length - 1);
    expect((2 * Math.PI) / period / sloshFrequency(R, 50)).toBeCloseTo(1, 1);
    run(lab, 5);
    expect(a.sloshAngle()).toBeLessThan(0.002);
  });

  it("a carried vessel that stops sharply sloshes over its rim when full", () => {
    const lab = new LabWorld({ width: 1.4, depth: 1 });
    const a = lab.add(cup("a"));
    a.place(-0.3, 0);
    a.volume = ml(H - 2);
    run(lab, 0.3);
    a.grab(a.toWorld(new THREE.Vector3(0, 0.05, 0)));
    a.handGoal.y = 0.15;
    run(lab, 0.6);
    a.handGoal.x = 0.3;
    run(lab, 1.5);
    expect(a.volume).toBeLessThan(ml(H - 2) - 0.5);
    expect(lab.water.spilt()).toBeGreaterThan(0.5);
  });
});

describe("Archimedes", () => {
  const wide = (): Vessel =>
    new Vessel({
      name: "tank",
      parts: [{ kind: "cylinder", radius: 63, height: 6, at: [0, 3, 0], mass: 0.6 }, ...latheWall(() => 60, 6, 126, { bands: 6, sectors: 20, mass: 0.6, thick: 3 })],
      surface: SURFACES.glass,
      height: 126,
      lift: 20,
      interior: { height: 120, radius: () => 60 },
      bottom: 6,
      wall: 3,
      lips: ring(60, 120),
    });
  const block = (density: number): LabBody =>
    new LabBody({ name: "block", parts: [{ kind: "box", size: [40, 30, 40], at: [0, 15, 0], mass: density * 40 * 30 * 40 * 1e-9 }], surface: SURFACES.wood, height: 30, lift: 10 });

  it("a wooden block floats with ρ_wood/ρ_water of its height under water, and the level rises by m/(ρS)", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const tank = lab.add(wide());
    tank.place(0, 0);
    tank.volume = (Math.PI * 60 * 60 * 60) / 1000;
    const wood = lab.add(block(600));
    wood.place(0.3, 0.3);
    run(lab, 1);
    const before = tank.surfaceHeight();
    wood.place(0, 0, 0, 0.12);
    run(lab, 5);
    const level = tank.surfaceHeight();
    const under = level - wood.position.y;
    expect(under / 0.03).toBeCloseTo(600 / WATER.density, 1);
    const rise = wood.mass / WATER.density / (Math.PI * 0.06 * 0.06);
    expect(level - before).toBeCloseTo(rise, 4);
  });

  it("a steel block sinks to the bottom and raises the level by its whole volume over the area", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const tank = lab.add(wide());
    tank.place(0, 0);
    tank.volume = (Math.PI * 60 * 60 * 60) / 1000;
    const steel = lab.add(block(7800));
    steel.place(0.3, 0.3);
    run(lab, 1);
    const before = tank.surfaceHeight();
    steel.place(0, 0, 0, 0.12);
    run(lab, 4);
    expect(steel.position.y - tank.position.y).toBeLessThan(0.0065);
    const rise = (40 * 30 * 40) / (Math.PI * 60 * 60);
    expect((tank.surfaceHeight() - before) / MM).toBeCloseTo(rise, 1);
  });
});
