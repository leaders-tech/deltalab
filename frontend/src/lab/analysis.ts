/*
This file processes the student's own data: averages, spreads, straight-line fits, and g from the slope.
Edit this file when the data processing or the uncertainty formulas change. Update analysis.test.ts too.
Copy a function here when another experiment needs another simple statistic.
*/

import { DECIMAL } from "../shared/i18n";

export function mean(values: number[]): number {
  if (values.length === 0) {
    return NaN;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Sample standard deviation (n − 1 in the denominator). */
export function sampleStd(values: number[]): number {
  if (values.length < 2) {
    return NaN;
  }
  const m = mean(values);
  return Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / (values.length - 1));
}

export function standardError(values: number[]): number {
  return sampleStd(values) / Math.sqrt(values.length);
}

export type LineFit = {
  n: number;
  k: number; // slope
  b: number; // intercept
  sk: number; // standard error of the slope
  sb: number; // standard error of the intercept
  r2: number;
};

/** Least squares y = k·x + b with standard errors from the scatter of the points. Needs 3+ points and 2+ different x. */
export function linearFit(xs: number[], ys: number[]): LineFit | null {
  const n = xs.length;
  if (n < 3 || ys.length !== n) {
    return null;
  }
  const mx = mean(xs);
  const my = mean(ys);
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i += 1) {
    sxx += (xs[i] - mx) ** 2;
    sxy += (xs[i] - mx) * (ys[i] - my);
    syy += (ys[i] - my) ** 2;
  }
  if (sxx <= 1e-15 * Math.max(1, mx * mx) * n) {
    return null;
  }
  const k = sxy / sxx;
  const b = my - k * mx;
  let residuals = 0;
  for (let i = 0; i < n; i += 1) {
    residuals += (ys[i] - (k * xs[i] + b)) ** 2;
  }
  const s2 = residuals / (n - 2);
  return {
    n,
    k,
    b,
    sk: Math.sqrt(s2 / sxx),
    sb: Math.sqrt(s2 * (1 / n + (mx * mx) / sxx)),
    r2: syy > 0 ? 1 - residuals / syy : 1,
  };
}

/** Least squares through the origin y = k·x. Needs 2+ points. */
export function originFit(xs: number[], ys: number[]): LineFit | null {
  const n = xs.length;
  if (n < 2 || ys.length !== n) {
    return null;
  }
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i += 1) {
    sxx += xs[i] * xs[i];
    sxy += xs[i] * ys[i];
  }
  if (sxx <= 0) {
    return null;
  }
  const k = sxy / sxx;
  let residuals = 0;
  let syy = 0;
  const my = mean(ys);
  for (let i = 0; i < n; i += 1) {
    residuals += (ys[i] - k * xs[i]) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  return { n, k, b: 0, sk: Math.sqrt(residuals / (n - 1) / sxx), sb: 0, r2: syy > 0 ? 1 - residuals / syy : 1 };
}

/** For T² = k·L: g = 4π²/k and Δg = g·Δk/k. */
export function gFromSlope(k: number, sk: number): { g: number; sg: number } {
  const g = (4 * Math.PI * Math.PI) / k;
  return { g, sg: (g * sk) / k };
}

/** Parse a number typed by a person: "81,2" and "81.2" both work. Returns NaN for anything else. */
export function parseNumber(text: string): number {
  const cleaned = text.trim().replace(/\s+/g, "").replace(",", ".");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(cleaned)) {
    return NaN;
  }
  return Number(cleaned);
}

/** Format with the decimal sign of the site language: a comma (school notation), a point in English. */
export function fmt(value: number, digits = 2): string {
  if (!Number.isFinite(value)) {
    return "—";
  }
  return value.toFixed(digits).replace(".", DECIMAL).replace("-", "−");
}

/** Decimals for a result: the uncertainty keeps one significant digit, or two when that digit is 1 (0,013 → 3 decimals). */
export function digitsFor(uncertainty: number): number {
  if (!(uncertainty > 0) || !Number.isFinite(uncertainty)) {
    return 3;
  }
  const exponent = Math.floor(Math.log10(uncertainty));
  const firstDigit = Math.floor(uncertainty / 10 ** exponent);
  const digits = firstDigit === 1 ? 1 - exponent : -exponent;
  return Math.max(0, Math.min(6, digits));
}

/** "9,79 ± 0,06" with digits picked from the uncertainty. */
export function withError(value: number, uncertainty: number): string {
  const digits = digitsFor(uncertainty);
  return `${fmt(value, digits)} ± ${fmt(uncertainty, digits)}`;
}
