/*
This file is the physical world of a 3D lab table, without any picture: the table (a fixed slab with low invisible
walls at its edges, so nothing is lost on the floor), the rigid bodies on it (LabBody.ts), the vessels (Vessel.ts) and the
water that moves between them (Water.ts). It runs the engine with a fixed step (physics.ts STEP) however fast the screen
draws, and between the steps it does what the engine does not know:
- the hand drives the body it holds (LabBody.drive);
- the water in every vessel sloshes and weighs at its centre of mass;
- a body under water is pushed up by ρ·g·V of the part under the surface (Archimedes) at the centre of that part and is
  slowed by the water, and the water level rises by the volume it takes;
- water runs over the rims and flies as streams and drops (Water.ts);
- every body is slowed by the air: F = ½·ρ·C·A·v², against its velocity (LabBody.air);
- a body that rolls or spins on another (or on the table) is slowed by the rolling resistance: a torque k·N against its
  turning in every contact, k the mean rolling length of the two surfaces, N the push of the contact on the last step
  (it never turns the body back, it only stops it);
- joints, threads, springs and pulleys (joints.ts, `link`) set their forces before a step and correct after it; joints to
  "nothing" hold on the stand, a fixed body of the world (`ground`).
An experiment is built, run, paused and reset: `paused` stops the time (nothing moves, the hand neither), `snapshot()`
keeps the whole world exactly (the engine's own snapshot with its contacts, the water, the hand), `restore()` brings it
back, and the same world run again from a snapshot moves exactly the same way (the tests check it bit for bit).
Bench.ts draws this world and the tests drive it directly.
Edit this file when something new must happen between the steps of the engine (heat, electricity, magnets...).
Copy nothing from here: every lab table shares this world.
*/

import * as THREE from "three";
import type { Link } from "./joints";
import type { LabBody } from "./LabBody";
import { AIR, type Engine, G, RAPIER, STEP, WATER } from "./physics";
import { TABLE_ROLLING } from "./LabBody";
import { Vessel } from "./Vessel";
import { Water } from "./Water";

/** The drag of water on a body under it: the force is −ρ·V·DRAG·v (N), so a floating thing calms in a fraction of a second. */
const DRAG = 9;
/** No more than this many steps per frame (a frame of 50 ms at most): the world slows down instead of falling behind. */
const MAX_STEPS = 12;

/** Everything of a world at one moment: LabWorld.snapshot() and LabWorld.restore(). */
export type WorldSnapshot = {
  engine: Uint8Array;
  time: number;
  bodies: ReturnType<LabBody["saveState"]>[];
  vessels: ReturnType<Vessel["saveVessel"]>[];
  water: ReturnType<Water["saveState"]>;
  links: unknown[];
};

export class LabWorld {
  world: Engine.World;
  readonly bodies: LabBody[] = [];
  readonly vessels: Vessel[] = [];
  readonly water: Water;
  table: Engine.Collider;
  /** The time the world has run, s. */
  time = 0;
  /** The time stands still: step() moves nothing (an experiment being built, or paused). */
  paused = false;
  /** Joints, threads, springs, pulleys (joints.ts), in the order they act. */
  readonly links: Link[] = [];
  private stand: Engine.RigidBody | null = null;
  private accumulator = 0;
  private readonly owners = new Map<number, LabBody>();

  constructor(readonly size: { width: number; depth: number }) {
    this.world = new RAPIER.World({ x: 0, y: -G, z: 0 });
    LabWorld.tune(this.world);
    this.table = this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(size.width / 2, 0.015, size.depth / 2).setTranslation(0, -0.015, 0).setFriction(0.5).setRestitution(0.1),
    );
    // Low walls round the table, out of the picture's way: a body pushed to the edge stops there.
    const wall = 0.25;
    for (const [x, z, hx, hz] of [
      [size.width / 2 + 0.01, 0, 0.01, size.depth / 2],
      [-size.width / 2 - 0.01, 0, 0.01, size.depth / 2],
      [0, size.depth / 2 + 0.01, size.width / 2, 0.01],
      [0, -size.depth / 2 - 0.01, size.width / 2, 0.01],
    ]) {
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, wall, hz).setTranslation(x, wall, z).setFriction(0.3));
    }
    this.water = new Water(this);
  }

  /** The settings of the engine every lab world runs with (set again after a restore). */
  private static tune(world: Engine.World): void {
    world.timestep = STEP;
    world.numSolverIterations = 8;
    // Things on a lab table are about 10 cm: the engine tolerates 0.1 mm of overlap instead of 1 mm.
    world.lengthUnit = 0.1;
  }

  /** The whole world as it is now; restore() brings it back exactly. */
  snapshot(): WorldSnapshot {
    return {
      engine: this.world.takeSnapshot(),
      time: this.time,
      bodies: this.bodies.map((body) => body.saveState()),
      vessels: this.vessels.map((vessel) => vessel.saveVessel()),
      water: this.water.saveState(),
      links: this.links.map((link) => link.save?.()),
    };
  }

  /** Brings the world back to a snapshot of it (the same bodies, added in the same order). */
  restore(snapshot: WorldSnapshot): void {
    const world = RAPIER.World.restoreSnapshot(snapshot.engine);
    if (!world) throw new Error("The engine could not read the snapshot");
    LabWorld.tune(world);
    const table = world.getCollider(this.table.handle);
    const stand = this.stand ? world.getRigidBody(this.stand.handle) : null;
    this.world.free();
    this.world = world;
    this.table = table;
    this.stand = stand;
    this.time = snapshot.time;
    this.accumulator = 0;
    this.bodies.forEach((body, i) => {
      body.rebind(world);
      body.loadState(snapshot.bodies[i]);
    });
    this.vessels.forEach((vessel, i) => vessel.loadVessel(snapshot.vessels[i]));
    this.water.loadState(snapshot.water);
    this.links.forEach((link, i) => {
      link.rebind?.(world);
      link.load?.(snapshot.links[i]);
    });
  }

  /** The stand: a fixed body of the world, where joints to "nothing" are fixed (made when first needed). */
  ground(): Engine.RigidBody {
    if (!this.stand) this.stand = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    return this.stand;
  }

  /** Adds a joint, a thread, a spring or a pulley (joints.ts makes them). */
  link<T extends Link>(link: T): T {
    this.links.push(link);
    return link;
  }

  unlink(link: Link): void {
    const i = this.links.indexOf(link);
    if (i >= 0) this.links.splice(i, 1);
  }

  add<T extends LabBody>(body: T): T {
    body.attach(this.world);
    this.bodies.push(body);
    if (body instanceof Vessel) this.vessels.push(body);
    for (const collider of body.colliders) this.owners.set(collider.handle, body);
    body.sync();
    return body;
  }

  /** Takes a body out of the world (with its links); a snapshot taken before no longer fits the world. */
  remove(body: LabBody): void {
    const i = this.bodies.indexOf(body);
    if (i < 0) return;
    for (const link of this.links.filter((item) => item.bodies.includes(body))) this.unlink(link);
    for (const collider of body.colliders) this.owners.delete(collider.handle);
    if (body.rigid) this.world.removeRigidBody(body.rigid);
    body.rigid = null;
    body.colliders.splice(0, body.colliders.length);
    this.bodies.splice(i, 1);
    const v = this.vessels.indexOf(body as Vessel);
    if (v >= 0) this.vessels.splice(v, 1);
  }

  /** The body a collider belongs to (null for the table and its walls). */
  owner(collider: Engine.Collider): LabBody | null {
    return this.owners.get(collider.handle) ?? null;
  }

  /**
  Runs the world for `seconds`: whole steps of the engine, the rest is kept for the next call. Returns whether anything
  moved (a body, the water in flight or over a rim).
  */
  step(seconds: number): boolean {
    if (this.paused) return false;
    this.accumulator = Math.min(this.accumulator + Math.max(seconds, 0), MAX_STEPS * STEP);
    let moved = false;
    let steps = 0;
    // The planes of the water surfaces are found once a frame (it takes a search); on every step a body that dips
    // deeper raises its plane by ΔV/S at once, so the water answers without delay.
    const planes = new Map(
      this.vessels.map((vessel) => {
        const { u, d } = vessel.surfacePlane();
        const total = (vessel.volume + vessel.displaced) * 1000;
        const area = (vessel.basin.volumeBelow(u, d + 0.5) - vessel.basin.volumeBelow(u, d - 0.5)) || 1;
        return [vessel, { u, d, base: vessel.displaced, area, total }] as const;
      }),
    );
    while (this.accumulator >= STEP - 1e-9) {
      this.accumulator -= STEP;
      this.buoyancy(planes);
      this.airDrag();
      this.rolling();
      for (const link of this.links) link.beforeStep?.(STEP);
      steps += 1;
      for (const body of this.bodies) body.drive(STEP);
      this.world.step();
      for (const link of this.links) link.afterStep?.(STEP);
      this.time += STEP;
      for (const body of this.bodies) body.sync();
      for (const vessel of this.vessels) vessel.slosh(STEP);
    }
    if (steps === 0) return this.water.active();
    const elapsed = steps * STEP;
    for (const body of this.bodies) moved = body.settle(elapsed) || moved;
    for (const vessel of this.vessels) {
      const out = vessel.pour(elapsed);
      if (out) {
        this.water.emit(vessel, out, elapsed);
        moved = true;
      }
      vessel.updateLoad();
      vessel.wave(elapsed);
    }
    moved = this.water.step(elapsed) || moved;
    return moved;
  }

  /**
  Archimedes: every piece of volume of a body that is inside a vessel under its surface pushes the body up by ρ·g·dV and
  raises the water by dV; the water slows the body (drag).
  */
  private buoyancy(planes: Map<Vessel, { u: { x: number; y: number; z: number }; d: number; base: number; area: number; total: number }>): void {
    const displaced = new Map(this.vessels.map((vessel) => [vessel, 0]));
    const ONE = new THREE.Vector3(1, 1, 1);
    const toInside = new THREE.Matrix4();
    const bodyMatrix = new THREE.Matrix4();
    for (const body of this.bodies) {
      const rigid = body.rigid;
      if (!rigid) continue;
      rigid.resetForces(false);
      rigid.resetTorques(false);
      let volume = 0;
      const centre = new THREE.Vector3();
      bodyMatrix.compose(body.position, body.quaternion, ONE);
      const b = bodyMatrix.elements;
      for (const vessel of this.vessels) {
        if (vessel === body || vessel.volume <= 0) continue;
        // Far apart: nothing to do.
        if (vessel.position.distanceTo(body.position) > (vessel.spec.height + body.spec.height) * 0.001 + 0.15) continue;
        const plane = planes.get(vessel)!;
        const { u } = plane;
        const d = plane.d + ((vessel.displaced - plane.base) * 1000) / plane.area;
        // From the frame of the body straight to the frame of the inside of the vessel (metres), with no garbage.
        toInside.compose(vessel.position, vessel.quaternion, ONE).invert().multiply(bodyMatrix);
        const m = toInside.elements;
        const bottom = vessel.inner.bottom;
        let inVessel = 0;
        const samples = body.samples;
        for (let i = 0; i < samples.length; i += 4) {
          const sx = samples[i];
          const sy = samples[i + 1];
          const sz = samples[i + 2];
          const q = {
            x: (m[0] * sx + m[4] * sy + m[8] * sz + m[12]) / 0.001,
            y: (m[1] * sx + m[5] * sy + m[9] * sz + m[13]) / 0.001 - bottom,
            z: (m[2] * sx + m[6] * sy + m[10] * sz + m[14]) / 0.001,
          };
          if (!vessel.basin.contains(q)) continue;
          // A piece of volume is a small cube: the part of it under the surface counts, so the force has no steps.
          const v = samples[i + 3];
          const depth = d - (u.x * q.x + u.y * q.y + u.z * q.z);
          const part = Math.min(Math.max(depth / (Math.cbrt(v) / 0.001) + 0.5, 0), 1);
          if (part <= 0) continue;
          const dv = v * part;
          inVessel += dv;
          centre.x += dv * (b[0] * sx + b[4] * sy + b[8] * sz + b[12]);
          centre.y += dv * (b[1] * sx + b[5] * sy + b[9] * sz + b[13]);
          centre.z += dv * (b[2] * sx + b[6] * sy + b[10] * sz + b[14]);
        }
        displaced.set(vessel, displaced.get(vessel)! + inVessel * 1e6);
        volume += inVessel;
      }
      body.submerged = volume;
      const own = body.damping().angular;
      if (volume <= 0) {
        if (rigid.angularDamping() !== own) rigid.setAngularDamping(own);
        continue;
      }
      centre.divideScalar(volume);
      const v = rigid.velocityAtPoint(centre);
      const lift = WATER.density * G * volume;
      const drag = WATER.density * volume * DRAG;
      rigid.addForceAtPoint({ x: -drag * v.x, y: lift - drag * v.y, z: -drag * v.z }, centre, true);
      // Turning in water is slowed too, the more the more of the body is under water.
      rigid.setAngularDamping(own + 6 * Math.min(1, (volume * WATER.density) / body.mass));
    }
    for (const vessel of this.vessels) vessel.displaced = displaced.get(vessel)!;
  }

  /** The air slows every body that has `air` in its spec: F = ½·ρ·C·A·v² against the velocity of its centre of mass. */
  private airDrag(): void {
    for (const body of this.bodies) {
      const rigid = body.rigid;
      if (!rigid || rigid.isFixed() || rigid.isSleeping() || body.state === "held" || body.state === "placing") continue;
      const air = body.air();
      const v = rigid.linvel();
      const speed = Math.hypot(v.x, v.y, v.z);
      if (speed < 1e-9) continue;
      const k = 0.5 * AIR.density * air.drag * air.area * 1e-6 * speed;
      rigid.addForce({ x: -k * v.x, y: -k * v.y, z: -k * v.z }, true);
    }
  }

  /** The rolling and spinning resistance in the contacts of every body (see the top of the file). */
  private rolling(): void {
    for (const body of this.bodies) {
      const rigid = body.rigid;
      if (!rigid || rigid.isFixed() || rigid.isSleeping() || body.state === "held" || body.state === "placing") continue;
      const own = body.spec.surface.rolling ?? 0;
      const w = rigid.angvel();
      const spin = Math.hypot(w.x, w.y, w.z);
      if (spin < 1e-6) continue;
      let tx = 0;
      let ty = 0;
      let tz = 0;
      for (const collider of body.colliders) {
        this.world.contactPairsWith(collider, (other) => {
          const partner = this.owner(other);
          const k = (own + (partner ? (partner.spec.surface.rolling ?? 0) : TABLE_ROLLING)) / 2;
          if (k <= 0) return;
          this.world.contactPair(collider, other, (manifold) => {
            let impulse = 0;
            for (let i = 0; i < manifold.numContacts(); i += 1) impulse += manifold.contactImpulse(i);
            if (impulse <= 0) return;
            const push = impulse / STEP;
            const n = manifold.normal();
            // Against the rolling (the turning across the normal) and against the spinning (about the normal).
            const along = w.x * n.x + w.y * n.y + w.z * n.z;
            const rx = w.x - along * n.x;
            const ry = w.y - along * n.y;
            const rz = w.z - along * n.z;
            const roll = Math.hypot(rx, ry, rz);
            if (roll > 1e-6) {
              tx -= (k * push * rx) / roll;
              ty -= (k * push * ry) / roll;
              tz -= (k * push * rz) / roll;
            }
            if (Math.abs(along) > 1e-6) {
              const s = Math.sign(along) * k * push;
              tx -= s * n.x;
              ty -= s * n.y;
              tz -= s * n.z;
            }
          });
        });
      }
      if (tx === 0 && ty === 0 && tz === 0) continue;
      // The resistance only stops the turning: within a step it may take away at most the turning there is.
      const e = rigid.effectiveWorldInvInertia().elements;
      const dx = (e[0] * tx + e[1] * ty + e[2] * tz) * STEP;
      const dy = (e[1] * tx + e[3] * ty + e[4] * tz) * STEP;
      const dz = (e[2] * tx + e[4] * ty + e[5] * tz) * STEP;
      const slow = -(dx * w.x + dy * w.y + dz * w.z) / spin;
      const scale = slow > spin ? spin / slow : 1;
      rigid.addTorque({ x: tx * scale, y: ty * scale, z: tz * scale }, true);
    }
  }


  /** Is everything still: no body moving, no water over a rim or in the air? */
  calm(): boolean {
    return this.bodies.every((body) => body.state === "rest") && !this.water.active();
  }

  /** All the water on the table, ml: in the vessels, in the air and in the puddles (it is never made or lost). */
  totalWater(): number {
    return this.vessels.reduce((sum, vessel) => sum + vessel.volume, 0) + this.water.inFlight() + this.water.spilt();
  }

  dispose(): void {
    this.water.dispose();
    for (const vessel of this.vessels) vessel.dispose();
    this.world.free();
  }
}
