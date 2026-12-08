/*
This file tests the reading of the mouse, the touchpad and the keys (input.ts): which wheel events zoom and which pan,
the keys of the views, the poses of the views and the pan scale.
Edit this file when input.ts changes.
*/

import { describe, expect, it } from "vitest";
import { panScale, typing, viewForKey, viewPose, wheelIntent } from "./input";

const wheel = (deltaY: number, deltaX = 0, extra: { deltaMode?: number; ctrlKey?: boolean } = {}) => ({
  deltaY,
  deltaX,
  deltaMode: extra.deltaMode ?? 0,
  ctrlKey: extra.ctrlKey ?? false,
});

describe("wheel: zoom or pan", () => {
  it("a mouse wheel zooms (Chrome and Edge on Windows: ±100 or ±120; Firefox: lines)", () => {
    const memory = { touchpadAt: -1e9 };
    expect(wheelIntent(wheel(100), memory, 0)).toBe("zoom");
    expect(wheelIntent(wheel(-120), memory, 1000)).toBe("zoom");
    expect(wheelIntent(wheel(3, 0, { deltaMode: 1 }), memory, 2000)).toBe("zoom");
  });

  it("a pinch on a touchpad (a wheel with ctrlKey) zooms", () => {
    expect(wheelIntent(wheel(-2.5, 0, { ctrlKey: true }), { touchpadAt: 0 }, 10)).toBe("zoom");
  });

  it("two fingers on a touchpad pan: small, fractional or sideways steps", () => {
    const memory = { touchpadAt: -1e9 };
    expect(wheelIntent(wheel(4), memory, 0)).toBe("pan");
    expect(wheelIntent(wheel(1.5), memory, 1000)).toBe("pan");
    expect(wheelIntent(wheel(0, -12), memory, 2000)).toBe("pan");
  });

  it("the inertia of a touchpad gesture stays a pan even when its steps grow large", () => {
    const memory = { touchpadAt: -1e9 };
    expect(wheelIntent(wheel(6), memory, 0)).toBe("pan");
    expect(wheelIntent(wheel(100), memory, 16)).toBe("pan");
    expect(wheelIntent(wheel(120), memory, 32)).toBe("pan");
    // A wheel turned well after the gesture zooms again.
    expect(wheelIntent(wheel(100), memory, 1000)).toBe("zoom");
  });
});

describe("keys of the views", () => {
  const key = (code: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) => ({
    code,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...mods,
  });

  it("F front, L side, T top, Home back to the start; by the physical key", () => {
    expect(viewForKey(key("KeyF"))).toBe("front");
    expect(viewForKey(key("KeyL"))).toBe("side");
    expect(viewForKey(key("KeyT"))).toBe("top");
    expect(viewForKey(key("Home"))).toBe("reset");
    expect(viewForKey(key("KeyA"))).toBeNull();
  });

  it("not with Ctrl, Cmd, Alt or Shift (the browser's own keys stay the browser's)", () => {
    expect(viewForKey(key("KeyF", { ctrlKey: true }))).toBeNull();
    expect(viewForKey(key("KeyT", { metaKey: true }))).toBeNull();
    expect(viewForKey(key("KeyL", { altKey: true }))).toBeNull();
    expect(viewForKey(key("KeyF", { shiftKey: true }))).toBeNull();
  });

  it("keys typed into a field are not the table's", () => {
    const input = document.createElement("input");
    const div = document.createElement("div");
    expect(typing(input)).toBe(true);
    expect(typing(document.createElement("textarea"))).toBe(true);
    expect(typing(div)).toBe(false);
    expect(typing(null)).toBe(false);
  });
});

describe("poses of the views", () => {
  const start = { position: { x: 0.1, y: 0.4, z: 0.5 }, target: { x: 0, y: 0.05, z: 0 } };
  const distance = (p: { x: number; y: number; z: number }, t: { x: number; y: number; z: number }) => Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);

  it("each view looks at the start's point from the start's distance", () => {
    for (const kind of ["front", "side", "top"] as const) {
      const pose = viewPose(kind, start);
      expect(pose.target).toEqual(start.target);
      expect(distance(pose.position, pose.target)).toBeCloseTo(distance(start.position, start.target), 3);
    }
  });

  it("front is along +z, side along +x, top from above", () => {
    expect(viewPose("front", start).position).toMatchObject({ x: 0, y: 0.05 });
    expect(viewPose("side", start).position).toMatchObject({ y: 0.05, z: 0 });
    const top = viewPose("top", start, 0.1).position;
    expect(top.y).toBeGreaterThan(0.6);
    // Looking down 0.1 rad from the vertical, from the viewer's side: "up" on the picture is away from the viewer.
    expect(Math.atan2(top.z - start.target.z, top.y - start.target.y)).toBeCloseTo(0.1, 6);
    expect(top.x).toBe(start.target.x);
  });

  it("a drag across the whole height of the picture moves the point by the height of the view there", () => {
    expect(panScale(1, 90, 500) * 500).toBeCloseTo(2, 6);
  });
});
