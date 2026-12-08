/*
This file is the water outside the vessels of a 3D lab table: streams, drops, splashes and puddles. Water that runs over
a rim (Vessel.pour) is let out as small parcels that fly under gravity, each with its volume, so it takes time to fall
and the tail of a stream still falls after the jug is put upright. A parcel ends:
- in the water of a vessel, or inside a vessel it fell into through the mouth (also when it then hits the inner wall):
  its volume is added there and rings run on the surface;
- on the outside of a glass or on any other body: it runs down to the table;
- on the table: it joins a puddle 3 mm deep that spreads to its size (water on a varnished table).
A stream is as thick as continuity asks (Q = πr²v: it narrows as it speeds up) and breaks into drops after its
Rayleigh–Plateau time; a slow flow (below fluid.ts DRIP_RATE) leaves the rim drop by drop, 0.05 ml each. Splashes are
only drawn (no water is lost in them). No water is ever made or lost here: what leaves a vessel ends in a vessel or a puddle.
Edit this file when water outside the vessels behaves or looks different.
Copy this file as a starting point for another flowing thing (sand, light rays) that needs flight and landing.
*/

import * as THREE from "three";
import { breakupTime, DRIP_RATE, DROP, streamRadius } from "./fluid";
import type { LabWorld } from "./LabWorld";
import { streamMaterial, waterMaterial } from "./materials";
import { type Engine, G, RAPIER } from "./physics";
import type { Outflow, Vessel } from "./Vessel";

type Parcel = {
  p: THREE.Vector3;
  v: THREE.Vector3;
  /** m³ */
  volume: number;
  /** The flow it was let out with (m³/s); 0 for a single drop. */
  rate: number;
  /** Parcels of one unbroken stream share a chain number. */
  chain: number;
  born: number;
  source: Vessel;
  inside: Vessel | null;
  /** The radius of the stream where it left the rim, m: the whole thread breaks up after the same time. */
  r0: number;
  /** Let out in the frame that has just been run: it is already where it should be, the next step does not move it. */
  fresh?: boolean;
};

type Spray = { p: THREE.Vector3; v: THREE.Vector3; size: number; life: number };
type Puddle = { x: number; z: number; ml: number; radius: number; mesh: THREE.Mesh };

/** Water on a varnished table stands this high, m (twice the capillary length times sin(θ/2) for θ ≈ 70°). */
const PUDDLE_DEPTH = 0.003;
/** The flight of a parcel is checked every this many metres (thinner than any glass wall). */
const CHECK = 0.002;
/** A stream that stopped for a whole frame and starts again is a new stream. */
const MAX_PARCELS = 1500;
/** A parcel of a stream holds at most this much water, m³ (0.03 ml), and a frame gives at most MAX_SPLIT of them. */
const PARCEL = 3e-8;
const MAX_SPLIT = 12;
/** A drop never looks bigger than this radius, m: a bigger blob of water breaks up as it falls. */
const DROP_MAX = 0.0025;
const MAX_DROPS = 400;

export class Water {
  readonly group = new THREE.Group();
  private parcels: Parcel[] = [];
  private spray: Spray[] = [];
  private puddles: Puddle[] = [];
  private chains = new Map<Vessel, { chain: number; frame: number; drip: number }>();
  private frame = 0;
  private nextChain = 1;
  private readonly material = streamMaterial();
  private readonly puddleMaterial: THREE.MeshPhysicalMaterial;
  private readonly tubes: THREE.Mesh;
  private readonly drops: THREE.InstancedMesh;
  private time = 0;
  private dirty = true;

  constructor(private readonly lab: LabWorld) {
    this.puddleMaterial = waterMaterial({ thickness: 0.002 });
    this.puddleMaterial.polygonOffset = true;
    this.puddleMaterial.polygonOffsetFactor = -2;
    this.tubes = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.tubes.renderOrder = 5;
    this.tubes.frustumCulled = false;
    this.drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), this.material, MAX_DROPS);
    this.drops.count = 0;
    this.drops.renderOrder = 5;
    this.drops.frustumCulled = false;
    for (const mesh of [this.tubes, this.drops]) mesh.userData.noPick = true;
    this.group.add(this.tubes, this.drops);
  }

  /** Water that left a vessel during the last `seconds`: one parcel of the stream, or drops when it only drips. */
  emit(source: Vessel, out: Outflow, seconds: number): void {
    let state = this.chains.get(source);
    if (!state || state.frame < this.frame - 1) {
      state = { chain: this.nextChain++, frame: this.frame, drip: state?.drip ?? 0 };
      this.chains.set(source, state);
    }
    state.frame = this.frame;
    if (out.rate < DRIP_RATE) {
      // Drop by drop: the water gathers at the lip until a drop is heavy enough to fall.
      state.drip += out.volume;
      while (state.drip >= DROP) {
        state.drip -= DROP;
        this.add({ p: out.from.clone(), v: out.velocity.clone(), volume: DROP, rate: 0, chain: 0, born: this.time, source, inside: null, fresh: true, r0: 0 });
      }
      return;
    }
    const volume = out.volume + state.drip;
    state.drip = 0;
    // The water of one frame left the rim during the whole frame: it goes out as several parcels, the earlier ones
    // already a little on their way, so the stream is a continuous thread and not a blob per frame.
    const count = Math.min(MAX_SPLIT, Math.max(1, Math.ceil(volume / PARCEL)));
    for (let k = 0; k < count; k += 1) {
      const t = (seconds * (count - 1 - k)) / count;
      const p = out.from.clone().addScaledVector(out.velocity, t);
      p.y -= (G * t * t) / 2;
      const v = out.velocity.clone();
      v.y -= G * t;
      const r0 = streamRadius(out.rate, Math.max(out.velocity.length(), 0.3));
      this.add({ p, v, volume: volume / count, rate: out.rate, chain: state.chain, born: this.time - t, source, inside: null, fresh: true, r0 });
    }
  }

  private add(parcel: Parcel): void {
    if (this.parcels.length >= MAX_PARCELS) {
      // Too many in the air: the oldest lands where it is (its water is kept).
      const old = this.parcels.shift()!;
      this.toTable(old.p.x, old.p.z, old.volume);
    }
    this.parcels.push(parcel);
    this.dirty = true;
  }

  /** Is there water in the air or over a rim? */
  active(): boolean {
    return this.parcels.length > 0 || [...this.chains.values()].some((c) => c.frame >= this.frame - 1);
  }

  /** Water in the air, ml. */
  inFlight(): number {
    return this.parcels.reduce((sum, p) => sum + p.volume, 0) * 1e6 + [...this.chains.values()].reduce((sum, c) => sum + c.drip, 0) * 1e6;
  }

  /** Water in the puddles, ml. */
  spilt(): number {
    return this.puddles.reduce((sum, p) => sum + p.ml, 0);
  }

  /** The puddles: where they are (m) and how much water (ml). */
  puddleList(): { x: number; z: number; ml: number }[] {
    return this.puddles.map(({ x, z, ml }) => ({ x, z, ml }));
  }

  /** Moves the water in the air by `seconds`; returns whether anything is moving. */
  step(seconds: number): boolean {
    this.time += seconds;
    this.frame += 1;
    const kept: Parcel[] = [];
    for (const parcel of this.parcels) {
      if (parcel.fresh) {
        parcel.fresh = false;
        kept.push(parcel);
      } else if (!this.fly(parcel, seconds)) kept.push(parcel);
    }
    this.parcels = kept;
    for (const s of this.spray) {
      s.v.y -= G * seconds;
      s.p.addScaledVector(s.v, seconds);
      s.life -= seconds;
    }
    this.spray = this.spray.filter((s) => s.life > 0 && s.p.y > 0);
    let spreading = false;
    for (const puddle of this.puddles) {
      const goal = Math.sqrt((puddle.ml * 1e-6) / (Math.PI * PUDDLE_DEPTH));
      if (Math.abs(goal - puddle.radius) > 1e-5) {
        puddle.radius += (goal - puddle.radius) * (1 - Math.exp(-seconds * 5));
        puddle.mesh.scale.set(puddle.radius, puddle.radius, 1);
        spreading = true;
        this.dirty = true;
      }
    }
    if (this.parcels.length || this.spray.length) this.dirty = true;
    return this.active() || this.spray.length > 0 || spreading;
  }

  /** Flies one parcel for `seconds`; true when it has landed somewhere. */
  private fly(parcel: Parcel, seconds: number): boolean {
    const start = parcel.p.clone();
    const v0 = parcel.v.clone();
    parcel.v.y -= G * seconds;
    const end = start.clone().addScaledVector(v0, seconds).addScaledVector(new THREE.Vector3(0, -G, 0), (seconds * seconds) / 2);
    const steps = Math.max(1, Math.ceil(start.distanceTo(end) / CHECK));
    const young = this.time - parcel.born < 0.04;
    let previous = start;
    for (let i = 1; i <= steps; i += 1) {
      const t = (seconds * i) / steps;
      const point = start.clone().addScaledVector(v0, t).add(new THREE.Vector3(0, (-G * t * t) / 2, 0));
      const hit = this.cast(previous, point, young ? parcel.source : null);
      if (hit) {
        const owner = hit.collider ? this.lab.owner(hit.collider) : null;
        const vessel = owner && "basin" in owner ? (owner as Vessel) : null;
        // Just before the glass: inside the mouth (the inner wall or the bottom) or outside it?
        const before = hit.point.clone().addScaledVector(point.clone().sub(previous).normalize(), -0.0005);
        if (vessel && (parcel.inside === vessel || vessel.holds(before))) {
          this.into(vessel, hit.point, parcel);
        } else {
          // On the table, or on the outside of a body: the water runs down to the table.
          this.splash(hit.point, parcel);
          this.toTable(hit.point.x, hit.point.z, parcel.volume);
        }
        return true;
      }
      for (const vessel of this.lab.vessels) {
        if (young && vessel === parcel.source) continue;
        if (!vessel.holds(point)) continue;
        parcel.inside = vessel;
        if (vessel.underWater(point)) {
          this.into(vessel, point, parcel);
          return true;
        }
      }
      previous = point;
    }
    parcel.p.copy(end);
    if (parcel.p.y < -0.05) {
      this.toTable(parcel.p.x, parcel.p.z, parcel.volume);
      return true;
    }
    return false;
  }

  /** The first collider the straight piece from a to b meets (the table, a wall, a body), but not `skip`. */
  private cast(a: THREE.Vector3, b: THREE.Vector3, skip: Vessel | null): { point: THREE.Vector3; collider: Engine.Collider | null } | null {
    const direction = b.clone().sub(a);
    const length = direction.length();
    if (length < 1e-9) return null;
    direction.divideScalar(length);
    const ray = new RAPIER.Ray({ x: a.x, y: a.y, z: a.z }, { x: direction.x, y: direction.y, z: direction.z });
    const hit = this.lab.world.castRay(ray, length, true, undefined, undefined, undefined, skip?.rigid ?? undefined);
    if (!hit) return null;
    const point = a.clone().addScaledVector(direction, hit.timeOfImpact);
    const owner = this.lab.owner(hit.collider);
    return { point, collider: owner ? hit.collider : null };
  }

  /** The parcel falls into the water of a vessel: its volume joins it and rings run from where it fell. */
  private into(vessel: Vessel, point: THREE.Vector3, parcel: Parcel): void {
    vessel.volume += parcel.volume * 1e6;
    const speed = parcel.v.length();
    vessel.ripple(point, Math.min(1.2, 30 * Math.cbrt(parcel.volume * 1e6) * speed * 0.1));
    if (speed > 0.6) this.splash(point, parcel, 0.4);
  }

  /** A few small drops jump up where water hits something fast (only drawn). */
  private splash(point: THREE.Vector3, parcel: Parcel, scale = 1): void {
    const speed = parcel.v.length();
    if (speed < 0.5 || this.spray.length > 60) return;
    const count = Math.min(3, Math.round(speed * 2 * scale));
    if (count === 0) return;
    const size = Math.min(0.0006, Math.cbrt((parcel.volume * 0.05) / count));
    // The directions are spread evenly round the point, turned by the time so no two splashes look the same.
    const turn = (this.time * 7.3) % (Math.PI * 2);
    for (let i = 0; i < count; i += 1) {
      const a = turn + (i / count) * Math.PI * 2;
      const out = 0.18 * speed;
      this.spray.push({ p: point.clone().setY(point.y + 0.0005), v: new THREE.Vector3(Math.cos(a) * out, 0.2 * speed * (0.6 + 0.4 * ((i * 0.37) % 1)), Math.sin(a) * out), size, life: 0.25 });
    }
  }

  /** A new puddle at (x, z) with its water (ml) and its radius (m). */
  private newPuddle(x: number, z: number, ml: number, radius: number): Puddle {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 48), this.puddleMaterial);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.0003, z);
    mesh.userData.noPick = true;
    mesh.renderOrder = 1;
    mesh.scale.set(radius, radius, 1);
    this.group.add(mesh);
    const puddle = { x, z, ml, radius, mesh };
    this.puddles.push(puddle);
    return puddle;
  }

  /** Water reaches the table at (x, z): it joins the puddle there or makes a new one. */
  private toTable(x: number, z: number, volume: number): void {
    const ml = volume * 1e6;
    let puddle = this.puddles.find((p) => Math.hypot(p.x - x, p.z - z) < p.radius + 0.006);
    if (!puddle && this.puddles.length >= 16) puddle = this.puddles.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b));
    if (!puddle) puddle = this.newPuddle(x, z, 0, 1e-4);
    const total = puddle.ml + ml;
    puddle.x = (puddle.x * puddle.ml + x * ml) / total;
    puddle.z = (puddle.z * puddle.ml + z * ml) / total;
    puddle.ml = total;
    puddle.mesh.position.x = puddle.x;
    puddle.mesh.position.z = puddle.z;
    // Puddles that grew into each other flow together.
    for (const other of this.puddles) {
      if (other === puddle) continue;
      const rp = Math.sqrt((puddle.ml * 1e-6) / (Math.PI * PUDDLE_DEPTH));
      const ro = Math.sqrt((other.ml * 1e-6) / (Math.PI * PUDDLE_DEPTH));
      if (Math.hypot(other.x - puddle.x, other.z - puddle.z) < (rp + ro) * 0.8) {
        const sum = puddle.ml + other.ml;
        puddle.x = (puddle.x * puddle.ml + other.x * other.ml) / sum;
        puddle.z = (puddle.z * puddle.ml + other.z * other.ml) / sum;
        puddle.ml = sum;
        puddle.radius = Math.max(puddle.radius, other.radius);
        other.ml = 0;
        this.group.remove(other.mesh);
        other.mesh.geometry.dispose();
      }
    }
    this.puddles = this.puddles.filter((p) => p.ml > 0);
    this.dirty = true;
  }

  /** What a snapshot keeps of the water out of the vessels: in the air, the spray, the puddles (LabWorld.snapshot). */
  saveState() {
    return {
      parcels: this.parcels.map((parcel) => ({ ...parcel, p: parcel.p.clone(), v: parcel.v.clone() })),
      spray: this.spray.map((drop) => ({ ...drop, p: drop.p.clone(), v: drop.v.clone() })),
      puddles: this.puddles.map(({ x, z, ml, radius }) => ({ x, z, ml, radius })),
      chains: [...this.chains.entries()].map(([vessel, chain]) => [vessel, { ...chain }] as const),
      frame: this.frame,
      nextChain: this.nextChain,
      time: this.time,
    };
  }

  loadState(saved: ReturnType<Water["saveState"]>): void {
    this.wipe();
    this.parcels = saved.parcels.map((parcel) => ({ ...parcel, p: parcel.p.clone(), v: parcel.v.clone() }));
    this.spray = saved.spray.map((drop) => ({ ...drop, p: drop.p.clone(), v: drop.v.clone() }));
    for (const { x, z, ml, radius } of saved.puddles) this.newPuddle(x, z, ml, radius);
    this.chains = new Map(saved.chains.map(([vessel, chain]) => [vessel, { ...chain }]));
    this.frame = saved.frame;
    this.nextChain = saved.nextChain;
    this.time = saved.time;
    this.dirty = true;
  }

  /** Wipes the puddles off the table. */
  wipe(): void {
    for (const puddle of this.puddles) {
      this.group.remove(puddle.mesh);
      puddle.mesh.geometry.dispose();
    }
    this.puddles = [];
    this.dirty = true;
  }

  /** Builds the picture of the streams and the drops; returns whether it changed. */
  render(): boolean {
    if (!this.dirty) return false;
    this.dirty = false;
    // The streams: a tube through the parcels of each unbroken chain, as thick as the flow and the speed ask.
    const positions: number[] = [];
    const index: number[] = [];
    const drops: { p: THREE.Vector3; v: THREE.Vector3; r: number }[] = [];
    const sides = 8;
    const byChain = new Map<number, Parcel[]>();
    for (const parcel of this.parcels) {
      const broken = parcel.rate === 0 || this.time - parcel.born > breakupTime(Math.max(parcel.r0, 2e-4));
      if (broken) {
        drops.push({ p: parcel.p, v: parcel.v, r: Math.min(Math.cbrt((3 * parcel.volume) / (4 * Math.PI)), DROP_MAX) });
        continue;
      }
      const list = byChain.get(parcel.chain) ?? [];
      list.push(parcel);
      byChain.set(parcel.chain, list);
    }
    for (const list of byChain.values()) {
      if (list.length < 2) {
        for (const parcel of list) drops.push({ p: parcel.p, v: parcel.v, r: Math.min(Math.cbrt((3 * parcel.volume) / (4 * Math.PI)), DROP_MAX) });
        continue;
      }
      // Newest first: the stream begins at the rim.
      list.reverse();
      const base = positions.length / 3;
      // The rings follow the thread without twisting: each ring's frame is the last one carried along the curve.
      const e1 = new THREE.Vector3();
      const e2 = new THREE.Vector3();
      for (let i = 0; i < list.length; i += 1) {
        const parcel = list[i];
        const next = list[Math.min(i + 1, list.length - 1)];
        const prev = list[Math.max(i - 1, 0)];
        const tangent = next.p.clone().sub(prev.p);
        if (tangent.lengthSq() < 1e-14) tangent.copy(parcel.v);
        if (tangent.lengthSq() < 1e-14) tangent.set(0, -1, 0);
        tangent.normalize();
        if (i === 0) {
          const helper = Math.abs(tangent.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
          e1.crossVectors(tangent, helper).normalize();
        } else {
          e1.addScaledVector(tangent, -e1.dot(tangent));
          if (e1.lengthSq() < 1e-12) e1.crossVectors(tangent, new THREE.Vector3(1, 0, 0));
          e1.normalize();
        }
        e2.crossVectors(tangent, e1).normalize();
        const r = Math.min(Math.max(streamRadius(parcel.rate, Math.max(parcel.v.length(), 0.05)), 0.0004), 0.005);
        for (let s = 0; s < sides; s += 1) {
          const a = (s / sides) * Math.PI * 2;
          positions.push(
            parcel.p.x + (e1.x * Math.cos(a) + e2.x * Math.sin(a)) * r,
            parcel.p.y + (e1.y * Math.cos(a) + e2.y * Math.sin(a)) * r,
            parcel.p.z + (e1.z * Math.cos(a) + e2.z * Math.sin(a)) * r,
          );
        }
        if (i > 0) {
          const a0 = base + (i - 1) * sides;
          const b0 = base + i * sides;
          for (let s = 0; s < sides; s += 1) {
            const s1 = (s + 1) % sides;
            index.push(a0 + s, b0 + s, b0 + s1, a0 + s, b0 + s1, a0 + s1);
          }
        }
      }
    }
    this.tubes.geometry.dispose();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    if (positions.length) geometry.computeVertexNormals();
    this.tubes.geometry = geometry;
    this.tubes.visible = index.length > 0;

    for (const s of this.spray) drops.push({ p: s.p, v: s.v, r: s.size });
    const matrix = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    let count = 0;
    for (const drop of drops.slice(-MAX_DROPS)) {
      const speed = drop.v.length();
      // A falling drop is a little longer along its way.
      const stretch = 1 + Math.min(speed * 0.25, 0.6);
      if (speed > 1e-6) turn.setFromUnitVectors(new THREE.Vector3(0, 1, 0), drop.v.clone().divideScalar(speed));
      else turn.identity();
      scale.set(drop.r / Math.sqrt(stretch), drop.r * stretch, drop.r / Math.sqrt(stretch));
      matrix.compose(drop.p, turn, scale);
      this.drops.setMatrixAt(count, matrix);
      count += 1;
    }
    this.drops.count = count;
    this.drops.instanceMatrix.needsUpdate = true;
    this.drops.visible = count > 0;
    return true;
  }

  dispose(): void {
    this.wipe();
    this.tubes.geometry.dispose();
    this.drops.geometry.dispose();
    this.material.dispose();
    this.puddleMaterial.dispose();
  }
}
