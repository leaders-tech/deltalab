/*
This file tests the checks of the student's table in the topic § 2.1: the rules of a good table (headings, units,
the same precision of 0.5 mm, at least three readings, readings that fit the box, the right mean and instrument
error), the random and total errors, the rounding of a result and the volume check.
Edit this file when tableCheck.ts changes. Copy a test pattern here when another olympiad topic checks a table.
*/

import { describe, expect, it } from "vitest";
import { checkTable, checkVolume, formatWithError, processColumn, studentT, type Column } from "./tableCheck";

function good(): Column[] {
  return [
    { name: "a", unit: "mm", values: ["51,5", "52,0", "51,5"], mean: "51,7", instrument: "0,5" },
    { name: "b", unit: "mm", values: ["36,0", "37,0", "36,5"], mean: "36,5", instrument: "0,5" },
    { name: "c", unit: "mm", values: ["15,0", "14,5", "15,0"], mean: "14,8", instrument: "0,5" },
  ];
}

function edit(columns: Column[], index: number, patch: Partial<Column>): Column[] {
  return columns.map((column, i) => (i === index ? { ...column, ...patch } : column));
}

describe("checkTable", () => {
  it("passes a table made by the rules", () => {
    const check = checkTable(good());
    expect(check.ok).toBe(true);
    expect(check.problems).toEqual([]);
    expect(check.passed.sort()).toEqual(["count", "names", "precision", "processing", "readings", "units"]);
  });

  it("wants a heading and a unit in every column", () => {
    expect(checkTable(edit(good(), 1, { name: " " })).problems).toContainEqual({ rule: "names", column: 2 });
    expect(checkTable(edit(good(), 2, { unit: "" })).problems).toContainEqual({ rule: "units", column: 3 });
  });

  it("wants at least three readings in every column", () => {
    expect(checkTable(edit(good(), 0, { values: ["51,5", "", "51,5"] })).problems).toContainEqual({ rule: "count", column: 1 });
    expect(checkTable(edit(good(), 0, { values: ["51,5", "52,0"] })).problems).toContainEqual({ rule: "count", column: 1 });
  });

  it("wants every reading to half of the division (0.5 mm) with the same number of digits", () => {
    expect(checkTable(edit(good(), 0, { values: ["52", "52,0", "51,5"] })).problems).toContainEqual({ rule: "precision", column: 1, value: "52" });
    expect(checkTable(edit(good(), 0, { values: ["51,3", "52,0", "51,5"] })).problems).toContainEqual({ rule: "precision", column: 1, value: "51,3" });
    expect(checkTable(edit(good(), 0, { values: ["51,50", "52,0", "51,5"] })).problems).toContainEqual({ rule: "precision", column: 1, value: "51,50" });
  });

  it("accepts centimetres with two digits after the comma and a point instead of the comma", () => {
    const columns = edit(good(), 0, { unit: "cm", values: ["5.15", "5,20", "5,15"], mean: "5,17", instrument: "0,05" });
    expect(checkTable(columns).ok).toBe(true);
    expect(checkTable(edit(columns, 0, { values: ["5,2", "5,20", "5,15"] })).problems[0]).toEqual({ rule: "precision", column: 1, value: "5,2" });
  });

  it("finds a reading that cannot be a size of this box", () => {
    expect(checkTable(edit(good(), 0, { values: ["61,5", "52,0", "51,5"] })).problems).toContainEqual({ rule: "readings", column: 1, value: "61,5" });
    // Millimetres typed into a column of centimetres.
    const wrongUnit = edit(good(), 2, { unit: "cm", values: ["15,00", "14,50", "15,00"] });
    expect(checkTable(wrongUnit).problems).toContainEqual({ rule: "readings", column: 3, value: "15,00" });
  });

  it("passes nothing about the readings while the table is empty or half filled (#36)", () => {
    const empty: Column[] = [0, 1, 2].map(() => ({ name: "", unit: "", values: ["", "", ""], mean: "", instrument: "" }));
    const check = checkTable(empty);
    expect(check.ok).toBe(false);
    expect(check.passed).toEqual([]);
    const half = edit(good(), 1, { values: ["36,0", "", ""] });
    expect(checkTable(half).passed).not.toContain("precision");
    expect(checkTable(half).passed).not.toContain("readings");
    // A wrong reading is still shown at once, even when other cells are empty.
    expect(checkTable(edit(half, 0, { values: ["52", "", ""] })).problems).toContainEqual({ rule: "precision", column: 1, value: "52" });
    // Readings that are not to 0.5 mm are not called "like the box".
    expect(checkTable(edit(good(), 0, { values: ["52", "52", "52"] })).passed).not.toContain("readings");
  });

  it("checks the mean and the instrument error typed by the student", () => {
    expect(checkTable(edit(good(), 0, { mean: "51,5" })).problems).toContainEqual({ rule: "processing", column: 1, what: "mean" });
    expect(checkTable(edit(good(), 0, { mean: "51,67" })).ok).toBe(true);
    expect(checkTable(edit(good(), 1, { instrument: "1,0" })).problems).toContainEqual({ rule: "processing", column: 2, what: "instrument" });
  });
});

describe("processing", () => {
  it("uses Student's coefficient for 95 %", () => {
    expect(studentT(3)).toBe(4.3);
    expect(studentT(10)).toBe(2.26);
  });

  it("counts the mean, the random error and the total error in the column unit", () => {
    const result = processColumn(good()[1])!;
    expect(result.mean).toBeCloseTo(36.5, 9);
    expect(result.instrument).toBe(0.5);
    // s = sqrt(0.5 / (3·2)) = 0.2887; Δсл = 4.3·s
    expect(result.random).toBeCloseTo(4.3 * Math.sqrt(0.5 / 6), 9);
    expect(result.full).toBeCloseTo(Math.hypot(0.5, result.random), 9);
  });

  it("gives the half division as the total error when all readings are the same", () => {
    const result = processColumn({ name: "a", unit: "mm", values: ["51,5", "51,5", "51,5"], mean: "", instrument: "" })!;
    expect(result.random).toBe(0);
    expect(result.full).toBe(0.5);
  });

  it("rounds a result by its error", () => {
    expect(formatWithError(27.973, 1.998)).toEqual({ value: "28,0", error: "2,0" });
    expect(formatWithError(27.973, 0.874)).toEqual({ value: "28,0", error: "0,9" });
    expect(formatWithError(28_220, 886)).toEqual({ value: "28200", error: "900" });
  });
});

describe("checkVolume", () => {
  it("accepts the product of the means and says whether the true volume is inside the error", () => {
    const result = checkVolume(good(), "28,0", "cm3");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.volume).toBeCloseTo((((51.5 + 52 + 51.5) / 3) * 36.5 * (15 + 14.5 + 15)) / 3 / 1000, 9);
    expect(result.error).toBeGreaterThan(1.5);
    expect(result.error).toBeLessThan(2.5);
    expect(result.withinTruth).toBe(true);
    expect(checkVolume(good(), "27973", "mm3").ok).toBe(true);
  });

  it("says when the true volume is outside the student's interval", () => {
    const columns: Column[] = [
      { name: "a", unit: "mm", values: ["50,5", "50,5", "50,5"], mean: "50,5", instrument: "0,5" },
      { name: "b", unit: "mm", values: ["35,0", "35,0", "35,0"], mean: "35,0", instrument: "0,5" },
      { name: "c", unit: "mm", values: ["14,0", "14,0", "14,0"], mean: "14,0", instrument: "0,5" },
    ];
    const result = checkVolume(columns, "24,7", "cm3");
    expect(result).toMatchObject({ ok: true, withinTruth: false });
  });

  it("refuses a volume that is not the product of the means, or when the table has mistakes", () => {
    expect(checkVolume(good(), "30", "cm3")).toEqual({ ok: false, reason: "product" });
    expect(checkVolume(good(), "28,0", "mm3")).toEqual({ ok: false, reason: "product" });
    expect(checkVolume(good(), "много", "cm3")).toEqual({ ok: false, reason: "number" });
    expect(checkVolume(edit(good(), 0, { unit: "" }), "28,0", "cm3")).toEqual({ ok: false, reason: "table" });
  });
});
