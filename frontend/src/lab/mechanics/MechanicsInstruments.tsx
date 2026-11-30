/* Manual ruler and stopwatch for the mechanics bench. Edit when instrument behavior changes; copy for another instrument. */
import { useState } from "react";
import { t } from "../../shared/i18n";
import { fmt } from "../analysis";

export function MechanicsInstruments({ position, time, running, showRuler = true, showStopwatch = true }: { position: number; time: number; running: boolean; showRuler?: boolean; showStopwatch?: boolean }) {
  const [zoom, setZoom] = useState(false);
  const [center, setCenter] = useState(0);
  const [timing, setTiming] = useState(false);
  const [started, setStarted] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const reading = timing ? elapsed + Math.max(0, time - started) : elapsed;
  // The scale spans -60 to +60 cm; its pointer is drawn from the same position as the body.
  const start = zoom ? center / 100 - 0.05 : -0.6;
  const span = zoom ? 0.1 : 1.2;
  const pointer = 30 + (position - start) / span * 600;
  return <section aria-label={t("mechanics.instrument.title")}>
    <h3>{t("mechanics.instrument.title")}</h3>
    {showRuler && <>
    <p>{t("mechanics.instrument.rulerHint")}</p>
    <button type="button" onClick={() => setZoom(!zoom)}>{t(zoom ? "mechanics.instrument.normal" : "mechanics.instrument.zoom")}</button>
    {zoom && <label>{t("mechanics.instrument.shift")} <input type="range" min="-55" max="55" step="1" value={center} onChange={(event) => setCenter(Number(event.target.value))} /></label>}
    <svg viewBox="0 0 660 86" role="img" aria-label={t("mechanics.instrument.ruler")} style={{ width: "100%", maxWidth: 660 }}>
      <rect x="30" y="22" width="600" height="45" fill="#f5e8b2" stroke="#675c3e" />
      {Array.from({ length: zoom ? 101 : 121 }, (_, i) => { const x = 30 + i * 600 / (zoom ? 100 : 120); return <g key={i}><line x1={x} x2={x} y1="22" y2={i % 10 === 0 ? 42 : i % 5 === 0 ? 36 : 30} stroke="#322c1f" />{i % (zoom ? 10 : 20) === 0 && <text x={x} y="60" textAnchor="middle" fontSize="10">{zoom ? center - 5 + i / 10 : i - 60}</text>}</g>; })}
      {pointer >= 30 && pointer <= 630 && <path d={`M ${pointer} 2 l -6 12 h 12 Z M ${pointer} 14 V 22`} fill="#ba3c2e" stroke="#ba3c2e" />}
      <text x="635" y="60" fontSize="10">{t("mechanics.unit.cm")}</text>
    </svg>
    </>}
    {showStopwatch && <>
    <p>{t("mechanics.instrument.stopwatch")}: <output>{fmt(reading, 2)} {t("mechanics.unit.second")}</output></p>
    <button type="button" disabled={timing || !running} onClick={() => { setStarted(time); setTiming(true); }}>{t("mechanics.instrument.start")}</button>{" "}
    <button type="button" disabled={!timing} onClick={() => { setElapsed(reading); setTiming(false); }}>{t("mechanics.instrument.stop")}</button>{" "}
    <button type="button" onClick={() => { setElapsed(0); setStarted(time); setTiming(false); }}>{t("mechanics.instrument.reset")}</button>
    </>}
  </section>;
}
