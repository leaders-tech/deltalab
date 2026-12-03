/*
This file turns the crumpled matchbox of matchbox.ts into 3D: the bent box geometry and where the box lies on the table
for each size being measured (on its bottom for the length and the width, on its side for the height), and how the
ruler lies on the crumpled box (tilted so that it touches the box, never hanging over it).
It only does maths with three.js objects, no drawing, so it is tested in matchboxShape.test.ts.
Edit this file when the box shape in 3D, the way it lies for a measurement or the way the ruler lies on it changes.
Do not copy this file. Copy matchbox.ts first when another topic needs its own equipment.
*/

import * as THREE from "three";
import { FACES, type Dimension } from "./matchbox";

// Box coordinates, in millimetres: X along the length, Y along the height, Z along the width.
export const LENGTH_SPAN = FACES.b.span;
export const WIDTH_SPAN = FACES.a.span;

/** The crumpled box as a mesh geometry in metres, in box coordinates. Material groups: ends, top/bottom, sides. */
export function buildBoxGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(1, 1, 1, 64, 10, 48);
  const position = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i += 1) {
    const u = position.getX(i) + 0.5;
    const v = position.getY(i) + 0.5;
    const w = position.getZ(i) + 0.5;
    const along = u * LENGTH_SPAN; // where this point is along the length
    const across = w * WIDTH_SPAN; // where this point is across the width
    const x = FACES.a.near(across) + u * (FACES.a.far(across) - FACES.a.near(across));
    const z = FACES.b.near(along) + w * (FACES.b.far(along) - FACES.b.near(along));
    const y = FACES.c.near(along) + v * (FACES.c.far(along) - FACES.c.near(along));
    position.setXYZ(i, x / 1000, y / 1000, z / 1000);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** For each size: which box axis lies along the ruler, which one across it, and which one looks up. */
const AXES: Record<Dimension, { along: 0 | 1 | 2; across: 0 | 1 | 2; basis: [THREE.Vector3, THREE.Vector3, THREE.Vector3] }> = {
  // The box lies on its bottom, the ruler along the length.
  a: { along: 0, across: 2, basis: [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)] },
  // The box lies on its bottom turned by 90°, the ruler across the box.
  b: { along: 2, across: 0, basis: [new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)] },
  // The box lies on its side (the striking strip up), the ruler across the side, along the height.
  c: { along: 1, across: 0, basis: [new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)] },
};

export type Placement = {
  dim: Dimension;
  /** Box coordinates (metres) → table coordinates (metres); y = 0 is the table top. */
  matrix: THREE.Matrix4;
  quaternion: THREE.Quaternion;
  position: THREE.Vector3;
  /** Where the box is on the table: its bounding box. */
  bounds: THREE.Box3;
  /** Table x (metres) of a point at `along` mm on the ruler axis of the box. The ruler always points along +x. */
  worldX: (along: number) => number;
  /** Table z (metres) of a line at `across` mm across the box. */
  worldZ: (across: number) => number;
  /** The opposite of worldZ: mm across the box for a table z. */
  acrossAt: (z: number) => number;
};

export function placement(dim: Dimension, geometry: THREE.BufferGeometry): Placement {
  const axes = AXES[dim];
  const rotation = new THREE.Matrix4().makeBasis(...axes.basis);
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(rotation);
  const turned = geometry.clone().applyMatrix4(rotation);
  turned.computeBoundingBox();
  const box = turned.boundingBox!;
  turned.dispose();
  // On the table, in the middle of it.
  const position = new THREE.Vector3(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  const matrix = new THREE.Matrix4().compose(position, quaternion, new THREE.Vector3(1, 1, 1));
  const bounds = box.clone().translate(position);
  const at = (along: number, across: number) => {
    const local = [0, 0, 0];
    local[axes.along] = along / 1000;
    local[axes.across] = across / 1000;
    return new THREE.Vector3(local[0], local[1], local[2]).applyMatrix4(matrix);
  };
  const z0 = at(0, 0).z;
  const zSign = Math.sign(at(0, 1).z - z0);
  return {
    dim,
    matrix,
    quaternion,
    position,
    bounds,
    worldX: (along) => at(along, 0).x,
    worldZ: (across) => at(0, across).z,
    acrossAt: (z) => ((z - z0) * 1000) / zSign,
  };
}

/** The points of the box mesh on the table (metres, x y z one after another): where a ruler laid on it can touch. */
export function boxPoints(geometry: THREE.BufferGeometry, p: Placement): Float32Array {
  const position = geometry.attributes.position as THREE.BufferAttribute;
  const result = new Float32Array(position.count * 3);
  const point = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    point.fromBufferAttribute(position, i).applyMatrix4(p.matrix);
    result[3 * i] = point.x;
    result[3 * i + 1] = point.y;
    result[3 * i + 2] = point.z;
  }
  return result;
}

/** The part of the table under the ruler (metres). */
export type Footprint = { minX: number; maxX: number; minZ: number; maxZ: number };
/** The flat bottom of the ruler: height y over the point (x, z) and its slopes along x and along z. */
export type Rest = { x: number; z: number; y: number; slopeX: number; slopeZ: number };

/** A ruler held on a crumpled box is not tilted much: it is pressed down near its middle. */
const MAX_SLOPE = 0.15;

export function restHeight(rest: Rest, x: number, z: number): number {
  return rest.y + rest.slopeX * (x - rest.x) + rest.slopeZ * (z - rest.z);
}

/** Slope of the upper hull of the points (s, height) over the place `at`: the line a straight edge pressed down there lies on. */
function hullSlope(pairs: [number, number][], at: number): number {
  pairs.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const hull: [number, number][] = [];
  for (const point of pairs) {
    if (hull.length && hull[hull.length - 1][0] === point[0]) continue; // the higher point with this s is already in
    while (hull.length >= 2) {
      const a = hull[hull.length - 2];
      const b = hull[hull.length - 1];
      // b is not above the line from a to the new point: the edge does not touch it.
      if ((b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]) >= 0) hull.pop();
      else break;
    }
    hull.push(point);
  }
  for (let i = 0; i + 1 < hull.length; i += 1) {
    if (hull[i][0] <= at && at <= hull[i + 1][0]) {
      const slope = (hull[i + 1][1] - hull[i][1]) / (hull[i + 1][0] - hull[i][0]);
      return Math.min(Math.max(slope, -MAX_SLOPE), MAX_SLOPE);
    }
  }
  return 0;
}

/**
How a rigid ruler lies on the box when it is pressed down in the middle of the part over the box: tilted along the
box and across it like a tangent, touching the box and never going into it (#40). Null when no part of the box is under it.
*/
export function restOn(points: Float32Array, area: Footprint): Rest | null {
  const alongX: [number, number][] = [];
  const alongZ: [number, number][] = [];
  const inside: number[] = [];
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i];
    const z = points[i + 2];
    if (x < area.minX || x > area.maxX || z < area.minZ || z > area.maxZ) continue;
    alongX.push([x, points[i + 1]]);
    alongZ.push([z, points[i + 1]]);
    inside.push(i);
  }
  if (!inside.length) return null;
  const middle = (pairs: [number, number][]) => {
    let min = Infinity;
    let max = -Infinity;
    for (const [s] of pairs) {
      min = Math.min(min, s);
      max = Math.max(max, s);
    }
    return (min + max) / 2;
  };
  const x = middle(alongX);
  const z = middle(alongZ);
  const slopeX = hullSlope(alongX, x);
  const slopeZ = hullSlope(alongZ, z);
  let y = -Infinity;
  for (const i of inside) y = Math.max(y, points[i + 1] - slopeX * (points[i] - x) - slopeZ * (points[i + 2] - z));
  return { x, z, y, slopeX, slopeZ };
}
