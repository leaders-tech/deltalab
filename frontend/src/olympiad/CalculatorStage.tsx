/*
This file is the 3D window of the topic § 2.3: the calculator on the table (CalculatorScene.ts) with the number and the
error of the exercise on its display, the full screen button and the button that brings the view back.
Edit this file when the controls around the 3D window change.
Copy this file as a starting point for the 3D window of another olympiad topic.
*/

import { useEffect, useRef, useState } from "react";
import { CalculatorScene, type DisplayLine } from "./CalculatorScene";
import { FullscreenButton, useFullscreen } from "../shared/Fullscreen";
import { t } from "../shared/i18n";

type Props = { lines: DisplayLine[] };

export function CalculatorStage({ lines }: Props) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scene, setScene] = useState<CalculatorScene | null>(null);
  const [failed, setFailed] = useState(false);
  const fullscreen = useFullscreen(boxRef);

  useEffect(() => {
    if (!canvasRef.current) return;
    let created: CalculatorScene | null = null;
    try {
      created = new CalculatorScene(canvasRef.current);
    } catch {
      setFailed(true);
      return;
    }
    setScene(created);
    return () => created?.dispose();
  }, []);

  const key = lines.map((line) => `${line.symbol}${line.text}`).join("|");
  useEffect(() => {
    scene?.show(lines);
    // The display is drawn again only when its numbers change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, key]);

  return (
    <div className={fullscreen.on ? "olymp-ruler olymp-full" : "olymp-ruler"} ref={boxRef}>
      <div className="olymp-stage olymp-calc-stage">
        <canvas ref={canvasRef} tabIndex={0} role="img" aria-label={t("olymp.t23.view")} />
        {failed ? <p className="no3d">{t("lab.noWebgl")}</p> : null}
        <FullscreenButton state={fullscreen} />
        {!failed && scene ? (
          <>
            <div className="stage-tools">
              <button type="button" className="btn secondary sm" onClick={() => scene.resetView()}>
                {t("lab.frontView")}
              </button>
            </div>
            <span className="olymp-stage-tip" style={{ bottom: 12 }}>
              {t("olymp.t23.stageTip")}
            </span>
          </>
        ) : null}
      </div>
    </div>
  );
}
