/*
This file is the 3D window of the topic § 2.2: the vase, the measuring cylinder and the ruler (VaseScene.ts), the buttons
to pour the next 40 ml and to pour the water out, and the buttons over the window: the front view and the eye level with
the water. Without WebGL the pouring still works (the table gets its columns), only the picture is missing.
Edit this file when the controls around the 3D window change.
Copy this file as a starting point for the 3D window of another olympiad topic.
*/

import { useEffect, useRef, useState } from "react";
import { VaseScene } from "./VaseScene";
import { MAX_PORTIONS, PORTION_ML } from "./vase";
import { TexText } from "../shared/Tex";
import { t } from "../shared/i18n";

type Props = {
  portions: number;
  onPour: () => void;
  onEmpty: () => void;
};

export function VaseStage({ portions, onPour, onEmpty }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scene, setScene] = useState<VaseScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const shown = useRef<number | null>(null);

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
    // Only one new portion is poured with the stream; a reload or "Вылить воду" sets the level at once.
    scene.setPortions(portions, shown.current !== null && portions === shown.current + 1);
    shown.current = portions;
  }, [scene, portions]);

  return (
    <div className="olymp-ruler">
      <div className="olymp-dims">
        <button type="button" className="btn sm" disabled={busy || portions >= MAX_PORTIONS} onClick={onPour}>
          {t("olymp.t22.pour", { ml: PORTION_ML })}
        </button>
        <button type="button" className="btn sm secondary" disabled={busy || portions === 0} onClick={onEmpty}>
          {t("olymp.t22.empty")}
        </button>
        <span className="olymp-poured" role="status">
          {portions >= MAX_PORTIONS
            ? t("olymp.t22.full", { ml: portions * PORTION_ML })
            : t("olymp.t22.poured", { ml: portions * PORTION_ML, n: portions, portion: PORTION_ML })}
        </span>
      </div>
      <div className="olymp-stage olymp-vase-stage">
        <canvas ref={canvasRef} tabIndex={0} role="img" aria-label={t("olymp.t22.view")} />
        {failed ? <p className="no3d">{t("lab.noWebgl")}</p> : null}
        {!failed && scene ? (
          <>
            <div className="stage-tools">
              <button type="button" className="btn secondary sm" onClick={() => scene.resetView()}>
                {t("lab.frontView")}
              </button>
              <button type="button" className="btn secondary sm" disabled={portions === 0} onClick={() => scene.eyeLevel()}>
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
