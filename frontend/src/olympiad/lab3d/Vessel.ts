/*
This file is a vessel with liquid for the 3D lab tables: a body (LabBody.ts) with a round inside (a vase, a jug, a measuring
cylinder) and some water in it. The water is drawn as the part of the inside below a horizontal plane (it stays level when
the vessel is tilted), and it runs over the lowest point of the rim as soon as the plane gets above it (fluid.ts):
a vessel tilted a little lets out drops, one tilted a lot a stream. The stream leaves the lip at the speed of the layer of
water over it and is caught by the vessel it falls into (traceStream). The vessel never says how much water it holds; the
volume is read by the student on a scale.
Edit this file when the picture of the water or the way a vessel pours changes; update Vessel.test.ts too.
Copy this file as a starting point for another kind of container.
*/

import * as THREE from "three";
import { Basin, fall, lipSpeed, lowestLip, outlineArea, spill, volumeHeld, type Interior, type Vec3 } from "./fluid";
import { LabBody, MM, type BodySpec } from "./LabBody";

export type VesselSpec = BodySpec & {
  interior: Interior;
  /** The inner bottom above the foot of the body, mm. */
  bottom: number;
  /** The glass round the inside, mm: the stream that hits it runs down the outside. */
  wall: number;
  /** Points of the rim where the water can run over, in the frame of the inside, mm. */
  lips: Vec3[];
  /** How fast what is above the lip runs out, seconds (a narrow spout is slower). */
  tau: number;
  /** The largest volume the vessel is refilled to when it stands on the table (a jug from the tap), ml; 0 for none. */
  refill?: number;
};

/** A stream of water leaving a vessel: where it starts, which way and how fast it is thrown (m/s), how much runs. */
export type Outflow = { from: THREE.Vector3; direction: THREE.Vector3; speed: number; rate: number; ml: number };

export class Vessel extends LabBody {
  readonly basin: Basin;
  readonly inner: VesselSpec;
  /** Water in the vessel, ml. */
  volume = 0;
  readonly water: THREE.Material;
  private readonly wall: THREE.Mesh;
  private readonly surface: THREE.Mesh;
  private readonly edge: THREE.LineLoop;
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  private key = "";
  private readonly disposables: { dispose: () => void }[] = [];

  constructor(spec: VesselSpec) {
    super(spec);
    this.inner = spec;
    this.basin = new Basin(spec.interior);
    this.water = new THREE.MeshPhysicalMaterial({
      color: 0x5fb2e6,
      roughness: 0.1,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: THREE.DoubleSide,
      clippingPlanes: [this.plane],
    });

    // The wall of the water: the inside of the vessel turned round its axis, closed at the bottom, open at the top.
    const profile: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
    const steps = 48;
    for (let i = 0; i <= steps; i += 1) {
      const y = (i / steps) * spec.interior.height;
      profile.push(new THREE.Vector2(Math.max(spec.interior.radius(y) - 0.15, 0.1) * MM, y * MM));
    }
    const geometry = new THREE.LatheGeometry(profile, 64);
    this.wall = new THREE.Mesh(geometry, this.water);
    this.wall.position.y = spec.bottom * MM;
    this.wall.renderOrder = 2;
    this.surface = new THREE.Mesh(new THREE.BufferGeometry(), this.water);
    this.surface.position.y = spec.bottom * MM;
    this.surface.renderOrder = 2;
    this.edge = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x2f6f99, transparent: true, opacity: 0.8, depthWrite: false }));
    this.edge.position.y = spec.bottom * MM;
    this.edge.renderOrder = 3;
    this.group.add(this.wall, this.surface, this.edge);
    this.disposables.push(geometry, this.surface.geometry, this.edge.geometry, this.edge.material as THREE.Material);
    this.disposables.push(this.water);
    this.setVisible(false);
    // Nothing stands on an open vessel: a body let go over its mouth slides off to the side (LabBody.ts landingFloor).
    this.carries = false;
  }

  /** "Up" in the frame of the inside of the vessel. */
  up(): Vec3 {
    const u = new THREE.Vector3(0, 1, 0).applyQuaternion(this.quaternion.clone().invert());
    return { x: u.x, y: u.y, z: u.z };
  }

  /** The height of the free surface above the table, metres. */
  surfaceHeight(): number {
    const u = this.up();
    return this.position.y + this.basin.planeFor(u, this.volume * 1000) * MM + u.y * this.inner.bottom * MM;
  }

  /** A point of the inside (frame of the inside, mm) in the scene, metres. */
  insideToWorld(p: Vec3): THREE.Vector3 {
    return this.toWorld(new THREE.Vector3(p.x * MM, (p.y + this.inner.bottom) * MM, p.z * MM));
  }

  /** A point of the scene in the frame of the inside, mm. */
  worldToInside(p: THREE.Vector3): Vec3 {
    const local = p.clone().sub(this.position).applyQuaternion(this.quaternion.clone().invert());
    return { x: local.x / MM, y: local.y / MM - this.inner.bottom, z: local.z / MM };
  }

  /** Is the point of the scene inside the vessel, in the water or above it? */
  holds(p: THREE.Vector3): boolean {
    return this.basin.contains(this.worldToInside(p));
  }

  /** Is the point in the glass (the wall or the bottom)? */
  inGlass(p: THREE.Vector3): boolean {
    const q = this.worldToInside(p);
    const bottom = -this.inner.bottom;
    if (q.y < bottom || q.y > this.basin.height) return false;
    const rho = Math.hypot(q.x, q.z);
    const r = this.basin.radiusAt(q.y);
    return rho <= r + this.inner.wall && (rho > r || q.y < 0);
  }

  private setVisible(on: boolean): void {
    this.wall.visible = on;
    this.surface.visible = on;
    this.edge.visible = on;
  }

  /** Draws the water again if the volume or the tilt changed. */
  refresh(): void {
    const key = `${this.volume.toFixed(4)}|${this.quaternion.x.toFixed(4)},${this.quaternion.y.toFixed(4)},${this.quaternion.z.toFixed(4)},${this.quaternion.w.toFixed(4)}`;
    if (key === this.key) return;
    this.key = key;
    if (this.volume < 0.02) {
      this.setVisible(false);
      return;
    }
    this.setVisible(true);
    const u = this.up();
    const d = this.basin.planeFor(u, this.volume * 1000);
    this.plane.constant = this.position.y + (d + u.y * this.inner.bottom) * MM;
    const outline = this.basin.surface(u, d);
    if (outline.length < 3) {
      this.surface.visible = false;
      this.edge.visible = false;
      return;
    }
    const positions = new Float32Array((outline.length + 1) * 3);
    let cx = 0;
    let cy = 0;
    let cz = 0;
    outline.forEach((p, i) => {
      positions.set([p.x * MM, p.y * MM, p.z * MM], i * 3 + 3);
      cx += p.x;
      cy += p.y;
      cz += p.z;
    });
    positions.set([(cx / outline.length) * MM, (cy / outline.length) * MM, (cz / outline.length) * MM], 0);
    const index: number[] = [];
    for (let i = 0; i < outline.length; i += 1) index.push(0, 1 + i, 1 + ((i + 1) % outline.length));
    const surface = this.surface.geometry;
    surface.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    surface.setIndex(index);
    surface.computeVertexNormals();
    // The surface is level: its normal points up in the scene.
    surface.getAttribute("position").needsUpdate = true;
    this.edge.geometry.setAttribute("position", new THREE.BufferAttribute(positions.slice(3), 3));
    this.edge.geometry.computeBoundingSphere();
    surface.computeBoundingSphere();
  }

  /**
  The water that runs over the lip during `seconds` (and leaves the vessel), with where it starts and which way it
  goes; null when nothing runs. A vessel standing on the table is refilled if it is a jug from the tap.
  */
  pour(seconds: number): Outflow | null {
    const refill = this.inner.refill ?? 0;
    if (refill > 0 && this.state === "rest" && this.volume < refill) this.volume = Math.min(refill, this.volume + 120 * seconds);
    if (this.volume <= 0) return null;
    const u = this.up();
    const held = volumeHeld(this.basin, this.inner.lips, u);
    const before = this.volume * 1000;
    const { left, gone } = spill(before, held, this.inner.tau, seconds);
    if (gone / seconds <= 2) return null;
    // The layer over the lip is the water above it spread over the free surface: it sets how fast the stream leaves.
    const speed = lipSpeed(before - held, outlineArea(this.basin.surface(u, this.basin.planeFor(u, before))));
    this.volume = left / 1000;
    const lip = lowestLip(this.inner.lips, u).point;
    const from = this.insideToWorld(lip);
    const rimCentre = this.insideToWorld({ x: 0, y: this.basin.height, z: 0 });
    const direction = new THREE.Vector3(from.x - rimCentre.x, 0, from.z - rimCentre.z);
    if (direction.lengthSq() < 1e-10) direction.set(1, 0, 0);
    direction.normalize();
    return { from, direction, speed, rate: gone / 1000 / seconds, ml: gone / 1000 };
  }

  dispose(): void {
    for (const item of this.disposables) item.dispose();
  }
}

/**
Where a stream goes, in metres: the path it falls along from the lip, its end, and the vessel that catches it (null: it
ends on the table). A stream that falls into a vessel through its mouth stays in it, also when it then hits the inner wall
(the water runs down the glass inside); one that hits the outside of a glass runs down it to the table.
*/
export function traceStream(out: Outflow, others: Vessel[]): { points: THREE.Vector3[]; end: THREE.Vector3; target: Vessel | null } {
  const surfaces = new Map(others.map((vessel) => [vessel, vessel.volume > 0.02 ? vessel.surfaceHeight() : -1] as const));
  let target: Vessel | null = null;
  // The vessel the stream has fallen into through its mouth.
  let within: Vessel | null = null;
  const path = fall(out.from, { x: out.direction.x * out.speed, y: 0, z: out.direction.z * out.speed }, (p) => {
    if (p.y <= 0) {
      target = within;
      return true;
    }
    const point = new THREE.Vector3(p.x, p.y, p.z);
    for (const other of others) {
      if (other.holds(point)) {
        within = other;
        if (p.y <= (surfaces.get(other) ?? -1) || other.worldToInside(point).y <= 1) {
          target = other;
          return true;
        }
      } else if (other.inGlass(point)) {
        target = within === other ? other : null;
        return true;
      }
    }
    return false;
  });
  const points = path.points.map((p) => new THREE.Vector3(p.x, Math.max(p.y, 0), p.z));
  return { points, end: points[points.length - 1], target };
}
