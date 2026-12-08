/*
This file is the 3D window of the topic § 2.2: the table with the vase, the jug, the measuring cylinder and the ruler
(VaseScene.ts) and the controls around it. Every object can be taken: the student holds the mouse button on it, carries
it, leans it with the arrow keys (Shift: slowly), turns it with Q and E, raises it with the wheel and lets go to put it
down. The jug is filled from the tap while it stands, the cylinder is filled from the jug and poured into the vase; what
has run into the vase when everything stands still again is one portion. The page never says how much water there is:
the student reads it on the cylinder and on the ruler. On a touch screen the buttons under the picture lean and turn the
body in the hand. Over the window: the full screen button, the "?" panel of the controls (lab3d/BenchHelp.tsx), the reset of
the camera and the eye level with the water; a hint follows the cursor.
Without WebGL the picture is missing and the table cannot be filled.
Edit this file when the controls around the 3D window change.
Copy this file as a starting point for the 3D window of another olympiad topic.
*/

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { VaseScene } from "./VaseScene";
import { loadPhysics, physicsLoaded } from "../lab3d/physics";
import { MAX_PORTIONS } from "./vase";
import type { CursorHint } from "../lab3d/Bench";
import { BenchHelp, CursorHintLabel } from "../lab3d/BenchHelp";
import { FullscreenButton, useFullscreen } from "../shared/Fullscreen";
import { TexText } from "../shared/Tex";
import { t, type Key } from "../shared/i18n";

type Props = {
  /** Water in the vase and in the cylinder now, ml. */
  vase: number;
  cylinder: number;
  /** The number of portions in the table. */
  portions: number;
  /** Everything stands still again: this much water is in the vase and in the cylinder. */
  onSettle: (water: { vase: number; cylinder: number }) => void;
  onEmptyVase: () => void;
  onEmptyCylinder: () => void;
};

const NAMES: Record<string, Key> = {
  vase: "olymp.t22.nameVase",
  jug: "olymp.t22.nameJug",
  cylinder: "olymp.t22.nameCylinder",
  ruler: "olymp.t22.nameRuler",
};

export function VaseStage({ vase, cylinder, portions, onSettle, onEmptyVase, onEmptyCylinder }: Props) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scene, setScene] = useState<VaseScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [holding, setHolding] = useState<string | null>(null);
  const [hint, setHint] = useState<{ hint: CursorHint | null; at: { x: number; y: number } | null }>({ hint: null, at: null });
  const fullscreen = useFullscreen(boxRef);
  // The scene is made once; it calls the newest handler through this.
  const settleRef = useRef(onSettle);

  useEffect(() => {
    settleRef.current = onSettle;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let created: VaseScene | null = null;
    let gone = false;
    // The physics engine is loaded once (WebAssembly); the table is built when it is there.
    const make = () => {
      if (gone) return;
      try {
        created = new VaseScene(canvas, { onSettle: (water) => settleRef.current(water), onHold: setHolding, onHint: (hint, at) => setHint({ hint, at }) });
      } catch {
        setFailed(true);
        return;
      }
      setScene(created);
    };
    if (physicsLoaded()) make();
    else loadPhysics().then(make, () => !gone && setFailed(true));
    return () => {
      gone = true;
      created?.dispose();
    };
  }, []);

  // The water saved by the page (or set by "empty") is shown; the water the scene reports comes back equal and changes nothing.
  useEffect(() => {
    scene?.setLiquid(vase, cylinder);
  }, [scene, vase, cylinder]);

  const touch = (x: number, z: number, turn: number) => ({
    onPointerDown: (event: ReactPointerEvent) => {
      event.preventDefault();
      scene?.setTouch(x, z, turn);
    },
    onPointerUp: () => scene?.setTouch(0, 0, 0),
    onPointerCancel: () => scene?.setTouch(0, 0, 0),
    onPointerLeave: () => scene?.setTouch(0, 0, 0),
    onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
  });

  return (
    <div className={fullscreen.on ? "olymp-ruler olymp-full" : "olymp-ruler"} ref={boxRef}>
      <div className="olymp-dims olymp-pour">
        <button type="button" className="btn sm secondary" disabled={!scene} onClick={() => scene?.resetTable()}>
          {t("olymp.t22.resetTable")}
        </button>
        <button type="button" className="btn sm secondary" disabled={cylinder <= 0} onClick={onEmptyCylinder}>
          {t("olymp.t22.emptyCylinder")}
        </button>
        <button type="button" className="btn sm secondary" disabled={vase <= 0 && portions === 0} onClick={onEmptyVase}>
          {t("olymp.t22.empty")}
        </button>
        <span className="olymp-poured" role="status">
          {holding
            ? t("olymp.t22.holding", { name: t(NAMES[holding] ?? "olymp.t22.nameVase") })
            : portions >= MAX_PORTIONS
              ? t("olymp.t22.enough", { n: portions })
              : t("olymp.t22.transfers", { n: portions })}
        </span>
      </div>
      <div className="olymp-stage olymp-vase-stage">
        <canvas ref={canvasRef} tabIndex={0} role="img" aria-label={t("olymp.t22.view")} />
        {failed ? <p className="no3d">{t("lab.noWebgl")}</p> : null}
        <FullscreenButton state={fullscreen} />
        <CursorHintLabel hint={hint.hint} at={hint.at} />
        {!failed && scene ? (
          <>
            <div className="stage-tools">
              <BenchHelp />
              <button type="button" className="btn secondary sm" title="Home" onClick={() => scene.resetView()}>
                {t("lab3d.resetCamera")}
              </button>
              <button type="button" className="btn secondary sm" disabled={cylinder <= 0} onClick={() => scene.eyeLevelCylinder()}>
                {t("olymp.t22.eyeCylinder")}
              </button>
              <button type="button" className="btn secondary sm" disabled={vase <= 0} onClick={() => scene.eyeLevel()}>
                {t("olymp.t22.eyeLevel")}
              </button>
            </div>
            <div className="olymp-touch" aria-label={t("olymp.t22.touchLabel")}>
              <button type="button" className="btn secondary sm" {...touch(-1, 0, 0)} aria-label={t("olymp.t22.leanLeft")}>
                ◀
              </button>
              <button type="button" className="btn secondary sm" {...touch(1, 0, 0)} aria-label={t("olymp.t22.leanRight")}>
                ▶
              </button>
              <button type="button" className="btn secondary sm" {...touch(0, 0, -1)} aria-label={t("olymp.t22.turnLeft")}>
                ⟲
              </button>
              <button type="button" className="btn secondary sm" {...touch(0, 0, 1)} aria-label={t("olymp.t22.turnRight")}>
                ⟳
              </button>
            </div>
            <span className="olymp-stage-tip" style={{ bottom: 12 }}>
              {t("olymp.t22.stageTip")}
            </span>
          </>
        ) : null}
      </div>
      <p className="muted small">{t("olymp.t22.keysHint")}</p>
      <p className="muted small">
        <TexText text={t("olymp.t22.zeroHint")} />
      </p>
    </div>
  );
}
