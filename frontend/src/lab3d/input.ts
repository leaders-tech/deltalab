/*
This file reads the mouse, the touchpad and the keys for the 3D lab tables (Bench.ts), without touching the scene.
A wheel event is either a mouse wheel (zoom), a pinch on a touchpad (the browser sends it as a wheel with ctrlKey: zoom),
or two fingers sliding on a touchpad (pan). The browser does not say which device it was, so it is guessed: a pinch has
ctrlKey; a mouse wheel scrolls by lines (Firefox) or by large whole steps (about 100 px) and only up and down; a touchpad
sends many small, often fractional steps and sideways ones. Once a touchpad gesture is seen, the events right after it
(its inertia) stay a touchpad gesture.
The views: F front, L side, T top, Home back to the start of the table (by the physical key, so any keyboard layout works).
Edit this file when the guess or the keys change.
Copy wheelIntent as a pattern for another input that the browser does not label.
*/

/** What a wheel event asks the camera to do. */
export type WheelIntent = "zoom" | "pan";

/** The memory of the guess between events: when the last touchpad gesture was seen. */
export type WheelMemory = { touchpadAt: number };

/** The events of one touchpad gesture (with its inertia) come closer than this, ms. */
const GESTURE_GAP = 250;

export function wheelIntent(event: { deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean }, memory: WheelMemory, now: number): WheelIntent {
  if (event.ctrlKey) return "zoom";
  // Scrolling by lines or pages: a mouse wheel (Firefox).
  if (event.deltaMode !== 0) return "zoom";
  const mouseLike = event.deltaX === 0 && Number.isInteger(event.deltaY) && Math.abs(event.deltaY) >= 50;
  // A touchpad, or the inertia of a touchpad gesture just seen.
  if (!mouseLike || now - memory.touchpadAt < GESTURE_GAP) {
    memory.touchpadAt = now;
    return "pan";
  }
  return "zoom";
}

export type ViewKind = "front" | "side" | "top" | "reset";

export function viewForKey(event: { code: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }): ViewKind | null {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return null;
  switch (event.code) {
    case "KeyF":
      return "front";
    case "KeyL":
      return "side";
    case "KeyT":
      return "top";
    case "Home":
      return "reset";
    default:
      return null;
  }
}

/** Is the user typing in a field (then the keys are not the table's). */
export function typing(target: EventTarget | null): boolean {
  if (typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName);
}

type V3 = { x: number; y: number; z: number };

/**
The camera of a view: it looks at the same point as the start of the table, from the same distance, straight from the
front (+z), from the right side (+x), or from above. The orbit never looks straight down (`topTilt`, its smallest angle
from the vertical): the top view looks down at that angle from the viewer's side, so "up" on the picture is away.
*/
export function viewPose(kind: Exclude<ViewKind, "reset">, start: { position: V3; target: V3 }, topTilt = 0.1): { position: V3; target: V3 } {
  const t = start.target;
  const d = Math.hypot(start.position.x - t.x, start.position.y - t.y, start.position.z - t.z);
  if (kind === "front") return { position: { x: t.x, y: t.y, z: t.z + d }, target: { ...t } };
  if (kind === "side") return { position: { x: t.x + d, y: t.y, z: t.z }, target: { ...t } };
  return { position: { x: t.x, y: t.y + d * Math.cos(topTilt), z: t.z + d * Math.sin(topTilt) }, target: { ...t } };
}

/** How far a drag of the picture by (dx, dy) pixels moves the looked-at point, for a perspective camera at a distance. */
export function panScale(distance: number, fovDegrees: number, heightPx: number): number {
  return (2 * distance * Math.tan((fovDegrees * Math.PI) / 360)) / Math.max(heightPx, 1);
}
