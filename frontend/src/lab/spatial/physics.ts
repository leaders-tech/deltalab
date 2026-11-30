/* Spatial rope physics in metres and seconds. Edit for contact or integration changes; copy for another rope experiment. */
import * as THREE from "three";
import { G } from "../physics";

const STEP = 1 / 240;
const ITERATIONS = 20;
const ROPE_RADIUS = 0.001;

/** A light rope represented by distance-constrained particles. Constraints only pull, allowing slack. */
export class SpatialPendulum {
  readonly points: THREE.Vector3[];
  private previous: THREE.Vector3[];
  private accumulator = 0;
  private target: THREE.Vector3 | null = null;
  readonly pivot: THREE.Vector3;
  readonly segmentLength: number;
  held = false;
  time = 0;

  constructor(
    readonly length: number,
    readonly radius: number,
    height: number,
    readonly segments = 16,
  ) {
    if (!(length > 0) || !(radius > 0) || segments < 2) throw new RangeError("Invalid pendulum dimensions");
    this.pivot = new THREE.Vector3(0, height, 0);
    this.segmentLength = length / segments;
    this.points = Array.from({ length: segments + 1 }, (_, i) => this.pivot.clone().add(new THREE.Vector3(0, (-length * i) / segments, 0)));
    this.previous = this.points.map((p) => p.clone());
  }

  get bob(): THREE.Vector3 {
    return this.points[this.segments];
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

  /** Release with a bounded velocity in metres per second. */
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

  private tick(): void {
    for (let i = 1; i <= this.segments; i += 1) {
      const p = this.points[i];
      const velocity = p.clone().sub(this.previous[i]).multiplyScalar(0.99998);
      this.previous[i].copy(p);
      p.add(velocity);
      p.y -= G * STEP * STEP;
    }
    for (let iteration = 0; iteration < ITERATIONS; iteration += 1) {
      this.points[0].copy(this.pivot);
      if (this.target) this.bob.copy(this.target);
      for (let i = 1; i <= this.segments; i += 1) {
        const a = this.points[i - 1],
          b = this.points[i];
        const delta = b.clone().sub(a);
        const distance = delta.length();
        if (distance > this.segmentLength) {
          const correction = delta.multiplyScalar((distance - this.segmentLength) / distance);
          if (i === 1) b.sub(correction);
          else {
            const wa = 1,
              wb = i === this.segments ? (this.held ? 0 : 0.02) : 1;
            a.addScaledVector(correction, wa / (wa + wb));
            b.addScaledVector(correction, -wb / (wa + wb));
          }
        }
      }
      for (let i = 1; i <= this.segments; i += 1) this.collide(this.points[i], i === this.segments ? this.radius : ROPE_RADIUS);
      // A thin rod can lie between adjacent nodes. Project the closest point on each segment too.
      for (let i = 1; i <= this.segments; i += 1) {
        const a = this.points[i - 1],
          b = this.points[i];
        const dx = b.x - a.x,
          dz = b.z - a.z;
        const denom = dx * dx + dz * dz;
        const u = denom > 1e-12 ? THREE.MathUtils.clamp(-(a.x * dx + (a.z + 0.3) * dz) / denom, 0, 1) : 0;
        const y = a.y + (b.y - a.y) * u;
        if (y < 0.022 || y > 1.272) continue;
        const x = a.x + dx * u,
          z = a.z + 0.3 + dz * u,
          d = Math.hypot(x, z);
        const limit = 0.0065 + ROPE_RADIUS;
        if (d >= limit) continue;
        const nx = d > 1e-9 ? x / d : denom > 1e-12 ? -dz / Math.sqrt(denom) : 1;
        const nz = d > 1e-9 ? z / d : denom > 1e-12 ? dx / Math.sqrt(denom) : 0;
        const ca = i === 1 ? 0 : 1 - u,
          cb = this.held && i === this.segments ? 0 : u;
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

  private collide(p: THREE.Vector3, radius: number): void {
    p.y = Math.max(radius, p.y);
    // Stand rod: axis (0, y, -0.3), 13 mm diameter, including the foot height.
    if (p.y >= 0.022 && p.y <= 1.272) {
      const dx = p.x,
        dz = p.z + 0.3,
        distance = Math.hypot(dx, dz),
        limit = 0.0065 + radius;
      if (distance < limit) {
        const inv = distance > 1e-9 ? 1 / distance : 0;
        p.x = distance > 1e-9 ? dx * inv * limit : limit;
        p.z = -0.3 + dz * inv * limit;
      }
    }
    // Horizontal support arm, from rod to the pivot.
    const armY = this.pivot.y + 0.0075;
    if (p.z >= -0.3 && p.z <= 0 && p.distanceToSquared(this.pivot) > 0.025 ** 2) {
      const dy = p.y - armY,
        distance = Math.hypot(p.x, dy),
        limit = 0.0045 + radius;
      if (distance < limit) {
        const inv = distance > 1e-9 ? 1 / distance : 0;
        p.x = distance > 1e-9 ? p.x * inv * limit : limit;
        p.y = armY + dy * inv * limit;
      }
    }
  }
}
