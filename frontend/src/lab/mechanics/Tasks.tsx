/* Provides the four manual mechanics assignments and records. Edit when the tasks change; copy for another self-directed experiment. */
import { t, type Key } from "../../shared/i18n";
import { TexText } from "../../shared/TexView";

export const taskIds = ["spring", "friction", "lever", "incline"] as const;
export type TaskData = {
  columns: { name: string; unit: string }[];
  rows: string[][];
  points: { x: string; y: string }[];
  anchors: { x: string; y: string }[];
  axisX: string;
  axisY: string;
  xmax: string;
  ymax: string;
  value: string;
  unit: string;
  conclusion: string;
};
export function defaultTaskData(): TaskData {
  return {
    columns: [],
    rows: [],
    points: [],
    anchors: [
      { x: "", y: "" },
      { x: "", y: "" },
    ],
    axisX: "",
    axisY: "",
    xmax: "",
    ymax: "",
    value: "",
    unit: "",
    conclusion: "",
  };
}
const key = (id: string, part: string) => `mechanics.${id}.${part}` as Key;
const number = (s: string) => (s.trim() ? Number(s.replace(",", ".")) : NaN);

export function MechanicsTasks({ taskId, data, onChange }: { taskId: string; data: TaskData; onChange: (data: TaskData) => void }) {
  if (!taskIds.some((id) => id === taskId)) return null;
  const change = (patch: Partial<TaskData>) => onChange({ ...data, ...patch });
  const xmax = number(data.xmax),
    ymax = number(data.ymax);
  return (
    <section className="mechanics-tasks">
      <h2>{t(`mechanics.task.${taskId}` as Key)}</h2>
      <h3>{t("mechanics.equipment")}</h3>
      <p>
        <TexText text={t(key(taskId, "equipment"))} />
      </p>
      <h3>{t("mechanics.assignment")}</h3>
      <p>
        <TexText text={t(key(taskId, "assignment"))} />
      </p>
      <details>
        <summary>{t("mechanics.hints")}</summary>
        <p>
          <TexText text={t(key(taskId, "hint"))} />
        </p>
      </details>
      {data.value.trim() && data.unit.trim() && data.conclusion.trim() && (
        <details>
          <summary>{t("mechanics.example")}</summary>
          <p>
            <TexText text={t(key(taskId, "example"))} />
          </p>
        </details>
      )}
      <h3>{t("mechanics.table")}</h3>
      {data.columns.map((column, j) => (
        <div className="v2-inline" key={j}>
          <label>
            {t("mechanics.column")} {j + 1}
            <input value={column.name} onChange={(e) => change({ columns: data.columns.map((c, n) => (n === j ? { ...c, name: e.target.value } : c)) })} />
          </label>
          <label>
            {t("mechanics.unit")}
            <input value={column.unit} onChange={(e) => change({ columns: data.columns.map((c, n) => (n === j ? { ...c, unit: e.target.value } : c)) })} />
          </label>
          <button
            type="button"
            onClick={() => change({ columns: data.columns.filter((_, n) => n !== j), rows: data.rows.map((row) => row.filter((_, n) => n !== j)) })}
          >
            {t("mechanics.delete")}
          </button>
        </div>
      ))}
      <button type="button" onClick={() => change({ columns: [...data.columns, { name: "", unit: "" }], rows: data.rows.map((row) => [...row, ""]) })}>
        {t("mechanics.addColumn")}
      </button>
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead>
            <tr>
              {data.columns.map((column, i) => (
                <th key={i}>
                  {column.name} {column.unit && `(${column.unit})`}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row, i) => (
              <tr key={i}>
                {data.columns.map((column, j) => (
                  <td key={j}>
                    <input
                      aria-label={`${column.name || t("mechanics.column")} ${i + 1}`}
                      value={row[j] ?? ""}
                      onChange={(e) => change({ rows: data.rows.map((r, n) => (n === i ? r.map((v, k) => (k === j ? e.target.value : v)) : r)) })}
                    />
                  </td>
                ))}
                <td>
                  <button type="button" onClick={() => change({ rows: data.rows.filter((_, n) => n !== i) })}>
                    {t("mechanics.delete")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" disabled={!data.columns.length} onClick={() => change({ rows: [...data.rows, data.columns.map(() => "")] })}>
        {t("mechanics.addRow")}
      </button>
      <h3>{t("mechanics.graph")}</h3>
      <p>
        <TexText text={t(key(taskId, "graph"))} />
      </p>
      <div className="v2-inline">
        <label>
          {t("mechanics.axisX")} <input value={data.axisX} onChange={(e) => change({ axisX: e.target.value })} />
        </label>
        <label>
          {t("mechanics.axisY")} <input value={data.axisY} onChange={(e) => change({ axisY: e.target.value })} />
        </label>
      </div>
      <div className="v2-inline">
        <label>
          {t("mechanics.maxX")} <input inputMode="decimal" value={data.xmax} onChange={(e) => change({ xmax: e.target.value })} />
        </label>
        <label>
          {t("mechanics.maxY")} <input inputMode="decimal" value={data.ymax} onChange={(e) => change({ ymax: e.target.value })} />
        </label>
      </div>
      <svg viewBox="0 0 360 230" role="img" aria-label={t("mechanics.graph")} style={{ width: "100%", maxWidth: 500 }}>
        <rect x="40" y="10" width="300" height="180" fill="white" stroke="#88939d" />
        {Array.from({ length: 6 }, (_, i) => (
          <g key={i}>
            <line x1={40 + i * 60} y1="10" x2={40 + i * 60} y2="190" stroke="#e3e8eb" />
            <line x1="40" y1={10 + i * 36} x2="340" y2={10 + i * 36} stroke="#e3e8eb" />
            {xmax > 0 && (
              <text x={40 + i * 60} y="201" textAnchor="middle" fontSize="8">
                {Number(((xmax * i) / 5).toPrecision(3))}
              </text>
            )}
            {ymax > 0 && (
              <text x="37" y={193 - i * 36} textAnchor="end" fontSize="8">
                {Number(((ymax * i) / 5).toPrecision(3))}
              </text>
            )}
          </g>
        ))}
        {xmax > 0 && ymax > 0 && data.anchors.length === 2 && data.anchors.every((p) => Number.isFinite(number(p.x)) && Number.isFinite(number(p.y))) && (
          <line
            x1={40 + (300 * number(data.anchors[0].x)) / xmax}
            y1={190 - (180 * number(data.anchors[0].y)) / ymax}
            x2={40 + (300 * number(data.anchors[1].x)) / xmax}
            y2={190 - (180 * number(data.anchors[1].y)) / ymax}
            stroke="#1d6bc1"
          />
        )}
        {xmax > 0 &&
          ymax > 0 &&
          data.points.map((p, i) => {
            const x = number(p.x),
              y = number(p.y);
            return Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x <= xmax && y <= ymax ? (
              <circle key={i} cx={40 + (300 * x) / xmax} cy={190 - (180 * y) / ymax} r="4" fill="#6147b8" />
            ) : null;
          })}
        <text x="190" y="225" textAnchor="middle">
          {data.axisX || "X"}
        </text>
        <text x="14" y="20">
          {data.axisY || "Y"}
        </text>
      </svg>
      {data.points.map((p, i) => (
        <div className="v2-inline" key={i}>
          {(["x", "y"] as const).map((axis) => (
            <label key={axis}>
              {axis.toUpperCase()} {i + 1}
              <input
                inputMode="decimal"
                value={p[axis]}
                onChange={(e) => change({ points: data.points.map((q, n) => (n === i ? { ...q, [axis]: e.target.value } : q)) })}
              />
            </label>
          ))}
          <button type="button" onClick={() => change({ points: data.points.filter((_, n) => n !== i) })}>
            {t("mechanics.delete")}
          </button>
        </div>
      ))}
      <button type="button" onClick={() => change({ points: [...data.points, { x: "", y: "" }] })}>
        {t("mechanics.addPoint")}
      </button>
      <h3>{t("mechanics.line")}</h3>
      {data.anchors.map((p, i) => (
        <div className="v2-inline" key={i}>
          {(["x", "y"] as const).map((axis) => (
            <label key={axis}>
              {axis.toUpperCase()} {i + 1}
              <input
                inputMode="decimal"
                value={p[axis]}
                onChange={(e) => change({ anchors: data.anchors.map((q, n) => (n === i ? { ...q, [axis]: e.target.value } : q)) })}
              />
            </label>
          ))}
        </div>
      ))}
      <h3>{t("mechanics.result")}</h3>
      <div className="v2-inline">
        <label>
          {t("mechanics.value")} <input value={data.value} onChange={(e) => change({ value: e.target.value })} />
        </label>
        <label>
          {t("mechanics.unit")} <input value={data.unit} onChange={(e) => change({ unit: e.target.value })} />
        </label>
      </div>
      <label>
        {t("mechanics.conclusion")}
        <textarea value={data.conclusion} onChange={(e) => change({ conclusion: e.target.value })} />
      </label>
    </section>
  );
}
