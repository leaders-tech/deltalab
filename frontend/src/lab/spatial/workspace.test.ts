/* Tests blank v2 work and faithful legacy import. Edit when the saved shape changes; copy for a new workspace. */
import { describe, expect, it } from "vitest";
import { importWorkspace, legacyGraph } from "./workspace";

describe("spatial workspace", () => {
  it("starts new projects with an empty table and graph", () => {
    const s = importWorkspace({ v: 2 });
    expect(s.columns).toEqual([]);
    expect(s.rows).toEqual([]);
    expect(s.graph.points).toEqual([]);
  });
  it("keeps the raw measurements and writes the table and points like the old journal", () => {
    const measurements = [
      { id: "a", L_cm: 25.123456, N: 10, t: 10.123456, angle: 2, bob: "steel30", at: "" },
      { id: "b", L_cm: 25.123456, N: 10, t: 10.345678, angle: null, bob: "steel30", at: "" },
    ];
    const s = importWorkspace({ v: 1, measurements, graph: { kind: "T", bob: "all" }, conclusion: "My conclusion" });
    expect(s.rows).toHaveLength(2);
    expect(s.measurements).toEqual(measurements);
    expect(s.rows[0]).toMatchObject({ length: "25,1", angle: "2", count: "10", time: "10,12", period: "1,012", period2: "1,025" });
    expect(s.rows[1].angle).toBe("");
    expect(s.graph.points[0].x).toBe("0,251");
    expect(s.conclusion.text).toBe("My conclusion");
    expect(legacyGraph(s, "T2", "all").points[0].y).toBe("1,025");
  });
});

it("retains manual points and exact fit when the imported graph is switched", () => {
  const measurements = [25, 50, 75].map((L_cm, i) => ({
    id: String(i),
    L_cm,
    N: 10,
    t: 10 * Math.sqrt(2 * (L_cm / 100) + 0.5),
    angle: null,
    bob: "steel30",
    at: "",
  }));
  const state = importWorkspace({ v: 1, measurements, graph: { kind: "T", bob: "all", throughOrigin: false } });
  expect(state.graph.y).toBe("period");
  expect(state.graph.legacyFit?.k).toBeCloseTo(2);
  expect(state.graph.legacyFit?.b).toBeCloseTo(0.5);
  state.graph.points.push({ x: "0.3", y: "1.2" });
  const changed = legacyGraph(state, "T2", "wood30");
  expect(changed.y).toBe("period2");
  expect(changed.points.at(-1)).toEqual({ x: "0.3", y: "1.2" });
  expect(legacyGraph({ ...state, graph: changed }, "T", "all").points.at(-1)).toEqual({ x: "0.3", y: "1.2" });
});

it("keeps a full imported project below the backend size limit", () => {
  const measurements = Array.from({ length: 500 }, (_, i) => ({
    id: String(i).padStart(40, "a"),
    L_cm: 25.123456789,
    N: 100,
    t: 123.123456789,
    angle: 2,
    bob: "steel30",
    at: "2026-11-30T12:00:00.000Z",
  }));
  const state = importWorkspace({ v: 1, measurements, setup: { stand: true }, conclusion: "я".repeat(20000) });
  expect(new TextEncoder().encode(JSON.stringify(state)).length).toBeLessThan(256 * 1024);
  expect((state.stage as { setup: { stand: boolean } }).setup.stand).toBe(true);
  expect(state.measurements).toEqual(measurements);
});

it("leaves the graph scale to the student and keeps the scale of graphs saved with X/Y maximum", () => {
  expect(importWorkspace({ v: 2 }).graph).toMatchObject({ xcell: "", ycell: "" });
  expect(importWorkspace({ v: 1, measurements: [{ id: "a", L_cm: 50, N: 10, t: 14, angle: null, bob: "steel30", at: "" }] }).graph).toMatchObject({
    xcell: "",
    ycell: "",
  });
  const old = importWorkspace({ v: 2, graph: { xmax: "1.1", ymax: "5", points: [] } });
  expect(old.graph).toMatchObject({ xcell: "0.11", ycell: "1" });
  expect(old.graph).not.toHaveProperty("xmax");
});
