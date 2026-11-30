/*
This file draws the scatter chart of the journal (T² or T against l) with the fitted line, as plain SVG.
Edit this file when the chart look, axes, or hover readout change.
Copy this file as a starting point for another simple x–y chart.
*/

import { useState } from "react";
import { fmt, type LineFit } from "../analysis";
import { BOBS, type BobId } from "../physics";
import { SERIES, SERIES_HEX, type Point } from "../series";
import { niceTicks } from "../ticks";
import { Tex } from "../../shared/TexView";
import { numTex } from "../../shared/tex";
import { lowerNoun, t } from "../../shared/i18n";

const W = 720;
const H = 430;
const M = { left: 66, right: 22, top: 26, bottom: 54 };

function decimals(ticks: number[]): number {
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
  return Math.max(0, Math.min(4, -Math.floor(Math.log10(step) + 1e-9)));
}

export function Marker({ shape, x, y, color, size = 5 }: { shape: "circle" | "square" | "triangle"; x: number; y: number; color: string; size?: number }) {
  const ring = { stroke: "#fff", strokeWidth: 2, fill: color, paintOrder: "stroke" as const };
  if (shape === "square") return <rect x={x - size * 0.9} y={y - size * 0.9} width={size * 1.8} height={size * 1.8} rx={1.5} {...ring} />;
  if (shape === "triangle") {
    const s = size * 1.25;
    return <path d={`M${x} ${y - s}L${x + s} ${y + s * 0.8}L${x - s} ${y + s * 0.8}Z`} strokeLinejoin="round" {...ring} />;
  }
  return <circle cx={x} cy={y} r={size} {...ring} />;
}

type Props = {
  points: Point[];
  kind: "T2" | "T";
  fit: LineFit | null;
  interactive?: boolean;
  hex?: boolean; // use plain colours (for the downloaded report, where CSS variables do not exist)
};

export function Chart({ points, kind, fit, interactive = true, hex = false }: Props) {
  const [hover, setHover] = useState<Point | null>(null);
  const value = (p: Point) => (kind === "T2" ? p.T2 : p.T);
  const xMax = Math.max(0.2, ...points.map((p) => p.L)) * 1.08;
  const yMax = Math.max(kind === "T2" ? 0.5 : 0.5, ...points.map(value)) * 1.1;
  const xTicks = niceTicks(xMax, 6);
  const yTicks = niceTicks(yMax, 5);
  const x1 = xTicks[xTicks.length - 1];
  const y1 = yTicks[yTicks.length - 1];
  const px = (x: number) => M.left + (x / x1) * (W - M.left - M.right);
  const py = (y: number) => H - M.bottom - (y / y1) * (H - M.top - M.bottom);
  const xd = decimals(xTicks);
  const yd = decimals(yTicks);
  const bobsShown = [...new Set(points.map((p) => p.bob))] as BobId[];
  const color = (bob: BobId) => (hex ? SERIES_HEX[bob] : SERIES[bob].color);

  let fitPath = "";
  if (fit) {
    const samples = kind === "T2" ? 2 : 80;
    const parts: string[] = [];
    for (let i = 0; i <= samples; i += 1) {
      const x = (x1 * i) / samples;
      const y2 = fit.k * x + fit.b;
      if (y2 < 0) continue;
      const y = kind === "T2" ? y2 : Math.sqrt(y2);
      if (y > y1) continue;
      parts.push(`${parts.length ? "L" : "M"}${px(x).toFixed(1)} ${py(y).toFixed(1)}`);
    }
    fitPath = parts.join("");
  }

  const yTitle = kind === "T2" ? `T², ${t("unit.s")}²` : `T, ${t("unit.s")}`;

  return (
    <div className="chart-wrap">
      {bobsShown.length > 1 ? (
        <div className="legend" aria-label={t("chart.legend")}>
          {bobsShown.map((bob) => (
            <span key={bob}>
              <svg width="14" height="14" aria-hidden="true">
                <Marker shape={SERIES[bob].shape} x={7} y={7} color={color(bob)} size={4.5} />
              </svg>
              {BOBS[bob].name}
            </span>
          ))}
          {fit ? (
            <span>
              <svg width="22" height="10" aria-hidden="true">
                <path d="M1 5h20" stroke="#474747" strokeWidth="2" />
              </svg>
              {t("chart.fit")}
            </span>
          ) : null}
        </div>
      ) : null}
      <div style={{ position: "relative" }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={t("chart.label", { y: yTitle, n: points.length })}
          style={{ fontFamily: "Inter, system-ui, sans-serif" }}
        >
          {yTicks.map((t) => (
            <g key={`y${t}`}>
              <line x1={M.left} x2={W - M.right} y1={py(t)} y2={py(t)} stroke={t === 0 ? "#86868b" : "#ececf0"} strokeWidth={1} />
              <text x={M.left - 10} y={py(t)} textAnchor="end" dominantBaseline="middle" fontSize="13" fill="#6e6e73">
                {fmt(t, yd)}
              </text>
            </g>
          ))}
          {xTicks.map((t) => (
            <g key={`x${t}`}>
              <line x1={px(t)} x2={px(t)} y1={H - M.bottom} y2={H - M.bottom + 5} stroke="#86868b" />
              <text x={px(t)} y={H - M.bottom + 20} textAnchor="middle" fontSize="13" fill="#6e6e73">
                {fmt(t, xd)}
              </text>
            </g>
          ))}
          <line x1={M.left} x2={M.left} y1={M.top - 6} y2={H - M.bottom} stroke="#86868b" />

          {fitPath ? <path d={fitPath} fill="none" stroke="#474747" strokeWidth={2} strokeLinecap="round" /> : null}

          {points.map((p) => {
            const cx = px(p.L);
            const cy = py(value(p));
            const lifted = hover?.id === p.id;
            return (
              <g key={p.id}>
                <Marker shape={SERIES[p.bob].shape} x={cx} y={cy} color={color(p.bob)} size={lifted ? 6.5 : 5} />
                {interactive ? (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={13}
                    fill="transparent"
                    tabIndex={0}
                    role="button"
                    aria-label={`l = ${fmt(p.L * 100, 1)} ${t("unit.cm")}, ${kind === "T2" ? "T²" : "T"} = ${fmt(value(p), 3)}`}
                    onPointerEnter={() => setHover(p)}
                    onPointerLeave={() => setHover(null)}
                    onFocus={() => setHover(p)}
                    onBlur={() => setHover(null)}
                  />
                ) : null}
              </g>
            );
          })}
          {points.length === 0 ? (
            <text x={(M.left + W - M.right) / 2} y={(M.top + H - M.bottom) / 2} textAnchor="middle" fontSize="15" fill="#6e6e73">
              {t("chart.empty")}
            </text>
          ) : null}
        </svg>
        {/* Axis titles are HTML on top of the picture, so they can be drawn as LaTeX. */}
        <span className="axis-title y" style={{ left: `${(M.left / W) * 100}%` }}>
          <Tex mathml={hex} tex={kind === "T2" ? `T^2,\\ \\text{${t("unit.s")}}^2` : `T,\\ \\text{${t("unit.s")}}`} />
        </span>
        <span className="axis-title x" style={{ right: `${(M.right / W) * 100}%` }}>
          <Tex mathml={hex} tex={`l,\\ \\text{${t("unit.m")}}`} />
        </span>
        {interactive && hover ? (
          <div className="chart-tip" style={{ left: `${(px(hover.L) / W) * 100}%`, top: `${(py(value(hover)) / H) * 100}%` }}>
            <strong>
              <Tex tex={`${kind === "T2" ? "T^2" : "T"} = ${numTex(fmt(value(hover), 3))}\\ \\text{${t("unit.s")}}${kind === "T2" ? "^2" : ""}`} />
            </strong>
            <br />
            <span className="muted">
              <Tex tex={`l = ${numTex(fmt(hover.L * 100, 1))}\\ \\text{${t("unit.cm")}}`} /> · {lowerNoun(BOBS[hover.bob].name)} ·{" "}
              <Tex tex={`N = ${hover.m.N}`} />
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
