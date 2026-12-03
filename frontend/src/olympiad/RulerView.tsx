/*
This file draws the equipment of the topic § 2.1: the crumpled matchbox and a wooden ruler (1 mm per division)
that the student drags over the box, plus two magnifiers at the left and right edge of the box.
The student reads the ruler by eye: the page never prints a size of the box.
Edit this file when the look of the box or the ruler, or the way the ruler moves, changes.
Copy this file as a starting point for another drawn instrument of an olympiad topic.
*/

import { useRef, useState } from "react";
import { DIMENSIONS, EDGE_MARGIN, FACES, type Dimension, type Face } from "./matchbox";
import { TexText } from "../shared/Tex";
import { t, type Key } from "../shared/i18n";

const RULER_LENGTH = 150; // mm
const RULER_WIDTH = 22; // mm
const DIM_LABEL: Record<Dimension, Key> = { a: "olymp.t21.dimA", b: "olymp.t21.dimB", c: "olymp.t21.dimC" };

/** Where the ruler lies: x — where its zero is (mm along the box), across — where its graduated edge is (mm across). */
export type RulerPos = { x: number; across: number };

function farthest(face: Face): number {
  let max = 0;
  for (let t = 0; t <= face.span; t += 0.5) max = Math.max(max, face.far(t));
  return max;
}

function clamp(face: Face, pos: RulerPos): RulerPos {
  return {
    x: Math.min(Math.max(pos.x, -RULER_LENGTH + 20), farthest(face) + 8),
    across: Math.min(Math.max(pos.across, EDGE_MARGIN), face.span - EDGE_MARGIN),
  };
}

/** At the start the ruler zero is not on the box edge: the student decides how to put it. */
function startPos(dim: Dimension): RulerPos {
  return { x: -6.3, across: Math.round(FACES[dim].span * 0.3) };
}

function boxPath(face: Face): string {
  const points: string[] = [];
  for (let t = 0; t <= face.span + 1e-9; t += 0.25) points.push(`${face.near(t).toFixed(3)},${t.toFixed(3)}`);
  for (let t = face.span; t >= -1e-9; t -= 0.25) points.push(`${face.far(t).toFixed(3)},${t.toFixed(3)}`);
  return `M${points.join("L")}Z`;
}

function ticksPath(): string {
  let d = "";
  for (let mm = 0; mm <= RULER_LENGTH; mm += 1) {
    const length = mm % 10 === 0 ? 5 : mm % 5 === 0 ? 3.6 : 2.3;
    d += `M${mm} 0V${length}`;
  }
  return d;
}

const TICKS = ticksPath();

function Scene({ face, pos, labelSize }: { face: Face; pos: RulerPos; labelSize: number }) {
  const length = farthest(face);
  const side = face.dim === "c";
  return (
    <>
      <path d={boxPath(face)} fill={side ? "#cfb48a" : "#dcc7a3"} stroke="#7d6141" strokeWidth={1.3} vectorEffect="non-scaling-stroke" />
      {side ? (
        // The striking strip on the side of the box.
        <rect x={length * 0.18} y={2.5} width={length * 0.64} height={face.span - 5} rx={0.6} fill="#5e4130" opacity={0.9} />
      ) : (
        <rect
          x={4}
          y={4}
          width={length - 8}
          height={face.span - 8}
          rx={1.5}
          fill="#f2e8d3"
          stroke="#c4ad85"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      )}
      <g transform={`translate(${pos.x} ${pos.across})`}>
        <rect
          x={-4}
          y={0}
          width={RULER_LENGTH + 8}
          height={RULER_WIDTH}
          rx={0.8}
          fill="#e8cd96"
          stroke="#a5864f"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
          opacity={0.96}
        />
        <path d={TICKS} stroke="#2d2113" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        {Array.from({ length: RULER_LENGTH / 10 + 1 }, (_, i) => (
          <text key={i} x={i * 10} y={5.6 + labelSize} fontSize={labelSize} textAnchor="middle" fill="#2d2113" fontFamily="Inter, system-ui, sans-serif">
            {i}
          </text>
        ))}
        <text x={-2.2} y={RULER_WIDTH - 3} fontSize={labelSize * 0.8} textAnchor="middle" fill="#6b5634" fontFamily="Inter, system-ui, sans-serif">
          {t("unit.cm")}
        </text>
      </g>
    </>
  );
}

function Magnifier({ face, pos, edge, label }: { face: Face; pos: RulerPos; edge: number; label: string }) {
  // The window sits on a whole millimetre near the edge plus a fixed shift, so its middle never gives the answer away.
  const centre = Math.round(edge) + 0.35;
  return (
    <figure className="olymp-zoom">
      <svg viewBox={`${centre - 6} ${pos.across - 2.5} 12 9`} role="img" aria-label={label}>
        <Scene face={face} pos={pos} labelSize={1.2} />
      </svg>
      <figcaption>{label}</figcaption>
    </figure>
  );
}

export function RulerView() {
  const [dim, setDim] = useState<Dimension>("a");
  const [positions, setPositions] = useState<Record<Dimension, RulerPos>>({ a: startPos("a"), b: startPos("b"), c: startPos("c") });
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drag = useRef<{ x: number; y: number; from: RulerPos } | null>(null);

  const face = FACES[dim];
  const pos = positions[dim];
  const length = farthest(face);
  const move = (next: RulerPos) => setPositions((all) => ({ ...all, [dim]: clamp(face, next) }));

  const toSvg = (clientX: number, clientY: number) => {
    const ctm = svgRef.current?.getScreenCTM?.();
    if (!ctm) return null;
    return new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
  };

  const onKey = (event: React.KeyboardEvent) => {
    const big = event.shiftKey;
    const steps: Record<string, RulerPos> = {
      ArrowLeft: { x: pos.x - (big ? 1 : 0.1), across: pos.across },
      ArrowRight: { x: pos.x + (big ? 1 : 0.1), across: pos.across },
      ArrowUp: { x: pos.x, across: pos.across - (big ? 2 : 0.5) },
      ArrowDown: { x: pos.x, across: pos.across + (big ? 2 : 0.5) },
    };
    if (steps[event.key]) {
      event.preventDefault();
      move(steps[event.key]);
    }
  };

  // The ruler may hang over the lower side of the box: it is cut there, like a ruler going off the picture.
  const view = { x: -12, y: -5, width: Math.max(length, 40) + 26, height: face.span + RULER_WIDTH / 2 + 6 };

  return (
    <div className="olymp-ruler">
      <div className="olymp-dims" role="group" aria-label={t("olymp.t21.dims")}>
        {DIMENSIONS.map((item) => (
          <button key={item} type="button" className="btn sm secondary" aria-pressed={item === dim} onClick={() => setDim(item)}>
            <TexText text={t(DIM_LABEL[item])} />
          </button>
        ))}
      </div>
      <svg ref={svgRef} className="olymp-scene" viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`} role="img" aria-label={t("olymp.t21.view")}>
        <g
          className="olymp-ruler-drag"
          tabIndex={0}
          role="slider"
          aria-label={t("olymp.t21.ruler")}
          aria-valuemin={EDGE_MARGIN}
          aria-valuemax={face.span - EDGE_MARGIN}
          aria-valuenow={pos.across}
          onKeyDown={onKey}
          onPointerDown={(event) => {
            const point = toSvg(event.clientX, event.clientY);
            if (!point) return;
            (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
            drag.current = { x: point.x, y: point.y, from: pos };
          }}
          onPointerMove={(event) => {
            const start = drag.current;
            const point = start ? toSvg(event.clientX, event.clientY) : null;
            if (!start || !point) return;
            move({ x: start.from.x + point.x - start.x, across: start.from.across + point.y - start.y });
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
        >
          <Scene face={face} pos={pos} labelSize={2.8} />
        </g>
      </svg>
      <label className="olymp-place">
        <span>{t("olymp.t21.place")}</span>
        <input
          type="range"
          min={EDGE_MARGIN}
          max={face.span - EDGE_MARGIN}
          step={0.5}
          value={pos.across}
          onChange={(event) => move({ x: pos.x, across: Number(event.target.value) })}
        />
      </label>
      <div className="olymp-zooms">
        <Magnifier face={face} pos={pos} edge={face.near(pos.across)} label={t("olymp.t21.zoomNear")} />
        <Magnifier face={face} pos={pos} edge={face.far(pos.across)} label={t("olymp.t21.zoomFar")} />
      </div>
      <p className="muted small">{t("olymp.t21.zeroHint")}</p>
    </div>
  );
}
