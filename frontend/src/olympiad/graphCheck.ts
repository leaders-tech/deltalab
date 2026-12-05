/*
This file checks the work of the olympiad topic § 2.2 "Графики": Table 2 (the volume the student poured, measured in
the cylinder, and the water level after each portion; both are compared with the water really poured), the axes
of the graph on the millimetre paper (labels, round start, scale), the line drawn by hand (smooth, close to the points,
over the whole range), and rebuilds the shape of the vase from the line: ΔV = πr²·Δh, so r = √(ΔV / (π·Δh)).
A reading that does not fit the vase is only a warning ("!"), as in § 2.1.
Edit this file when the rules of the table or of the graph change; update graphCheck.test.ts too.
Copy a check function here when another olympiad topic needs a similar graph check.
*/

import { parseNumber } from "../lab/analysis";
import { BOTTOM, CYLINDER_DIVISION, HALF_DIVISION, innerRadius, INNER_HEIGHT, MAX_PORTIONS, PORTION_ML, readingAt, RULER_ZERO } from "./vase";

// ---------- Table 2 ----------

/** At least this many readings are needed for a graph that shows the shape of the vase. */
export const MIN_POINTS = 8;
/** A reading further than this from what the ruler shows (mm) gets a warning. */
export const READING_TOLERANCE = 1.5;
/** The volume row of Table 2 is written in units of 10² cm³, as in the book: 0,40 0,80 … */
export const V_UNIT_CM3 = 100;

export type Side = "low" | "high";
export type TableRule = "count" | "volumes" | "precision" | "readings";
/** `n` is the number of the portion (the column), `value` the text of the cell, `row` the row of the table it is in. */
export type TableProblem = { rule: TableRule; n?: number; value?: string; side?: Side; row?: "V" | "h" };
export type TableCheck = { ok: boolean; passed: TableRule[]; problems: TableProblem[]; warnings: TableProblem[] };

/** One point of the graph: V in 10² cm³, h in mm. */
export type DataPoint = { n: number; V: number; h: number };

/** Volume after n portions of exactly 40 ml in the units of Table 2 (10² cm³). */
export function volumeOf(n: number): number {
  return (n * PORTION_ML) / V_UNIT_CM3;
}

/** The volume row of a student who poured exactly 40 ml every time: 0,40 0,80 … (used when nothing else is known). */
export function idealVolumes(count = MAX_PORTIONS): string[] {
  return Array.from({ length: count }, (_, i) => volumeOf(i + 1).toFixed(2).replace(".", ","));
}

/** The water in the vase after each portion of exactly 40 ml, ml. */
export function idealPours(count = MAX_PORTIONS): number[] {
  return Array.from({ length: count }, (_, i) => (i + 1) * PORTION_ML);
}

/**
How far the written volume may be from the water really in the vase, ml: half a division of the cylinder for every
portion read, and a millilitre more.
*/
export function volumeTolerance(n: number): number {
  return 1 + 0.5 * CYLINDER_DIVISION * n;
}

function decimalsOf(text: string): number {
  const cleaned = text.trim().replace(",", ".");
  const dot = cleaned.indexOf(".");
  return dot < 0 ? 0 : cleaned.length - dot - 1;
}

/** How many readings are filled from the first portion on without a gap. */
export function filledCount(readings: string[]): number {
  let count = 0;
  while (count < readings.length && readings[count].trim()) count += 1;
  return count;
}

/** The points of the graph: every column where both V and h hold a number. */
export function tablePoints(readings: string[], volumes: string[] = idealVolumes(readings.length)): DataPoint[] {
  return readings.flatMap((text, i) => {
    const h = parseNumber(text);
    const V = parseNumber(volumes[i] ?? "");
    return text.trim() && Number.isFinite(h) && Number.isFinite(V) ? [{ n: i + 1, V, h }] : [];
  });
}

/**
Checks Table 2. `volumes` is the row V written by the student (10² cm³), `pours` the water really in the vase after each
portion (ml), which the site knows; without them the portions are taken as exactly 40 ml.
*/
export function checkReadings(readings: string[], volumes: string[] = idealVolumes(readings.length), pours: number[] = idealPours(readings.length)): TableCheck {
  const problems: TableProblem[] = [];
  const passed: TableRule[] = [];
  const warnings: TableProblem[] = [];
  const columns = Math.max(readings.length, volumes.length);
  const both = Array.from({ length: columns }, (_, i) => ((readings[i] ?? "").trim() && (volumes[i] ?? "").trim() ? "x" : ""));
  const last = Array.from({ length: columns }, (_, i) => (readings[i] ?? "").trim() || (volumes[i] ?? "").trim()).reduce(
    (found, text, i) => (text ? i + 1 : found),
    0,
  );
  const filled = filledCount(both);
  const enough = filled >= MIN_POINTS && filled === last;
  if (enough) passed.push("count");
  else problems.push({ rule: "count" });

  // The volume in the vase is a number in 10² cm³ that grows with every portion; it should agree with the water poured.
  const volumeProblems: TableProblem[] = [];
  let previous = 0;
  volumes.forEach((text, i) => {
    if (!text.trim()) return;
    const value = parseNumber(text);
    if (!Number.isFinite(value) || value <= previous) {
      volumeProblems.push({ rule: "volumes", n: i + 1, value: text.trim(), row: "V" });
      return;
    }
    previous = value;
    const truth = pours[i];
    if (truth !== undefined && Math.abs(value * V_UNIT_CM3 - truth) > volumeTolerance(i + 1)) {
      warnings.push({ rule: "readings", row: "V", n: i + 1, value: text.trim(), side: value * V_UNIT_CM3 < truth ? "low" : "high" });
    }
  });
  if (volumeProblems.length) problems.push(volumeProblems[0]);
  else if (enough) passed.push("volumes");

  // Every reading to half a division, written the same way as in § 2.1: 47,0 and 47,5, not 47.
  const precision: TableProblem[] = [];
  readings.forEach((text, i) => {
    if (!text.trim()) return;
    const value = parseNumber(text);
    const onHalf = Number.isFinite(value) && Math.abs(value / HALF_DIVISION - Math.round(value / HALF_DIVISION)) < 1e-6;
    if (!onHalf || decimalsOf(text) !== 1) {
      precision.push({ rule: "precision", n: i + 1, value: text.trim() });
      return;
    }
    if (pours[i] === undefined) return;
    const truth = readingAt(pours[i]);
    if (Math.abs(value - truth) > READING_TOLERANCE) {
      warnings.push({ rule: "readings", row: "h", n: i + 1, value: text.trim(), side: value < truth ? "low" : "high" });
    }
  });
  if (precision.length) problems.push(precision[0]);
  else if (enough) passed.push("precision");
  if (enough && !precision.length && !volumeProblems.length && !warnings.length) passed.push("readings");
  return { ok: problems.length === 0, passed, problems, warnings };
}

// ---------- The millimetre paper ----------

/** The sheet, mm: about half of a notebook page. SVG coordinates: x to the right, y down. */
export const PAPER_W = 200;
export const PAPER_H = 150;
/** The axes cross 20 mm from the left and from the bottom edge, on a thick centimetre line. */
export const ORIGIN_X = 20;
export const ORIGIN_Y = PAPER_H - 20;
/** Length of the axes in big cells (1 cm each). */
export const AXIS_CM = { x: 17, y: 12 } as const;
/** Values of one big cell (1 cm) the student can choose: 1, 2 or 5 times a power of ten. */
export const SCALES = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];

export type Quantity = "" | "V" | "h";
export type AxisName = "x" | "y";
/** What the student sets for an axis: the quantity (its label), where the axis starts and the value of one big cell. */
export type Axis = { quantity: Quantity; start: string; scale: string };
export type AxisSpec = { quantity: Exclude<Quantity, "">; start: number; scale: number };
/** The hand-drawn line is kept in the units of the data (V in 10² cm³, h in mm), so it follows a new scale. */
export type LinePoint = [V: number, h: number];

export function emptyAxis(): Axis {
  return { quantity: "", start: "", scale: "" };
}

/** The axis as numbers, or null while it is not labelled or its start or scale is not a number. */
export function axisSpec(axis: Axis): AxisSpec | null {
  const start = parseNumber(axis.start);
  const scale = parseNumber(axis.scale);
  if (!axis.quantity || !Number.isFinite(start) || !SCALES.includes(scale)) return null;
  return { quantity: axis.quantity, start, scale };
}

function valueOf(quantity: Exclude<Quantity, "">, point: { V: number; h: number }): number {
  return quantity === "V" ? point.V : point.h;
}

/** The end of the axis: start + length × value of a cell. */
export function axisEnd(spec: AxisSpec, name: AxisName): number {
  return spec.start + AXIS_CM[name] * spec.scale;
}

/** Position on the paper (mm) of a value on the axis. */
export function toPaper(spec: AxisSpec, name: AxisName, value: number): number {
  const mm = ((value - spec.start) / spec.scale) * 10;
  return name === "x" ? ORIGIN_X + mm : ORIGIN_Y - mm;
}

/** Value on the axis at a position on the paper (mm). */
export function fromPaper(spec: AxisSpec, name: AxisName, position: number): number {
  const mm = name === "x" ? position - ORIGIN_X : ORIGIN_Y - position;
  return spec.start + (mm / 10) * spec.scale;
}

/** A point of the data (or of the line) on the paper. */
export function pointOnPaper(x: AxisSpec, y: AxisSpec, point: { V: number; h: number }): [number, number] {
  return [toPaper(x, "x", valueOf(x.quantity, point)), toPaper(y, "y", valueOf(y.quantity, point))];
}

/** A place on the paper as data: which of V and h it is depends on the labels of the axes. */
export function paperToData(x: AxisSpec, y: AxisSpec, at: [number, number]): LinePoint {
  const a = fromPaper(x, "x", at[0]);
  const b = fromPaper(y, "y", at[1]);
  return x.quantity === "V" ? [a, b] : [b, a];
}

const isWhole = (value: number) => Math.abs(value - Math.round(value)) < 1e-6;

/** The smallest cell value with which all values fit on the axis, the axis starting at a multiple of it. */
export function bestScale(values: number[], cells: number): number | null {
  const low = Math.min(...values);
  const high = Math.max(...values);
  for (const scale of SCALES) {
    const start = Math.floor(low / scale + 1e-9) * scale;
    if (start + cells * scale >= high - 1e-9) return scale;
  }
  return null;
}

export type GraphRule = "labels" | "order" | "start" | "fit" | "fill" | "line" | "smooth" | "near";
export type GraphProblem = { rule: GraphRule; axis?: AxisName; part?: number; what?: "corner" | "back" | "none" | "short" | "axes" };
export type GraphCheck = { ok: boolean; passed: GraphRule[]; problems: GraphProblem[] };

/** Fewer than this share of the points within NEAR_MM of the line: the line goes its own way. */
export const NEAR_SHARE = 0.7;
export const NEAR_MM = 2;
export const FAR_MM = 5;
/** The line must start and end no further than this from the first and the last point, mm on the paper. */
export const COVER_MM = 3;

export function checkGraph(xAxis: Axis, yAxis: Axis, points: DataPoint[], line: LinePoint[]): GraphCheck {
  const problems: GraphProblem[] = [];
  const passed: GraphRule[] = [];
  const pass = (rule: GraphRule, found: GraphProblem | null) => {
    if (found) problems.push(found);
    else passed.push(rule);
  };

  const labelled = Boolean(xAxis.quantity && yAxis.quantity && xAxis.quantity !== yAxis.quantity);
  pass("labels", labelled ? null : { rule: "labels" });
  if (labelled) pass("order", xAxis.quantity === "V" ? null : { rule: "order" });

  const specs: Record<AxisName, AxisSpec | null> = { x: axisSpec(xAxis), y: axisSpec(yAxis) };
  const badStart = (["x", "y"] as const).find((name) => {
    const spec = specs[name];
    return !spec || !isWhole(spec.start / spec.scale);
  });
  pass("start", badStart ? { rule: "start", axis: badStart } : null);

  const x = specs.x;
  const y = specs.y;
  if (!labelled || badStart || !x || !y || points.length < 2) {
    return { ok: false, passed, problems };
  }

  const outside = (["x", "y"] as const).find((name) => {
    const spec = specs[name]!;
    return points.some((point) => {
      const value = valueOf(spec.quantity, point);
      return value < spec.start - 1e-9 || value > axisEnd(spec, name) + 1e-9;
    });
  });
  pass("fit", outside ? { rule: "fit", axis: outside } : null);
  if (!outside) {
    // The graph takes most of the sheet when no smaller cell value would still hold all the points.
    const small = (["x", "y"] as const).find((name) => {
      const spec = specs[name]!;
      const best = bestScale(
        points.map((point) => valueOf(spec.quantity, point)),
        AXIS_CM[name],
      );
      return best !== null && spec.scale > best + 1e-9;
    });
    if (small) {
      const spec = specs[small]!;
      const values = points.map((point) => valueOf(spec.quantity, point));
      const part = ((Math.max(...values) - Math.min(...values)) / (AXIS_CM[small] * spec.scale)) * 100;
      problems.push({ rule: "fill", axis: small, part });
    } else {
      passed.push("fill");
    }
  }

  if (line.length < 2) {
    problems.push({ rule: "line", what: "none" });
    return { ok: false, passed, problems };
  }
  const paperLine = line.map((point) => pointOnPaper(x, y, { V: point[0], h: point[1] }));
  const paperPoints = points.map((point) => pointOnPaper(x, y, point));
  const xs = paperPoints.map((point) => point[0]);
  const lineXs = paperLine.map((point) => point[0]);
  const covers = Math.min(...lineXs) <= Math.min(...xs) + COVER_MM && Math.max(...lineXs) >= Math.max(...xs) - COVER_MM;
  pass("line", covers ? null : { rule: "line", what: "short" });

  const flaws = lineFlaws(paperLine);
  pass("smooth", flaws.backtrack ? { rule: "smooth", what: "back" } : flaws.corners ? { rule: "smooth", what: "corner" } : null);

  const distances = paperPoints.map((point) => distanceToLine(point, paperLine));
  const near = distances.filter((distance) => distance <= NEAR_MM).length / distances.length;
  pass("near", near >= NEAR_SHARE && Math.max(...distances) <= FAR_MM ? null : { rule: "near" });

  return { ok: problems.length === 0, passed, problems };
}

// ---------- The line drawn by hand ----------

type P = [number, number];

/** Points every `step` mm along a line (the first and the last point kept). */
export function resample(line: P[], step = 1): P[] {
  if (line.length < 2) return line.slice();
  const result: P[] = [line[0]];
  let carry = 0;
  for (let i = 1; i < line.length; i += 1) {
    const [x0, y0] = line[i - 1];
    const [x1, y1] = line[i];
    const length = Math.hypot(x1 - x0, y1 - y0);
    let at = step - carry;
    while (at <= length) {
      const k = at / length;
      result.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k]);
      at += step;
    }
    carry = length - (at - step);
  }
  const last = line[line.length - 1];
  const end = result[result.length - 1];
  if (Math.hypot(last[0] - end[0], last[1] - end[1]) > 1e-6) result.push(last);
  return result;
}

/** The hand shakes: an average over a few millimetres takes the shake away but keeps every bend the student meant. */
export function smoothStroke(stroke: P[]): P[] {
  const points = resample(stroke, 1);
  if (points.length < 5) return points;
  const half = 2;
  return points.map((point, i) => {
    if (i === 0 || i === points.length - 1) return point;
    const from = Math.max(0, i - half);
    const to = Math.min(points.length - 1, i + half);
    let sx = 0;
    let sy = 0;
    for (let k = from; k <= to; k += 1) {
      sx += points[k][0];
      sy += points[k][1];
    }
    const count = to - from + 1;
    return [sx / count, sy / count];
  });
}

/** Sharp bends (more than 40° within 6 mm) and going back along the axis x (more than 1 mm). */
export function lineFlaws(line: P[]): { corners: number; backtrack: boolean } {
  const points = resample(line, 1);
  let corners = 0;
  for (let i = 3; i + 3 < points.length; i += 1) {
    const a = Math.atan2(points[i][1] - points[i - 3][1], points[i][0] - points[i - 3][0]);
    const b = Math.atan2(points[i + 3][1] - points[i][1], points[i + 3][0] - points[i][0]);
    let turn = Math.abs(b - a);
    if (turn > Math.PI) turn = 2 * Math.PI - turn;
    if (turn > (40 * Math.PI) / 180) {
      corners += 1;
      i += 3;
    }
  }
  const direction = Math.sign(points[points.length - 1][0] - points[0][0]) || 1;
  let reach = points[0][0];
  let backtrack = false;
  for (const [x] of points) {
    if ((x - reach) * direction > 0) reach = x;
    else if (Math.abs(x - reach) > 1) backtrack = true;
  }
  return { corners, backtrack };
}

/** The shortest distance (mm) from a point to a broken line. */
export function distanceToLine(point: P, line: P[]): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i += 1) {
    const [x0, y0] = line[i - 1];
    const [x1, y1] = line[i];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const length2 = dx * dx + dy * dy;
    const k = length2 ? Math.min(Math.max(((point[0] - x0) * dx + (point[1] - y0) * dy) / length2, 0), 1) : 0;
    best = Math.min(best, Math.hypot(point[0] - (x0 + k * dx), point[1] - (y0 + k * dy)));
  }
  return line.length === 1 ? Math.hypot(point[0] - line[0][0], point[1] - line[0][1]) : best;
}

// ---------- The shape of the vase ----------

/** A radius r (mm) of the vase at the reading h (mm) on the ruler. */
export type ProfilePoint = { h: number; r: number };

const MM3_PER_V = V_UNIT_CM3 * 1000;

/** Radius from a step of the graph: ΔV = πr²·Δh. V in 10² cm³, h in mm. */
export function radiusFrom(dV: number, dh: number): number {
  return Math.sqrt((dV * MM3_PER_V) / (Math.PI * dh));
}

/** The shape from the line: the line is read as V(h), and r comes from the slope over ±5 mm of height (the hand shakes). */
export function profileFromLine(line: LinePoint[]): ProfilePoint[] {
  const sorted = line.filter((point) => point.every(Number.isFinite)).sort((a, b) => a[0] - b[0]);
  const rising: LinePoint[] = [];
  for (const point of sorted) {
    if (!rising.length || point[1] > rising[rising.length - 1][1] + 1e-6) rising.push(point);
  }
  if (rising.length < 2) return [];
  const volumeAt = (h: number): number => {
    let i = 1;
    while (i < rising.length - 1 && rising[i][1] < h) i += 1;
    const [v0, h0] = rising[i - 1];
    const [v1, h1] = rising[i];
    return v0 + ((v1 - v0) * (h - h0)) / (h1 - h0);
  };
  const low = rising[0][1];
  const high = rising[rising.length - 1][1];
  const window = 5;
  const result: ProfilePoint[] = [];
  for (let h = Math.ceil(low + window); h <= high - window; h += 1) {
    const dV = volumeAt(h + window) - volumeAt(h - window);
    if (dV > 0) result.push({ h, r: radiusFrom(dV, 2 * window) });
  }
  return result;
}

/** The shape from neighbouring readings of the table: each pair gives one radius halfway between them. */
export function profileFromTable(points: DataPoint[]): ProfilePoint[] {
  const result: ProfilePoint[] = [];
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const dh = b.h - a.h;
    if (b.n === a.n + 1 && dh > 0) result.push({ h: (a.h + b.h) / 2, r: radiusFrom(b.V - a.V, dh) });
  }
  return result;
}

/** The real inner shape of the vase in the same units: the reading on the ruler and the radius, mm. */
export function trueRadiusAt(h: number): number | null {
  const y = h + RULER_ZERO - BOTTOM;
  return y < 0 || y > INNER_HEIGHT ? null : innerRadius(y);
}

export function trueProfile(): ProfilePoint[] {
  return Array.from({ length: INNER_HEIGHT + 1 }, (_, y) => ({ h: y + BOTTOM - RULER_ZERO, r: innerRadius(y) }));
}

/** How far (in % of the real radius, on average) a rebuilt shape is from the real vase. */
export function profileDeviation(profile: ProfilePoint[]): number | null {
  const parts = profile.flatMap((point) => {
    const truth = trueRadiusAt(point.h);
    return truth ? [Math.abs(point.r - truth) / truth] : [];
  });
  return parts.length ? (parts.reduce((sum, part) => sum + part, 0) / parts.length) * 100 : null;
}
