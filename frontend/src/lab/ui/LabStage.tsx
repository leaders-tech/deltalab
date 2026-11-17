/*
This file shows the 3D window of the lab and starts the lab engine for it.
Edit this file when the 3D window, its hints, or its buttons change.
Copy this file as a starting point when another experiment needs its own 3D window.
*/

import { useEffect, useRef, useState } from "react";
import { LabEngine } from "../engine";
import type { Setup } from "../state";

type Props = {
  setup: Setup;
  hidden: boolean;
  onEngine: (engine: LabEngine | null) => void;
  tip: string | null;
};

export function LabStage({ setup, hidden, onEngine, tip }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [engine, setEngine] = useState<LabEngine | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!canvasRef.current) return;
    let created: LabEngine | null = null;
    try {
      created = new LabEngine(canvasRef.current);
    } catch {
      setFailed(true);
      return;
    }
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

  const nothing = !setup.stand;

  return (
    <div className={hidden ? "stage3d hidden" : "stage3d"}>
      <canvas ref={canvasRef} role="img" aria-label="3D-модель установки на лабораторном столе. Шар можно оттянуть мышью и отпустить." />
      {failed ? (
        <p className="no3d">3D-сцена не запустилась: браузер не поддерживает WebGL. Откройте DeltaLab в свежем Chrome, Edge, Firefox или Safari.</p>
      ) : null}
      {!failed && nothing ? (
        <div className="stage-empty">
          <div>
            <strong>Пустой лабораторный стол</strong>
            Начните со штатива в списке оборудования.
          </div>
        </div>
      ) : null}
      {!failed && engine ? (
        <div className="stage-tools">
          <button type="button" className="btn secondary sm" onClick={() => engine.scene.resetView()}>
            Вид спереди
          </button>
        </div>
      ) : null}
      {tip && !failed ? <span className="stage-tip">{tip}</span> : null}
    </div>
  );
}
