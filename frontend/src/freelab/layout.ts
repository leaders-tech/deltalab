/*
This file is the free lab without a picture: what a project keeps (the objects on the table: their kind, material, sizes,
place and turn), how a saved project is read back safely, how a dragged object snaps to the grid and to its neighbours,
the undo history of the arrangement, and which key does what.
The objects are those of the catalogue of the common engine (src/lab3d/catalog.ts); the physics is never kept: a project
keeps only how the table was arranged, and "run" always starts from it.
Edit this file when the free lab gets a new kind of object, a new key, or keeps something new.
Copy a kind of DEFAULTS for a new object of the catalogue.
*/

import type { MaterialId } from "../lab3d/catalog";

export type FreeKind = "ball" | "block" | "cylinder" | "weight" | "incline";

/** One object on the table. Sizes in mm (ball: [diameter]; block: [w, h, d]; cylinder: [diameter, height]; weight: [grams]; incline: [angle°, length, width]). */
export type FreeObject = {
  id: string;
  kind: FreeKind;
  material: MaterialId;
  size: number[];
  /** Where its foot stands, m (y: the height of the foot above the table). */
  x: number;
  y: number;
  z: number;
  /** Turn about the vertical, radians. */
  yaw: number;
};

export type FreeState = { version: 1; objects: FreeObject[]; intro: boolean };

export const MATERIAL_IDS: MaterialId[] = ["steel", "brass", "aluminium", "wood", "plastic", "rubber", "glass"];
export const KINDS: FreeKind[] = ["ball", "block", "cylinder", "weight", "incline"];

/** What a new object of each kind is, and the limits of its sizes (mm, degrees, grams). */
export const DEFAULTS: Record<FreeKind, { material: MaterialId; size: number[]; min: number[]; max: number[]; materials: MaterialId[] }> = {
  ball: { material: "steel", size: [25], min: [5], max: [120], materials: MATERIAL_IDS },
  block: { material: "wood", size: [60, 30, 40], min: [5, 5, 5], max: [300, 200, 300], materials: MATERIAL_IDS },
  cylinder: { material: "aluminium", size: [30, 60], min: [5, 5], max: [200, 300], materials: MATERIAL_IDS },
  weight: { material: "brass", size: [100], min: [10], max: [1000], materials: ["brass"] },
  incline: {
    material: "wood",
    size: [30, 400, 120],
    min: [5, 100, 40],
    max: [60, 800, 300],
    materials: ["wood", "plastic", "aluminium", "steel", "glass", "rubber"],
  },
};

/** The table of the free lab, m. */
export const TABLE = { width: 1.4, depth: 0.9 };
/** At most this many objects on the table (the physics stays fast on an ordinary laptop). */
export const MAX_OBJECTS = 60;

export function emptyState(): FreeState {
  return { version: 1, objects: [], intro: false };
}

const finite = (value: unknown, fallback: number): number => (typeof value === "number" && Number.isFinite(value) ? value : fallback);
const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

/** Reads a saved state: anything unknown or broken is dropped or set to its default, nothing throws. */
export function normalizeState(raw: unknown): FreeState {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const list = Array.isArray(data.objects) ? data.objects : [];
  const seen = new Set<string>();
  const objects: FreeObject[] = [];
  for (const item of list.slice(0, MAX_OBJECTS)) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const kind = KINDS.find((k) => k === o.kind);
    if (!kind) continue;
    const spec = DEFAULTS[kind];
    const id = typeof o.id === "string" && o.id && !seen.has(o.id) ? o.id : newId(seen);
    seen.add(id);
    const material = spec.materials.find((m) => m === o.material) ?? spec.material;
    const size = spec.size.map((value, i) => clamp(finite(Array.isArray(o.size) ? o.size[i] : undefined, value), spec.min[i], spec.max[i]));
    objects.push({
      id,
      kind,
      material,
      size,
      x: clamp(finite(o.x, 0), -TABLE.width / 2, TABLE.width / 2),
      y: clamp(finite(o.y, 0), 0, 1),
      z: clamp(finite(o.z, 0), -TABLE.depth / 2, TABLE.depth / 2),
      yaw: finite(o.yaw, 0),
    });
  }
  return { version: 1, objects, intro: data.intro === true };
}

let counter = 0;
/** A new id not among `taken`. */
export function newId(taken: Set<string> | { has: (id: string) => boolean } = new Set()): string {
  let id: string;
  do {
    counter += 1;
    id = `o${Date.now().toString(36)}${counter.toString(36)}`;
  } while (taken.has(id));
  return id;
}

/** A box on the table seen from above (m): its middle and half sizes along x and z, and its top. */
export type Footprint = { id: string; x: number; z: number; hx: number; hz: number; top: number };

/** The grid of the table, m. */
export const GRID = 0.01;
/** An edge or a middle closer than this to an edge or middle of a neighbour snaps to it, m. */
export const SNAP = 0.006;

/**
Where a dragged object goes: its middle at (x, z), snapped (unless `free`) first to the edges and middles of the
neighbours when one is close, else to the grid. Returns the snapped middle and the lines it snapped to (for a hint).
*/
export function snap(
  x: number,
  z: number,
  own: { hx: number; hz: number },
  others: Footprint[],
  free: boolean,
): { x: number; z: number; snappedX: boolean; snappedZ: boolean } {
  if (free) return { x, z, snappedX: false, snappedZ: false };
  const axis = (value: number, half: number, lines: number[]): { value: number; snapped: boolean } => {
    let best: number | null = null;
    for (const line of lines) {
      for (const offset of [-half, 0, half]) {
        const shift = line - (value + offset);
        if (Math.abs(shift) <= SNAP && (best === null || Math.abs(shift) < Math.abs(best))) best = shift;
      }
    }
    if (best !== null) return { value: value + best, snapped: true };
    return { value: Math.round(value / GRID) * GRID, snapped: false };
  };
  const sx = axis(
    x,
    own.hx,
    others.flatMap((o) => [o.x - o.hx, o.x, o.x + o.hx]),
  );
  const sz = axis(
    z,
    own.hz,
    others.flatMap((o) => [o.z - o.hz, o.z, o.z + o.hz]),
  );
  return { x: sx.value, z: sz.value, snappedX: sx.snapped, snappedZ: sz.snapped };
}

/** The height the foot of an object of this footprint rests at, at (x, z): on the table or on the highest object under it. */
export function restHeight(x: number, z: number, own: { hx: number; hz: number }, others: Footprint[]): number {
  let height = 0;
  for (const o of others) {
    if (Math.abs(o.x - x) < o.hx + own.hx - 1e-4 && Math.abs(o.z - z) < o.hz + own.hz - 1e-4) height = Math.max(height, o.top);
  }
  return height;
}

/** The undo history of the arrangement: past and future layouts around the present one. */
export type History = { past: FreeObject[][]; future: FreeObject[][] };
const HISTORY_LIMIT = 100;

export function record(history: History, before: FreeObject[]): History {
  return { past: [...history.past, before].slice(-HISTORY_LIMIT), future: [] };
}

export function undo(history: History, present: FreeObject[]): { history: History; objects: FreeObject[] } | null {
  const previous = history.past.at(-1);
  if (!previous) return null;
  return { history: { past: history.past.slice(0, -1), future: [present, ...history.future] }, objects: previous };
}

export function redo(history: History, present: FreeObject[]): { history: History; objects: FreeObject[] } | null {
  const next = history.future[0];
  if (!next) return null;
  return { history: { past: [...history.past, present], future: history.future.slice(1) }, objects: next };
}

export type Command =
  | { kind: "nudge"; dx: number; dz: number }
  | { kind: "turn"; angle: number }
  | { kind: "delete" }
  | { kind: "undo" }
  | { kind: "redo" }
  | { kind: "duplicate" }
  | { kind: "run" }
  | { kind: "deselect" };

/** Steps of the arrow keys, m: Shift a large one, Alt a fine one. And of Q/E, radians: Alt turns by a degree. */
export const NUDGE = { normal: 0.005, large: 0.025, fine: 0.001 };
export const TURN = { step: Math.PI / 12, fine: Math.PI / 180 };

/**
What a key does in the free lab (null: nothing of the lab). The arrows and WASD move the selected object across the
picture (up: away from the viewer), Q and E turn it by 15° (Alt: by 1°), Delete or Backspace removes it, Ctrl+Z (Cmd on a
Mac) undoes, Ctrl+Y or Ctrl+Shift+Z redoes, Ctrl+D duplicates, Space runs or pauses, Esc deselects.
*/
export function commandFor(event: { code: string; key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }): Command | null {
  const mod = event.ctrlKey || event.metaKey;
  if (mod) {
    if (event.code === "KeyZ") return event.shiftKey ? { kind: "redo" } : { kind: "undo" };
    if (event.code === "KeyY") return { kind: "redo" };
    if (event.code === "KeyD") return { kind: "duplicate" };
    return null;
  }
  const step = event.shiftKey ? NUDGE.large : event.altKey ? NUDGE.fine : NUDGE.normal;
  switch (event.code) {
    case "ArrowLeft":
    case "KeyA":
      return { kind: "nudge", dx: -step, dz: 0 };
    case "ArrowRight":
    case "KeyD":
      return { kind: "nudge", dx: step, dz: 0 };
    case "ArrowUp":
    case "KeyW":
      return { kind: "nudge", dx: 0, dz: -step };
    case "ArrowDown":
    case "KeyS":
      return { kind: "nudge", dx: 0, dz: step };
    case "KeyQ":
      return { kind: "turn", angle: event.altKey ? TURN.fine : TURN.step };
    case "KeyE":
      return { kind: "turn", angle: -(event.altKey ? TURN.fine : TURN.step) };
    case "Delete":
    case "Backspace":
      return { kind: "delete" };
    case "Space":
      return { kind: "run" };
    case "Escape":
      return { kind: "deselect" };
    default:
      return null;
  }
}

/** Turns a move across the picture (dx right, dz toward the viewer) into a move on the table seen from the camera's yaw. */
export function alongView(dx: number, dz: number, cameraYaw: number): { x: number; z: number } {
  const c = Math.cos(cameraYaw);
  const s = Math.sin(cameraYaw);
  return { x: dx * c + dz * s, z: -dx * s + dz * c };
}
