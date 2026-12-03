/*
This file checks the student's table of the topic § 2.1 against the rules of a good table, does the processing
(average, errors) and checks the volume. It works only with the numbers the student typed.
Edit this file when the table rules or the error formulas change; update tableCheck.test.ts too.
Copy a check function here when another olympiad topic needs a similar table check.
*/

import { mean, parseNumber, fmt } from "../lab/analysis";
import { DIMENSIONS, HALF_DIVISION, sizeRange, trueVolume } from "./matchbox";

export type LengthUnit = "" | "mm" | "cm" | "m";
export type VolumeUnit = "mm3" | "cm3";

export const LENGTH_UNITS: Exclude<LengthUnit, "">[] = ["mm", "cm", "m"];

/** One column of the table: a size of the box (the columns go in the order a, b, c). */
export type Column = { name: string; unit: LengthUnit; values: string[]; mean: string; instrument: string };

export const MIN_ROWS = 3;
export const MAX_ROWS = 10;

const MM_IN: Record<Exclude<LengthUnit, "">, number> = { mm: 1, cm: 10, m: 1000 };
/** Digits after the decimal sign for a reading to 0.5 mm: 52.0 mm, 5.20 cm, 0.0520 m. */
const DECIMALS: Record<Exclude<LengthUnit, "">, number> = { mm: 1, cm: 2, m: 4 };

/** Student's coefficient for the confidence level 95 % and N measurements. */
const STUDENT_95: Record<number, number> = { 2: 12.7, 3: 4.3, 4: 3.18, 5: 2.78, 6: 2.57, 7: 2.45, 8: 2.36, 9: 2.31, 10: 2.26 };

export function studentT(n: number): number {
  return STUDENT_95[Math.min(Math.max(n, 2), MAX_ROWS)];
}

export function emptyColumn(): Column {
  return { name: "", unit: "", values: Array.from({ length: MIN_ROWS }, () => ""), mean: "", instrument: "" };
}

function decimalsOf(text: string): number {
  const cleaned = text.trim().replace(",", ".");
  const dot = cleaned.indexOf(".");
  return dot < 0 ? 0 : cleaned.length - dot - 1;
}

/** The numbers of a column; NaN for a cell that is empty or not a number. */
export function columnNumbers(column: Column): number[] {
  return column.values.map(parseNumber);
}

export type Processing = { count: number; mean: number; instrument: number; random: number; full: number };

/** Average and errors of a column in its own unit. Needs at least 2 numbers and a unit. */
export function processColumn(column: Column): Processing | null {
  if (!column.unit) return null;
  const numbers = columnNumbers(column).filter(Number.isFinite);
  if (numbers.length < 2) return null;
  const average = mean(numbers);
  const n = numbers.length;
  const squares = numbers.reduce((sum, value) => sum + (value - average) ** 2, 0);
  const random = studentT(n) * Math.sqrt(squares / (n * (n - 1)));
  const instrument = HALF_DIVISION / MM_IN[column.unit];
  return { count: n, mean: average, instrument, random, full: Math.sqrt(instrument ** 2 + random ** 2) };
}

export type Rule = "names" | "units" | "count" | "precision" | "readings" | "processing";
/** A problem names the column (1, 2, 3) and the cell text when it is about one cell. */
export type Problem = { rule: Rule; column?: number; value?: string; what?: "mean" | "instrument" };
export type Check = { ok: boolean; passed: Rule[]; problems: Problem[] };

export function checkTable(columns: Column[]): Check {
  const problems: Problem[] = [];
  const passed: Rule[] = [];
  const pass = (rule: Rule, found: Problem[]) => {
    if (found.length === 0) passed.push(rule);
    else problems.push(found[0]);
  };

  pass(
    "names",
    columns.flatMap((column, i) => (column.name.trim() ? [] : [{ rule: "names" as const, column: i + 1 }])),
  );
  pass(
    "units",
    columns.flatMap((column, i) => (column.unit ? [] : [{ rule: "units" as const, column: i + 1 }])),
  );
  pass(
    "count",
    columns.flatMap((column, i) =>
      column.values.length >= MIN_ROWS && column.values.every((value) => value.trim()) ? [] : [{ rule: "count" as const, column: i + 1 }],
    ),
  );

  const precision: Problem[] = [];
  const readings: Problem[] = [];
  columns.forEach((column, i) => {
    for (const text of column.values) {
      if (!text.trim()) continue;
      const value = parseNumber(text);
      if (!Number.isFinite(value) || !column.unit) {
        precision.push({ rule: "precision", column: i + 1, value: text.trim() });
        continue;
      }
      const mm = value * MM_IN[column.unit];
      const onHalf = Math.abs(mm / HALF_DIVISION - Math.round(mm / HALF_DIVISION)) < 1e-6;
      if (decimalsOf(text) !== DECIMALS[column.unit] || !onHalf) {
        precision.push({ rule: "precision", column: i + 1, value: text.trim() });
        continue;
      }
      const range = sizeRange(DIMENSIONS[i]);
      if (mm < range.min - 1 || mm > range.max + 1) {
        readings.push({ rule: "readings", column: i + 1, value: text.trim() });
      }
    }
  });
  // With empty cells there is nothing to check yet: these rules are not passed until the whole table is filled (#36).
  const filled = passed.includes("count");
  if (precision.length || filled) pass("precision", precision);
  if (readings.length || (filled && precision.length === 0)) pass("readings", readings);

  const processing: Problem[] = [];
  columns.forEach((column, i) => {
    const result = processColumn(column);
    if (!result || !column.unit) {
      processing.push({ rule: "processing", column: i + 1, what: "mean" });
      return;
    }
    const typedMean = parseNumber(column.mean);
    const tolerance = 0.5 * 10 ** -DECIMALS[column.unit] + 1e-9;
    if (!(Math.abs(typedMean - result.mean) <= tolerance)) {
      processing.push({ rule: "processing", column: i + 1, what: "mean" });
      return;
    }
    const typedInstrument = parseNumber(column.instrument);
    if (!(Math.abs(typedInstrument - result.instrument) <= result.instrument * 1e-6)) {
      processing.push({ rule: "processing", column: i + 1, what: "instrument" });
    }
  });
  pass("processing", processing);

  return { ok: problems.length === 0, passed, problems };
}

/** A result with its error: the error keeps one significant digit (two when it starts with 1), the value as many places. */
export function formatWithError(value: number, error: number): { value: string; error: string } {
  if (!(error > 0)) return { value: fmt(value, 1), error: fmt(0, 1) };
  const exponent = Math.floor(Math.log10(error));
  const first = Math.floor(error / 10 ** exponent);
  const digits = first === 1 ? 1 - exponent : -exponent;
  if (digits >= 0) return { value: fmt(value, digits), error: fmt(error, digits) };
  const step = 10 ** -digits;
  return { value: fmt(Math.round(value / step) * step, 0), error: fmt(Math.round(error / step) * step, 0) };
}

export type VolumeCheck = { ok: false; reason: "table" | "number" | "product" } | { ok: true; volume: number; error: number; withinTruth: boolean };

/** Checks the volume typed by the student against the product of the averages of their own table. */
export function checkVolume(columns: Column[], text: string, unit: VolumeUnit): VolumeCheck {
  if (!checkTable(columns).ok) return { ok: false, reason: "table" };
  const typed = parseNumber(text);
  if (!Number.isFinite(typed) || typed <= 0) return { ok: false, reason: "number" };
  const results = columns.map((column) => {
    const result = processColumn(column)!;
    const toMm = MM_IN[column.unit as Exclude<LengthUnit, "">];
    return { mean: result.mean * toMm, full: result.full * toMm };
  });
  const volumeMm3 = results.reduce((product, item) => product * item.mean, 1);
  const relative = Math.sqrt(results.reduce((sum, item) => sum + (item.full / item.mean) ** 2, 0));
  const scale = unit === "mm3" ? 1 : 1 / 1000;
  const volume = volumeMm3 * scale;
  if (Math.abs(typed - volume) > volume * 0.005) return { ok: false, reason: "product" };
  const error = volume * relative;
  return { ok: true, volume, error, withinTruth: Math.abs(trueVolume() * scale - volume) <= error };
}
