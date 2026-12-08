/*
This file checks the physics engine itself (Rapier with the step and the settings of LabWorld.ts) against the formulas of
the textbook: the period of a pendulum (small angles and the series for large ones), a ball rolling down an incline
(a = 5/7·g·sinα), a block sliding down it (a = g(sinα − μcosα)) and staying on it when μ > tgα, a weight on a spring
(T = 2π√(m/k)). Every test prints how many per cent the engine differs from the formula and fails past the limit.
Edit this file when the step, the solver settings or the damping of the bodies change.
Copy a test pattern here when the engine must obey another law.
*/

import { beforeAll, describe, expect, it } from "vitest";
import { G, loadPhysics, RAPIER, STEP, type Engine } from "./physics";

beforeAll(async () => {
  await loadPhysics();
});

const report: string[] = [];
const note = (line: string): void => {
  report.push(line);
  console.log(line);
};

function makeWorld(): Engine.World {
  const world = new RAPIER.World({ x: 0, y: -G, z: 0 });
  world.timestep = STEP;
  world.numSolverIterations = 8;
  world.lengthUnit = 0.1;
  return world;
}

const percent = (a: number, b: number): number => (100 * (a - b)) / b;

/** The series for the period of a pendulum swinging with the amplitude a (rad), over its small-angle period. */
const largeAngle = (a: number): number => 1 + (a * a) / 16 + (11 * a ** 4) / 3072 + (173 * a ** 6) / 737280;

/** Times when x(t) crosses zero going up, by linear interpolation between the steps. */
function upCrossings(times: number[], xs: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < xs.length; i += 1) {
    if (xs[i - 1] < 0 && xs[i] >= 0) out.push(times[i - 1] + ((times[i] - times[i - 1]) * -xs[i - 1]) / (xs[i] - xs[i - 1]));
  }
  return out;
}

/** The mean period from the crossings (first to last). */
const period = (crossings: number[]): number => (crossings[crossings.length - 1] - crossings[0]) / (crossings.length - 1);

/**
A ball of radius r on a joint at the length l (to its centre), let go at the amplitude a. Returns the measured period,
the period of the physical pendulum by the formula, and the amplitude after the run.
*/
function pendulum(l: number, r: number, a: number, damping: { linear: number; angular: number }, seconds = 20) {
  const world = makeWorld();
  const pivot = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, 1, 0));
  const m = 0.2;
  const ball = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(l * Math.sin(a), 1 - l * Math.cos(a), 0)
      .setLinearDamping(damping.linear)
      .setAngularDamping(damping.angular),
  );
  world.createCollider(RAPIER.ColliderDesc.ball(r).setMass(m), ball);
  world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: 0, z: 0 }, { x: -l * Math.sin(a), y: l * Math.cos(a), z: 0 }), pivot, ball, true);
  const times: number[] = [];
  const xs: number[] = [];
  let last = 0;
  for (let i = 0; i < seconds / STEP; i += 1) {
    world.step();
    const p = ball.translation();
    times.push((i + 1) * STEP);
    xs.push(p.x);
    if (i * STEP > seconds - 3) last = Math.max(last, Math.atan2(Math.abs(p.x), 1 - p.y));
  }
  const inertia = m * l * l + 0.4 * m * r * r;
  const formula = 2 * Math.PI * Math.sqrt(inertia / (m * G * l)) * largeAngle(a);
  const stretch = Math.abs(Math.hypot(ball.translation().x, ball.translation().y - 1) - l);
  world.free();
  return { measured: period(upCrossings(times, xs)), formula, last, stretch };
}

const DEG = Math.PI / 180;
const NONE = { linear: 0, angular: 0 };
/** The damping LabBody gives every body now (LabBody.attach). */
const LAB = { linear: 0.05, angular: 0.15 };

describe("pendulum on a spherical joint against T = 2π√(I/mgl) with the large-angle series", () => {
  for (const amplitude of [5, 30, 60]) {
    it(`l = 0.5 m, amplitude ${amplitude}°, no damping`, () => {
      const { measured, formula, last, stretch } = pendulum(0.5, 0.01, amplitude * DEG, NONE);
      const error = percent(measured, formula);
      note(
        `pendulum ${amplitude}°: engine ${measured.toFixed(5)} s, formula ${formula.toFixed(5)} s, ${error.toFixed(3)} %; amplitude after 20 s ${(last / DEG).toFixed(2)}°; joint stretch ${(stretch * 1000).toFixed(3)} mm`,
      );
      expect(Math.abs(error)).toBeLessThan(0.5);
    });
  }

  it("with the damping LabBody uses now, the swing dies out far faster than a real steel ball (5° in ~2 min)", () => {
    const { last } = pendulum(0.5, 0.01, 10 * DEG, LAB, 20);
    note(`pendulum 10° with LabBody damping: ${(last / DEG).toFixed(2)}° after 20 s (real steel ball: still about 9°)`);
    expect(last / DEG).toBeLessThan(9);
  });
});

/** A static incline at the angle alpha (its surface through the origin) and a body put on it at the distance s up the slope. */
function incline(alpha: number, friction: number, shape: "ball" | "block", bodyFriction: number, seconds: number) {
  const world = makeWorld();
  const slope = RAPIER.ColliderDesc.cuboid(2, 0.05, 0.5)
    .setTranslation(0.05 * Math.sin(alpha), -0.05 * Math.cos(alpha), 0)
    .setRotation({ x: 0, y: 0, z: Math.sin(alpha / 2), w: Math.cos(alpha / 2) })
    .setFriction(friction)
    .setRestitution(0);
  world.createCollider(slope);
  // Down the slope is −x along the surface: (−cosα, −sinα).
  const half = 0.02;
  const start = { x: 0.5 * Math.cos(alpha) - half * Math.sin(alpha), y: 0.5 * Math.sin(alpha) + half * Math.cos(alpha) };
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(start.x, start.y, 0)
      .setRotation({ x: 0, y: 0, z: Math.sin(alpha / 2), w: Math.cos(alpha / 2) }),
  );
  const desc = shape === "ball" ? RAPIER.ColliderDesc.ball(half) : RAPIER.ColliderDesc.cuboid(half, half, half);
  world.createCollider(desc.setMass(0.1).setFriction(bodyFriction).setRestitution(0), body);
  for (let i = 0; i < seconds / STEP; i += 1) world.step();
  const p = body.translation();
  const s = Math.hypot(p.x - start.x, p.y - start.y);
  world.free();
  return s;
}

describe("incline", () => {
  const alpha = 20 * DEG;
  const t = 0.6;

  it("a ball rolls without slipping: s = (5/7)·g·sinα·t²/2", () => {
    const s = incline(alpha, 0.6, "ball", 0.6, t);
    const formula = ((5 / 7) * G * Math.sin(alpha) * t * t) / 2;
    const error = percent(s, formula);
    note(`rolling ball 20°: engine ${(s * 1000).toFixed(2)} mm, formula ${(formula * 1000).toFixed(2)} mm, ${error.toFixed(3)} %`);
    expect(Math.abs(error)).toBeLessThan(1);
  });

  it("a block slides: s = g(sinα − μcosα)·t²/2, μ the mean of the two surfaces", () => {
    const s = incline(alpha, 0.2, "block", 0.2, t);
    const formula = (G * (Math.sin(alpha) - 0.2 * Math.cos(alpha)) * t * t) / 2;
    const error = percent(s, formula);
    note(`sliding block 20°, μ = 0.2: engine ${(s * 1000).toFixed(2)} mm, formula ${(formula * 1000).toFixed(2)} mm, ${error.toFixed(3)} %`);
    expect(Math.abs(error)).toBeLessThan(1);
  });

  it("a block stays when μ > tgα and does not creep", () => {
    const s = incline(alpha, 0.6, "block", 0.6, 10);
    note(`block 20°, μ = 0.6 (tgα = 0.364): moved ${(s * 1000).toFixed(3)} mm in 10 s`);
    expect(s).toBeLessThan(0.0005);
  });
});

describe("weight on a spring: T = 2π√(m/k)", () => {
  it("the spring joint of the engine (k = 40 N/m, m = 0.2 kg, no damping)", () => {
    const world = makeWorld();
    const top = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, 1, 0));
    const m = 0.2;
    const k = 40;
    const rest = 0.2;
    const equilibrium = rest + (m * G) / k;
    const weight = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 1 - equilibrium - 0.02, 0));
    world.createCollider(RAPIER.ColliderDesc.ball(0.01).setMass(m), weight);
    world.createImpulseJoint(RAPIER.JointData.spring(rest, k, 0, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }), top, weight, true);
    const times: number[] = [];
    const ys: number[] = [];
    let low = 0;
    for (let i = 0; i < 20 / STEP; i += 1) {
      world.step();
      const y = weight.translation().y - (1 - equilibrium);
      times.push((i + 1) * STEP);
      ys.push(y);
      if (i * STEP > 17) low = Math.min(low, y);
    }
    world.free();
    const measured = period(upCrossings(times, ys));
    const formula = 2 * Math.PI * Math.sqrt(m / k);
    const error = percent(measured, formula);
    note(
      `spring: engine ${measured.toFixed(5)} s, formula ${formula.toFixed(5)} s, ${error.toFixed(3)} %; amplitude 20 mm → ${(-low * 1000).toFixed(2)} mm after 20 s`,
    );
    expect(Math.abs(error)).toBeLessThan(0.5);
    // Known: with damping 0 the joint of the engine still loses more than half of the amplitude in 20 s (the solver
    // damps it). A real spring needs its own model (stage 2); this line fails when the engine stops doing that.
    expect(-low).toBeLessThan(0.012);
  });
});
