/*
This file checks the pendulum of the lab on the common engine (worldPendulum.ts) against the reference model of
physics.ts: the same swing with all its losses (PendulumSim), the same period, the same fall on a slack thread and the
same swing after the thread snaps tight (SlackFlight), and the outward speed reported at the snap.
Edit this file when worldPendulum.ts or physics.ts change.
*/

import { beforeAll, describe, expect, it } from "vitest";
import { loadPhysics, STEP } from "../lab3d/physics";
import { BOBS, exactPeriod, PendulumSim, pivotToCentre, SlackFlight } from "./physics";
import { WorldPendulum } from "./worldPendulum";

beforeAll(async () => {
  await loadPhysics();
});

const RAD = Math.PI / 180;

describe("the pendulum of the lab on the common engine", () => {
  for (const [bobId, length, degrees] of [
    ["steel30", 0.5, 10],
    ["brass20", 1.0, 40],
    ["wood30", 0.3, 70],
  ] as const) {
    it(`swings as the reference model with all losses: ${bobId}, ${length} m, ${degrees}°, 30 s`, () => {
      const bob = BOBS[bobId];
      const world = new WorldPendulum(length, bob);
      const reference = new PendulumSim(length, bob);
      world.hold(degrees * RAD);
      reference.hold(degrees * RAD);
      let worst = 0;
      for (let i = 0; i < 30 / STEP; i += 1) {
        world.step(STEP);
        reference.step(STEP);
        worst = Math.max(worst, Math.abs(world.theta - reference.theta));
      }
      console.log(
        `lab pendulum ${bobId} ${length} m ${degrees}°: amplitude now ${(Math.abs(reference.theta) / RAD).toFixed(3)}°…, largest difference ${(worst / RAD).toFixed(5)}° over 30 s`,
      );
      expect(worst / RAD).toBeLessThan(0.01);
      world.dispose();
    });
  }

  it("has the exact period of the reference for a small swing without being told it (0.5 m, steel, 3°)", () => {
    const world = new WorldPendulum(0.5, BOBS.steel30);
    world.hold(3 * RAD);
    const ups: number[] = [];
    let before = world.theta;
    let time = 0;
    while (ups.length < 11) {
      world.step(STEP);
      time += STEP;
      const now = world.theta;
      if (before < 0 && now >= 0) ups.push(time - STEP + (STEP * -before) / (now - before));
      before = now;
    }
    const T = (ups[10] - ups[0]) / 10;
    const formula = exactPeriod(0.5, BOBS.steel30, 3 * RAD);
    console.log(`lab pendulum period: ${((100 * (T - formula)) / formula).toFixed(4)} % from the exact period`);
    expect(Math.abs(T - formula) / formula).toBeLessThan(5e-4);
    world.dispose();
  });

  it("falls on a slack thread like the reference flight, snaps tight and swings with the same angular momentum", () => {
    const bob = BOBS.steel30;
    const d = pivotToCentre(0.5, bob);
    const x = Math.sin(0.4) * d * 0.5;
    const y = -Math.cos(0.4) * d * 0.5;
    const world = new WorldPendulum(0.5, bob);
    world.holdAt(x, y);
    expect(world.slack).toBe(true);
    const flight = new SlackFlight(x, y, 0.5, bob);
    // The reference: fly until tight, snap, then swing.
    let flown = 0;
    while (!flight.tight) flown += flight.step(STEP);
    const { theta, omega } = flight.snap();
    const reference = new PendulumSim(0.5, bob);
    reference.theta = theta;
    reference.omega = omega;
    let snapped: number | null = null;
    let time = 0;
    while (snapped === null && time < 1) {
      snapped = world.step(STEP);
      time += STEP;
    }
    expect(snapped).not.toBeNull();
    console.log(
      `lab pendulum snap: after ${time.toFixed(4)} s (reference ${flown.toFixed(4)} s), outward speed ${snapped!.toFixed(4)} m/s (reference ${flight.outwardSpeed.toFixed(4)})`,
    );
    expect(Math.abs(time - flown)).toBeLessThan(2 * STEP);
    expect(Math.abs(snapped! - flight.outwardSpeed) / flight.outwardSpeed).toBeLessThan(0.02);
    // Both swing from here on; compare a second later.
    reference.step(time - flown);
    for (let i = 0; i < 1 / STEP; i += 1) {
      world.step(STEP);
      reference.step(STEP);
    }
    console.log(`lab pendulum after the snap: angle ${(world.theta / RAD).toFixed(3)}°, reference ${(reference.theta / RAD).toFixed(3)}°`);
    expect(Math.abs(world.theta - reference.theta) / RAD).toBeLessThan(0.5);
    expect(world.slack).toBe(false);
    world.dispose();
  });
});
