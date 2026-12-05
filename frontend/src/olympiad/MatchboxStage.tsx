/*
This file is the 3D window of the topic § 2.1: the buttons to choose the size to measure, the 3D table with the matchbox
and the ruler (MatchboxScene.ts), the slider that moves the ruler across, the full screen button (#49), and the two magnifiers: they are hidden, as in a
real experiment, and offered only as a hint when the readings do not fit the box (#38).
Edit this file when the controls around the 3D window change.
Copy this file as a starting point for the 3D window of another olympiad topic.
*/

import { useEffect, useRef, useState } from "react";
import { DIMENSIONS, EDGE_MARGIN, FACES, type Dimension } from "./matchbox";
import { MatchboxScene, startPlace, type RulerPlace, type StageLayout } from "./MatchboxScene";
import { FullscreenButton, useFullscreen } from "../shared/Fullscreen";
import { TexText } from "../shared/Tex";
import { t, type Key } from "../shared/i18n";

const DIM_LABEL: Record<Dimension, Key> = { a: "olymp.t21.dimA", b: "olymp.t21.dimB", c: "olymp.t21.dimC" };

type Props = { loupeOffered?: boolean };

export function MatchboxStage({ loupeOffered = false }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const fullscreen = useFullscreen(boxRef);
  const [scene, setScene] = useState<MatchboxScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [dim, setDim] = useState<Dimension>("a");
  const [place, setPlace] = useState<RulerPlace>(startPlace("a"));
  const [layout, setLayout] = useState<StageLayout | null>(null);
  const [loupe, setLoupe] = useState(false);
  const zoomsOn = loupe && loupeOffered;

  useEffect(() => {
    if (!canvasRef.current) return;
    let created: MatchboxScene | null = null;
    try {
      created = new MatchboxScene(canvasRef.current, {
        onRuler: (_dim, next) => setPlace(next),
        onLayout: setLayout,
      });
    } catch {
      setFailed(true);
      return;
    }
    setScene(created);
    return () => created?.dispose();
  }, []);

  useEffect(() => {
    scene?.setZooms(zoomsOn);
  }, [scene, zoomsOn]);

  const choose = (next: Dimension) => {
    setDim(next);
    if (scene) scene.setDimension(next);
    else setPlace(startPlace(next));
  };

  const span = FACES[dim].span;
  const zooms = layout?.zooms ?? null;

  return (
    <div className={fullscreen.on ? "olymp-ruler olymp-full" : "olymp-ruler"} ref={boxRef}>
      <div className="olymp-dims" role="group" aria-label={t("olymp.t21.dims")}>
        {DIMENSIONS.map((item) => (
          <button key={item} type="button" className="btn sm secondary" aria-pressed={item === dim} onClick={() => choose(item)}>
            <TexText text={t(DIM_LABEL[item])} />
          </button>
        ))}
      </div>
      {loupeOffered && !loupe ? (
        <p className="alert info olymp-loupe-hint" role="status">
          {t("olymp.t21.loupeHint")}
        </p>
      ) : null}
      <div className="olymp-stage">
        <canvas ref={canvasRef} tabIndex={0} role="img" aria-label={t("olymp.t21.view")} />
        {failed ? <p className="no3d">{t("lab.noWebgl")}</p> : null}
        <FullscreenButton state={fullscreen} />
        {!failed && scene ? (
          <>
            <div className="stage-tools">
              <button type="button" className="btn secondary sm" onClick={() => scene.resetView()}>
                {t("lab.frontView")}
              </button>
              {loupeOffered ? (
                <button type="button" className="btn secondary sm" aria-pressed={loupe} onClick={() => setLoupe((on) => !on)}>
                  {t(loupe ? "olymp.t21.loupeHide" : "olymp.t21.loupeShow")}
                </button>
              ) : null}
            </div>
            {dim === "c" ? <span className="olymp-side-note">{t("olymp.t21.sideNote")}</span> : null}
            {zooms
              ? zooms.map((rect, i) => (
                  <div key={i} className="olymp-zoom-frame" style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}>
                    <span>{t(i === 0 ? "olymp.t21.zoomNear" : "olymp.t21.zoomFar")}</span>
                  </div>
                ))
              : null}
            {layout ? (
              <span className="olymp-stage-tip" style={{ top: layout.main.height - 34 }}>
                {t("olymp.t21.stageTip")}
              </span>
            ) : null}
          </>
        ) : null}
      </div>
      <label className="olymp-place">
        <span>{t("olymp.t21.place")}</span>
        <input
          type="range"
          min={EDGE_MARGIN}
          max={span - EDGE_MARGIN}
          step={0.5}
          value={Math.min(Math.max(place.across, EDGE_MARGIN), span - EDGE_MARGIN)}
          disabled={!scene}
          onChange={(event) => scene?.setAcross(Number(event.target.value))}
        />
      </label>
      <p className="muted small">{t("olymp.t21.zeroHint")}</p>
    </div>
  );
}
