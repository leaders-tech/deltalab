/* Rulers for measured incline travel and lever arms. Edit with their geometry; copy for a related instrument. */
import { useState } from "react";
import { t } from "../../shared/i18n";

type Mark = { position: number; angle: number };
export function MechanicsGeometryRulers({ angle, armLeft, armRight, incline, lever, position, connected }: { angle: number; armLeft: number; armRight: number; incline: boolean; lever: boolean; position: number; connected: boolean }) {
  const [first, setFirst] = useState<Mark | null>(null);
  const [second, setSecond] = useState<Mark | null>(null);
  const markers = [first, second].map((mark) => mark?.angle === angle ? mark : null);
  const colors = ["#276d9b", "#ba3c2e"];
  const mark = () => ({ position, angle });
  return <section className="mechanics-controls">
    {incline && <>
      <p>{t("mechanics.pathMarks.hint")}</p>
      <button type="button" disabled={!connected} onClick={() => { setFirst(mark()); setSecond(null); }}><span aria-hidden="true" style={{color: colors[0]}}>● </span>{t("mechanics.pathMarks.first")}</button>{" "}
      <button type="button" disabled={!connected || !markers[0]} onClick={() => setSecond(mark())}><span aria-hidden="true" style={{color: colors[1]}}>● </span>{t("mechanics.pathMarks.second")}</button>
      <h3>{t("mechanics.heightRuler")}</h3>
      <svg viewBox="0 0 180 310" role="img" aria-label={t("mechanics.heightRuler")} style={{height: 300, maxWidth:"100%"}}>
        <rect x="45" y="20" width="50" height="260" fill="#f5e8b2" stroke="#675c3e" />
        {Array.from({length: 14}, (_,i) => <g key={i}><line x1="45" x2={i % 5 === 0 ? 66 : 57} y1={280-i*20} y2={280-i*20} stroke="#322c1f"/><text x="72" y={284-i*20} fontSize="9">{i*10}</text></g>)}
        {markers.map((point, i) => point && <path key={i} data-mark={`height-${i + 1}`} d={`M 35 ${280-(point.position+.65)*Math.sin(angle*Math.PI/180)*200} h 70`} stroke={colors[i]} strokeWidth="2"/>)}
        <text x="103" y="285" fontSize="10">{t("mechanics.unit.cm")}</text>
      </svg>
      <p>{t("mechanics.lengthRuler")}</p>
      <svg viewBox="0 0 340 70" role="img" aria-label={t("mechanics.lengthRuler")} style={{width:"100%"}}>
        <rect x="20" y="15" width="260" height="30" fill="#f5e8b2" stroke="#675c3e"/>
        {Array.from({length: 14},(_,i)=><g key={i}><line x1={20+i*20} x2={20+i*20} y1="15" y2={i%5===0?30:24} stroke="#322c1f"/><text x={20+i*20} y="58" fontSize="8" textAnchor="middle">{i*10}</text></g>)}
        {markers.map((point, i) => point && <path key={i} data-mark={`path-${i + 1}`} d={`M ${20+(point.position+.65)*200} 5 V 15`} stroke={colors[i]} strokeWidth="2"/>)}
      </svg>
    </>}
    {lever && <><h3>{t("mechanics.armRuler")}</h3><svg viewBox="0 0 300 75" role="img" aria-label={t("mechanics.armRuler")} style={{width:"100%"}}><rect x="20" y="20" width="240" height="30" fill="#f5e8b2" stroke="#675c3e"/>{Array.from({length:13},(_,i)=><g key={i}><line x1={20+i*20} x2={20+i*20} y1="20" y2={i%5===0?34:29} stroke="#322c1f"/><text x={20+i*20} y="63" textAnchor="middle" fontSize="8">{Math.abs(i-6)*10}</text></g>)}<path d={`M ${140-armLeft*2} 8 V 20 M ${140+armRight*2} 8 V 20`} stroke="#ba3c2e" strokeWidth="2"/><path d="M 140 15 V 50" stroke="#536b75" strokeWidth="2"/></svg></>}
  </section>;
}
