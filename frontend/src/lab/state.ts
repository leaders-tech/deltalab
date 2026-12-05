/*
This file describes what a pendulum project saves: the assembled setup, the journal of measurements, graph options, and the conclusion.
Edit this file when the saved project shape changes. Old saved projects must still load: extend normalizeState instead of breaking it.
Copy this pattern (type + defaults + normalize) when you add another lab template.
*/

import { BOBS, CLAMP_MAX, CLAMP_MIN, STRING_MIN, isBobId, maxStringLength, type BobId } from "./physics";
import { t } from "../shared/i18n";

export type Stage = "setup" | "measure" | "graph" | "report";
export const STAGES: { id: Stage; title: string }[] = [
  { id: "setup", title: t("lab.stage.setup") },
  { id: "measure", title: t("lab.stage.measure") },
  { id: "graph", title: t("lab.stage.graph") },
  { id: "report", title: t("lab.stage.report") },
];

export type Setup = {
  stand: boolean;
  clamp: boolean;
  clampHeight: number; // m above the table
  string: boolean;
  stringLength: number; // m, the true length; the student measures it with the tape
  bob: BobId | null;
  tape: boolean;
  protractor: boolean;
  stopwatch: boolean;
};

export type Measurement = {
  id: string;
  L_cm: number; // the length the student measured
  N: number; // number of oscillations timed
  t: number; // stopwatch reading, s
  angle: number | null; // protractor reading at release, degrees
  bob: BobId;
  at: string;
};

export type LabState = {
  v: 1;
  stage: Stage;
  setup: Setup;
  lengthInput: string;
  oscillations: number;
  measurements: Measurement[];
  graph: { kind: "T2" | "T"; throughOrigin: boolean; bob: BobId | "all" };
  conclusion: string;
  counter: boolean;
  /** The foreword (task, equipment, order of work) was read: it opens by itself only before that (#48). */
  intro: boolean;
};

export const DEFAULT_SETUP: Setup = {
  stand: false,
  clamp: false,
  clampHeight: 1.0,
  string: false,
  stringLength: 0.6,
  bob: null,
  tape: false,
  protractor: false,
  stopwatch: false,
};

export function defaultState(): LabState {
  return {
    v: 1,
    stage: "setup",
    setup: { ...DEFAULT_SETUP },
    lengthInput: "",
    oscillations: 10,
    measurements: [],
    graph: { kind: "T2", throughOrigin: false, bob: "all" },
    conclusion: "",
    counter: false,
    intro: false,
  };
}

const MAX_MEASUREMENTS = 500;

function num(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function bool(value: unknown): boolean {
  return value === true;
}

function text(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.slice(0, maxLength) : "";
}

function normalizeMeasurement(raw: unknown): Measurement | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const m = raw as Record<string, unknown>;
  const L = Number(m.L_cm);
  const N = Number(m.N);
  const t = Number(m.t);
  if (!(L > 0 && L < 1000) || !(Number.isInteger(N) && N > 0 && N <= 1000) || !(t > 0 && t < 10_000) || !isBobId(m.bob)) {
    return null;
  }
  const angle = typeof m.angle === "number" && Number.isFinite(m.angle) ? m.angle : null;
  return { id: text(m.id, 40) || crypto.randomUUID(), L_cm: L, N, t, angle, bob: m.bob, at: text(m.at, 40) };
}

/** Turn whatever the server returned (an empty object for a new project) into a valid state. */
export function normalizeState(raw: unknown): LabState {
  const base = defaultState();
  if (!raw || typeof raw !== "object") {
    return base;
  }
  const s = raw as Record<string, unknown>;
  const setupRaw = (s.setup && typeof s.setup === "object" ? s.setup : {}) as Record<string, unknown>;
  const bob = isBobId(setupRaw.bob) ? setupRaw.bob : null;
  const clampHeight = num(setupRaw.clampHeight, DEFAULT_SETUP.clampHeight, CLAMP_MIN, CLAMP_MAX);
  const setup: Setup = {
    stand: bool(setupRaw.stand),
    clamp: bool(setupRaw.clamp),
    clampHeight,
    string: bool(setupRaw.string),
    stringLength: num(setupRaw.stringLength, DEFAULT_SETUP.stringLength, STRING_MIN, maxStringLength(clampHeight, bob ? BOBS[bob] : null)),
    bob,
    tape: bool(setupRaw.tape),
    protractor: bool(setupRaw.protractor),
    stopwatch: bool(setupRaw.stopwatch),
  };
  const graphRaw = (s.graph && typeof s.graph === "object" ? s.graph : {}) as Record<string, unknown>;
  const measurements = Array.isArray(s.measurements)
    ? s.measurements
        .map(normalizeMeasurement)
        .filter((m): m is Measurement => m !== null)
        .slice(0, MAX_MEASUREMENTS)
    : [];
  return {
    v: 1,
    stage: STAGES.some((stage) => stage.id === s.stage) ? (s.stage as Stage) : base.stage,
    setup,
    lengthInput: text(s.lengthInput, 20),
    oscillations: Math.round(num(s.oscillations, 10, 1, 100)),
    measurements,
    graph: {
      kind: graphRaw.kind === "T" ? "T" : "T2",
      throughOrigin: bool(graphRaw.throughOrigin),
      bob: isBobId(graphRaw.bob) ? graphRaw.bob : "all",
    },
    conclusion: text(s.conclusion, 20_000),
    counter: bool(s.counter),
    // Projects started before #48 have no flag: whoever already began the work does not need the foreword again.
    intro: s.intro === undefined ? setup.stand || measurements.length > 0 : bool(s.intro),
  };
}

export type SetupItemId = "stand" | "clamp" | "string" | "bob" | "tape" | "protractor" | "stopwatch";

/** What must already stand on the table before this item can be added. */
export function missingFor(setup: Setup, item: SetupItemId): string | null {
  if (item === "clamp" && !setup.stand) return t("setup.needStand");
  if (item === "string" && !setup.clamp) return t("setup.needClampForString");
  if (item === "bob" && !setup.string) return t("setup.needString");
  if (item === "tape" && !setup.clamp) return t("setup.needClampForTape");
  if (item === "protractor" && !setup.clamp) return t("setup.needClampForProtractor");
  return null;
}

/** Keep the string short enough so the ball never touches the table. */
export function fitString(setup: Setup): Setup {
  const max = maxStringLength(setup.clampHeight, setup.bob ? BOBS[setup.bob] : null);
  return setup.stringLength > max ? { ...setup, stringLength: Math.max(STRING_MIN, max) } : setup;
}

/** A clamp height the slider can show: inside the stand limits, whole centimetres. */
export function roundClampHeight(height: number): number {
  return Math.round(Math.min(CLAMP_MAX, Math.max(CLAMP_MIN, height)) * 100) / 100;
}

export type PlaceOptions = { bob?: BobId; clampHeight?: number };

/**
 * Put an item into the setup: from the panel button or after dragging it in 3D.
 * Returns the new setup, or the reason why the item cannot be placed yet.
 * For an already fixed clamp, `clampHeight` moves it along the rod.
 */
export function placeItem(setup: Setup, item: SetupItemId, options: PlaceOptions = {}): { setup: Setup } | { error: string } {
  const missing = missingFor(setup, item);
  if (missing) {
    return { error: missing };
  }
  if (item === "bob") {
    return { setup: fitString({ ...setup, bob: options.bob ?? "steel30" }) };
  }
  const next = { ...setup, [item]: true };
  if (item === "clamp" && options.clampHeight !== undefined) {
    next.clampHeight = roundClampHeight(options.clampHeight);
  }
  return { setup: fitString(next) };
}

/** Items that hang on this item: it cannot be taken off by hand before them. */
export function hangingOn(setup: Setup, item: SetupItemId): SetupItemId[] {
  if (item === "stand") return setup.clamp ? ["clamp"] : [];
  if (item === "clamp") return (["string", "tape", "protractor"] as const).filter((id) => setup[id]);
  if (item === "string") return setup.bob ? ["bob"] : [];
  return [];
}

/** Remove an item together with everything that hangs on it. */
export function removeItem(setup: Setup, item: SetupItemId): Setup {
  const next = { ...setup };
  if (item === "bob") next.bob = null;
  else next[item] = false;
  if (!next.stand) next.clamp = false;
  if (!next.clamp) {
    next.string = false;
    next.tape = false;
    next.protractor = false;
  }
  if (!next.string) next.bob = null;
  return next;
}

/** True when the pendulum hangs and can swing. */
export function pendulumReady(setup: Setup): boolean {
  return setup.stand && setup.clamp && setup.string && setup.bob !== null;
}

/** Problems that stop the experiment, in the order a student should fix them. */
export function setupProblems(setup: Setup): string[] {
  const problems: string[] = [];
  if (!setup.stand) problems.push(t("setup.noStand"));
  if (!setup.clamp) problems.push(t("setup.noClamp"));
  if (!setup.string) problems.push(t("setup.noString"));
  if (!setup.bob) problems.push(t("setup.noBob"));
  if (setup.bob && setup.stringLength > maxStringLength(setup.clampHeight, BOBS[setup.bob]) + 1e-9) {
    problems.push(t("setup.touchesTable"));
  }
  return problems;
}

/** Instruments that are still missing for measurements. */
export function missingInstruments(setup: Setup): string[] {
  const missing: string[] = [];
  if (!setup.tape) missing.push(t("setup.missingTape"));
  if (!setup.stopwatch) missing.push(t("setup.missingStopwatch"));
  return missing;
}

export function period(m: Measurement): number {
  return m.t / m.N;
}
