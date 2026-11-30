/* Test a complete manual wrap and reverse around the rod. Edit with contact physics; copy for another obstacle. */
import { expect, it } from "vitest";
import { Vector3 } from "three";
import { SpatialPendulum } from "./physics";
import { BOBS } from "../physics";

/** Total unwrapped angle of the rope polyline around the vertical stand. */
function winding(sim: SpatialPendulum): number {
  let angle = 0;
  for (let i = 1; i < sim.points.length; i += 1) {
    const a = sim.points[i - 1],
      b = sim.points[i];
    let delta = Math.atan2(b.z + 0.3, b.x) - Math.atan2(a.z + 0.3, a.x);
    if (delta > Math.PI) delta -= 2 * Math.PI;
    if (delta < -Math.PI) delta += 2 * Math.PI;
    angle += delta;
  }
  return angle;
}

it("retains a full turn as the held ball goes around the rod, then unwinds", () => {
  const sim = new SpatialPendulum(0.8 - 0.022, BOBS.steel30, 1);
  const move = (angle: number) => {
    sim.hold(new Vector3(0.12 * Math.cos(angle), 0.65, -0.3 + 0.12 * Math.sin(angle)));
    sim.step(1 / 120);
  };
  for (let i = 0; i < 120; i += 1) move(0);
  const start = winding(sim);
  for (let i = 0; i <= 720; i += 1) move((i * 2 * Math.PI) / 720);
  const wrapped = winding(sim);
  expect(wrapped - start).toBeCloseTo(2 * Math.PI, 5);
  for (let i = 720; i >= 0; i -= 1) move((i * 2 * Math.PI) / 720);
  expect(winding(sim)).toBeCloseTo(start, 5);
});
