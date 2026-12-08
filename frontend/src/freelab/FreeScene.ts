/*
This file is the 3D table of the free lab: a big lab table where the student arranges objects of the catalogue
(src/lab3d/catalog.ts) and runs the physics of the common engine on them.
Arranging ("build", the physics stands still): the left button on an object selects it and drags it over the table; it
snaps to the grid and to the edges and middles of its neighbours (Alt: no snapping) and rests on the table or on the
highest object under it, or as high above that as it was lifted; Shift with the drag lifts or lowers it instead (the
keys and the field of the page do it too: lift, setHeight). A raised object falls when the physics runs. The object under
the cursor is lit a little, the selected one gets a blue frame (its colours stay true). The page moves and turns the selected
object by the keys (layout.ts) through nudge and turn. Running: run() keeps a snapshot of the world and lets the physics
go; the hand of Bench.ts takes the objects as on the other tables; pause() stops the time, reset() brings the world back to
the snapshot exactly and the arranging goes on. The arrangement is reported to the page (onEdit) to be saved and undone.
Threads and springs (links.ts) are drawn between the points they are tied to, and follow the bodies while the physics
runs (a thread as a thin cord, a spring as a coil). To tie one, the page sets `linkTool`; then a click on an object does not
drag it but names it as an end (onPickLink).
Edit this file when the arranging or the running of the free lab changes.
Copy this file as a starting point for another table where the student builds the setup himself.
*/

import * as THREE from "three";
import { Bench, type BenchEvents, type Pick } from "../lab3d/Bench";
import { ball, beaker, block, cone, cylinder, incline, prism, pulleyStand, stand, tube, weight } from "../lab3d/catalog";
import type { Link } from "../lab3d/joints";
import type { LabBody, Surface } from "../lab3d/LabBody";
import type { WorldSnapshot } from "../lab3d/LabWorld";
import { panScale } from "../lab3d/input";
import { alongView, restHeight, SCREWED, snap, TABLE, type Footprint, type FreeLink, type FreeObject, type LinkKind } from "./layout";
import { addLinks, HINGE, hingeAxis, hingePin, hookWorld, removeLinks, wheelOf } from "./links";

export type FreeMode = "build" | "run" | "pause";

export type FreeEvents = BenchEvents & {
  /** The selected object changed (null: none). */
  onSelect?: (id: string | null) => void;
  /** The arrangement changed by the mouse or a key: the new one, and the one before (to undo). */
  onEdit?: (objects: FreeObject[], before: FreeObject[]) => void;
  onMode?: (mode: FreeMode) => void;
  /** With a link tool on, the student clicked this object as an end of a thread or a spring. */
  onPickLink?: (id: string) => void;
};

/** The body of the catalogue an object of the free lab is. */
export function bodyFor(object: FreeObject): LabBody {
  const body = shapeFor(object);
  // A surface of its own instead of that of its material (before the body is in the world: the colliders take it then).
  if (object.friction !== undefined || object.bounce !== undefined) {
    const surface = body.spec.surface;
    (body.spec as { surface: Surface }).surface = {
      ...surface,
      friction: object.friction ?? surface.friction,
      restitution: object.bounce ?? surface.restitution,
    };
  }
  return body;
}

function shapeFor(object: FreeObject): LabBody {
  const s = object.size;
  switch (object.kind) {
    case "ball":
      return ball(object.material, s[0]);
    case "block":
      return block(object.material, [s[0], s[1], s[2]]);
    case "cylinder":
      return cylinder(object.material, s[0], s[1]);
    case "roller":
      return cylinder(object.material, s[0], s[1], true);
    case "tube":
      return tube(object.material, s[0], s[1], Math.min(s[2], s[0] / 2 - 0.5), true);
    case "cone":
      return cone(object.material, s[0], s[1]);
    case "prism":
      return prism(object.material, s[0], s[1], s[2]);
    case "weight":
      return weight(s[0]);
    case "incline":
      return incline({ angle: s[0], length: s[1], width: s[2] }, { material: object.material });
    case "stand":
      return stand(s[0]);
    case "pulley":
      return pulleyStand(s[0]);
    case "beaker":
      return beaker(s[0], s[1], s[2]);
  }
}

/** What makes an object a different body (a change of it builds the body again). */
const recipe = (object: FreeObject): string => `${object.kind}|${object.material}|${object.size.join(",")}|${object.friction ?? ""}|${object.bounce ?? ""}`;

const HOVER = new THREE.Color(0x14212c);
const BLACK = new THREE.Color(0);
const FRAME = 0x2f8be0;
/** The ring turns an object by this step (rad) unless Alt (Option) is held. */
const TURN_STEP = Math.PI / 12;

export class FreeScene extends Bench {
  private objects: FreeObject[] = [];
  private readonly byId = new Map<string, { body: LabBody; recipe: string }>();
  private readonly idOf = new Map<LabBody, string>();
  mode: FreeMode = "build";
  private startSnapshot: WorldSnapshot | null = null;
  selected: string | null = null;
  private hovered: string | null = null;
  private drag: {
    id: string;
    planeY: number;
    offset: THREE.Vector2;
    before: FreeObject[];
    moved: boolean;
    lift: { fromY: number; startY: number } | null;
  } | null = null;
  /** The ring is being dragged: the object, its turn and the angle of the pointer round it when the drag began. */
  private turning: { id: string; fromYaw: number; last: number; total: number; before: FreeObject[]; moved: boolean } | null = null;
  private selectionFrame: THREE.BoxHelper | null = null;
  /** The blue ring on the table round the selected object: dragged round, it turns the object about the vertical. */
  private ring: THREE.Mesh | null = null;
  /** Its radius for the selected object as it was built (it must not change while the object turns). */
  private ringSize: { key: string; radius: number } | null = null;
  private links: FreeLink[] = [];
  private readonly linkViews = new Map<string, THREE.Mesh>();
  private engineLinks: Link[] = [];
  /** A thread or a spring is being tied: a click on an object names an end. */
  linkTool: LinkKind | null = null;
  private picked = false;
  private readonly ray = new THREE.Raycaster();

  constructor(
    canvas: HTMLCanvasElement,
    private readonly freeEvents: FreeEvents = {},
  ) {
    super(canvas, { table: { width: TABLE.width, depth: TABLE.depth, color: 0x46515b } }, freeEvents);
    this.lab.paused = true;
    // Stands and raised objects are tall: the camera may step farther back than over the small olympiad tables.
    this.controls.maxDistance = 2.5;
    this.start();
    // Playwright reads where the objects are and finds them on the picture; only the dev server exposes this.
    if (import.meta.env.DEV) {
      (canvas as HTMLCanvasElement & { freeDebug?: unknown }).freeDebug = {
        ids: () => this.objects.map((o) => o.id),
        kinds: () => this.objects.map((o) => o.kind),
        places: () => this.places(),
        screen: (id: string, foot?: boolean) => this.screenOfObject(id, foot),
        mode: () => this.mode,
        hook: (id: string) => this.hookOf(id)?.toArray() ?? null,
        pickAt: (x: number, y: number) => {
          const rect = canvas.getBoundingClientRect();
          const hit = this.pick({ clientX: rect.left + x, clientY: rect.top + y });
          return hit ? (this.idOf.get(hit.body) ?? null) : null;
        },
        selected: () => this.selected,
        yaw: (id: string) => this.objects.find((o) => o.id === id)?.yaw ?? null,
        // A point of the ring of the selected object on the picture, at this angle round it (rad, counterclockwise from +x).
        ringAt: (angle: number) => {
          if (!this.ring?.visible) return null;
          const r = this.ring.scale.x * 0.94;
          const p = this.ring.position.clone().add(new THREE.Vector3(r * Math.cos(angle), 0, -r * Math.sin(angle))).project(this.camera);
          const rect = canvas.getBoundingClientRect();
          return { x: ((p.x + 1) / 2) * rect.width, y: ((1 - p.y) / 2) * rect.height };
        },
      };
    }
  }

  protected framing(): { position: THREE.Vector3; target: THREE.Vector3 } {
    const target = new THREE.Vector3(0, 0.12, 0);
    return { position: target.clone().add(new THREE.Vector3(0, Math.sin(0.55), Math.cos(0.55)).multiplyScalar(1.1)), target };
  }

  // ---- the arrangement ----------------------------------------------------------------------------------------------

  /** Shows this arrangement (only while arranging: a running world keeps its bodies). */
  setArrangement(objects: FreeObject[], links: FreeLink[]): void {
    if (this.mode !== "build") return;
    this.links = links.map((l) => ({ ...l }));
    const keep = new Set(objects.map((o) => o.id));
    const gone = Array.from(this.byId.entries()).filter(([id, entry]) => {
      const object = objects.find((o) => o.id === id);
      return !keep.has(id) || (object !== undefined && recipe(object) !== entry.recipe);
    });
    for (const [id, { body }] of gone) this.removeBody(id, body);
    for (const object of objects) {
      let entry = this.byId.get(object.id);
      if (!entry) {
        const body = this.addBody(bodyFor(object));
        entry = { body, recipe: recipe(object) };
        this.byId.set(object.id, entry);
        this.idOf.set(body, object.id);
      }
      entry.body.place(object.x, object.z, object.yaw, object.y);
    }
    this.objects = objects.map((o) => ({ ...o, size: [...o.size] }));
    if (this.selected && !keep.has(this.selected)) this.select(null);
    this.syncLinkViews();
    this.paint();
    this.dirty = true;
  }

  // ---- threads and springs --------------------------------------------------------------------------------------------

  private find = (id: string): { object: FreeObject; body: LabBody } | null => {
    const object = this.objects.find((o) => o.id === id);
    const entry = this.byId.get(id);
    return object && entry ? { object, body: entry.body } : null;
  };

  /**
  The arrangement with the object `a` moved so it hangs on a hinge under `b`: its top 10 mm under the top of b. The page
  makes it one change together with the new hinge.
  */
  hungUnder(a: string, b: string): FreeObject[] {
    const one = this.find(a);
    const two = this.find(b);
    if (!one || !two) return this.copy();
    const goal = hookWorld(two.object, two.body).add(new THREE.Vector3(0, -HINGE.gap, 0));
    const shift = goal.sub(hookWorld(one.object, one.body));
    return this.copy().map((o) => (o.id === a ? { ...o, x: o.x + shift.x, y: Math.max(0, o.y + shift.y), z: o.z + shift.z } : o));
  }

  /** The length of a thread from the top of a over the wheel of the pulley p to the top of b, as they stand now (m). */
  pulleyLength(a: string, p: string, b: string): number {
    const wheel = this.find(p);
    const one = this.hookOf(a);
    const two = this.hookOf(b);
    if (!wheel || !one || !two) return 0.3;
    const { centre, radius, axis } = wheelOf(wheel.object, wheel.body);
    const side = axis.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
    const leaves = (point: THREE.Vector3) => centre.clone().addScaledVector(side, (point.clone().sub(centre).dot(side) >= 0 ? 1 : -1) * radius);
    return one.distanceTo(leaves(one)) + two.distanceTo(leaves(two));
  }

  /** Where a link is tied to this object now (m). */
  hookOf(id: string): THREE.Vector3 | null {
    const found = this.find(id);
    return found ? hookWorld(found.object, found.body) : null;
  }

  /** Makes and removes the pictures of the links so there is one for every link. */
  private syncLinkViews(): void {
    const ids = new Set(this.links.map((l) => l.id));
    for (const [id, mesh] of [...this.linkViews.entries()].filter(([id]) => !ids.has(id))) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      this.linkViews.delete(id);
    }
    for (const link of this.links) {
      if (this.linkViews.has(link.id)) continue;
      const material = new THREE.MeshStandardMaterial(
        link.kind === "spring"
          ? { color: 0xa9b3bd, roughness: 0.35, metalness: 0.8 }
          : link.kind === "hinge"
            ? { color: 0x2b2f33, roughness: 0.4, metalness: 0.7 }
            : { color: 0x3b3b3b, roughness: 0.9 },
      );
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
      mesh.userData.noPick = true;
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.linkViews.set(link.id, mesh);
    }
    this.drawLinks();
  }

  /** Draws every link between its two ends as they are now: a thin cord for a thread, a coil for a spring. */
  private drawLinks(): void {
    for (const link of this.links) {
      const mesh = this.linkViews.get(link.id);
      const p = this.hookOf(link.a);
      const q = this.hookOf(link.b);
      if (!mesh || !p || !q) continue;
      if (link.kind === "hinge") {
        // The axle: a short dark pin through the hinge point.
        const other = this.find(link.b);
        if (!other) continue;
        if (!(mesh.geometry instanceof THREE.CylinderGeometry)) {
          mesh.geometry.dispose();
          mesh.geometry = new THREE.CylinderGeometry(0.003, 0.003, 0.04, 16);
        }
        mesh.position.copy(hingePin(other.object, other.body));
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hingeAxis(other.body));
        continue;
      }
      if (link.kind === "pulley") {
        const wheel = link.via ? this.find(link.via) : null;
        if (!wheel) continue;
        const { centre, radius, axis } = wheelOf(wheel.object, wheel.body);
        const up = new THREE.Vector3(0, 1, 0);
        const side = axis.clone().cross(up).normalize();
        // The angle on the wheel where each strand leaves it (0: the side of +side, π: the other side), over its top.
        const leave = (point: THREE.Vector3): number => (point.clone().sub(centre).dot(side) >= 0 ? 0 : Math.PI);
        const from = leave(p);
        const to = leave(q);
        const arc: THREE.Vector3[] = [];
        const steps = from === to ? 1 : 12;
        for (let i = 0; i <= steps; i += 1) {
          const angle = from + ((to - from) * i) / steps;
          arc.push(centre.clone().addScaledVector(side, Math.cos(angle) * (radius + 0.001)).addScaledVector(up, Math.sin(angle) * (radius + 0.001)));
        }
        mesh.geometry.dispose();
        mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p, ...arc, q], false, "catmullrom", 0), 64, 0.0006, 6, false);
        continue;
      }
      const along = q.clone().sub(p);
      const length = Math.max(along.length(), 1e-4);
      let curve: THREE.Curve<THREE.Vector3>;
      if (link.kind === "thread") {
        curve = new THREE.LineCurve3(p, q);
      } else {
        // A coil of radius 6 mm, one turn per 8 mm of its rest length, stretched between the ends.
        const turns = Math.max(4, Math.round(link.length / 8));
        const axis = along.clone().divideScalar(length);
        const side = Math.abs(axis.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(axis).normalize() : new THREE.Vector3(1, 0, 0);
        const other = axis.clone().cross(side);
        const points: THREE.Vector3[] = [];
        const n = turns * 16;
        for (let i = 0; i <= n; i += 1) {
          const t = i / n;
          const r = i < 8 || i > n - 8 ? 0 : 0.006;
          const angle = t * turns * Math.PI * 2;
          points.push(
            p
              .clone()
              .addScaledVector(axis, t * length)
              .addScaledVector(side, Math.cos(angle) * r)
              .addScaledVector(other, Math.sin(angle) * r),
          );
        }
        curve = new THREE.CatmullRomCurve3(points);
      }
      mesh.geometry.dispose();
      mesh.geometry = new THREE.TubeGeometry(
        curve,
        link.kind === "thread" ? 1 : Math.max(64, Math.round(link.length / 8) * 16),
        link.kind === "thread" ? 0.0006 : 0.0008,
        6,
        false,
      );
    }
  }

  protected frameHook(): void {
    if (this.mode === "run" && this.links.length > 0) {
      this.drawLinks();
      this.dirty = true;
    }
  }

  private removeBody(id: string, body: LabBody): void {
    this.lab.remove(body);
    this.scene.remove(body.group);
    body.group.traverse((item) => {
      const mesh = item as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else material?.dispose();
    });
    this.byId.delete(id);
    this.idOf.delete(body);
  }

  /** The box of an object on the table seen from above, from its picture. */
  private footprint(id: string): Footprint & { cx: number; cz: number } {
    const body = this.byId.get(id)!.body;
    const box = new THREE.Box3().setFromObject(body.group);
    const centre = box.getCenter(new THREE.Vector3());
    return {
      id,
      x: centre.x,
      z: centre.z,
      hx: (box.max.x - box.min.x) / 2,
      hz: (box.max.z - box.min.z) / 2,
      top: box.max.y,
      cx: centre.x - body.position.x,
      cz: centre.z - body.position.z,
    };
  }

  private others(id: string): Footprint[] {
    return [...this.byId.keys()].filter((other) => other !== id).map((other) => this.footprint(other));
  }

  /** A free place on the table for an object of this size (m, half sizes): the first spot of a grid from the middle out. */
  freeSpot(hx: number, hz: number): { x: number; z: number } {
    const all = [...this.byId.keys()].map((id) => this.footprint(id));
    const maxX = TABLE.width / 2 - hx - 0.04;
    const maxZ = TABLE.depth / 2 - hz - 0.04;
    for (let ring = 0; ring < 20; ring += 1) {
      for (let i = -ring; i <= ring; i += 1) {
        for (let j = -ring; j <= ring; j += 1) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
          const x = i * 0.08;
          const z = j * 0.08;
          if (Math.abs(x) > maxX || Math.abs(z) > maxZ) continue;
          if (all.every((o) => Math.abs(o.x - x) >= o.hx + hx + 0.01 || Math.abs(o.z - z) >= o.hz + hz + 0.01)) return { x, z };
        }
      }
    }
    return { x: 0, z: 0 };
  }

  private moveTo(id: string, x: number, z: number, free: boolean): void {
    const object = this.objects.find((o) => o.id === id);
    const entry = this.byId.get(id);
    if (!object || !entry) return;
    const own = this.footprint(id);
    const others = this.others(id);
    // How high it was lifted above what it stood on: it keeps that over the new place.
    const lifted = Math.max(0, object.y - restHeight(own.x, own.z, own, others));
    // Snapping and resting are for the box; the foot of the body is that far from the middle of the box.
    let cx = x + own.cx;
    let cz = z + own.cz;
    const snapped = snap(cx, cz, own, others, free);
    cx = Math.min(Math.max(snapped.x, -TABLE.width / 2 + own.hx), TABLE.width / 2 - own.hx);
    cz = Math.min(Math.max(snapped.z, -TABLE.depth / 2 + own.hz), TABLE.depth / 2 - own.hz);
    object.x = cx - own.cx;
    object.z = cz - own.cz;
    object.y = restHeight(cx, cz, own, others) + lifted;
    entry.body.place(object.x, object.z, object.yaw, object.y);
    this.frameSelected();
    this.drawLinks();
    this.dirty = true;
  }

  /** Puts the foot of the object at the height y (m), never lower than what is under it. */
  private toHeight(id: string, y: number): void {
    const object = this.objects.find((o) => o.id === id);
    const entry = this.byId.get(id);
    if (!object || !entry) return;
    const own = this.footprint(id);
    object.y = Math.min(Math.max(y, restHeight(own.x, own.z, own, this.others(id))), 1);
    entry.body.place(object.x, object.z, object.yaw, object.y);
    this.frameSelected();
    this.drawLinks();
    this.dirty = true;
  }

  /** Raises (dy > 0) or lowers the selected object, m. */
  lift(dy: number): void {
    if (this.mode !== "build" || !this.selected) return;
    const before = this.copy();
    const object = this.objects.find((o) => o.id === this.selected)!;
    // A stand, an incline, a pulley and a beaker are screwed to the table.
    if (SCREWED.has(object.kind)) return;
    this.toHeight(object.id, object.y + dy);
    this.freeEvents.onEdit?.(this.copy(), before);
  }

  /** Puts the foot of the object at this height above the table, m (from the field of the page). */
  setHeight(id: string, y: number): void {
    if (this.mode !== "build") return;
    const before = this.copy();
    this.toHeight(id, y);
    this.freeEvents.onEdit?.(this.copy(), before);
  }

  private copy(): FreeObject[] {
    return this.objects.map((o) => ({ ...o, size: [...o.size] }));
  }

  /** Moves the selected object across the picture: dx to the right, dz toward the viewer (m). */
  nudge(dx: number, dz: number): void {
    if (this.mode !== "build" || !this.selected) return;
    const before = this.copy();
    const object = this.objects.find((o) => o.id === this.selected)!;
    const p = this.camera.position.clone().sub(this.controls.target);
    const move = alongView(dx, dz, Math.atan2(p.x, p.z));
    this.moveTo(object.id, object.x + move.x, object.z + move.z, true);
    this.freeEvents.onEdit?.(this.copy(), before);
  }

  /** Turns the selected object about the vertical (radians, + counterclockwise seen from above). */
  turn(angle: number): void {
    const object = this.objects.find((o) => o.id === this.selected);
    if (object) this.turnTo(object.id, object.yaw + angle);
  }

  /** Sets the turn of an object about the vertical, radians (from the field of the page). */
  turnTo(id: string, yaw: number): void {
    const object = this.objects.find((o) => o.id === id);
    if (this.mode !== "build" || !object) return;
    const before = this.copy();
    object.yaw = yaw;
    this.byId.get(object.id)!.body.place(object.x, object.z, object.yaw, object.y);
    // After the turn its box is different: it may rest on something else now.
    this.moveTo(object.id, object.x, object.z, true);
    this.freeEvents.onEdit?.(this.copy(), before);
  }

  select(id: string | null): void {
    if (this.selected === id) return;
    this.selected = id;
    this.paint();
    this.freeEvents.onSelect?.(id);
  }

  /** Lights the object under the cursor a little and frames the selected one. */
  private paint(): void {
    for (const [id, { body }] of this.byId) {
      const color = this.mode === "build" && id === this.hovered && id !== this.selected ? HOVER : BLACK;
      body.group.traverse((item) => {
        const material = (item as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (material && "emissive" in material) material.emissive.copy(color);
      });
    }
    this.frameSelected();
    this.dirty = true;
  }

  /** The blue frame and the ring around the selected object while arranging. */
  private frameSelected(): void {
    const body = this.mode === "build" && this.selected ? this.byId.get(this.selected)?.body : undefined;
    if (!body) {
      if (this.selectionFrame) {
        this.scene.remove(this.selectionFrame);
        this.selectionFrame.dispose();
        this.selectionFrame = null;
      }
      this.placeRing(undefined);
      return;
    }
    if (!this.selectionFrame) {
      this.selectionFrame = new THREE.BoxHelper(body.group, FRAME);
      this.selectionFrame.userData.noPick = true;
      this.scene.add(this.selectionFrame);
    }
    this.selectionFrame.setFromObject(body.group);
    this.placeRing(body);
  }

  /** The ring round the selected body: just outside its box seen from above, at its foot. */
  private placeRing(body: LabBody | undefined): void {
    if (!body) {
      if (this.ring) this.ring.visible = false;
      return;
    }
    if (!this.ring) {
      this.ring = new THREE.Mesh(
        new THREE.RingGeometry(0.88, 1, 64).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: FRAME, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
      );
      this.ring.userData.noPick = true;
      this.ring.renderOrder = 2;
      this.scene.add(this.ring);
    }
    const key = `${this.selected}|${this.byId.get(this.selected!)?.recipe}`;
    if (this.ringSize?.key !== key) {
      const box = new THREE.Box3().setFromObject(body.group);
      const half = Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
      this.ringSize = { key, radius: Math.min(half + 0.03, 0.6) };
    }
    this.ring.scale.setScalar(this.ringSize.radius);
    this.ring.position.set(body.position.x, body.position.y + 0.002, body.position.z);
    this.ring.visible = true;
  }

  /** The angle of the pointer round the selected object on the plane of the ring (+ counterclockwise seen from above). */
  private ringAngle(event: { clientX: number; clientY: number }): number | null {
    if (!this.ring) return null;
    const point = this.toPoint(event);
    if (!point) return null;
    this.ray.setFromCamera(point, this.camera);
    const { origin, direction } = this.ray.ray;
    if (Math.abs(direction.y) < 1e-4) return null;
    const t = (this.ring.position.y - origin.y) / direction.y;
    if (t < 0) return null;
    return Math.atan2(-(origin.z + direction.z * t - this.ring.position.z), origin.x + direction.x * t - this.ring.position.x);
  }

  /** While arranging, the ring of the selected object comes before the bodies under the pointer. */
  protected pick(event: { clientX: number; clientY: number }): Pick | null {
    const body = this.selected ? this.byId.get(this.selected)?.body : undefined;
    if (this.ring?.visible && body && this.mode === "build" && !this.linkTool) {
      const point = this.toPoint(event);
      if (point) {
        this.ray.setFromCamera(point, this.camera);
        const hit = this.ray.intersectObject(this.ring, false)[0];
        if (hit) return { body, point: hit.point.clone(), press: "turn" };
      }
    }
    return super.pick(event);
  }

  // ---- running ------------------------------------------------------------------------------------------------------

  private setMode(mode: FreeMode): void {
    this.mode = mode;
    this.lab.paused = mode !== "run";
    this.paint();
    this.freeEvents.onMode?.(mode);
  }

  /** Runs the physics (from the arrangement: a snapshot is kept for reset), or goes on after a pause. */
  run(): void {
    if (this.mode === "run") return;
    if (this.mode === "build") {
      // The threads and springs join the physics only for the experiment; the snapshot keeps them too.
      this.engineLinks = addLinks(this.lab, this.links, this.find);
      this.startSnapshot = this.lab.snapshot();
    }
    this.setMode("run");
  }

  pause(): void {
    if (this.mode === "run") this.setMode("pause");
  }

  /** Brings the world back to how it was arranged, exactly, and goes back to arranging. */
  reset(): void {
    if (this.mode === "build") return;
    this.letGo();
    if (this.startSnapshot) this.lab.restore(this.startSnapshot);
    removeLinks(this.lab, this.engineLinks);
    this.engineLinks = [];
    for (const body of this.lab.bodies) body.sync();
    this.startSnapshot = null;
    this.drawLinks();
    this.setMode("build");
    this.dirty = true;
  }

  // ---- the mouse while arranging --------------------------------------------------------------------------------------

  protected hoverHint(hit: Pick | null) {
    if (this.mode !== "build") return super.hoverHint(hit);
    const id = hit ? (this.idOf.get(hit.body) ?? null) : null;
    if (hit?.press === "turn") return "turn";
    if (id !== this.hovered) {
      this.hovered = id;
      this.paint();
    }
    return id ? (this.linkTool ? "link" : "move") : null;
  }

  protected editDown(event: PointerEvent, hit: Pick | null): boolean {
    if (this.mode !== "build") return false;
    const id = hit ? (this.idOf.get(hit.body) ?? null) : null;
    if (!id || !hit) {
      // The empty table: the selection goes, the camera turns as usual.
      if (!this.linkTool) this.select(null);
      return false;
    }
    if (this.linkTool) {
      this.picked = true;
      this.freeEvents.onPickLink?.(id);
      return true;
    }
    const object = this.objects.find((o) => o.id === id)!;
    if (hit.press === "turn") {
      const angle = this.ringAngle(event);
      if (angle === null) return false;
      this.turning = { id, fromYaw: object.yaw, last: angle, total: 0, before: this.copy(), moved: false };
      this.showHint("turn", event);
      return true;
    }
    this.select(id);
    this.drag = {
      id,
      planeY: hit.point.y,
      offset: new THREE.Vector2(object.x - hit.point.x, object.z - hit.point.z),
      before: this.copy(),
      moved: false,
      // Shift: the drag lifts and lowers the object instead of moving it over the table.
      lift: event.shiftKey && !SCREWED.has(object.kind) ? { fromY: object.y, startY: event.clientY } : null,
    };
    this.showHint("moving", event);
    return true;
  }

  protected editMove(event: PointerEvent): boolean {
    if (this.turning) {
      const angle = this.ringAngle(event);
      const object = this.objects.find((o) => o.id === this.turning!.id);
      if (angle !== null && object) {
        // Summed step by step: the object may go round more than once.
        const step = angle - this.turning.last;
        this.turning.total += Math.atan2(Math.sin(step), Math.cos(step));
        this.turning.last = angle;
        const delta = this.turning.total;
        // Steps of 15° from the turn it had; Alt (Option): any angle.
        const yaw = event.altKey ? this.turning.fromYaw + delta : this.turning.fromYaw + Math.round(delta / TURN_STEP) * TURN_STEP;
        if (yaw !== object.yaw) {
          object.yaw = yaw;
          this.byId.get(object.id)!.body.place(object.x, object.z, object.yaw, object.y);
          this.moveTo(object.id, object.x, object.z, true);
          this.turning.moved = true;
        }
      }
      this.showHint("turn", event);
      return true;
    }
    if (!this.drag) return false;
    if (this.drag.lift) {
      const body = this.byId.get(this.drag.id)!.body;
      const distance = this.camera.position.distanceTo(body.position);
      const k = panScale(distance, this.camera.fov, this.canvas.clientHeight);
      this.toHeight(this.drag.id, this.drag.lift.fromY + (this.drag.lift.startY - event.clientY) * k);
      this.drag.moved = true;
      this.showHint("moving", event);
      return true;
    }
    const point = this.toPoint(event);
    if (!point) return true;
    this.ray.setFromCamera(point, this.camera);
    const { origin, direction } = this.ray.ray;
    if (Math.abs(direction.y) < 1e-4) return true;
    const t = (this.drag.planeY - origin.y) / direction.y;
    if (t < 0) return true;
    const x = origin.x + direction.x * t + this.drag.offset.x;
    const z = origin.z + direction.z * t + this.drag.offset.y;
    this.moveTo(this.drag.id, x, z, event.altKey);
    this.drag.moved = true;
    this.showHint("moving", event);
    return true;
  }

  protected editUp(event: PointerEvent): boolean {
    if (this.picked) {
      this.picked = false;
      return true;
    }
    if (this.turning) {
      const { before, moved } = this.turning;
      this.turning = null;
      this.showHint("turn", event);
      if (moved) this.freeEvents.onEdit?.(this.copy(), before);
      return true;
    }
    if (!this.drag) return false;
    const { before, moved } = this.drag;
    this.drag = null;
    this.showHint("move", event);
    if (moved) this.freeEvents.onEdit?.(this.copy(), before);
    return true;
  }

  /** For the browser checks of the dev server: where an object is on the picture, in CSS pixels. */
  screenOfObject(id: string, foot = false): { x: number; y: number } | null {
    const entry = this.byId.get(id);
    if (!entry) return null;
    const box = new THREE.Box3().setFromObject(entry.body.group);
    // The middle of its box, or a point just above its foot (the middle of the box of a stand is empty air).
    const p = (foot ? entry.body.position.clone().add(new THREE.Vector3(0, 0.004, 0)) : box.getCenter(new THREE.Vector3())).project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return { x: ((p.x + 1) / 2) * rect.width, y: ((1 - p.y) / 2) * rect.height };
  }

  /** The bodies as they are now (for the checks): id → place of the foot, m. */
  places(): Record<string, { x: number; y: number; z: number }> {
    const out: Record<string, { x: number; y: number; z: number }> = {};
    for (const [id, { body }] of this.byId) out[id] = { x: body.position.x, y: body.position.y, z: body.position.z };
    return out;
  }
}
