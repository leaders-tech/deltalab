/* Controls a fixed or movable pulley on the shared bench. Edit with the pulley model; copy for a related setup. */
import { useEffect, useRef, useState } from "react";
import { t } from "../../shared/i18n";
import { PulleySystem } from "./physics";
import { MechanicsInstruments } from "./MechanicsInstruments";

export type PulleyData = { counterweight: number; load: number; ratio: 1 | 2 };
export const defaultPulleyData = (): PulleyData => ({ counterweight: 1, load: 2, ratio: 1 });
export function MechanicsPulley({ data, onChange, onMotion, showRuler = true, showStopwatch = true, weightsControlled = false }: {
  data: PulleyData; onChange: (data: PulleyData) => void; onMotion?: (position: number) => void; showRuler?: boolean; showStopwatch?: boolean; weightsControlled?: boolean;
}) {
  const [instrumentGeneration, setInstrumentGeneration] = useState(0);
  const [running, setRunning] = useState(false);
  const [motion, setMotion] = useState({ position: 0, velocity: 0, time: 0 });
  const model = useRef<PulleySystem | null>(null);
  const change = (value: PulleyData) => { setInstrumentGeneration((n) => n + 1); setRunning(false); model.current = null; setMotion({ position: 0, velocity: 0, time: 0 }); onMotion?.(0); onChange(value); };
  useEffect(() => {
    if (!running) return;
    let last = performance.now(), frame = 0;
    const tick = (now: number) => {
      if (!model.current) return;
      model.current.step(Math.max(0, Math.min((now - last) / 1000, .05))); last = now;
      setMotion({ ...model.current.state }); onMotion?.(model.current.state.position);
      // The table and support limit the available travel.
      if (Math.abs(model.current.state.position) >= .5) { setRunning(false); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, [running, onMotion]);
  const start = () => {
    if (!model.current) model.current = new PulleySystem({ counterweight: data.counterweight * .1, load: data.load * .1, ratio: data.ratio, radius: .05, inertia: .00005, damping: .02 });
    setRunning(true);
  };
  return <section className="mechanics-controls" aria-label={t("mechanics.pulleySetup.title")}>
    <h2>{t("mechanics.pulleySetup.title")}</h2><p>{t("mechanics.pulleySetup.hint")}</p>
    <select value={data.ratio} disabled={running} onChange={(event) => change({ ...data, ratio: Number(event.target.value) as 1 | 2 })}><option value={1}>{t("mechanics.pulleySetup.fixed")}</option><option value={2}>{t("mechanics.pulleySetup.movable")}</option></select>
    {!weightsControlled && (["counterweight", "load"] as const).map((name) => <label key={name}>{t(`mechanics.pulleySetup.${name}`)} <input type="number" min="1" max="5" step="1" disabled={running} value={data[name]} onChange={(event) => change({ ...data, [name]: Math.max(1, Math.min(5, Math.round(Number(event.target.value)) || 1)) })} /> × 100 {t("mechanics.unit.gram")}</label>)}
    <button type="button" disabled={running || data.counterweight <= 0 || data.load <= 0 || Math.abs(motion.position) >= .5} onClick={start}>{t("mechanics.pulleySetup.release")}</button>{" "}<button type="button" disabled={!running} onClick={() => setRunning(false)}>{t("mechanics.pulleySetup.pause")}</button>{" "}<button type="button" onClick={() => change(data)}>{t("mechanics.pulleySetup.reset")}</button>
    <MechanicsInstruments key={instrumentGeneration} position={motion.position} time={motion.time} running={running} showRuler={showRuler} showStopwatch={showStopwatch} />
  </section>;
}
