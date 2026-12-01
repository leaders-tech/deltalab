/*
This file runs the lab in time: it moves the pendulum with the physics model, keeps the stopwatch, and redraws the 3D scene.
The hand can also lift the ball closer to the clamp: the thread goes slack, and after release the ball falls freely
until the thread snaps tight and the pendulum swings (SlackFlight in physics.ts).
Edit this file when holding, releasing, stopping the ball, or the stopwatch behaviour change.
Copy this pattern (one loop, a snapshot for React, direct callbacks for every frame) for another live experiment.
*/

import { BOBS, HOOK, PendulumSim, SlackFlight, ThreadSpring } from "./physics";
import { LabScene } from "./scene";
import { pendulumReady, type PlaceOptions, type Setup, type SetupItemId } from "./state";

const RAD = Math.PI / 180;
export const MAX_FRAME = 0.25; // s
export const MAX_HOLD = 75 * RAD; // the hand pulls the ball aside at most this far
// The hand keeps the thread tight unless it moves the ball this much closer to the clamp: a pointer is not exact.
export const TIGHT_ZONE = 0.03; // m
const NEAREST = 0.04; // m, the ball centre cannot come closer to the suspension point than this

export type Snapshot = {
  ready: boolean; // the pendulum hangs and can swing
  held: boolean; // the ball is held by the mouse or by the slider
  heldAngle: number; // degrees, where the ball is held (0 when it is not held)
  swinging: boolean;
  /** The thread is slack: the ball is lifted closer to the clamp or falls; the protractor cannot read an angle. */
  slack: boolean;
  /** Protractor reading in whole degrees, null without a protractor or while the ball moves too fast to read. */
  protractor: number | null;
  /** Full oscillations since the last release (an optional hint for the student). */
  oscillations: number;
  stopwatchRunning: boolean;
};

type Listener = (snapshot: Snapshot) => void;
type FrameListener = (stopwatchSeconds: number) => void;

/** What the page does when the student assembles the setup with the mouse in 3D. */
export type AssemblyHandler = {
  place: (item: SetupItemId, options: PlaceOptions) => void;
  remove: (item: SetupItemId) => void;
  hint: (text: string) => void;
  hover: (label: string | null, x: number, y: number) => void;
};

export class LabEngine {
  readonly scene: LabScene;
  private sim: PendulumSim | null = null;
  /** The ball on a slack thread: held by the hand (held = true) or flying until the thread is tight again. */
  private slack: SlackFlight | null = null;
  /** The short spring-back of the thread right after it snapped tight (report #34). */
  private spring: ThreadSpring | null = null;
  private setup: Setup | null = null;
  private held = false;
  private clock = 0; // seconds since the lab opened, the stopwatch counts with this clock
  private stopwatchStart = 0;
  private stopwatchAccumulated = 0;
  private stopwatchRunning = false;
  private crossings = 0;
  private releaseReading: number | null = null;
  private lastFrame = 0;
  private raf = 0;
  private listeners = new Set<Listener>();
  private frameListeners = new Set<FrameListener>();
  private lastSnapshot: Snapshot | null = null;
  private lastNotify = 0;
  private assembly: AssemblyHandler | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new LabScene(canvas, {
      onGrab: () => (this.slack ? this.holdAt(this.slack.x, this.slack.y) : this.hold(this.sim?.theta ?? 0)),
      onDrag: (x, y) => this.holdAt(x, y),
      onRelease: () => this.release(),
      onPlace: (item, options) => this.assembly?.place(item, options),
      onRemove: (item) => this.assembly?.remove(item),
      onHint: (text) => this.assembly?.hint(text),
      onHover: (label, x, y) => this.assembly?.hover(label, x, y),
    });
    this.raf = requestAnimationFrame(this.loop);
  }

  setSetup(setup: Setup): void {
    const previous = this.setup;
    this.setup = setup;
    this.scene.setSetup(setup);
    if (pendulumReady(setup) && setup.bob) {
      const bob = BOBS[setup.bob];
      const changed = !previous || previous.stringLength !== setup.stringLength || previous.bob !== setup.bob || previous.clampHeight !== setup.clampHeight;
      if (!this.sim) {
        this.sim = new PendulumSim(setup.stringLength, bob);
      } else if (changed) {
        this.sim.setPendulum(setup.stringLength, bob);
        this.sim.hold(0);
        this.held = false;
        this.slack = null;
      }
    } else {
      this.sim = null;
      this.held = false;
      this.slack = null;
    }
    this.scene.draggable = this.sim !== null;
    this.scene.setTheta(this.sim?.theta ?? 0);
    this.notify(true);
  }

  /** Who handles equipment that the student drags in 3D (the lab page). */
  setAssemblyHandler(handler: AssemblyHandler | null): void {
    this.assembly = handler;
  }

  /** In stage 1 the equipment on the table can be dragged; in other stages it stays where it is. */
  setAssembling(on: boolean): void {
    this.scene.setAssembling(on);
  }

  /** Hold the ball on the tight thread at an angle (radians). */
  hold(theta: number): void {
    if (!this.sim) return;
    this.held = true;
    this.slack = null;
    this.endSpring();
    this.sim.hold(theta);
    this.scene.setTheta(theta);
    this.notify(true);
  }

  /**
   * The hand moves the ball centre to (x, y) metres from the suspension point, y up. Far enough out, the thread is tight
   * and the ball is held at that angle; closer to the clamp the thread goes slack.
   */
  holdAt(x: number, y: number): void {
    if (!this.sim || !this.setup?.bob) return;
    const d = this.sim.centreDistance;
    const angle = Math.max(-MAX_HOLD, Math.min(MAX_HOLD, Math.atan2(x, -y)));
    const distance = Math.hypot(x, y);
    if (distance >= d - TIGHT_ZONE) {
      this.hold(angle);
      return;
    }
    const near = Math.max(NEAREST, HOOK + BOBS[this.setup.bob].diameter);
    const reach = Math.max(near, distance);
    this.held = true;
    this.endSpring();
    this.slack = new SlackFlight(Math.sin(angle) * reach, -Math.cos(angle) * reach, this.setup.stringLength, BOBS[this.setup.bob]);
    this.sim.hold(angle);
    this.scene.setSlack(this.slack.x, this.slack.y);
    this.notify(true);
  }

  /** Let the ball go from rest: it swings, or on a slack thread it first falls until the thread is tight. */
  release(): void {
    if (!this.sim || !this.held) return;
    this.held = false;
    this.sim.hold(this.sim.theta);
    this.crossings = 0;
    this.releaseReading = this.slack ? null : this.protractorReading();
    this.notify(true);
  }

  /** Catch the ball and let it hang still. */
  stop(): void {
    if (!this.sim) return;
    this.held = false;
    this.slack = null;
    this.endSpring();
    this.sim.hold(0);
    this.scene.setTheta(0);
    this.crossings = 0;
    this.notify(true);
  }

  private endSpring(): void {
    if (!this.spring) return;
    this.spring = null;
    this.scene.setStretch(0);
  }

  /** How much the thread is stretched right now, m (0 except for a moment after it snaps tight). */
  get stretch(): number {
    return this.spring?.stretch ?? 0;
  }

  /** True while the thread is slack (the ball is lifted or flying). */
  get isSlack(): boolean {
    return this.slack !== null;
  }

  get theta(): number {
    return this.sim?.theta ?? 0;
  }

  /** Protractor reading at the moment of the last release, whole degrees. */
  get releaseAngle(): number | null {
    return this.releaseReading;
  }

  /** The lab clock at this very moment, between two frames too: a key press is timed exactly, not to the nearest frame. */
  private exactClock(): number {
    if (!this.lastFrame) return this.clock;
    return this.clock + Math.min(MAX_FRAME, Math.max(0, (performance.now() - this.lastFrame) / 1000));
  }

  toggleStopwatch(): void {
    const at = this.exactClock();
    if (this.stopwatchRunning) {
      this.stopwatchAccumulated += Math.max(0, at - this.stopwatchStart);
      this.stopwatchRunning = false;
    } else {
      this.stopwatchStart = at;
      this.stopwatchRunning = true;
    }
    this.notify(true);
  }

  resetStopwatch(): void {
    this.stopwatchRunning = false;
    this.stopwatchAccumulated = 0;
    this.notify(true);
    this.frameListeners.forEach((listener) => listener(0));
  }

  /** What the stopwatch shows: hundredths of a second, cut (not rounded) like a real one. */
  get stopwatchReading(): number {
    const raw = this.stopwatchAccumulated + (this.stopwatchRunning ? Math.max(0, this.clock - this.stopwatchStart) : 0);
    return Math.floor(raw * 100 + 1e-9) / 100;
  }

  private protractorReading(): number | null {
    if (!this.sim || !this.setup?.protractor || this.slack) return null;
    return Math.round(Math.abs(this.sim.theta) / RAD);
  }

  private isSwinging(): boolean {
    if (!this.sim || this.held) return false;
    return !!this.slack || Math.abs(this.sim.theta) > 0.0015 || Math.abs(this.sim.omega) > 0.0015;
  }

  snapshot(): Snapshot {
    const swinging = this.isSwinging();
    const fast = swinging && Math.abs(this.sim!.omega) > 0.02;
    return {
      ready: this.sim !== null,
      held: this.held,
      heldAngle: this.held && this.sim ? this.sim.theta / RAD : 0,
      swinging,
      slack: this.slack !== null,
      protractor: fast ? null : this.protractorReading(),
      oscillations: Math.floor(this.crossings / 2),
      stopwatchRunning: this.stopwatchRunning,
    };
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  onFrame(listener: FrameListener): () => void {
    this.frameListeners.add(listener);
    listener(this.stopwatchReading);
    return () => this.frameListeners.delete(listener);
  }

  private notify(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastNotify < 100) return;
    this.lastNotify = now;
    const next = this.snapshot();
    const last = this.lastSnapshot;
    if (
      !force &&
      last &&
      last.ready === next.ready &&
      last.held === next.held &&
      last.heldAngle === next.heldAngle &&
      last.swinging === next.swinging &&
      last.slack === next.slack &&
      last.protractor === next.protractor &&
      last.oscillations === next.oscillations &&
      last.stopwatchRunning === next.stopwatchRunning
    ) {
      return;
    }
    this.lastSnapshot = next;
    this.listeners.forEach((listener) => listener(next));
  }

  private loop = (now: number): void => {
    this.raf = requestAnimationFrame(this.loop);
    // Time runs as on the wall clock, even on a slow computer with few frames per second.
    // Only a long pause (a hidden tab) is cut to 0.25 s, so the pendulum does not jump after it.
    const dt = this.lastFrame ? Math.min(MAX_FRAME, (now - this.lastFrame) / 1000) : 0;
    this.lastFrame = now;
    this.clock += dt;
    let swingTime = dt;
    if (this.sim && this.slack && !this.held && dt > 0) {
      // The ball flies on the slack thread; when the thread snaps tight, the rest of the frame it swings.
      swingTime = dt - this.slack.step(dt);
      if (this.slack.tight) {
        this.spring = new ThreadSpring(this.slack.outwardSpeed);
        const { theta, omega } = this.slack.snap();
        this.slack = null;
        this.sim.theta = theta;
        this.sim.omega = omega;
        this.scene.setTheta(theta);
      } else {
        this.scene.setSlack(this.slack.x, this.slack.y);
      }
    }
    if (this.sim && !this.slack && !this.held && swingTime > 0) {
      const before = this.sim.theta;
      this.sim.step(swingTime);
      if ((before > 0 && this.sim.theta <= 0) || (before < 0 && this.sim.theta >= 0)) {
        this.crossings += 1;
      }
      this.scene.setTheta(this.sim.theta);
    }
    if (this.spring && !this.held) {
      this.spring.step(swingTime);
      if (this.spring.settled) this.endSpring();
      else this.scene.setStretch(this.spring.stretch);
    }
    this.scene.render(now);
    if (this.stopwatchRunning) {
      const reading = this.stopwatchReading;
      this.frameListeners.forEach((listener) => listener(reading));
    }
    this.notify();
  };

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.listeners.clear();
    this.frameListeners.clear();
    this.scene.dispose();
  }
}
