/*
This file tests the free lab without a picture (layout.ts): reading a saved project safely, snapping to the grid and to the
neighbours, the undo history (where an object may stand is place.test.ts), the keys, and moves along the view.
Edit this file when layout.ts changes.
*/

import { describe, expect, it } from "vitest";
import {
  alongView,
  LIFT,
  LINK_LIMITS,
  withoutObject,
  commandFor,
  DEFAULTS,
  emptyState,
  GRID,
  MAX_OBJECTS,
  normalizeState,
  NUDGE,
  record,
  redo,
  snap,
  TURN,
  undo,
  type FreeObject,
} from "./layout";

const object = (id: string, x = 0): FreeObject => ({ id, kind: "ball", material: "steel", size: [25], x, y: 0, z: 0, yaw: 0 });

describe("reading a saved free lab", () => {
  it("an empty or broken state gives an empty table", () => {
    expect(normalizeState(null)).toEqual(emptyState());
    expect(normalizeState({ objects: "x" })).toEqual(emptyState());
  });

  it("keeps good objects, drops unknown kinds, clamps sizes and places, repairs materials and ids", () => {
    const state = normalizeState({
      intro: true,
      objects: [
        { id: "a", kind: "ball", material: "steel", size: [1000], x: 5, y: -1, z: 0.1, yaw: 0.5 },
        { id: "a", kind: "block", material: "gold", size: [10, "x"], x: 0, y: 0, z: 0, yaw: 0 },
        { kind: "rocket" },
        { id: "w", kind: "weight", material: "steel", size: [200] },
      ],
    });
    expect(state.intro).toBe(true);
    expect(state.objects).toHaveLength(3);
    const [ball, block, weight] = state.objects;
    expect(ball).toMatchObject({ id: "a", size: [DEFAULTS.ball.max[0]], x: 0.7, y: 0, z: 0.1, yaw: 0.5 });
    expect(block.id).not.toBe("a");
    expect(block.material).toBe("wood");
    expect(block.size).toEqual([10, 30, 40]);
    expect(weight.material).toBe("brass");
  });

  it("what is screwed to the table is read back standing on it, other objects keep their height", () => {
    const incline: FreeObject = { ...object("i"), kind: "incline", material: "wood", size: [30, 400, 120], y: 0.271 };
    const state = normalizeState({ objects: [incline, { ...object("b"), y: 0.271 }] });
    expect(state.objects.map((o) => o.y)).toEqual([0, 0.271]);
  });

  it("reads at most the limit of objects", () => {
    const many = Array.from({ length: MAX_OBJECTS + 10 }, (_, i) => object(`o${i}`));
    expect(normalizeState({ objects: many }).objects).toHaveLength(MAX_OBJECTS);
  });
});

describe("new shapes and surfaces", () => {
  it("reads a roller, a tube, a cone and a prism with their sizes; a surface of its own is clamped; none means the material's", () => {
    const state = normalizeState({
      objects: [
        { id: "r", kind: "roller", material: "wood", size: [40, 80], x: 0, y: 0, z: 0, yaw: 0, friction: 3, bounce: -1 },
        { id: "t", kind: "tube", material: "aluminium", size: [40, 80, 100], x: 0, y: 0, z: 0, yaw: 0, friction: 0.25 },
        { id: "c", kind: "cone", material: "plastic", size: [40, 60], x: 0, y: 0, z: 0, yaw: 0, bounce: "a lot" },
        { id: "p", kind: "prism", material: "glass", size: [60, 40], x: 0, y: 0, z: 0, yaw: 0 },
      ],
    });
    expect(state.objects.map((o) => o.kind)).toEqual(["roller", "tube", "cone", "prism"]);
    expect(state.objects[0]).toMatchObject({ friction: 1.5, bounce: 0 });
    expect(state.objects[1]).toMatchObject({ friction: 0.25, size: [40, 80, 50] });
    expect(state.objects[1].bounce).toBeUndefined();
    expect(state.objects[2].bounce).toBeUndefined();
    expect(state.objects[3].size).toEqual([60, 40, 80]);
  });
});

describe("snapping", () => {
  const own = { hx: 0.02, hz: 0.02 };
  const neighbour = { id: "n", x: 0.1, z: 0, hx: 0.03, hz: 0.03, top: 0.05 };

  it("snaps to the grid when no neighbour is close", () => {
    const at = snap(0.2337, -0.1012, own, [neighbour], false);
    expect(at.x).toBeCloseTo(0.23, 9);
    expect(at.z).toBeCloseTo(-0.1, 9);
    expect(Math.round(at.x / GRID) * GRID).toBeCloseTo(at.x, 9);
  });

  it("an edge close to a neighbour's edge snaps to it (sides touch), before the grid", () => {
    // The right edge of the dragged object (x + 0.02) is 4 mm from the left edge of the neighbour (0.07).
    const at = snap(0.046, 0.0013, own, [neighbour], false);
    expect(at.x + own.hx).toBeCloseTo(neighbour.x - neighbour.hx, 9);
    expect(at.snappedX).toBe(true);
    // Middles in a line along z: the middle z snaps to the neighbour's middle.
    expect(at.z).toBeCloseTo(0, 9);
  });

  it("Alt (free) does not snap", () => {
    expect(snap(0.046, 0.0013, own, [neighbour], true)).toEqual({ x: 0.046, z: 0.0013, snappedX: false, snappedZ: false });
  });
});

describe("undo history", () => {
  it("undoes and redoes arrangements; a new change forgets what could be redone", () => {
    const a = { objects: [object("1")], links: [] };
    const b = { objects: [object("1", 0.1)], links: [] };
    const c = { objects: [object("1", 0.2)], links: [] };
    let history = record(record({ past: [], future: [] }, a), b);
    const back = undo(history, c)!;
    expect(back.arrangement).toEqual(b);
    const back2 = undo(back.history, back.arrangement)!;
    expect(back2.arrangement).toEqual(a);
    expect(undo(back2.history, back2.arrangement)).toBeNull();
    const forward = redo(back2.history, back2.arrangement)!;
    expect(forward.arrangement).toEqual(b);
    history = record(forward.history, forward.arrangement);
    expect(redo(history, { objects: [], links: [] })).toBeNull();
  });
});

describe("threads and springs", () => {
  it("keeps links between objects that exist, drops broken ones, clamps length and stiffness", () => {
    const state = normalizeState({
      objects: [object("s"), object("w")],
      links: [
        { id: "t", kind: "thread", a: "s", b: "w", length: 5000, k: 0 },
        { id: "p", kind: "spring", a: "w", b: "s", length: 150, k: 40 },
        { id: "x", kind: "spring", a: "w", b: "w", length: 150, k: 40 },
        { id: "y", kind: "rope", a: "s", b: "w" },
        { id: "z", kind: "thread", a: "s", b: "gone" },
      ],
    });
    expect(state.links.map((l) => l.id)).toEqual(["t", "p"]);
    expect(state.links[0]).toMatchObject({ length: LINK_LIMITS.length[1], k: LINK_LIMITS.k[0] });
    expect(state.links[1]).toMatchObject({ length: 150, k: 40 });
  });

  it("a thread over a pulley needs a pulley in the middle; a hinge needs nothing more", () => {
    const pulley = { ...object("p"), kind: "pulley" as const, size: [450] };
    const state = normalizeState({
      objects: [object("a"), object("b"), pulley],
      links: [
        { id: "ok", kind: "pulley", a: "a", b: "b", via: "p", length: 400 },
        { id: "no-via", kind: "pulley", a: "a", b: "b", length: 400 },
        { id: "not-a-pulley", kind: "pulley", a: "a", b: "p", via: "b", length: 400 },
        { id: "h", kind: "hinge", a: "a", b: "p", length: 10, k: 20 },
      ],
    });
    expect(state.links.map((l) => l.id)).toEqual(["ok", "h"]);
    expect(state.links[0].via).toBe("p");
    // Removing the pulley removes the thread over it.
    expect(withoutObject({ objects: state.objects, links: state.links }, "p").links).toEqual([]);
  });

  it("removing an object removes its threads and springs", () => {
    const arrangement = {
      objects: [object("s"), object("w"), object("v")],
      links: [
        { id: "t", kind: "thread" as const, a: "s", b: "w", length: 300, k: 20 },
        { id: "u", kind: "spring" as const, a: "s", b: "v", length: 100, k: 20 },
      ],
    };
    const left = withoutObject(arrangement, "w");
    expect(left.objects.map((o) => o.id)).toEqual(["s", "v"]);
    expect(left.links.map((l) => l.id)).toEqual(["u"]);
  });
});

describe("keys", () => {
  const key = (code: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }> = {}) => ({
    code,
    key: "",
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ...mods,
  });

  it("arrows and WASD nudge; Shift a large step, Alt a fine one", () => {
    expect(commandFor(key("ArrowLeft"))).toEqual({ kind: "nudge", dx: -NUDGE.normal, dz: 0 });
    expect(commandFor(key("KeyW", { shiftKey: true }))).toEqual({ kind: "nudge", dx: 0, dz: -NUDGE.large });
    expect(commandFor(key("KeyD", { altKey: true }))).toEqual({ kind: "nudge", dx: NUDGE.fine, dz: 0 });
  });

  it("Q and E turn by 15°, with Alt by 1°", () => {
    expect(commandFor(key("KeyQ"))).toEqual({ kind: "turn", angle: TURN.step });
    expect(commandFor(key("KeyE", { altKey: true }))).toEqual({ kind: "turn", angle: -TURN.fine });
  });

  it("Ctrl or Cmd: Z undo, Shift+Z and Y redo, D duplicate; plain D still nudges", () => {
    expect(commandFor(key("KeyZ", { ctrlKey: true }))).toEqual({ kind: "undo" });
    expect(commandFor(key("KeyZ", { metaKey: true, shiftKey: true }))).toEqual({ kind: "redo" });
    expect(commandFor(key("KeyY", { ctrlKey: true }))).toEqual({ kind: "redo" });
    expect(commandFor(key("KeyD", { metaKey: true }))).toEqual({ kind: "duplicate" });
    expect(commandFor(key("KeyC", { ctrlKey: true }))).toBeNull();
  });

  it("Ctrl+↑/↓ or Cmd+↑/↓ (as in Tinkercad) and PageUp/PageDown raise and lower: 1 cm, Shift 5 cm, Alt 1 mm", () => {
    expect(commandFor(key("ArrowUp", { ctrlKey: true }))).toEqual({ kind: "lift", dy: LIFT.normal });
    expect(commandFor(key("ArrowDown", { metaKey: true }))).toEqual({ kind: "lift", dy: -LIFT.normal });
    expect(commandFor(key("ArrowUp", { metaKey: true, shiftKey: true }))).toEqual({ kind: "lift", dy: LIFT.large });
    expect(commandFor(key("PageDown", { altKey: true }))).toEqual({ kind: "lift", dy: -LIFT.fine });
    // Without Ctrl or Cmd the arrows still move across the table.
    expect(commandFor(key("ArrowUp"))).toEqual({ kind: "nudge", dx: 0, dz: -NUDGE.normal });
  });

  it("Delete and Backspace remove, Space runs, Esc deselects", () => {
    expect(commandFor(key("Delete"))).toEqual({ kind: "delete" });
    expect(commandFor(key("Backspace"))).toEqual({ kind: "delete" });
    expect(commandFor(key("Space"))).toEqual({ kind: "run" });
    expect(commandFor(key("Escape"))).toEqual({ kind: "deselect" });
    expect(commandFor(key("KeyF"))).toBeNull();
  });
});

describe("moves along the view", () => {
  it("from the front, right is +x and away is −z; from the right side, right is −z", () => {
    const front = alongView(1, 0, 0);
    expect(front.x).toBeCloseTo(1, 9);
    expect(front.z).toBeCloseTo(0, 9);
    const side = alongView(1, 0, Math.PI / 2);
    expect(side.x).toBeCloseTo(0, 9);
    expect(side.z).toBeCloseTo(-1, 9);
    const away = alongView(0, -1, Math.PI / 2);
    expect(away.x).toBeCloseTo(-1, 9);
  });
});
