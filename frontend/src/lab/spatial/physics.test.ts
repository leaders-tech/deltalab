/* Test the spatial pendulum's motion and contact constraints. Edit when the spatial model changes; copy for another physics model. */
import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { SpatialPendulum } from "./physics";

describe("spatial pendulum", () => {
  it("moves in both horizontal axes after a sideways throw", () => {
    const sim = new SpatialPendulum(0.6, 0.015, 1);
    sim.hold(new Vector3(0.2, 0.45, 0));
    sim.step(0.25);
    sim.release(new Vector3(0, 0, 0.7));
    for (let i = 0; i < 120; i += 1) sim.step(1 / 240);
    expect(Math.abs(sim.bob.x)).toBeGreaterThan(0.01);
    expect(Math.abs(sim.bob.z)).toBeGreaterThan(0.01);
    expect(sim.bob.distanceTo(sim.pivot)).toBeLessThan(0.61);
  });
  it("uses equal fixed steps regardless of frame grouping", () => {
    const a = new SpatialPendulum(0.6, 0.015, 1),
      b = new SpatialPendulum(0.6, 0.015, 1);
    for (const sim of [a, b]) {
      sim.hold(new Vector3(0.2, 0.45, 0));
      sim.step(0.25);
      sim.release(new Vector3(0, 0, 0.3));
    }
    for (let i = 0; i < 60; i += 1) a.step(1 / 60);
    for (let i = 0; i < 120; i += 1) b.step(1 / 120);
    expect(a.bob.distanceTo(b.bob)).toBeLessThan(1e-8);
  });
  it("keeps the ball above the table", () => {
    const sim = new SpatialPendulum(1, 0.015, 0.5);
    sim.release();
    for (let i = 0; i < 240; i += 1) sim.step(1 / 240);
    expect(sim.bob.y).toBeGreaterThanOrEqual(0.015);
  });
  it("keeps rope particles outside the stand during a wrapped trajectory", () => {
    const sim = new SpatialPendulum(1.1, 0.015, 1.1, 64);
    // Lay a continuous path from the suspension to a partial turn around the rod.
    for (let i = 1; i <= sim.segments; i += 1) {
      const u = i / sim.segments;
      const p =
        u < 0.28
          ? new Vector3(0, 1.1 - u * 0.15, (-0.3 * u) / 0.28)
          : new Vector3(0.012 * Math.sin((u - 0.28) * Math.PI * 2), 1.05 - (u - 0.28) * 0.65, -0.3 + 0.012 * Math.cos((u - 0.28) * Math.PI * 2));
      sim.points[i].copy(p);
    }
    sim.release();
    for (let i = 0; i < 24; i += 1) sim.step(1 / 240);
    for (const p of sim.points.slice(1)) {
      if (p.y >= 0.022 && p.y <= 1.272) expect(Math.hypot(p.x, p.z + 0.3)).toBeGreaterThanOrEqual(0.0075 - 1e-8);
    }
  });

  it("keeps an existing bend when the ball is held", () => {
    const sim = new SpatialPendulum(0.6, 0.015, 1, 32);
    sim.points[15].x = 0.04;
    sim.hold(sim.bob.clone());
    sim.step(1 / 240);
    expect(Math.abs(sim.points[15].x)).toBeGreaterThan(0.005);
  });
  it.each([0.25, 0.45, 0.65].flatMap((length) => [false, true].map((side) => [length, side] as const)))(
    "small angle period for %s m, side=%s",
    (length, side) => {
      const sim = new SpatialPendulum(length, 0.015, 1.1);
      sim.hold(new Vector3(side ? 0 : length * 0.08, 1.1 - length * Math.cos(Math.asin(0.08)), side ? length * 0.08 : 0));
      sim.step(0.25);
      sim.release();
      let previous = side ? sim.bob.z : sim.bob.x,
        first = -1,
        second = -1;
      for (let i = 0; i < 1400; i += 1) {
        sim.step(1 / 240);
        if (previous > 0 && (side ? sim.bob.z : sim.bob.x) <= 0) {
          if (first < 0) first = sim.time;
          else {
            second = sim.time;
            break;
          }
        }
        previous = side ? sim.bob.z : sim.bob.x;
      }
      expect(Math.abs((second - first) / (2 * Math.PI * Math.sqrt(length / 9.81)) - 1)).toBeLessThan(0.02);
    },
  );
});
