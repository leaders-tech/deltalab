/*
This file checks the shape of the thread (thread.ts): straight when tight, sagging when slack, not stretching, and
trembling for a moment after it snaps tight.
Edit it when thread.ts changes; copy a test here for another rope.
*/

import { Vector3 } from "three";
import { Thread } from "./thread";

const PIVOT = new Vector3(0, 1, 0);
const LENGTH = 0.5;
const HOOK = 0.022;

/** How far the thread goes from the straight line between its two ends, m. */
function bend(thread: Thread): number {
  const a = thread.points[0];
  const line = thread.end.clone().sub(a);
  let largest = 0;
  for (const p of thread.points) {
    const along = Math.max(0, Math.min(1, p.clone().sub(a).dot(line) / line.lengthSq()));
    largest = Math.max(largest, p.distanceTo(a.clone().addScaledVector(line, along)));
  }
  return largest;
}

describe("thread", () => {
  it("is a straight line up to the hook when the ball pulls it tight", () => {
    const thread = new Thread();
    const ball = PIVOT.clone().add(new Vector3(Math.sin(0.3), -Math.cos(0.3), 0).multiplyScalar(LENGTH + HOOK));
    thread.setStraight(PIVOT, ball, HOOK);
    expect(thread.straight).toBe(true);
    expect(bend(thread)).toBeLessThan(1e-12);
    expect(thread.end.distanceTo(ball)).toBeCloseTo(HOOK, 12);
    expect(thread.length).toBeCloseTo(LENGTH, 12);
  });

  it("sags under its own weight when the ball is lifted, and keeps its length", () => {
    const thread = new Thread();
    const hanging = PIVOT.clone().add(new Vector3(0, -(LENGTH + HOOK), 0));
    thread.setStraight(PIVOT, hanging, HOOK);
    const lifted = PIVOT.clone().add(new Vector3(-0.15, -0.2, 0));
    for (let i = 0; i < 120; i += 1) thread.step(1 / 60, PIVOT, lifted, LENGTH, HOOK);
    expect(thread.straight).toBe(false);
    expect(bend(thread)).toBeGreaterThan(0.05);
    // It hangs in a loop below the ball, as a real thread does.
    expect(Math.min(...thread.points.map((p) => p.y))).toBeLessThan(lifted.y - 0.03);
    expect(thread.length).toBeLessThan(LENGTH * 1.005);
    expect(thread.points[0].distanceTo(PIVOT)).toBe(0);
    expect(thread.end.distanceTo(lifted)).toBeCloseTo(HOOK, 9);
  });

  it("calms down into a steady hanging curve without folds", () => {
    const thread = new Thread();
    thread.setStraight(PIVOT, PIVOT.clone().add(new Vector3(0, -(LENGTH + HOOK), 0)), HOOK);
    const lifted = PIVOT.clone().add(new Vector3(0.1, -0.25, 0));
    for (let i = 0; i < 180; i += 1) thread.step(1 / 60, PIVOT, lifted, LENGTH, HOOK);
    const shape = thread.points.map((p) => p.clone());
    for (let i = 0; i < 60; i += 1) thread.step(1 / 60, PIVOT, lifted, LENGTH, HOOK);
    expect(Math.max(...thread.points.map((p, i) => p.distanceTo(shape[i])))).toBeLessThan(0.001);
    let sharpest = 0;
    for (let i = 1; i < thread.points.length - 1; i += 1) {
      const a = thread.points[i]
        .clone()
        .sub(thread.points[i - 1])
        .normalize();
      const b = thread.points[i + 1].clone().sub(thread.points[i]).normalize();
      sharpest = Math.max(sharpest, Math.acos(Math.max(-1, Math.min(1, a.dot(b)))));
    }
    expect((sharpest * 180) / Math.PI).toBeLessThan(90);
  });

  it("moves the same with few or many frames per second", () => {
    const a = new Thread();
    const b = new Thread();
    const lifted = PIVOT.clone().add(new Vector3(0.1, -0.25, 0));
    for (const thread of [a, b]) thread.setStraight(PIVOT, PIVOT.clone().add(new Vector3(0, -(LENGTH + HOOK), 0)), HOOK);
    for (let i = 0; i < 12; i += 1) a.step(1 / 12, PIVOT, lifted, LENGTH, HOOK);
    for (let i = 0; i < 120; i += 1) b.step(1 / 120, PIVOT, lifted, LENGTH, HOOK);
    expect(a.end.distanceTo(b.end)).toBeLessThan(1e-9);
  });

  it("trembles for a moment after a slack thread snaps tight, then is straight (report #34)", () => {
    const thread = new Thread();
    const hanging = PIVOT.clone().add(new Vector3(0, -(LENGTH + HOOK), 0));
    thread.setStraight(PIVOT, hanging, HOOK);
    const lifted = PIVOT.clone().add(new Vector3(-0.15, -0.2, 0));
    for (let i = 0; i < 30; i += 1) thread.step(1 / 60, PIVOT, lifted, LENGTH, HOOK);
    const slackBend = bend(thread);
    expect(slackBend).toBeGreaterThan(0.02);
    // The ball pulls the thread tight again.
    thread.setStraight(PIVOT, hanging, HOOK, 1 / 60);
    expect(thread.straight).toBe(false);
    expect(bend(thread)).toBeGreaterThan(0.5 * slackBend);
    expect(thread.end.distanceTo(hanging)).toBeCloseTo(HOOK, 9);
    let frames = 0;
    let shrinking = Infinity;
    while (!thread.straight && frames < 200) {
      thread.setStraight(PIVOT, hanging, HOOK, 1 / 60);
      frames += 1;
      if (frames === 6) shrinking = bend(thread);
    }
    expect(shrinking).toBeLessThan(0.3 * slackBend);
    expect(frames / 60).toBeGreaterThan(0.15); // not at once…
    expect(frames / 60).toBeLessThan(0.5); // …but quickly
    expect(bend(thread)).toBeLessThan(1e-12);
  });

  it("does not tremble when it was never slack, or when calmed", () => {
    const thread = new Thread();
    const ball = PIVOT.clone().add(new Vector3(0.1, -(LENGTH + HOOK) * 0.99, 0));
    thread.setStraight(PIVOT, ball, HOOK, 1 / 60);
    expect(thread.straight).toBe(true);
    for (let i = 0; i < 10; i += 1) thread.step(1 / 60, PIVOT, PIVOT.clone().add(new Vector3(0, -0.3, 0)), LENGTH, HOOK);
    thread.calm();
    thread.setStraight(PIVOT, ball, HOOK, 1 / 60);
    expect(thread.straight).toBe(true);
  });
});
