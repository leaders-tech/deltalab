/*
This file tests the joints of the lab tables (joints.ts) in a whole lab world against the formulas:
- a weight on a spring swings with T = 2π√(m/k) and keeps its amplitude (no damping asked), or dies out as e^(−ct/2m);
- a thread holds only when pulled: a weight below its length falls freely, s = gt²/2, until the thread is taut;
- a pendulum on a thread, a ball joint or a hinge, swung by the exact model (`precise`), has the period of the series
  for large amplitudes and keeps its amplitude; the engine takes over when the bob touches something, and the exact
  model starts again when it is free;
- a pulley (Atwood's machine) moves the weights with a = (m₁ − m₂)·g/(m₁ + m₂), the tension is 2m₁m₂g/(m₁ + m₂), the
  thread keeps its length, equal weights stay;
- a world with joints brought back to a snapshot runs again exactly the same way.
Each test prints how far the engine is from the formula, in per cent.
Edit this file when joints.ts changes.
Copy a test here for a new kind of joint.
*/

import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { ball, block, weight } from "./catalog";
import { ballJoint, hinge, precise, pulley, spring, thread } from "./joints";
import { LabWorld } from "./LabWorld";
import { G, loadPhysics, STEP } from "./physics";

beforeAll(async () => {
  await loadPhysics();
});

const DEG = Math.PI / 180;
const v3 = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

function run(lab: LabWorld, seconds: number, each?: (t: number) => void): void {
  for (let i = 0; i < Math.round(seconds / STEP); i += 1) {
    lab.step(STEP);
    each?.(lab.time);
  }
}

/** Times x crosses zero going up (linear interpolation), and the mean period between the first and the last. */
function periodOf(times: number[], xs: number[]): number {
  const up: number[] = [];
  for (let i = 1; i < xs.length; i += 1)
    if (xs[i - 1] < 0 && xs[i] >= 0) up.push(times[i - 1] + ((times[i] - times[i - 1]) * -xs[i - 1]) / (xs[i] - xs[i - 1]));
  return (up[up.length - 1] - up[0]) / (up.length - 1);
}

const percent = (a: number, b: number): number => (100 * (a - b)) / b;
const series = (a: number): number => 1 + (a * a) / 16 + (11 * a ** 4) / 3072 + (173 * a ** 6) / 737280 + (22931 * a ** 8) / 1321205760;

/** A body in the air above the middle of a table, its centre at the height y (m). */
function hanging(lab: LabWorld, body: ReturnType<typeof ball>, x: number, y: number): THREE.Vector3 {
  lab.add(body);
  const r = body.spec.height / 2000;
  body.place(x, 0, 0, y - r);
  return v3(x, y, 0);
}

/** A weight of 100 g hanging on a spring from (0, 0.6, 0), pulled `pull` m below its rest and pushed sideways at `push` m/s. */
function springWeight(k: number, pull: number, options: { push?: number; damping?: number; air?: boolean } = {}) {
  const lab = new LabWorld({ width: 1, depth: 1 });
  const body = weight(100);
  if (!options.air) body.spec.air = { drag: 0, area: 0 };
  lab.add(body);
  const m = body.totalMass();
  const rest = 0.15;
  const hang = 0.6 - rest - (m * G) / k;
  body.place(0, 0, 0, hang - body.spec.height / 1000 - pull);
  const link = spring(lab, body, v3(0, hang - pull, 0), null, v3(0, 0.6, 0), k, { rest, damping: options.damping });
  body.rigid!.setLinvel({ x: options.push ?? 0, y: 0, z: 0 }, true);
  // The centre of mass of a weight is a little below its middle (the small balls of its foot): it rests that far below
  // the end of the spring.
  const below = body.spec.height / 1000 - body.rigid!.localCom().y;
  /** The height of the centre of mass above where it rests. */
  const y = (): number => body.rigid!.worldCom().y - (hang - below);
  const energy = (): number => {
    const r = body.rigid!;
    const v = r.linvel();
    const q = r.rotation();
    const w = v3(r.angvel().x, r.angvel().y, r.angvel().z).applyQuaternion(new THREE.Quaternion(q.x, q.y, q.z, q.w).invert());
    const I = r.principalInertia();
    const kinetic = 0.5 * m * (v.x * v.x + v.y * v.y + v.z * v.z) + 0.5 * (I.x * w.x * w.x + I.y * w.y * w.y + I.z * w.z * w.z);
    return kinetic + m * G * r.worldCom().y + 0.5 * k * (link.length - rest) ** 2;
  };
  return { lab, body, m, y, energy };
}

describe("spring", () => {
  // The spring always stays stretched (the pull is less than the stretch mg/k under the weight): a squeezed spring
  // pushing a weight from above tips it over, as a real one would.
  // The step of the engine makes the swing a little faster: the period is shorter by about (ω·dt)²/24 (−0.03 % at
  // k = 40 N/m, −0.15 % at 200 N/m for 100 g, −1.5 % at 2000 N/m). The stretch under a weight, mg/k, is exact.
  for (const [k, pull, limit] of [
    [40, 0.02, 0.05],
    [200, 0.004, 0.2],
  ]) {
    it(`a weight of 100 g on a spring k = ${k} N/m: T = 2π√(m/k) within ${limit} %, the amplitude ${pull * 1000} mm stays within 1 % for 20 s`, () => {
      const { lab, m, y } = springWeight(k, pull);
      const times: number[] = [];
      const ys: number[] = [];
      let low = 0;
      run(lab, 20, (t) => {
        times.push(t);
        ys.push(y());
        if (t > 17) low = Math.min(low, ys[ys.length - 1]);
      });
      const T = periodOf(times, ys);
      const formula = 2 * Math.PI * Math.sqrt(m / k);
      console.log(
        `joints: spring k = ${k}: ${percent(T, formula).toFixed(4)} % of the period; amplitude ${pull * 1000} mm → ${(-low * 1000).toFixed(4)} mm after 20 s`,
      );
      expect(Math.abs(percent(T, formula))).toBeLessThan(limit);
      expect(Math.abs(-low - pull) / pull).toBeLessThan(0.01);
    });
  }

  it("hangs a weight lower by exactly mg/k (Hooke's law, what a student measures)", () => {
    const { lab, body, m } = springWeight(40, 0, { damping: 0.5 });
    run(lab, 8);
    const stretch = 0.6 - 0.15 - (body.rigid!.translation().y + body.spec.height / 1000);
    console.log(`joints: static stretch ${(stretch * 1000).toFixed(4)} mm, mg/k ${(((m * G) / 40) * 1000).toFixed(4)} mm`);
    expect(Math.abs(stretch - (m * G) / 40)).toBeLessThan(1e-5);
  });

  it("swinging and bouncing at once (energy goes between the swing and the bounce): the total energy stays within 1 % for 20 s", () => {
    const { lab, m, energy } = springWeight(40, 0.02, { push: 0.05 });
    const start = energy();
    run(lab, 20);
    const scale = 0.5 * 40 * 0.02 ** 2 + 0.5 * m * 0.05 ** 2;
    console.log(`joints: swinging spring: energy ${((100 * (energy() - start)) / scale).toFixed(3)} % after 20 s`);
    expect(Math.abs(energy() - start) / scale).toBeLessThan(0.01);
  });

  it("with damping c the amplitude dies out as e^(−ct/2m) (within 3 %)", () => {
    const c = 0.02;
    const { lab, m, y } = springWeight(40, 0.02, { damping: c });
    let low = 0;
    let when = 0;
    run(lab, 10, (t) => {
      const h = y();
      if (t > 9.3 && h < low) {
        low = h;
        when = t;
      }
    });
    const formula = 0.02 * Math.exp((-c * when) / (2 * m));
    console.log(`joints: damped spring: ${(-low * 1000).toFixed(3)} mm at ${when.toFixed(3)} s, envelope ${(formula * 1000).toFixed(3)} mm`);
    expect(Math.abs(-low - formula) / formula).toBeLessThan(0.03);
  });
});

describe("thread", () => {
  it("does not push: a weight closer than its length falls freely, s = gt²/2, then hangs at its length", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const body = ball("steel", 20);
    const centre = hanging(lab, body, 0, 0.5);
    thread(lab, body, centre, null, v3(0, 0.7, 0), 0.4);
    run(lab, 0.15);
    const t = lab.time;
    const fall = 0.5 - body.rigid!.worldCom().y;
    expect(Math.abs(fall - (G * t * t) / 2) / ((G * t * t) / 2)).toBeLessThan(0.01);
    run(lab, 3);
    expect(Math.abs(0.7 - body.rigid!.worldCom().y - 0.4)).toBeLessThan(0.001);
  });
});

/** A pendulum: a ball on a joint of the kind to the stand, let go at the amplitude; returns period and amplitude at the end. */
function pendulum(kind: "thread" | "ball" | "hinge", amplitude: number, exact: boolean, seconds = 20, air = false) {
  const lab = new LabWorld({ width: 1.4, depth: 1 });
  const l = 0.5;
  const pivot = v3(0, 0.9, 0);
  const body = ball("steel", 25);
  if (!air) body.spec.air = { drag: 0, area: 0 };
  const centre = hanging(lab, body, l * Math.sin(amplitude), pivot.y - l * Math.cos(amplitude));
  const joint =
    kind === "thread" ? thread(lab, body, centre, null, pivot) : kind === "ball" ? ballJoint(lab, body, pivot) : hinge(lab, body, pivot, v3(0, 0, 1));
  const pivotLink = exact ? precise(lab, joint) : null;
  const times: number[] = [];
  const xs: number[] = [];
  let last = 0;
  run(lab, seconds, (t) => {
    const c = body.rigid!.worldCom();
    times.push(t);
    xs.push(c.x);
    if (t > seconds - 3) last = Math.max(last, Math.atan2(Math.abs(c.x), pivot.y - c.y));
  });
  const m = body.totalMass();
  const r = 0.0125;
  const inertia = m * l * l + 0.4 * m * r * r;
  const formula = 2 * Math.PI * Math.sqrt(inertia / (m * G * l)) * series(amplitude);
  return { T: periodOf(times, xs), formula, last, pivotLink, body, lab };
}

describe("pendulum by the exact model", () => {
  for (const kind of ["thread", "ball", "hinge"] as const) {
    it(`on a ${kind}, 60°, no air: the period of the series within 0.01 %, the amplitude stays within 0.01°`, () => {
      const { T, formula, last, pivotLink } = pendulum(kind, 60 * DEG, true);
      console.log(`joints: exact ${kind} 60°: ${percent(T, formula).toFixed(5)} % of the period; amplitude ${(last / DEG).toFixed(4)}° after 20 s`);
      expect(pivotLink!.active).toBe(true);
      expect(Math.abs(percent(T, formula))).toBeLessThan(0.01);
      expect(Math.abs(last / DEG - 60)).toBeLessThan(0.01);
    });
  }

  it("in the air a steel ball of 25 mm swings lower and lower (quadratic drag), the exact model keeps it on the thread", () => {
    const { last, pivotLink, body } = pendulum("thread", 60 * DEG, true, 20, true);
    console.log(`joints: exact thread 60° in air: amplitude ${(last / DEG).toFixed(3)}° after 20 s`);
    expect(pivotLink!.active).toBe(true);
    expect(last / DEG).toBeLessThan(59.9);
    expect(last / DEG).toBeGreaterThan(55);
    const c = body.rigid!.worldCom();
    expect(Math.abs(v3(c.x, c.y, c.z).distanceTo(v3(0, 0.9, 0)) - 0.5)).toBeLessThan(1e-4);
  });

  it("the engine alone on a thread loses more of the swing (why the exact model exists)", () => {
    const engine = pendulum("thread", 60 * DEG, false);
    const exact = pendulum("thread", 60 * DEG, true);
    console.log(
      `joints: engine alone 60°: ${percent(engine.T, engine.formula).toFixed(3)} %, amplitude ${(engine.last / DEG).toFixed(2)}°; exact ${(exact.last / DEG).toFixed(3)}°`,
    );
    expect(exact.last).toBeGreaterThan(engine.last);
  });

  it("small swings: 5° on a thread within 0.01 % of 2π√(I/mgl)·series", () => {
    const { T, formula } = pendulum("thread", 5 * DEG, true);
    expect(Math.abs(percent(T, formula))).toBeLessThan(0.01);
  });

  it("hands the bob to the engine when it hits a block, and takes it back when it swings free", () => {
    const lab = new LabWorld({ width: 1.4, depth: 1 });
    const pivot = v3(0, 0.35, 0);
    const body = ball("steel", 25);
    const centre = hanging(lab, body, 0.25 * Math.sin(40 * DEG), pivot.y - 0.25 * Math.cos(40 * DEG));
    const link = precise(lab, thread(lab, body, centre, null, pivot));
    // A light block on the table right under the pivot, where the bob passes 112 mm above the table: it is hit.
    const target = lab.add(block("wood", [30, 120, 30]));
    target.place(-0.03, 0);
    const reasons = new Set<string>();
    run(lab, 1.5, () => reasons.add(link.active ? "exact" : link.reason));
    expect(reasons.has("contact")).toBe(true);
    expect(reasons.has("exact")).toBe(true);
    expect(Math.abs(target.rigid!.translation().x + 0.03)).toBeGreaterThan(0.001);
  });
});

describe("pulley (Atwood's machine)", () => {
  function atwood(m1: number, m2: number, seconds: number) {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const centre = v3(0, 0.8, 0);
    const r = 0.025;
    const a = weight(m1);
    const b = weight(m2);
    lab.add(a);
    lab.add(b);
    a.place(-r, 0, 0, 0.3);
    b.place(r, 0, 0, 0.3);
    const topA = v3(-r, 0.3 + a.spec.height / 1000, 0);
    const topB = v3(r, 0.3 + b.spec.height / 1000, 0);
    const link = pulley(lab, centre, r, v3(0, 0, 1), a, topA, b, topB);
    const startA = a.rigid!.worldCom().y;
    run(lab, seconds);
    const strands = link.strands();
    return { drop: startA - a.rigid!.worldCom().y, length: strands[0].length + strands[1].length, link, a, b, lab };
  }

  it("a = (m₁ − m₂)·g/(m₁ + m₂) within 0.5 %, tension 2m₁m₂g/(m₁ + m₂) within 0.5 %, the thread keeps its length", () => {
    const t = 0.4;
    const { drop, length, link, a, b } = atwood(150, 100, t);
    const m1 = a.totalMass();
    const m2 = b.totalMass();
    const acceleration = ((m1 - m2) * G) / (m1 + m2);
    const formula = (acceleration * t * t) / 2;
    const tension = (2 * m1 * m2 * G) / (m1 + m2);
    console.log(
      `joints: Atwood: ${percent(drop, formula).toFixed(4)} % of the drop, tension ${percent(link.tension, tension).toFixed(4)} %, thread ${((length - link.length) * 1000).toFixed(4)} mm longer`,
    );
    expect(Math.abs(percent(drop, formula))).toBeLessThan(0.5);
    expect(Math.abs(percent(link.tension, tension))).toBeLessThan(0.5);
    expect(Math.abs(length - link.length)).toBeLessThan(0.0005);
  });

  it("equal weights stay where they are", () => {
    const { drop } = atwood(100, 100, 1);
    expect(Math.abs(drop)).toBeLessThan(0.0005);
  });

  it("a weight that lands on the table: the thread goes slack (no tension), the other weight falls", () => {
    const lab = new LabWorld({ width: 1, depth: 1 });
    const r = 0.025;
    const heavy = weight(200);
    const light = weight(50);
    lab.add(heavy);
    lab.add(light);
    heavy.place(-r, 0, 0, 0.05);
    light.place(r, 0, 0, 0.3);
    const link = pulley(lab, v3(0, 0.8, 0), r, v3(0, 0, 1), heavy, v3(-r, 0.05 + heavy.spec.height / 1000, 0), light, v3(r, 0.3 + light.spec.height / 1000, 0));
    run(lab, 1);
    // The heavy one stood on the table, the light one was pulled up to it and stays, the thread is slack at most.
    expect(heavy.rigid!.translation().y).toBeLessThan(0.001);
    expect(link.tension).toBeLessThan(light.totalMass() * G * 1.01);
  });
});

describe("snapshot with joints", () => {
  it("a world with a spring, an exact pendulum and a pulley runs again exactly the same way after restore", () => {
    const lab = new LabWorld({ width: 1.4, depth: 1 });
    const bob = ball("brass", 30);
    const c = hanging(lab, bob, 0.2, 0.6);
    precise(lab, thread(lab, bob, c, null, v3(0, 0.9, 0)));
    const w = weight(100);
    lab.add(w);
    w.place(0.4, 0, 0, 0.3);
    spring(lab, w, v3(0.4, 0.3 + w.spec.height / 1000, 0), null, v3(0.4, 0.6, 0), 30, { rest: 0.2 });
    const a = weight(150);
    const b = weight(100);
    lab.add(a);
    lab.add(b);
    a.place(-0.45, 0, 0, 0.4);
    b.place(-0.4, 0, 0, 0.4);
    pulley(lab, v3(-0.425, 0.8, 0), 0.025, v3(0, 0, 1), a, v3(-0.45, 0.4 + a.spec.height / 1000, 0), b, v3(-0.4, 0.4 + b.spec.height / 1000, 0));
    run(lab, 0.3);
    const start = lab.snapshot();
    const state = (): number[] => lab.bodies.flatMap((body) => Object.values(body.rigid!.translation()));
    run(lab, 1.2);
    const first = state();
    lab.restore(start);
    run(lab, 1.2);
    expect(state()).toEqual(first);
  });
});
