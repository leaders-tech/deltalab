/*
This file says where an object of the free lab may stand while the table is arranged: two objects never overlap. It asks the
shapes the engine collides (overlap.ts), not the boxes round the pictures.
For an object at a place (x, z) and a turn, `barriers` finds the heights of its foot at which it would overlap another object;
everything else follows from them:
- an object that is screwed to the table (SCREWED) stands on the table or nowhere: it is never lifted onto another one;
- any other object, moved, goes down onto what is under it, or climbs onto what is in its way if it can stand there (its
  centre of mass is over the support) or if that is a slope; otherwise the place is taken;
- turned or resized, it may rise only over what it already stands on; anything else in the way: the change is refused.
A beaker is closed for an object that comes from outside (it waits over the rim and falls in when the experiment runs); an
object that is lowered into it by the keys or the height field stays inside.
Nothing here draws or changes anything: FreeScene.ts asks, and moves the bodies. Tested in place.test.ts.
Edit this file when the rules of arranging change.
*/

import * as THREE from "three";
import { type LabBody, MM } from "../lab3d/LabBody";
import { Vessel } from "../lab3d/Vessel";
import { type Footprint, type FreeObject, SCREWED, TABLE } from "./layout";
import { crossing, pointAt, posed, reach } from "./overlap";

/** An object of the table and its body. */
export type Placed = { object: FreeObject; body: LabBody };

/** Why an object cannot be where it is asked to: another object is in the way (its id), or it would be too high. */
export type Refusal = { by: string } | { by: null; why: "high" | "low" };
export type Fit = { ok: true; x: number; y: number; z: number } | { ok: false; refusal: Refusal };

/** Objects may stay this deep in each other, m: the engine itself lets bodies in contact do so. */
export const TOUCH = 1e-4;
/** An object is not put higher than this over the table, m. */
export const HIGHEST = 1;
/** The steepest surface an object slides up while it is dragged, metres up per metre along (an incline is up to 60°: 1.73). */
const STEEPEST = 2.2;

const VERTICAL = new THREE.Vector3(0, 1, 0);

/** The centre of mass of a body in its frame, m. */
function centreOfMass(body: LabBody): THREE.Vector3 {
  const com = new THREE.Vector3();
  let volume = 0;
  for (let i = 0; i < body.samples.length; i += 4) {
    const [x, y, z, v] = body.samples.subarray(i, i + 4);
    com.add(new THREE.Vector3(x, y, z).multiplyScalar(v));
    volume += v;
  }
  return com.divideScalar(volume);
}

/** The box of an object on the table seen from above, and how far its middle is from the foot of the object. */
export function footprint({ object, body }: Placed): Footprint & { cx: number; cz: number } {
  const r = reach(body, object.yaw);
  const [cx, cz] = [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
  return { id: object.id, x: object.x + cx, z: object.z + cz, hx: (r.x1 - r.x0) / 2, hz: (r.z1 - r.z0) / 2, top: object.y + r.y1, cx, cz };
}

/** The place nearest to (x, z) where the whole object is over the table. */
export function onTable(body: LabBody, x: number, z: number, yaw: number): { x: number; z: number } {
  const r = reach(body, yaw);
  return {
    x: Math.min(Math.max(x, -TABLE.width / 2 - r.x0), TABLE.width / 2 - r.x1),
    z: Math.min(Math.max(z, -TABLE.depth / 2 - r.z0), TABLE.depth / 2 - r.z1),
  };
}

/** The foot of the object must not be between these heights (m), or it overlaps the object `by`. */
export type Barrier = { from: number; to: number; by: string };

type Pose = { x: number; z: number; yaw: number };

/**
Where the foot of the body must not be at this place and turn (overlap.ts finds it for every pair of pieces).
`inside`: the beakers the object is in; the others are closed at the rim.
*/
export function barriers(body: LabBody, pose: Pose, others: Placed[], inside: ReadonlySet<string> = new Set()): Barrier[] {
  const out: Barrier[] = [];
  const own = reach(body, pose.yaw);
  const mine = posed(body, pose.x, 0, pose.z, pose.yaw);
  for (const { object: o, body: other } of others) {
    const r = reach(other, o.yaw);
    if (pose.x + own.x1 <= o.x + r.x0 || pose.x + own.x0 >= o.x + r.x1 || pose.z + own.z1 <= o.z + r.z0 || pose.z + own.z0 >= o.z + r.z1) continue;
    const closed = other instanceof Vessel && !inside.has(o.id);
    posed(other, o.x, o.y, o.z, o.yaw).forEach((piece, index) => {
      for (const part of mine) {
        const hit = crossing(part, piece, TOUCH);
        if (!hit || hit.to - hit.from < 2 * TOUCH) continue;
        // The bottom of a beaker (its first piece) stands for all that is inside a closed one.
        out.push({ from: hit.from, to: closed && index === 0 ? Math.max(hit.to, o.y + r.y1 - own.y0) : hit.to, by: o.id });
      }
    });
  }
  return out;
}

/** What the object overlaps with its foot at the height y (null: nothing, the place is free). */
export function blockedAt(list: Barrier[], y: number): Barrier | null {
  let worst: Barrier | null = null;
  for (const b of list) if (y > b.from + TOUCH && y < b.to - TOUCH && (!worst || b.to > worst.to)) worst = b;
  return worst;
}

/** The height of what is under the foot at the free height y: the table, or the top of an object. */
export function supportUnder(list: Barrier[], y: number): number {
  return list.reduce((top, b) => (b.to <= y + TOUCH ? Math.max(top, b.to) : top), 0);
}

/** The lowest free height over y. */
function climb(list: Barrier[], y: number): number {
  for (let hit = blockedAt(list, y); hit; hit = blockedAt(list, y)) y = hit.to;
  return y;
}

/** The objects the foot at the height y stands on. */
const supportsAt = (list: Barrier[], y: number): Set<string> => new Set(list.filter((b) => Math.abs(b.to - y) <= 2 * TOUCH).map((b) => b.by));

/** The beakers the object is in now. */
export function insideOf(me: Placed, others: Placed[]): Set<string> {
  const { object, body } = me;
  const vessels = others.filter((o) => o.body instanceof Vessel && object.y < o.object.y + reach(o.body, o.object.yaw).y1 - TOUCH);
  return new Set(
    vessels
      .filter(
        (v) =>
          Math.hypot(object.x - v.object.x, object.z - v.object.z) < reach(v.body, v.object.yaw).x1 &&
          !blockedAt(barriers(body, object, [v], new Set([v.object.id])), object.y),
      )
      .map((v) => v.object.id),
  );
}

/** How high the object hangs over what is under it, m (0: it stands). It keeps that height when it is moved. */
export function liftedBy(me: Placed, others: Placed[]): number {
  if (SCREWED.has(me.object.kind)) return 0;
  const lifted = me.object.y - supportUnder(barriers(me.body, me.object, others, insideOf(me, others)), me.object.y);
  return lifted > 2 * TOUCH ? lifted : 0;
}

/** Would an object standing at this height stay there: is its centre of mass over what it stands on? */
function balanced(body: LabBody, pose: Pose, y: number, list: Barrier[], others: Placed[]): boolean {
  if (y <= TOUCH) return true;
  const ids = supportsAt(list, y);
  const under = others.filter((o) => ids.has(o.object.id));
  const com = centreOfMass(body).applyAxisAngle(VERTICAL, pose.yaw);
  const [cx, cz] = [pose.x + com.x, pose.z + com.z];
  if (under.some(({ object: o, body: b }) => posed(b, o.x, o.y, o.z, o.yaw).some((piece) => crossing(pointAt(cx, cz), piece, 0)))) return true;
  if (under.length < 2) return false;
  // A beam over a gap: its centre between its supports (the corners of where it lies on them).
  const own = reach(body, pose.yaw);
  const corners = under.flatMap(({ object: o, body: b }) => {
    const r = reach(b, o.yaw);
    const xs = [Math.max(pose.x + own.x0, o.x + r.x0), Math.min(pose.x + own.x1, o.x + r.x1)];
    const zs = [Math.max(pose.z + own.z0, o.z + r.z0), Math.min(pose.z + own.z1, o.z + r.z1)];
    return xs.flatMap((x) => zs.map((z) => ({ x, z })));
  });
  // The centre is inside the hull of the corners when no line through it has all of them on one side.
  const angles = corners.map((p) => Math.atan2(p.z - cz, p.x - cx)).sort((p, q) => p - q);
  return angles.every((angle, i) => (i + 1 < angles.length ? angles[i + 1] : angles[0] + 2 * Math.PI) - angle <= Math.PI + 1e-9);
}

/** The object moved to (x, z), `lifted` over what is under it there. */
export function fitMoved(me: Placed, x: number, z: number, others: Placed[], lifted = liftedBy(me, others)): Fit {
  const { object, body } = me;
  const pose = { ...onTable(body, x, z, object.yaw), yaw: object.yaw };
  const inside = insideOf(me, others);
  const list = barriers(body, pose, others, inside);
  if (SCREWED.has(object.kind)) {
    const hit = blockedAt(list, 0);
    return hit ? { ok: false, refusal: { by: hit.by } } : { ok: true, x: pose.x, y: 0, z: pose.z };
  }
  const hit = blockedAt(list, object.y);
  const stands = hit ? climb(list, object.y) : supportUnder(list, object.y);
  if (hit && lifted === 0 && !balanced(body, pose, stands, list, others)) {
    // Not over its support yet: that is all right on a slope (a ball at the foot of an incline), not at the side of a box.
    const back = Math.hypot(pose.x - object.x, pose.z - object.z) || 1;
    const before = { x: pose.x - ((pose.x - object.x) / back) * MM, z: pose.z - ((pose.z - object.z) / back) * MM, yaw: pose.yaw };
    const slope = (stands - climb(barriers(body, before, others, inside), object.y)) / MM;
    if (slope < 0.05 || slope > STEEPEST) return { ok: false, refusal: { by: hit.by } };
  }
  const y = climb(list, stands + lifted);
  return y > HIGHEST ? { ok: false, refusal: { by: null, why: "high" } } : { ok: true, x: pose.x, y, z: pose.z };
}

/**
The object turned or resized where it stands: `next` is it with its new turn or sizes and the new body. It may rise over what
it stood on (a block turned on a slope); anything else in its way refuses the change.
*/
export function fitChanged(me: Placed, next: Placed, others: Placed[]): Fit {
  const { object, body } = next;
  const pose = { ...onTable(body, object.x, object.z, object.yaw), yaw: object.yaw };
  const inside = insideOf(me, others);
  const list = barriers(body, pose, others, inside);
  if (SCREWED.has(object.kind)) {
    const hit = blockedAt(list, 0);
    return hit ? { ok: false, refusal: { by: hit.by } } : { ok: true, x: pose.x, y: 0, z: pose.z };
  }
  const lifted = liftedBy(me, others);
  const stoodOn = lifted === 0 ? supportsAt(barriers(me.body, me.object, others, inside), me.object.y) : new Set<string>();
  let y = me.object.y;
  for (let hit = blockedAt(list, y); hit; hit = blockedAt(list, y)) {
    if (!stoodOn.has(hit.by)) return { ok: false, refusal: { by: hit.by } };
    y = hit.to;
  }
  y = supportUnder(list, y) + lifted;
  const over = blockedAt(list, y);
  if (over) return { ok: false, refusal: { by: over.by } };
  return y > HIGHEST ? { ok: false, refusal: { by: null, why: "high" } } : { ok: true, x: pose.x, y, z: pose.z };
}

/**
The object raised or lowered to the height y where it is. A free height is taken as it is (also past something that hangs
over it); else it goes as far as it can and the refusal says what is in the way.
*/
export function fitHeight(me: Placed, y: number, others: Placed[]): { y: number; refusal: Refusal | null } {
  const { object, body } = me;
  if (SCREWED.has(object.kind)) return { y: 0, refusal: null };
  const list = barriers(body, object, others, new Set(others.map((o) => o.object.id)));
  const goal = Math.min(Math.max(y, 0), HIGHEST);
  const hit = blockedAt(list, goal);
  if (!hit) return { y: goal, refusal: null };
  if (goal < object.y) return { y: supportUnder(list, object.y), refusal: { by: hit.by } };
  const ceiling = list.reduce((low, b) => (b.from >= object.y - TOUCH ? Math.min(low, b.from) : low), goal);
  return { y: Math.max(ceiling, object.y), refusal: { by: hit.by } };
}

/** A free place for a new object on the table, nearest to (x, z): first with a gap round it, then anywhere it fits (null: nowhere). */
export function freeSpot(body: LabBody, yaw: number, others: Placed[], near: { x: number; z: number }): { x: number; z: number } | null {
  const own = reach(body, yaw);
  const boxes = others.map(footprint);
  const roomy = (x: number, z: number): boolean =>
    boxes.every(
      (o) => x + own.x0 >= o.x + o.hx + 0.01 || x + own.x1 <= o.x - o.hx - 0.01 || z + own.z0 >= o.z + o.hz + 0.01 || z + own.z1 <= o.z - o.hz - 0.01,
    );
  const fits = (x: number, z: number): boolean => others.every((o) => !blockedAt(barriers(body, { x, z, yaw }, [o]), 0));
  for (const [grid, free] of [
    [0.04, roomy],
    [0.02, fits],
  ] as const) {
    const spots: { x: number; z: number; far: number }[] = [];
    const n = Math.ceil(TABLE.width / grid);
    for (let i = -n; i <= n; i += 1) {
      for (let j = -n; j <= n; j += 1) {
        const [x, z] = [near.x + i * grid, near.z + j * grid];
        const at = onTable(body, x, z, yaw);
        if (Math.hypot(at.x - x, at.z - z) < 1e-9) spots.push({ x, z, far: i * i + j * j });
      }
    }
    spots.sort((p, q) => p.far - q.far);
    const spot = spots.find(({ x, z }) => free(x, z));
    if (spot) return { x: spot.x, z: spot.z };
  }
  return null;
}

/**
A saved table on which objects overlap (projects made before 24.12) put in order: every object that overlaps one before it goes
to the nearest free place (what is screwed to the table keeps its place first; with no room left it stays where it is).
Returns the objects moved: id → the new place.
*/
export function untangle(table: Placed[]): Map<string, { x: number; y: number; z: number }> {
  const moved = new Map<string, { x: number; y: number; z: number }>();
  const done: Placed[] = [];
  const order = [...table].sort((p, q) => Number(SCREWED.has(q.object.kind)) - Number(SCREWED.has(p.object.kind)));
  for (const { object, body } of order) {
    let place: { x: number; y: number; z: number } | null = null;
    // Lowered into a beaker it does not overlap it.
    if (blockedAt(barriers(body, object, done, new Set(done.map((o) => o.object.id))), object.y)) {
      const spot = freeSpot(body, object.yaw, done, object);
      if (spot) {
        place = { x: spot.x, y: 0, z: spot.z };
        moved.set(object.id, place);
      }
    }
    done.push({ object: { ...object, ...place }, body });
  }
  return moved;
}
