/*
This file checks the lab engine without 3D: the stopwatch counts the same time as the pendulum, holding and releasing work,
a ball lifted on a slack thread falls and then swings, and the thread springs back for a moment when it snaps tight.
Edit this file when engine.ts changes.
Copy this pattern (a fake scene and a hand-driven frame loop) to test another live experiment.
*/

import { vi } from "vitest";

const stretches: number[] = [];

vi.mock("./scene", () => ({
  LabScene: class {
    draggable = false;
    setSetup() {}
    setAssembling() {}
    setTheta() {}
    setSlack() {}
    setStretch(stretch: number) {
      stretches.push(stretch);
    }
    render() {
      return false;
    }
    dispose() {}
  },
}));

import { loadPhysics } from "../lab3d/physics";
import { LabEngine, MAX_FRAME, TIGHT_ZONE } from "./engine";
import { BOBS, exactPeriod, pivotToCentre } from "./physics";
import { defaultState } from "./state";

// The pendulum swings on the common engine (WebAssembly): it is loaded once before the tests.
beforeAll(async () => {
  await loadPhysics();
});

let frames: FrameRequestCallback[] = [];
let now = 0;

beforeEach(() => {
  frames = [];
  now = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
});

/** Run frames of `ms` milliseconds for `seconds` of time. */
function run(seconds: number, ms = 16) {
  const end = now + seconds * 1000;
  while (now < end) {
    now += ms;
    const callback = frames.shift();
    callback?.(now);
  }
}

function readyEngine() {
  frames = []; // forget the frame loop of an engine from before
  const engine = new LabEngine(document.createElement("canvas"));
  engine.setSetup({ ...defaultState().setup, stand: true, clamp: true, string: true, bob: "steel30", stringLength: 0.5, protractor: true, stopwatch: true });
  run(0.05);
  return engine;
}

describe("lab engine", () => {
  it("keeps the stopwatch in step with the swing, even at 5 frames per second", () => {
    for (const frameMs of [16, 200]) {
      const engine = readyEngine();
      engine.hold((5 * Math.PI) / 180);
      engine.release();
      engine.toggleStopwatch();
      const T = exactPeriod(0.5, BOBS.steel30, (5 * Math.PI) / 180);
      run(10 * T, frameMs);
      engine.toggleStopwatch();
      // The stopwatch shows hundredths and is cut, so it may be up to one frame + 0.01 s off.
      expect(Math.abs(engine.stopwatchReading - 10 * T)).toBeLessThan(frameMs / 1000 + 0.011);
      engine.dispose();
    }
  });

  it("does not let the pendulum jump after a long pause", () => {
    const engine = readyEngine();
    engine.toggleStopwatch();
    now += 30_000; // the tab was hidden for 30 s
    frames.shift()?.(now);
    expect(engine.stopwatchReading).toBeLessThanOrEqual(MAX_FRAME + 0.01);
    engine.dispose();
  });

  it("reads the release angle from the protractor in whole degrees", () => {
    const engine = readyEngine();
    engine.hold((12.4 * Math.PI) / 180);
    expect(engine.snapshot().protractor).toBe(12);
    engine.release();
    expect(engine.releaseAngle).toBe(12);
    engine.stop();
    expect(engine.snapshot().swinging).toBe(false);
    engine.dispose();
  });

  it("counts full oscillations after release", () => {
    const engine = readyEngine();
    engine.hold(0.1);
    engine.release();
    const T = exactPeriod(0.5, BOBS.steel30, 0.1);
    run(3.2 * T);
    expect(engine.snapshot().oscillations).toBe(3);
    engine.dispose();
  });

  it("keeps the thread tight when the hand drifts a little towards the clamp", () => {
    const engine = readyEngine();
    const d = pivotToCentre(0.5, BOBS.steel30);
    engine.holdAt(Math.sin(0.2) * (d - TIGHT_ZONE / 2), -Math.cos(0.2) * (d - TIGHT_ZONE / 2));
    expect(engine.isSlack).toBe(false);
    expect(engine.theta).toBeCloseTo(0.2, 12);
    engine.dispose();
  });

  it("lifted closer to the clamp, the ball falls on a slack thread and then swings", () => {
    const engine = readyEngine();
    const d = pivotToCentre(0.5, BOBS.steel30);
    engine.holdAt(Math.sin(0.4) * d * 0.5, -Math.cos(0.4) * d * 0.5);
    expect(engine.isSlack).toBe(true);
    expect(engine.snapshot().slack).toBe(true);
    expect(engine.snapshot().protractor).toBe(null);
    engine.release();
    expect(engine.releaseAngle).toBe(null);
    expect(engine.snapshot().swinging).toBe(true);
    run(0.05);
    expect(engine.isSlack).toBe(true); // still falling
    run(1);
    expect(engine.isSlack).toBe(false); // the thread snapped tight
    expect(engine.snapshot().slack).toBe(false);
    run(2 * exactPeriod(0.5, BOBS.steel30, 0.3));
    expect(engine.snapshot().oscillations).toBeGreaterThanOrEqual(1);
    expect(Math.abs(engine.theta)).toBeLessThan(Math.PI / 2);
    engine.dispose();
  });

  it("lets the thread stretch a little and spring back for a fraction of a second when it snaps tight (report #34)", () => {
    const engine = readyEngine();
    const d = pivotToCentre(0.5, BOBS.steel30);
    stretches.length = 0;
    engine.holdAt(0, -(d - 0.08)); // 8 cm higher than where the thread is tight, straight below the clamp
    engine.release();
    let snapped = -1;
    let longest = 0;
    let shortest = 0;
    for (let i = 0; i < 120; i += 1) {
      run(0.005, 5);
      if (snapped < 0 && !engine.isSlack) snapped = i;
      longest = Math.max(longest, engine.stretch);
      shortest = Math.min(shortest, engine.stretch);
    }
    expect(snapped).toBeGreaterThan(0);
    // A 8 cm fall gives about 1,25 m/s: the thread stretches about a centimetre and springs back, not 0 and not 10 cm.
    expect(longest).toBeGreaterThan(0.005);
    expect(longest).toBeLessThan(0.02);
    expect(shortest).toBeLessThan(0); // the ball bounces up a little
    expect(engine.stretch).toBe(0); // calm again after 0,6 s
    expect(stretches.at(-1)).toBe(0);
    engine.dispose();
  });

  it("forgets the spring-back when the ball is caught", () => {
    const engine = readyEngine();
    const d = pivotToCentre(0.5, BOBS.steel30);
    engine.holdAt(0, -(d - 0.08));
    engine.release();
    while (engine.isSlack) run(0.005, 5);
    run(0.01, 5);
    expect(engine.stretch).not.toBe(0);
    engine.hold(0.2);
    expect(engine.stretch).toBe(0);
    engine.dispose();
  });

  it("cannot lift the ball above the suspension point", () => {
    const engine = readyEngine();
    engine.holdAt(0.1, 0.3);
    expect(engine.isSlack).toBe(true);
    expect(Math.abs(engine.snapshot().heldAngle)).toBeLessThanOrEqual(75);
    engine.release();
    run(3);
    expect(Math.abs(engine.theta)).toBeLessThan(Math.PI / 2);
    engine.dispose();
  });

  it("cannot swing without a ball", () => {
    const engine = new LabEngine(document.createElement("canvas"));
    engine.setSetup({ ...defaultState().setup, stand: true, clamp: true, string: true });
    engine.hold(0.3);
    expect(engine.snapshot().ready).toBe(false);
    expect(engine.snapshot().held).toBe(false);
    engine.dispose();
  });
});
