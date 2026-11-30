/* Controls a rolling cart on the shared track. Edit with the cart model; copy for related bench motion. */
import { useEffect, useRef, useState } from "react";
import { t } from "../../shared/i18n";
import { CartMotion } from "./physics";
import { MechanicsInstruments } from "./MechanicsInstruments";

export type CartData = { angle: number; force: number };
export const defaultCartData = (): CartData => ({ angle: 5, force: 0 });
export function MechanicsCart({ data, onChange, onMotion, addedMass = 0, showRuler = true, showStopwatch = true }: {
  data: CartData; onChange: (data: CartData) => void; onMotion?: (position: number) => void; addedMass?: number; showRuler?: boolean; showStopwatch?: boolean;
}) {
  const [instrumentGeneration, setInstrumentGeneration] = useState(0);
  const [running, setRunning] = useState(false);
  const [motion, setMotion] = useState({ position: .4, velocity: 0, time: 0 });
  const model = useRef<CartMotion | null>(null);
  const reset = (value: CartData) => { setInstrumentGeneration((n) => n + 1); setRunning(false); model.current = null; setMotion({ position: .4, velocity: 0, time: 0 }); onMotion?.(.4); onChange(value); };
  useEffect(() => {
    if (!running) return;
    let last = performance.now(), frame = 0;
    const tick = (now: number) => {
      if (!model.current) return;
      model.current.step(Math.max(0, Math.min((now - last) / 1000, .05))); last = now;
      setMotion({ ...model.current.state }); onMotion?.(model.current.state.position);
      if (Math.abs(model.current.state.position) >= .6) { setRunning(false); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, [running, onMotion]);
  const start = () => {
    if (!model.current) model.current = new CartMotion({ mass: .4 + addedMass, wheels: 4, wheelInertia: .000004, wheelRadius: .025, angle: data.angle * Math.PI / 180, rollingResistance: .015, drag: .02, appliedForce: data.force, trackLength: 1.2 }, { position: .4 });
    setRunning(true);
  };
  return <section className="mechanics-controls" aria-label={t("mechanics.cartSetup.title")}>
    <h2>{t("mechanics.cartSetup.title")}</h2><p>{t("mechanics.cartSetup.hint")}</p>
    <label>{t("mechanics.cartSetup.angle")} <input type="number" value={data.angle} min="0" max="30" step="1" disabled={running} onChange={(event) => reset({ ...data, angle: Math.max(0, Math.min(30, Number(event.target.value) || 0)) })} />°</label>
    <label>{t("mechanics.cartSetup.force")} <input type="number" value={data.force} min="-5" max="5" step=".1" disabled={running} onChange={(event) => reset({ ...data, force: Math.max(-5, Math.min(5, Number(event.target.value) || 0)) })} /> {t("mechanics.unit.newton")}</label>
    <button type="button" disabled={running || Math.abs(motion.position) >= .6} onClick={start}>{t("mechanics.cartSetup.release")}</button>{" "}<button type="button" disabled={!running} onClick={() => setRunning(false)}>{t("mechanics.cartSetup.pause")}</button>{" "}<button type="button" onClick={() => reset(data)}>{t("mechanics.cartSetup.reset")}</button>
    <MechanicsInstruments key={instrumentGeneration} position={motion.position} time={motion.time} running={running} showRuler={showRuler} showStopwatch={showStopwatch} />
  </section>;
}
