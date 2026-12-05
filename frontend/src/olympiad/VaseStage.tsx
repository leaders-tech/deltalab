/*
This file is the 3D window of the topic § 2.2: the vase, the jug, the measuring cylinder and the ruler (VaseScene.ts)
and the controls of the experiment (#49): hold "Наливать в мензурку" (a stream) or "По капле" and the jug pours into the
cylinder; "Перелить в вазу" pours the whole cylinder into the vase; the cylinder and the vase can be poured out. The page
never says how much water there is: the student reads it on the cylinder and on the ruler. Over the window: the full
screen button, the front view and the eye level with the water in the vase or in the cylinder.
Without WebGL the pouring still works (the table gets its columns), only the picture is missing.
Edit this file when the controls around the 3D window change.
Copy this file as a starting point for the 3D window of another olympiad topic.
*/

import { useEffect, useRef, useState } from "react";
import { VaseScene } from "./VaseScene";
import { canTransfer, CYLINDER_MAX_ML, fillCylinder, JUG_RATE, MAX_PORTIONS } from "./vase";
import { FullscreenButton, useFullscreen } from "../shared/Fullscreen";
import { TexText } from "../shared/Tex";
import { t } from "../shared/i18n";

type Props = {
  /** Water in the vase after each pour into it, ml (the last one is the water in the vase now). */
  pours: number[];
  /** Water in the cylinder now, ml. */
  cylinder: number;
  onCylinder: (ml: number) => void;
  onTransfer: () => void;
  onEmptyVase: () => void;
};

type Flow = keyof typeof JUG_RATE;

export function VaseStage({ pours, cylinder, onCylinder, onTransfer, onEmptyVase }: Props) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scene, setScene] = useState<VaseScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const fullscreen = useFullscreen(boxRef);
  // While the button is held the cylinder fills here, frame by frame; the page keeps it when the button is let go.
  const [live, setLive] = useState<number | null>(null);
  const flow = useRef<{ kind: Flow; ml: number; last: number; frame: number } | null>(null);
  const vase = pours.length ? pours[pours.length - 1] : 0;
  const inCylinder = live ?? cylinder;
  const shown = useRef<{ vase: number; transfers: number } | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;
    let created: VaseScene | null = null;
    try {
      created = new VaseScene(canvasRef.current, { onBusy: setBusy });
    } catch {
      setFailed(true);
      return;
    }
    setScene(created);
    return () => {
      shown.current = null;
      created?.dispose();
    };
  }, []);

  useEffect(() => {
    if (!scene) return;
    // A new pour into the vase is shown with the cylinder; a reload or "Вылить воду" sets the water at once.
    const before = shown.current;
    if (before && pours.length === before.transfers + 1 && vase > before.vase) scene.transfer(before.vase, vase);
    else if (!flow.current) scene.setWater(vase, cylinder);
    shown.current = { vase, transfers: pours.length };
    // Only a change of the vase moves the cylinder; the cylinder alone is set by the jug below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, vase, pours.length]);

  useEffect(() => {
    if (scene && !flow.current && !busy) scene.setJug(false, cylinder);
  }, [scene, cylinder, busy]);

  const stop = () => {
    const current = flow.current;
    if (!current) return;
    cancelAnimationFrame(current.frame);
    // The water runs until the very moment the button is let go, also when the browser draws frames rarely.
    current.ml = fillCylinder(current.ml, JUG_RATE[current.kind], (performance.now() - current.last) / 1000);
    flow.current = null;
    scene?.setJug(false, current.ml);
    setLive(null);
    onCylinder(current.ml);
  };

  const start = (kind: Flow) => {
    if (flow.current || busy || cylinder >= CYLINDER_MAX_ML) return;
    const step = (now: number) => {
      const current = flow.current;
      if (!current) return;
      current.ml = fillCylinder(current.ml, JUG_RATE[current.kind], (now - current.last) / 1000);
      current.last = now;
      scene?.setJug(true, current.ml);
      setLive(current.ml);
      if (current.ml >= CYLINDER_MAX_ML) stop();
      else current.frame = requestAnimationFrame(step);
    };
    flow.current = { kind, ml: cylinder, last: performance.now(), frame: requestAnimationFrame(step) };
    scene?.setJug(true, cylinder);
  };

  // Letting go anywhere stops the jug, also when the pointer left the button or the page lost focus.
  useEffect(() => {
    window.addEventListener("pointerup", stop);
    window.addEventListener("blur", stop);
    return () => {
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("blur", stop);
    };
  });

  const holdProps = (kind: Flow) => ({
    onPointerDown: (event: React.PointerEvent) => {
      event.preventDefault();
      start(kind);
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onKeyDown: (event: React.KeyboardEvent) => {
      if ((event.key === " " || event.key === "Enter") && !event.repeat) {
        event.preventDefault();
        start(kind);
      }
    },
    onKeyUp: (event: React.KeyboardEvent) => {
      if (event.key === " " || event.key === "Enter") stop();
    },
    onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
  });

  const full = inCylinder >= CYLINDER_MAX_ML - 0.01;
  const transferOk = !busy && live === null && canTransfer(vase, cylinder, pours.length);

  return (
    <div className={fullscreen.on ? "olymp-ruler olymp-full" : "olymp-ruler"} ref={boxRef}>
      <div className="olymp-dims olymp-pour">
        <button type="button" className="btn sm" disabled={busy || full} aria-pressed={flow.current?.kind === "stream"} {...holdProps("stream")}>
          {t("olymp.t22.pourJug")}
        </button>
        <button type="button" className="btn sm secondary" disabled={busy || full} aria-pressed={flow.current?.kind === "drops"} {...holdProps("drops")}>
          {t("olymp.t22.pourDrops")}
        </button>
        <button type="button" className="btn sm" disabled={!transferOk} onClick={onTransfer}>
          {t("olymp.t22.transfer")}
        </button>
        <button type="button" className="btn sm secondary" disabled={busy || live !== null || cylinder <= 0} onClick={() => onCylinder(0)}>
          {t("olymp.t22.emptyCylinder")}
        </button>
        <button type="button" className="btn sm secondary" disabled={busy || live !== null || pours.length === 0} onClick={onEmptyVase}>
          {t("olymp.t22.empty")}
        </button>
        <span className="olymp-poured" role="status">
          {full ? t("olymp.t22.cylinderFull") : pours.length >= MAX_PORTIONS ? t("olymp.t22.enough", { n: pours.length }) : t("olymp.t22.transfers", { n: pours.length })}
        </span>
      </div>
      <div className="olymp-stage olymp-vase-stage">
        <canvas ref={canvasRef} tabIndex={0} role="img" aria-label={t("olymp.t22.view")} />
        {failed ? <p className="no3d">{t("lab.noWebgl")}</p> : null}
        <FullscreenButton state={fullscreen} />
        {!failed && scene ? (
          <>
            <div className="stage-tools">
              <button type="button" className="btn secondary sm" onClick={() => scene.resetView()}>
                {t("lab.frontView")}
              </button>
              <button type="button" className="btn secondary sm" disabled={inCylinder <= 0} onClick={() => scene.eyeLevelCylinder()}>
                {t("olymp.t22.eyeCylinder")}
              </button>
              <button type="button" className="btn secondary sm" disabled={pours.length === 0} onClick={() => scene.eyeLevel()}>
                {t("olymp.t22.eyeLevel")}
              </button>
            </div>
            <span className="olymp-stage-tip" style={{ bottom: 12 }}>
              {t("olymp.t22.stageTip")}
            </span>
          </>
        ) : null}
      </div>
      <p className="muted small">
        <TexText text={t("olymp.t22.zeroHint")} />
      </p>
    </div>
  );
}
