/*
This file shows what the graph of the topic § 2.2 tells: the shape of the vase. From the student's line the site reads
how much the level rises for a small volume, ΔV = πr²·Δh, and draws the vase in its real size: filled — from the line,
dots — from neighbouring readings of the table, dashed — the real vase. Below: how far the rebuilt shape is from it.
Edit this file when the drawing of the shape or its texts change.
Copy this file as a starting point when another olympiad topic draws a result rebuilt from a graph.
*/

import { fmt } from "../lab/analysis";
import { profileDeviation, profileFromLine, profileFromTable, trueProfile, type DataPoint, type LinePoint, type ProfilePoint } from "./graphCheck";
import { Tex, TexText } from "../shared/Tex";
import { t } from "../shared/i18n";

const HALF_W = 70; // mm to each side of the axis
const H = 150; // mm of height shown

const sx = (r: number) => HALF_W + r;
const sy = (h: number) => H - h;

/** The outline of a round vessel: the right side up, then the left side down. */
function outline(profile: ProfilePoint[]): string {
  const right = profile.map((point) => `${sx(point.r).toFixed(2)} ${sy(point.h).toFixed(2)}`);
  const left = [...profile].reverse().map((point) => `${sx(-point.r).toFixed(2)} ${sy(point.h).toFixed(2)}`);
  return `M${right.join("L")}L${left.join("L")}Z`;
}

function side(profile: ProfilePoint[], sign: 1 | -1): string {
  return profile.map((point, i) => `${i ? "L" : "M"}${sx(sign * point.r).toFixed(2)} ${sy(point.h).toFixed(2)}`).join("");
}

type Props = { points: DataPoint[]; line: LinePoint[] };

export function VaseShape({ points, line }: Props) {
  const fromLine = profileFromLine(line);
  const fromTable = profileFromTable(points);
  const truth = trueProfile();
  const lineOff = profileDeviation(fromLine);
  const tableOff = profileDeviation(fromTable);

  return (
    <>
      <p>
        <TexText text={t("olymp.t22.shapeLead")} />
      </p>
      <Tex tex="\Delta V = \pi r^2 \Delta h \quad\Rightarrow\quad r = \sqrt{\dfrac{\Delta V}{\pi\,\Delta h}}" display />
      <p>{t("olymp.t22.shapeSteep")}</p>
      {fromLine.length < 2 ? (
        <p className="alert info">{t("olymp.t22.shapeNeedLine")}</p>
      ) : (
        <div className="olymp-shape">
          <svg viewBox={`0 0 ${2 * HALF_W} ${H}`} role="img" aria-label={t("olymp.t22.shapeView")}>
            <line x1={HALF_W} x2={HALF_W} y1={0} y2={H} stroke="#b9c2c8" strokeWidth="0.3" strokeDasharray="2 1.5" />
            <path d={outline(fromLine)} fill="rgba(140, 200, 234, 0.45)" stroke="#1f3a8a" strokeWidth="0.6" strokeLinejoin="round" />
            <path d={side(truth, 1)} fill="none" stroke="#4a4a4f" strokeWidth="0.5" strokeDasharray="2.2 1.6" />
            <path d={side(truth, -1)} fill="none" stroke="#4a4a4f" strokeWidth="0.5" strokeDasharray="2.2 1.6" />
            {fromTable.map((point, i) => (
              <circle key={i} cx={sx(point.r)} cy={sy(point.h)} r="1.1" fill="#d9773d" />
            ))}
            {/* One centimetre for the size of the drawing. */}
            <g stroke="#4a4a4f" strokeWidth="0.4">
              <line x1={4} x2={14} y1={H - 4} y2={H - 4} />
              <line x1={4} x2={4} y1={H - 5.5} y2={H - 2.5} />
              <line x1={14} x2={14} y1={H - 5.5} y2={H - 2.5} />
            </g>
            <text x={9} y={H - 6.5} textAnchor="middle" fontSize="4.2" fill="#4a4a4f" fontFamily="Inter, system-ui, sans-serif">
              {t("olymp.t22.cm1")}
            </text>
          </svg>
          <div className="olymp-shape-side">
            <ul className="olymp-legend">
              <li>
                <span className="swatch fill" />
                {t("olymp.t22.legendLine")}
              </li>
              <li>
                <span className="swatch dot" />
                {t("olymp.t22.legendTable")}
              </li>
              <li>
                <span className="swatch dash" />
                {t("olymp.t22.legendTrue")}
              </li>
            </ul>
            <div className="olymp-shape-text">
              {lineOff !== null ? <p>{t("olymp.t22.shapeLineOff", { p: fmt(lineOff, 1) })}</p> : null}
              {tableOff !== null ? <p className="muted">{t("olymp.t22.shapeTableOff", { p: fmt(tableOff, 1) })}</p> : null}
              <p className="muted">
                <TexText text={t("olymp.t22.shapeWhy")} />
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
