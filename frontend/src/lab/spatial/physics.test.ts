/*
This file tests the spatial pendulum (physics.ts): the thread does not stretch, a slack thread snaps tight without
bouncing, the period matches the exact formula of ../physics.ts, air drag damps light balls faster, and contacts
with the table and the stand work. Edit it when the spatial model changes; copy a test here for another check.
*/

import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { SpatialPendulum } from "./physics";
import { BOBS, PendulumSim, exactPeriod, pivotToCentre } from "../physics";

const STEEL = BOBS.steel30;

/** Hold the ball at `angle` in the x–y plane (or the z–y plane), then let it go. */
function released(stringLength: number, angle: number, side = false, withLosses = true, height = 1.18) {
  const sim = new SpatialPendulum(stringLength, STEEL, height, 16, withLosses);
  const d = sim.length;
  const sideways = d * Math.sin(angle);
  sim.hold(new Vector3(side ? 0 : sideways, height - d * Math.cos(angle), side ? sideways : 0));
  sim.step(0.25);
  sim.release();
  return sim;
}

/** Average time between crossings of the lowest point in one direction. */
function measuredPeriod(sim: SpatialPendulum, side: boolean, seconds: number): number {
  const coordinate = () => (side ? sim.ball.z : sim.ball.x);
  const crossings: number[] = [];
  let previous = coordinate();
  for (let i = 0; i < seconds * 480; i += 1) {
    sim.step(1 / 480);
    if (previous > 0 && coordinate() <= 0) crossings.push(sim.time);
    previous = coordinate();
  }
  return (crossings[crossings.length - 1] - crossings[0]) / (crossings.length - 1);
}

describe("spatial pendulum", () => {
  it("measures the thread to the centre of the ball, like the classic lab", () => {
    const sim = new SpatialPendulum(0.5, STEEL, 1);
    expect(sim.length).toBeCloseTo(pivotToCentre(0.5, STEEL), 12);
    expect(sim.ball.y).toBeCloseTo(1 - sim.length, 12);
  });

  it.each([0.25, 0.45, 0.65, 1.0].flatMap((length) => [false, true].map((side) => [length, side] as const)))(
    "swings with the exact period for %s m (side=%s), within 0.05%",
    (length, side) => {
      const sim = released(length, 0.15, side, false);
      expect(Math.abs(measuredPeriod(sim, side, 12) / exactPeriod(length, STEEL, 0.15) - 1)).toBeLessThan(5e-4);
    },
  );

  it("does not stretch: the ball never gets farther than the thread and stays on it while swinging", () => {
    for (const length of [0.2, 0.6, 1.1]) {
      const sim = released(length, 0.6, false, true, 1.2);
      let longest = 0;
      let shortest = Infinity;
      for (let i = 0; i < 480 * 6; i += 1) {
        sim.step(1 / 480);
        longest = Math.max(longest, sim.distance);
        shortest = Math.min(shortest, sim.distance);
      }
      expect(longest / sim.length - 1).toBeLessThan(1e-5); // 10 µm on a metre
      expect(1 - shortest / sim.length).toBeLessThan(2e-4); // no springing in and out
    }
  });

  it("goes slack when the ball is lifted, then snaps tight without bouncing back", () => {
    const sim = new SpatialPendulum(0.6, STEEL, 1.18);
    sim.hold(new Vector3(0.05, 1.18 - sim.length + 0.15, 0));
    sim.step(0.1);
    sim.release();
    let slack = false;
    for (let i = 0; i < 480; i += 1) {
      sim.step(1 / 480);
      if (sim.distance < sim.length - 0.01) slack = true;
    }
    expect(slack).toBe(true);
    let shortest = Infinity;
    for (let i = 0; i < 480; i += 1) {
      sim.step(1 / 480);
      shortest = Math.min(shortest, sim.distance);
    }
    expect(shortest / sim.length).toBeGreaterThan(0.9995);
  });

  it("is damped by the air like the classic model, a wooden ball faster than a steel one", () => {
    const amplitude = (id: "steel30" | "wood30") => {
      const sim = new SpatialPendulum(0.6, BOBS[id], 1.18);
      const d = sim.length;
      sim.hold(new Vector3(d * Math.sin(0.15), 1.18 - d * Math.cos(0.15), 0));
      sim.step(0.25);
      sim.release();
      let largest = 0;
      for (let i = 0; i < 480 * 12; i += 1) {
        sim.step(1 / 480);
        if (sim.time > 11) largest = Math.max(largest, Math.abs(sim.ball.x) / d);
      }
      const classic = new PendulumSim(0.6, BOBS[id]);
      classic.hold(0.15);
      let classicLargest = 0;
      for (let i = 0; i < 480 * 12; i += 1) {
        classic.step(1 / 480);
        if (classic.time > 11) classicLargest = Math.max(classicLargest, Math.abs(Math.sin(classic.theta)));
      }
      return { spatial: largest / Math.sin(0.15), classic: classicLargest / Math.sin(0.15) };
    };
    const steel = amplitude("steel30");
    const wood = amplitude("wood30");
    expect(Math.abs(steel.spatial - steel.classic)).toBeLessThan(0.01);
    expect(Math.abs(wood.spatial - wood.classic)).toBeLessThan(0.01);
    expect(wood.spatial).toBeLessThan(steel.spatial - 0.02);
  });

  it("moves in both horizontal axes after a sideways throw", () => {
    const sim = new SpatialPendulum(0.6, STEEL, 1);
    sim.hold(new Vector3(0.2, 0.45, 0));
    sim.step(0.25);
    sim.release(new Vector3(0, 0, 0.7));
    for (let i = 0; i < 120; i += 1) sim.step(1 / 240);
    expect(Math.abs(sim.ball.x)).toBeGreaterThan(0.01);
    expect(Math.abs(sim.ball.z)).toBeGreaterThan(0.01);
    expect(sim.distance).toBeLessThanOrEqual(sim.length + 1e-5);
  });

  it("uses equal fixed steps regardless of frame grouping", () => {
    const a = new SpatialPendulum(0.6, STEEL, 1);
    const b = new SpatialPendulum(0.6, STEEL, 1);
    for (const sim of [a, b]) {
      sim.hold(new Vector3(0.2, 0.45, 0));
      sim.step(0.25);
      sim.release(new Vector3(0, 0, 0.3));
    }
    for (let i = 0; i < 60; i += 1) a.step(1 / 60);
    for (let i = 0; i < 120; i += 1) b.step(1 / 120);
    expect(a.ball.distanceTo(b.ball)).toBeLessThan(1e-8);
  });

  it("keeps the ball above the table", () => {
    const sim = new SpatialPendulum(1, STEEL, 0.5);
    sim.release();
    for (let i = 0; i < 240; i += 1) sim.step(1 / 240);
    expect(sim.ball.y).toBeGreaterThanOrEqual(STEEL.diameter / 2);
  });

  it("keeps thread points outside the stand during a wrapped trajectory", () => {
    const sim = new SpatialPendulum(1.1, STEEL, 1.15, 64);
    // Lay a continuous path from the suspension to a partial turn around the rod.
    for (let i = 1; i <= sim.segments; i += 1) {
      const u = i / sim.segments;
      const p =
        u < 0.28
          ? new Vector3(0, 1.15 - u * 0.15, (-0.3 * u) / 0.28)
          : new Vector3(0.012 * Math.sin((u - 0.28) * Math.PI * 2), 1.1 - (u - 0.28) * 0.65, -0.3 + 0.012 * Math.cos((u - 0.28) * Math.PI * 2));
      sim.points[i].copy(p);
    }
    sim.release();
    for (let i = 0; i < 24; i += 1) sim.step(1 / 240);
    for (const p of sim.points.slice(1)) {
      if (p.y >= 0.022 && p.y <= 1.272) expect(Math.hypot(p.x, p.z + 0.3)).toBeGreaterThanOrEqual(0.0075 - 1e-8);
    }
  });

  it("keeps an existing bend when the ball is held", () => {
    const sim = new SpatialPendulum(0.6, STEEL, 1, 32);
    sim.points[15].x = 0.04;
    sim.hold(sim.ball.clone());
    sim.step(1 / 480);
    expect(Math.abs(sim.points[15].x)).toBeGreaterThan(0.005);
  });
});
