/*
This file checks the data processing: averages, straight-line fits, g from the slope, and number parsing.
Edit this file when analysis.ts changes.
Copy a test pattern here when you add another statistic.
*/

import { digitsFor, fmt, gFromSlope, linearFit, mean, originFit, parseNumber, sampleStd, standardError, withError } from "./analysis";

describe("statistics", () => {
  it("computes mean, sample spread, and standard error", () => {
    const values = [2, 4, 4, 4, 5, 5, 7, 9];
    expect(mean(values)).toBe(5);
    expect(sampleStd(values)).toBeCloseTo(2.13809, 5);
    expect(standardError(values)).toBeCloseTo(2.13809 / Math.sqrt(8), 5);
    expect(sampleStd([1])).toBeNaN();
  });
});

describe("straight-line fits", () => {
  it("recovers an exact line", () => {
    const fit = linearFit([0.2, 0.4, 0.6, 0.8], [0.9, 1.7, 2.5, 3.3]);
    expect(fit).not.toBeNull();
    expect(fit!.k).toBeCloseTo(4, 10);
    expect(fit!.b).toBeCloseTo(0.1, 10);
    expect(fit!.sk).toBeCloseTo(0, 10);
    expect(fit!.r2).toBeCloseTo(1, 10);
  });

  it("matches the textbook standard errors", () => {
    // y = 2x + 1 with residuals +0.1, −0.1, −0.1, +0.1 at x = 1..4
    const fit = linearFit([1, 2, 3, 4], [3.1, 4.9, 6.9, 9.1])!;
    expect(fit.k).toBeCloseTo(2, 10);
    expect(fit.b).toBeCloseTo(1, 10);
    // s² = 0.04 / 2, Sxx = 5
    expect(fit.sk).toBeCloseTo(Math.sqrt(0.02 / 5), 10);
    expect(fit.sb).toBeCloseTo(Math.sqrt(0.02 * (1 / 4 + 6.25 / 5)), 10);
  });

  it("needs at least three points with different x", () => {
    expect(linearFit([1, 2], [1, 2])).toBeNull();
    expect(linearFit([1, 1, 1], [1, 2, 3])).toBeNull();
  });

  it("fits through the origin", () => {
    const fit = originFit([1, 2, 3], [2, 4, 6])!;
    expect(fit.k).toBeCloseTo(2, 12);
    expect(fit.b).toBe(0);
  });

  it("turns the T²(L) slope into g", () => {
    const k = (4 * Math.PI * Math.PI) / 9.81;
    const { g, sg } = gFromSlope(k, k * 0.01);
    expect(g).toBeCloseTo(9.81, 10);
    expect(sg).toBeCloseTo(0.0981, 10);
  });
});

describe("numbers typed by people", () => {
  it("accepts a decimal comma or point", () => {
    expect(parseNumber("81,2")).toBe(81.2);
    expect(parseNumber(" 81.25 ")).toBe(81.25);
    expect(parseNumber("10")).toBe(10);
  });

  it("rejects text", () => {
    expect(parseNumber("")).toBeNaN();
    expect(parseNumber("8a")).toBeNaN();
    expect(parseNumber("1,2,3")).toBeNaN();
  });

  it("formats with a decimal comma and sensible digits", () => {
    expect(fmt(9.8123, 2)).toBe("9,81");
    expect(fmt(NaN)).toBe("—");
    expect(digitsFor(0.063)).toBe(2);
    expect(digitsFor(0.0042)).toBe(3);
    expect(digitsFor(0.013)).toBe(3);
    expect(digitsFor(2.4)).toBe(0);
    expect(withError(9.7934, 0.063)).toBe("9,79 ± 0,06");
  });
});
