/*
This file checks the pendulum model against formulas from physics textbooks.
Edit this file when the model in physics.ts changes. Never loosen a tolerance to make a wrong model pass.
Copy a test pattern here when you add the physics of another experiment.
*/

import { BOBS, G, HOOK, PendulumSim, coefficients, exactPeriod, maxStringLength, pivotToCentre, smallAnglePeriod } from "./physics";

const steel = BOBS.steel30;
const RAD = Math.PI / 180;

/** Time between two downward zero crossings, found from the simulation itself. */
function measuredPeriod(sim: PendulumSim, periods = 3): number {
  const dt = 1 / 2000;
  const crossings: number[] = [];
  let previous = sim.theta;
  while (crossings.length < periods + 1 && sim.time < 120) {
    sim.step(dt);
    if (previous > 0 && sim.theta <= 0) {
      crossings.push(sim.time - dt + (dt * previous) / (previous - sim.theta));
    }
    previous = sim.theta;
  }
  return (crossings[crossings.length - 1] - crossings[0]) / periods;
}

describe("pendulum geometry", () => {
  it("measures the pendulum length to the centre of the ball", () => {
    expect(pivotToCentre(0.5, steel)).toBeCloseTo(0.5 + HOOK + 0.015, 12);
  });

  it("keeps the ball above the table", () => {
    const longest = maxStringLength(0.9, steel);
    expect(longest + HOOK + steel.diameter).toBeLessThan(0.9);
  });
});

describe("periods without losses", () => {
  it("becomes 2π√(L/g) for a point mass", () => {
    const point = { ...steel, diameter: 1e-9 };
    expect(smallAnglePeriod(1, point)).toBeCloseTo(2 * Math.PI * Math.sqrt((1 + HOOK) / G), 6);
  });

  it("is slightly longer for a real ball because of its moment of inertia", () => {
    const d = pivotToCentre(0.3, steel);
    const r = steel.diameter / 2;
    const expected = 2 * Math.PI * Math.sqrt((d * d + 0.4 * r * r) / (G * d));
    expect(smallAnglePeriod(0.3, steel)).toBeCloseTo(expected, 12);
    expect(smallAnglePeriod(0.3, steel)).toBeGreaterThan(2 * Math.PI * Math.sqrt(d / G));
  });

  it("follows the large-amplitude series T₀(1 + A²/16 + 11A⁴/3072)", () => {
    const amplitude = 30 * RAD;
    const series = smallAnglePeriod(0.8, steel) * (1 + amplitude ** 2 / 16 + (11 * amplitude ** 4) / 3072);
    expect(exactPeriod(0.8, steel, amplitude) / series).toBeCloseTo(1, 4);
  });

  it("does not depend on mass when the ball size is the same", () => {
    expect(smallAnglePeriod(0.7, BOBS.steel30)).toBeCloseTo(smallAnglePeriod(0.7, BOBS.wood30), 12);
  });
});

describe("simulation", () => {
  it("matches the exact period at 5° and at 40°", () => {
    for (const degrees of [5, 40]) {
      const sim = new PendulumSim(0.6, steel, false);
      sim.hold(degrees * RAD);
      const expected = exactPeriod(0.6, steel, degrees * RAD);
      expect(Math.abs(measuredPeriod(sim) - expected) / expected).toBeLessThan(2e-5);
    }
  });

  it("keeps the energy without losses", () => {
    const sim = new PendulumSim(0.5, steel, false);
    sim.hold(25 * RAD);
    const start = sim.energy();
    for (let i = 0; i < 6000; i += 1) {
      sim.step(1 / 60);
    }
    expect(Math.abs(sim.energy() - start) / start).toBeLessThan(1e-7);
  });

  it("loses amplitude in air, and a light wooden ball loses it faster", () => {
    const amplitudeAfter = (bobId: "steel30" | "wood30") => {
      const sim = new PendulumSim(0.8, BOBS[bobId]);
      sim.hold(20 * RAD);
      let largest = 0;
      for (let i = 0; i < 60 * 60; i += 1) {
        sim.step(1 / 60);
        if (sim.time > 55) {
          largest = Math.max(largest, Math.abs(sim.theta));
        }
      }
      return largest / (20 * RAD);
    };
    const steelLeft = amplitudeAfter("steel30");
    const woodLeft = amplitudeAfter("wood30");
    expect(steelLeft).toBeLessThan(1);
    expect(steelLeft).toBeGreaterThan(0.8);
    expect(woodLeft).toBeLessThan(steelLeft - 0.1);
  });

  it("gives the same motion for the same start (repeatable)", () => {
    const a = new PendulumSim(0.4, steel);
    const b = new PendulumSim(0.4, steel);
    a.hold(0.3);
    b.hold(0.3);
    for (let i = 0; i < 500; i += 1) {
      a.step(1 / 60);
      b.step(1 / 60);
    }
    expect(a.theta).toBe(b.theta);
  });

  it("uses the same step result for one big step and many small ones", () => {
    const a = new PendulumSim(0.4, steel);
    const b = new PendulumSim(0.4, steel);
    a.hold(0.3);
    b.hold(0.3);
    a.step(0.05);
    for (let i = 0; i < 50; i += 1) {
      b.step(0.001);
    }
    expect(a.theta).toBeCloseTo(b.theta, 9);
  });

  it("rejects impossible pendulums", () => {
    expect(() => coefficients(0, steel)).toThrow(RangeError);
  });
});
