/*
This file joins the bodies of a lab table: a hinge (turns about one axis), a ball joint (turns any way about a point), a
thread (keeps two points no farther apart than its length and never pushes), a spring (Hooke's law F = k·Δl, with real
damping only if asked), and a pulley (an ideal block: one thread over a fixed wheel, the same tension on both sides).
"Nothing" (null) as the other body means the stand: a point fixed to the table.
Hinges, ball joints and threads are the engine's own joints. The engine solves them softly and loses a little energy
on every swing (a pendulum of 60° swings to 58° in 20 s; the loss halves when its iterations double). So a body that
hangs alone on a joint to the stand can be swung by an exact model instead (`precise`): the rigid body about a fixed
point, Runge–Kutta of the 4th order with the step of the engine, gravity and air drag. The engine still holds the body
and the joint: as soon as the body touches anything, is taken by the hand, dips into water, or its thread goes slack, the
engine takes over; when the body is free again, the exact model starts from where the engine left it.
The spring and the pulley are forces set before every step: the engine splits a step into numSolverIterations substeps
and uses the same force in all of them, so a force from the position at the start of the step is late and pumps energy
in. Taken at the position the body will have (1 − 1/N)/2 of a step later, a spring keeps its energy exactly (tested).
Points are given in the scene (metres) where the bodies stand now; the joint keeps them in the frames of the bodies.
Edit this file when a new kind of joint is needed (a slider, a gear, a rope over two pulleys).
Copy a class here as a starting point for a new joint; tests are in joints.test.ts.
*/

import * as THREE from "three";
import type { LabBody } from "./LabBody";
import type { LabWorld } from "./LabWorld";
import { AIR, type Engine, G, RAPIER } from "./physics";

/** Something that joins bodies and acts between the steps of the engine. */
export interface Link {
  /** The bodies it joins (null is the stand). */
  readonly bodies: (LabBody | null)[];
  /** Before a step of the engine: set the forces (the forces of the bodies were cleared just before). */
  beforeStep?(seconds: number): void;
  /** After a step, before the bodies read their place: correct what the engine did. */
  afterStep?(seconds: number): void;
  /** The world was restored from a snapshot: take its objects again. */
  rebind?(world: Engine.World): void;
  save?(): unknown;
  load?(saved: unknown): void;
}

const UP = new THREE.Vector3(0, 1, 0);
const GRAVITY = new THREE.Vector3(0, -G, 0);

const vec = (v: { x: number; y: number; z: number }): THREE.Vector3 => new THREE.Vector3(v.x, v.y, v.z);

/** The point of the body (its frame) at the point of the scene where it is now. */
function localPoint(body: LabBody | null, point: THREE.Vector3): THREE.Vector3 {
  return body ? body.toLocal(point) : point.clone();
}

/** Where a point of a body (its frame) is in the scene now; for the stand the point itself. */
function worldPoint(body: LabBody | null, local: THREE.Vector3): THREE.Vector3 {
  if (!body?.rigid) return local.clone();
  const t = body.rigid.translation();
  const r = body.rigid.rotation();
  return local
    .clone()
    .applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w))
    .add(vec(t));
}

/** The velocity of a point of the scene that moves with the body (0 for the stand and fixed bodies). */
function pointVelocity(body: LabBody | null, point: THREE.Vector3): THREE.Vector3 {
  if (!body?.rigid || body.rigid.isFixed()) return new THREE.Vector3();
  return vec(body.rigid.velocityAtPoint(point));
}

/** The lead of a force (in steps) that makes it act as if in the middle of the substeps: (1 − 1/N)/2. */
export function forceLead(world: Engine.World): number {
  return (1 - 1 / world.numSolverIterations) / 2;
}

/** 1/m_eff of a body pushed at the point along u: 1/m + (r×u)·I⁻¹(r×u). Zero for the stand and fixed bodies. */
function inverseMassAlong(body: LabBody | null, point: THREE.Vector3, u: THREE.Vector3): number {
  const rigid = body?.rigid;
  if (!rigid || rigid.isFixed() || rigid.mass() <= 0) return 0;
  const r = point.clone().sub(vec(rigid.worldCom()));
  const ru = r.cross(u);
  const e = rigid.effectiveWorldInvInertia().elements;
  // Upper triangle, row major: m11 m12 m13 m22 m23 m33.
  const iru = new THREE.Vector3(e[0] * ru.x + e[1] * ru.y + e[2] * ru.z, e[1] * ru.x + e[3] * ru.y + e[4] * ru.z, e[2] * ru.x + e[4] * ru.y + e[5] * ru.z);
  return rigid.invMass() + ru.dot(iru);
}

export type JointKind = "hinge" | "ball" | "thread";

/** A joint of the engine: hinge, ball joint or thread. */
export class Joint implements Link {
  readonly bodies: (LabBody | null)[];
  joint: Engine.ImpulseJoint;
  /** The joined points in the frames of the two bodies (the stand: the scene), metres. */
  readonly anchors: [THREE.Vector3, THREE.Vector3];

  constructor(
    private readonly lab: LabWorld,
    readonly kind: JointKind,
    readonly a: LabBody,
    readonly b: LabBody | null,
    atA: THREE.Vector3,
    atB: THREE.Vector3,
    /** A hinge: its axis in the scene. A thread: its length (m). */
    readonly options: { axis?: THREE.Vector3; length?: number } = {},
  ) {
    this.bodies = [a, b];
    this.anchors = [localPoint(a, atA), localPoint(b, atB)];
    const [p, q] = this.anchors;
    let data: Engine.JointData;
    if (kind === "hinge") {
      const axis = (options.axis ?? new THREE.Vector3(0, 0, 1)).clone().normalize();
      const axisA = axis.clone().applyQuaternion(a.quaternion.clone().invert());
      const axisB = b ? axis.clone().applyQuaternion(b.quaternion.clone().invert()) : axis;
      data = RAPIER.JointData.revoluteWithAxes(p, q, axisA, axisB);
    } else if (kind === "ball") {
      data = RAPIER.JointData.spherical(p, q);
    } else {
      data = RAPIER.JointData.rope(options.length ?? atA.distanceTo(atB), p, q);
    }
    // The stand side goes first: the engine wants a body there; the stand is a fixed body of the world.
    this.joint = lab.world.createImpulseJoint(data, a.rigid!, b?.rigid ?? lab.ground(), true);
  }

  /** The length of a thread, m (for a hinge or a ball joint 0). */
  get length(): number {
    return this.kind === "thread" ? (this.options.length ?? 0) : 0;
  }

  /** The two joined points in the scene now (to draw a thread). */
  ends(): [THREE.Vector3, THREE.Vector3] {
    return [worldPoint(this.a, this.anchors[0]), worldPoint(this.b, this.anchors[1])];
  }

  rebind(world: Engine.World): void {
    this.joint = world.getImpulseJoint(this.joint.handle);
  }

  /** Removes the joint from the world. */
  remove(): void {
    this.lab.world.removeImpulseJoint(this.joint, true);
    this.lab.unlink(this);
  }
}

/** A hinge between the body and the other (null: the stand) at the point of the scene, turning about the axis. */
export function hinge(lab: LabWorld, body: LabBody, at: THREE.Vector3, axis: THREE.Vector3, other: LabBody | null = null): Joint {
  return lab.link(new Joint(lab, "hinge", body, other, at, at, { axis }));
}

/** A ball joint between the body and the other (null: the stand) at the point of the scene. */
export function ballJoint(lab: LabWorld, body: LabBody, at: THREE.Vector3, other: LabBody | null = null): Joint {
  return lab.link(new Joint(lab, "ball", body, other, at, at));
}

/** A thread from the point `at` of the body to the point `to` of the other (null: the stand); length: as far apart as they are now. */
export function thread(lab: LabWorld, body: LabBody, at: THREE.Vector3, other: LabBody | null, to: THREE.Vector3, length = at.distanceTo(to)): Joint {
  return lab.link(new Joint(lab, "thread", body, other, at, to, { length }));
}

/**
A spring between two points: Hooke's force k·(l − rest) along it (it pulls when stretched and pushes when squeezed), and
the damping c·(speed of stretching) if c is given (a real spring rings for a long time: c = 0 by default).
*/
export class Spring implements Link {
  readonly bodies: (LabBody | null)[];
  readonly anchors: [THREE.Vector3, THREE.Vector3];

  constructor(
    private readonly lab: LabWorld,
    readonly a: LabBody,
    atA: THREE.Vector3,
    readonly b: LabBody | null,
    atB: THREE.Vector3,
    /** N/m */
    readonly stiffness: number,
    /** m */
    readonly rest: number = atA.distanceTo(atB),
    /** N·s/m */
    readonly damping = 0,
  ) {
    this.bodies = [a, b];
    this.anchors = [localPoint(a, atA), localPoint(b, atB)];
  }

  ends(): [THREE.Vector3, THREE.Vector3] {
    return [worldPoint(this.a, this.anchors[0]), worldPoint(this.b, this.anchors[1])];
  }

  /** The length of the spring now, m. */
  get length(): number {
    const [p, q] = this.ends();
    return p.distanceTo(q);
  }

  beforeStep(seconds: number): void {
    const lead = forceLead(this.lab.world) * seconds;
    const [p, q] = this.ends();
    const vp = pointVelocity(this.a, p);
    const vq = pointVelocity(this.b, q);
    // Where the ends will be in the middle of the substeps.
    const pp = p.clone().addScaledVector(vp, lead);
    const qq = q.clone().addScaledVector(vq, lead);
    const d = qq.clone().sub(pp);
    const length = d.length();
    if (length < 1e-9) return;
    d.divideScalar(length);
    const stretching = vq.clone().sub(vp).dot(d);
    const force = this.stiffness * (length - this.rest) + this.damping * stretching;
    const f = d.multiplyScalar(force);
    // The lever of the force is taken at the same moment as the force: the point turned on by ω×r·lead.
    this.push(this.a, p, vp, f, lead);
    this.push(this.b, q, vq, f.clone().negate(), lead);
  }

  /** Applies the force to the body at the point turned on by `lead` seconds about its centre of mass. */
  private push(body: LabBody | null, point: THREE.Vector3, velocity: THREE.Vector3, force: THREE.Vector3, lead: number): void {
    const rigid = body?.rigid;
    if (!rigid || rigid.isFixed()) return;
    const at = point.clone().addScaledVector(velocity.clone().sub(vec(rigid.linvel())), lead);
    rigid.addForceAtPoint(force, at, true);
  }
}

/** A spring between the point of the body and the point of the other (null: the stand), points in the scene. */
export function spring(
  lab: LabWorld,
  body: LabBody,
  at: THREE.Vector3,
  other: LabBody | null,
  to: THREE.Vector3,
  stiffness: number,
  options: { rest?: number; damping?: number } = {},
): Spring {
  return lab.link(new Spring(lab, body, at, other, to, stiffness, options.rest ?? at.distanceTo(to), options.damping ?? 0));
}

/**
An ideal pulley (a fixed block): a wheel of radius r about a fixed axis, and one thread over it from a point of one body
to a point of the other. The wheel has no mass and no friction, the thread does not stretch: the tension is the same on
both sides and only pulls. Each step the tension is the one that keeps the thread its length after the step (the
engine then moves the bodies with it, together with their contacts and gravity). The thread leaves the wheel at the side
of each body (its strands are meant to hang down from the wheel).
*/
export class Pulley implements Link {
  readonly bodies: (LabBody | null)[];
  readonly anchors: [THREE.Vector3, THREE.Vector3];
  /** The length of the thread from body to body, m, without the part on the wheel (that part does not change). */
  readonly length: number;
  /** The tension of the last step, N. */
  tension = 0;
  private readonly side: THREE.Vector3;

  constructor(
    private readonly lab: LabWorld,
    readonly centre: THREE.Vector3,
    readonly radius: number,
    axis: THREE.Vector3,
    readonly a: LabBody,
    atA: THREE.Vector3,
    readonly b: LabBody,
    atB: THREE.Vector3,
    /** The length of the thread without the part on the wheel, m; as long as the strands are now when not given. */
    length?: number,
  ) {
    this.bodies = [a, b];
    this.anchors = [localPoint(a, atA), localPoint(b, atB)];
    this.side = axis.clone().normalize().cross(UP).normalize();
    if (this.side.lengthSq() < 0.5) throw new Error("The axis of a pulley must be horizontal");
    this.length = length ?? this.strands().reduce((sum, strand) => sum + strand.length, 0);
  }

  /** Where the thread leaves the wheel toward a point of the scene. */
  private leaves(point: THREE.Vector3): THREE.Vector3 {
    const s = Math.sign(point.clone().sub(this.centre).dot(this.side)) || 1;
    return this.centre.clone().addScaledVector(this.side, s * this.radius);
  }

  /** Both strands: the point on the body, the unit vector from it toward the wheel, the length. */
  strands(): { point: THREE.Vector3; u: THREE.Vector3; length: number }[] {
    return [this.a, this.b].map((body, i) => {
      const point = worldPoint(body, this.anchors[i]);
      const u = this.leaves(point).sub(point);
      const length = u.length();
      return { point, u: u.divideScalar(length || 1), length };
    });
  }

  beforeStep(seconds: number): void {
    const strands = this.strands();
    const total = strands.reduce((sum, s) => sum + s.length, 0);
    const error = total - this.length;
    let speed = 0;
    let inverse = 0;
    strands.forEach(({ point, u }, i) => {
      const body = [this.a, this.b][i];
      const rigid = body.rigid;
      if (!rigid || rigid.isFixed()) return;
      // The velocity of the point after the step without the thread: gravity and the forces already set (air, water).
      const free = pointVelocity(body, point)
        .addScaledVector(GRAVITY, seconds * rigid.gravityScale())
        .addScaledVector(vec(rigid.userForce()), seconds * rigid.invMass());
      speed += u.dot(free);
      inverse += inverseMassAlong(body, point, u);
    });
    if (inverse <= 0) return;
    // Without tension the thread would lengthen at −speed (each body moves away from the wheel); the tension T makes it
    // lengthen at −speed − T·dt·Σ(1/m) instead, and it must come to −β·error/dt: a stretched thread is brought back
    // softly, a slack one may close up within the step but not beyond. A thread only pulls: T ≥ 0.
    const beta = error > 0 ? 0.2 : 1;
    this.tension = Math.max(0, (-speed + (beta * error) / seconds) / (seconds * inverse));
    if (this.tension === 0) return;
    strands.forEach(({ point, u }, i) => {
      const rigid = [this.a, this.b][i].rigid;
      if (rigid && !rigid.isFixed()) rigid.addForceAtPoint(u.clone().multiplyScalar(this.tension), point, true);
    });
  }
}

/** An ideal pulley at `centre` (scene), radius and horizontal axis, with a thread from the point of one body to the point of the other. */
export function pulley(
  lab: LabWorld,
  centre: THREE.Vector3,
  radius: number,
  axis: THREE.Vector3,
  a: LabBody,
  atA: THREE.Vector3,
  b: LabBody,
  atB: THREE.Vector3,
  length?: number,
): Pulley {
  return lab.link(new Pulley(lab, centre, radius, axis, a, atA, b, atB, length));
}

type PivotState = { active: boolean; q: THREE.Quaternion; spin: THREE.Vector3 };

/**
The exact model of a body hanging alone on a hinge, a ball joint or a thread to the stand: a rigid body turning about the
fixed point. The state is the turn q and the angular momentum about the point, L; dL/dt = torque of gravity and of the air
drag on the centre of mass, ω = I⁻¹L with I about the point (Steiner), Runge–Kutta of the 4th order with the step of
the engine. A hinge keeps only the turn about its axis.
Losses of a real suspension can be added: `friction` (1/s) takes −friction·L (the thread bends and rubs in the clamp, the
stand trembles), `spinDrag` (N·m·s²) is a torque −spinDrag·|ω|·ω (the thread drawn through the air).
When the model takes the body from the engine (at the start, after a contact, when a slack thread snaps tight), it keeps
the angular momentum about the pivot of everything the body does (its flight and its spin): the pull of the joint goes
through the pivot and cannot change it. The body is turned to hang along the joint.
*/
export class PrecisePivot implements Link {
  readonly bodies: (LabBody | null)[];
  /** The exact model drives the body now (false: the engine does). */
  active = false;
  /** Why the engine drives it now, for the tests and the debugger. */
  reason = "start";
  private q = new THREE.Quaternion();
  /** Angular momentum about the pivot, scene frame. */
  private momentum = new THREE.Vector3();
  /** Pivot in the scene, the centre of mass and the origin of the body from the pivot in the frame of the body. */
  private readonly pivot: THREE.Vector3;
  private readonly com = new THREE.Vector3();
  private readonly origin = new THREE.Vector3();
  /** Inertia about the pivot in the frame of the body, and its inverse. */
  private readonly inertia = new THREE.Matrix3();
  private readonly inverse = new THREE.Matrix3();
  /** A hinge: its axis in the frame of the body. */
  private readonly axis: THREE.Vector3 | null;
  private readonly mass: number;
  /** Inertia about the centre of mass in the frame of the body (for the spin the body brings from the engine). */
  private readonly centreInertia = new THREE.Matrix3();

  constructor(
    private readonly lab: LabWorld,
    readonly joint: Joint,
    readonly losses: { friction?: number; spinDrag?: number } = {},
  ) {
    if (joint.b !== null) throw new Error("The exact model is for a body hanging on the stand");
    const body = joint.a;
    const rigid = body.rigid!;
    this.bodies = [body];
    this.pivot = joint.anchors[1].clone();
    // The pivot in the frame of the body: on a hinge or a ball joint the joined point itself, on a taut thread the far
    // end of the thread (the body and the thread swing as one).
    const local = body.toLocal(this.pivot);
    this.mass = rigid.mass();
    this.com.copy(vec(rigid.localCom())).sub(local);
    this.origin.copy(local).negate();
    // Inertia about the centre of mass in the frame of the body: R·diag(principal)·Rᵀ.
    const p = vec(rigid.principalInertia());
    const f = rigid.principalInertiaLocalFrame();
    const r = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(f.x, f.y, f.z, f.w)));
    const centre = r
      .clone()
      .multiply(new THREE.Matrix3().set(p.x, 0, 0, 0, p.y, 0, 0, 0, p.z))
      .multiply(r.clone().transpose());
    const c = this.com;
    const c2 = c.lengthSq();
    const steiner = new THREE.Matrix3().set(
      c2 - c.x * c.x,
      -c.x * c.y,
      -c.x * c.z,
      -c.y * c.x,
      c2 - c.y * c.y,
      -c.y * c.z,
      -c.z * c.x,
      -c.z * c.y,
      c2 - c.z * c.z,
    );
    this.centreInertia.copy(centre);
    const e = this.inertia.copy(centre).elements;
    steiner.elements.forEach((value, i) => (e[i] += this.mass * value));
    this.inverse.copy(this.inertia).invert();
    this.axis =
      joint.kind === "hinge" ? (joint.options.axis ?? new THREE.Vector3(0, 0, 1)).clone().normalize().applyQuaternion(body.quaternion.clone().invert()) : null;
  }

  /** ω in the scene from the turn and the angular momentum. */
  private omega(q: THREE.Quaternion, momentum: THREE.Vector3): THREE.Vector3 {
    const momentumHere = momentum.clone().applyQuaternion(q.clone().invert());
    const local = this.axis ? this.axis.clone().multiplyScalar(momentumHere.dot(this.axis) / this.axisInertia()) : momentumHere.applyMatrix3(this.inverse);
    return local.applyQuaternion(q);
  }

  private axisInertia(): number {
    const a = this.axis!;
    return a.clone().applyMatrix3(this.inertia).dot(a);
  }

  /** The torque about the pivot (scene): gravity and air drag on the centre of mass. */
  private torque(q: THREE.Quaternion, w: THREE.Vector3): THREE.Vector3 {
    const r = this.com.clone().applyQuaternion(q);
    const force = GRAVITY.clone().multiplyScalar(this.mass);
    const air = this.joint.a.air();
    if (air.drag > 0 && air.area > 0) {
      const v = w.clone().cross(r);
      const speed = v.length();
      force.addScaledVector(v, -0.5 * AIR.density * air.drag * air.area * 1e-6 * speed);
    }
    const t = r.cross(force);
    if (this.axis) {
      const a = this.axis.clone().applyQuaternion(q);
      return a.multiplyScalar(t.dot(a));
    }
    return t;
  }

  private derivative(q: THREE.Quaternion, momentum: THREE.Vector3): { dq: THREE.Quaternion; dL: THREE.Vector3 } {
    const w = this.omega(q, momentum);
    const wq = new THREE.Quaternion(w.x, w.y, w.z, 0).multiply(q);
    const dL = this.torque(q, w);
    // The losses of the suspension: they slow the turning that really happens (on a hinge, about its axis).
    const { friction = 0, spinDrag = 0 } = this.losses;
    if (friction || spinDrag) {
      const loss = momentum.clone().multiplyScalar(-friction).addScaledVector(w, -spinDrag * w.length());
      if (this.axis) {
        const a = this.axis.clone().applyQuaternion(q);
        dL.addScaledVector(a, loss.dot(a));
      } else {
        dL.add(loss);
      }
    }
    return { dq: new THREE.Quaternion(wq.x / 2, wq.y / 2, wq.z / 2, wq.w / 2), dL };
  }

  private advance(seconds: number): void {
    const add = (q: THREE.Quaternion, d: THREE.Quaternion, h: number): THREE.Quaternion =>
      new THREE.Quaternion(q.x + d.x * h, q.y + d.y * h, q.z + d.z * h, q.w + d.w * h).normalize();
    const { q, momentum: L } = this;
    const h = seconds;
    const k1 = this.derivative(q, L);
    const k2 = this.derivative(add(q, k1.dq, h / 2), L.clone().addScaledVector(k1.dL, h / 2));
    const k3 = this.derivative(add(q, k2.dq, h / 2), L.clone().addScaledVector(k2.dL, h / 2));
    const k4 = this.derivative(add(q, k3.dq, h), L.clone().addScaledVector(k3.dL, h));
    const dq = new THREE.Quaternion(
      (k1.dq.x + 2 * k2.dq.x + 2 * k3.dq.x + k4.dq.x) / 6,
      (k1.dq.y + 2 * k2.dq.y + 2 * k3.dq.y + k4.dq.y) / 6,
      (k1.dq.z + 2 * k2.dq.z + 2 * k3.dq.z + k4.dq.z) / 6,
      (k1.dq.w + 2 * k2.dq.w + 2 * k3.dq.w + k4.dq.w) / 6,
    );
    this.q = add(q, dq, h);
    this.momentum = L.clone().addScaledVector(k1.dL.clone().add(k2.dL.clone().multiplyScalar(2)).add(k3.dL.clone().multiplyScalar(2)).add(k4.dL), h / 6);
  }

  /** Takes the state from the engine (when the exact model starts or starts again). */
  private fromEngine(): void {
    const rigid = this.joint.a.rigid!;
    const r = rigid.rotation();
    const turn = new THREE.Quaternion(r.x, r.y, r.z, r.w);
    const centre = vec(rigid.worldCom());
    const arm = centre.clone().sub(this.pivot);
    // Angular momentum about the pivot: the flight of the centre of mass and the spin of the body about it.
    const spin = vec(rigid.angvel()).applyQuaternion(turn.clone().invert()).applyMatrix3(this.centreInertia).applyQuaternion(turn);
    const momentum = arm.clone().cross(vec(rigid.linvel()).multiplyScalar(this.mass)).add(spin);
    // The body hangs along the joint: turn it so its centre of mass lies where the engine put it (a thread may have
    // let it turn on its own while it was slack).
    const now = this.com.clone().applyQuaternion(turn);
    if (now.lengthSq() > 0 && arm.lengthSq() > 0) turn.premultiply(new THREE.Quaternion().setFromUnitVectors(now.normalize(), arm.clone().normalize()));
    this.q.copy(turn);
    if (this.axis) {
      const a = this.axis.clone().applyQuaternion(turn);
      momentum.copy(a.multiplyScalar(momentum.dot(a)));
    }
    this.momentum = momentum;
  }

  /** The body was put somewhere by hand: the model takes it from the engine again on the next step. */
  restart(): void {
    this.active = false;
    this.reason = "start";
  }

  /** Why the engine must drive the body now, or null when the exact model can. */
  private blocked(): string | null {
    const body = this.joint.a;
    if (body.state === "held" || body.state === "placing") return "hand";
    if (body.submerged > 0) return "water";
    if (this.lab.links.some((link) => link !== this && link !== this.joint && link.bodies.includes(body))) return "linked";
    let touching = false;
    for (const collider of body.colliders) {
      this.lab.world.contactPairsWith(collider, (other) => {
        if (touching) return;
        this.lab.world.contactPair(collider, other, (manifold) => {
          if (manifold.numContacts() > 0) touching = true;
        });
      });
    }
    if (touching) return "contact";
    if (this.joint.kind === "thread") {
      // A thread holds only while it is pulled: tension = m·v²/l + m·g·(outward) must stay positive, and it must be taut.
      const rigid = body.rigid!;
      const [a, p] = this.joint.ends();
      const out = a.clone().sub(p);
      const l = out.length();
      if (l < this.joint.length - 1e-4) return "slack";
      out.divideScalar(l);
      const v = vec(rigid.velocityAtPoint(a));
      const radial = v.dot(out);
      const tangential = v.lengthSq() - radial * radial;
      if ((this.mass * tangential) / l + this.mass * GRAVITY.dot(out) <= 0) return "slack";
    }
    return null;
  }

  beforeStep(): void {
    const why = this.blocked();
    if (why) {
      this.active = false;
      this.reason = why;
      return;
    }
    if (!this.active) this.fromEngine();
    this.active = true;
    this.reason = "";
  }

  afterStep(seconds: number): void {
    if (!this.active) return;
    this.advance(seconds);
    const rigid = this.joint.a.rigid!;
    const w = this.omega(this.q, this.momentum);
    const origin = this.pivot.clone().add(this.origin.clone().applyQuaternion(this.q));
    const com = this.com.clone().applyQuaternion(this.q);
    rigid.setTranslation(origin, false);
    rigid.setRotation(this.q, false);
    rigid.setAngvel(w, false);
    rigid.setLinvel(w.clone().cross(com), false);
  }

  save(): PivotState {
    return { active: this.active, q: this.q.clone(), spin: this.momentum.clone() };
  }

  load(saved: unknown): void {
    const s = saved as PivotState;
    this.active = s.active;
    this.q = s.q.clone();
    this.momentum = s.spin.clone();
  }
}

/** Swings the body hanging on the joint (to the stand) by the exact model while it hangs free. */
export function precise(lab: LabWorld, joint: Joint, losses: { friction?: number; spinDrag?: number } = {}): PrecisePivot {
  return lab.link(new PrecisePivot(lab, joint, losses));
}
