/*
This file runs the lab in time: it moves the pendulum with the physics model, keeps the stopwatch, and redraws the 3D scene.
Edit this file when holding, releasing, stopping the ball, or the stopwatch behaviour change.
Copy this pattern (one loop, a snapshot for React, direct callbacks for every frame) for another live experiment.
*/

import { BOBS, PendulumSim } from "./physics";
import { LabScene } from "./scene";
import { pendulumReady, type PlaceOptions, type Setup, type SetupItemId } from "./state";

const RAD = Math.PI / 180;
export const MAX_FRAME = 0.25; // s

export type Snapshot = {
  ready: boolean; // the pendulum hangs and can swing
  held: boolean; // the ball is held by the mouse or by the slider
  heldAngle: number; // degrees, where the ball is held (0 when it is not held)
  swinging: boolean;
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
      onGrab: () => this.hold(this.sim?.theta ?? 0),
      onDrag: (theta) => this.hold(theta),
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
      }
    } else {
      this.sim = null;
      this.held = false;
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

  /** Hold the ball at an angle (radians). */
  hold(theta: number): void {
    if (!this.sim) return;
    this.held = true;
    this.sim.hold(theta);
    this.scene.setTheta(theta);
    this.notify(true);
  }

  /** Let the ball go from rest. */
  release(): void {
    if (!this.sim || !this.held) return;
    this.held = false;
    this.sim.hold(this.sim.theta);
    this.crossings = 0;
    this.releaseReading = this.protractorReading();
    this.notify(true);
  }

  /** Catch the ball and let it hang still. */
  stop(): void {
    if (!this.sim) return;
    this.held = false;
    this.sim.hold(0);
    this.scene.setTheta(0);
    this.crossings = 0;
    this.notify(true);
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
    if (!this.sim || !this.setup?.protractor) return null;
    return Math.round(Math.abs(this.sim.theta) / RAD);
  }

  private isSwinging(): boolean {
    return !!this.sim && !this.held && (Math.abs(this.sim.theta) > 0.0015 || Math.abs(this.sim.omega) > 0.0015);
  }

  snapshot(): Snapshot {
    const swinging = this.isSwinging();
    const fast = swinging && Math.abs(this.sim!.omega) > 0.02;
    return {
      ready: this.sim !== null,
      held: this.held,
      heldAngle: this.held && this.sim ? this.sim.theta / RAD : 0,
      swinging,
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
    if (this.sim && !this.held && dt > 0) {
      const before = this.sim.theta;
      this.sim.step(dt);
      if ((before > 0 && this.sim.theta <= 0) || (before < 0 && this.sim.theta >= 0)) {
        this.crossings += 1;
      }
      this.scene.setTheta(this.sim.theta);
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
