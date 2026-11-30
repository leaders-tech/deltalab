/* Renders and edits a manually constructed graph. Edit when graph controls or plotting change; reuse the static plot in reports. */
import { useId, useState } from "react";
import { parseNumber } from "../analysis";
import { BOBS, isBobId } from "../physics";
import { SERIES_HEX } from "../series";
import { t, type Key } from "../../shared/i18n";
import { legacyGraph, type Field, type Workspace, type XY } from "./workspace";
import "./ManualChart.css";

const fields: Field[] = ["length", "angle", "count", "time", "period", "period2"];
const units: Record<Field, string> = { length: "m", angle: "°", count: "", time: "s", period: "s", period2: "s²" };
const label = (field: Field) => `${t(`v2.${field}` as Key)}${units[field] ? ` (${units[field]})` : ""}`;
const positive = (value: string) => {
  const n = parseNumber(value);
  return Number.isFinite(n) && n > 0 ? n : 1;
};
const finite = (p: XY) => Number.isFinite(parseNumber(p.x)) && Number.isFinite(parseNumber(p.y));
const color = (p: XY) => (p.series && isBobId(p.series) ? SERIES_HEX[p.series] : "#6147b8");

/** The exact same SVG is used on screen and in the downloadable report. */
export function ManualChartPlot({ state, onPlot }: { state: Workspace; onPlot?: (point: XY) => void }) {
  const g = state.graph,
    xmax = positive(g.xmax),
    ymax = positive(g.ymax),
    clip = useId().replace(/:/g, "");
  const px = (x: number) => 60 + (x / xmax) * 500,
    py = (y: number) => 270 - (y / ymax) * 220;
  const visible = g.points.filter((p) => finite(p) && (!p.series || !g.legacyFilter || g.legacyFilter === "all" || p.series === g.legacyFilter));
  const anchors = g.anchors.filter(Boolean);
  let path = "";
  if (g.legacyFit && g.legacyKind && g.x === "length" && (g.y === "period" || g.y === "period2")) {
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
      preserveAspectRatio="none"
      role="img"
      aria-label={t("v2.graph")}
      onClick={
        onPlot
          ? (e) => {
              const rect = e.currentTarget.getBoundingClientRect(),
                x = ((e.clientX - rect.left) / rect.width) * 600,
                y = ((e.clientY - rect.top) / rect.height) * 330;
              if (x >= 60 && x <= 560 && y >= 50 && y <= 270) onPlot({ x: String(((x - 60) / 500) * xmax), y: String(((270 - y) / 220) * ymax) });
            }
          : undefined
      }
    >
      <defs>
        <clipPath id={clip}>
          <rect x="60" y="50" width="500" height="220" />
        </clipPath>
      </defs>
      <rect x="60" y="50" width="500" height="220" fill="#fff" stroke="#88939d" />
      {Array.from({ length: 6 }, (_, i) => (
        <g key={i}>
          <line x1={60 + i * 100} y1="50" x2={60 + i * 100} y2="270" stroke="#e3e8eb" />
          <line x1="60" y1={270 - i * 44} x2="560" y2={270 - i * 44} stroke="#e3e8eb" />
          <text x={60 + i * 100} y="287" textAnchor="middle" fontSize="11">
            {Number(((xmax * i) / 5).toPrecision(3))}
          </text>
          <text x="52" y={274 - i * 44} textAnchor="end" fontSize="11">
            {Number(((ymax * i) / 5).toPrecision(3))}
          </text>
        </g>
      ))}
      <text x="310" y="315" textAnchor="middle" fontSize="12">
        {label(g.x)}
      </text>
      <text x="60" y="26" fontSize="12">
        {label(g.y)}
      </text>
      <g clipPath={`url(#${clip})`}>
        {path && <path d={path} fill="none" stroke="#1d6bc1" strokeWidth="2" />}
        {visible.map((p, i) => (
          <circle key={i} cx={px(parseNumber(p.x))} cy={py(parseNumber(p.y))} r="4" fill={color(p)} />
        ))}
      </g>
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
              {t("v2.maxX")}
              <input
                inputMode="decimal"
                value={g.xmax}
                onChange={(e) => setGraph({ xmax: e.target.value })}
                aria-invalid={!Number.isFinite(parseNumber(g.xmax)) || !(parseNumber(g.xmax) > 0)}
              />
            </label>
            <label>
              {t("v2.maxY")}
              <input
                inputMode="decimal"
                value={g.ymax}
                onChange={(e) => setGraph({ ymax: e.target.value })}
                aria-invalid={!Number.isFinite(parseNumber(g.ymax)) || !(parseNumber(g.ymax) > 0)}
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
