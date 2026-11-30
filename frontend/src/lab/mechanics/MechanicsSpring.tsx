/* Interactive vertical spring experiment. Edit with its physical setup; copy for a related apparatus. */
import { useEffect, useRef, useState } from "react";
import { t } from "../../shared/i18n";
import { SpringLoad, RubberLoad } from "./physics";
import { MechanicsInstruments } from "./MechanicsInstruments";

export function springMaxExtension(weights: number): number { return Math.max(0, .7 - .04 * weights); }
/** Stop the load at the table; the simple model does not simulate contact after impact. */
export function stepSpringToTable(model: SpringLoad | RubberLoad, dt: number, weights: number): boolean {
  model.step(dt);
  const limit = springMaxExtension(weights);
  if (model.state.position < limit) return false;
  model.state.position = limit;
  model.state.velocity = 0;
  return true;
}

export type SpringData = { kind: "spring" | "slinky" | "rubber"; weights: number };
export const defaultSpringData = (): SpringData => ({ kind: "spring", weights: 0 });
export function MechanicsSpring({ data, onChange, onMotion, hasWeights = false, showRuler = true, showStopwatch = true, weightsControlled = false }: { data: SpringData; onChange: (data: SpringData) => void; onMotion?: (position: number) => void; hasWeights?: boolean; showRuler?: boolean; showStopwatch?: boolean; weightsControlled?: boolean }) {
  const { kind, weights } = data;
  const [atTable, setAtTable] = useState(false);
  const [running, setRunning] = useState(false);
  const [motion, setMotion] = useState({ position: 0, velocity: 0, time: 0 });
  const model = useRef<SpringLoad | RubberLoad | null>(null);
  const reset = (count: number, type: "spring" | "slinky" | "rubber") => {
    setAtTable(false); setRunning(false); onChange({ weights: count, kind: type }); model.current = null;
    setMotion({ position: 0, velocity: 0, time: 0 }); onMotion?.(0);
  };
  useEffect(() => {
    if (!running) return;
    let last = performance.now(), frame = 0;
    const tick = (now: number) => {
      if (!model.current) return;
      const hit = stepSpringToTable(model.current, Math.max(0, Math.min((now - last) / 1000, 0.05)), weights); last = now;
      if (hit) { setAtTable(true); setRunning(false); }
      setMotion({ ...model.current.state }); onMotion?.(model.current.state.position);
      if (!hit) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick); return () => cancelAnimationFrame(frame);
  }, [running, onMotion, weights]);
  const start = () => {
    if (!model.current) model.current = (kind === "rubber" ? new RubberLoad(weights * .1, 15, .8) : new SpringLoad(weights * 0.1, kind === "spring" ? 20 : 10, 0.8));
    setRunning(true);
  };
  // One metre is 400 pixels. The zero mark is at the unextended end of the spring.
  const extension = motion.position * 400;
  const end = 90 + extension;
  const path = Array.from({ length: 25 }, (_, i) => `${i === 0 ? "M" : "L"} ${100 + (i === 0 || i === 24 ? 0 : i % 2 ? -12 : 12)} ${30 + (end - 30) * i / 24}`).join(" ");
  return <section className="mechanics-controls" aria-label={t("mechanics.spring.title")}>
    <h2>{t("mechanics.spring.title")}</h2>
    <p>{t("mechanics.spring.setupHint")}</p>{atTable && <p role="status">{t("mechanics.spring.tableStop")}</p>}
    <label>{t("mechanics.spring.kind")} <select value={kind} disabled={running} onChange={(event) => reset(weights, event.target.value as "spring" | "slinky" | "rubber")}><option value="spring">{t("mechanics.spring.spring")}</option><option value="slinky">{t("mechanics.spring.slinky")}</option><option value="rubber">{t("mechanics.item.rubber")}</option></select></label>
    <p>{t("mechanics.spring.weights")}: {weights} × 100 {t("mechanics.unit.gram")}</p>
    {!weightsControlled && <><button type="button" disabled={running || !hasWeights || weights >= 4} onClick={() => reset(weights + 1, kind)}>{t("mechanics.spring.add")}</button>{" "}
    <button type="button" disabled={running || weights === 0 || atTable} onClick={() => reset(weights - 1, kind)}>{t("mechanics.spring.remove")}</button>{" "}</>}
    <button type="button" disabled={running || weights === 0 || atTable} onClick={start}>{t("mechanics.spring.start")}</button>{" "}
    <button type="button" disabled={!running} onClick={() => setRunning(false)}>{t("mechanics.spring.pause")}</button>
    <svg viewBox="0 0 200 300" role="img" aria-label={t("mechanics.spring.apparatus")} style={{ display: "block", height: 300, maxWidth: "100%" }}>
      <defs><linearGradient id="spring-rainbow" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ed4b65" /><stop offset="25%" stopColor="#edb936" /><stop offset="50%" stopColor="#58b77d" /><stop offset="75%" stopColor="#4a92d3" /><stop offset="100%" stopColor="#b963cd" /></linearGradient></defs>
      <path d="M 50 20 H 150 M 100 20 V 30" stroke="#495e63" strokeWidth="5" />
      <path d={path} fill="none" stroke={kind === "slinky" ? "url(#spring-rainbow)" : kind === "rubber" ? "#df9252" : "#657b84"} strokeWidth="3" />
      {weights > 0 && <rect x="85" y={end} width="30" height={15 + weights * 5} rx="3" fill="#43565c" />}
      <path d="M 135 90 H 150" stroke="#ad443b" />
    </svg>
    <MechanicsInstruments key={`${kind}-${weights}`} position={motion.position} time={motion.time} running={running} showRuler={showRuler} showStopwatch={showStopwatch} />
  </section>;
}
