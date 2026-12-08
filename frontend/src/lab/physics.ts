/*
This file is the "physical truth" of the pendulum lab: equipment sizes, the equation of motion, exact periods, and the
flight of the ball while its thread is slack.
Edit this file when the pendulum model, the bobs, or the stand sizes change. Every change needs physics.test.ts updates.
Copy the pattern here (pure functions + one small class, SI units) when you add the physics of another experiment.
*/

import { AIR, G as WORLD_G } from "../lab3d/physics";
import { t } from "../shared/i18n";

// SI units everywhere: metres, kilograms, seconds, radians. Gravity and air are those of the common engine (lab3d).
export const G = WORLD_G;
export const AIR_DENSITY = AIR.density; // kg/m³
export const SPHERE_DRAG = 0.47; // drag coefficient of a smooth ball
export const THREAD_DIAMETER = 0.0005; // m, an ordinary cotton thread
export const THREAD_DRAG = 3; // drag coefficient of a thin thread: it moves slowly through the air (Re ≈ 10)
// 1/s, the loss in the suspension: the thread bends and rubs in the clamp at every swing and the stand trembles a
// little. In a school stand this loss is larger than the air drag on the ball.
export const SUSPENSION_LOSS = 0.01;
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
  /** 1/m, air drag of the ball alone, a = −ballDrag·v|v| (a ball flying on a slack thread) */
  ballDrag: number;
  /** m d² / I: the share of a push that goes into the swing, the rest spins the ball */
  inertiaShare: number;
};

/**
 * A ball of radius r on a light string: a physical pendulum.
 * I = m d² + (2/5) m r², the gravity torque is m g d sin θ, air drag is ½ ρ C A v² on the ball.
 * The thread is drawn through the air too: a piece dx at distance x from the pivot moves at speed xω and gets the
 * torque ½ ρ C D (xω)² x dx, which adds up to ½ ρ C D s⁴ ω² / 4 for a thread of length s.
 */
export function coefficients(stringLength: number, bob: Bob, gravity = G, withLosses = true): Coefficients {
  if (!(stringLength > 0) || !(gravity > 0)) {
    throw new RangeError("length and gravity must be positive");
  }
  const r = bob.diameter / 2;
  const d = pivotToCentre(stringLength, bob);
  const inertia = bob.mass * d * d + 0.4 * bob.mass * r * r;
  const area = Math.PI * r * r;
  const ballTorque = 0.5 * AIR_DENSITY * SPHERE_DRAG * area * d ** 3;
  const threadTorque = (0.5 * AIR_DENSITY * THREAD_DRAG * THREAD_DIAMETER * stringLength ** 4) / 4;
  return {
    gravity: (bob.mass * gravity * d) / inertia,
    drag: withLosses ? (ballTorque + threadTorque) / inertia : 0,
    friction: withLosses ? SUSPENSION_LOSS : 0,
    d,
    ballDrag: withLosses ? (0.5 * AIR_DENSITY * SPHERE_DRAG * area) / bob.mass : 0,
    inertiaShare: (bob.mass * d * d) / inertia,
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

/**
 * The ball on a slack thread, in the swing plane: x to the right and y up from the suspension point, metres.
 * It flies freely, a = g − ballDrag·v|v|, until the thread is tight again. The hand cannot lift the ball above the
 * suspension point, so after the thread snaps the swing stays below 90° and the thread stays tight.
 */
export class SlackFlight {
  private readonly c: Coefficients;

  constructor(
    public x: number,
    public y: number,
    stringLength: number,
    bob: Bob,
    public vx = 0,
    public vy = 0,
    withLosses = true,
    private gravityValue = G,
  ) {
    this.c = coefficients(stringLength, bob, gravityValue, withLosses);
  }

  /** True when the ball is as far from the suspension point as the thread allows. */
  get tight(): boolean {
    return Math.hypot(this.x, this.y) >= this.c.d;
  }

  private accel(vx: number, vy: number): [number, number] {
    const k = this.c.ballDrag * Math.hypot(vx, vy);
    return [-k * vx, -this.gravityValue - k * vy];
  }

  /** Fly for dt seconds in Runge–Kutta steps of at most 1 ms; stop early when the thread gets tight. Returns the time flown. */
  step(dt: number): number {
    if (!(dt > 0)) return 0;
    const count = Math.ceil(dt / MAX_SUBSTEP);
    const h = dt / count;
    for (let i = 0; i < count; i += 1) {
      const { x, y, vx, vy } = this;
      const [a1x, a1y] = this.accel(vx, vy);
      const [a2x, a2y] = this.accel(vx + (h / 2) * a1x, vy + (h / 2) * a1y);
      const [a3x, a3y] = this.accel(vx + (h / 2) * a2x, vy + (h / 2) * a2y);
      const [a4x, a4y] = this.accel(vx + h * a3x, vy + h * a3y);
      this.x = x + h * vx + ((h * h) / 6) * (a1x + a2x + a3x);
      this.y = y + h * vy + ((h * h) / 6) * (a1y + a2y + a3y);
      this.vx = vx + (h / 6) * (a1x + 2 * a2x + 2 * a3x + a4x);
      this.vy = vy + (h / 6) * (a1y + 2 * a2y + 2 * a3y + a4y);
      if (this.tight) return (i + 1) * h;
    }
    return dt;
  }

  /** Speed of the ball away from the suspension point, m/s (positive when the thread is being pulled). */
  get outwardSpeed(): number {
    const r = Math.hypot(this.x, this.y);
    return r > 0 ? (this.x * this.vx + this.y * this.vy) / r : 0;
  }

  /**
   * The thread snaps tight. It barely stretches, so the swing starts as if the ball lost its speed along the thread at once
   * (the short spring-back of the thread is ThreadSpring below and does not change the swing). The pull of the
   * thread goes through the suspension point, so the angular momentum about it stays: m (x·vy − y·vx) = I ω.
   * Returns the angle from the vertical and the angular speed of the pendulum that starts now.
   */
  snap(): { theta: number; omega: number } {
    const theta = Math.atan2(this.x, -this.y);
    const r2 = this.x * this.x + this.y * this.y;
    const omega = r2 > 0 ? ((this.x * this.vy - this.y * this.vx) / r2) * this.c.inertiaShare : 0;
    return { theta, omega };
  }
}

/**
 * A real thread is not perfectly stiff (report #34): when a slack thread snaps tight, it stretches a little and springs
 * back a few times within a fraction of a second, instead of stopping dead. The stretch s (metres) is a damped
 * oscillation s'' + 2ζω s' + ω² s = 0 with s(0) = 0 and s'(0) = the ball's speed along the thread at the snap.
 * The numbers are those of a school pendulum thread with a 10–110 g ball: about 14 Hz, damped to a few per cent in
 * 0.2 s, about a centimetre for a ball that falls 5 cm. The swing itself (angle and period) is not changed by it:
 * the stretch is far shorter than one swing, and a still pendulum hangs at its full length as before.
 */
export class ThreadSpring {
  static readonly FREQUENCY = 14; // Hz, the bounce of the ball on the thread
  static readonly DAMPING = 0.18; // share of the critical damping
  static readonly MAX_SPEED = 2.5; // m/s, a harder jerk is cut to this (at most about 2,5 cm of stretch)
  private readonly omega = 2 * Math.PI * ThreadSpring.FREQUENCY;
  private readonly speed: number;
  time = 0;

  constructor(outwardSpeed: number) {
    this.speed = Math.max(0, Math.min(ThreadSpring.MAX_SPEED, outwardSpeed));
  }

  /** Stretch of the thread now, m (negative for a moment means the ball springs back up and the thread is loose). */
  get stretch(): number {
    const zeta = ThreadSpring.DAMPING;
    const damped = this.omega * Math.sqrt(1 - zeta * zeta);
    return (this.speed / damped) * Math.exp(-zeta * this.omega * this.time) * Math.sin(damped * this.time);
  }

  /** True when the bounce has died down below a tenth of a millimetre. */
  get settled(): boolean {
    return (this.speed / this.omega) * Math.exp(-ThreadSpring.DAMPING * this.omega * this.time) < 1e-4;
  }

  step(dt: number): void {
    if (dt > 0) this.time += dt;
  }
}
