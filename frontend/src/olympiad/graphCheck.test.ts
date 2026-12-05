/*
This file tests the checks of the topic § 2.2: Table 2 (enough readings, the volume row written by the student, the same
precision to 0,5 mm, a warning for a volume or a reading that does not fit the water really poured), the axes (labels, V along the horizontal, round start, all points on the sheet,
no scale that is too small), the hand-drawn line (whole range, smooth, close to the points) and the shape of the vase
rebuilt from the line and from the table.
Edit this file when graphCheck.ts changes.
Copy a test pattern here when another olympiad topic checks a graph.
*/

import { describe, expect, it } from "vitest";
import {
  bestScale,
  checkGraph,
  checkReadings,
  emptyAxis,
  fromPaper,
  lineFlaws,
  ORIGIN_X,
  ORIGIN_Y,
  paperToData,
  pointOnPaper,
  profileDeviation,
  profileFromLine,
  profileFromTable,
  smoothStroke,
  tablePoints,
  toPaper,
  trueRadiusAt,
  volumeOf,
  idealPours,
  idealVolumes,
  type Axis,
  type LinePoint,
} from "./graphCheck";
import { MAX_PORTIONS, PORTION_ML, readingAt, trueReading, volumeBelow, BOTTOM, RULER_ZERO } from "./vase";

/** What a careful student writes: the level rounded to 0,5 mm, one decimal, a comma. */
function readings(count = MAX_PORTIONS): string[] {
  return Array.from({ length: count }, (_, i) => (Math.round(trueReading(i + 1) * 2) / 2).toFixed(1).replace(".", ","));
}

const X_GOOD: Axis = { quantity: "V", start: "0", scale: "0.5" };
const Y_GOOD: Axis = { quantity: "h", start: "10", scale: "10" };

/** The real curve h(V) from the model: the line a perfect hand would draw. */
function trueLine(from = 0.3, to = 8.1): LinePoint[] {
  const line: LinePoint[] = [];
  for (let V = from; V <= to + 1e-9; V += 0.05) {
    const ml = V * 100;
    // h(V) from the model: the level for this volume, read on the ruler.
    let low = 0;
    let high = 200;
    for (let k = 0; k < 60; k += 1) {
      const middle = (low + high) / 2;
      if (volumeBelow(middle) < ml * 1000) low = middle;
      else high = middle;
    }
    line.push([V, low + BOTTOM - RULER_ZERO]);
  }
  return line;
}

describe("Table 2", () => {
  it("needs at least eight readings in a row", () => {
    expect(checkReadings([]).problems[0].rule).toBe("count");
    expect(checkReadings(readings(7)).problems[0].rule).toBe("count");
    const gap = readings(10);
    gap[4] = "";
    expect(checkReadings(gap).problems[0].rule).toBe("count");
    const good = checkReadings(readings(8));
    expect(good.ok).toBe(true);
    expect(good.passed).toEqual(["count", "volumes", "precision", "readings"]);
  });

  it("wants every reading to 0,5 mm with one decimal, as in § 2.1", () => {
    const rough = readings(10);
    rough[2] = "27,3";
    expect(checkReadings(rough).problems[0]).toEqual({ rule: "precision", n: 3, value: "27,3" });
    const whole = readings(10);
    whole[0] = String(Math.round(trueReading(1)));
    expect(checkReadings(whole).problems[0]).toMatchObject({ rule: "precision", n: 1 });
    const point = readings(10).map((value) => value.replace(",", "."));
    expect(checkReadings(point).ok).toBe(true);
  });

  it("warns about a reading that does not fit the vase but still accepts the table", () => {
    const off = readings(10);
    off[5] = (Math.round(trueReading(6)) + 4).toFixed(1).replace(".", ",");
    const check = checkReadings(off);
    expect(check.ok).toBe(true);
    expect(check.warnings).toEqual([{ rule: "readings", row: "h", n: 6, value: off[5], side: "high" }]);
    expect(check.passed).not.toContain("readings");
  });

  it("checks the levels against the water really poured, not against 40 ml portions (#49)", () => {
    // Uneven portions: 38, 41, 40, … ml, the student wrote what the cylinder showed.
    const pours: number[] = [];
    let total = 0;
    for (let i = 0; i < 10; i += 1) pours.push((total += i % 3 === 0 ? 38 : i % 3 === 1 ? 41 : 40));
    const volumes = pours.map((ml) => (ml / 100).toFixed(2).replace(".", ","));
    const levels = pours.map((ml) => (Math.round(readingAt(ml) * 2) / 2).toFixed(1).replace(".", ","));
    const check = checkReadings(levels, volumes, pours);
    expect(check.ok).toBe(true);
    expect(check.warnings).toEqual([]);
    expect(check.passed).toEqual(["count", "volumes", "precision", "readings"]);
    expect(tablePoints(levels, volumes)[1]).toEqual({ n: 2, V: 0.79, h: parseFloat(levels[1].replace(",", ".")) });
  });

  it("wants the volume row filled with numbers that grow, and warns when it does not fit the water poured", () => {
    const pours = idealPours(10);
    const volumes = idealVolumes(10);
    const levels = readings(10);
    const missing = [...volumes];
    missing[3] = "";
    expect(checkReadings(levels, missing, pours).problems[0].rule).toBe("count");
    const notGrowing = [...volumes];
    notGrowing[4] = "0,40";
    expect(checkReadings(levels, notGrowing, pours).problems[0]).toEqual({ rule: "volumes", n: 5, value: "0,40", row: "V" });
    // Millilitres written instead of 10² cm³: 40 instead of 0,40.
    const millilitres = pours.map(String);
    const check = checkReadings(levels, millilitres, pours);
    expect(check.ok).toBe(true);
    expect(check.warnings[0]).toEqual({ rule: "readings", row: "V", n: 1, value: "40", side: "high" });
    // Within half a division per portion and 1 ml the volume is fine.
    const close = [...volumes];
    close[9] = "4,04";
    expect(checkReadings(levels, close, pours).warnings).toEqual([]);
    close[9] = "4,08";
    expect(checkReadings(levels, close, pours).warnings).toEqual([{ rule: "readings", row: "V", n: 10, value: "4,08", side: "high" }]);
  });

  it("turns the readings into points: V in 10² cm³", () => {
    const points = tablePoints(["14,5", "", "abc", "27,0"]);
    expect(points).toEqual([
      { n: 1, V: 0.4, h: 14.5 },
      { n: 4, V: 1.6, h: 27 },
    ]);
    expect(volumeOf(20)).toBeCloseTo((20 * PORTION_ML) / 100, 9);
  });
});

describe("axes", () => {
  const points = tablePoints(readings());

  it("puts values on the paper and back", () => {
    const x = { quantity: "V" as const, start: 0, scale: 0.5 };
    const y = { quantity: "h" as const, start: 10, scale: 10 };
    expect(toPaper(x, "x", 0)).toBe(ORIGIN_X);
    expect(toPaper(x, "x", 1)).toBe(ORIGIN_X + 20);
    expect(toPaper(y, "y", 30)).toBe(ORIGIN_Y - 20);
    expect(fromPaper(y, "y", toPaper(y, "y", 57.5))).toBeCloseTo(57.5, 9);
    expect(paperToData(x, y, pointOnPaper(x, y, { V: 2.4, h: 61 }))).toEqual([2.4, 61]);
    // Swapped axes: the data stays V and h.
    const [a, b] = paperToData({ ...y, quantity: "h" }, { ...x, quantity: "V" }, pointOnPaper({ ...y }, { ...x }, { V: 2.4, h: 61 }));
    expect(a).toBeCloseTo(2.4, 9);
    expect(b).toBeCloseTo(61, 9);
  });

  it("finds the smallest cell value that still holds all points", () => {
    expect(bestScale([0.4, 8], 17)).toBe(0.5);
    expect(bestScale([14.5, 128.5], 12)).toBe(10);
    expect(bestScale([14.5, 51.5], 12)).toBe(5);
  });

  it("asks for labels, V along the horizontal axis and a round start", () => {
    expect(checkGraph(emptyAxis(), emptyAxis(), points, []).problems[0].rule).toBe("labels");
    expect(checkGraph({ ...X_GOOD, quantity: "h" }, { ...Y_GOOD, quantity: "V" }, points, []).problems[0].rule).toBe("order");
    expect(checkGraph(X_GOOD, { ...Y_GOOD, start: "7" }, points, []).problems).toContainEqual({ rule: "start", axis: "y" });
    expect(checkGraph({ ...X_GOOD, scale: "" }, Y_GOOD, points, []).problems).toContainEqual({ rule: "start", axis: "x" });
  });

  it("wants every point on the sheet: an axis from zero does not hold these heights", () => {
    expect(checkGraph(X_GOOD, { ...Y_GOOD, start: "0" }, points, []).problems).toContainEqual({ rule: "fit", axis: "y" });
  });

  it("wants the graph to take most of the sheet", () => {
    const check = checkGraph(X_GOOD, { ...Y_GOOD, start: "0", scale: "20" }, points, []);
    const fill = check.problems.find((problem) => problem.rule === "fill")!;
    expect(fill.axis).toBe("y");
    expect(fill.part).toBeLessThan(50);
    const good = checkGraph(X_GOOD, Y_GOOD, points, []);
    expect(good.passed).toEqual(["labels", "order", "start", "fit", "fill"]);
    expect(good.problems).toEqual([{ rule: "line", what: "none" }]);
  });
});

describe("the line", () => {
  const points = tablePoints(readings());

  it("accepts a smooth line along the points over the whole range", () => {
    const check = checkGraph(X_GOOD, Y_GOOD, points, trueLine());
    expect(check.problems).toEqual([]);
    expect(check.ok).toBe(true);
  });

  it("does not need the line to pass through every point", () => {
    // A line 1 mm (on paper) away from the points is still a good line.
    const shifted = trueLine().map(([V, h]): LinePoint => [V, h + 1]);
    expect(checkGraph(X_GOOD, Y_GOOD, points, shifted).ok).toBe(true);
  });

  it("finds a line that is too short, broken, going back or far from the points", () => {
    expect(checkGraph(X_GOOD, Y_GOOD, points, trueLine(0.3, 5)).problems).toContainEqual({ rule: "line", what: "short" });
    const zigzag = trueLine().map(([V, h], i): LinePoint => [V, h + (Math.floor(i / 4) % 2 ? 4 : -4)]);
    expect(checkGraph(X_GOOD, Y_GOOD, points, zigzag).problems.map((problem) => problem.rule)).toContain("smooth");
    const back: LinePoint[] = [...trueLine(0.3, 6), ...trueLine(4, 8.1)];
    expect(checkGraph(X_GOOD, Y_GOOD, points, back).problems).toContainEqual({ rule: "smooth", what: "back" });
    const far = trueLine().map(([V, h]): LinePoint => [V, h + 8]);
    expect(checkGraph(X_GOOD, Y_GOOD, points, far).problems).toContainEqual({ rule: "near" });
  });

  it("takes the shake of the hand away but keeps the shape", () => {
    const stroke: [number, number][] = Array.from({ length: 300 }, (_, i) => [20 + i * 0.5, 100 - i * 0.2 + (i % 2 ? 0.3 : -0.3)]);
    const smooth = smoothStroke(stroke);
    expect(lineFlaws(stroke).corners).toBeGreaterThanOrEqual(0);
    expect(lineFlaws(smooth)).toEqual({ corners: 0, backtrack: false });
    expect(smooth[0]).toEqual(stroke[0]);
    expect(smooth[smooth.length - 1]).toEqual(stroke[stroke.length - 1]);
  });
});

describe("the shape of the vase", () => {
  it("is rebuilt from a good line within a few per cent", () => {
    const profile = profileFromLine(trueLine());
    expect(profile.length).toBeGreaterThan(80);
    expect(profileDeviation(profile)!).toBeLessThan(2);
  });

  it("is rebuilt from neighbouring readings too, but less smoothly", () => {
    const profile = profileFromTable(tablePoints(readings()));
    expect(profile).toHaveLength(MAX_PORTIONS - 1);
    expect(profileDeviation(profile)!).toBeLessThan(8);
  });

  it("knows the real radius only inside the vase", () => {
    expect(trueRadiusAt(-20)).toBeNull();
    expect(trueRadiusAt(BOTTOM - RULER_ZERO)).toBeCloseTo(33, 9);
  });
});
