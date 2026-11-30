/* Shows a spring-balance reading as physical deflection. Edit with its calibration; copy for another force instrument. */
import { t } from "../../shared/i18n";

/** Ideal in-line spring balance, calibrated 0 to 10 N, with 0.2 N divisions. */
export function MechanicsForceGauge({ force }: { force: number }) {
  // Gauge pointer is limited by its physical end stop; it cannot measure beyond 10 N.
  const deflection = Math.max(0, Math.min(10, Number.isFinite(force) ? force : 0)) * 20;
  const end = 55 + deflection;
  const coil = Array.from({ length: 17 }, (_, i) => `${i ? "L" : "M"} ${85 + (i === 0 || i === 16 ? 0 : i % 2 ? -8 : 8)} ${35 + (end - 35) * i / 16}`).join(" ");
  return <svg viewBox="0 0 170 300" role="img" aria-label={t("mechanics.gauge.label")} style={{ height: 300, maxWidth: "100%" }}>
    <rect x="50" y="20" width="90" height="260" rx="8" fill="#f6efce" stroke="#77725e" />
    <path d={coil} fill="none" stroke="#64777e" strokeWidth="2" />
    <path d={`M 85 ${end} h 22 l -5 -4 m 5 4 l -5 4`} fill="none" stroke="#bd4437" strokeWidth="2" />
    {Array.from({ length: 51 }, (_, i) => <g key={i}><line x1="110" x2={i % 5 === 0 ? 122 : 117} y1={55 + i * 4} y2={55 + i * 4} stroke="#384444" />{i % 5 === 0 && <text x="125" y={58 + i * 4} fontSize="9">{i / 5}</text>}</g>)}
    <text x="127" y="275" fontSize="10">{t("mechanics.unit.newton")}</text>
  </svg>;
}
