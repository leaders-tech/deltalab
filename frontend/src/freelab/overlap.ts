/*
This file is the geometry behind "two objects do not overlap" (place.ts): the shapes a body collides with, how far it reaches,
and at which heights of its foot one object would be inside another one.
Every shape here is convex, so all the shifts at which a shape A meets a shape B make a convex body too: the points b − a
(their Minkowski difference). A stands inside B at the height y when the point (0, y, 0) is in that body, so the vertical line
through it goes in at the lowest such height and comes out at the highest one. The point where it comes out is found by a
triangle of points of the body round the line, pushed outward until it lies on the surface (Minkowski portal refinement); only
the farthest point of a shape in a direction is needed for that, and it is exact for a ball, a box, a cylinder and a hull.
The engine has functions of its own for this (castShape, contactShape), but in about one place of seventy they are wrong by
millimetres or find nothing (Rapier 0.21, 24.12), which is enough to put an object inside another one.
Tested in overlap.test.ts. Edit this file when a body gets a new kind of collider.
*/

import * as THREE from "three";
import { collidersFor, type LabBody } from "../lab3d/LabBody";
import { RAPIER } from "../lab3d/physics";

type Vec = [number, number, number];
/** A convex shape by its farthest point in a direction (its own frame, m), and what is needed to make it a little smaller. */
type Piece = { far: (d: Vec, less: number) => Vec; at: THREE.Vector3; turn: THREE.Quaternion; radius: number };
/** A piece somewhere in the scene: its rotation as a matrix (rows) and its centre. */
export type Posed = { piece: Piece; m: number[]; at: Vec };
/** How far a body reaches from its foot at some turn, m. */
export type Reach = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number };

const VERTICAL = new THREE.Vector3(0, 1, 0);
const solids = new WeakMap<LabBody, { pieces: Piece[]; reaches: Map<number, Reach> }>();

/** The pieces a body collides with (its frame, m). They never change, so they are made once. */
function solidOf(body: LabBody): { pieces: Piece[]; reaches: Map<number, Reach> } {
  let solid = solids.get(body);
  if (!solid) {
    solid = { pieces: body.spec.parts.flatMap(collidersFor).map(pieceOf), reaches: new Map() };
    solids.set(body, solid);
  }
  return solid;
}

function pieceOf(desc: ReturnType<typeof collidersFor>[number]): Piece {
  const { shape, translation: t, rotation: r } = desc;
  const at = new THREE.Vector3(t.x, t.y, t.z);
  const turn = new THREE.Quaternion(r.x, r.y, r.z, r.w);
  if (shape instanceof RAPIER.Ball) {
    const radius = shape.radius;
    const far = (d: Vec, less: number): Vec => {
      const k = Math.max(radius - less, 0) / (Math.hypot(...d) || 1);
      return [d[0] * k, d[1] * k, d[2] * k];
    };
    return { far, at, turn, radius };
  }
  if (shape instanceof RAPIER.Cuboid) {
    const { x, y, z } = shape.halfExtents;
    const far = (d: Vec, less: number): Vec => [Math.sign(d[0] || 1) * (x - less), Math.sign(d[1] || 1) * (y - less), Math.sign(d[2] || 1) * (z - less)];
    return { far, at, turn, radius: Math.hypot(x, y, z) };
  }
  if (shape instanceof RAPIER.Cylinder) {
    const { radius, halfHeight } = shape;
    const far = (d: Vec, less: number): Vec => {
      const k = (radius - less) / (Math.hypot(d[0], d[2]) || 1);
      return [d[0] * k, Math.sign(d[1] || 1) * (halfHeight - less), d[2] * k];
    };
    return { far, at, turn, radius: Math.hypot(radius, halfHeight) };
  }
  if (!(shape instanceof RAPIER.ConvexPolyhedron)) throw new Error("overlap.ts does not know this collider");
  // A hull: its points round their middle.
  const points: Vec[] = [];
  for (let i = 0; i < shape.vertices.length; i += 3) points.push([shape.vertices[i], shape.vertices[i + 1], shape.vertices[i + 2]]);
  const middle = [0, 1, 2].map((i) => points.reduce((sum, p) => sum + p[i], 0) / points.length) as Vec;
  const centred = points.map((p) => [p[0] - middle[0], p[1] - middle[1], p[2] - middle[2]] as Vec);
  const radius = Math.max(...centred.map((p) => Math.hypot(...p)));
  const thin = Math.min(...[0, 1, 2].map((i) => Math.max(...centred.map((p) => p[i])))) / 2;
  const far = (d: Vec, less: number): Vec => {
    let best = centred[0];
    let most = -Infinity;
    for (const p of centred) {
      const along = p[0] * d[0] + p[1] * d[1] + p[2] * d[2];
      if (along > most) [most, best] = [along, p];
    }
    const k = 1 - less / thin;
    return [best[0] * k, best[1] * k, best[2] * k];
  };
  return { far, at: at.add(new THREE.Vector3(...middle).applyQuaternion(turn)), turn, radius };
}

/** The pieces of a body with its foot at (x, y, z), turned by yaw about the vertical. */
export function posed(body: LabBody, x: number, y: number, z: number, yaw: number): Posed[] {
  const turn = new THREE.Quaternion().setFromAxisAngle(VERTICAL, yaw);
  return solidOf(body).pieces.map((piece) => {
    const at = piece.at.clone().applyQuaternion(turn);
    const e = new THREE.Matrix4().makeRotationFromQuaternion(turn.clone().multiply(piece.turn)).elements;
    return { piece, m: [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]], at: [at.x + x, at.y + y, at.z + z] };
  });
}

/** The farthest point of a piece in the direction (x, y, z) of the scene. */
function farthest({ piece, m, at }: Posed, x: number, y: number, z: number, less: number): Vec {
  const p = piece.far([m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z], less);
  return [at[0] + m[0] * p[0] + m[1] * p[1] + m[2] * p[2], at[1] + m[3] * p[0] + m[4] * p[1] + m[5] * p[2], at[2] + m[6] * p[0] + m[7] * p[1] + m[8] * p[2]];
}

/** The box round a body turned by yaw, from its foot, m (from its real shape: a turned cylinder has no empty corners). */
export function reach(body: LabBody, yaw: number): Reach {
  const { reaches } = solidOf(body);
  let out = reaches.get(yaw);
  if (!out) {
    const pieces = posed(body, 0, 0, 0, yaw);
    const far = (axis: number, sign: number): number => {
      const d: Vec = [0, 0, 0];
      d[axis] = sign;
      return Math.max(...pieces.map((p) => sign * farthest(p, ...d, 0)[axis]));
    };
    out = { x0: -far(0, -1), x1: far(0, 1), y0: -far(1, -1), y1: far(1, 1), z0: -far(2, -1), z1: far(2, 1) };
    if (reaches.size > 50) reaches.clear();
    reaches.set(yaw, out);
  }
  return out;
}

/** A point as a posed piece: is it over or under a shape? */
export const pointAt = (x: number, z: number): Posed => ({
  piece: { far: () => [0, 0, 0], at: new THREE.Vector3(), turn: new THREE.Quaternion(), radius: 0 },
  m: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  at: [x, 0, z],
});

/** The line is moved by this much (m) so it never goes exactly through an edge or a corner. */
const ASIDE = [3.1e-8, 4.7e-8] as const;
/** The heights are found to this, m. */
const EXACT = 1e-7;

/**
The heights by which the piece a may not be raised (m, from where it is), because it would be inside b; null: it passes by.
Pieces that only touch side by side, or are less than `touch` into each other there, pass by.
*/
export function crossing(a: Posed, b: Posed, touch: number): { from: number; to: number } | null {
  if (Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]) >= a.piece.radius + b.piece.radius) return null;
  // Seen from above, are they over each other? With a made smaller, so touching sides are not.
  const less = Math.min(touch, a.piece.radius / 4);
  if (!surround((x, y, z) => difference(a, b, x, y, z, less))) return null;
  const ring = surround((x, y, z) => difference(a, b, x, y, z, 0));
  if (!ring) return null;
  const to = leave((x, y, z) => difference(a, b, x, y, z, 0), ring, 1);
  const from = leave((x, y, z) => difference(a, b, x, y, z, 0), ring, -1);
  return { from, to };
}

type Farthest = (x: number, y: number, z: number) => Vec;

/** The farthest point of the body of all b − a, its line at the origin. With no direction: a point inside it. */
function difference(a: Posed, b: Posed, x: number, y: number, z: number, less: number): Vec {
  const none = x === 0 && y === 0 && z === 0;
  const p = none ? b.at : farthest(b, x, y, z, 0);
  const q = none ? a.at : farthest(a, -x, -y, -z, less);
  return [p[0] - q[0] + ASIDE[0], p[1] - q[1], p[2] - q[2] + ASIDE[1]];
}

/** On which side of the way p → q the origin is, seen from above. */
const side = (p: Vec, q: Vec): number => p[0] * q[2] - p[2] * q[0];

/** Three points of the body with the vertical line through the origin between them (null: the line misses the body). */
function surround(far: Farthest): [Vec, Vec, Vec] | null {
  const inner = far(0, 0, 0);
  // Not straight at the origin but a little to the side of it: else on round bodies the line goes through an edge of the triangle.
  const [dx, dz] = [-inner[0] + 0.37 * inner[2], -inner[2] - 0.37 * inner[0]];
  let p = far(dx, 0, dz);
  if (p[0] * dx + p[2] * dz <= 0) return null;
  // A second point on the other side of the line inner → origin.
  let q = p;
  for (let i = 0; ; i += 1) {
    if (i > 60) return null;
    const turn = side(inner, p) > 0 ? 1 : -1;
    const [nx, nz] = [turn * -(p[2] - inner[2]), turn * (p[0] - inner[0])];
    // The normal of inner → p toward the origin.
    const toward = nx * -inner[0] + nz * -inner[2] >= 0 ? 1 : -1;
    q = far(toward * nx, 0, toward * nz);
    if (q[0] * toward * nx + q[2] * toward * nz <= 0) return null;
    if (side(inner, q) > 0 !== side(inner, p) > 0) break;
    p = q;
  }
  for (let i = 0; i < 100; i += 1) {
    // The normal of p → q away from the inner point.
    let [nx, nz] = [q[2] - p[2], -(q[0] - p[0])];
    if (nx * (p[0] - inner[0]) + nz * (p[2] - inner[2]) < 0) [nx, nz] = [-nx, -nz];
    if (nx * p[0] + nz * p[2] >= 0) return [inner, p, q];
    const r = far(nx, 0, nz);
    if (nx * r[0] + nz * r[2] <= 0) return null;
    if (nx * (r[0] - p[0]) + nz * (r[2] - p[2]) <= 1e-12 * Math.hypot(nx, nz)) return null;
    if (side(inner, r) > 0 === side(inner, p) > 0) p = r;
    else q = r;
  }
  return null;
}

/** Is the origin in the triangle, seen from above? */
function within(p: Vec, q: Vec, r: Vec): boolean {
  const [a, b, c] = [side(p, q), side(q, r), side(r, p)];
  return (a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0);
}

/** Where the vertical line through the origin leaves the body going up (way 1) or down (−1): a height. */
function leave(far: Farthest, start: [Vec, Vec, Vec], way: 1 | -1): number {
  let [p, q, r] = start;
  let height = p[1];
  for (let i = 0; i < 100; i += 1) {
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(n[0], n[1], n[2]) * (n[1] * way < 0 ? -1 : 1);
    if (Math.abs(size) < 1e-18 || n[1] === 0) return height;
    const [x, y, z] = [n[0] / size, n[1] / size, n[2] / size];
    const level = x * p[0] + y * p[1] + z * p[2];
    height = level / y;
    const s = far(x, y, z);
    if (x * s[0] + y * s[1] + z * s[2] - level < EXACT * Math.abs(y)) return height;
    // Of the three triangles with the new point, the one with the line in it.
    if (within(s, p, q)) r = s;
    else if (within(s, q, r)) p = s;
    else q = s;
  }
  return height;
}
