/* Defines saved v2 workspaces and imports legacy data. Edit when persistence or graph conversion changes; copy for another experiment. */
import { normalizeState } from "../state";
import { points } from "../series";
import { linearFit, originFit } from "../analysis";

export type Field = "length" | "angle" | "count" | "time" | "period" | "period2";
export type Column = { id: string; field: Field; unit: string };
export type XY = { x: string; y: string; series?: string; imported?: boolean };
export type Workspace = {
  v: 2;
  stage: unknown;
  legacy?: unknown;
  columns: Column[];
  rows: Record<string, string>[];
  graph: {
    x: Field;
    y: Field;
    xmax: string;
    ymax: string;
    points: XY[];
    anchors: XY[];
    mode: "point" | "anchor1" | "anchor2";
    legacyKind?: "T" | "T2";
    legacyFilter?: string;
    legacyFit?: { k: number; b: number };
  };
  conclusion: { value: string; unit: string; text: string };
  measurements: unknown[];
  tab?: string;
};
export const uid = () => crypto.randomUUID();
export function blank(): Workspace {
  return {
    v: 2,
    stage: {},
    columns: [],
    rows: [],
    graph: { x: "length", y: "period2", xmax: "1", ymax: "5", points: [], anchors: [], mode: "point" },
    conclusion: { value: "", unit: "m/s²", text: "" },
    measurements: [],
  };
}

/** Rebuild only imported points; independent manual points survive switches and filters. */
export function legacyGraph(state: Workspace, kind: "T" | "T2", filter: string): Workspace["graph"] {
  const metadata = state.legacy && typeof state.legacy === "object" ? (state.legacy as Record<string, unknown>) : {};
  const old = normalizeState({ measurements: state.measurements, graph: metadata.graph });
  const all = points(old.measurements),
    selected = all.filter((p) => filter === "all" || p.bob === filter);
  const fit = (old.graph.throughOrigin ? originFit : linearFit)(
    selected.map((p) => p.L),
    selected.map((p) => p.T2),
  );
  const manual = state.graph.points.filter((p) => !p.imported);
  const imported = all.map((p) => ({ x: String(p.L), y: String(kind === "T" ? p.T : p.T2), series: p.bob, imported: true }));
  return {
    ...state.graph,
    y: kind === "T" ? "period" : "period2",
    legacyKind: kind,
    legacyFilter: filter,
    points: [...imported, ...manual],
    legacyFit: fit ? { k: fit.k, b: fit.b } : undefined,
  };
}
export function importWorkspace(raw: unknown): Workspace {
  const s = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  if (s.v === 2) {
    const base = blank();
    return { ...base, ...s, graph: { ...base.graph, ...(s.graph as object) }, conclusion: { ...base.conclusion, ...(s.conclusion as object) } } as Workspace;
  }
  const old = normalizeState(raw),
    base = blank();
  const fields: Field[] = ["length", "angle", "count", "time", "period", "period2"];
  const units: Record<Field, string> = { length: "cm", angle: "°", count: "", time: "s", period: "s", period2: "s²" };
  const columns = fields.map((field) => ({ id: field, field, unit: units[field] }));
  const rows = old.measurements.map((m) => ({
    length: String(m.L_cm),
    angle: String(m.angle ?? ""),
    count: String(m.N),
    time: String(m.t),
    period: String(m.t / m.N),
    period2: String((m.t / m.N) ** 2),
  }));
  const all = points(old.measurements),
    xmax = Math.max(1, ...all.map((p) => p.L)) * 1.1,
    ymax = Math.max(1, ...all.map((p) => (old.graph.kind === "T" ? p.T : p.T2))) * 1.1;
  // Preserve setup and old controls without retaining another copy of the full measurement array.
  const legacy = { graph: old.graph, stage: old.stage, lengthInput: old.lengthInput, oscillations: old.oscillations, counter: old.counter };
  const initial: Workspace = {
    ...base,
    legacy,
    stage: { setup: old.setup },
    columns: old.measurements.length ? columns : [],
    rows,
    measurements: old.measurements,
    graph: { ...base.graph, xmax: String(xmax), ymax: String(ymax) },
    conclusion: { ...base.conclusion, text: old.conclusion },
  };
  return { ...initial, graph: legacyGraph(initial, old.graph.kind, old.graph.bob) };
}
