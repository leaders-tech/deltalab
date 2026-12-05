/*
This file shows the 3D window of the lab and starts the lab engine for it. In stage 1 it turns equipment dragged in 3D
into setup changes (with the same rules as the equipment list) and shows hints and the name of the piece under the mouse.
The button in the top left corner opens the lab on the whole screen (#48, #49).
Edit this file when the 3D window, its hints, or its buttons change.
Copy this file as a starting point when another experiment needs its own 3D window.
*/

import { useEffect, useRef, useState } from "react";
import { LabEngine } from "../engine";
import { placeItem, removeItem, type Setup } from "../state";
import { FullscreenButton, type FullscreenState } from "../../shared/Fullscreen";
import { t } from "../../shared/i18n";

type Props = {
  setup: Setup;
  hidden: boolean;
  onEngine: (engine: LabEngine | null) => void;
  tip: string | null;
  /** Stage 1: equipment can be dragged from the table into the setup. */
  assembling: boolean;
  onSetupChange: (setup: Setup) => void;
  fullscreen?: FullscreenState;
};

const HINT_MS = 3500;

export function LabStage({ setup, hidden, onEngine, tip, assembling, onSetupChange, fullscreen }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);
  const [engine, setEngine] = useState<LabEngine | null>(null);
  const [failed, setFailed] = useState(false);
  const [hint, setHint] = useState<{ text: string; key: number } | null>(null);
  const [label, setLabel] = useState<string | null>(null);
  // The 3D callbacks live as long as the engine, so they read the newest setup and handler through refs.
  const setupRef = useRef(setup);
  const changeRef = useRef(onSetupChange);

  useEffect(() => {
    setupRef.current = setup;
    changeRef.current = onSetupChange;
  });

  useEffect(() => {
    if (!canvasRef.current) return;
    let created: LabEngine | null = null;
    try {
      created = new LabEngine(canvasRef.current);
    } catch {
      setFailed(true);
      return;
    }
    const showHint = (text: string) => setHint({ text, key: Date.now() });
    created.setAssemblyHandler({
      place: (item, options) => {
        const result = placeItem(setupRef.current, item, options);
        if ("error" in result) showHint(result.error);
        else changeRef.current(result.setup);
      },
      remove: (item) => changeRef.current(removeItem(setupRef.current, item)),
      hint: showHint,
      hover: (text, x, y) => {
        setLabel(text);
        if (labelRef.current) labelRef.current.style.transform = `translate(${Math.round(x + 14)}px, ${Math.round(y + 16)}px)`;
      },
    });
    setEngine(created);
    onEngine(created);
    return () => {
      onEngine(null);
      created?.dispose();
    };
    // The engine lives as long as the page. onEngine is a stable setter from the parent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engine?.setSetup(setup);
  }, [engine, setup]);

  useEffect(() => {
    engine?.setAssembling(assembling && !hidden);
    if (!assembling) setLabel(null);
  }, [engine, assembling, hidden]);

  useEffect(() => {
    if (!hint) return;
    const timer = window.setTimeout(() => setHint(null), HINT_MS);
    return () => window.clearTimeout(timer);
  }, [hint]);

  return (
    <div className={hidden ? "stage3d hidden" : "stage3d"}>
      <canvas ref={canvasRef} role="img" aria-label={t("lab.scene")} />
      {failed ? <p className="no3d">{t("lab.noWebgl")}</p> : null}
      {fullscreen ? <FullscreenButton state={fullscreen} /> : null}
      {!failed && engine ? (
        <div className="stage-tools">
          <button type="button" className="btn secondary sm" onClick={() => engine.scene.resetView()}>
            {assembling ? t("lab.wholeTable") : t("lab.frontView")}
          </button>
        </div>
      ) : null}
      {hint && !failed ? (
        <p key={hint.key} className="stage-hint" role="status">
          {hint.text}
        </p>
      ) : null}
      <span ref={labelRef} className="stage-label" hidden={!label || failed} aria-hidden="true">
        {label}
      </span>
      {tip && !failed ? <span className="stage-tip">{tip}</span> : null}
    </div>
  );
}
