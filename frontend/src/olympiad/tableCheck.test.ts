/*
This file tests the checks of the student's table in the topic § 2.1: the rules of a good table (headings, units,
the same precision of 0.5 mm, at least three readings, readings that fit the box, the right mean and instrument
error), the warning "!" for a reading that does not fit the box, the random and total errors, the rounding of a
result, the volume check and the review of the result after it.
Edit this file when tableCheck.ts changes. Copy a test pattern here when another olympiad topic checks a table.
*/

import { describe, expect, it } from "vitest";
import { checkTable, checkVolume, formatWithError, processColumn, reviewResult, studentT, type Column } from "./tableCheck";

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

  it("warns about a reading that cannot be a size of this box and says whether it is too small or too large (#44)", () => {
    expect(checkTable(edit(good(), 0, { values: ["61,5", "52,0", "51,5"] })).warnings).toContainEqual({ rule: "readings", column: 1, value: "61,5", side: "high" });
    // Millimetres typed into a column of centimetres.
    const wrongUnit = edit(good(), 2, { unit: "cm", values: ["15,00", "14,50", "15,00"] });
    expect(checkTable(wrongUnit).warnings).toContainEqual({ rule: "readings", column: 3, value: "15,00", side: "high" });
  });

  it("only warns («!») about such a reading: the table is still accepted (#45)", () => {
    // Report #44: 5.00 cm, while the box is longer than 51 mm everywhere.
    const columns = edit(good(), 0, { unit: "cm", values: ["5,15", "5,00", "5,00"], mean: "5,05", instrument: "0,05" });
    const check = checkTable(columns);
    expect(check.ok).toBe(true);
    expect(check.problems).toEqual([]);
    // The same reading twice is told once.
    expect(check.warnings).toEqual([{ rule: "readings", column: 1, value: "5,00", side: "low" }]);
    expect(check.passed).not.toContain("readings");
    expect(checkVolume(columns, String((5.05 * 3.65 * 1.48333).toFixed(2)), "cm3").ok).toBe(true);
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

describe("reviewResult (#45)", () => {
  // The table of report #45 with the right means: V = (26.8 ± 3.0) cm³, the real 28.2 cm³ is inside, every mean within its error.
  function danyaTable(): Column[] {
    return [
      { name: "l", unit: "cm", values: ["5.15", "5.10", "5.10"], mean: "5.12", instrument: "0.05" },
      { name: "w", unit: "cm", values: ["3.60", "3.50", "3.60"], mean: "3.57", instrument: "0.05" },
      { name: "h", unit: "cm", values: ["1.50", "1.40", "1.50"], mean: "1.47", instrument: "0.05" },
    ];
  }

  it("says nothing before the table is right", () => {
    expect(reviewResult(edit(good(), 0, { unit: "" }))).toEqual([]);
  });

  it("names the readings that do not fit the box", () => {
    const columns = edit(good(), 0, { unit: "cm", values: ["5,15", "5,00", "5,00"], mean: "5,05", instrument: "0,05" });
    expect(reviewResult(columns)).toContainEqual({ kind: "reading", column: 1, value: "5,00", side: "low" });
  });

  it("names the size whose mean misses the real size by more than its error, and which way", () => {
    const review = reviewResult(edit(good(), 2, { values: ["14,0", "14,0", "14,0"], mean: "14,0" }));
    expect(review).toContainEqual({ kind: "mean", column: 3, side: "low" });
    expect(review.some((finding) => finding.kind === "mean" && finding.column !== 3)).toBe(false);
  });

  it("names the columns where the random error is larger than the ruler's", () => {
    const review = reviewResult(danyaTable());
    for (const column of [1, 2, 3]) {
      expect(review).toContainEqual(expect.objectContaining({ kind: "spread", column, unit: "cm" }));
    }
  });

  it("names the size that adds the most to the volume error", () => {
    const largest = reviewResult(good()).find((finding) => finding.kind === "largest");
    // The height is the smallest size, so its 0.5 mm weighs the most.
    expect(largest).toMatchObject({ kind: "largest", column: 3 });
    if (largest?.kind === "largest") expect(largest.part).toBeLessThan(largest.total + 1e-9);
  });

  it("says when every mean alone is within its error but the volume together is not", () => {
    const columns: Column[] = [
      { name: "a", unit: "mm", values: ["51,0", "51,5", "51,0"], mean: "51,2", instrument: "0,5" },
      { name: "b", unit: "mm", values: ["35,5", "36,0", "35,5"], mean: "35,7", instrument: "0,5" },
      { name: "c", unit: "mm", values: ["14,5", "14,5", "14,5"], mean: "14,5", instrument: "0,5" },
    ];
    const review = reviewResult(columns);
    expect(review.some((finding) => finding.kind === "mean")).toBe(false);
    expect(review).toContainEqual({ kind: "together" });
  });

  it("says the result is good when nothing is wrong", () => {
    expect(reviewResult(good())).toContainEqual({ kind: "good" });
    expect(reviewResult(danyaTable())).toContainEqual({ kind: "good" });
    expect(reviewResult(edit(good(), 2, { values: ["14,0", "14,0", "14,0"], mean: "14,0" }))).not.toContainEqual({ kind: "good" });
  });
});
