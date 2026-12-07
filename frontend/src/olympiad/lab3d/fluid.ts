/*
This file is the physics of liquid in a vessel for the 3D lab tables (§ 2.2 and the ones to come). A vessel is a surface
of revolution (a vase, a jug, a measuring cylinder): its inner radius is a function of the height above the inner
bottom. For any tilt of the vessel the free surface of the liquid is a horizontal plane, so the liquid is everything
inside the vessel that lies below that plane. From this the file gives the volume below a plane, the plane for a given
volume, the outline of the free surface, and how much the vessel holds before it spills over its lowest point of the rim.
Everything is exact arithmetic (no random noise), in millimetres and cubic millimetres; the frame of a vessel has its
origin on the axis at the inner bottom, the y axis along the axis.
Edit this file when the physics of liquids changes; update fluid.test.ts too.
Copy this file as a starting point for another liquid or another vessel shape.
*/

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
export function ring(r: number, y: number, count = 36): Vec3[] {
  return Array.from({ length: count }, (_, i) => ({ x: r * Math.cos((i / count) * Math.PI * 2), y, z: r * Math.sin((i / count) * Math.PI * 2) }));
}

/** The water that stays in a tilted vessel is at most this much (mm³): the plane through the lowest point of the rim. */
export function volumeHeld(basin: Basin, lips: Vec3[], u: Vec3): number {
  return basin.volumeBelow(u, lowestLip(lips, u).level);
}

/**
How the water runs over the lip: what is above the plane through the lip runs out with the time constant `tau` seconds,
so a vessel tilted a little lets drops out and one tilted a lot a stream. Returns the volume left and the volume gone.
*/
export function spill(volume: number, held: number, tau: number, seconds: number): { left: number; gone: number } {
  if (volume <= held || seconds <= 0) return { left: volume, gone: 0 };
  const left = held + (volume - held) * Math.exp(-seconds / tau);
  return { left, gone: volume - left };
}

/** The area (mm²) of a flat outline of points, such as the free surface from Basin.surface. */
export function outlineArea(points: Vec3[]): number {
  let x = 0;
  let y = 0;
  let z = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    x += a.y * b.z - a.z * b.y;
    y += a.z * b.x - a.x * b.z;
    z += a.x * b.y - a.y * b.x;
  }
  return Math.hypot(x, y, z) / 2;
}

/**
How fast the water leaves the lip, m/s. The water above the plane through the lip (`excess`, mm³) lies over the free
surface (`area`, mm²) as a layer h = excess / area thick, and it runs over the edge at about √(g·h), as over a weir:
a thin layer dribbles off the lip, a thick one is thrown further. A layer of a few millimetres gives 0.1–0.3 m/s.
*/
export function lipSpeed(excess: number, area: number): number {
  if (!(excess > 0) || !(area > 0)) return 0;
  return Math.sqrt((9.81 * excess) / area / 1000);
}

/** The path of a drop thrown from `from` with the velocity `v` (m/s) under gravity; positions in metres, stopped by `stop`. */
export function fall(
  from: Vec3,
  v: Vec3,
  stop: (p: Vec3) => boolean,
  step = 0.004,
  limit = 1.2,
): { points: Vec3[]; end: Vec3 } {
  const g = 9.81;
  const points: Vec3[] = [{ ...from }];
  let p = { ...from };
  let velocity = { ...v };
  for (let t = 0; t < limit; t += step) {
    velocity = { x: velocity.x, y: velocity.y - g * step, z: velocity.z };
    p = { x: p.x + velocity.x * step, y: p.y + velocity.y * step, z: p.z + velocity.z * step };
    points.push({ ...p });
    if (stop(p)) break;
  }
  return { points, end: p };
}
