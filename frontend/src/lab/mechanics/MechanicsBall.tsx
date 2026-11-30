/* Controls a solid ball rolling along the track without slipping. Edit when the model changes. */
import { useEffect, useRef, useState } from "react";
import { t } from "../../shared/i18n";
import { BallMotion } from "./physics";
import { MechanicsInstruments } from "./MechanicsInstruments";
export type BallData = { angle: number };
export function MechanicsBall({ data, onChange, onMotion, showRuler, showStopwatch }: { data: BallData; onChange: (data: BallData) => void; onMotion: (position: number) => void; showRuler: boolean; showStopwatch: boolean }) {
  const [instrumentGeneration, setInstrumentGeneration] = useState(0);
  const [running, setRunning] = useState(false), [motion, setMotion] = useState({ position: .4, velocity: 0, time: 0 });
  const model = useRef<BallMotion | null>(null);
  useEffect(() => { if (!running) return; let last = performance.now(), frame = 0; const tick = (now: number) => { const ball = model.current; if (!ball) return; ball.step(Math.max(0, Math.min((now-last)/1000,.05))); last=now; setMotion({...ball.state}); onMotion(ball.state.position); if (Math.abs(ball.state.position) >= .6) { setRunning(false); return; } frame=requestAnimationFrame(tick); }; frame=requestAnimationFrame(tick); return () => cancelAnimationFrame(frame); }, [running,onMotion]);
  const reset = () => { setInstrumentGeneration((n) => n + 1); setRunning(false); model.current = null; setMotion({position:.4,velocity:0,time:0}); onMotion(.4); };
  return <section className="mechanics-controls" aria-label={t("mechanics.ball.title")}><h2>{t("mechanics.ball.title")}</h2><p>{t("mechanics.ball.hint")}</p><label>{t("mechanics.cartSetup.angle")} <input type="number" min="0" max="60" value={data.angle} disabled={running} onChange={(event) => { reset(); onChange({angle:Math.max(0, Math.min(60, Number(event.target.value)))}); }} /></label><button disabled={running || Math.abs(motion.position) >= .6} onClick={() => { if (!model.current) model.current = new BallMotion({ mass:.1, radius:.04, angle:data.angle*Math.PI/180, staticFriction:1, rollingResistance:0, drag:0, trackLength:1.2 }, {position:motion.position}); setRunning(true); }}>{t("mechanics.start")}</button> <button disabled={!running} onClick={() => setRunning(false)}>{t("mechanics.pause")}</button> <button onClick={reset}>{t("mechanics.cartSetup.reset")}</button><MechanicsInstruments key={instrumentGeneration} position={motion.position} time={motion.time} running={running} showRuler={showRuler} showStopwatch={showStopwatch}/></section>;
}
