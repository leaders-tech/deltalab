/*
This file tests where an object of the free lab may stand (place.ts), and that a table arranged by these rules stays quiet
when the experiment runs: the bug of 24.12 (an incline dragged onto a lying cylinder hung in the air), side by side,
on top, on a slope, under the arm of a stand, in a beaker; turning and resizing; a free place for a new object; old projects.
Edit this file when place.ts changes.
*/

import { beforeAll, describe, expect, it } from "vitest";
import { ball, beaker, block, cone, cylinder, incline, prism, stand, weight } from "../lab3d/catalog";
import type { LabBody } from "../lab3d/LabBody";
import { LabWorld } from "../lab3d/LabWorld";
import { loadPhysics, STEP } from "../lab3d/physics";
import { SCREWED, TABLE, type FreeKind, type FreeObject } from "./layout";
import { fitChanged, fitHeight, fitMoved, footprint, freeSpot, liftedBy, type Placed, untangle } from "./place";

beforeAll(async () => {
  await loadPhysics();
});

const DEG = Math.PI / 180;

function put(id: string, kind: FreeKind, body: LabBody, x: number, z: number, y = 0, yaw = 0): Placed {
  body.place(x, z, yaw, y);
  return { object: { id, kind, material: "wood", size: [], x, y, z, yaw } as FreeObject, body };
}
const slope = (x = 0, z = 0, y = 0) => put("incline", "incline", incline({ angle: 30, length: 400, width: 120 }), x, z, y);
const roller = (x: number, z: number, y = 0, yaw = 0) => put("roller", "roller", cylinder("aluminium", 40, 80, true), x, z, y, yaw);
const brick = (id: string, x: number, z: number, y = 0, yaw = 0) => put(id, "block", block("wood", [60, 30, 40]), x, z, y, yaw);

/** Puts these objects into a world, runs it and says how far each went from its place, m. */
function run(table: Placed[], seconds: number): { far: Record<string, number>; highest: Record<string, number> } {
  const lab = new LabWorld({ width: TABLE.width, depth: TABLE.depth });
  for (const { object: o, body } of table) lab.add(body).place(o.x, o.z, o.yaw, o.y);
  const highest: Record<string, number> = {};
  for (let i = 0; i < seconds / STEP; i += 1) {
    lab.step(STEP);
    for (const { object: o, body } of table) highest[o.id] = Math.max(highest[o.id] ?? -1, body.position.y - o.y);
  }
  const far = Object.fromEntries(table.map(({ object: o, body }) => [o.id, Math.hypot(body.position.x - o.x, body.position.y - o.y, body.position.z - o.z)]));
  lab.dispose();
  return { far, highest };
}

describe("an incline and a lying cylinder (the bug of 24.12)", () => {
  it("an incline never climbs onto a cylinder: its place is taken, it stays on the table, and nothing moves when run", () => {
    const wedge = slope(0.3, 0);
    const cylinderBelow = roller(0, 0);
    // All the way over the cylinder: it stands on the table everywhere or is refused.
    let refused = 0;
    for (let x = 0.3; x >= -0.3; x -= 0.01) {
      const fit = fitMoved(wedge, x, 0, [cylinderBelow]);
      if (fit.ok) expect(fit.y).toBe(0);
      else {
        refused += 1;
        expect(fit.refusal).toEqual({ by: "roller" });
      }
    }
    expect(refused).toBeGreaterThan(30);
    // As near as it goes: its low edge at the side of the cylinder. The experiment runs: both stay.
    const near = fitMoved(wedge, 0.2401, 0, [cylinderBelow]);
    expect(near.ok).toBe(true);
    if (!near.ok) return;
    Object.assign(wedge.object, { x: near.x, y: near.y, z: near.z });
    const { far, highest } = run([wedge, cylinderBelow], 0.5);
    expect(far.incline).toBeLessThan(1e-6);
    expect(far.roller).toBeLessThan(0.001);
    expect(highest.roller).toBeLessThan(0.001);
  });

  it("a cylinder dragged over an incline lies on its slope, not in the air over its highest point", () => {
    const wedge = slope();
    const free = roller(-0.3, 0, 0, Math.PI / 2);
    const fit = fitMoved(free, 0, 0, [wedge]);
    // It lies across the slope and touches it: its axis is r/cos α over the slope under it.
    expect(fit).toMatchObject({ ok: true });
    if (fit.ok) expect(fit.y + 0.02).toBeCloseTo(0.2 * Math.tan(30 * DEG) + 0.02 / Math.cos(30 * DEG), 4);
  });
});

describe("a place that is taken", () => {
  it("a block pushed at the side of another is refused; touching side by side is allowed", () => {
    const other = brick("other", 0, 0);
    const me = brick("me", -0.2, 0);
    expect(fitMoved(me, -0.06, 0, [other])).toMatchObject({ ok: true, y: 0 });
    expect(fitMoved(me, -0.055, 0, [other])).toEqual({ ok: false, refusal: { by: "other" } });
  });

  it("over the middle of the other it stands exactly on its top and stays there when run", () => {
    const other = brick("other", 0, 0);
    const me = brick("me", -0.2, 0);
    const fit = fitMoved(me, -0.02, 0, [other]);
    expect(fit.ok && fit.y).toBeCloseTo(0.03, 4);
    if (!fit.ok) return;
    Object.assign(me.object, { x: fit.x, y: fit.y, z: fit.z });
    const { far } = run([other, me], 2);
    // The engine lets it sink into what it stands on by up to a millimetre; it does not slide off or jump.
    expect(far.me).toBeLessThan(0.0015);
    expect(far.other).toBeLessThan(0.0015);
    // Moved off again it comes down to the table.
    expect(fitMoved(me, -0.2, 0, [other])).toMatchObject({ ok: true, y: 0 });
  });

  it("rests exactly on what is right under its middle, whatever the two are", () => {
    // [object, what is under it, the height of the foot]. The cast of the engine was up to 4 mm wrong here.
    const cases: [LabBody, LabBody, number][] = [
      [ball("steel", 25), block("wood", [60, 30, 40]), 0.03],
      [block("wood", [60, 30, 40]), ball("steel", 25), 0.025],
      [ball("steel", 25), cylinder("aluminium", 40, 80, true), 0.04],
      [cylinder("aluminium", 40, 80, true), cylinder("aluminium", 30, 60), 0.06],
      [cylinder("aluminium", 40, 80, true), block("wood", [60, 30, 40]), 0.03],
      [block("wood", [60, 30, 40]), cylinder("aluminium", 40, 80, true), 0.04],
      [prism("wood", 60, 40, 80), prism("wood", 60, 40, 80), 0.04],
      [cone("wood", 40, 60), ball("steel", 25), 0.025],
      [weight(100), weight(100), weight(100).spec.height / 1000],
    ];
    for (const [top, under, height] of cases) {
      const fit = fitMoved(put("top", "block", top, -0.4, 0), 0, 0, [put("under", "block", under, 0, 0)]);
      expect(fit.ok && fit.y).toBeCloseTo(height, 5);
    }
  });

  it("a beam lies over the gap between two blocks", () => {
    const beam = put("beam", "block", block("wood", [200, 10, 30]), 0, 0.2);
    const fit = fitMoved(beam, 0, 0, [brick("a", -0.08, 0), brick("b", 0.08, 0)]);
    expect(fit.ok && fit.y).toBeCloseTo(0.03, 4);
  });

  it("a lifted object keeps its height over what is under it", () => {
    const other = brick("other", 0, 0);
    const me = brick("me", -0.2, 0, 0.15);
    expect(liftedBy(me, [other])).toBeCloseTo(0.15, 6);
    expect(fitMoved(me, 0, 0, [other])).toMatchObject({ ok: true });
    const fit = fitMoved(me, 0, 0, [other]);
    expect(fit.ok && fit.y).toBeCloseTo(0.18, 4);
  });

  it("a ball goes under the arm of a stand, not onto it", () => {
    const post = put("stand", "stand", stand(500), 0, 0);
    const me = put("ball", "ball", ball("steel", 25), 0.4, 0);
    expect(fitMoved(me, 0.12, 0, [post])).toMatchObject({ ok: true, y: 0 });
  });

  it("a ball goes up an incline in small steps from its foot", () => {
    const wedge = slope();
    const me = put("ball", "ball", ball("steel", 60), -0.3, 0);
    for (let x = -0.3; x <= 0.1; x += 0.005) {
      const fit = fitMoved(me, x, 0, [wedge]);
      expect(fit.ok).toBe(true);
      if (fit.ok) Object.assign(me.object, { x: fit.x, y: fit.y, z: fit.z });
    }
    expect(me.object.y).toBeGreaterThan(0.1);
  });
});

describe("turning, resizing and lifting", () => {
  it("a long block does not turn into its neighbour, but turns on what it stands on", () => {
    const wall = brick("wall", 0, 0.06);
    const long = put("long", "block", block("wood", [200, 30, 20]), 0, 0);
    const turned = { object: { ...long.object, yaw: 90 * DEG }, body: long.body };
    expect(fitChanged(long, turned, [wall])).toEqual({ ok: false, refusal: { by: "wall" } });
    const wedge = slope();
    const on = fitMoved(put("b", "block", block("wood", [60, 30, 40]), -0.4, 0), 0, 0, [wedge]);
    expect(on.ok).toBe(true);
    if (!on.ok) return;
    const b = brick("b", on.x, on.z, on.y);
    expect(fitChanged(b, { object: { ...b.object, yaw: 45 * DEG }, body: b.body }, [wedge])).toMatchObject({ ok: true });
  });

  it("a size that would go into a neighbour is refused, one that fits is taken", () => {
    const wedge = slope();
    const me = brick("me", 0, -0.1);
    const sized = (w: number, h: number, d: number): Placed => ({ object: me.object, body: block("wood", [w, h, d]) });
    expect(fitChanged(me, sized(300, 30, 300), [wedge])).toEqual({ ok: false, refusal: { by: "incline" } });
    expect(fitChanged(me, sized(300, 30, 70), [wedge])).toMatchObject({ ok: true, y: 0 });
    // Taller under something that stands on it: refused too.
    const top = brick("top", 0, -0.1, 0.03);
    expect(fitChanged(me, sized(60, 60, 40), [wedge, top])).toEqual({ ok: false, refusal: { by: "top" } });
  });

  it("grown at the edge of the table it moves in, so it stays over the table", () => {
    const me = brick("me", TABLE.width / 2 - 0.03, 0);
    const fit = fitChanged(me, { object: me.object, body: block("wood", [300, 30, 40]) }, []);
    expect(fit.ok && fit.x).toBeCloseTo(TABLE.width / 2 - 0.15, 6);
  });

  it("raised under an arm it stops at the arm; lowered it stops on what is under it", () => {
    const post = put("stand", "stand", stand(300), 0, 0);
    const me = brick("me", 0.13, 0, 0.25);
    const up = fitHeight(me, 0.27, [post]);
    expect(up.refusal).toEqual({ by: "stand" });
    expect(up.y).toBeCloseTo(0.258, 4);
    // Past the arm it is free again.
    expect(fitHeight(me, 0.35, [post])).toEqual({ y: 0.35, refusal: null });
    const low = brick("low", 0.13, 0);
    const down = fitHeight(me, 0, [post, low]);
    expect(down.refusal).toEqual({ by: "low" });
    expect(down.y).toBeCloseTo(0.03, 4);
  });

  it("over a beaker an object waits at the rim; lowered by hand it goes in and is moved about inside", () => {
    const glass = put("beaker", "beaker", beaker(100, 200, 800), 0, 0);
    const me = put("ball", "ball", ball("wood", 40), 0.3, 0);
    const over = fitMoved(me, 0, 0, [glass]);
    expect(over.ok && over.y).toBeCloseTo(0.2, 4);
    Object.assign(me.object, { x: 0, y: 0.2 });
    expect(fitHeight(me, 0.1, [glass])).toEqual({ y: 0.1, refusal: null });
    me.object.y = 0.1;
    const inside = fitMoved(me, 0.02, 0, [glass]);
    expect(inside.ok && inside.y).toBeCloseTo(0.1, 4);
  });
});

describe("new objects and old projects", () => {
  it("a new object gets a place where it touches nothing; a full table has none", () => {
    const wedge = slope();
    const spot = freeSpot(block("wood", [300, 30, 300]), 0, [wedge], { x: 0, z: 0 });
    expect(spot).not.toBeNull();
    const big = put("big", "block", block("wood", [300, 30, 300]), spot!.x, spot!.z);
    const [a, b] = [footprint(big), footprint(wedge)];
    expect(Math.abs(a.x - b.x) >= a.hx + b.hx || Math.abs(a.z - b.z) >= a.hz + b.hz).toBe(true);
    const full: Placed[] = [];
    for (const x of [-0.5, -0.2, 0.1, 0.4]) for (const z of [-0.3, 0, 0.3]) full.push(put(`${x}|${z}`, "block", block("wood", [300, 30, 300]), x, z));
    expect(freeSpot(block("wood", [300, 30, 300]), 0, full, { x: 0, z: 0 })).toBeNull();
  });

  it("objects saved inside each other are put side by side and stay quiet when run", () => {
    const table = [roller(0, 0), slope(), brick("b", 0.05, 0.01)];
    const moved = untangle(table);
    expect([...moved.keys()].sort()).toEqual(["b", "roller"]);
    for (const { object } of table) Object.assign(object, moved.get(object.id));
    expect(untangle(table).size).toBe(0);
    const { far } = run(table, 0.5);
    for (const id of ["b", "roller", "incline"]) expect(far[id]).toBeLessThan(0.001);
  });

  it("a table that is all right is left as it is", () => {
    expect(untangle([brick("a", 0, 0), brick("b", 0.06, 0), brick("c", 0, 0, 0.03)]).size).toBe(0);
    expect(SCREWED.has("incline")).toBe(true);
  });
});
