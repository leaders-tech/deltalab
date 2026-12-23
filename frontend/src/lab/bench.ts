/*
This file is the lab bench: the equipment lying on the table, dragging it with the mouse, snapping it onto its place
in the setup, taking it off again, and the accent-coloured marks that show where a dragged piece fits.
Edit this file when dragging, snapping, or the way pieces fly to their place change. The assembly rules live in state.ts.
Copy this file as a starting point when another experiment needs drag-and-drop assembly.
*/

import * as THREE from "three";
import { BOB_IDS, CLAMP_MAX, CLAMP_MIN, HOOK, type BobId } from "./physics";
import { fitString, hangingOn, missingFor, roundClampHeight, type PlaceOptions, type Setup, type SetupItemId } from "./state";
import {
  FOOT,
  FOOT_Z,
  PART_IDS,
  RING_R,
  ROD_X,
  ROD_Z,
  STOPWATCH_SPOT,
  TABLE,
  TAPE_X,
  TAPE_Z,
  buildBallHolder,
  buildHangingTape,
  buildPart,
  dragMode,
  isInstalled,
  itemOf,
  makeBallMaterial,
  makeMaterials,
  mountPose,
  partName,
  trayPose,
  type Materials,
  type PartId,
  type Pose,
} from "./equipment";
import { t } from "../shared/i18n";

export type BenchEvents = {
  onPlace: (item: SetupItemId, options: PlaceOptions) => void;
  onRemove: (item: SetupItemId) => void;
  onHint: (text: string) => void;
};

export const SNAP_TABLE = 0.09; // m: a piece that slides on the table snaps when it is this close to its mark
const FLY_SPEED = 11; // 1/s: how fast pieces fly to their place
const CLICK_PX = 4; // a press that moves less than this is a click, not a drag
const WAIT_MS = 700; // how long a dropped piece waits for the page to accept it before it flies back
const GROW_MS = 350; // the string and the tape unroll this long after they are fixed
export const KNOB_TURN = 20; // rad per metre: the star knobs of the boss turn this much while it slides along the rod
const KNOB_EASE = 9; // 1/s: the knobs catch up with the slide smoothly and stop a moment after it
const ACCENT = 0x0091b3; // --accent in shared/tokens.css

// Pieces that look different once mounted: the coil becomes a straight string, a ball moves to the swing, the case becomes the hanging tape.
const REPLACED = new Set<PartId>(["string", "steel30", "brass20", "wood30", "tape"]);

/** Height of the point on a vertical rod (at x, z) that is closest to a ray. Used to slide the clamp along the rod. */
export function rodHeightFromRay(origin: THREE.Vector3, direction: THREE.Vector3, x: number, z: number): number {
  const d = direction.clone().normalize();
  const w0 = new THREE.Vector3(x - origin.x, -origin.y, z - origin.z);
  const b = d.y;
  const denominator = 1 - b * b;
  if (denominator < 1e-6) return origin.y; // the ray runs along the rod
  return (b * d.dot(w0) - w0.y) / denominator;
}

/** Distance between two points measured on the table (x and z only). */
export function tableDistance(a: THREE.Vector3, b: THREE.Vector3): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Keep a point that slides on the table inside the table top. */
export function clampToTable(p: THREE.Vector3): THREE.Vector3 {
  const halfW = TABLE.width / 2 - 0.05;
  const halfD = TABLE.depth / 2 - 0.05;
  p.x = Math.min(halfW, Math.max(-halfW, p.x));
  p.z = Math.min(TABLE.centerZ + halfD, Math.max(TABLE.centerZ - halfD, p.z));
  return p;
}

type Part = { id: PartId; object: THREE.Group; tray: Pose; arrived: boolean; arrivedAt: number; holdUntil: number };

type Drag = {
  part: Part;
  plane: THREE.Plane;
  offset: THREE.Vector3;
  startX: number;
  startY: number;
  moved: boolean;
  snapped: boolean;
  height: number; // where the clamp is on the rod while it slides
  locked: boolean; // things hang on the clamp: it may only slide along the rod
  blocked: string | null; // why this piece cannot be put in place yet
  installed: boolean;
};

export class Bench {
  private materials: Materials = makeMaterials();
  private ballMaterials = Object.fromEntries(BOB_IDS.map((id) => [id, makeBallMaterial(id)])) as Record<BobId, THREE.MeshPhysicalMaterial>;
  private parts = new Map<PartId, Part>();
  private aliases = new Map<THREE.Object3D, PartId>();
  private setup: Setup | null = null;
  private drag: Drag | null = null;
  private lifted: PartId | null = null; // a mounted string or tape that the student is pulling off
  private previewHeight: number | null = null; // the clamp height while the clamp slides on the rod
  private pendingUntil = 0; // lifted and previewHeight wait this long for the new setup from the page
  private knobLastY: number | null = null; // where the boss was on the rod in the last frame
  private knobTarget = 0; // radians the knobs should be turned by now
  private knobAngle = 0; // radians they are turned (catching up with knobTarget)
  private tapeStrip: THREE.Group | null = null;
  private tapeHeight = -1;
  private marks: { stand: THREE.Group; rod: THREE.Mesh; point: THREE.Mesh; spot: THREE.Mesh };
  private holder: THREE.Mesh;
  assembling = false;

  constructor(
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    private canvas: HTMLCanvasElement,
    private events: BenchEvents,
    private ballWorld: () => THREE.Vector3,
  ) {
    for (const id of PART_IDS) {
      const object = buildPart(id, this.materials, this.ballMaterials);
      object.userData.partId = id;
      object.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = child.material !== this.materials.mark && id !== "protractor";
          child.receiveShadow = true;
        }
      });
      const tray = trayPose(id);
      object.position.copy(tray.position);
      object.quaternion.copy(tray.quaternion);
      scene.add(object);
      this.parts.set(id, { id, object, tray, arrived: false, arrivedAt: 0, holdUntil: 0 });
    }
    this.holder = buildBallHolder(this.materials);
    this.holder.receiveShadow = true;
    scene.add(this.holder);
    this.marks = this.buildMarks();
  }

  private buildMarks() {
    const fill = () => new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.16, depthWrite: false });
    const stand = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(FOOT.width, FOOT.length), fill());
    plate.rotation.x = -Math.PI / 2;
    const outline = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(FOOT.width, FOOT.length)),
      new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.8 }),
    );
    outline.rotation.x = -Math.PI / 2;
    stand.add(plate, outline);
    stand.position.set(ROD_X, 0.0015, ROD_Z + FOOT_Z);
    const rodLength = CLAMP_MAX - CLAMP_MIN + 0.04;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, rodLength, 20, 1, true), fill());
    rod.position.set(ROD_X, (CLAMP_MIN + CLAMP_MAX) / 2 + RING_R, ROD_Z);
    // The point mark is drawn over everything, so it is seen even behind the rod or the arm.
    const point = new THREE.Mesh(
      new THREE.SphereGeometry(0.011, 20, 14),
      new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false }),
    );
    point.renderOrder = 10;
    const spot = new THREE.Mesh(new THREE.CircleGeometry(0.045, 40), fill());
    spot.rotation.x = -Math.PI / 2;
    spot.position.set(STOPWATCH_SPOT.x, 0.0015, STOPWATCH_SPOT.z);
    for (const mark of [stand, rod, point, spot]) {
      mark.visible = false;
      this.scene.add(mark);
    }
    return { stand, rod, point, spot };
  }

  /** Objects that stand for a part when it is mounted (the straight string, the hanging tape) and can be grabbed too. */
  addAlias(object: THREE.Object3D, id: PartId): void {
    this.aliases.set(object, id);
  }

  setSetup(next: Setup): void {
    const previous = this.setup;
    this.setup = next;
    for (const part of this.parts.values()) {
      const now = isInstalled(next, part.id);
      if (!previous) {
        // A saved project opens with its setup already assembled.
        if (now) {
          this.place(part, mountPose(part.id, next));
          part.arrived = true;
          part.arrivedAt = -Infinity;
        }
        continue;
      }
      const was = isInstalled(previous, part.id);
      if (was && !now) {
        // A replaced piece reappears where its mounted form was, then flies back to the table.
        if (REPLACED.has(part.id) && part.arrived && this.lifted !== part.id) {
          const start = mountPose(part.id, previous);
          if (itemOf(part.id) === "bob") start.position.copy(this.ballWorld());
          this.place(part, start);
        }
        part.arrived = false;
      }
      if (!was && now) part.arrived = false;
      part.holdUntil = 0;
    }
    this.lifted = null;
    this.previewHeight = null;
    this.pendingUntil = 0;
    this.syncTapeStrip();
  }

  /** The setup as it should be drawn right now: with the clamp where the student is sliding it. */
  view(): Setup | null {
    if (!this.setup) return null;
    return this.previewHeight === null ? this.setup : fitString({ ...this.setup, clampHeight: this.previewHeight });
  }

  /** 0…1: how far the straight string has unrolled; 0 while it is not shown. */
  stringShown(now: number): number {
    const part = this.parts.get("string")!;
    if (!this.setup?.string || !part.arrived || this.lifted === "string") return 0;
    return Math.min(1, Math.max(0, (now - part.arrivedAt) / GROW_MS));
  }

  /** The ball on the string is shown once it has arrived there. */
  ballShown(): boolean {
    const bob = this.setup?.bob;
    return !!bob && this.parts.get(bob)!.arrived && this.stringShown(Infinity) > 0;
  }

  get isDragging(): boolean {
    return this.drag !== null;
  }

  private place(part: Part, p: Pose): void {
    part.object.position.copy(p.position);
    part.object.quaternion.copy(p.quaternion);
  }

  private syncTapeStrip(): void {
    const setup = this.setup;
    const height = setup?.clampHeight ?? -1;
    if (this.tapeStrip && (!setup?.tape || height !== this.tapeHeight)) {
      this.aliases.delete(this.tapeStrip);
      this.scene.remove(this.tapeStrip);
      disposeTree(this.tapeStrip, this.sharedMaterials());
      this.tapeStrip = null;
    }
    if (setup?.tape && !this.tapeStrip) {
      this.tapeStrip = buildHangingTape(height, this.materials);
      this.tapeStrip.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      this.tapeHeight = height;
      this.scene.add(this.tapeStrip);
      this.aliases.set(this.tapeStrip, "tape");
    }
  }

  /**
   * Report #35: while the boss slides along the rod (the slider or the mouse), its star knobs turn a little, as if the
   * hand loosened the screw. They turn with the height change and come to rest a moment after the boss stops.
   */
  private turnKnobs(dt: number): boolean {
    const clamp = this.parts.get("clamp");
    if (!clamp || !this.setup) return false;
    const drag = this.drag;
    const onRod = drag?.part === clamp ? drag.installed && drag.snapped : isInstalled(this.setup, "clamp") && clamp.arrived;
    const y = clamp.object.position.y;
    if (onRod && this.knobLastY !== null) this.knobTarget += (y - this.knobLastY) * KNOB_TURN;
    this.knobLastY = onRod ? y : null;
    this.knobAngle += (this.knobTarget - this.knobAngle) * (1 - Math.exp(-dt * KNOB_EASE));
    if (Math.abs(this.knobTarget - this.knobAngle) < 1e-3) this.knobAngle = this.knobTarget;
    clamp.object.traverse((child) => {
      if (child.userData.knob) child.rotation.x = this.knobAngle;
    });
    return this.knobAngle !== this.knobTarget;
  }

  /** How far the star knobs of the boss are turned now, radians (for tests). */
  get knobTurn(): number {
    return this.knobAngle;
  }

  /** Move every piece a little towards its place. Returns true while something still moves. */
  update(now: number, dt: number): boolean {
    const setup = this.setup;
    if (!setup) return false;
    if (!this.drag && this.pendingUntil && now > this.pendingUntil) {
      // The page did not change the setup (for example the move was refused): put everything back.
      this.lifted = null;
      this.previewHeight = null;
      this.pendingUntil = 0;
    }
    const view = this.view()!;
    let moving = false;
    const k = 1 - Math.exp(-dt * FLY_SPEED);
    for (const part of this.parts.values()) {
      const installed = isInstalled(setup, part.id);
      const replaced = REPLACED.has(part.id);
      part.object.visible = !(installed && part.arrived && replaced) || this.lifted === part.id;
      if (this.drag?.part === part) continue;
      const target = installed ? mountPose(part.id, view) : part.tray;
      if (now < part.holdUntil) {
        moving = true;
        continue;
      }
      if (installed && part.arrived) {
        this.place(part, target); // follows the clamp exactly when its height changes
        continue;
      }
      const object = part.object;
      object.position.lerp(target.position, k);
      object.quaternion.slerp(target.quaternion, k);
      if (object.position.distanceTo(target.position) < 0.0006 && object.quaternion.angleTo(target.quaternion) < 0.01) {
        this.place(part, target);
        if (installed) {
          part.arrived = true;
          part.arrivedAt = now;
        }
      }
      moving = true;
    }
    if (this.tapeStrip) {
      const tape = this.parts.get("tape")!;
      const grow = tape.arrived && this.lifted !== "tape" ? Math.min(1, (now - tape.arrivedAt) / GROW_MS) : 0;
      this.tapeStrip.visible = grow > 0;
      this.tapeStrip.scale.y = Math.max(0.001, grow);
      this.tapeStrip.position.y = view.clampHeight;
      if (grow > 0 && grow < 1) moving = true;
    }
    if (setup.string && this.stringShown(now) < 1 && this.parts.get("string")!.arrived) moving = true;
    if (this.turnKnobs(dt)) moving = true;
    this.marks.stand.visible = this.assembling && (!setup.stand || this.drag?.part.id === "stand");
    return moving;
  }

  /* ---------- picking and dragging ---------- */

  /** The piece of equipment under the mouse and the point where the mouse touches it, if any. */
  pick(raycaster: THREE.Raycaster): { id: PartId; point: THREE.Vector3 } | null {
    if (!this.assembling || !this.setup) return null;
    const targets: THREE.Object3D[] = [...this.parts.values()].filter((part) => part.object.visible).map((part) => part.object);
    for (const [object, id] of this.aliases) {
      if (object.visible && (id !== "string" || this.stringShown(Infinity) > 0)) targets.push(object);
    }
    for (const hit of raycaster.intersectObjects(targets, true)) {
      let object: THREE.Object3D | null = hit.object;
      while (object) {
        const id = (object.userData.partId as PartId | undefined) ?? this.aliases.get(object);
        if (id) return { id, point: hit.point };
        object = object.parent;
      }
    }
    return null;
  }

  /** What the label next to the mouse says about a piece. */
  label(id: PartId): string {
    const setup = this.setup!;
    const name = partName(id);
    if (!isInstalled(setup, id)) return name;
    if (id === "clamp") return hangingOn(setup, "clamp").length ? t("bench.clampHanging", { name }) : t("bench.clampFree", { name });
    if (hangingOn(setup, itemOf(id)).length) return name;
    return t("bench.pullToRemove", { name });
  }

  /**
   * Start dragging a piece. Returns false when the piece cannot be picked up at all (something hangs on it);
   * the reason is shown to the student as a hint.
   */
  begin(id: PartId, hitPoint: THREE.Vector3, raycaster: THREE.Raycaster, x: number, y: number): boolean {
    const setup = this.setup!;
    const part = this.parts.get(id)!;
    const item = itemOf(id);
    const installed = isInstalled(setup, id);
    const hanging = installed ? hangingOn(setup, item) : [];
    if (hanging.length && id !== "clamp") {
      this.events.onHint(id === "stand" ? t("bench.removeClampFirst") : t("bench.removeBobFirst"));
      return false;
    }
    const blocked = installed ? null : missingFor(setup, item);
    if (blocked) this.events.onHint(blocked);
    // Table pieces slide on the table top under the mouse; other pieces move in a plane facing the camera.
    const onTable = dragMode(id) === "table";
    const plane = onTable
      ? new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
      : new THREE.Plane().setFromNormalAndCoplanarPoint(this.camera.getWorldDirection(new THREE.Vector3()).negate(), hitPoint);
    const grab = (onTable ? raycaster.ray.intersectPlane(plane, new THREE.Vector3()) : null) ?? hitPoint;
    this.drag = {
      part,
      plane,
      offset: part.object.position.clone().sub(grab),
      startX: x,
      startY: y,
      moved: false,
      snapped: installed,
      height: setup.clampHeight,
      locked: id === "clamp" && hanging.length > 0,
      blocked,
      installed,
    };
    if (installed && REPLACED.has(id)) {
      // A mounted string or tape turns back into its coil or case right under the mouse.
      this.lifted = id;
      part.object.visible = true;
      part.object.position.copy(hitPoint);
      this.drag.offset.set(0, 0, 0);
    }
    part.arrived = false;
    part.holdUntil = 0;
    this.pendingUntil = 0;
    return true;
  }

  move(raycaster: THREE.Raycaster, x: number, y: number): void {
    const drag = this.drag;
    const setup = this.setup;
    if (!drag || !setup) return;
    const hit = raycaster.ray.intersectPlane(drag.plane, new THREE.Vector3());
    if (!hit) return;
    if (Math.hypot(x - drag.startX, y - drag.startY) > CLICK_PX) drag.moved = true;
    if (!drag.moved) return;
    const id = drag.part.id;
    const pointer = hit.clone(); // where the mouse points in the drag plane
    const free = hit.add(drag.offset); // where the piece goes
    if (dragMode(id) === "table") {
      clampToTable(free);
      free.y = drag.part.tray.position.y;
    }
    // A piece snaps when the piece itself or the mouse pointer comes close to its place:
    // the student may hold a long rod by its end and still drop it on the mark.
    let snapped = false;
    let height = setup.clampHeight;
    const near = (place: THREE.Vector3) => {
      const p = this.toScreen(place);
      return Math.min(this.screenDistance(free, place), Math.hypot(p.x - x, p.y - y)) < this.snapPixels();
    };
    if (!drag.blocked) {
      if (dragMode(id) === "table") {
        const place = mountPose(id, setup).position;
        snapped = Math.min(tableDistance(free, place), tableDistance(pointer, place)) < SNAP_TABLE;
      } else if (id === "clamp") {
        // The clamp goes onto the rod at the height of the mouse pointer.
        height = roundClampHeight(rodHeightFromRay(raycaster.ray.origin, raycaster.ray.direction, ROD_X, ROD_Z) - RING_R);
        snapped = drag.locked || near(new THREE.Vector3(0, height + RING_R, ROD_Z));
      } else {
        snapped = near(mountPose(id, setup).position);
      }
    }
    drag.snapped = snapped;
    drag.height = height;
    const target = snapped ? mountPose(id, setup, height) : { position: free, quaternion: drag.part.tray.quaternion };
    this.place(drag.part, target);
    this.previewHeight = id === "clamp" && drag.installed && snapped ? height : null;
    this.showMarks(id, snapped);
  }

  /** Let the piece go: put it in place, take it off, or send it back to the table. */
  end(): void {
    const drag = this.drag;
    const setup = this.setup;
    if (!drag || !setup) return;
    this.drag = null;
    this.hideMarks();
    const { part, installed } = drag;
    const item = itemOf(part.id);
    const now = performance.now();
    if (!drag.moved) {
      // A click without moving: explain how to use the piece.
      this.lifted = null;
      this.previewHeight = null;
      this.events.onHint(drag.blocked ?? (installed ? t("bench.dragAway") : t("bench.dragHere")));
      return;
    }
    if (drag.snapped) {
      if (!installed) {
        this.events.onPlace(item, { bob: item === "bob" ? (part.id as BobId) : undefined, clampHeight: part.id === "clamp" ? drag.height : undefined });
        part.holdUntil = now + WAIT_MS;
        return;
      }
      if (part.id === "clamp" && drag.height !== setup.clampHeight) {
        this.pendingUntil = now + WAIT_MS;
        this.events.onPlace("clamp", { clampHeight: drag.height });
        return;
      }
      this.lifted = null;
      this.previewHeight = null;
      return;
    }
    if (installed) {
      part.holdUntil = now + WAIT_MS;
      this.pendingUntil = now + WAIT_MS;
      this.events.onRemove(item);
      return;
    }
    this.lifted = null;
    this.previewHeight = null;
  }

  /** The press was cancelled by the browser: put the piece back without changing the setup. */
  cancel(): void {
    if (!this.drag) return;
    this.drag = null;
    this.hideMarks();
    this.lifted = null;
    this.previewHeight = null;
  }

  /** Where a piece is on the screen, in CSS pixels of the canvas (used by tests and hints). */
  screenPoint(id: PartId): { x: number; y: number } {
    return this.toScreen(this.parts.get(id)!.object.getWorldPosition(new THREE.Vector3()));
  }

  /** Where a piece goes in the setup, on the screen (used by tests). */
  mountScreenPoint(id: PartId): { x: number; y: number } {
    const setup = this.setup!;
    if (id === "clamp") return this.toScreen(new THREE.Vector3(0, setup.clampHeight + RING_R, ROD_Z));
    return this.toScreen(mountPose(id, setup).position);
  }

  private toScreen(p: THREE.Vector3): { x: number; y: number } {
    const ndc = p.clone().project(this.camera);
    return { x: ((ndc.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - ndc.y) / 2) * this.canvas.clientHeight };
  }

  private screenDistance(a: THREE.Vector3, b: THREE.Vector3): number {
    const pa = this.toScreen(a);
    const pb = this.toScreen(b);
    return Math.hypot(pa.x - pb.x, pa.y - pb.y);
  }

  private snapPixels(): number {
    return Math.max(28, this.canvas.clientHeight * 0.06);
  }

  private showMarks(id: PartId, snapped: boolean): void {
    const setup = this.setup!;
    const blocked = this.drag?.blocked;
    const strong = snapped ? 0.36 : 0.16;
    const { stand, rod, point, spot } = this.marks;
    stand.visible = !blocked && id === "stand";
    ((stand.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = strong;
    rod.visible = !blocked && id === "clamp";
    (rod.material as THREE.MeshBasicMaterial).opacity = strong;
    spot.visible = !blocked && id === "stopwatch";
    (spot.material as THREE.MeshBasicMaterial).opacity = strong;
    const H = setup.clampHeight;
    let at: THREE.Vector3 | null = null;
    if (id === "string" || id === "protractor") at = new THREE.Vector3(0, H, 0);
    if (id === "tape") at = new THREE.Vector3(TAPE_X, H, TAPE_Z);
    if (itemOf(id) === "bob") at = new THREE.Vector3(0, H - setup.stringLength - HOOK / 2, 0);
    point.visible = !blocked && at !== null;
    if (at) point.position.copy(at);
    (point.material as THREE.MeshBasicMaterial).opacity = snapped ? 0.9 : 0.5;
  }

  private hideMarks(): void {
    this.marks.rod.visible = false;
    this.marks.point.visible = false;
    this.marks.spot.visible = false;
  }

  private sharedMaterials(): Set<THREE.Material> {
    return new Set<THREE.Material>([...Object.values(this.materials), ...Object.values(this.ballMaterials)]);
  }

  dispose(): void {
    const shared = this.sharedMaterials();
    for (const part of this.parts.values()) {
      this.scene.remove(part.object);
      disposeTree(part.object, shared);
    }
    for (const mark of Object.values(this.marks)) {
      this.scene.remove(mark);
      disposeTree(mark, shared);
    }
    if (this.tapeStrip) disposeTree(this.tapeStrip, shared);
    this.scene.remove(this.holder);
    this.holder.geometry.dispose();
    Object.values(this.materials).forEach((material) => material.dispose());
    Object.values(this.ballMaterials).forEach((material) => material.dispose());
  }
}

/** Free the GPU memory of a group: geometries, and the materials (with textures) that belong only to this group. */
function disposeTree(root: THREE.Object3D, shared: Set<THREE.Material>): void {
  root.traverse((object) => {
    if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
      object.geometry.dispose();
      const material = object.material as THREE.Material & { map?: THREE.Texture | null };
      if (!shared.has(material)) {
        material.map?.dispose();
        material.dispose();
      }
    }
  });
}
