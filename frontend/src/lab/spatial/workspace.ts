/* Defines saved v2 workspaces and imports legacy data. Edit when persistence or graph conversion changes; copy for another experiment. */
import { normalizeState } from "../state";
import { points } from "../series";
import { linearFit, originFit } from "../analysis";
import { DECIMAL, t } from "../../shared/i18n";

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
    /** Value of one big graph-paper cell on each axis, chosen by the student ("" = not chosen yet). */
    xcell: string;
    ycell: string;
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
/** A number for a table cell or a graph point: rounded like the old journal, with the decimal sign of the site language. */
export const cell = (value: number, digits: number) => String(Number(value.toFixed(digits))).replace(".", DECIMAL);
export function blank(): Workspace {
  return {
    v: 2,
    stage: {},
    columns: [],
    rows: [],
    graph: { x: "length", y: "period2", xcell: "", ycell: "", points: [], anchors: [], mode: "point" },
    conclusion: { value: "", unit: `${t("unit.m")}/${t("unit.s")}²`, text: "" },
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
  const imported = all.map((p) => ({ x: cell(p.L, 3), y: cell(kind === "T" ? p.T : p.T2, 3), series: p.bob, imported: true }));
  return {
    ...state.graph,
    y: kind === "T" ? "period" : "period2",
    legacyKind: kind,
    legacyFilter: filter,
    points: [...imported, ...manual],
    legacyFit: fit ? { k: fit.k, b: fit.b } : undefined,
  };
}
/** How a stored unit id ("m", "cm", "s²"…) is written in the site language (м, см, с² in Russian). */
export function unitLabel(unit: string): string {
  const names: Record<string, string> = { m: t("unit.m"), cm: t("unit.cm"), mm: t("unit.mm"), s: t("unit.s"), "s²": `${t("unit.s")}²` };
  return names[unit] ?? unit;
}

/** Graphs saved before report #21 had "X/Y maximum" (axis length); one big cell is a tenth/fifth of it. */
function cellsFromOldMaximum(graph: Record<string, unknown>): { xcell?: string; ycell?: string } {
  const cell = (value: unknown, cells: number) => {
    const n = typeof value === "string" ? Number(value.replace(",", ".")) : NaN;
    return Number.isFinite(n) && n > 0 ? String(Number((n / cells).toPrecision(6))) : "";
  };
  if ("xcell" in graph || !("xmax" in graph)) return {};
  return { xcell: cell(graph.xmax, 10), ycell: cell(graph.ymax, 5) };
}

export function importWorkspace(raw: unknown): Workspace {
  const s = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  if (s.v === 2) {
    const base = blank();
    const graph = s.graph && typeof s.graph === "object" ? (s.graph as Record<string, unknown>) : {};
    const { xmax: _x, ymax: _y, ...kept } = graph;
    return {
      ...base,
      ...s,
      graph: { ...base.graph, ...kept, ...cellsFromOldMaximum(graph) },
      conclusion: { ...base.conclusion, ...(s.conclusion as object) },
    } as Workspace;
  }
  const old = normalizeState(raw),
    base = blank();
  const fields: Field[] = ["length", "angle", "count", "time", "period", "period2"];
  const units: Record<Field, string> = { length: "cm", angle: "°", count: "", time: "s", period: "s", period2: "s²" };
  const columns = fields.map((field) => ({ id: field, field, unit: units[field] }));
  const rows = old.measurements.map((m) => ({
    length: cell(m.L_cm, 1),
    angle: m.angle === null ? "" : cell(m.angle, 1),
    count: String(m.N),
    time: cell(m.t, 2),
    period: cell(m.t / m.N, 3),
    period2: cell((m.t / m.N) ** 2, 3),
  }));
  // The scale of the graph is left to the student (report #21), even for imported points.
  // Preserve setup and old controls without retaining another copy of the full measurement array.
  const legacy = { graph: old.graph, stage: old.stage, lengthInput: old.lengthInput, oscillations: old.oscillations, counter: old.counter };
  const initial: Workspace = {
    ...base,
    legacy,
    stage: { setup: old.setup },
    columns: old.measurements.length ? columns : [],
    rows,
    measurements: old.measurements,
    graph: { ...base.graph },
    conclusion: { ...base.conclusion, text: old.conclusion },
  };
  return { ...initial, graph: legacyGraph(initial, old.graph.kind, old.graph.bob) };
}
