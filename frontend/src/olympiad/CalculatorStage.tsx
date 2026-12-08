/*
This file is the 3D window of the topic § 2.3: the lab table with the calculator, the slip with the numbers of the exercise
and the pencil (CalculatorScene.ts) and the controls around it. The keys of the calculator are pressed with the mouse (or
the keyboard when the picture has the focus), and every thing can be taken by holding the mouse button on it, carried,
leaned with the arrow keys, turned with Q and E, raised with the wheel and put down. On a touch screen the buttons under
the picture lean and turn the thing in the hand. Over the window: the full screen button, the "?" panel of the controls, the reset of the camera and the close up
of the keys. Without WebGL the picture is missing.
Edit this file when the controls around the 3D window change.
Copy this file as a starting point for the 3D window of another olympiad topic.
*/

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { CalculatorScene, type DisplayLine } from "./CalculatorScene";
import { loadPhysics, physicsLoaded } from "../lab3d/physics";
import type { CursorHint } from "../lab3d/Bench";
import { BenchHelp, CursorHintLabel } from "../lab3d/BenchHelp";
import { FullscreenButton, useFullscreen } from "../shared/Fullscreen";
import { t, type Key } from "../shared/i18n";

type Props = { lines: DisplayLine[] };

const NAMES: Record<string, Key> = {
  calculator: "olymp.t23.nameCalculator",
  slip: "olymp.t23.nameSlip",
  pencil: "olymp.t23.namePencil",
};

export function CalculatorStage({ lines }: Props) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scene, setScene] = useState<CalculatorScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [holding, setHolding] = useState<string | null>(null);
  const [hint, setHint] = useState<{ hint: CursorHint | null; at: { x: number; y: number } | null }>({ hint: null, at: null });
  const fullscreen = useFullscreen(boxRef);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let created: CalculatorScene | null = null;
    let gone = false;
    // The physics engine is loaded once (WebAssembly); the table is built when it is there.
    const make = () => {
      if (gone) return;
      try {
        created = new CalculatorScene(canvas, { onHold: setHolding, onHint: (hint, at) => setHint({ hint, at }) });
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

  const key = lines.map((line) => `${line.symbol}${line.text}`).join("|");
  useEffect(() => {
    scene?.setSlip(lines);
    // The slip is drawn again only when its numbers change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, key]);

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
        <span className="olymp-poured" role="status">
          {holding ? t("olymp.t22.holding", { name: t(NAMES[holding] ?? "olymp.t23.nameCalculator") }) : ""}
        </span>
      </div>
      <div className="olymp-stage olymp-calc-stage">
        <canvas ref={canvasRef} tabIndex={0} role="img" aria-label={t("olymp.t23.view")} />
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
              <button type="button" className="btn secondary sm" onClick={() => scene.closeUp()}>
                {t("olymp.t23.closeUp")}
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
              {t("olymp.t23.stageTip")}
            </span>
          </>
        ) : null}
      </div>
      <p className="muted small">{t("olymp.t23.keysHint")}</p>
    </div>
  );
}
