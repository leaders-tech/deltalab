/*
This file draws and edits the student's own graph in the v2 lab, like on graph paper: the student picks the quantity
on each axis and the value of one big cell (report #21: the scale is chosen by the student, not by the site);
until both scales are chosen the axes have no numbers. Points are placed by a click or typed in, and a line is drawn
through two chosen points.
Edit this file when graph controls or plotting change; reuse the static plot (ManualChartPlot) in reports.
*/
import { useId, useState } from "react";
import { parseNumber } from "../analysis";
import { BOBS, isBobId } from "../physics";
import { SERIES_HEX } from "../series";
import { DECIMAL, t, type Key } from "../../shared/i18n";
import { legacyGraph, unitLabel, type Field, type Workspace, type XY } from "./workspace";
import "./ManualChart.css";

const fields: Field[] = ["length", "angle", "count", "time", "period", "period2"];
const units: Record<Field, string> = { length: "m", angle: "°", count: "", time: "s", period: "s", period2: "s²" };
const label = (field: Field) => `${t(`v2.${field}` as Key)}${units[field] ? `, ${unitLabel(units[field])}` : ""}`;

// Graph paper: 10 big cells across and 5 up, each big cell split into 5 small ones.
export const CELLS_X = 10;
export const CELLS_Y = 5;
const LEFT = 60;
const RIGHT = 560;
const TOP = 30;
const BOTTOM = 280;
const CELL = (RIGHT - LEFT) / CELLS_X; // px, the same both ways: square cells

/** The value of one big cell, or null while the student has not chosen a valid one. */
export function cellValue(value: string): number | null {
  const n = parseNumber(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** A value read off the paper: rounded to a tenth of a cell, written with the site's decimal sign. */
export function readOff(value: number, cell: number): string {
  const unit = cell / 10;
  const digits = Math.max(0, Math.min(10, -Math.floor(Math.log10(unit) + 1e-9)));
  const rounded = Math.round(value / unit) * unit;
  return rounded.toFixed(digits).replace(".", DECIMAL);
}

/** A cell value as a tick label: 0,25 not 0.25000000001. */
export function tick(value: number): string {
  return String(Number(value.toPrecision(6))).replace(".", DECIMAL);
}
const finite = (p: XY) => Number.isFinite(parseNumber(p.x)) && Number.isFinite(parseNumber(p.y));
const color = (p: XY) => (p.series && isBobId(p.series) ? SERIES_HEX[p.series] : "#6147b8");

/** The exact same SVG is used on screen and in the downloadable report. */
export function ManualChartPlot({ state, onPlot }: { state: Workspace; onPlot?: (point: XY) => void }) {
  const g = state.graph,
    xcell = cellValue(g.xcell),
    ycell = cellValue(g.ycell),
    scaled = xcell !== null && ycell !== null,
    xmax = (xcell ?? 1) * CELLS_X,
    ymax = (ycell ?? 1) * CELLS_Y,
    clip = useId().replace(/:/g, "");
  const px = (x: number) => LEFT + (x / xmax) * (RIGHT - LEFT),
    py = (y: number) => BOTTOM - (y / ymax) * (BOTTOM - TOP);
  const visible = g.points.filter((p) => finite(p) && (!p.series || !g.legacyFilter || g.legacyFilter === "all" || p.series === g.legacyFilter));
  const anchors = g.anchors.filter(Boolean);
  let path = "";
  if (!scaled) path = "";
  else if (g.legacyFit && g.legacyKind && g.x === "length" && (g.y === "period" || g.y === "period2")) {
    const { k, b } = g.legacyFit;
    let drawing = false;
    const start = g.legacyKind === "T" && k > 0 ? Math.max(0, -b / k) : 0;
    const end = g.legacyKind === "T" && k < 0 ? Math.min(xmax, -b / k) : xmax;
    for (let i = 0; i <= 200 && start <= end; i++) {
      const x = start + ((end - start) * i) / 200,
        y2 = k * x + b;
      if (g.legacyKind === "T" && y2 < 0) {
        drawing = false;
        continue;
      }
      const y = g.legacyKind === "T" ? Math.sqrt(y2) : y2;
      if (!Number.isFinite(y)) {
        drawing = false;
        continue;
      }
      path += `${drawing ? "L" : "M"}${px(x)} ${py(y)} `;
      drawing = true;
    }
  } else if (anchors.length === 2 && anchors.every(finite)) {
    path = `M${px(parseNumber(anchors[0].x))} ${py(parseNumber(anchors[0].y))} L${px(parseNumber(anchors[1].x))} ${py(parseNumber(anchors[1].y))}`;
  }
  return (
    <svg
      className="v2-chart"
      viewBox="0 0 600 330"
      role="img"
      aria-label={t("v2.graph")}
      onClick={
        onPlot && scaled
          ? (e) => {
              const rect = e.currentTarget.getBoundingClientRect(),
                x = ((e.clientX - rect.left) / rect.width) * 600,
                y = ((e.clientY - rect.top) / rect.height) * 330;
              if (x >= LEFT && x <= RIGHT && y >= TOP && y <= BOTTOM)
                onPlot({ x: readOff(((x - LEFT) / (RIGHT - LEFT)) * xmax, xcell!), y: readOff(((BOTTOM - y) / (BOTTOM - TOP)) * ymax, ycell!) });
            }
          : undefined
      }
    >
      <defs>
        <clipPath id={clip}>
          <rect x={LEFT} y={TOP} width={RIGHT - LEFT} height={BOTTOM - TOP} />
        </clipPath>
        <marker id={`${clip}-arrow`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="#38464f" />
        </marker>
      </defs>
      <rect x={LEFT} y={TOP} width={RIGHT - LEFT} height={BOTTOM - TOP} fill="#fff" />
      {Array.from({ length: CELLS_X * 5 + 1 }, (_, i) => (
        <line key={`x${i}`} x1={LEFT + (i * CELL) / 5} y1={TOP} x2={LEFT + (i * CELL) / 5} y2={BOTTOM} stroke={i % 5 ? "#eef1f3" : "#d5dde2"} />
      ))}
      {Array.from({ length: CELLS_Y * 5 + 1 }, (_, i) => (
        <line key={`y${i}`} x1={LEFT} y1={BOTTOM - (i * CELL) / 5} x2={RIGHT} y2={BOTTOM - (i * CELL) / 5} stroke={i % 5 ? "#eef1f3" : "#d5dde2"} />
      ))}
      {xcell !== null &&
        Array.from({ length: CELLS_X + 1 }, (_, i) => (
          <text key={`tx${i}`} x={LEFT + i * CELL} y={BOTTOM + 17} textAnchor="middle" fontSize="11">
            {tick(xcell * i)}
          </text>
        ))}
      {ycell !== null &&
        Array.from({ length: CELLS_Y + 1 }, (_, i) => (
          <text key={`ty${i}`} x={LEFT - 8} y={BOTTOM - i * CELL + 4} textAnchor="end" fontSize="11">
            {tick(ycell * i)}
          </text>
        ))}
      <line x1={LEFT} y1={BOTTOM} x2={RIGHT + 18} y2={BOTTOM} stroke="#38464f" strokeWidth="1.4" markerEnd={`url(#${clip}-arrow)`} />
      <line x1={LEFT} y1={BOTTOM} x2={LEFT} y2={TOP - 14} stroke="#38464f" strokeWidth="1.4" markerEnd={`url(#${clip}-arrow)`} />
      <text x={(LEFT + RIGHT) / 2} y="318" textAnchor="middle" fontSize="12">
        {label(g.x)}
      </text>
      <text x={LEFT + 10} y="14" fontSize="12">
        {label(g.y)}
      </text>
      {scaled ? (
        <g clipPath={`url(#${clip})`}>
          {path && <path d={path} fill="none" stroke="#1d6bc1" strokeWidth="2" />}
          {visible.map((p, i) => (
            <circle key={i} cx={px(parseNumber(p.x))} cy={py(parseNumber(p.y))} r="4" fill={color(p)} />
          ))}
        </g>
      ) : (
        <text className="v2-chart-note" x={(LEFT + RIGHT) / 2} y={(TOP + BOTTOM) / 2} textAnchor="middle" fontSize="13">
          {t("v2.needScale")}
        </text>
      )}
    </svg>
  );
}

export function ManualChart({ state, update }: { state: Workspace; update: (s: Workspace) => void }) {
  const g = state.graph;
  const [x, setX] = useState(""),
    [y, setY] = useState("");
  const setGraph = (change: Partial<Workspace["graph"]>) => update({ ...state, graph: { ...g, ...change } });
  const put = (p: XY) => {
    if (g.mode === "point") setGraph({ points: [...g.points, p] });
    else {
      const anchors = [...g.anchors];
      anchors[g.mode === "anchor1" ? 0 : 1] = p;
      setGraph({ anchors, legacyFit: undefined });
    }
  };
  const series = [...new Set(g.points.map((p) => p.series).filter((s): s is string => !!s))];
  return (
    <>
      <p className="manual-chart-help">{t("v2.graphHelp")}</p>
      <p className="manual-chart-help">{t("v2.scaleHelp", { x: CELLS_X, y: CELLS_Y })}</p>
      <div className="manual-chart-top">
        <div className="manual-chart-controls">
          <div className="manual-chart-axes">
            <label>
              {t("v2.axisX")}
              <select value={g.x} onChange={(e) => setGraph({ x: e.target.value as Field, legacyFit: undefined })}>
                {fields.map((f) => (
                  <option key={f} value={f}>
                    {label(f)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("v2.axisY")}
              <select
                value={g.y}
                onChange={(e) => {
                  const y = e.target.value as Field;
                  if (g.legacyKind && (y === "period" || y === "period2")) {
                    update({ ...state, graph: { ...legacyGraph(state, y === "period" ? "T" : "T2", g.legacyFilter ?? "all"), x: "length" } });
                  } else setGraph({ y, legacyFit: undefined });
                }}
              >
                {fields.map((f) => (
                  <option key={f} value={f}>
                    {label(f)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("v2.cellX")}
              <input
                inputMode="decimal"
                value={g.xcell}
                placeholder={t("v2.cellPlaceholder")}
                onChange={(e) => setGraph({ xcell: e.target.value })}
                aria-invalid={g.xcell !== "" && cellValue(g.xcell) === null}
              />
            </label>
            <label>
              {t("v2.cellY")}
              <input
                inputMode="decimal"
                value={g.ycell}
                placeholder={t("v2.cellPlaceholder")}
                onChange={(e) => setGraph({ ycell: e.target.value })}
                aria-invalid={g.ycell !== "" && cellValue(g.ycell) === null}
              />
            </label>
          </div>
          <div className="manual-chart-options">
            {g.legacyFilter !== undefined && (
              <label>
                {t("v2.series")}
                <select value={g.legacyFilter} onChange={(e) => update({ ...state, graph: legacyGraph(state, g.legacyKind ?? "T2", e.target.value) })}>
                  <option value="all">{t("v2.allSeries")}</option>
                  {series.map((s) => (
                    <option key={s} value={s}>
                      {isBobId(s) ? BOBS[s].name : s}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {t("v2.mode")}
              <select value={g.mode} onChange={(e) => setGraph({ mode: e.target.value as Workspace["graph"]["mode"] })}>
                <option value="point">{t("v2.point")}</option>
                <option value="anchor1">{t("v2.anchor1")}</option>
                <option value="anchor2">{t("v2.anchor2")}</option>
              </select>
            </label>
          </div>
          {series.length > 0 && (
            <div>
              {series.map((s) => (
                <span key={s} style={{ color: isBobId(s) ? SERIES_HEX[s] : undefined, marginRight: 12 }}>
                  ● {isBobId(s) ? BOBS[s].name : s}
                </span>
              ))}
            </div>
          )}
        </div>
        <ManualChartPlot state={state} onPlot={put} />
      </div>
      <div className="v2-inline">
        <input aria-label={`${t("v2.addPoint")} X`} inputMode="decimal" value={x} onChange={(e) => setX(e.target.value)} />
        <input aria-label={`${t("v2.addPoint")} Y`} inputMode="decimal" value={y} onChange={(e) => setY(e.target.value)} />
        <button
          type="button"
          disabled={!Number.isFinite(parseNumber(x)) || !Number.isFinite(parseNumber(y))}
          onClick={() => {
            put({ x, y });
            setX("");
            setY("");
          }}
        >
          {t("v2.addPoint")}
        </button>
      </div>
      <h3>{t("v2.points")}</h3>
      {g.points.map((p, i) => (
        <div className="v2-inline" key={i}>
          {(["x", "y"] as const).map((axis) => (
            <input
              key={axis}
              aria-label={`${t("v2.point")} ${i + 1} ${axis.toUpperCase()}`}
              inputMode="decimal"
              value={p[axis]}
              aria-invalid={p[axis] !== "" && !Number.isFinite(parseNumber(p[axis]))}
              onChange={(e) => setGraph({ points: g.points.map((q, j) => (j === i ? { ...q, [axis]: e.target.value } : q)) })}
            />
          ))}
          <button
            type="button"
            aria-label={`${t("v2.delete")} ${t("v2.point")} ${i + 1}`}
            onClick={() => setGraph({ points: g.points.filter((_, j) => j !== i) })}
          >
            {t("v2.delete")}
          </button>
        </div>
      ))}
      <h3>{t("v2.anchors")}</h3>
      {[0, 1].map((i) => (
        <div className="v2-inline" key={i}>
          <span>{i + 1}</span>
          {(["x", "y"] as const).map((axis) => (
            <input
              key={axis}
              aria-label={`${t(i ? "v2.anchor2" : "v2.anchor1")} ${axis.toUpperCase()}`}
              inputMode="decimal"
              value={g.anchors[i]?.[axis] ?? ""}
              onChange={(e) => {
                const anchors = [...g.anchors];
                anchors[i] = { x: anchors[i]?.x ?? "", y: anchors[i]?.y ?? "", [axis]: e.target.value };
                setGraph({ anchors, legacyFit: undefined });
              }}
            />
          ))}
        </div>
      ))}
    </>
  );
}
