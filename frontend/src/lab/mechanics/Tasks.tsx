/* Provides the four manual mechanics assignments and records. Edit when the tasks change; copy for another self-directed experiment. */
import { t, type Key } from "../../shared/i18n";
import { TexText } from "../../shared/TexView";
import { CELLS_X, CELLS_Y, cellValue, tick } from "../spatial/ManualChart";

export const taskIds = ["spring", "friction", "lever", "incline"] as const;
export type TaskData = {
  columns: { name: string; unit: string }[];
  rows: string[][];
  points: { x: string; y: string }[];
  anchors: { x: string; y: string }[];
  axisX: string;
  axisY: string;
  /** Value of one big graph-paper cell on each axis, chosen by the student ("" = not chosen yet), as in the pendulum lab. */
  xcell: string;
  ycell: string;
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
    xcell: "",
    ycell: "",
    value: "",
    unit: "",
    conclusion: "",
  };
}
const key = (id: string, part: string) => `mechanics.${id}.${part}` as Key;
const number = (s: string) => (s.trim() ? Number(s.replace(",", ".")) : NaN);

/** Saved task records: fills missing fields and turns the old "X/Y maximum" into the value of one cell. */
export function normalizeTaskData(raw: unknown): TaskData {
  const saved = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const { xmax, ymax, ...kept } = saved;
  const data = { ...defaultTaskData(), ...kept } as TaskData;
  const cell = (value: unknown, cells: number) => {
    const n = typeof value === "string" ? number(value) : NaN;
    return Number.isFinite(n) && n > 0 ? String(Number((n / cells).toPrecision(6))) : "";
  };
  if (!("xcell" in saved) && (xmax !== undefined || ymax !== undefined)) {
    data.xcell = cell(xmax, CELLS_X);
    data.ycell = cell(ymax, CELLS_Y);
  }
  return data;
}

// The graph paper: the same 10 × 5 big cells as in the pendulum lab, each split into 5 small ones.
const LEFT = 50;
const RIGHT = 350;
const CELL = (RIGHT - LEFT) / CELLS_X;
const TOP = 20;
const BOTTOM = TOP + CELL * CELLS_Y;

export function MechanicsTasks({ taskId, data: saved, onChange }: { taskId: string; data: TaskData; onChange: (data: TaskData) => void }) {
  if (!taskIds.some((id) => id === taskId)) return null;
  const data = normalizeTaskData(saved);
  const change = (patch: Partial<TaskData>) => onChange({ ...data, ...patch });
  const xcell = cellValue(data.xcell),
    ycell = cellValue(data.ycell),
    scaled = xcell !== null && ycell !== null,
    xmax = (xcell ?? 1) * CELLS_X,
    ymax = (ycell ?? 1) * CELLS_Y;
  const px = (x: number) => LEFT + (x / xmax) * (RIGHT - LEFT),
    py = (y: number) => BOTTOM - (y / ymax) * (BOTTOM - TOP);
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
      <p className="manual-chart-help">{t("v2.scaleHelp", { x: CELLS_X, y: CELLS_Y })}</p>
      <div className="v2-inline">
        <label>
          {t("v2.cellX")}{" "}
          <input
            inputMode="decimal"
            value={data.xcell}
            placeholder={t("v2.cellPlaceholder")}
            aria-invalid={data.xcell !== "" && xcell === null}
            onChange={(e) => change({ xcell: e.target.value })}
          />
        </label>
        <label>
          {t("v2.cellY")}{" "}
          <input
            inputMode="decimal"
            value={data.ycell}
            placeholder={t("v2.cellPlaceholder")}
            aria-invalid={data.ycell !== "" && ycell === null}
            onChange={(e) => change({ ycell: e.target.value })}
          />
        </label>
      </div>
      <svg viewBox="0 0 370 225" role="img" aria-label={t("mechanics.graph")} style={{ width: "100%", maxWidth: 500 }}>
        <rect x={LEFT} y={TOP} width={RIGHT - LEFT} height={BOTTOM - TOP} fill="white" stroke="#88939d" />
        {Array.from({ length: CELLS_X * 5 + 1 }, (_, i) => (
          <line key={`x${i}`} x1={LEFT + (i * CELL) / 5} y1={TOP} x2={LEFT + (i * CELL) / 5} y2={BOTTOM} stroke={i % 5 ? "#eef1f3" : "#d5dde2"} />
        ))}
        {Array.from({ length: CELLS_Y * 5 + 1 }, (_, i) => (
          <line key={`y${i}`} x1={LEFT} y1={BOTTOM - (i * CELL) / 5} x2={RIGHT} y2={BOTTOM - (i * CELL) / 5} stroke={i % 5 ? "#eef1f3" : "#d5dde2"} />
        ))}
        {xcell !== null &&
          Array.from({ length: CELLS_X + 1 }, (_, i) => (
            <text key={`tx${i}`} x={LEFT + i * CELL} y={BOTTOM + 12} textAnchor="middle" fontSize="8">
              {tick(xcell * i)}
            </text>
          ))}
        {ycell !== null &&
          Array.from({ length: CELLS_Y + 1 }, (_, i) => (
            <text key={`ty${i}`} x={LEFT - 4} y={BOTTOM - i * CELL + 3} textAnchor="end" fontSize="8">
              {tick(ycell * i)}
            </text>
          ))}
        {scaled ? (
          <>
            {data.anchors.length === 2 && data.anchors.every((p) => Number.isFinite(number(p.x)) && Number.isFinite(number(p.y))) && (
              <line
                x1={px(number(data.anchors[0].x))}
                y1={py(number(data.anchors[0].y))}
                x2={px(number(data.anchors[1].x))}
                y2={py(number(data.anchors[1].y))}
                stroke="#1d6bc1"
              />
            )}
            {data.points.map((p, i) => {
              const x = number(p.x),
                y = number(p.y);
              return Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x <= xmax && y <= ymax ? (
                <circle key={i} cx={px(x)} cy={py(y)} r="4" fill="#6147b8" />
              ) : null;
            })}
          </>
        ) : (
          <text x={(LEFT + RIGHT) / 2} y={(TOP + BOTTOM) / 2} textAnchor="middle" fontSize="10" fill="#5a7068">
            {t("v2.needScale")}
          </text>
        )}
        <text x={(LEFT + RIGHT) / 2} y="215" textAnchor="middle">
          {data.axisX || "X"}
        </text>
        <text x="14" y="12">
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
