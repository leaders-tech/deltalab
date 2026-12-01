/*
This file is the shape of the pendulum thread: a chain of short pieces between the suspension point and the hook on the
ball. When the ball pulls it tight it is a straight line; when the ball is lifted or flies it sags and swings under its
own weight like a real thread, and it does not stretch. The ball's motion lives in physics.ts and
engine.ts; this chain only shows where the thread goes, it is so light that it does not move the ball.
Edit this file when the look or the motion of the slack thread changes. Copy it for another rope or thread.
*/

import * as THREE from "three";
import { G } from "./physics";

const PIECES = 24;
const STEP = 1 / 240; // s, fixed step: the thread moves the same on fast and slow computers
const ITERATIONS = 20; // passes over the pieces in every step
const AIR = 0.985; // per step: a light thread in air calms down within about a second

export class Thread {
  /** Points from the suspension point (0) to the end of the thread at the hook (last). */
  readonly points = Array.from({ length: PIECES + 1 }, () => new THREE.Vector3());
  private previous = Array.from({ length: PIECES + 1 }, () => new THREE.Vector3());
  private accumulator = 0;
  private scratch = new THREE.Vector3();
  /** True while the thread is a straight line. */
  straight = true;

  /**
   * Tight thread: a straight line from the suspension point to the hook. The ball centre is `hook` metres (hook +
   * radius) farther along the same line.
   */
  setStraight(pivot: THREE.Vector3, ball: THREE.Vector3, hook: number): void {
    const end = ball.clone().sub(pivot);
    end.setLength(Math.max(0, end.length() - hook)).add(pivot);
    for (let i = 0; i <= PIECES; i += 1) {
      this.points[i].copy(pivot).lerp(end, i / PIECES);
      this.previous[i].copy(this.points[i]);
    }
    this.straight = true;
    this.accumulator = 0;
  }

  /**
   * Slack thread of length `length` between the suspension point and the hook. The hook is rigid: its top stays
   * `hook` metres from the ball centre and turns towards the thread.
   */
  step(dt: number, pivot: THREE.Vector3, ball: THREE.Vector3, length: number, hook: number): void {
    this.straight = false;
    this.accumulator += Math.min(dt, 0.1);
    const piece = length / PIECES;
    while (this.accumulator >= STEP) {
      this.accumulator -= STEP;
      for (let i = 1; i <= PIECES; i += 1) {
        const p = this.points[i];
        const velocity = this.scratch.subVectors(p, this.previous[i]).multiplyScalar(AIR);
        this.previous[i].copy(p);
        p.add(velocity);
        p.y -= G * STEP * STEP;
      }
      for (let n = 0; n < ITERATIONS; n += 1) {
        this.points[0].copy(pivot);
        for (let i = 1; i <= PIECES; i += 1) {
          const a = this.points[i - 1];
          const b = this.points[i];
          const delta = this.scratch.subVectors(b, a);
          const distance = delta.length();
          if (distance <= piece) continue; // a thread only pulls, it can go slack
          delta.multiplyScalar((distance - piece) / distance);
          if (i === 1) b.sub(delta);
          else {
            a.addScaledVector(delta, 0.5);
            b.addScaledVector(delta, -0.5);
          }
        }
        const end = this.points[PIECES];
        const out = end.sub(ball);
        if (out.lengthSq() < 1e-12) out.set(0, 1, 0);
        end.setLength(hook).add(ball);
      }
    }
  }

  /** Where the thread ends: the top of the hook on the ball. */
  get end(): THREE.Vector3 {
    return this.points[PIECES];
  }

  /** Length of the thread along its pieces, m. */
  get length(): number {
    let total = 0;
    for (let i = 1; i <= PIECES; i += 1) total += this.points[i].distanceTo(this.points[i - 1]);
    return total;
  }
}
