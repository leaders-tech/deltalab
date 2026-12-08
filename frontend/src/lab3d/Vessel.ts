/*
This file is a vessel with liquid for the 3D lab tables: a rigid body (LabBody.ts) with a round inside (a vase, a jug, a
measuring cylinder) and the water in it. The water is real in every way the student can see or measure:
- its free surface is the plane perpendicular to the effective gravity g − a: level when the vessel stands still, and it
  sloshes (a damped oscillation with the frequency of the first mode of the vessel, fluid.ts sloshFrequency) when the
  vessel is carried, stopped or knocked;
- it runs over every part of the rim that is under the surface by the weir law (fluid.ts crest): a little tilt gives
  drops, more tilt a stream, a jug pours through its spout because the spout is the lowest part of its rim;
- its mass sits at its centre of mass inside the vessel, so a full jug is heavier and tips over more easily;
- bodies put into it push it up (LabWorld.ts counts the volume under the surface), so the level rises by ΔV/S;
- the picture shows the meniscus at the glass (the capillary length of water, 2.7 mm), the ripples where a stream or a
  drop falls in, and the refraction of water (index 1.333).
The vessel never says how much water it holds; the student reads it on a scale.
Edit this file when the way a vessel holds, pours or shows its water changes; update Vessel.test.ts too.
Copy this file as a starting point for another kind of container (a beaker with a square inside needs its own Basin).
*/

import * as THREE from "three";
import { Basin, crest, crestSpeed, lowestLip, sloshFrequency, type Interior, type Vec3 } from "./fluid";
import { LabBody, MM, type BodySpec, type Sample } from "./LabBody";
import { waterMaterial } from "./materials";
import { G, WATER } from "./physics";

export type VesselSpec = BodySpec & {
  interior: Interior;
  /** The inner bottom above the foot of the body, mm. */
  bottom: number;
  /** The material round the inside, mm: a stream that hits it from outside runs down to the table. */
  wall: number;
  /** The rim as a closed loop of points where the water runs over (frame of the inside, mm); a jug's loop goes round its spout. */
  lips: Vec3[];
  /** The largest volume the vessel is refilled to while it stands on the table (a jug from the tap), ml; 0 for none. */
  refill?: number;
  /** How high water climbs up the wall at the edge (the meniscus), mm. */
  meniscus?: number;
};

/** Water leaving a vessel: where it leaves (scene, m), with which velocity (m/s), how much per second (m³/s) and in all (m³). */
export type Outflow = { from: THREE.Vector3; velocity: THREE.Vector3; rate: number; volume: number };

/** The damping ratio of sloshing in a small vessel (the boundary layer at the wall). */
const SLOSH_DAMPING = 0.06;
/** The sloshing never tilts the surface more than this, rad (beyond it the water would break, not tilt). */
const SLOSH_MAX = 0.6;
/** Ripples: wave number (1/mm), angular frequency (rad/s, capillary-gravity waves of λ ≈ 12 mm), how fast the front runs (mm/s). */
const RIPPLE = { k: 0.52, omega: 123, front: 300, life: 0.7, reach: 40 };
const RINGS = [0, 0.25, 0.5, 0.68, 0.8, 0.88, 0.93, 0.965, 0.985, 1];
const OUTLINE = 72;

type Ripple = { x: number; z: number; age: number; amp: number };

/** Samples of the inside of a round vessel (frame of the body, mm): it displaces water like a solid when it is dipped. */
function interiorSamples(interior: Interior, bottom: number, step = 6): Sample[] {
  const out: Sample[] = [];
  const layers = Math.max(1, Math.round(interior.height / step));
  for (let j = 0; j < layers; j += 1) {
    const y = ((j + 0.5) / layers) * interior.height;
    const r = interior.radius(y);
    const dy = interior.height / layers;
    const rings = Math.max(1, Math.round(r / step));
    for (let k = 0; k < rings; k += 1) {
      const r0 = (k / rings) * r;
      const r1 = ((k + 1) / rings) * r;
      const count = k === 0 ? 1 : Math.max(6, Math.round((Math.PI * (r0 + r1)) / step));
      const volume = (Math.PI * (r1 * r1 - r0 * r0) * dy) / count;
      for (let a = 0; a < count; a += 1) {
        const angle = (a / count) * Math.PI * 2;
        const rho = k === 0 ? 0 : (r0 + r1) / 2;
        out.push([rho * Math.cos(angle), y + bottom, rho * Math.sin(angle), volume]);
      }
    }
  }
  return out;
}

export class Vessel extends LabBody {
  readonly basin: Basin;
  readonly inner: VesselSpec;
  /** Water in the vessel, ml. */
  volume = 0;
  /** The volume of the bodies under its surface, ml (LabWorld.ts finds it every frame). */
  displaced = 0;
  /** The normal of the free surface in the scene and how fast it turns (sloshing). */
  readonly normal = new THREE.Vector3(0, 1, 0);
  private readonly normalSpeed = new THREE.Vector3();
  private readonly lastVelocity = new THREE.Vector3();
  private readonly accel = new THREE.Vector3();
  private ripples: Ripple[] = [];
  private readonly wallMaterial: THREE.MeshPhysicalMaterial;
  private readonly surfaceMaterial: THREE.MeshPhysicalMaterial;
  private readonly wallMesh: THREE.Mesh;
  private readonly surfaceMesh: THREE.Mesh;
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  private key = "";

  constructor(spec: VesselSpec) {
    super({ ...spec, samples: [...(spec.samples ?? []), ...interiorSamples(spec.interior, spec.bottom)] });
    this.inner = spec;
    this.basin = new Basin(spec.interior);
    this.wallMaterial = waterMaterial({ clip: [this.plane] });
    this.surfaceMaterial = waterMaterial({});

    // The side of the water: the inside of the vessel turned round its axis, cut by the plane of the surface.
    const profile: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
    const steps = 48;
    for (let i = 0; i <= steps; i += 1) {
      const y = (i / steps) * spec.interior.height;
      profile.push(new THREE.Vector2(Math.max(spec.interior.radius(y) - 0.1, 0.1) * MM, y * MM));
    }
    this.wallMesh = new THREE.Mesh(new THREE.LatheGeometry(profile, 72), this.wallMaterial);
    this.wallMesh.position.y = spec.bottom * MM;
    this.surfaceMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.surfaceMaterial);
    const index: number[] = [];
    for (let i = 0; i < OUTLINE; i += 1) index.push(0, 1 + i, 1 + ((i + 1) % OUTLINE));
    for (let ring = 1; ring < RINGS.length - 1; ring += 1) {
      const a = 1 + (ring - 1) * OUTLINE;
      const b = 1 + ring * OUTLINE;
      for (let i = 0; i < OUTLINE; i += 1) {
        const j = (i + 1) % OUTLINE;
        index.push(a + i, b + i, b + j, a + i, b + j, a + j);
      }
    }
    this.surfaceMesh.geometry.setIndex(index);
    this.surfaceMesh.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array((1 + (RINGS.length - 1) * OUTLINE) * 3), 3));
    for (const mesh of [this.wallMesh, this.surfaceMesh]) {
      mesh.renderOrder = 2;
      mesh.userData.noPick = true;
      mesh.visible = false;
      this.group.add(mesh);
    }
  }

  /** What a snapshot keeps of the water in the vessel (LabWorld.snapshot). */
  saveVessel() {
    return {
      volume: this.volume,
      displaced: this.displaced,
      normal: this.normal.clone(),
      normalSpeed: this.normalSpeed.clone(),
      lastVelocity: this.lastVelocity.clone(),
      accel: this.accel.clone(),
      ripples: this.ripples.map((ripple) => ({ ...ripple })),
    };
  }

  loadVessel(saved: ReturnType<Vessel["saveVessel"]>): void {
    this.volume = saved.volume;
    this.displaced = saved.displaced;
    this.normal.copy(saved.normal);
    this.normalSpeed.copy(saved.normalSpeed);
    this.lastVelocity.copy(saved.lastVelocity);
    this.accel.copy(saved.accel);
    this.ripples = saved.ripples.map((ripple) => ({ ...ripple }));
    this.key = "";
  }

  /** "Up" of the surface (the normal) in the frame of the inside of the vessel. */
  up(): Vec3 {
    const u = this.normal.clone().applyQuaternion(this.quaternion.clone().invert());
    return { x: u.x, y: u.y, z: u.z };
  }

  /** The plane of the free surface in the frame of the inside: u·p = d (mm), with the bodies dipped in it. */
  surfacePlane(): { u: Vec3; d: number } {
    const u = this.up();
    return { u, d: this.basin.planeFor(u, (this.volume + this.displaced) * 1000) };
  }

  /** A point of the inside (frame of the inside, mm) in the scene, metres. */
  insideToWorld(p: Vec3): THREE.Vector3 {
    return this.toWorld(new THREE.Vector3(p.x * MM, (p.y + this.inner.bottom) * MM, p.z * MM));
  }

  /** A point of the scene in the frame of the inside, mm. */
  worldToInside(p: THREE.Vector3): Vec3 {
    const local = this.toLocal(p);
    return { x: local.x / MM, y: local.y / MM - this.inner.bottom, z: local.z / MM };
  }

  /** The middle of the free surface in the scene (metres); for an upright vessel it is on its axis. */
  surfacePoint(): THREE.Vector3 {
    const { u, d } = this.surfacePlane();
    if (Math.abs(u.y) > 0.3) {
      const y = Math.min(Math.max(d / u.y, 0), this.basin.height);
      return this.insideToWorld({ x: 0, y, z: 0 });
    }
    const outline = this.basin.surface(u, d, 24);
    if (outline.length === 0) return this.insideToWorld({ x: 0, y: 0, z: 0 });
    const c = outline.reduce((s, p) => ({ x: s.x + p.x / outline.length, y: s.y + p.y / outline.length, z: s.z + p.z / outline.length }), { x: 0, y: 0, z: 0 });
    return this.insideToWorld(c);
  }

  /** The height of the free surface above the table, metres. */
  surfaceHeight(): number {
    return this.surfacePoint().y;
  }

  /** Is the point of the scene inside the vessel (in the water or above it)? */
  holds(p: THREE.Vector3): boolean {
    return this.basin.contains(this.worldToInside(p));
  }

  /** Is the point of the scene inside the vessel and under its water? */
  underWater(p: THREE.Vector3): boolean {
    const q = this.worldToInside(p);
    if (!this.basin.contains(q) || this.volume + this.displaced <= 0) return false;
    const { u, d } = this.surfacePlane();
    return u.x * q.x + u.y * q.y + u.z * q.z <= d;
  }

  /** Is the point in the glass (the wall or the bottom)? */
  inGlass(p: THREE.Vector3): boolean {
    const q = this.worldToInside(p);
    if (q.y < -this.inner.bottom || q.y > this.basin.height) return false;
    const rho = Math.hypot(q.x, q.z);
    const r = this.basin.radiusAt(q.y);
    return rho <= r + this.inner.wall && (rho > r || q.y < 0);
  }

  /**
  One step of the sloshing: the normal of the surface is pulled toward the direction of −(g − a), where a is the
  acceleration of the vessel, as a damped oscillator with the frequency of the first mode for the present depth.
  */
  slosh(seconds: number): void {
    if (!this.rigid || seconds <= 0) return;
    const v = this.rigid.linvel();
    const velocity = new THREE.Vector3(v.x, v.y, v.z);
    const a = velocity.clone().sub(this.lastVelocity).divideScalar(seconds);
    this.lastVelocity.copy(velocity);
    // A contact gives a jolt in one step: a short filter keeps it a jolt and not an explosion.
    this.accel.lerp(a, 1 - Math.exp(-seconds / 0.012));
    const goal = new THREE.Vector3(this.accel.x, G + this.accel.y, this.accel.z);
    if (goal.y < 0.2 * G) goal.y = 0.2 * G;
    goal.normalize();
    const angle = goal.angleTo(new THREE.Vector3(0, 1, 0));
    if (angle > SLOSH_MAX) {
      const h = Math.hypot(goal.x, goal.z);
      goal.set((goal.x / h) * Math.sin(SLOSH_MAX), Math.cos(SLOSH_MAX), (goal.z / h) * Math.sin(SLOSH_MAX));
    }
    const total = this.volume + this.displaced;
    if (total <= 0.01) {
      this.normal.copy(goal);
      this.normalSpeed.set(0, 0, 0);
      return;
    }
    const depth = Math.min((total * 1000) / (Math.PI * this.basin.maxRadius ** 2), this.basin.height);
    const omega = sloshFrequency(this.basin.radiusAt(depth), depth);
    const pull = goal.sub(this.normal).multiplyScalar(omega * omega);
    pull.addScaledVector(this.normalSpeed, -2 * SLOSH_DAMPING * omega);
    this.normalSpeed.addScaledVector(pull, seconds);
    this.normal.addScaledVector(this.normalSpeed, seconds).normalize();
    // Only the turning part of the speed is kept.
    this.normalSpeed.addScaledVector(this.normal, -this.normalSpeed.dot(this.normal));
  }

  /** How far the surface leans from level now (sloshing), rad. */
  sloshAngle(): number {
    return this.normal.angleTo(new THREE.Vector3(0, 1, 0));
  }

  /**
  The water that runs over the rim during `seconds` (it leaves the vessel): by the weir law over the part of the rim under
  the surface, never more than the water above the lowest point of the rim. Null when nothing runs. A jug standing upright
  on the table is refilled from the tap.
  */
  pour(seconds: number): Outflow | null {
    const refill = this.inner.refill ?? 0;
    if (refill > 0 && this.state === "rest" && this.tilt() < 0.05 && this.volume < refill) this.volume = Math.min(refill, this.volume + 120 * seconds);
    if (this.volume <= 0 || seconds <= 0) return null;
    const { u, d } = this.surfacePlane();
    const flow = crest(this.inner.lips, u, d);
    if (flow.rate <= 0) return null;
    const lip = lowestLip(this.inner.lips, u);
    const above = (this.volume + this.displaced) * 1e-6 - this.basin.volumeBelow(u, lip.level) * 1e-9;
    const volume = Math.min(flow.rate * seconds, Math.max(above, 0), this.volume * 1e-6);
    if (volume <= 0) return null;
    this.volume -= volume * 1e6;
    if (this.volume < 1e-6) this.volume = 0;
    const from = this.insideToWorld(flow.point);
    // Over a weir the water runs away from the pool toward the crest: from the middle of the surface to the lip.
    const centre = this.surfacePoint();
    const out = new THREE.Vector3(from.x - centre.x, 0, from.z - centre.z);
    if (out.lengthSq() < 1e-12) out.set(1, 0, 0);
    out.normalize();
    from.addScaledVector(out, 0.0008);
    const velocity = out.multiplyScalar(crestSpeed(flow.head)).add(this.velocityAt(from));
    return { from, velocity, rate: volume / seconds, volume };
  }

  /** The water weighs on the vessel at its centre of mass. */
  updateLoad(): void {
    if (this.volume <= 0) {
      this.setLoad(0, 0, 0, 0);
      return;
    }
    const u = this.up();
    const c = this.basin.centroid(u, this.basin.planeFor(u, this.volume * 1000));
    this.setLoad(this.volume * 1e-6 * WATER.density, c.x * MM, (c.y + this.inner.bottom) * MM, c.z * MM);
  }

  /** A drop or a stream falls into the water at the point of the scene: rings run from it. */
  ripple(p: THREE.Vector3, amp: number): void {
    const near = this.ripples.find((r) => Math.hypot(r.x - p.x, r.z - p.z) < 0.006 && r.age < 0.12);
    if (near) {
      near.amp = Math.max(near.amp, amp);
      return;
    }
    this.ripples.push({ x: p.x, z: p.z, age: 0, amp: Math.min(amp, 1.2) });
    if (this.ripples.length > 8) this.ripples.shift();
  }

  /** Ages the ripples; true while there are any. */
  wave(seconds: number): boolean {
    for (const r of this.ripples) r.age += seconds;
    this.ripples = this.ripples.filter((r) => r.age < RIPPLE.life * 3);
    return this.ripples.length > 0;
  }

  /** Draws the water again: the side cut by the surface, the surface with its meniscus and ripples. */
  refresh(): void {
    const total = this.volume + this.displaced;
    const q = this.quaternion;
    const n = this.normal;
    const key = `${total.toFixed(4)}|${q.x.toFixed(4)},${q.y.toFixed(4)},${q.z.toFixed(4)},${q.w.toFixed(4)}|${n.x.toFixed(4)},${n.z.toFixed(4)}|${this.ripples.length}|${this.position.x.toFixed(5)},${this.position.y.toFixed(5)},${this.position.z.toFixed(5)}`;
    if (key === this.key && this.ripples.length === 0) return;
    this.key = key;
    if (this.volume < 0.02) {
      this.wallMesh.visible = false;
      this.surfaceMesh.visible = false;
      return;
    }
    const { u, d } = this.surfacePlane();
    const centre = this.surfacePoint();
    this.plane.setFromNormalAndCoplanarPoint(n.clone().negate(), centre);
    this.wallMesh.visible = true;
    const outline = this.basin.surface(u, d, OUTLINE);
    if (outline.length < OUTLINE) {
      this.surfaceMesh.visible = false;
      return;
    }
    this.surfaceMesh.visible = true;
    const c = outline.reduce((s, p) => ({ x: s.x + p.x / OUTLINE, y: s.y + p.y / OUTLINE, z: s.z + p.z / OUTLINE }), { x: 0, y: 0, z: 0 });
    // World "up" in the frame of the body: the surface is lifted along it.
    const lift = new THREE.Vector3(0, 1, 0).applyQuaternion(q.clone().invert());
    const meniscus = this.inner.meniscus ?? 1.6;
    const positions = this.surfaceMesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    const world = new THREE.Vector3();
    const write = (index: number, x: number, y: number, z: number, wall: number) => {
      let h = meniscus * Math.exp(-wall / (WATER.capillary / MM));
      if (this.ripples.length) {
        world.set(x * MM, (y + this.inner.bottom) * MM, z * MM).applyQuaternion(q).add(this.position);
        for (const r of this.ripples) {
          const dist = Math.hypot(world.x - r.x, world.z - r.z) / MM;
          const front = RIPPLE.front * r.age + 3;
          if (dist > front) continue;
          const edge = Math.min(1, (front - dist) / 6);
          h += r.amp * edge * Math.exp(-r.age / RIPPLE.life) * Math.exp(-dist / RIPPLE.reach) * Math.cos(RIPPLE.k * dist - RIPPLE.omega * r.age);
        }
      }
      positions.setXYZ(index, (x + lift.x * h) * MM, (y + this.inner.bottom + lift.y * h) * MM, (z + lift.z * h) * MM);
    };
    write(0, c.x, c.y, c.z, 1e3);
    for (let ring = 1; ring < RINGS.length; ring += 1) {
      const f = RINGS[ring];
      for (let i = 0; i < OUTLINE; i += 1) {
        const p = outline[i];
        const x = c.x + (p.x - c.x) * f;
        const y = c.y + (p.y - c.y) * f;
        const z = c.z + (p.z - c.z) * f;
        const wall = (1 - f) * Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z);
        write(1 + (ring - 1) * OUTLINE + i, x, y, z, wall);
      }
    }
    positions.needsUpdate = true;
    this.surfaceMesh.geometry.computeVertexNormals();
    this.surfaceMesh.geometry.computeBoundingSphere();
  }

  dispose(): void {
    this.wallMesh.geometry.dispose();
    this.surfaceMesh.geometry.dispose();
    this.wallMaterial.dispose();
    this.surfaceMaterial.dispose();
  }
}

/**
The rim of a jug with a spout toward +x: the loop goes round the rim and, near the angle 0, out along the spout and down
into its notch, which is `drop` mm lower than the rim and `reach` mm from the axis; the spout is `width` rad wide.
*/
export function spoutLoop(r: number, y: number, reach: number, drop: number, width: number, count = 96): Vec3[] {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 - Math.PI;
    const t = Math.abs(a) < width ? Math.cos((a / width) * (Math.PI / 2)) ** 2 : 0;
    const rho = r + (reach - r) * t;
    return { x: rho * Math.cos(a), y: y - drop * t, z: rho * Math.sin(a) };
  });
}
