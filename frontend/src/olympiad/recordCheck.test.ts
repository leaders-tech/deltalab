/*
This file tests the rules of the topic § 2.3: the rounding of the error and of the number, every exercise has a record
that is accepted (also in the form with a common factor 10^k), and each typical mistake is named by its own message.
Edit this file when recordCheck.ts changes.
Copy a test pattern here when another olympiad topic has rules with typical mistakes.
*/

import { describe, expect, it } from "vitest";
import { checkAnswer, decimalsOf, emptyAnswer, errorDigits, EXERCISES, expectedEpsilon, expectedRecord, parseNumber, sigDigitsOf, UNITS } from "./recordCheck";

const exercise = (id: number) => EXERCISES.find((item) => item.id === id)!;
const answer = (value: string, error: string, unit: string, power = "", eps = "") => ({ ...emptyAnswer(), value, error, unit, power, eps });
const whys = (id: number, given: ReturnType<typeof answer>) => checkAnswer(exercise(id), given).verdicts.map((verdict) => verdict.why);

describe("reading what the student typed", () => {
  it("takes a comma or a point and refuses anything else", () => {
    expect(parseNumber("87,4")).toBe(87.4);
    expect(parseNumber(" 0.015 ")).toBe(0.015);
    expect(parseNumber("12 000")).toBe(12000);
    expect(parseNumber("")).toBeNull();
    expect(parseNumber("3 ± 1")).toBeNull();
    expect(parseNumber("1e3")).toBeNull();
  });

  it("counts decimals and significant digits", () => {
    expect(decimalsOf("0,20")).toBe(2);
    expect(decimalsOf("180")).toBe(0);
    expect(sigDigitsOf("0,015")).toBe(2);
    expect(sigDigitsOf("0,20")).toBe(2);
    expect(sigDigitsOf("200")).toBe(1);
    expect(sigDigitsOf("180")).toBe(2);
    expect(sigDigitsOf("2,718")).toBe(4);
  });
});

describe("the rules of the record", () => {
  it("keeps one significant digit of the error, two when it begins with a one", () => {
    expect(errorDigits(2.718)).toBe(1);
    expect(errorDigits(0.01512)).toBe(2);
    expect(errorDigits(180)).toBe(2);
    expect(errorDigits(0.0421)).toBe(1);
    expect(errorDigits(0.19)).toBe(2);
  });

  it("rounds the number to the place of the last digit of the error", () => {
    const records = EXERCISES.map((item) => expectedRecord(item));
    expect(records.map((record) => record.error)).toEqual([3, 0.015, 180, 0.04, 0.06, 0.8]);
    expect(records.map((record) => record.value)).toEqual([87, 0.842, 7380, 15.04, 2.72, 23.6]);
    expect(records.map((record) => record.place)).toEqual([0, -3, 1, -2, -2, -1]);
  });

  it("has no exercise where the rounding sits on a knife edge", () => {
    for (const item of EXERCISES) {
      const record = expectedRecord(item);
      const unit = 10 ** record.place;
      const fraction = Math.abs((Number(item.value) / unit) % 1);
      expect(Math.abs(fraction - 0.5)).toBeGreaterThan(0.01);
      expect(UNITS).toContain(item.unit);
    }
  });

  it("gives the relative error of the record, in per cent", () => {
    expect(expectedEpsilon(exercise(1))).toBeCloseTo((3 / 87) * 100, 9);
    expect(expectedEpsilon(exercise(3))).toBeCloseTo((180 / 7380) * 100, 9);
  });
});

describe("checking an answer", () => {
  it("accepts the right record of every exercise", () => {
    const right = [
      answer("87", "3", "cm3"),
      answer("0,842", "0,015", "m"),
      answer("7380", "180", "Hz"),
      answer("15,04", "0,04", "g"),
      answer("2,72", "0,06", "gcm3"),
      answer("23,6", "0,8", "s"),
    ];
    right.forEach((given, i) => expect(checkAnswer(EXERCISES[i], given).correct).toBe(true));
  });

  it("accepts a common factor 10^k for the number and the error together", () => {
    expect(checkAnswer(exercise(3), answer("7,38", "0,18", "Hz", "3")).correct).toBe(true);
    expect(checkAnswer(exercise(3), answer("738", "18", "Hz", "1")).correct).toBe(true);
    expect(whys(3, answer("7,38", "0,18", "Hz", "2"))).toEqual(["errorWrong", "valueWrong", null]);
    expect(whys(3, answer("7,38", "0,18", "Hz", "x"))[0]).toBe("power");
  });

  it("names the mistakes in the error", () => {
    expect(whys(1, answer("87", "2,718", "cm3"))[0]).toBe("errorRaw");
    expect(whys(1, answer("87", "2,7", "cm3"))[0]).toBe("errorMany");
    expect(whys(1, answer("87", "2", "cm3"))[0]).toBe("errorWrong");
    expect(whys(2, answer("0,842", "0,02", "m"))[0]).toBe("errorFew");
    expect(whys(2, answer("0,842", "0,016", "m"))[0]).toBe("errorWrong");
    expect(whys(1, answer("87", "", "cm3"))[0]).toBe("errorNumber");
    expect(whys(1, answer("87", "abc", "cm3"))[0]).toBe("errorNumber");
  });

  it("names the mistakes in the number: too many digits, too few, rounded wrong", () => {
    expect(whys(4, answer("15,0368", "0,04", "g"))[1]).toBe("valueMany");
    expect(whys(4, answer("15,040", "0,04", "g"))[1]).toBe("valueMany");
    expect(whys(4, answer("15,0", "0,04", "g"))[1]).toBe("valueFew");
    expect(whys(4, answer("15,05", "0,04", "g"))[1]).toBe("valueWrong");
    expect(whys(4, answer("", "0,04", "g"))[1]).toBe("valueNumber");
    // The number is checked against the right error, even when the error was written wrong.
    expect(whys(5, answer("2,7", "0,1", "gcm3"))).toEqual(["errorWrong", "valueWrong", null]);
  });

  it("checks the unit and, when it is written, the relative error", () => {
    expect(whys(6, answer("23,6", "0,8", "ms"))[2]).toBe("unit");
    expect(whys(6, answer("23,6", "0,8", ""))[2]).toBe("unit");
    expect(checkAnswer(exercise(6), answer("23,6", "0,8", "s", "", "3,4")).correct).toBe(true);
    expect(checkAnswer(exercise(6), answer("23,6", "0,8", "s", "", "3")).correct).toBe(true);
    expect(whys(6, answer("23,6", "0,8", "s", "", "34"))[3]).toBe("eps");
    expect(checkAnswer(exercise(6), answer("23,6", "0,8", "s", "", "")).verdicts).toHaveLength(3);
  });
});
