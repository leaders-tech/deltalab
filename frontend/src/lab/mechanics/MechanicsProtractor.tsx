/* Graduated angle scale for the incline. Angles are read at the red indicator. */
import { t } from "../../shared/i18n";

export function MechanicsProtractor({ angle }: { angle: number }) {
  const point = (radius: number, degrees: number) => {
    const a = degrees * Math.PI / 180;
    return { x: 150 + radius * Math.cos(a), y: 145 - radius * Math.sin(a) };
  };
  const end = point(110, angle);
  return <section className="mechanics-controls">
    <h3>{t("mechanics.item.protractor")}</h3>
    <svg viewBox="0 0 300 165" role="img" aria-label={t("mechanics.item.protractor")} style={{ width: "100%", maxWidth: 360 }}>
      <path d="M 20 145 A 130 130 0 0 1 280 145 Z" fill="#e4eef0" fillOpacity=".8" stroke="#657b84" />
      {Array.from({ length: 19 }, (_, i) => {
        const value = i * 10, a = point(130, value), b = point(i % 3 === 0 ? 115 : 122, value), label = point(103, value);
        return <g key={value}><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#334b50" />{i % 3 === 0 && <text x={label.x} y={label.y + 3} textAnchor="middle" fontSize="10">{value}°</text>}</g>;
      })}
      <line x1="150" y1="145" x2={end.x} y2={end.y} stroke="#b33c37" strokeWidth="2" />
      <circle cx="150" cy="145" r="3" fill="#b33c37" />
    </svg>
  </section>;
}
