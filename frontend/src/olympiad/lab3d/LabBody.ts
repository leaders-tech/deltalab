/*
This file is the base of every object on a 3D lab table: a rigid body of the physics engine (physics.ts) with its real
shape, mass, friction and bounce, and its picture (a three.js group). The shape is made of boxes and cylinders (the
engine collides them exactly; it lets things sink through general convex hulls, so there are none): a glass is a bottom and
many small tilted slabs of wall, so a pencil can fall into it. Bodies fall,
slide, roll, tip over, stand on each other and push each other only as the engine computes it, nothing is placed by hand.
The student takes a body in the hand (the mouse is held on it): the hand drives it to the cursor and to the turn asked
with the keys (the arrow keys lean it, Q and E turn it round, R stands it upright, the wheel raises it), the body still
collides with the table and the other bodies on its way. Let go, it keeps the speed of the hand and falls by gravity.
Every body also has small pieces of its volume (samples): with them LabWorld.ts finds how much of it is under water
(buoyancy, the water it pushes up in a vessel). Sizes are in millimetres in the specs and in metres in the scene; the
origin of a body is the middle of its foot, the y axis goes up.
Edit this file when the way objects are built, carried or let go changes; update LabBody.test.ts too.
Copy a body spec from VaseScene.ts or CalculatorScene.ts as a starting point for a new kind of object
(a vessel with liquid is Vessel.ts).
*/

import * as THREE from "three";
import { type Engine, RAPIER } from "./physics";

export const MM = 0.001;

export type V3 = [number, number, number];
/** A sample of the volume of a body: a point (mm, frame of the body) and the volume it stands for (mm³). */
export type Sample = [number, number, number, number];

/** A piece of a body, sizes in mm, mass in kg. `at` is its centre, `turn` its Euler angles (rad, order XYZ). */
export type Part =
  | { kind: "box"; size: V3; at?: V3; turn?: V3; round?: number; mass: number }
  | { kind: "cylinder"; radius: number; height: number; at?: V3; turn?: V3; mass: number };

/** How a surface rubs and bounces (Coulomb friction coefficient, restitution); the engine takes the mean of two. */
export type Surface = { friction: number; restitution: number };
export const SURFACES = {
  glass: { friction: 0.4, restitution: 0.12 },
  china: { friction: 0.5, restitution: 0.1 },
  wood: { friction: 0.45, restitution: 0.2 },
  plastic: { friction: 0.4, restitution: 0.2 },
  rubber: { friction: 0.9, restitution: 0.25 },
  paper: { friction: 0.55, restitution: 0.02 },
} satisfies Record<string, Surface>;

export type BodySpec = {
  name: string;
  parts: Part[];
  surface: Surface;
  /** The top of the body above its foot when it stands upright, mm (for the camera and for the tests). */
  height: number;
  /** How far the hand raises the body when it is taken, mm. */
  lift: number;
  /** Thin or small bodies (a pencil, a sheet of paper) are checked between the steps, so they never pass through glass. */
  ccd?: boolean;
  /** More pieces of volume for the buoyancy (the inside of a vessel, which its wall pieces do not cover). */
  samples?: Sample[];
};

/** The leaning speed with the arrow keys, rad/s, and with Shift (for drops). */
export const LEAN_SPEED = 1.1;
export const LEAN_SPEED_FINE = 0.28;
/** The most a body can be leaned in the hand: a little less than upside down. */
export const LEAN_MAX = 2.9;
export const TURN_SPEED = 1.6;
/** How fast the hand gets a body to where it should be: time constants (s) and the largest speeds (m/s, rad/s). */
const HAND = { follow: 0.035, turn: 0.05, speed: 2.5, spin: 14 };
/** The hand itself moves like a real arm: a critically damped spring of this frequency (rad/s), never faster than
REACH m/s and never accelerating more than PUSH m/s² (a sudden jump of the cursor does not throw the water out). */
const ARM = { omega: 14, reach: 1.5, push: 12 };
/** A body that moves slower than this (m/s, rad/s) for REST_TIME seconds is at rest. */
const STILL = { speed: 0.004, spin: 0.05 };
const REST_TIME = 0.15;
/** A body put down is lowered this fast (m/s), for at most PLACE_TIME seconds. */
const PLACE_SPEED = 0.25;
const PLACE_TIME = 1.5;

const UP = new THREE.Vector3(0, 1, 0);

function partSamples(part: Part): Sample[] {
  const out: Sample[] = [];
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(...(part.at ?? [0, 0, 0])),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...(part.turn ?? [0, 0, 0]))),
    new THREE.Vector3(1, 1, 1),
  );
  const point = new THREE.Vector3();
  if (part.kind === "box") {
    const [w, h, d] = part.size;
    const n = [w, h, d].map((s) => Math.max(1, Math.round(s / 5)));
    const volume = (w * h * d) / (n[0] * n[1] * n[2]);
    for (let i = 0; i < n[0]; i += 1)
      for (let j = 0; j < n[1]; j += 1)
        for (let k = 0; k < n[2]; k += 1) {
          point.set(((i + 0.5) / n[0] - 0.5) * w, ((j + 0.5) / n[1] - 0.5) * h, ((k + 0.5) / n[2] - 0.5) * d).applyMatrix4(matrix);
          out.push([point.x, point.y, point.z, volume]);
        }
    return out;
  }
  const { radius, height } = part;
  const layers = Math.max(1, Math.round(height / 5));
  const rings = Math.max(1, Math.round(radius / 5));
  for (let j = 0; j < layers; j += 1) {
    for (let r = 0; r < rings; r += 1) {
      const r0 = (r / rings) * radius;
      const r1 = ((r + 1) / rings) * radius;
      const count = r === 0 ? 1 : Math.max(6, Math.round((2 * Math.PI * (r0 + r1)) / 2 / 5));
      const volume = (Math.PI * (r1 * r1 - r0 * r0) * (height / layers)) / count;
      for (let a = 0; a < count; a += 1) {
        const angle = (a / count) * Math.PI * 2;
        const rho = r === 0 ? 0 : (r0 + r1) / 2;
        point.set(rho * Math.cos(angle), ((j + 0.5) / layers - 0.5) * height, rho * Math.sin(angle)).applyMatrix4(matrix);
        out.push([point.x, point.y, point.z, volume]);
      }
    }
  }
  return out;
}

/** The small balls a round foot stands on, mm: their radius and the most of them round a foot. */
const FOOT = { ball: 0.6, most: 24 };

/**
The colliders of a part. A round part is a cylinder standing on a ring of small balls at its rim: the engine keeps such a
foot still on a table, while a flat round face makes it rock by itself (and a glass that gains energy from nowhere is
not physics).
*/
function collidersFor(part: Part): Engine.ColliderDesc[] {
  const centre = new THREE.Vector3(...(part.at ?? [0, 0, 0]));
  const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(part.turn ?? [0, 0, 0])));
  const placed = (desc: Engine.ColliderDesc, at: V3, mass: number): Engine.ColliderDesc => {
    const offset = new THREE.Vector3(...at).applyQuaternion(turn).add(centre).multiplyScalar(MM);
    desc.setTranslation(offset.x, offset.y, offset.z);
    desc.setRotation({ x: turn.x, y: turn.y, z: turn.z, w: turn.w });
    return desc.setMass(mass);
  };
  if (part.kind === "box") {
    const [w, h, d] = part.size.map((s) => (s * MM) / 2);
    const round = Math.min(part.round ?? 0, Math.min(w, h, d) / MM - 0.05) * MM;
    return [placed(round > 0 ? RAPIER.ColliderDesc.roundCuboid(w - round, h - round, d - round, round) : RAPIER.ColliderDesc.cuboid(w, h, d), [0, 0, 0], part.mass)];
  }
  const lift = Math.min(FOOT.ball, part.height / 4);
  const half = (part.height - lift) / 2;
  const out = [placed(RAPIER.ColliderDesc.cylinder(half * MM, part.radius * MM), [0, lift / 2, 0], part.mass * 0.95)];
  const count = Math.min(FOOT.most, Math.max(8, Math.round((2 * Math.PI * part.radius) / 6)));
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2;
    const rho = part.radius - lift;
    out.push(placed(RAPIER.ColliderDesc.ball(lift * MM), [rho * Math.cos(a), -part.height / 2 + lift, rho * Math.sin(a)], (part.mass * 0.05) / count));
  }
  return out;
}

export class LabBody {
  readonly group = new THREE.Group();
  /** Where the origin of the body is in the scene (metres) and how it is turned, as the engine says. */
  readonly position = new THREE.Vector3();
  readonly quaternion = new THREE.Quaternion();
  /** In the hand: the turn the hand gives about the vertical axis (rad), and the lean (the top goes toward (x, z), rad). */
  yaw = 0;
  readonly lean = new THREE.Vector2();
  state: "rest" | "held" | "placing" | "falling" = "rest";
  /** While held: the point of the body (its frame, metres) the hand holds, and where the hand is and goes. */
  readonly pivot = new THREE.Vector3();
  readonly hand = new THREE.Vector3();
  readonly handGoal = new THREE.Vector3();
  private readonly handSpeed = new THREE.Vector3();
  /** Pressable parts (keys of a calculator): called with the id of the part and whether it goes down. */
  press?: (id: string, down: boolean) => void;
  /** The mass of the body without what it holds, kg. */
  readonly mass: number;
  /** The pieces of the volume of the body in its frame, metres and m³: x, y, z, volume. */
  readonly samples: Float32Array;
  rigid: Engine.RigidBody | null = null;
  readonly colliders: Engine.Collider[] = [];
  private still = 0;
  private placingTime = 0;
  private load = { mass: 0, x: 0, y: 0, z: 0 };

  constructor(readonly spec: BodySpec) {
    this.group.userData.body = this;
    this.group.name = spec.name;
    this.mass = spec.parts.reduce((sum, part) => sum + part.mass, 0);
    const all = [...spec.parts.flatMap(partSamples), ...(spec.samples ?? [])];
    this.samples = new Float32Array(all.length * 4);
    all.forEach(([x, y, z, v], i) => this.samples.set([x * MM, y * MM, z * MM, v * MM * MM * MM], i * 4));
  }

  /** Makes the rigid body of this object in the world, where the object is now. */
  attach(world: Engine.World): void {
    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(this.position.x, this.position.y, this.position.z)
      .setRotation({ x: this.quaternion.x, y: this.quaternion.y, z: this.quaternion.z, w: this.quaternion.w })
      .setCcdEnabled(Boolean(this.spec.ccd))
      // Air and the table damp a little; a body never slides for ever.
      .setLinearDamping(0.05)
      .setAngularDamping(0.15);
    this.rigid = world.createRigidBody(desc);
    for (const part of this.spec.parts) {
      for (const desc of collidersFor(part)) {
        const collider = world.createCollider(desc.setFriction(this.spec.surface.friction).setRestitution(this.spec.surface.restitution), this.rigid);
        this.colliders.push(collider);
      }
    }
    if (this.spec.ccd) this.rigid.setSoftCcdPrediction(0.01);
  }

  /** Puts the body upright on the table at (x, z) (metres), turned by `yaw`, standing still. */
  place(x: number, z: number, yaw = 0, y = 0): void {
    this.yaw = yaw;
    this.lean.set(0, 0);
    this.orient();
    this.position.set(x, y, z);
    this.state = "rest";
    this.still = REST_TIME;
    if (this.rigid) {
      this.rigid.setTranslation({ x, y, z }, true);
      this.rigid.setRotation({ x: this.quaternion.x, y: this.quaternion.y, z: this.quaternion.z, w: this.quaternion.w }, true);
      this.rigid.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.rigid.setAngvel({ x: 0, y: 0, z: 0 }, true);
      this.rigid.setGravityScale(1, true);
    }
    this.apply();
  }

  /** The turn asked by the hand (yaw and lean) as a quaternion, written to `quaternion` when no engine body is there. */
  target(out = new THREE.Quaternion()): THREE.Quaternion {
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, this.yaw);
    const angle = this.lean.length();
    if (angle < 1e-6) return out.copy(turn);
    // Leaning the top toward the direction d is turning about the axis up × d.
    const axis = new THREE.Vector3(this.lean.y, 0, -this.lean.x).normalize();
    return out.setFromAxisAngle(axis, angle).multiply(turn);
  }

  /** Sets the turn of the body from yaw and lean (only before the engine body is made, or for the tests). */
  orient(): void {
    this.target(this.quaternion);
  }

  /** Reads the yaw and the lean back from the turn of the body (when it is taken in the hand as it lies). */
  private readTurn(): void {
    const up = UP.clone().applyQuaternion(this.quaternion);
    const angle = Math.acos(Math.min(1, Math.max(-1, up.y)));
    const horizontal = Math.hypot(up.x, up.z);
    if (angle < 1e-6 || horizontal < 1e-9) this.lean.set(0, 0);
    else this.lean.set((up.x / horizontal) * Math.min(angle, LEAN_MAX), (up.z / horizontal) * Math.min(angle, LEAN_MAX));
    this.yaw = 0;
    const lean = this.target();
    const twist = lean.invert().multiply(this.quaternion);
    this.yaw = 2 * Math.atan2(twist.y, twist.w);
  }

  /** The point of the body (frame of the body, metres) in the scene. */
  toWorld(local: THREE.Vector3): THREE.Vector3 {
    return local.clone().applyQuaternion(this.quaternion).add(this.position);
  }

  /** A point of the scene in the frame of the body, metres. */
  toLocal(world: THREE.Vector3): THREE.Vector3 {
    return world.clone().sub(this.position).applyQuaternion(this.quaternion.clone().invert());
  }

  /** The angle between the axis of the body and the vertical, rad. */
  tilt(): number {
    return Math.acos(Math.min(1, Math.max(-1, UP.clone().applyQuaternion(this.quaternion).y)));
  }

  /** The middle of the body on its axis, in the scene (metres). */
  middle(): THREE.Vector3 {
    return this.toWorld(new THREE.Vector3(0, (this.spec.height * MM) / 2, 0));
  }

  /** The velocity of a point of the scene that moves with the body, m/s. */
  velocityAt(point: THREE.Vector3): THREE.Vector3 {
    if (!this.rigid) return new THREE.Vector3();
    const v = this.rigid.velocityAtPoint({ x: point.x, y: point.y, z: point.z });
    return new THREE.Vector3(v.x, v.y, v.z);
  }

  /** Reads the place and the turn from the engine and writes them to the picture. */
  sync(): void {
    if (this.rigid) {
      const t = this.rigid.translation();
      const r = this.rigid.rotation();
      this.position.set(t.x, t.y, t.z);
      this.quaternion.set(r.x, r.y, r.z, r.w);
    }
    this.apply();
  }

  apply(): void {
    this.group.position.copy(this.position);
    this.group.quaternion.copy(this.quaternion);
    this.group.updateMatrixWorld(true);
  }

  /** Takes the body at `point` (in the scene): the hand raises it by the lift and drives it from now on. */
  grab(point: THREE.Vector3): void {
    this.sync();
    this.readTurn();
    this.state = "held";
    this.pivot.copy(this.toLocal(point));
    this.hand.copy(point);
    this.handSpeed.set(0, 0, 0);
    this.handGoal.copy(point);
    this.handGoal.y += this.spec.lift * MM;
    this.rigid?.setGravityScale(0, true);
    this.rigid?.wakeUp();
  }

  /**
  Lets go. A body held nearly upright is put down as a hand puts it down: lowered slowly until it stands on something,
  then let go (`placing`). A body held at a lean, or thrown, is simply let go: it keeps the speed of the hand and falls.
  */
  release(): void {
    if (this.state !== "held") return;
    this.still = 0;
    if (this.lean.length() < 0.12 && this.rigid) {
      this.state = "placing";
      this.lean.set(0, 0);
      this.placingTime = 0;
      this.hand.copy(this.toWorld(this.pivot));
      return;
    }
    this.letGo();
  }

  /** The hand opens: from now on only gravity and the contacts move the body. */
  private letGo(): void {
    this.state = "falling";
    this.rigid?.setGravityScale(1, true);
  }

  /**
  While a body is being put down: the hand goes down at PLACE_SPEED and the body with it; as soon as the body stays
  behind the hand (it stands on something) or after PLACE_TIME, the hand opens.
  */
  private place_(seconds: number): void {
    if (!this.rigid) return;
    this.placingTime += seconds;
    // The hand keeps going down; the body standing on something stops (it stays more than a centimetre behind).
    const held = this.toWorld(this.pivot).y;
    if (this.hand.y < held - 0.012 || this.placingTime > PLACE_TIME) {
      this.rigid.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.rigid.setAngvel({ x: 0, y: 0, z: 0 }, true);
      this.letGo();
      return;
    }
    this.hand.y -= PLACE_SPEED * seconds;
    this.handSpeed.set(0, 0, 0);
    this.handGoal.copy(this.hand);
    this.state = "held";
    this.drive(seconds);
    this.state = "placing";
  }

  /** Leans the body in the hand by the vector (rad) in the scene, with the lean kept below the limit. */
  leanBy(dx: number, dz: number): void {
    this.lean.x += dx;
    this.lean.y += dz;
    if (this.lean.length() > LEAN_MAX) this.lean.setLength(LEAN_MAX);
  }

  /** Stands the body in the hand upright step by step (the R key); the hand rises so that the foot clears the table. */
  straighten(seconds: number): void {
    const angle = this.lean.length();
    if (angle > 0) this.lean.setLength(Math.max(0, angle - 2.2 * seconds));
    this.handGoal.y = Math.max(this.handGoal.y, this.pivot.y + 0.008);
  }

  /** One step of the engine is coming: the hand sets the speeds that take the body to the place and turn it should have. */
  drive(seconds: number): void {
    if (this.state === "placing") {
      this.place_(seconds);
      return;
    }
    if (this.state !== "held" || !this.rigid) return;
    const push = this.handGoal.clone().sub(this.hand).multiplyScalar(ARM.omega * ARM.omega).addScaledVector(this.handSpeed, -2 * ARM.omega);
    if (push.length() > ARM.push) push.setLength(ARM.push);
    this.handSpeed.addScaledVector(push, seconds);
    if (this.handSpeed.length() > ARM.reach) this.handSpeed.setLength(ARM.reach);
    this.hand.addScaledVector(this.handSpeed, seconds);
    const goal = this.target();
    const t = this.rigid.translation();
    const r = this.rigid.rotation();
    const now = new THREE.Quaternion(r.x, r.y, r.z, r.w);
    const place = this.pivot.clone().applyQuaternion(goal).negate().add(this.hand);
    const v = place.sub(new THREE.Vector3(t.x, t.y, t.z)).divideScalar(HAND.follow);
    if (v.length() > HAND.speed) v.setLength(HAND.speed);
    const error = goal.multiply(now.invert());
    if (error.w < 0) error.set(-error.x, -error.y, -error.z, -error.w);
    const half = Math.acos(Math.min(1, error.w));
    const s = Math.sin(half);
    const w = s > 1e-9 ? new THREE.Vector3(error.x / s, error.y / s, error.z / s).multiplyScalar((2 * half) / HAND.turn) : new THREE.Vector3();
    if (w.length() > HAND.spin) w.setLength(HAND.spin);
    this.rigid.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
    this.rigid.setAngvel({ x: w.x, y: w.y, z: w.z }, true);
  }

  /** After a step: is the body still moving? A body still for a moment is at rest. Returns whether it moves. */
  settle(seconds: number): boolean {
    if (!this.rigid || this.state === "held" || this.state === "placing") return this.state === "held" || this.state === "placing";
    const v = this.rigid.linvel();
    const w = this.rigid.angvel();
    const moving = !this.rigid.isSleeping() && (Math.hypot(v.x, v.y, v.z) > STILL.speed || Math.hypot(w.x, w.y, w.z) > STILL.spin);
    this.still = moving ? 0 : this.still + seconds;
    this.state = this.still >= REST_TIME ? "rest" : "falling";
    return moving;
  }

  /**
  What the body holds (the water of a vessel) as an extra mass (kg) at a point of its frame (metres). The engine then
  feels a full jug heavier and its centre of mass where the water is.
  */
  setLoad(mass: number, x: number, y: number, z: number): void {
    if (!this.rigid) return;
    const l = this.load;
    if (Math.abs(mass - l.mass) < 1e-4 && Math.hypot(x - l.x, y - l.y, z - l.z) < 5e-4) return;
    this.load = { mass, x, y, z };
    // Liquid does not turn with its vessel: only a small moment of inertia of its own.
    const inertia = mass * 1e-4;
    this.rigid.setAdditionalMassProperties(mass, { x, y, z }, { x: inertia, y: inertia, z: inertia }, { x: 0, y: 0, z: 0, w: 1 }, false);
  }

  /** The total mass the engine feels, kg. */
  totalMass(): number {
    return this.rigid ? this.rigid.mass() : this.mass;
  }
}

/**
The wall of a round vessel as small slabs: for every band of height and every sector of the circle, a box whose inner
face lies on the inner surface (tilted with it where the vessel widens or narrows) and which is `thick` mm thick (at
least 2.5 mm, so small things never pass through). The slabs of a sector overlap their neighbours a little outside.
*/
export function latheWall(
  inner: (y: number) => number,
  from: number,
  to: number,
  options: { bands: number; sectors: number; mass: number; thick: number },
): Part[] {
  const parts: Part[] = [];
  const { bands, sectors } = options;
  const thick = Math.max(options.thick, 2.5);
  const pieces = bands * sectors;
  for (let b = 0; b < bands; b += 1) {
    const y0 = from + ((to - from) * b) / bands;
    const y1 = from + ((to - from) * (b + 1)) / bands;
    const r0 = inner(y0);
    const r1 = inner(y1);
    // The inner line of the band leans out by phi where the vessel widens.
    const phi = Math.atan2(r1 - r0, y1 - y0);
    const length = Math.hypot(r1 - r0, y1 - y0);
    const rc = (r0 + r1) / 2 + (thick / 2) * Math.cos(phi);
    const yc = (y0 + y1) / 2 - (thick / 2) * Math.sin(phi);
    const width = 2 * (Math.max(r0, r1) + thick) * Math.tan(Math.PI / sectors);
    for (let s = 0; s < sectors; s += 1) {
      const a = ((s + 0.5) / sectors) * Math.PI * 2;
      parts.push({
        kind: "box",
        size: [thick, length, width],
        at: [rc * Math.cos(a), yc, rc * Math.sin(a)],
        // First lean the slab out (about its tangent), then turn it to its place round the axis.
        turn: [0, -a, -phi],
        mass: options.mass / pieces,
      });
    }
  }
  return parts;
}
