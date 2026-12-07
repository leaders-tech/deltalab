/*
This file is the physics of liquid in a vessel for the 3D lab tables (§ 2.2 and the ones to come). A vessel is a surface
of revolution (a vase, a jug, a measuring cylinder): its inner radius is a function of the height above the inner
bottom. The free surface of the liquid is a plane perpendicular to the effective gravity (level when the vessel is
still, tilted while it sloshes), so the liquid is everything inside the vessel below that plane. From this the file gives
the volume below a plane, the plane for a given volume, the centre of mass of the liquid, the outline of the surface,
the flow over the rim (the weir law Q = C·⅔·√(2g)·∫h^{3/2}dl over the part of the rim under the surface), the frequency
of sloshing, and the radius and the break-up of a falling stream (continuity Q = πr²v, Rayleigh–Plateau).
Everything is exact arithmetic (no random noise), in millimetres and cubic millimetres unless a function says
otherwise; the frame of a vessel has its origin on the axis at the inner bottom, the y axis along the axis.
Edit this file when the physics of liquids changes; update fluid.test.ts too.
Copy this file as a starting point for another liquid or another vessel shape.
*/

import { G, WATER } from "./physics";

export type Vec3 = { x: number; y: number; z: number };

/** The inside of a vessel: its inner depth (mm) and the inner radius (mm) at a height above the inner bottom. */
export type Interior = { height: number; radius: (y: number) => number };

/** The area of the part of a disc of radius r (centre at 0) where x ≤ x0. */
export function discArea(r: number, x0: number): number {
  if (r <= 0) return 0;
  if (x0 >= r) return Math.PI * r * r;
  if (x0 <= -r) return 0;
  return r * r * Math.acos(-x0 / r) + x0 * Math.sqrt(r * r - x0 * x0);
}

const SLICES = 160;
/** Below this the vessel is taken for upright and the exact table of its volumes is used. */
const UPRIGHT = 1e-3;
/** Between UPRIGHT and this the exact upright volume and the sliced one are mixed, so that the volume has no steps. */
const BLEND = 0.05;
const TABLE_STEP = 0.05; // mm

export class Basin {
  readonly height: number;
  readonly maxRadius: number;
  private readonly radii: Float64Array;
  private readonly mids: Float64Array;
  private readonly slice: number;
  private readonly table: Float64Array;

  constructor(private readonly interior: Interior) {
    this.height = interior.height;
    this.slice = this.height / SLICES;
    this.radii = new Float64Array(SLICES);
    this.mids = new Float64Array(SLICES);
    let widest = 0;
    for (let k = 0; k < SLICES; k += 1) {
      this.mids[k] = (k + 0.5) * this.slice;
      this.radii[k] = interior.radius(this.mids[k]);
      widest = Math.max(widest, this.radii[k]);
    }
    this.maxRadius = widest;
    // The exact volume below a level of an upright vessel: the sum of thin discs.
    const count = Math.round(this.height / TABLE_STEP);
    this.table = new Float64Array(count + 1);
    let previous = interior.radius(0) ** 2;
    for (let k = 1; k <= count; k += 1) {
      const current = interior.radius(Math.min(k * TABLE_STEP, this.height)) ** 2;
      this.table[k] = this.table[k - 1] + (Math.PI * (previous + current) * TABLE_STEP) / 2;
      previous = current;
    }
  }

  /** Everything the vessel holds up to the rim, mm³. */
  capacity(): number {
    return this.table[this.table.length - 1];
  }

  radiusAt(y: number): number {
    return this.interior.radius(Math.min(Math.max(y, 0), this.height));
  }

  /** Is the point inside the vessel (in the frame of the vessel)? */
  contains(p: Vec3): boolean {
    if (p.y < 0 || p.y > this.height) return false;
    return Math.hypot(p.x, p.z) <= this.radiusAt(p.y);
  }

  /** The volume (mm³) of an upright vessel filled to `depth` mm. */
  private uprightVolume(depth: number): number {
    const position = Math.min(Math.max(depth, 0), this.height) / TABLE_STEP;
    const k = Math.min(Math.floor(position), this.table.length - 2);
    return this.table[k] + (this.table[k + 1] - this.table[k]) * (position - k);
  }

  /** The volume (mm³) below the plane u·p = d, where u is the unit vector "up" in the frame of the vessel. */
  volumeBelow(u: Vec3, d: number): number {
    const s = Math.hypot(u.x, u.z);
    if (s < UPRIGHT) return u.y >= 0 ? this.uprightVolume(d / Math.max(u.y, 1e-9)) : this.capacity() - this.uprightVolume(d / u.y);
    const sliced = this.slicedVolume(u.y, s, d);
    if (s >= BLEND) return sliced;
    const upright = u.y >= 0 ? this.uprightVolume(d / u.y) : this.capacity() - this.uprightVolume(d / u.y);
    const w = (s - UPRIGHT) / (BLEND - UPRIGHT);
    return upright * (1 - w) + sliced * w;
  }

  private slicedVolume(uy: number, s: number, d: number): number {
    let sum = 0;
    for (let k = 0; k < SLICES; k += 1) sum += discArea(this.radii[k], (d - uy * this.mids[k]) / s);
    return sum * this.slice;
  }

  /** The offset d of the plane u·p = d below which lies `volume` mm³ (clamped to what the vessel holds). */
  planeFor(u: Vec3, volume: number): number {
    const reach = this.maxRadius + this.height;
    if (volume <= 0) return -reach;
    if (volume >= this.capacity()) return reach;
    let low = -reach;
    let high = reach;
    for (let i = 0; i < 34; i += 1) {
      const middle = (low + high) / 2;
      if (this.volumeBelow(u, middle) < volume) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  }

  /**
  The centre of mass (mm, frame of the vessel) of the liquid below the plane u·p = d. Each slice of the vessel is a disc
  cut by a straight line; the centre of such a segment lies −⅔·(r² − x0²)^{3/2} / A from the centre along the cut.
  */
  centroid(u: Vec3, d: number): Vec3 {
    const s = Math.hypot(u.x, u.z);
    let volume = 0;
    let along = 0;
    let height = 0;
    for (let k = 0; k < SLICES; k += 1) {
      const r = this.radii[k];
      const y = this.mids[k];
      let area: number;
      let x: number;
      if (s < UPRIGHT) {
        const below = u.y >= 0 ? y * u.y <= d : y * u.y <= d;
        area = below ? Math.PI * r * r : 0;
        x = 0;
      } else {
        const x0 = (d - u.y * y) / s;
        area = discArea(r, x0);
        x = area > 0 && Math.abs(x0) < r ? (-(2 / 3) * (r * r - x0 * x0) ** 1.5) / area : 0;
      }
      volume += area;
      along += area * x;
      height += area * y;
    }
    if (volume <= 0) return { x: 0, y: 0, z: 0 };
    const a = along / volume;
    const hx = s < UPRIGHT ? 0 : u.x / s;
    const hz = s < UPRIGHT ? 0 : u.z / s;
    return { x: hx * a, y: height / volume, z: hz * a };
  }

  /**
  The outline of the free surface: the points of the plane u·p = d that are inside the vessel, in the frame of the
  vessel, in order round the outline; empty when the plane does not meet the inside.
  */
  surface(u: Vec3, d: number, count = 72): Vec3[] {
    let centre: Vec3 | null = null;
    for (const fraction of [0.5, 0.3, 0.7, 0.15, 0.85, 0.02, 0.98]) {
      const y = this.height * fraction;
      const shift = d - u.y * y;
      const candidate = { x: u.x * shift, y: y + u.y * shift, z: u.z * shift };
      if (this.contains(candidate)) {
        centre = candidate;
        break;
      }
    }
    if (!centre) {
      // The plane may cut only a corner of the bottom or of the rim: look for an inside point on a coarse grid.
      let sx = 0;
      let sy = 0;
      let sz = 0;
      let n = 0;
      const { e1, e2 } = basisOf(u);
      const base = { x: u.x * d, y: u.y * d, z: u.z * d };
      const R = this.maxRadius;
      for (let a = -R; a <= R; a += R / 6) {
        for (let b = -R; b <= R; b += R / 6) {
          const p = { x: base.x + e1.x * a + e2.x * b, y: base.y + e1.y * a + e2.y * b, z: base.z + e1.z * a + e2.z * b };
          if (this.contains(p)) {
            sx += p.x;
            sy += p.y;
            sz += p.z;
            n += 1;
          }
        }
      }
      if (n === 0) return [];
      centre = { x: sx / n, y: sy / n, z: sz / n };
      if (!this.contains(centre)) return [];
    }
    const { e1, e2 } = basisOf(u);
    const reach = this.maxRadius + this.height;
    const points: Vec3[] = [];
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      const dx = e1.x * Math.cos(angle) + e2.x * Math.sin(angle);
      const dy = e1.y * Math.cos(angle) + e2.y * Math.sin(angle);
      const dz = e1.z * Math.cos(angle) + e2.z * Math.sin(angle);
      let inside = 0;
      let outside = reach;
      for (let t = 1; t <= reach; t += 1) {
        if (this.contains({ x: centre.x + dx * t, y: centre.y + dy * t, z: centre.z + dz * t })) inside = t;
        else {
          outside = t;
          break;
        }
      }
      for (let j = 0; j < 12; j += 1) {
        const middle = (inside + outside) / 2;
        if (this.contains({ x: centre.x + dx * middle, y: centre.y + dy * middle, z: centre.z + dz * middle })) inside = middle;
        else outside = middle;
      }
      points.push({ x: centre.x + dx * inside, y: centre.y + dy * inside, z: centre.z + dz * inside });
    }
    return points;
  }
}

/** Two unit vectors perpendicular to u and to each other. */
function basisOf(u: Vec3): { e1: Vec3; e2: Vec3 } {
  const helper = Math.abs(u.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  let e1 = { x: u.y * helper.z - u.z * helper.y, y: u.z * helper.x - u.x * helper.z, z: u.x * helper.y - u.y * helper.x };
  const length = Math.hypot(e1.x, e1.y, e1.z);
  e1 = { x: e1.x / length, y: e1.y / length, z: e1.z / length };
  const e2 = { x: u.y * e1.z - u.z * e1.y, y: u.z * e1.x - u.x * e1.z, z: u.x * e1.y - u.y * e1.x };
  return { e1, e2 };
}

/**
The rim of a vessel: the points where the liquid can run over, in the frame of the vessel (a ring of the rim and, for a
jug, the tip of the spout). The lowest of them (the smallest u·p) is where the water leaves a tilted vessel.
*/
export function lowestLip(lips: Vec3[], u: Vec3): { point: Vec3; level: number } {
  let best = lips[0];
  let level = u.x * best.x + u.y * best.y + u.z * best.z;
  for (const p of lips) {
    const value = u.x * p.x + u.y * p.y + u.z * p.z;
    if (value < level) {
      level = value;
      best = p;
    }
  }
  return { point: best, level };
}

/** A ring of `count` points at the height y and the radius r (the rim of a round vessel). */
export function ring(r: number, y: number, count = 72): Vec3[] {
  return Array.from({ length: count }, (_, i) => ({ x: r * Math.cos((i / count) * Math.PI * 2), y, z: r * Math.sin((i / count) * Math.PI * 2) }));
}

/** The water that stays in a tilted vessel is at most this much (mm³): the plane through the lowest point of the rim. */
export function volumeHeld(basin: Basin, lips: Vec3[], u: Vec3): number {
  return basin.volumeBelow(u, lowestLip(lips, u).level);
}

/** The discharge coefficient of a sharp rim (a thin-walled weir). */
export const WEIR = 0.62;

/**
The flow over the rim of a vessel: the rim is a closed loop of points (frame of the vessel, mm); where a piece of it
lies under the surface u·p = d by the head h, the water runs over it as over a sharp weir, dQ = C·⅔·√(2g)·h^{3/2}·dl.
Returns the flow (m³/s), where the water leaves (the flow-weighted middle of the wet part of the rim, mm), the mean head
(mm, flow-weighted) and the width of the wet part (mm). Nothing runs (rate 0) when the whole rim is above the surface.
*/
export function crest(lips: Vec3[], u: Vec3, d: number): { rate: number; point: Vec3; head: number; width: number } {
  let rate = 0;
  let width = 0;
  let head = 0;
  const point = { x: 0, y: 0, z: 0 };
  const n = lips.length;
  for (let i = 0; i < n; i += 1) {
    const a = lips[i];
    const b = lips[(i + 1) % n];
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
    const h = d - (u.x * m.x + u.y * m.y + u.z * m.z);
    if (h <= 0) continue;
    // Only the part of the piece across the flow counts: its length in the plane of the surface.
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const dot = dx * u.x + dy * u.y + dz * u.z;
    const length = Math.sqrt(Math.max(dx * dx + dy * dy + dz * dz - dot * dot, 0));
    const q = WEIR * (2 / 3) * Math.sqrt(2 * G) * (h * 1e-3) ** 1.5 * length * 1e-3;
    rate += q;
    width += length;
    head += q * h;
    point.x += q * m.x;
    point.y += q * m.y;
    point.z += q * m.z;
  }
  if (rate <= 0) return { rate: 0, point: lips[0], head: 0, width: 0 };
  return { rate, point: { x: point.x / rate, y: point.y / rate, z: point.z / rate }, head: head / rate, width };
}

/**
How fast the water leaves the rim, m/s: over a weir the layer gets thinner down to the critical depth ⅔h and runs at
√(g·⅔h). A thin layer dribbles off, a thick one is thrown further.
*/
export function crestSpeed(head: number): number {
  return head > 0 ? Math.sqrt(G * (2 / 3) * head * 1e-3) : 0;
}

/**
The angular frequency (rad/s) of the first sloshing mode of liquid of depth `depth` in a round vessel of radius `radius`
(both mm): ω² = (1.841·g/R)·tanh(1.841·h/R) (1.841 is the first zero of J1′). A narrow cylinder sloshes fast, a wide vase slowly.
*/
export function sloshFrequency(radius: number, depth: number): number {
  if (radius <= 0) return 0;
  const k = 1.841 / (radius * 1e-3);
  return Math.sqrt(G * k * Math.tanh(k * Math.max(depth, 0.5) * 1e-3));
}

/** The radius (m) of a round stream carrying `rate` m³/s at the speed `speed` m/s: Q = πr²v, it narrows as it falls. */
export function streamRadius(rate: number, speed: number): number {
  return rate > 0 && speed > 0 ? Math.sqrt(rate / (Math.PI * speed)) : 0;
}

/**
The time (s) after which a falling stream of radius r (m) breaks into drops (Rayleigh–Plateau instability): the time
scale is √(ρr³/σ); a real stream with the small shakes of a hand breaks after about 18 of them.
*/
export function breakupTime(radius: number): number {
  return 18 * Math.sqrt((WATER.density * radius ** 3) / WATER.tension);
}

/** A falling drop of water has about this volume, m³ (≈ 0.05 ml): a slow flow drips instead of running. */
export const DROP = 5e-8;
/** Below this flow (m³/s) the water leaves the rim drop by drop. */
export const DRIP_RATE = 4e-7;
