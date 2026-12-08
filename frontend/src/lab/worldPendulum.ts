/*
This file is the pendulum of the lab on the common physics engine of DeltaLab (src/lab3d): the ball is a rigid body of
the engine hanging on a thread from the clamp. While the ball hangs free on the tight thread, the exact model of the
engine (`precise` in lab3d/joints.ts: Runge–Kutta of the 4th order) swings it with the air drag on the ball, the air
drag on the thread and the loss in the suspension of physics.ts; while the thread is slack, the engine flies the ball
(gravity and air drag) until the thread snaps tight, which stops the ball's speed along the thread and keeps its angular
momentum about the clamp. The swing is in the plane x–y: x to the right, y up from the suspension point.
The numbers of the model (sizes of the balls, coefficients, the exact period) stay in physics.ts; its PendulumSim and
SlackFlight are the reference the tests compare this file with.
Edit this file when the pendulum of the lab changes how it hangs, flies or loses its swing.
Copy this file as a pattern for putting another experiment of the lab on the common engine.
*/

import * as THREE from "three";
import { precise, type PrecisePivot, type Joint, thread, type Link } from "../lab3d/joints";
import { LabBody, NO_DAMPING, SURFACES } from "../lab3d/LabBody";
import { LabWorld } from "../lab3d/LabWorld";
import { AIR_DENSITY, HOOK, SPHERE_DRAG, SUSPENSION_LOSS, THREAD_DIAMETER, THREAD_DRAG, pivotToCentre, type Bob } from "./physics";

/** The clamp is this high above the floor of the world: the ball never reaches anything else. */
const PIVOT_HEIGHT = 3;
/** The thread counts as slack when it is shorter than its length by more than this, m. */
const SLACK = 2e-4;
/** The world is run in pieces of at most this, s (it keeps at most a few steps of the engine per call). */
const PIECE = 0.04;

/** Watches the thread: the outward speed of the ball at the moment a slack thread snaps tight. */
class SnapWatch implements Link {
  readonly bodies: (LabBody | null)[];
  private slackBefore = false;
  private speedBefore = 0;
  /** The outward speed at the last snap, m/s, until it is read. */
  snapped: number | null = null;

  constructor(private readonly pendulum: WorldPendulum) {
    // It only watches: it joins nothing, so the exact model still swings the ball alone.
    this.bodies = [];
  }

  beforeStep(): void {
    this.slackBefore = this.pendulum.slackNow();
    this.speedBefore = this.pendulum.outwardSpeed();
  }

  afterStep(): void {
    if (this.slackBefore && !this.pendulum.slackNow()) this.snapped = Math.max(this.snapped ?? 0, this.speedBefore);
  }
}

export class WorldPendulum {
  readonly lab: LabWorld;
  readonly ball: LabBody;
  readonly rope: Joint;
  readonly exact: PrecisePivot;
  private readonly watch: SnapWatch;
  private readonly pivot = new THREE.Vector3(0, PIVOT_HEIGHT, 0);
  /** Pivot to the centre of the ball, m. */
  readonly centreDistance: number;
  /** From the centre of the ball to the top of its hook, where the thread is tied, m. */
  private readonly hook: number;
  /** The angle the hand holds the ball at, exactly (the engine keeps places in 32-bit numbers); null once it moves. */
  private still: number | null = 0;

  constructor(
    readonly stringLength: number,
    readonly bob: Bob,
  ) {
    this.lab = new LabWorld({ width: 6, depth: 6 });
    const r = bob.diameter / 2;
    this.centreDistance = pivotToCentre(stringLength, bob);
    this.hook = r + HOOK;
    // The ball: its origin is its centre, its hook points up (+y of the ball). The air slows it as in physics.ts.
    this.ball = new LabBody({
      name: "bob",
      parts: [{ kind: "ball", radius: r * 1000, mass: bob.mass }],
      surface: SURFACES.plastic,
      height: bob.diameter * 1000,
      lift: 10,
      damping: NO_DAMPING,
      air: { drag: SPHERE_DRAG, area: Math.PI * (r * 1000) ** 2 },
    });
    this.lab.add(this.ball);
    this.place(0, -this.centreDistance, 0);
    this.rope = thread(this.lab, this.ball, this.hookTop(), null, this.pivot, stringLength);
    this.watch = this.lab.link(new SnapWatch(this));
    this.exact = precise(this.lab, this.rope, {
      friction: SUSPENSION_LOSS,
      spinDrag: (0.5 * AIR_DENSITY * THREAD_DRAG * THREAD_DIAMETER * stringLength ** 4) / 4,
    });
  }

  /** Puts the centre of the ball at (x, y) from the clamp, its hook toward the clamp, and stops it. */
  private place(x: number, y: number, angle: number): void {
    const rigid = this.ball.rigid!;
    rigid.setTranslation({ x: this.pivot.x + x, y: this.pivot.y + y, z: 0 }, true);
    rigid.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), angle), true);
    rigid.setLinvel({ x: 0, y: 0, z: 0 }, true);
    rigid.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.ball.sync();
  }

  private hookTop(): THREE.Vector3 {
    return this.ball.toWorld(new THREE.Vector3(0, this.hook, 0));
  }

  /** The centre of the ball from the clamp, m. */
  private centre(): THREE.Vector3 {
    const t = this.ball.rigid!.translation();
    return new THREE.Vector3(t.x - this.pivot.x, t.y - this.pivot.y, t.z - this.pivot.z);
  }

  /** Is the thread slack right now (the ball closer to the clamp than the thread is long). */
  slackNow(): boolean {
    const rigid = this.ball.rigid!;
    const t = rigid.translation();
    const r = rigid.rotation();
    const top = new THREE.Vector3(0, this.hook, 0).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w)).add(new THREE.Vector3(t.x, t.y, t.z));
    return top.distanceTo(this.pivot) < this.stringLength - SLACK;
  }

  /** The speed of the ball away from the clamp, m/s. */
  outwardSpeed(): number {
    const c = this.centre();
    const v = this.ball.rigid!.linvel();
    const length = c.length();
    return length > 0 ? (c.x * v.x + c.y * v.y + c.z * v.z) / length : 0;
  }

  /** Holds the ball on the tight thread at the angle from the vertical (radians, + to the right), still. */
  hold(theta: number): void {
    this.place(this.centreDistance * Math.sin(theta), -this.centreDistance * Math.cos(theta), theta);
    this.still = theta;
    this.exact.restart();
    this.watch.snapped = null;
  }

  /** Holds the ball still with its centre at (x, y) from the clamp, closer than the thread reaches: the thread is slack. */
  holdAt(x: number, y: number): void {
    this.place(x, y, Math.atan2(x, -y));
    this.still = Math.atan2(x, -y);
    this.exact.restart();
    this.watch.snapped = null;
  }

  /** Runs the pendulum for dt seconds. Returns the outward speed of the ball if a slack thread snapped tight, else null. */
  step(dt: number): number | null {
    if (dt > 0) this.still = null;
    let left = dt;
    while (left > 1e-12) {
      const piece = Math.min(PIECE, left);
      this.lab.step(piece);
      left -= piece;
    }
    const snapped = this.watch.snapped;
    this.watch.snapped = null;
    return snapped;
  }

  /** The angle of the ball from the vertical below the clamp, radians, + to the right. */
  get theta(): number {
    if (this.still !== null) return this.still;
    const c = this.centre();
    return Math.atan2(c.x, -c.y);
  }

  /** How fast the angle changes, rad/s. */
  get omega(): number {
    if (this.still !== null) return 0;
    const c = this.centre();
    const v = this.ball.rigid!.linvel();
    const r2 = c.x * c.x + c.y * c.y;
    return r2 > 0 ? (c.x * v.y - c.y * v.x) / r2 : 0;
  }

  /** The centre of the ball from the clamp while the thread is slack, m (for the picture). */
  get x(): number {
    return this.centre().x;
  }

  get y(): number {
    return this.centre().y;
  }

  /** True while the thread is slack: the ball is held closer to the clamp or flies. */
  get slack(): boolean {
    return this.slackNow();
  }

  dispose(): void {
    this.lab.dispose();
  }
}
