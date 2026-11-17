/*
This file turns the journal into what the graph and the report need: points, series averages, and g with its error.
Edit this file when grouping, the choice of points for the fit, or the result rules change. Update series.test.ts too.
Copy this pattern when another experiment needs its own processing of the journal.
*/

import { gFromSlope, linearFit, mean, originFit, standardError, type LineFit } from "./analysis";
import { BOBS, type BobId } from "./physics";
import { period, type Measurement } from "./state";

export type Point = { id: string; L: number; T: number; T2: number; bob: BobId; m: Measurement };

export function points(measurements: Measurement[], bob: BobId | "all" = "all"): Point[] {
  return measurements
    .filter((m) => bob === "all" || m.bob === bob)
    .map((m) => {
      const T = period(m);
      return { id: m.id, L: m.L_cm / 100, T, T2: T * T, bob: m.bob, m };
    });
}

export type Group = { key: string; L_cm: number; bob: BobId; n: number; T: number; sT: number; angles: number[] };

/** Measurements with the same length and the same ball form one series. */
export function groups(measurements: Measurement[]): Group[] {
  const map = new Map<string, Measurement[]>();
  for (const m of measurements) {
    const key = `${m.bob}|${m.L_cm.toFixed(2)}`;
    map.set(key, [...(map.get(key) ?? []), m]);
  }
  return [...map.entries()]
    .map(([key, list]) => {
      const periods = list.map(period);
      return {
        key,
        L_cm: list[0].L_cm,
        bob: list[0].bob,
        n: list.length,
        T: mean(periods),
        sT: list.length > 1 ? standardError(periods) : NaN,
        angles: list.map((m) => m.angle).filter((a): a is number => a !== null),
      };
    })
    .sort((a, b) => a.L_cm - b.L_cm || a.bob.localeCompare(b.bob));
}

export function distinctLengths(list: Point[]): number {
  return new Set(list.map((p) => p.L.toFixed(4))).size;
}

export type GResult = { ok: true; fit: LineFit; g: number; sg: number; n: number; lengths: number } | { ok: false; reason: string };

export const MIN_LENGTHS = 3;

/** Fit T² = k·l + b (or T² = k·l) over the individual measurements and turn the slope into g. */
export function computeG(measurements: Measurement[], options: { throughOrigin: boolean; bob: BobId | "all" }): GResult {
  const list = points(measurements, options.bob);
  if (list.length === 0) {
    return { ok: false, reason: "В журнале пока нет измерений." };
  }
  const lengths = distinctLengths(list);
  if (lengths < MIN_LENGTHS) {
    return { ok: false, reason: `Для прямой нужны измерения хотя бы при ${MIN_LENGTHS} разных длинах нити. Сейчас: ${lengths}.` };
  }
  const xs = list.map((p) => p.L);
  const ys = list.map((p) => p.T2);
  const fit = options.throughOrigin ? originFit(xs, ys) : linearFit(xs, ys);
  if (!fit || !(fit.k > 0)) {
    return { ok: false, reason: "Точки не ложатся на возрастающую прямую. Проверьте записи в журнале." };
  }
  const { g, sg } = gFromSlope(fit.k, fit.sk);
  return { ok: true, fit, g, sg, n: list.length, lengths };
}

export function bobName(id: BobId): string {
  return BOBS[id].name;
}

/** Series colours by ball, in a fixed order, so a ball keeps its colour whatever the filter shows. */
export const SERIES: Record<BobId, { color: string; shape: "circle" | "square" | "triangle" }> = {
  steel30: { color: "var(--series-1)", shape: "circle" },
  brass20: { color: "var(--series-2)", shape: "square" },
  wood30: { color: "var(--series-3)", shape: "triangle" },
};

export const SERIES_HEX: Record<BobId, string> = {
  steel30: "#2a78d6",
  brass20: "#eb6834",
  wood30: "#1baf7a",
};
