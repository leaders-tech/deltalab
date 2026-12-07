/*
This file is the base of every object on a 3D lab table: a body with a mass, a size, a place on the table and a way it is
turned. The student takes a body in the hand (the mouse is held on it), carries it where he likes, turns it (the arrow
keys lean it, Q and E turn it round, the wheel raises it) and lets go: it falls and stands upright again, turning about its
middle. It lands on the table or on the top of the body under it (a pencil on the calculator); a body only partly over
another one, or over the open mouth of a vessel, slides off to the side. Bodies never go through each other. Sizes are in millimetres in the specs and in metres in
the scene; the origin of a body is the middle of its foot, the y axis goes up.
Edit this file when the way objects are carried, turned or dropped changes; update LabBody.test.ts too.
Copy this file as a starting point for a new kind of object (a vessel with liquid is Vessel.ts).
*/

import * as THREE from "three";

export const MM = 0.001;

export type BodySpec = {
  name: string;
  /** Kilograms: a lighter body is pushed away by a heavier one. */
  mass: number;
  /** The circles the body takes on the table, mm: [x, z, radius] in the frame of the body. */
  footprint: [number, number, number][];
  /** The top of the body above its foot, mm. */
  height: number;
  /** How far the hand raises the body when it is taken, mm. */
  lift: number;
  /** Points of the body, mm in its frame: the lowest of them (turned) must not go under the table. */
  hull: [number, number, number][];
};

/** The leaning speed with the arrow keys, rad/s, and with Shift (for drops). */
export const LEAN_SPEED = 1.1;
export const LEAN_SPEED_FINE = 0.28;
/** The most a body can be leaned: a little less than upside down. */
export const LEAN_MAX = 2.9;
export const TURN_SPEED = 1.6;

const scratch = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
/** Closer than this (metres) a body stands on its floor. */
const ON_FLOOR = 1e-5;

export class LabBody {
  readonly group = new THREE.Group();
  /** Where the origin of the body is in the scene, metres. */
  readonly position = new THREE.Vector3();
  /** The turn about the vertical axis, rad, and the lean: the top goes toward (x, z) by its length, rad. */
  yaw = 0;
  readonly lean = new THREE.Vector2();
  readonly quaternion = new THREE.Quaternion();
  state: "rest" | "held" | "falling" = "rest";
  fallSpeed = 0;
  /** While held: the point of the body (in its frame, metres) the hand holds, and where the hand is and goes. */
  readonly pivot = new THREE.Vector3();
  readonly hand = new THREE.Vector3();
  readonly handGoal = new THREE.Vector3();
  /** Pressable parts (keys of a calculator): called with the id of the part and whether it goes down. */
  press?: (id: string, down: boolean) => void;
  /** Another body let go over this one can stand on its top (false for an open vessel: nothing stands on its mouth). */
  carries = true;
  private readonly hull: THREE.Vector3[];

  constructor(readonly spec: BodySpec) {
    this.hull = spec.hull.map(([x, y, z]) => new THREE.Vector3(x * MM, y * MM, z * MM));
    this.group.userData.body = this;
    this.group.name = spec.name;
  }

  /** The turn of the body in the scene from its yaw and its lean. */
  orient(): void {
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, this.yaw);
    const angle = this.lean.length();
    if (angle < 1e-6) {
      this.quaternion.copy(turn);
      return;
    }
    // Leaning the top toward the direction d is turning about the axis up × d.
    const axis = new THREE.Vector3(this.lean.y, 0, -this.lean.x).normalize();
    this.quaternion.setFromAxisAngle(axis, angle).multiply(turn);
  }

  /** The height of the lowest point of the body above the table when its origin is at the current place, metres. */
  lowest(): number {
    let low = Infinity;
    for (const p of this.hull) low = Math.min(low, scratch.copy(p).applyQuaternion(this.quaternion).y);
    return this.position.y + low;
  }

  /** The point of the body (frame of the body, metres) in the scene. */
  toWorld(local: THREE.Vector3): THREE.Vector3 {
    return local.clone().applyQuaternion(this.quaternion).add(this.position);
  }

  /** The corner points of the body in the scene (metres). */
  hullPoints(): THREE.Vector3[] {
    return this.hull.map((p) => this.toWorld(p));
  }

  /** Writes the place and the turn to the picture. */
  apply(): void {
    this.group.position.copy(this.position);
    this.group.quaternion.copy(this.quaternion);
    this.group.updateMatrixWorld(true);
  }

  /** Takes the body at `point` (in the scene): it rises by the lift and follows the hand. */
  grab(point: THREE.Vector3): void {
    this.orient();
    this.state = "held";
    this.fallSpeed = 0;
    this.pivot.copy(point).sub(this.position).applyQuaternion(this.quaternion.clone().invert());
    this.hand.copy(point);
    this.handGoal.copy(point);
    this.handGoal.y += this.spec.lift * MM;
  }

  /** Lets go: the body falls to the table. */
  release(): void {
    if (this.state === "held") this.state = "falling";
    this.fallSpeed = 0;
  }

  /** One step of a body in the hand: it follows the hand, and never goes under the table. */
  stepHeld(seconds: number): void {
    this.hand.lerp(this.handGoal, 1 - Math.exp(-seconds * 18));
    this.orient();
    this.position.copy(this.pivot).applyQuaternion(this.quaternion).negate().add(this.hand);
    const low = this.lowest();
    if (low < 0) {
      this.position.y -= low;
      this.hand.y -= low;
      this.handGoal.y = Math.max(this.handGoal.y, this.hand.y);
    }
    this.apply();
  }

  /** The middle of the body on its axis, in the scene (metres): the body rights itself about it. */
  middle(): THREE.Vector3 {
    return this.toWorld(new THREE.Vector3(0, (this.spec.height * MM) / 2, 0));
  }

  /**
  One step of a body on its own: it falls to its floor (the table, or the top of the body it lands on: landingFloor) and
  stands upright (the hand put it down gently). It rights itself about its middle, not about its foot, so a body let go
  leaning does not jump aside.
  */
  stepFree(seconds: number, floor = 0): boolean {
    let moved = false;
    if (this.lean.lengthSq() > 1e-8) {
      this.orient();
      const before = this.middle();
      this.lean.multiplyScalar(Math.exp(-seconds * 9));
      if (this.lean.length() < 5e-3) this.lean.set(0, 0);
      this.orient();
      const after = this.middle();
      this.position.x += before.x - after.x;
      this.position.z += before.z - after.z;
      moved = true;
    }
    this.orient();
    const low = this.lowest() - floor;
    if (low > ON_FLOOR) {
      this.fallSpeed += 9.81 * seconds;
      this.position.y = Math.max(this.position.y - this.fallSpeed * seconds, this.position.y - low);
      moved = true;
    } else if (low < -ON_FLOOR) {
      this.position.y -= low;
      this.fallSpeed = 0;
      moved = true;
    } else {
      this.fallSpeed = 0;
    }
    if (this.lowest() - floor <= ON_FLOOR && this.lean.lengthSq() === 0) this.state = "rest";
    if (moved) this.apply();
    return moved;
  }

  /** Leans the body by the vector (rad) in the scene, with the lean kept below the limit. */
  leanBy(dx: number, dz: number): void {
    this.lean.x += dx;
    this.lean.y += dz;
    if (this.lean.length() > LEAN_MAX) this.lean.setLength(LEAN_MAX);
  }

  /** Where on the table the circles of the body are, metres: [x, z, radius]. */
  circles(): [number, number, number][] {
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    // A turn about the vertical axis by yaw takes the local x toward -z.
    return this.spec.footprint.map(([x, z, r]) => [this.position.x + (x * c + z * s) * MM, this.position.z + (-x * s + z * c) * MM, r * MM]);
  }
}

/** Pushes bodies that stand on the table out of each other: the lighter one gives way. Returns whether something moved. */
export function separate(bodies: LabBody[], seconds: number): boolean {
  let moved = false;
  const follow = 1 - Math.exp(-seconds * 12);
  for (let i = 0; i < bodies.length; i += 1) {
    for (let j = i + 1; j < bodies.length; j += 1) {
      const a = bodies[i];
      const b = bodies[j];
      if (a.state === "held" || b.state === "held") continue;
      // A body above another one (still falling, or standing on its top) does not push it sideways.
      if (a.lowest() >= b.position.y + b.spec.height * MM - 1e-4 || b.lowest() >= a.position.y + a.spec.height * MM - 1e-4) continue;
      for (const [ax, az, ar] of a.circles()) {
        for (const [bx, bz, br] of b.circles()) {
          const dx = bx - ax;
          const dz = bz - az;
          const distance = Math.hypot(dx, dz);
          const overlap = ar + br - distance;
          if (overlap <= 0) continue;
          const nx = distance > 1e-6 ? dx / distance : 1;
          const nz = distance > 1e-6 ? dz / distance : 0;
          const share = b.spec.mass / (a.spec.mass + b.spec.mass);
          a.position.x -= nx * overlap * share * follow;
          a.position.z -= nz * overlap * share * follow;
          b.position.x += nx * overlap * (1 - share) * follow;
          b.position.z += nz * overlap * (1 - share) * follow;
          moved = true;
        }
      }
    }
  }
  if (moved) for (const body of bodies) if (body.state !== "held") body.apply();
  return moved;
}

/**
The height a body that is not held comes down to, metres: the table (0) or the top of a body under it. A body whose
middle is over the top of another one that carries things lands on it; a body only partly over another one, or over an
open vessel, is moved aside out of its way before it gets down there, so it never falls through it. Bodies beside each
other (lower than the other's top) are separate()'s job.
*/
export function landingFloor(body: LabBody, bodies: LabBody[]): number {
  let floor = 0;
  const low = body.lowest();
  for (const other of bodies) {
    if (other === body || other.state === "held") continue;
    const top = other.position.y + other.spec.height * MM;
    if (low < top - 1e-4) continue;
    const circles = other.circles();
    if (other.carries && circles.some(([x, z, r]) => Math.hypot(body.position.x - x, body.position.z - z) <= r)) {
      floor = Math.max(floor, top);
      continue;
    }
    let moved = false;
    for (const [ox, oz, or] of circles) {
      for (const [bx, bz, br] of body.circles()) {
        const dx = bx - ox;
        const dz = bz - oz;
        const distance = Math.hypot(dx, dz);
        const overlap = or + br - distance;
        if (overlap <= 0) continue;
        const nx = distance > 1e-6 ? dx / distance : 1;
        const nz = distance > 1e-6 ? dz / distance : 0;
        body.position.x += nx * overlap;
        body.position.z += nz * overlap;
        moved = true;
      }
    }
    if (moved) body.apply();
  }
  return floor;
}

/** A body in the hand shoves the ones standing in its way (it passes over them when it is higher than they are). */
export function shove(held: LabBody, others: LabBody[]): boolean {
  let moved = false;
  const points = held.hullPoints();
  for (const other of others) {
    if (other === held || other.state === "held") continue;
    const top = other.position.y + other.spec.height * MM;
    for (const point of points) {
      if (point.y >= top || point.y < other.position.y - 1e-4) continue;
      for (const [cx, cz, radius] of other.circles()) {
        const dx = cx - point.x;
        const dz = cz - point.z;
        const distance = Math.hypot(dx, dz);
        if (distance >= radius || distance < 1e-6) continue;
        const push = (radius - distance) / distance;
        other.position.x += dx * push;
        other.position.z += dz * push;
        moved = true;
      }
    }
    if (moved) other.apply();
  }
  return moved;
}

/** Keeps a body on the table: its origin stays inside the box, metres. */
export function keepOnTable(body: LabBody, halfWidth: number, halfDepth: number): void {
  const x = Math.min(Math.max(body.position.x, -halfWidth), halfWidth);
  const z = Math.min(Math.max(body.position.z, -halfDepth), halfDepth);
  if (x !== body.position.x || z !== body.position.z) {
    body.position.x = x;
    body.position.z = z;
    body.apply();
  }
}

/** The points of a round body for the hull: a ring at the foot and a ring at the top. */
export function roundHull(footRadius: number, topRadius: number, height: number, count = 12): [number, number, number][] {
  const points: [number, number, number][] = [];
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    points.push([footRadius * Math.cos(a), 0, footRadius * Math.sin(a)]);
    points.push([topRadius * Math.cos(a), height, topRadius * Math.sin(a)]);
  }
  return points;
}

/** The corners of a box for the hull. */
export function boxHull(width: number, height: number, depth: number): [number, number, number][] {
  const points: [number, number, number][] = [];
  for (const x of [-width / 2, width / 2]) for (const y of [0, height]) for (const z of [-depth / 2, depth / 2]) points.push([x, y, z]);
  return points;
}
