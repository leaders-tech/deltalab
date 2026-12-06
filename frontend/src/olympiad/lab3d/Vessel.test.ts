/*
This file tests the vessels of the 3D lab tables (Vessel.ts): a tilted vessel lets water out only past its lip, the
free surface stays level, the water never appears from nowhere (a jug is refilled only while it stands on the table),
and the water that ran out is the water that was lost (the volume balance).
Edit this file when Vessel.ts changes.
Copy a test pattern here when another kind of container is added.
*/

import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { ring } from "./fluid";
import { roundHull } from "./LabBody";
import { Vessel, type VesselSpec } from "./Vessel";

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
