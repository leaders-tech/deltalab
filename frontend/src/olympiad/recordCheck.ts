/*
This file is the rules of the topic § 2.3 "Запись численного результата": how a result is written. The calculator gives a
number and an error with many digits; the student writes the error rounded to one significant digit (to two if its first
digit is one), the number rounded to the same place, and the unit. Everything here is exact arithmetic on the numbers of
the exercises, with no random noise: the exercises are fixed, so the tests can check every answer.
Edit this file when the rules or the exercises change; update recordCheck.test.ts too.
Copy this file as a starting point for the rules of another olympiad topic.
*/

export const UNITS = ["mm", "cm", "m", "g", "kg", "s", "Hz", "cm3", "gcm3"] as const;
export type UnitId = (typeof UNITS)[number];

/** What the calculator shows: the number and its error, written with all their digits, and the unit of the quantity. */
export type Exercise = { id: number; symbol: string; value: string; error: string; unit: UnitId };

export const EXERCISES: Exercise[] = [
  { id: 1, symbol: "V", value: "87.4519", error: "2.718", unit: "cm3" },
  { id: 2, symbol: "l", value: "0.84193", error: "0.01512", unit: "m" },
  { id: 3, symbol: "ν", value: "7384", error: "180", unit: "Hz" },
  { id: 4, symbol: "m", value: "15.0368", error: "0.0421", unit: "g" },
  { id: 5, symbol: "ρ", value: "2.7183", error: "0.0645", unit: "gcm3" },
  { id: 6, symbol: "t", value: "23.567", error: "0.84", unit: "s" },
];

/** What the student has typed for one exercise. `power` is the common factor 10^k of the number and the error, if any. */
export type Answer = { value: string; error: string; power: string; unit: string; eps: string };

export const emptyAnswer = (): Answer => ({ value: "", error: "", power: "", unit: "", eps: "" });

/** Reads a number typed with a comma or a point; null if it is not a plain number. */
export function parseNumber(text: string): number | null {
  const clean = text.replace(/[\s ]/g, "").replace(",", ".");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(clean)) return null;
  return Number(clean);
}

/** How many digits stand after the decimal separator in the text, trailing zeros included. */
export function decimalsOf(text: string): number {
  const clean = text.replace(/[\s ]/g, "").replace(",", ".");
  const point = clean.indexOf(".");
  return point < 0 ? 0 : clean.length - point - 1;
}

/** How many significant digits the text has; the zeros that only fix the place of a whole number do not count. */
export function sigDigitsOf(text: string): number {
  const clean = text.replace(/[\s -]/g, "").replace(",", ".");
  const digits = clean.replace(".", "").replace(/^0+/, "");
  const counted = clean.includes(".") ? digits : digits.replace(/0+$/, "");
  return Math.max(1, counted.length);
}

/** Two significant digits are kept when the error begins with a one, otherwise one. */
export function errorDigits(error: number): 1 | 2 {
  return error.toExponential()[0] === "1" ? 2 : 1;
}

/** The decimal exponent of the number: 0.015 → -2, 200 → 2. */
function exponentOf(x: number): number {
  return Number(x.toExponential().split("e")[1]);
}

/** The right record of an exercise: the error, the number rounded to its place, and the exponent of that place. */
export function expectedRecord(exercise: Exercise): { error: number; value: number; digits: 1 | 2; place: number } {
  const error = Number(exercise.error);
  const digits = errorDigits(error);
  const rounded = Number(error.toPrecision(digits));
  const place = exponentOf(rounded) - (digits - 1);
  const value = Number(exercise.value);
  const roundedValue = place < 0 ? Number(value.toFixed(-place)) : Math.round(value / 10 ** place) * 10 ** place;
  return { error: rounded, value: roundedValue, digits, place };
}

/** The relative error of the right record, %. */
export function expectedEpsilon(exercise: Exercise): number {
  const record = expectedRecord(exercise);
  return (record.error / record.value) * 100;
}

export type Rule = "error" | "value" | "unit" | "eps";
export type Why =
  | "errorNumber"
  | "errorRaw"
  | "errorMany"
  | "errorFew"
  | "errorWrong"
  | "valueNumber"
  | "valueMany"
  | "valueFew"
  | "valueWrong"
  | "power"
  | "unit"
  | "eps";
export type Verdict = { rule: Rule; why: Why | null };

const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));

/** The factor 10^k typed by the student: empty is 1; anything but a whole number from -9 to 9 is null. */
function powerOf(text: string): number | null {
  if (text.trim() === "") return 0;
  const k = parseNumber(text.replace("−", "-"));
  return k !== null && Number.isInteger(k) && Math.abs(k) <= 9 ? k : null;
}

/**
Checks an answer: the error first (one significant digit, two after a one), then the number (rounded to the place of the
last digit of the error and written with the same number of decimals), then the unit, then the relative error if it was
written. A missing number is reported for the number or the error only; the unit and ε are looked at when typed.
*/
export function checkAnswer(exercise: Exercise, answer: Answer): { verdicts: Verdict[]; correct: boolean } {
  const record = expectedRecord(exercise);
  const verdicts: Verdict[] = [];
  const k = powerOf(answer.power);
  const error = parseNumber(answer.error);
  const value = parseNumber(answer.value);

  if (k === null) {
    verdicts.push({ rule: "error", why: "power" });
  } else if (error === null || error <= 0) {
    verdicts.push({ rule: "error", why: "errorNumber" });
  } else {
    const written = error * 10 ** k;
    const digits = sigDigitsOf(answer.error);
    if (close(written, record.error)) verdicts.push({ rule: "error", why: null });
    else if (close(written, Number(exercise.error))) verdicts.push({ rule: "error", why: "errorRaw" });
    else if (digits > record.digits) verdicts.push({ rule: "error", why: "errorMany" });
    else if (digits < record.digits) verdicts.push({ rule: "error", why: "errorFew" });
    else verdicts.push({ rule: "error", why: "errorWrong" });
  }

  if (k === null || value === null || error === null) {
    verdicts.push({ rule: "value", why: "valueNumber" });
  } else {
    const written = value * 10 ** k;
    const have = decimalsOf(answer.value);
    const want = decimalsOf(answer.error);
    if (have > want) verdicts.push({ rule: "value", why: "valueMany" });
    else if (have < want) verdicts.push({ rule: "value", why: "valueFew" });
    else if (!close(written, record.value)) verdicts.push({ rule: "value", why: "valueWrong" });
    else verdicts.push({ rule: "value", why: null });
  }

  verdicts.push({ rule: "unit", why: answer.unit === exercise.unit ? null : "unit" });

  if (answer.eps.trim() !== "") {
    const eps = parseNumber(answer.eps);
    const want = expectedEpsilon(exercise);
    // The relative error is rounded like any error: to one or two significant digits.
    const fits = eps !== null && [1, 2].some((digits) => close(eps, Number(want.toPrecision(digits))));
    verdicts.push({ rule: "eps", why: fits ? null : "eps" });
  }

  return { verdicts, correct: verdicts.every((verdict) => verdict.why === null) };
}
