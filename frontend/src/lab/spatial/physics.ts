/*
This file is the physics of the v2 (spatial) pendulum: a ball on a thread that can swing in any direction, go slack
when thrown up, and wrap around the stand rod. SI units: metres, seconds.
The thread is inextensible, as in real life: the ball never gets farther from the suspension point than the thread
allows, and a slack thread that snaps tight stops the ball's outward motion instead of bouncing like a spring.
The ball obeys the same "physical truth" as the classic lab (coefficients() in ../physics.ts): gravity on a ball with
its own moment of inertia, air drag ½ρCAv² and a tiny loss in the suspension. The thread itself is massless; its
points only show where it goes (sagging when slack, bending around the rod).
Edit this file when the spatial model changes; every change needs physics.test.ts checks against the formulas.
Copy the pattern (fixed steps + constraints) for another thread or rope experiment.
*/

import * as THREE from "three";
import { coefficients, G, pivotToCentre, type Bob } from "../physics";

const STEP = 1 / 480; // s, fixed step: the motion does not depend on the frame rate
const ITERATIONS = 20; // constraint passes for the shape of the thread
const ROPE_RADIUS = 0.001; // m, half the thread thickness, for contacts
const ROPE_DAMPING = 0.995; // per step: a light thread in air stops wobbling quickly (it does not move the ball)
const TAUT = 1e-6; // m, the thread counts as tight when the ball is this close to its full length

// Stand geometry used for contacts (see ../equipment.ts): the rod axis is at x = 0, z = −0.3.
const ROD_Z = -0.3;
const ROD_RADIUS = 0.0065;
const ROD_BOTTOM = 0.022;
const ROD_TOP = 1.272;
const ARM_RADIUS = 0.0045;

export class SpatialPendulum {
  /** Points of the thread from the suspension point (0) to the centre of the ball (last). */
  readonly points: THREE.Vector3[];
  private previous: THREE.Vector3[];
  private accumulator = 0;
  private target: THREE.Vector3 | null = null;
  /** True while the thread touches the rod or the arm: then the thread, not the straight line, limits the ball. */
  private touching = false;
  readonly pivot: THREE.Vector3;
  /** Suspension point to the centre of the ball, m (thread + hook + radius). */
  readonly length: number;
  readonly radius: number;
  readonly segmentLength: number;
  // The ball's motion along the thread circle: tangential gravity and drag scaled by m·d²/I (a physical pendulum).
  private readonly inertiaFactor: number;
  private readonly dragTaut: number; // 1/m, tangential drag of the swinging ball
  private readonly dragFree: number; // 1/m, drag of a ball in free flight (slack thread)
  private readonly friction: number; // 1/s, the suspension loss
  held = false;
  time = 0;

  constructor(
    stringLength: number,
    readonly bob: Bob,
    height: number,
    readonly segments = 16,
    withLosses = true,
  ) {
    if (!(stringLength > 0) || !(height > 0) || segments < 2) throw new RangeError("Invalid pendulum dimensions");
    const c = coefficients(stringLength, bob, G, withLosses);
    this.length = pivotToCentre(stringLength, bob);
    this.radius = bob.diameter / 2;
    this.inertiaFactor = (c.gravity * c.d) / G; // = m d² / I
    this.dragTaut = c.drag / c.d;
    this.dragFree = this.dragTaut / this.inertiaFactor;
    this.friction = c.friction;
    this.pivot = new THREE.Vector3(0, height, 0);
    this.segmentLength = this.length / segments;
    this.points = Array.from({ length: segments + 1 }, (_, i) => this.pivot.clone().add(new THREE.Vector3(0, (-this.length * i) / segments, 0)));
    this.previous = this.points.map((p) => p.clone());
  }

  get ball(): THREE.Vector3 {
    return this.points[this.segments];
  }

  /** How far the ball is from the suspension point now, m (never more than `length`). */
  get distance(): number {
    return this.ball.distanceTo(this.pivot);
  }

  reset(): void {
    this.held = false;
    this.target = null;
    this.accumulator = 0;
    for (let i = 0; i <= this.segments; i += 1) {
      this.points[i].set(this.pivot.x, this.pivot.y - (this.length * i) / this.segments, this.pivot.z);
      this.previous[i].copy(this.points[i]);
    }
  }

  /** Move the ball by hand; limit reach and keep it above the tabletop. */
  hold(position: THREE.Vector3): THREE.Vector3 {
    this.held = true;
    const offset = position.clone().sub(this.pivot);
    if (offset.length() > this.length) offset.setLength(this.length);
    const target = this.pivot.clone().add(offset);
    target.y = Math.max(this.radius, Math.min(this.pivot.y + this.length * 0.8, target.y));
    this.target = target;
    return target.clone();
  }

  /** Let go of the ball, with a bounded starting velocity in metres per second. */
  release(velocity = new THREE.Vector3()): void {
    this.held = false;
    this.target = null;
    const v = velocity.clone().clampLength(0, 5);
    for (let i = 1; i <= this.segments; i += 1) this.previous[i].copy(this.points[i]).addScaledVector(v, (-STEP * i) / this.segments);
  }

  step(dt: number): void {
    if (!(dt > 0)) return;
    this.accumulator += Math.min(dt, 0.25);
    while (this.accumulator + 1e-12 >= STEP) {
      this.tick();
      this.accumulator -= STEP;
      this.time += STEP;
    }
  }

  /** The ball's acceleration from gravity, air drag and the suspension loss. */
  private ballAcceleration(velocity: THREE.Vector3): THREE.Vector3 {
    const gravity = new THREE.Vector3(0, -G, 0);
    const out = this.ball.clone().sub(this.pivot);
    const taut = !this.touching && out.length() >= this.length - 1e-4;
    if (!taut) {
      // Free flight: full gravity and the drag of a ball in air.
      return gravity.addScaledVector(velocity, -this.dragFree * velocity.length());
    }
    // On the thread circle: only the part along the circle accelerates the ball, and the ball's rotation takes
    // a share of it (m·d²/I). The part along the thread is taken by the thread tension (the constraint below).
    const n = out.normalize();
    const tangential = (v: THREE.Vector3) => v.clone().addScaledVector(n, -v.dot(n));
    const vt = tangential(velocity);
    return tangential(gravity)
      .multiplyScalar(this.inertiaFactor)
      .addScaledVector(vt, -this.dragTaut * vt.length() - this.friction);
  }

  private tick(): void {
    // 1. The ball: Verlet step with the real forces (or the hand holds it).
    const ball = this.ball;
    const previousBall = this.previous[this.segments];
    if (this.target) {
      previousBall.copy(this.target);
      ball.copy(this.target);
    } else {
      const velocity = ball.clone().sub(previousBall).divideScalar(STEP);
      const acceleration = this.ballAcceleration(velocity);
      previousBall.copy(ball);
      ball.add(velocity.multiplyScalar(STEP)).addScaledVector(acceleration, STEP * STEP);
    }
    // 2. The thread points: a light thread that sags under gravity and quickly calms down.
    for (let i = 1; i < this.segments; i += 1) {
      const p = this.points[i];
      const velocity = p.clone().sub(this.previous[i]).multiplyScalar(ROPE_DAMPING);
      this.previous[i].copy(p);
      p.add(velocity);
      p.y -= G * STEP * STEP;
    }
    // 3. Constraints: the thread never gets longer, nothing goes through the stand or the table.
    this.touching = false;
    for (let iteration = 0; iteration < ITERATIONS; iteration += 1) {
      this.points[0].copy(this.pivot);
      if (!this.target) {
        this.limitStraight();
        if (this.touching) this.limitAlongThread();
      }
      for (let i = 1; i <= this.segments; i += 1) {
        const a = this.points[i - 1];
        const b = this.points[i];
        const delta = b.clone().sub(a);
        const distance = delta.length();
        if (distance <= this.segmentLength) continue; // a thread only pulls, it can go slack
        const correction = delta.multiplyScalar((distance - this.segmentLength) / distance);
        if (i === 1) b.sub(correction);
        else if (i === this.segments)
          a.add(correction); // the massless thread follows the ball, not the other way
        else {
          a.addScaledVector(correction, 0.5);
          b.addScaledVector(correction, -0.5);
        }
      }
      for (let i = 1; i <= this.segments; i += 1) this.collide(this.points[i], i === this.segments ? this.radius : ROPE_RADIUS);
      this.collideSegmentsWithRod();
    }
    if (!this.target) this.limitStraight();
  }

  /** The ball cannot be farther from the suspension point than the thread length (straight line). */
  private limitStraight(): void {
    const out = this.ball.clone().sub(this.pivot);
    const distance = out.length();
    if (distance > this.length + TAUT) this.ball.copy(this.pivot).addScaledVector(out, this.length / distance);
  }

  /** When the thread bends around the stand, the length along the thread is what limits the ball. */
  private limitAlongThread(): void {
    let path = 0;
    for (let i = 1; i < this.segments; i += 1) path += this.points[i].distanceTo(this.points[i - 1]);
    const free = this.length - path; // what is left for the last piece of thread
    const last = this.points[this.segments - 1];
    const out = this.ball.clone().sub(last);
    const distance = out.length();
    if (free > 0 && distance > free + TAUT) this.ball.copy(last).addScaledVector(out, free / distance);
  }

  private collide(p: THREE.Vector3, radius: number): void {
    p.y = Math.max(radius, p.y);
    // Stand rod: vertical, 13 mm thick, from the foot to the top.
    if (p.y >= ROD_BOTTOM && p.y <= ROD_TOP) {
      const dx = p.x;
      const dz = p.z - ROD_Z;
      const distance = Math.hypot(dx, dz);
      const limit = ROD_RADIUS + radius;
      if (distance < limit) {
        if (radius === ROPE_RADIUS) this.touching = true;
        const inv = distance > 1e-9 ? 1 / distance : 0;
        p.x = distance > 1e-9 ? dx * inv * limit : limit;
        p.z = ROD_Z + dz * inv * limit;
      }
    }
    // Horizontal support arm, from the rod to the suspension point.
    const armY = this.pivot.y + 0.0075;
    if (p.z >= ROD_Z && p.z <= 0 && p.distanceToSquared(this.pivot) > 0.025 ** 2) {
      const dy = p.y - armY;
      const distance = Math.hypot(p.x, dy);
      const limit = ARM_RADIUS + radius;
      if (distance < limit) {
        if (radius === ROPE_RADIUS) this.touching = true;
        const inv = distance > 1e-9 ? 1 / distance : 0;
        p.x = distance > 1e-9 ? p.x * inv * limit : limit;
        p.y = armY + dy * inv * limit;
      }
    }
  }

  /** A thin rod can lie between two thread points: push the closest point of each piece out of the rod too. */
  private collideSegmentsWithRod(): void {
    for (let i = 1; i <= this.segments; i += 1) {
      const a = this.points[i - 1];
      const b = this.points[i];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const denom = dx * dx + dz * dz;
      const u = denom > 1e-12 ? THREE.MathUtils.clamp(-(a.x * dx + (a.z - ROD_Z) * dz) / denom, 0, 1) : 0;
      const y = a.y + (b.y - a.y) * u;
      if (y < ROD_BOTTOM || y > ROD_TOP) continue;
      const x = a.x + dx * u;
      const z = a.z - ROD_Z + dz * u;
      const d = Math.hypot(x, z);
      const limit = ROD_RADIUS + ROPE_RADIUS;
      if (d >= limit) continue;
      this.touching = true;
      const nx = d > 1e-9 ? x / d : denom > 1e-12 ? -dz / Math.sqrt(denom) : 1;
      const nz = d > 1e-9 ? z / d : denom > 1e-12 ? dx / Math.sqrt(denom) : 0;
      // The suspension point stays; the ball moves only when the hand does not hold it.
      const ca = i === 1 ? 0 : 1 - u;
      const cb = this.held && i === this.segments ? 0 : u;
      const weight = ca * ca + cb * cb;
      if (weight > 1e-9) {
        const push = (limit - d) / weight;
        a.x += nx * push * ca;
        a.z += nz * push * ca;
        b.x += nx * push * cb;
        b.z += nz * push * cb;
      }
    }
  }
}
