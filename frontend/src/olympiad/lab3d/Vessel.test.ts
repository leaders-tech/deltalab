/*
This file tests the vessels of the 3D lab tables (Vessel.ts): a tilted vessel lets water out only past its lip, the
free surface stays level, the water never appears from nowhere (a jug is refilled only while it stands on the table),
the water that ran out is the water that was lost (the volume balance), the stream leaves the lip as fast as the layer
over it lets it, and the vessel a stream falls into keeps the water, also when the stream hits its wall from inside.
Edit this file when Vessel.ts changes.
Copy a test pattern here when another kind of container is added.
*/

import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { lipSpeed, outlineArea, ring, volumeHeld } from "./fluid";
import { roundHull } from "./LabBody";
import { traceStream, Vessel, type Outflow, type VesselSpec } from "./Vessel";

const spec = (extra: Partial<VesselSpec> = {}): VesselSpec => ({
  name: "cup",
  mass: 0.2,
  footprint: [[0, 0, 30]],
  height: 110,
  lift: 20,
  hull: roundHull(30, 30, 110),
  interior: { height: 100, radius: () => 25 },
  bottom: 10,
  wall: 3,
  lips: ring(25, 100),
  tau: 0.2,
  ...extra,
});

const full = Math.PI * 25 * 25 * 100 / 1000;

function tilted(vessel: Vessel, lean: number): void {
  vessel.state = "held";
  vessel.lean.set(lean, 0);
  vessel.orient();
}

describe("Vessel", () => {
  it("holds all its water upright and pours nothing", () => {
    const cup = new Vessel(spec());
    cup.volume = full * 0.9;
    expect(cup.pour(1)).toBeNull();
    expect(cup.volume).toBeCloseTo(full * 0.9, 9);
  });

  it("keeps the free surface level: its height in the scene is the same upright and tilted a little (same volume, below the lip)", () => {
    const cup = new Vessel(spec());
    cup.volume = full * 0.3;
    const upright = cup.surfaceHeight();
    expect(upright).toBeCloseTo((10 + (100 * 0.3)) * 0.001, 3);
    tilted(cup, 0.15);
    expect(Math.abs(cup.surfaceHeight() - upright)).toBeLessThan(0.0015);
    const u = cup.up();
    expect(u.x).toBeLessThan(0);
  });

  it("pours past the lip when tilted, only the water above the lip, and the balance is right", () => {
    const cup = new Vessel(spec());
    cup.volume = full * 0.9;
    tilted(cup, 0.9);
    const before = cup.volume;
    let lost = 0;
    for (let i = 0; i < 300; i += 1) {
      const flow = cup.pour(1 / 60);
      if (flow) {
        lost += flow.ml;
        expect(flow.rate).toBeGreaterThan(0);
        // The stream leaves downhill: the lowest point of the rim is on the side the vessel leans to.
        expect(flow.direction.x).toBeGreaterThan(0.9);
      }
    }
    expect(lost).toBeGreaterThan(5);
    expect(before - cup.volume).toBeCloseTo(lost, 6);
    // What is left is what the tilted vessel holds: less than before, more than nothing.
    expect(cup.volume).toBeGreaterThan(0);
    expect(cup.volume).toBeLessThan(before);
    // Nothing more runs once the water is below the lip.
    expect(cup.pour(1)).toBeNull();
  });

  it("pours more the more it is tilted (drops, then a stream)", () => {
    const rates: number[] = [];
    for (const lean of [0.7, 0.9, 1.1]) {
      const cup = new Vessel(spec());
      cup.volume = full * 0.95;
      tilted(cup, lean);
      rates.push(cup.pour(0.05)?.rate ?? 0);
    }
    expect(rates[0]).toBeGreaterThanOrEqual(0);
    expect(rates[1]).toBeGreaterThan(rates[0]);
    expect(rates[2]).toBeGreaterThan(rates[1]);
  });

  it("runs dry when turned upside down", () => {
    const cup = new Vessel(spec());
    cup.volume = full * 0.5;
    tilted(cup, Math.PI);
    for (let i = 0; i < 600; i += 1) cup.pour(1 / 60);
    expect(cup.volume).toBeLessThan(0.01);
  });

  it("is refilled from the tap only while it stands on the table, and never above the refill volume", () => {
    const jug = new Vessel(spec({ refill: 30 }));
    jug.volume = 5;
    jug.pour(0.1);
    expect(jug.volume).toBeGreaterThan(5);
    for (let i = 0; i < 100; i += 1) jug.pour(0.1);
    expect(jug.volume).toBeCloseTo(30, 9);
    jug.volume = 5;
    jug.state = "held";
    jug.pour(1);
    expect(jug.volume).toBe(5);
    const cup = new Vessel(spec());
    cup.pour(1);
    expect(cup.volume).toBe(0);
  });

  it("tells the points of the inside and of the glass apart", () => {
    const cup = new Vessel(spec());
    cup.position.set(0.1, 0, 0.1);
    const inside = new THREE.Vector3(0.1, 0.05, 0.1);
    expect(cup.holds(inside)).toBe(true);
    expect(cup.inGlass(inside)).toBe(false);
    const glass = new THREE.Vector3(0.1 + 26 * 0.001, 0.05, 0.1);
    expect(cup.holds(glass)).toBe(false);
    expect(cup.inGlass(glass)).toBe(true);
    expect(cup.inGlass(new THREE.Vector3(0.1, 0.004, 0.1))).toBe(true);
    expect(cup.inGlass(new THREE.Vector3(0.3, 0.05, 0.1))).toBe(false);
  });
});

describe("the stream", () => {
  it("leaves the lip at about √(g·h) of the layer over it: slowly for a thin layer, a little faster for a thicker one", () => {
    expect(outlineArea(ring(25, 0, 72))).toBeCloseTo(Math.PI * 25 * 25, -1);
    // A layer 5 mm thick: √(9.81 · 0.005) ≈ 0.22 m/s.
    expect(lipSpeed(5 * 1000, 1000)).toBeCloseTo(Math.sqrt(9.81 * 0.005), 9);
    expect(lipSpeed(0, 1000)).toBe(0);
    // A cup tilted slowly: only a little water stands above the lip, 1 ml and then 6 ml.
    const speeds: number[] = [];
    for (const over of [1, 6]) {
      const cup = new Vessel(spec());
      tilted(cup, 0.6);
      cup.volume = volumeHeld(cup.basin, cup.inner.lips, cup.up()) / 1000 + over;
      speeds.push(cup.pour(1 / 60)?.speed ?? 0);
    }
    expect(speeds[0]).toBeGreaterThan(0.02);
    expect(speeds[1]).toBeGreaterThan(speeds[0]);
    // Water running over a lip is not a jet from a hose: a few tenths of a metre per second at most.
    expect(speeds[1]).toBeLessThan(0.4);
  });

  const stream = (x: number, y: number, dx: number, speed: number): Outflow => ({
    from: new THREE.Vector3(x, y, 0),
    direction: new THREE.Vector3(dx, 0, 0),
    speed,
    rate: 30,
    ml: 0.5,
  });

  it("stays in the vessel it falls into through the mouth, also when it then hits the inner wall", () => {
    const cylinder = new Vessel(spec());
    // Over the mouth (inner radius 25 mm, rim 110 mm above the table), thrown sideways: it gets in and hits the wall inside.
    const { target, end } = traceStream(stream(-0.02, 0.16, 1, 0.3), [cylinder]);
    expect(target).toBe(cylinder);
    expect(end.y).toBeGreaterThan(0.011);
    expect(end.x).toBeGreaterThan(0.024);
  });

  it("falls straight into the water of the vessel under it", () => {
    const cylinder = new Vessel(spec());
    cylinder.volume = full * 0.5;
    const { target, end } = traceStream(stream(0, 0.16, 1, 0.02), [cylinder]);
    expect(target).toBe(cylinder);
    expect(end.y).toBeCloseTo(cylinder.surfaceHeight(), 2);
  });

  it("runs to the table when it hits the outside of the glass or misses the vessel", () => {
    const cylinder = new Vessel(spec());
    // From the side, below the rim height when it gets there: it hits the outside of the glass.
    const outside = traceStream(stream(0.06, 0.16, -1, 0.3), [cylinder]);
    expect(outside.target).toBeNull();
    expect(cylinder.inGlass(outside.end)).toBe(true);
    const missed = traceStream(stream(0.1, 0.16, 1, 0.3), [cylinder]);
    expect(missed.target).toBeNull();
    expect(missed.end.y).toBe(0);
  });
});
