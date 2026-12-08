/*
This file checks the pendulum model against formulas from physics textbooks.
Edit this file when the model in physics.ts changes. Never loosen a tolerance to make a wrong model pass.
Copy a test pattern here when you add the physics of another experiment.
*/

import {
  AIR_DENSITY,
  BOBS,
  G,
  HOOK,
  PendulumSim,
  SUSPENSION_LOSS,
  SlackFlight,
  ThreadSpring,
  THREAD_DIAMETER,
  coefficients,
  exactPeriod,
  maxStringLength,
  pivotToCentre,
  smallAnglePeriod,
} from "./physics";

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

  it("takes the air drag of the ball (½ρCAv²) and of the thread (½ρCD s⁴ω²/4) from the formulas, air of 1.204 kg/m³ (20 °C, the common engine)", () => {
    expect(AIR_DENSITY).toBe(1.204);
    for (const s of [0.2, 0.8]) {
      const d = pivotToCentre(s, steel);
      const r = steel.diameter / 2;
      const inertia = steel.mass * d * d + 0.4 * steel.mass * r * r;
      const ball = 0.5 * 1.204 * 0.47 * Math.PI * r * r * d ** 3;
      const thread = (0.5 * 1.204 * 3 * THREAD_DIAMETER * s ** 4) / 4;
      expect(coefficients(s, steel).drag).toBeCloseTo((ball + thread) / inertia, 12);
      expect(coefficients(s, steel).ballDrag).toBeCloseTo((0.5 * 1.204 * 0.47 * Math.PI * r * r) / steel.mass, 12);
      expect(coefficients(s, steel).inertiaShare).toBeCloseTo((steel.mass * d * d) / inertia, 12);
    }
  });

  it("fades small swings as e^(−kt/2) with the suspension loss k", () => {
    const sim = new PendulumSim(0.8, steel);
    sim.hold(0.5 * RAD);
    let largest = 0;
    for (let i = 0; i < 61 * 120; i += 1) {
      sim.step(1 / 120);
      if (sim.time > 59) largest = Math.max(largest, Math.abs(sim.theta));
    }
    // The air drag adds a little on top of the suspension loss at 0.5°: less than 0.5%.
    expect(largest / (0.5 * RAD) / Math.exp((-SUSPENSION_LOSS * 59) / 2)).toBeGreaterThan(0.99);
    expect(largest / (0.5 * RAD) / Math.exp((-SUSPENSION_LOSS * 59) / 2)).toBeLessThan(1.001);
  });

  it("fades like a school pendulum: 10° → 5° in about two minutes, a light wooden ball faster", () => {
    const halfTime = (bobId: "steel30" | "wood30") => {
      const sim = new PendulumSim(0.6, BOBS[bobId]);
      sim.hold(10 * RAD);
      let largest = 0;
      let previous = sim.theta;
      while (sim.time < 600) {
        sim.step(1 / 60);
        largest = Math.max(largest, Math.abs(sim.theta));
        if (previous > 0 && sim.theta <= 0) {
          if (largest < 5 * RAD) return sim.time;
          largest = 0;
        }
        previous = sim.theta;
      }
      return Infinity;
    };
    const steelTime = halfTime("steel30");
    const woodTime = halfTime("wood30");
    expect(steelTime).toBeGreaterThan(90);
    expect(steelTime).toBeLessThan(180);
    expect(woodTime).toBeLessThan(steelTime - 20);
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

describe("slack thread", () => {
  it("lets the ball fall freely: y = y₀ − g t²/2 without air", () => {
    const flight = new SlackFlight(0.1, -0.2, 0.6, steel, 0, 0, false);
    expect(flight.tight).toBe(false);
    expect(flight.step(0.2)).toBeCloseTo(0.2, 12);
    expect(flight.y).toBeCloseTo(-0.2 - (G * 0.2 * 0.2) / 2, 9);
    expect(flight.x).toBeCloseTo(0.1, 12);
    expect(flight.vy).toBeCloseTo(-G * 0.2, 9);
  });

  it("falls a little slower in air, the light wooden ball more", () => {
    const fall = (bobId: "steel30" | "wood30") => {
      const flight = new SlackFlight(0, 0.5, 0.6, BOBS[bobId]);
      flight.step(0.3);
      return -flight.vy;
    };
    expect(fall("steel30")).toBeLessThan(G * 0.3);
    expect(fall("wood30")).toBeLessThan(fall("steel30"));
  });

  it("stops when the thread is tight, at the thread length", () => {
    const flight = new SlackFlight(0.2, -0.1, 0.6, steel);
    const flown = flight.step(1);
    expect(flown).toBeLessThan(1);
    expect(flight.tight).toBe(true);
    expect(Math.hypot(flight.x, flight.y) - pivotToCentre(0.6, steel)).toBeLessThan(0.003); // one 1 ms step at most
  });

  it("snaps tight keeping the angular momentum about the suspension point: m(x·vy − y·vx) = Iω", () => {
    const d = pivotToCentre(0.6, steel);
    const r = steel.diameter / 2;
    const inertia = steel.mass * d * d + 0.4 * steel.mass * r * r;
    const theta = 0.4;
    const flight = new SlackFlight(Math.sin(theta) * d, -Math.cos(theta) * d, 0.6, steel, 0, -2);
    const after = flight.snap();
    expect(after.theta).toBeCloseTo(theta, 12);
    expect(after.omega).toBeCloseTo((steel.mass * (Math.sin(theta) * d * -2)) / inertia, 12);
    // The speed along the thread is lost: the energy after the snap is smaller.
    expect(0.5 * inertia * after.omega ** 2).toBeLessThan(0.5 * steel.mass * 4);
  });

  it("gives no swing when the ball falls straight along the thread", () => {
    const d = pivotToCentre(0.6, steel);
    const flight = new SlackFlight(0, -d, 0.6, steel, 0, -1.5);
    expect(flight.snap().omega).toBeCloseTo(0, 12);
  });
});

describe("the thread springs back after it snaps tight (report #34)", () => {
  it("stretches about v/ω and fades within a fraction of a second, as a damped oscillation", () => {
    const spring = new ThreadSpring(1.25); // a ball that fell 8 cm
    const omega = 2 * Math.PI * ThreadSpring.FREQUENCY;
    let longest = 0;
    let longestAt = 0;
    let crossings = 0;
    let last = 0;
    while (!spring.settled) {
      spring.step(0.0005);
      if (spring.stretch > longest) {
        longest = spring.stretch;
        longestAt = spring.time;
      }
      if (last > 0 && spring.stretch <= 0) crossings += 1;
      last = spring.stretch;
    }
    expect(longest).toBeGreaterThan(0.7 * (1.25 / omega)); // about 1,1 cm
    expect(longest).toBeLessThan(1.25 / omega);
    expect(longestAt).toBeGreaterThan(0.01); // not a jump: the thread takes time to stretch
    expect(longestAt).toBeLessThan(0.025);
    expect(crossings).toBeGreaterThanOrEqual(2); // it bounces a few times…
    expect(spring.time).toBeGreaterThan(0.15); // …for a short but not zero time
    expect(spring.time).toBeLessThan(0.5);
  });

  it("does nothing without a jerk and cuts a very hard one", () => {
    const still = new ThreadSpring(0);
    still.step(0.01);
    expect(still.stretch).toBe(0);
    expect(still.settled).toBe(true);
    const inward = new ThreadSpring(-1);
    inward.step(0.01);
    expect(inward.stretch).toBe(0);
    const hard = new ThreadSpring(50);
    let longest = 0;
    for (let i = 0; i < 100; i += 1) {
      hard.step(0.0005);
      longest = Math.max(longest, hard.stretch);
    }
    expect(longest).toBeLessThan(ThreadSpring.MAX_SPEED / (2 * Math.PI * ThreadSpring.FREQUENCY));
  });

  it("knows the ball's speed along the thread at the snap", () => {
    const d = pivotToCentre(0.6, steel);
    expect(new SlackFlight(0, -d, 0.6, steel, 0, -1.5).outwardSpeed).toBeCloseTo(1.5, 12);
    expect(new SlackFlight(d, 0, 0.6, steel, 0, -1.5).outwardSpeed).toBeCloseTo(0, 12);
  });
});
