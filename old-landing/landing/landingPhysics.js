/*
This file is the small pendulum model of the landing page demo (kept from the first landing page).
The lab itself uses src/lab/physics.ts, which also knows the ball size and air drag.
Edit this file only when the landing demo needs another behaviour.
Do not copy this file. Use src/lab/physics.ts for new physics code.
*/

// SI units: metres, seconds, radians. Energy is joules per kilogram.
let MAX_STEP = 1 / 240;

function finite(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(name + ' must be a finite number');
  }
  return value;
}

function positive(value, name) {
  finite(value, name);
  if (value <= 0) throw new RangeError(name + ' must be positive');
  return value;
}

function parameters(length, gravity) {
  positive(length, 'length');
  positive(gravity, 'gravity');
  if (!Number.isFinite(gravity / length) || gravity / length === 0) {
    throw new RangeError('gravity / length must be representable');
  }
}

function clamp(value, min, max) {
  finite(value, 'value');
  finite(min, 'min');
  finite(max, 'max');
  if (min > max) throw new RangeError('min must not exceed max');
  return Math.max(min, Math.min(max, value));
}

function smallAnglePeriod(length, gravity = 9.81) {
  parameters(length, gravity);
  return 2 * Math.PI * Math.sqrt(length / gravity);
}

// T = 4 sqrt(L/g) K(sin(|amplitude|/2)) = 2 pi sqrt(L/g) / AGM(1, cos(A/2)).
// At the unstable upright equilibrium A = pi, the limiting period is infinite.
function period(length, amplitude = 0, gravity = 9.81) {
  parameters(length, gravity);
  finite(amplitude, 'amplitude');
  let magnitude = Math.abs(amplitude);
  if (magnitude > Math.PI) {
    throw new RangeError('oscillation amplitude must be between -pi and pi');
  }
  if (magnitude === Math.PI) return Infinity;
  let arithmetic = 1;
  let geometric = Math.cos(magnitude / 2);
  for (let i = 0; i < 32; i += 1) {
    let nextArithmetic = (arithmetic + geometric) / 2;
    let nextGeometric = Math.sqrt(arithmetic * geometric);
    arithmetic = nextArithmetic;
    geometric = nextGeometric;
    if (Math.abs(arithmetic - geometric) <= 4 * Number.EPSILON * arithmetic) break;
  }
  return smallAnglePeriod(length, gravity) / arithmetic;
}

// The demo does not print a ready g: it finds g from the length and the period it measured, g = 4 pi^2 l / T^2 (#51).
function gFromPeriod(length, periodSeconds) {
  positive(length, 'length');
  positive(periodSeconds, 'period');
  return 4 * Math.PI * Math.PI * length / (periodSeconds * periodSeconds);
}

class Pendulum {
  constructor({ length = 0.8, amplitude = 20 * Math.PI / 180, gravity = 9.81, damping = 0 } = {}) {
    finite(damping, 'damping');
    if (damping < 0) throw new RangeError('damping must be nonnegative');
    this.damping = damping;
    this.length = length;
    this.gravity = gravity;
    this._amplitude = amplitude;
    this.reset();
  }

  // Omitted settings retain the last configured values. Reset restarts the clock.
  reset({ length = this.length, amplitude = this._amplitude, gravity = this.gravity } = {}) {
    parameters(length, gravity);
    finite(amplitude, 'amplitude');
    this.length = length;
    this.gravity = gravity;
    this._amplitude = amplitude;
    this.theta = amplitude;
    this.omega = 0;
    this.time = 0;
    return this;
  }

  // Set an instantaneous state without changing the configured reset amplitude or clock.
  setState(theta, omega = 0) {
    finite(theta, 'theta');
    finite(omega, 'omega');
    this.theta = theta;
    this.omega = omega;
    return this;
  }

  step(dt) {
    finite(dt, 'dt');
    if (dt < 0) throw new RangeError('dt must be nonnegative');
    parameters(this.length, this.gravity);
    finite(this.damping, 'damping');
    if (this.damping < 0) throw new RangeError('damping must be nonnegative');
    finite(this.theta, 'theta');
    finite(this.omega, 'omega');
    finite(this.time, 'time');
    if (dt === 0) return this;
    if (!Number.isFinite(this.time + dt)) throw new RangeError('time would overflow');

    let ratio = this.gravity / this.length;
    // Further refine for short pendulums or strong damping to resolve both time scales.
    let limit = Math.min(MAX_STEP, 0.05 / Math.sqrt(ratio));
    if (this.damping > 0) limit = Math.min(limit, 0.05 / this.damping);
    let count = Math.ceil(dt / limit);
    if (!Number.isSafeInteger(count)) throw new RangeError('dt requires too many integration steps');
    let h = dt / count;
    let theta = this.theta;
    let omega = this.omega;
    let damping = this.damping;

    for (let i = 0; i < count; i += 1) {
      let k1theta = omega;
      let k1omega = -ratio * Math.sin(theta) - damping * omega;
      let k2theta = omega + h * k1omega / 2;
      let k2omega = -ratio * Math.sin(theta + h * k1theta / 2) - damping * k2theta;
      let k3theta = omega + h * k2omega / 2;
      let k3omega = -ratio * Math.sin(theta + h * k2theta / 2) - damping * k3theta;
      let k4theta = omega + h * k3omega;
      let k4omega = -ratio * Math.sin(theta + h * k3theta) - damping * k4theta;
      theta += h * (k1theta + 2 * k2theta + 2 * k3theta + k4theta) / 6;
      omega += h * (k1omega + 2 * k2omega + 2 * k3omega + k4omega) / 6;
    }
    if (!Number.isFinite(theta) || !Number.isFinite(omega)) {
      throw new RangeError('integration exceeded the numerical range');
    }
    this.theta = theta;
    this.omega = omega;
    this.time += dt;
    return this;
  }

  energy() {
    parameters(this.length, this.gravity);
    finite(this.theta, 'theta');
    finite(this.omega, 'omega');
    let speed = this.length * this.omega;
    let halfSin = Math.sin(this.theta / 2);
    return 0.5 * speed * speed + 2 * this.gravity * this.length * halfSin * halfSin;
  }
}


export { Pendulum, period, smallAnglePeriod, gFromPeriod, clamp };
