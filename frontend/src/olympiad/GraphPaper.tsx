/*
This file is the graph of the topic § 2.2 on a sheet of millimetre paper (SVG, 1 unit = 1 mm of the sheet). The student
labels the axes, picks where each axis starts and the value of one big cell (1 cm); the points of Table 2 appear at once,
each in a circle with its error bar. Then "Провести линию" lets the student draw the line by hand (mouse, finger, pen):
the shake of the hand is smoothed away and the line is kept in the units of the data, so it follows a new scale.
"Проверить график" checks the rules of § 2.2 (graphCheck.ts).
Edit this file when the paper, the axis controls, drawing the line or the messages of the check change.
Copy this file as a starting point for a graph on paper in another olympiad topic.
*/

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { fmt } from "../lab/analysis";
import {
  AXIS_CM,
  axisEnd,
  axisSpec,
  checkGraph,
  ORIGIN_X,
  ORIGIN_Y,
  PAPER_H,
  PAPER_W,
  paperToData,
  pointOnPaper,
  SCALES,
  smoothStroke,
  type Axis,
  type AxisName,
  type AxisSpec,
  type DataPoint,
  type GraphCheck,
  type GraphProblem,
  type GraphRule,
  type LinePoint,
  type Quantity,
} from "./graphCheck";
import { HALF_DIVISION } from "./vase";
import { DECIMAL, t, type Key } from "../shared/i18n";

const QUANTITY_LABEL: Record<Exclude<Quantity, "">, Key> = { V: "olymp.t22.axisV", h: "olymp.t22.axisH" };
const AXIS_NAME: Record<AxisName, Key> = { x: "olymp.t22.axisX", y: "olymp.t22.axisY" };
const RULE_OK: Record<GraphRule, Key> = {
  labels: "olymp.t22.okLabels",
  order: "olymp.t22.okOrder",
  start: "olymp.t22.okStart",
  fit: "olymp.t22.okFit",
  fill: "olymp.t22.okFill",
  line: "olymp.t22.okLine",
  smooth: "olymp.t22.okSmooth",
  near: "olymp.t22.okNear",
};

function problemText(problem: GraphProblem): string {
  const axis = problem.axis ? t(AXIS_NAME[problem.axis]) : "";
  switch (problem.rule) {
    case "labels":
      return t("olymp.t22.badLabels");
    case "order":
      return t("olymp.t22.badOrder");
    case "start":
      return t("olymp.t22.badStart", { axis });
    case "fit":
      return t("olymp.t22.badFit", { axis });
    case "fill":
      return t("olymp.t22.badFill", { axis, part: Math.round(problem.part ?? 0) });
    case "line":
      return t(problem.what === "short" ? "olymp.t22.badLineShort" : "olymp.t22.badLineNone");
    case "smooth":
      return t(problem.what === "back" ? "olymp.t22.badBack" : "olymp.t22.badCorner");
    case "near":
      return t("olymp.t22.badNear");
  }
}

/** A tick value without float dust: 0.30000000000000004 → "0,3". */
function tickText(value: number): string {
  const rounded = Number(value.toPrecision(10));
  const text = String(rounded);
  const decimals = text.includes(".") ? text.length - text.indexOf(".") - 1 : 0;
  return fmt(rounded, decimals);
}

function scaleText(scale: number): string {
  return String(scale).replace(".", DECIMAL);
}

type AxisControlsProps = { name: AxisName; axis: Axis; onChange: (axis: Axis) => void };

function AxisControls({ name, axis, onChange }: AxisControlsProps) {
  const unit = axis.quantity ? t(axis.quantity === "V" ? "olymp.t22.unitV" : "unit.mm") : "";
  return (
    <fieldset className="olymp-axis">
      <legend>{t(AXIS_NAME[name])}</legend>
      <label>
        <span>{t("olymp.t22.quantity")}</span>
        <select
          className="input"
          value={axis.quantity}
          aria-label={t("olymp.t22.quantityOf", { axis: t(AXIS_NAME[name]) })}
          onChange={(event) => onChange({ ...axis, quantity: event.target.value as Quantity })}
        >
          <option value="">{t("olymp.t22.quantityNone")}</option>
          <option value="V">{t(QUANTITY_LABEL.V)}</option>
          <option value="h">{t(QUANTITY_LABEL.h)}</option>
        </select>
      </label>
      <label>
        <span>{t("olymp.t22.start")}</span>
        <input
          className="input"
          inputMode="decimal"
          value={axis.start}
          aria-label={t("olymp.t22.startOf", { axis: t(AXIS_NAME[name]) })}
          onChange={(event) => onChange({ ...axis, start: event.target.value })}
        />
      </label>
      <label>
        <span>{t("olymp.t22.scale")}</span>
        <span className="olymp-scale">
          <select
            className="input"
            value={axis.scale}
            aria-label={t("olymp.t22.scaleOf", { axis: t(AXIS_NAME[name]) })}
            onChange={(event) => onChange({ ...axis, scale: event.target.value })}
          >
            <option value="">—</option>
            {SCALES.map((scale) => (
              <option key={scale} value={String(scale)}>
                {scaleText(scale)}
              </option>
            ))}
          </select>
          <span className="muted small">{unit}</span>
        </span>
      </label>
    </fieldset>
  );
}

/** The millimetre grid: thin lines every millimetre, darker every 5 mm and every centimetre. */
function Grid() {
  return (
    <>
      <defs>
        <pattern id="olymp-mm" width="1" height="1" patternUnits="userSpaceOnUse">
          <path d="M1 0V1H0" fill="none" stroke="#e8a77c" strokeWidth="0.06" />
        </pattern>
        <pattern id="olymp-5mm" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M5 0V5H0" fill="none" stroke="#e39360" strokeWidth="0.12" />
        </pattern>
        <pattern id="olymp-cm" width="10" height="10" patternUnits="userSpaceOnUse">
          <path d="M10 0V10H0" fill="none" stroke="#d9773d" strokeWidth="0.22" />
        </pattern>
      </defs>
      <rect width={PAPER_W} height={PAPER_H} fill="#fffaf3" />
      <rect width={PAPER_W} height={PAPER_H} fill="url(#olymp-mm)" />
      <rect width={PAPER_W} height={PAPER_H} fill="url(#olymp-5mm)" />
      <rect width={PAPER_W} height={PAPER_H} fill="url(#olymp-cm)" />
    </>
  );
}

const INK = "#1f3a8a"; // a blue pen
const xEnd = ORIGIN_X + AXIS_CM.x * 10;
const yEnd = ORIGIN_Y - AXIS_CM.y * 10;

function Axes({ x, y, xAxis, yAxis }: { x: AxisSpec | null; y: AxisSpec | null; xAxis: Axis; yAxis: Axis }) {
  const label = (axis: Axis) => (axis.quantity ? t(QUANTITY_LABEL[axis.quantity]) : "");
  return (
    <g stroke={INK} fill={INK} fontFamily="Inter, system-ui, sans-serif" fontSize="3.4">
      <line x1={ORIGIN_X} y1={ORIGIN_Y} x2={xEnd + 6} y2={ORIGIN_Y} strokeWidth="0.35" />
      <path d={`M${xEnd + 8} ${ORIGIN_Y}l-3 -1.1v2.2z`} stroke="none" />
      <line x1={ORIGIN_X} y1={ORIGIN_Y} x2={ORIGIN_X} y2={yEnd - 6} strokeWidth="0.35" />
      <path d={`M${ORIGIN_X} ${yEnd - 8}l-1.1 3h2.2z`} stroke="none" />
      {x
        ? Array.from({ length: AXIS_CM.x + 1 }, (_, k) => (
            <g key={`x${k}`}>
              <line x1={ORIGIN_X + k * 10} x2={ORIGIN_X + k * 10} y1={ORIGIN_Y} y2={ORIGIN_Y + 1.5} strokeWidth="0.3" />
              <text x={ORIGIN_X + k * 10} y={ORIGIN_Y + 5.5} textAnchor="middle" stroke="none">
                {tickText(x.start + k * x.scale)}
              </text>
            </g>
          ))
        : null}
      {y
        ? Array.from({ length: AXIS_CM.y + 1 }, (_, k) => (
            <g key={`y${k}`}>
              <line x1={ORIGIN_X - 1.5} x2={ORIGIN_X} y1={ORIGIN_Y - k * 10} y2={ORIGIN_Y - k * 10} strokeWidth="0.3" />
              <text x={ORIGIN_X - 2.5} y={ORIGIN_Y - k * 10 + 1.2} textAnchor="end" stroke="none">
                {tickText(y.start + k * y.scale)}
              </text>
            </g>
          ))
        : null}
      <text x={xEnd + 8} y={ORIGIN_Y + 10} textAnchor="end" stroke="none" fontSize="3.8" fontStyle="italic">
        {label(xAxis)}
      </text>
      <text x={ORIGIN_X + 3} y={yEnd - 4} stroke="none" fontSize="3.8" fontStyle="italic">
        {label(yAxis)}
      </text>
    </g>
  );
}

function pathOf(points: [number, number][]): string {
  return points.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(2)} ${py.toFixed(2)}`).join("");
}

type Props = {
  points: DataPoint[];
  xAxis: Axis;
  yAxis: Axis;
  line: LinePoint[];
  onAxes: (xAxis: Axis, yAxis: Axis) => void;
  onLine: (line: LinePoint[]) => void;
};

export function GraphPaper({ points, xAxis, yAxis, line, onAxes, onLine }: Props) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [stroke, setStroke] = useState<[number, number][] | null>(null);
  // A check is shown only for the graph it was made for: new axes, points or line hide it.
  const [checked, setChecked] = useState<{ check: GraphCheck; graph: string } | null>(null);
  const graph = JSON.stringify([xAxis, yAxis, points, line]);
  const check = checked && checked.graph === graph ? checked.check : null;
  const x = axisSpec(xAxis);
  const y = axisSpec(yAxis);
  const ready = Boolean(x && y && x.quantity !== y.quantity && points.length >= 2);

  const toSheet = (event: ReactPointerEvent<SVGSVGElement>): [number, number] | null => {
    const svg = svgRef.current;
    // Old browsers and test pages without layout give no screen matrix: then nothing is drawn.
    const matrix = svg?.getScreenCTM?.();
    if (!svg || !matrix || typeof DOMPoint === "undefined") return null;
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return [at.x, at.y];
  };

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!drawing || !ready || event.button !== 0) return;
    const at = toSheet(event);
    if (!at) return;
    event.preventDefault();
    svgRef.current?.setPointerCapture?.(event.pointerId);
    setStroke([at]);
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!stroke) return;
    const at = toSheet(event);
    if (!at) return;
    const last = stroke[stroke.length - 1];
    if (Math.hypot(at[0] - last[0], at[1] - last[1]) >= 0.3) setStroke([...stroke, at]);
  };
  const onPointerUp = () => {
    if (!stroke) return;
    if (stroke.length > 3 && x && y) {
      onLine(smoothStroke(stroke).map((at) => paperToData(x, y, at)));
      setDrawing(false);
    }
    setStroke(null);
  };

  // The error of a level is half a division of the ruler; the bar goes along the axis of h.
  const bar = (spec: AxisSpec | null) => (spec ? (HALF_DIVISION / spec.scale) * 10 : 0);
  const hOnY = y?.quantity === "h";
  const barLength = hOnY ? bar(y) : bar(x);
  const linePath = x && y && line.length > 1 ? pathOf(line.map(([V, h]) => pointOnPaper(x, y, { V, h }))) : "";
  const inside = (spec: AxisSpec | null, name: AxisName, value: number) => !spec || (value >= spec.start - 1e-9 && value <= axisEnd(spec, name) + 1e-9);

  return (
    <div className="olymp-graph">
      <div className="olymp-axes">
        <AxisControls name="x" axis={xAxis} onChange={(next) => onAxes(next, yAxis)} />
        <AxisControls name="y" axis={yAxis} onChange={(next) => onAxes(xAxis, next)} />
      </div>

      <div className="olymp-paper-scroll">
        <div className={drawing ? "olymp-paper drawing" : "olymp-paper"}>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${PAPER_W} ${PAPER_H}`}
            role="img"
            aria-label={t("olymp.t22.paper", { n: points.length })}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            <Grid />
            <Axes x={x} y={y} xAxis={xAxis} yAxis={yAxis} />
            {x && y
              ? points.map((point) => {
                  const [px, py] = pointOnPaper(x, y, point);
                  const fits = inside(x, "x", x.quantity === "V" ? point.V : point.h) && inside(y, "y", y.quantity === "V" ? point.V : point.h);
                  const color = fits ? INK : "#c0392b";
                  return (
                    <g key={point.n} stroke={color} fill="none">
                      {hOnY ? (
                        <line x1={px} x2={px} y1={py - barLength} y2={py + barLength} strokeWidth="0.25" />
                      ) : (
                        <line x1={px - barLength} x2={px + barLength} y1={py} y2={py} strokeWidth="0.25" />
                      )}
                      <circle cx={px} cy={py} r="1.4" strokeWidth="0.3" />
                      <circle cx={px} cy={py} r="0.35" fill={color} stroke="none" />
                    </g>
                  );
                })
              : null}
            {linePath ? <path d={linePath} fill="none" stroke={INK} strokeWidth="0.45" strokeLinecap="round" strokeLinejoin="round" /> : null}
            {stroke ? <path d={pathOf(stroke)} fill="none" stroke={INK} strokeWidth="0.45" strokeLinecap="round" opacity="0.7" /> : null}
          </svg>
          {drawing ? <span className="olymp-paper-tip">{t("olymp.t22.drawTip")}</span> : null}
        </div>
      </div>
      {!points.length ? <p className="muted small">{t("olymp.t22.noPoints")}</p> : null}

      <div className="olymp-actions">
        <button type="button" className="btn secondary" aria-pressed={drawing} disabled={!ready} onClick={() => setDrawing((on) => !on)}>
          {t(drawing ? "olymp.t22.drawCancel" : line.length ? "olymp.t22.redraw" : "olymp.t22.draw")}
        </button>
        <button type="button" className="btn secondary" disabled={!line.length} onClick={() => onLine([])}>
          {t("olymp.t22.erase")}
        </button>
        <button type="button" className="btn" onClick={() => setChecked({ check: checkGraph(xAxis, yAxis, points, line), graph })}>
          {t("olymp.t22.checkGraph")}
        </button>
      </div>
      {!ready && points.length >= 2 ? <p className="muted small">{t("olymp.t22.axesFirst")}</p> : null}

      {check ? (
        <ul className="olymp-check" aria-live="polite">
          {check.passed.map((rule) => (
            <li key={rule} className="ok">
              {t(RULE_OK[rule])}
            </li>
          ))}
          {check.problems.map((problem) => (
            <li key={problem.rule} className="bad">
              {problemText(problem)}
            </li>
          ))}
          {check.ok ? <li className="ok done">{t("olymp.t22.graphGood")}</li> : null}
        </ul>
      ) : null}
    </div>
  );
}
