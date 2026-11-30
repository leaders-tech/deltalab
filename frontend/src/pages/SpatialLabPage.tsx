/* Shows the v2 pendulum workspace. Edit when the student workflow changes; copy for another experiment. */
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { postJson, apiUrl } from "../shared/api";
import { DECIMAL, t, type Key } from "../shared/i18n";
import { Tex, TexText } from "../shared/TexView";
import type { Project } from "../shared/types";
import { SpatialStage } from "../lab/spatial/SpatialStage";
import { QuickPanel } from "../app/QuickPanel";
import { LogoFull } from "../shared/icons";
import { importWorkspace, uid, unitLabel, type Field, type Workspace } from "../lab/spatial/workspace";
import { ManualChart, ManualChartPlot } from "../lab/spatial/ManualChart";
import "./SpatialLabPage.css";

const fields: Field[] = ["length", "angle", "count", "time", "period", "period2"];
const units: Record<Field, string[]> = { length: ["m", "cm", "mm"], angle: ["°"], count: [""], time: ["s"], period: ["s"], period2: ["s²"] };
const fieldLabel = (field: Field) => t(`v2.${field}` as Key);
const tabs = ["assignment", "equipment", "measurements", "table", "graph", "conclusion"] as const;
type Tab = (typeof tabs)[number];
const number = (s: string) => Number(s.replace(",", "."));
// Numbers of the example solution: a decimal comma in Russian and Kazakh, so the list is split with semicolons there.
const exampleNumber = (s: string) => s.replace(".", DECIMAL === "," ? "{,}" : ".");
const exampleList = (items: string[]) => items.map(exampleNumber).join(DECIMAL === "," ? ";\\ " : ",\\ ");
function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
function useSave(id: number, state: Workspace) {
  const [status, setStatus] = useState<"saved" | "saving" | "error">("saved");
  const pending = useRef<Workspace | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const running = useRef(Promise.resolve());
  const initial = useRef(state);
  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    running.current = running.current.then(async () => {
      const next = pending.current;
      if (!next) return;
      pending.current = null;
      try {
        await postJson("/projects/save", { id, state: next });
        setStatus(pending.current ? "saving" : "saved");
      } catch {
        pending.current = pending.current ?? next;
        setStatus("error");
        timer.current = window.setTimeout(flush, 5000);
      }
    });
    return running.current;
  }, [id]);
  useEffect(() => {
    if (state === initial.current) return;
    pending.current = state;
    setStatus("saving");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 700);
  }, [state, flush]);
  useEffect(() => {
    const send = () => {
      if (pending.current) {
        const body = new Blob([JSON.stringify({ id, state: pending.current })], { type: "application/json" });
        if (navigator.sendBeacon(apiUrl("/projects/save"), body)) pending.current = null;
      }
    };
    window.addEventListener("pagehide", send);
    return () => {
      window.removeEventListener("pagehide", send);
      void flush();
    };
  }, [id, flush]);
  return status;
}

export function SpatialLabPage({ project }: { project: Project }) {
  const [state, setState] = useState(() => importWorkspace(project.state));
  const [tab, setTab] = useState<Tab>(() =>
    (project.state as { tab?: Tab })?.tab && tabs.includes((project.state as { tab: Tab }).tab) ? (project.state as { tab: Tab }).tab : "assignment",
  );
  const [example, setExample] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [started, setStarted] = useState<number | null>(null);
  useEffect(() => {
    if (started === null) return;
    const timer = window.setInterval(() => setElapsed(performance.now() - started), 30);
    return () => window.clearInterval(timer);
  }, [started]);
  const [panelTarget, setPanelTarget] = useState<HTMLDivElement | null>(null);
  // Report #19: the panel over the 3D scene folds away into a small button and comes back with an animation.
  const [collapsed, setCollapsed] = useState(false);
  const collapseButton = useRef<HTMLButtonElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const firstFold = useRef(true);
  useEffect(() => {
    if (firstFold.current) {
      firstFold.current = false;
      return;
    }
    (collapsed ? expandButton : collapseButton).current?.focus();
  }, [collapsed]);
  const [column, setColumn] = useState<Field>("length");
  const status = useSave(project.id, state);
  const update = useCallback((next: Workspace) => setState(next), []);
  const stageChange = useCallback((stage: unknown) => setState((s) => (JSON.stringify(s.stage) === JSON.stringify(stage) ? s : { ...s, stage })), []);
  const setRows = (rows: Workspace["rows"]) => update({ ...state, rows, measurements: state.legacy !== undefined ? state.measurements : rows });
  const exportReport = () => {
    const table = `<table border="1"><thead><tr>${state.columns.map((c) => `<th>${escapeHtml(fieldLabel(c.field))}${c.unit ? `, ${escapeHtml(unitLabel(c.unit))}` : ""}</th>`).join("")}</tr></thead><tbody>${state.rows.map((r) => `<tr>${state.columns.map((c) => `<td>${escapeHtml(r[c.id] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    const html = `<!doctype html><html lang="${document.documentElement.lang}"><meta charset="utf-8"><style>body{font:16px system-ui;margin:40px;max-width:900px}table{border-collapse:collapse}td,th{padding:6px}svg{max-width:100%;height:auto}</style><title>${escapeHtml(project.title)}</title><h1>${escapeHtml(project.title)}</h1><h2>${escapeHtml(t("v2.table"))}</h2>${table}<h2>${escapeHtml(t("v2.graph"))}</h2><p>${escapeHtml(fieldLabel(state.graph.x))} / ${escapeHtml(fieldLabel(state.graph.y))}</p>${renderToStaticMarkup(<ManualChartPlot state={state} />)}<ul>${state.graph.points.map((p) => `<li>${escapeHtml(p.x)}, ${escapeHtml(p.y)}</li>`).join("")}</ul><p>${escapeHtml(t("v2.anchors"))}: ${state.graph.anchors.map((p) => `${escapeHtml(p.x)}, ${escapeHtml(p.y)}`).join("; ")}</p><h2>${escapeHtml(t("v2.conclusion"))}</h2><p>${escapeHtml(state.conclusion.value)} ${escapeHtml(state.conclusion.unit)}</p><p>${escapeHtml(state.conclusion.text).replace(/\n/g, "<br>")}</p></html>`;
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "deltalab-report.html";
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="v2-lab">
      <header className="v2-header">
        <QuickPanel />
        <Link to="/projects" className="logo" title={t("common.toMyProjects")} aria-label={t("common.toMyProjects")}>
          <LogoFull className="logo-full" />
        </Link>
        <Link to="/projects" className="v2-back">
          ← {t("v2.back")}
        </Link>
        <span className="v2-title">{project.title}</span>
        <span className="v2-save">{t(status === "saved" ? "v2.saved" : status === "saving" ? "v2.saving" : "v2.error")}</span>
      </header>
      {tab !== "assignment" && (
        <nav className="v2-tabs" aria-label={t("lab.stages")}>
          {tabs.map((item, i) => (
            <button
              key={item}
              aria-current={tab === item ? "step" : undefined}
              onClick={() => {
                setTab(item);
                setState((s) => ({ ...s, tab: item }));
              }}
            >
              <span>{i + 1}</span>
              {t(`v2.${item}` as Key)}
            </button>
          ))}
        </nav>
      )}
      {tab === "assignment" ? (
        <main className="v2-assignment">
          <div>
            <h1>{t("v2.taskTitle")}</h1>
            <p className="v2-task">{t("v2.taskFirst")}</p>
            <p className="v2-task">
              <TexText text={t("v2.taskSecond")} />
            </p>
            <p className="v2-equipment">
              <strong>{t("v2.equipment")}:</strong> {t("v2.equipmentText")}
            </p>
            <button
              className="v2-primary"
              onClick={() => {
                setTab("equipment");
                setState((s) => ({ ...s, tab: "equipment" }));
              }}
            >
              {t("v2.start")} →
            </button>
            <details>
              <summary>{t("v2.hint")}</summary>
              <p>{t("v2.hintText")}</p>
              <p>
                <Tex tex="T=t/N,\quad T^2(l),\quad g=4\pi^2/k" />
              </p>
            </details>
          </div>
          <div className="v2-illustration">
            <img src="/lab/pendulum-assignment.webp" alt="" />
          </div>
        </main>
      ) : (
        <main className="v2-workspace">
          <div className="v2-scene">
            <SpatialStage
              initialState={state.stage}
              onStateChange={stageChange}
              panelTarget={tab === "equipment" || tab === "measurements" ? panelTarget : null}
              panelMode={tab === "measurements" ? "measurements" : "equipment"}
            />
          </div>
          <aside
            id="v2-panel"
            className={`v2-panel ${tab === "measurements" ? "v2-panel-measure" : ""} ${tab === "table" || tab === "graph" || tab === "conclusion" ? "v2-panel-wide" : ""} ${collapsed ? "collapsed" : ""}`}
            aria-hidden={collapsed || undefined}
            inert={collapsed || undefined}
          >
            <div className="v2-panel-head">
              <h1>{t(`v2.${tab}` as Key)}</h1>
              <button
                ref={collapseButton}
                type="button"
                className="v2-collapse"
                aria-expanded="true"
                aria-controls="v2-panel"
                title={t("v2.collapse")}
                aria-label={t("v2.collapse")}
                onClick={() => setCollapsed(true)}
              >
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3 8h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            {tab === "equipment" && <div ref={setPanelTarget} />}
            {tab === "measurements" && (
              <>
                <p>{t("v2.measureHelp")}</p>
                <div ref={setPanelTarget} />
                <h2>{t("v2.stopwatch")}</h2>
                <output className="v2-stopwatch" aria-live="off">
                  {(elapsed / 1000).toFixed(2).replace(".", DECIMAL)} {t("unit.s")}
                </output>
                <div className="v2-inline">
                  <button disabled={started !== null} onClick={() => setStarted(performance.now() - elapsed)}>
                    {t("measure.start")}
                  </button>
                  <button
                    disabled={started === null}
                    onClick={() => {
                      if (started !== null) setElapsed(performance.now() - started);
                      setStarted(null);
                    }}
                  >
                    {t("measure.stopShort")}
                  </button>
                  <button disabled={started !== null} onClick={() => setElapsed(0)}>
                    {t("measure.reset")}
                  </button>
                </div>
              </>
            )}
            {tab === "table" && (
              <>
                <p>{t("v2.tableHelp")}</p>
                <div className="v2-inline">
                  <select value={column} onChange={(e) => setColumn(e.target.value as Field)}>
                    {fields.map((f) => (
                      <option key={f} value={f}>
                        {fieldLabel(f)}
                      </option>
                    ))}
                  </select>
                  <button onClick={() => update({ ...state, columns: [...state.columns, { id: uid(), field: column, unit: units[column][0] }] })}>
                    {t("v2.addColumn")}
                  </button>
                </div>
                <div className="v2-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        {state.columns.map((c, i) => (
                          <th key={c.id}>
                            {fieldLabel(c.field)}
                            <select
                              aria-label={`${fieldLabel(c.field)} ${t("v2.units")}`}
                              value={c.unit}
                              disabled={state.rows.some((r) => (r[c.id] ?? "").trim() !== "")}
                              onChange={(e) => update({ ...state, columns: state.columns.map((x) => (x.id === c.id ? { ...x, unit: e.target.value } : x)) })}
                            >
                              {units[c.field].map((u) => (
                                <option key={u} value={u}>
                                  {u ? unitLabel(u) : "—"}
                                </option>
                              ))}
                            </select>
                            <div className="v2-inline">
                              <button
                                aria-label={t("v2.up")}
                                disabled={!i}
                                onClick={() => {
                                  const a = [...state.columns];
                                  [a[i - 1], a[i]] = [a[i], a[i - 1]];
                                  update({ ...state, columns: a });
                                }}
                              >
                                ←
                              </button>
                              <button
                                aria-label={t("v2.down")}
                                disabled={i === state.columns.length - 1}
                                onClick={() => {
                                  const a = [...state.columns];
                                  [a[i + 1], a[i]] = [a[i], a[i + 1]];
                                  update({ ...state, columns: a });
                                }}
                              >
                                →
                              </button>
                              <button aria-label={t("v2.delete")} onClick={() => update({ ...state, columns: state.columns.filter((x) => x.id !== c.id) })}>
                                ×
                              </button>
                            </div>
                          </th>
                        ))}
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {state.rows.map((row, i) => (
                        <tr key={i}>
                          {state.columns.map((c) => (
                            <td key={c.id}>
                              <input
                                aria-label={`${fieldLabel(c.field)} ${i + 1}`}
                                value={row[c.id] ?? ""}
                                onChange={(e) => setRows(state.rows.map((r, j) => (j === i ? { ...r, [c.id]: e.target.value } : r)))}
                              />
                            </td>
                          ))}
                          <td>
                            <button aria-label={t("v2.delete")} onClick={() => setRows(state.rows.filter((_, j) => j !== i))}>
                              ×
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button onClick={() => setRows([...state.rows, {}])}>{t("v2.addRow")}</button>
              </>
            )}
            {tab === "graph" && <ManualChart state={state} update={update} />}
            {tab === "conclusion" && (
              <>
                <label>
                  {t("v2.result")}
                  <input value={state.conclusion.value} onChange={(e) => update({ ...state, conclusion: { ...state.conclusion, value: e.target.value } })} />
                </label>
                <label>
                  {t("v2.resultUnits")}
                  <input value={state.conclusion.unit} onChange={(e) => update({ ...state, conclusion: { ...state.conclusion, unit: e.target.value } })} />
                </label>
                <label>
                  {t("v2.accuracy")}
                  <textarea value={state.conclusion.text} onChange={(e) => update({ ...state, conclusion: { ...state.conclusion, text: e.target.value } })} />
                </label>
                <button
                  disabled={
                    !state.conclusion.value.trim() ||
                    !Number.isFinite(number(state.conclusion.value)) ||
                    !state.conclusion.unit.trim() ||
                    !state.conclusion.text.trim()
                  }
                  onClick={() => setExample(!example)}
                >
                  {t(example ? "v2.closeExample" : "v2.openExample")}
                </button>
                {example && (
                  <div className="v2-example">
                    <p>{t("v2.exampleNote")}</p>
                    <p>
                      <Tex tex={`l=(${exampleList(["0.25", "0.45", "0.65"])})\\,\\text{${t("unit.m")}},\\quad N=10`} />
                    </p>
                    <p>
                      <Tex tex={`t=(${exampleList(["10.03", "13.46", "16.17"])})\\,\\text{${t("unit.s")}}`} />
                    </p>
                    <p>
                      <Tex tex={`T=t/N,\\quad T^2=(${exampleList(["1.006", "1.812", "2.615"])})\\,\\text{${t("unit.s")}}^2`} />
                    </p>
                    <p>
                      <Tex
                        tex={`k\\approx${exampleNumber("4.02")}\\,\\text{${t("unit.s")}}^2/\\text{${t("unit.m")}},\\quad g=4\\pi^2/k\\approx${exampleNumber("9.82")}\\,\\text{${t("unit.m")}/${t("unit.s")}}^2`}
                      />
                    </p>
                  </div>
                )}
                <button onClick={exportReport}>{t("v2.export")}</button>
              </>
            )}
          </aside>
          <button
            ref={expandButton}
            type="button"
            className={`v2-expand ${collapsed ? "shown" : ""}`}
            aria-expanded="false"
            aria-controls="v2-panel"
            tabIndex={collapsed ? 0 : -1}
            aria-hidden={!collapsed || undefined}
            onClick={() => setCollapsed(false)}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M3 4h10M3 8h10M3 12h10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            {t("v2.expand", { name: t(`v2.${tab}` as Key) })}
          </button>
        </main>
      )}
    </div>
  );
}
