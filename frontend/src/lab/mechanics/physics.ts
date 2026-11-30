/* One-dimensional mechanics in SI units. Edit when the force model changes; copy for related experiments. */

export const STANDARD_GRAVITY = 9.81;
export const FIXED_STEP = 1 / 240;

export type MotionState = { position: number; velocity: number; time: number };
export type Spring = { stiffness: number; restPosition: number; damping: number };
export type MotionConfig = {
  mass: number;
  /** Incline angle in radians; positive motion points uphill. */
  angle: number;
  staticFriction: number;
  kineticFriction: number;
  gravity?: number;
  /** Linear and quadratic drag coefficients in SI units. */
  airDrag?: number;
  quadraticDrag?: number;
  appliedForce?: number;
  /** Optional hard stops along the path, in metres. Impacts stop without bouncing. */
  minPosition?: number;
  maxPosition?: number;
  spring?: Spring;
};

function finite(value: number): boolean { return Number.isFinite(value); }
function checkConfig(c: MotionConfig): void {
  const values = [c.mass, c.angle, c.staticFriction, c.kineticFriction, c.gravity ?? STANDARD_GRAVITY,
    c.airDrag ?? 0, c.quadraticDrag ?? 0, c.appliedForce ?? 0];
  if ((c.minPosition !== undefined && !finite(c.minPosition)) || (c.maxPosition !== undefined && !finite(c.maxPosition)) ||
      (c.minPosition !== undefined && c.maxPosition !== undefined && c.minPosition >= c.maxPosition) ||
      values.some((v) => !finite(v)) || c.mass <= 0 || c.staticFriction < 0 || c.kineticFriction < 0 ||
      (c.gravity ?? STANDARD_GRAVITY) < 0 || (c.airDrag ?? 0) < 0 || (c.quadraticDrag ?? 0) < 0 ||
      Math.abs(c.angle) > Math.PI / 2 || (c.spring &&
      (![c.spring.stiffness, c.spring.restPosition, c.spring.damping].every(finite) || c.spring.stiffness < 0 || c.spring.damping < 0))) {
    throw new RangeError("Invalid mechanics parameters");
  }
}

/** Force before friction, including a linear spring, viscous and quadratic air drag. */
export function drivingForce(c: MotionConfig, position: number, velocity: number): number {
  const spring = c.spring;
  return (c.appliedForce ?? 0) - c.mass * (c.gravity ?? STANDARD_GRAVITY) * Math.sin(c.angle)
    - (c.airDrag ?? 0) * velocity - (c.quadraticDrag ?? 0) * velocity * Math.abs(velocity)
    - (spring ? spring.stiffness * (position - spring.restPosition) + spring.damping * velocity : 0);
}

/** Coulomb friction can hold the body at rest; kinetic friction opposes sliding. */
export function frictionForce(c: MotionConfig, force: number, velocity: number): number {
  const normal = c.mass * (c.gravity ?? STANDARD_GRAVITY) * Math.cos(c.angle);
  if (Math.abs(velocity) < 1e-10 && Math.abs(force) <= c.staticFriction * normal) return -force;
  return -c.kineticFriction * normal * Math.sign(Math.abs(velocity) < 1e-10 ? force : velocity);
}

/** Fixed-step, semi-implicit integration. The surface is infinite and has no collision or rolling model. */
export class MechanicsMotion {
  state: MotionState;
  private accumulator = 0;
  constructor(readonly config: MotionConfig, initial: Partial<MotionState> = {}) {
    checkConfig(config);
    this.state = { position: initial.position ?? 0, velocity: initial.velocity ?? 0, time: initial.time ?? 0 };
    if (!Object.values(this.state).every(finite)) throw new RangeError("Invalid motion state");
  }
  reset(initial: Partial<MotionState> = {}): void {
    const next = { position: initial.position ?? 0, velocity: initial.velocity ?? 0, time: initial.time ?? 0 };
    if (!Object.values(next).every(finite)) throw new RangeError("Invalid motion state");
    this.state = next;
    this.accumulator = 0;
  }
  step(dt: number): void {
    if (!finite(dt) || dt < 0) throw new RangeError("Invalid time step");
    this.accumulator += dt;
    while (this.accumulator + 1e-12 >= FIXED_STEP) {
      this.tick();
      this.accumulator -= FIXED_STEP;
    }
  }
  private tick(): void {
    const c = this.config, s = this.state;
    const force = drivingForce(c, s.position, s.velocity);
    const friction = frictionForce(c, force, s.velocity);
    let velocity = s.velocity + (force + friction) / c.mass * FIXED_STEP;
    // Stop at a friction-induced zero crossing instead of numerically bouncing.
    if (s.velocity !== 0 && Math.sign(velocity) !== Math.sign(s.velocity)) {
      const normal = c.mass * (c.gravity ?? STANDARD_GRAVITY) * Math.cos(c.angle);
      if (Math.abs(drivingForce(c, s.position, 0)) <= c.staticFriction * normal) velocity = 0;
    }
    s.position += velocity * FIXED_STEP;
    if (c.minPosition !== undefined && s.position < c.minPosition) { s.position = c.minPosition; velocity = Math.max(0, velocity); }
    if (c.maxPosition !== undefined && s.position > c.maxPosition) { s.position = c.maxPosition; velocity = Math.min(0, velocity); }
    s.velocity = velocity;
    s.time += FIXED_STEP;
  }
}

/** Ideal massless string and frictionless pulley; positive acceleration lowers mass2. */
export function pulleyAcceleration(mass1: number, mass2: number, gravity = STANDARD_GRAVITY): number {
  if (![mass1, mass2, gravity].every(finite) || mass1 <= 0 || mass2 <= 0 || gravity < 0) throw new RangeError("Invalid pulley parameters");
  return (mass2 - mass1) * gravity / (mass1 + mass2);
}

/** Signed torque about a fixed pivot. Angles are between the arm and the force. */
export function leverTorque(force: number, arm: number, angle = Math.PI / 2): number {
  if (![force, arm, angle].every(finite) || arm < 0) throw new RangeError("Invalid lever parameters");
  return force * arm * Math.sin(angle);
}

/** Vertical spring, positive extension downwards; a lumped load, no coils or stops. */
export class SpringLoad extends MechanicsMotion {
  constructor(mass: number, stiffness: number, damping = 0, initial: Partial<MotionState> = {}) {
    super({ mass, angle: -Math.PI / 2, staticFriction: 0, kineticFriction: 0,
      spring: { stiffness, restPosition: 0, damping } }, initial);
  }
}

export type PulleyConfig = { mass1: number; mass2: number; radius: number; inertia: number; damping: number; gravity?: number };
/** Taut, massless string over a fixed pulley. Positive position lowers mass2. */
export class PulleyMotion {
  state: MotionState;
  private accumulator = 0;
  constructor(readonly config: PulleyConfig, initial: Partial<MotionState> = {}) {
    const { mass1, mass2, radius, inertia, damping, gravity = STANDARD_GRAVITY } = config;
    if (![mass1, mass2, radius, inertia, damping, gravity].every(finite) || mass1 <= 0 || mass2 <= 0 || radius <= 0 || inertia < 0 || damping < 0 || gravity < 0) throw new RangeError("Invalid pulley parameters");
    this.state = { position: initial.position ?? 0, velocity: initial.velocity ?? 0, time: initial.time ?? 0 };
    if (!Object.values(this.state).every(finite)) throw new RangeError("Invalid motion state");
  }
  step(dt: number): void {
    if (!finite(dt) || dt < 0) throw new RangeError("Invalid time step");
    this.accumulator += dt;
    const c = this.config, s = this.state;
    while (this.accumulator + 1e-12 >= FIXED_STEP) {
      const acceleration = ((c.mass2 - c.mass1) * (c.gravity ?? STANDARD_GRAVITY) - c.damping * s.velocity) / (c.mass1 + c.mass2 + c.inertia / c.radius ** 2);
      s.velocity += acceleration * FIXED_STEP;
      s.position += s.velocity * FIXED_STEP;
      s.time += FIXED_STEP;
      this.accumulator -= FIXED_STEP;
    }
  }
}

export type LeverConfig = { mass1: number; mass2: number; arm1: number; arm2: number; inertia: number; damping: number; gravity?: number };
/** A rigid massless beam with point masses about a fixed pivot. Angle is measured from horizontal. */
export class LeverMotion {
  state: MotionState;
  private accumulator = 0;
  constructor(readonly config: LeverConfig, initial: Partial<MotionState> = {}) {
    const { mass1, mass2, arm1, arm2, inertia, damping, gravity = STANDARD_GRAVITY } = config;
    if (![mass1, mass2, arm1, arm2, inertia, damping, gravity].every(finite) || mass1 < 0 || mass2 < 0 || arm1 < 0 || arm2 < 0 || inertia < 0 || damping < 0 || gravity < 0 || inertia + mass1 * arm1 ** 2 + mass2 * arm2 ** 2 <= 0) throw new RangeError("Invalid lever parameters");
    this.state = { position: initial.position ?? 0, velocity: initial.velocity ?? 0, time: initial.time ?? 0 };
    if (!Object.values(this.state).every(finite)) throw new RangeError("Invalid motion state");
  }
  step(dt: number): void {
    if (!finite(dt) || dt < 0) throw new RangeError("Invalid time step");
    this.accumulator += dt;
    const c = this.config, s = this.state;
    while (this.accumulator + 1e-12 >= FIXED_STEP) {
      const torque = (c.mass1 * c.arm1 - c.mass2 * c.arm2) * (c.gravity ?? STANDARD_GRAVITY) * Math.cos(s.position) - c.damping * s.velocity;
      s.velocity += torque / (c.inertia + c.mass1 * c.arm1 ** 2 + c.mass2 * c.arm2 ** 2) * FIXED_STEP;
      s.position += s.velocity * FIXED_STEP;
      s.time += FIXED_STEP;
      this.accumulator -= FIXED_STEP;
    }
  }
}

/** Tension in a massless, taut, directly pulled string; a slack/disconnected string cannot push. */
export function pullStringTension(appliedPull: number, connected: boolean): number {
  if (!finite(appliedPull)) throw new RangeError("Invalid pull");
  return connected ? Math.max(0, appliedPull) : 0;
}

export type PulleySystemConfig = { counterweight: number; load: number; ratio: 1 | 2; radius: number; inertia: number; damping: number; gravity?: number };
/** Ideal fixed (ratio 1) or single movable pulley (ratio 2), with a taut massless rope. */
export class PulleySystem {
  state: MotionState;
  private accumulator = 0;
  constructor(readonly config: PulleySystemConfig, initial: Partial<MotionState> = {}) {
    const { counterweight, load, ratio, radius, inertia, damping, gravity = STANDARD_GRAVITY } = config;
    if (![counterweight, load, radius, inertia, damping, gravity].every(finite) || counterweight <= 0 || load <= 0 || (ratio !== 1 && ratio !== 2) || radius <= 0 || inertia < 0 || damping < 0 || gravity < 0) throw new RangeError("Invalid pulley system parameters");
    this.state = { position: initial.position ?? 0, velocity: initial.velocity ?? 0, time: initial.time ?? 0 };
    if (!Object.values(this.state).every(finite)) throw new RangeError("Invalid motion state");
  }
  /** Positive position lowers counterweight and raises load by position/ratio. */
  step(dt: number): void {
    if (!finite(dt) || dt < 0) throw new RangeError("Invalid time step");
    this.accumulator += dt;
    const c = this.config, s = this.state;
    while (this.accumulator + 1e-12 >= FIXED_STEP) {
      const effectiveMass = c.counterweight + c.load / c.ratio ** 2 + c.inertia / c.radius ** 2;
      const force = (c.counterweight - c.load / c.ratio) * (c.gravity ?? STANDARD_GRAVITY) - c.damping * s.velocity;
      s.velocity += force / effectiveMass * FIXED_STEP;
      s.position += s.velocity * FIXED_STEP;
      s.time += FIXED_STEP;
      this.accumulator -= FIXED_STEP;
    }
  }
}

export type CartConfig = { mass: number; wheelInertia: number; wheelRadius: number; wheels: number; angle: number; rollingResistance: number; drag: number; appliedForce: number; trackLength: number; gravity?: number };
/** Cart with identical wheels rolling without slipping on a straight finite track. */
export class CartMotion {
  state: MotionState;
  private accumulator = 0;
  constructor(readonly config: CartConfig, initial: Partial<MotionState> = {}) {
    const c = config;
    if (![c.mass, c.wheelInertia, c.wheelRadius, c.wheels, c.angle, c.rollingResistance, c.drag, c.appliedForce, c.trackLength, c.gravity ?? STANDARD_GRAVITY].every(finite) || c.mass <= 0 || c.wheelInertia < 0 || c.wheelRadius <= 0 || !Number.isInteger(c.wheels) || c.wheels < 1 || Math.abs(c.angle) > Math.PI / 2 || c.rollingResistance < 0 || c.drag < 0 || c.trackLength <= 0 || (c.gravity ?? STANDARD_GRAVITY) < 0) throw new RangeError("Invalid cart parameters");
    this.state = { position: initial.position ?? 0, velocity: initial.velocity ?? 0, time: initial.time ?? 0 };
    if (!Object.values(this.state).every(finite) || Math.abs(this.state.position) > c.trackLength / 2) throw new RangeError("Invalid cart state");
  }
  step(dt: number): void {
    if (!finite(dt) || dt < 0) throw new RangeError("Invalid time step");
    this.accumulator += dt;
    const c = this.config, s = this.state;
    const g = c.gravity ?? STANDARD_GRAVITY;
    const effectiveMass = c.mass + c.wheels * c.wheelInertia / c.wheelRadius ** 2;
    while (this.accumulator + 1e-12 >= FIXED_STEP) {
      const driving = c.appliedForce - c.mass * g * Math.sin(c.angle) - c.drag * s.velocity;
      const resistance = c.rollingResistance * c.mass * g * Math.cos(c.angle);
      let friction = 0;
      if (Math.abs(s.velocity) < 1e-10 && Math.abs(driving) <= resistance) friction = -driving;
      else friction = -resistance * Math.sign(Math.abs(s.velocity) < 1e-10 ? driving : s.velocity);
      let velocity = s.velocity + (driving + friction) / effectiveMass * FIXED_STEP;
      if (s.velocity !== 0 && Math.sign(velocity) !== Math.sign(s.velocity) && Math.abs(driving) <= resistance) velocity = 0;
      s.position += velocity * FIXED_STEP;
      if (s.position < -c.trackLength / 2) { s.position = -c.trackLength / 2; velocity = Math.max(0, velocity); }
      if (s.position > c.trackLength / 2) { s.position = c.trackLength / 2; velocity = Math.min(0, velocity); }
      s.velocity = velocity; s.time += FIXED_STEP; this.accumulator -= FIXED_STEP;
    }
  }
}

/** Vertical elastic cord with a point load. It pulls only while stretched, and cannot push. */
export class RubberLoad {
  state: MotionState;
  private accumulator = 0;
  constructor(readonly mass: number, readonly stiffness: number, readonly damping = 0, initial: Partial<MotionState> = {}) {
    if (![mass, stiffness, damping].every(finite) || mass <= 0 || stiffness < 0 || damping < 0) throw new RangeError("Invalid rubber parameters");
    this.state = { position: initial.position ?? 0, velocity: initial.velocity ?? 0, time: initial.time ?? 0 };
    if (!Object.values(this.state).every(finite)) throw new RangeError("Invalid motion state");
  }
  /** Tension is zero when slack and never becomes a compressive force. */
  tension(): number {
    return this.state.position > 0 ? Math.max(0, this.stiffness * this.state.position + this.damping * this.state.velocity) : 0;
  }
  step(dt: number): void {
    if (!finite(dt) || dt < 0) throw new RangeError("Invalid time step");
    this.accumulator += dt;
    while (this.accumulator + 1e-12 >= FIXED_STEP) {
      this.state.velocity += (STANDARD_GRAVITY - this.tension() / this.mass) * FIXED_STEP;
      this.state.position += this.state.velocity * FIXED_STEP;
      this.state.time += FIXED_STEP;
      this.accumulator -= FIXED_STEP;
    }
  }
}

export type BallConfig = { mass: number; radius: number; angle: number; staticFriction: number; rollingResistance: number; drag: number; trackLength: number; gravity?: number };
/** Solid sphere on a straight track, rolling without slip. Sliding is not modeled. */
export class BallMotion extends CartMotion {
  constructor(c: BallConfig, initial: Partial<MotionState> = {}) {
    if (!finite(c.staticFriction) || c.staticFriction < 0 || Math.abs(c.angle) >= Math.PI / 2 || c.staticFriction + 1e-12 < 2 / 7 * Math.abs(Math.tan(c.angle))) throw new RangeError("Insufficient friction for rolling without slip");
    super({ mass: c.mass, wheelInertia: .4 * c.mass * c.radius ** 2, wheelRadius: c.radius, wheels: 1, angle: c.angle, rollingResistance: c.rollingResistance, drag: c.drag, appliedForce: 0, trackLength: c.trackLength, gravity: c.gravity }, initial);
  }
}
