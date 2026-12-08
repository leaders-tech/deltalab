/*
This file is the 3D table of the free lab: a big lab table where the student arranges objects of the catalogue
(src/lab3d/catalog.ts) and runs the physics of the common engine on them.
Arranging ("build", the physics stands still): the left button on an object selects it and drags it over the table; it
snaps to the grid and to the edges and middles of its neighbours (Alt: no snapping) and rests on the table or on the
highest object under it; the object under the cursor is lit, the selected one more. The page moves and turns the selected
object by the keys (layout.ts) through nudge and turn. Running: run() keeps a snapshot of the world and lets the physics
go; the hand of Bench.ts takes the objects as on the other tables; pause() stops the time, reset() brings the world back to
the snapshot exactly and the arranging goes on. The arrangement is reported to the page (onEdit) to be saved and undone.
Edit this file when the arranging or the running of the free lab changes.
Copy this file as a starting point for another table where the student builds the setup himself.
*/

import * as THREE from "three";
import { Bench, type BenchEvents, type Pick } from "../lab3d/Bench";
import { ball, block, cylinder, incline, weight } from "../lab3d/catalog";
import type { LabBody } from "../lab3d/LabBody";
import type { WorldSnapshot } from "../lab3d/LabWorld";
import { alongView, restHeight, snap, TABLE, type Footprint, type FreeObject } from "./layout";

export type FreeMode = "build" | "run" | "pause";

export type FreeEvents = BenchEvents & {
  /** The selected object changed (null: none). */
  onSelect?: (id: string | null) => void;
  /** The arrangement changed by the mouse or a key: the new one, and the one before (to undo). */
  onEdit?: (objects: FreeObject[], before: FreeObject[]) => void;
  onMode?: (mode: FreeMode) => void;
};

/** The body of the catalogue an object of the free lab is. */
export function bodyFor(object: FreeObject): LabBody {
  const s = object.size;
  switch (object.kind) {
    case "ball":
      return ball(object.material, s[0]);
    case "block":
      return block(object.material, [s[0], s[1], s[2]]);
    case "cylinder":
      return cylinder(object.material, s[0], s[1]);
    case "weight":
      return weight(s[0]);
    case "incline":
      return incline({ angle: s[0], length: s[1], width: s[2] }, { material: object.material });
  }
}

/** What makes an object a different body (a change of it builds the body again). */
const recipe = (object: FreeObject): string => `${object.kind}|${object.material}|${object.size.join(",")}`;

const HOVER = new THREE.Color(0x1d3346);
const SELECTED = new THREE.Color(0x2f6aa8);

export class FreeScene extends Bench {
  private objects: FreeObject[] = [];
  private readonly byId = new Map<string, { body: LabBody; recipe: string }>();
  private readonly idOf = new Map<LabBody, string>();
  mode: FreeMode = "build";
  private startSnapshot: WorldSnapshot | null = null;
  selected: string | null = null;
  private hovered: string | null = null;
  private drag: { id: string; planeY: number; offset: THREE.Vector2; before: FreeObject[]; moved: boolean } | null = null;
  private readonly ray = new THREE.Raycaster();

  constructor(
    canvas: HTMLCanvasElement,
    private readonly freeEvents: FreeEvents = {},
  ) {
    super(canvas, { table: { width: TABLE.width, depth: TABLE.depth, color: 0x46515b } }, freeEvents);
    this.lab.paused = true;
    this.start();
    // Playwright reads where the objects are and finds them on the picture; only the dev server exposes this.
    if (import.meta.env.DEV) {
      (canvas as HTMLCanvasElement & { freeDebug?: unknown }).freeDebug = {
        ids: () => this.objects.map((o) => o.id),
        kinds: () => this.objects.map((o) => o.kind),
        places: () => this.places(),
        screen: (id: string) => this.screenOfObject(id),
        mode: () => this.mode,
        selected: () => this.selected,
      };
    }
  }

  protected framing(): { position: THREE.Vector3; target: THREE.Vector3 } {
    const target = new THREE.Vector3(0, 0.05, 0);
    return { position: target.clone().add(new THREE.Vector3(0, Math.sin(0.62), Math.cos(0.62)).multiplyScalar(1.25)), target };
  }

  // ---- the arrangement ----------------------------------------------------------------------------------------------

  /** Shows this arrangement (only while arranging: a running world keeps its bodies). */
  setObjects(objects: FreeObject[]): void {
    if (this.mode !== "build") return;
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
    this.paint();
    this.dirty = true;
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
    // Snapping and resting are for the box; the foot of the body is that far from the middle of the box.
    let cx = x + own.cx;
    let cz = z + own.cz;
    const snapped = snap(cx, cz, own, others, free);
    cx = Math.min(Math.max(snapped.x, -TABLE.width / 2 + own.hx), TABLE.width / 2 - own.hx);
    cz = Math.min(Math.max(snapped.z, -TABLE.depth / 2 + own.hz), TABLE.depth / 2 - own.hz);
    object.x = cx - own.cx;
    object.z = cz - own.cz;
    object.y = restHeight(cx, cz, own, others);
    entry.body.place(object.x, object.z, object.yaw, object.y);
    this.dirty = true;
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
    if (this.mode !== "build" || !this.selected) return;
    const before = this.copy();
    const object = this.objects.find((o) => o.id === this.selected)!;
    object.yaw += angle;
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

  /** Lights the object under the cursor and, more, the selected one. */
  private paint(): void {
    for (const [id, { body }] of this.byId) {
      const color = this.mode === "build" && id === this.selected ? SELECTED : this.mode === "build" && id === this.hovered ? HOVER : null;
      body.group.traverse((item) => {
        const material = (item as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (material && "emissive" in material) material.emissive.copy(color ?? new THREE.Color(0));
      });
    }
    this.dirty = true;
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
    if (this.mode === "build") this.startSnapshot = this.lab.snapshot();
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
    for (const body of this.lab.bodies) body.sync();
    this.startSnapshot = null;
    this.setMode("build");
    this.dirty = true;
  }

  // ---- the mouse while arranging --------------------------------------------------------------------------------------

  protected hoverHint(hit: Pick | null) {
    if (this.mode !== "build") return super.hoverHint(hit);
    const id = hit ? (this.idOf.get(hit.body) ?? null) : null;
    if (id !== this.hovered) {
      this.hovered = id;
      this.paint();
    }
    return id ? "move" : null;
  }

  protected editDown(event: PointerEvent, hit: Pick | null): boolean {
    if (this.mode !== "build") return false;
    const id = hit ? (this.idOf.get(hit.body) ?? null) : null;
    if (!id || !hit) {
      // The empty table: the selection goes, the camera turns as usual.
      this.select(null);
      return false;
    }
    this.select(id);
    const object = this.objects.find((o) => o.id === id)!;
    this.drag = { id, planeY: hit.point.y, offset: new THREE.Vector2(object.x - hit.point.x, object.z - hit.point.z), before: this.copy(), moved: false };
    this.showHint("moving", event);
    return true;
  }

  protected editMove(event: PointerEvent): boolean {
    if (!this.drag) return false;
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
    if (!this.drag) return false;
    const { before, moved } = this.drag;
    this.drag = null;
    this.showHint("move", event);
    if (moved) this.freeEvents.onEdit?.(this.copy(), before);
    return true;
  }

  /** For the browser checks of the dev server: where an object is on the picture, in CSS pixels. */
  screenOfObject(id: string): { x: number; y: number } | null {
    const entry = this.byId.get(id);
    if (!entry) return null;
    const box = new THREE.Box3().setFromObject(entry.body.group);
    const p = box.getCenter(new THREE.Vector3()).project(this.camera);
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
