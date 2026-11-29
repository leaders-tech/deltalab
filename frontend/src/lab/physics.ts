/*
This file is the "physical truth" of the pendulum lab: equipment sizes, the equation of motion, and exact periods.
Edit this file when the pendulum model, the bobs, or the stand sizes change. Every change needs physics.test.ts updates.
Copy the pattern here (pure functions + one small class, SI units) when you add the physics of another experiment.
*/

import { t } from "../shared/i18n";

// SI units everywhere: metres, kilograms, seconds, radians.
export const G = 9.81;
const AIR_DENSITY = 1.2; // kg/m³
const SPHERE_DRAG = 0.47; // drag coefficient of a smooth ball
const PIVOT_FRICTION = 0.002; // 1/s, tiny linear loss in the suspension
const MAX_SUBSTEP = 1 / 1000; // s

// Stand geometry (the table top is y = 0).
export const ROD_HEIGHT = 1.25;
export const ARM_LENGTH = 0.3; // from the rod to the suspension point
export const CLAMP_MIN = 0.4;
export const CLAMP_MAX = 1.2;
export const STRING_MIN = 0.12;
export const STRING_MAX = 1.15;
export const HOOK = 0.007; // the small hook on top of every ball, between the string and the ball surface
export const TABLE_GAP = 0.015; // the ball must stay this far above the table

export type BobId = "steel30" | "brass20" | "wood30";

export type Bob = {
  id: BobId;
  name: string;
  label: string; // what is printed on the ball, the student may use it
  diameter: number;
  mass: number;
  color: string;
  metalness: number;
  roughness: number;
};

/** What is stamped on a ball, in the units of the site language: "Ø 30 мм · 110 г". */
function bobLabel(diameterMm: number, massG: number): string {
  return `Ø ${diameterMm} ${t("unit.mm")} · ${massG} ${t("unit.g")}`;
}

export const BOBS: Record<BobId, Bob> = {
  steel30: { id: "steel30", name: t("bob.steel30"), label: bobLabel(30, 110), diameter: 0.03, mass: 0.11, color: "#b8bec6", metalness: 0.9, roughness: 0.25 },
  brass20: { id: "brass20", name: t("bob.brass20"), label: bobLabel(20, 36), diameter: 0.02, mass: 0.036, color: "#c9a443", metalness: 0.85, roughness: 0.3 },
  wood30: { id: "wood30", name: t("bob.wood30"), label: bobLabel(30, 10), diameter: 0.03, mass: 0.01, color: "#c99a62", metalness: 0, roughness: 0.75 },
};

export const BOB_IDS = Object.keys(BOBS) as BobId[];

export function isBobId(value: unknown): value is BobId {
  return typeof value === "string" && value in BOBS;
}

/** Distance from the suspension point to the centre of the ball. */
export function pivotToCentre(stringLength: number, bob: Bob): number {
  return stringLength + HOOK + bob.diameter / 2;
}

/** Distance from the suspension point to the lowest point of the ball. */
export function pivotToBottom(stringLength: number, bob: Bob): number {
  return stringLength + HOOK + bob.diameter;
}

/** Longest string that still keeps the ball above the table for this clamp height. */
export function maxStringLength(clampHeight: number, bob: Bob | null): number {
  const ball = bob ? HOOK + bob.diameter : 0;
  return Math.min(STRING_MAX, clampHeight - TABLE_GAP - ball);
}

export type Coefficients = {
  /** θ'' = −gravity·sin θ − drag·ω|ω| − friction·ω */
  gravity: number;
  drag: number;
  friction: number;
  /** pivot to centre of the ball, m */
  d: number;
};

/**
 * A ball of radius r on a light string: a physical pendulum.
 * I = m d² + (2/5) m r², the gravity torque is m g d sin θ, air drag is ½ ρ C A v² on the ball.
 */
export function coefficients(stringLength: number, bob: Bob, gravity = G, withLosses = true): Coefficients {
  if (!(stringLength > 0) || !(gravity > 0)) {
    throw new RangeError("length and gravity must be positive");
  }
  const r = bob.diameter / 2;
  const d = pivotToCentre(stringLength, bob);
  const inertia = bob.mass * d * d + 0.4 * bob.mass * r * r;
  const area = Math.PI * r * r;
  return {
    gravity: (bob.mass * gravity * d) / inertia,
    drag: withLosses ? (0.5 * AIR_DENSITY * SPHERE_DRAG * area * d * d * d) / inertia : 0,
    friction: withLosses ? PIVOT_FRICTION : 0,
    d,
  };
}

/** Period for very small swings without losses. */
export function smallAnglePeriod(stringLength: number, bob: Bob, gravity = G): number {
  return (2 * Math.PI) / Math.sqrt(coefficients(stringLength, bob, gravity, false).gravity);
}

/** Exact period without losses for amplitude A: T = T₀ / AGM(1, cos(A/2)). */
export function exactPeriod(stringLength: number, bob: Bob, amplitude: number, gravity = G): number {
  const a = Math.abs(amplitude);
  if (a >= Math.PI) {
    return Infinity;
  }
  let arithmetic = 1;
  let geometric = Math.cos(a / 2);
  for (let i = 0; i < 40 && Math.abs(arithmetic - geometric) > 1e-15; i += 1) {
    [arithmetic, geometric] = [(arithmetic + geometric) / 2, Math.sqrt(arithmetic * geometric)];
  }
  return smallAnglePeriod(stringLength, bob, gravity) / arithmetic;
}

export class PendulumSim {
  theta = 0;
  omega = 0;
  time = 0;
  private c: Coefficients;

  constructor(
    public stringLength: number,
    public bob: Bob,
    private withLosses = true,
    private gravityValue = G,
  ) {
    this.c = coefficients(stringLength, bob, gravityValue, withLosses);
  }

  setPendulum(stringLength: number, bob: Bob): void {
    this.stringLength = stringLength;
    this.bob = bob;
    this.c = coefficients(stringLength, bob, this.gravityValue, this.withLosses);
  }

  /** Hold the ball at an angle without moving (as a hand does before release). */
  hold(theta: number): void {
    this.theta = theta;
    this.omega = 0;
  }

  get centreDistance(): number {
    return this.c.d;
  }

  private accel(theta: number, omega: number): number {
    const { gravity, drag, friction } = this.c;
    return -gravity * Math.sin(theta) - drag * omega * Math.abs(omega) - friction * omega;
  }

  /** Advance the motion by dt seconds with classic Runge–Kutta steps of at most 1 ms. */
  step(dt: number): void {
    if (!(dt > 0)) {
      return;
    }
    const count = Math.ceil(dt / MAX_SUBSTEP);
    const h = dt / count;
    let { theta, omega } = this;
    for (let i = 0; i < count; i += 1) {
      const k1t = omega;
      const k1w = this.accel(theta, omega);
      const k2t = omega + (h / 2) * k1w;
      const k2w = this.accel(theta + (h / 2) * k1t, k2t);
      const k3t = omega + (h / 2) * k2w;
      const k3w = this.accel(theta + (h / 2) * k2t, k3t);
      const k4t = omega + h * k3w;
      const k4w = this.accel(theta + h * k3t, k4t);
      theta += (h / 6) * (k1t + 2 * k2t + 2 * k3t + k4t);
      omega += (h / 6) * (k1w + 2 * k2w + 2 * k3w + k4w);
    }
    this.theta = theta;
    this.omega = omega;
    this.time += dt;
  }

  /** ½ω² + K(1 − cos θ) with K the gravity coefficient: it stays constant when there are no losses. */
  energy(): number {
    return 0.5 * this.omega * this.omega + this.c.gravity * (1 - Math.cos(this.theta));
  }
}
