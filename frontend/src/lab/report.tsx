/*
This file builds the downloadable HTML report and the short summary of an experiment.
Edit this file when the report or the summary changes.
Copy this pattern when another experiment needs its own report.
*/

import { renderToStaticMarkup } from "react-dom/server";
import { fmt, withError } from "./analysis";
import { adviceFor } from "./advice";
import { BOBS, BOB_IDS } from "./physics";
import { computeG, groups, points } from "./series";
import { period, type LabState } from "./state";
import { Chart } from "./ui/Chart";

export function summaryLines(state: LabState): { label: string; value: string }[] {
  const list = state.measurements;
  const lengths = list.map((m) => m.L_cm);
  const angles = list.map((m) => m.angle).filter((a): a is number => a !== null);
  const usedBobs = BOB_IDS.filter((id) => list.some((m) => m.bob === id)).map((id) => `${BOBS[id].name.toLowerCase()} (${BOBS[id].label})`);
  return [
    { label: "Измерений", value: String(list.length) },
    { label: "Серий (длина + груз)", value: String(groups(list).length) },
    { label: "Длины маятника", value: lengths.length ? `от ${fmt(Math.min(...lengths), 1)} до ${fmt(Math.max(...lengths), 1)} см` : "—" },
    { label: "Начальные углы", value: angles.length ? `от ${Math.min(...angles)}° до ${Math.max(...angles)}°` : "не измерялись" },
    { label: "Грузы", value: usedBobs.length ? usedBobs.join(", ") : "—" },
  ];
}

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A standalone HTML report: opens in any browser and prints to PDF. */
export function buildReport(title: string, username: string, state: LabState): string {
  const { graph } = state;
  const result = computeG(state.measurements, { throughOrigin: graph.throughOrigin, bob: graph.bob });
  const chart = renderToStaticMarkup(
    <Chart points={points(state.measurements, graph.bob)} kind="T2" fit={result.ok ? result.fit : null} interactive={false} hex />,
  );
  const rows = state.measurements
    .map((m, i) => {
      const T = period(m);
      return `<tr><td>${i + 1}</td><td class="l">${escapeHtml(BOBS[m.bob].name)}</td><td>${fmt(m.L_cm, 1)}</td><td>${m.angle ?? "—"}</td><td>${m.N}</td><td>${fmt(m.t, 2)}</td><td>${fmt(T, 3)}</td><td>${fmt(T * T, 3)}</td></tr>`;
    })
    .join("");
  const summary = summaryLines(state)
    .map((line) => `<tr><th class="l">${escapeHtml(line.label)}</th><td class="l">${escapeHtml(line.value)}</td></tr>`)
    .join("");
  const resultHtml = result.ok
    ? `<p class="big">g = ${withError(result.g, result.sg)} м/с²</p>
       <p>По наклону прямой T² = k·l${graph.throughOrigin ? "" : " + b"}: k = ${withError(result.fit.k, result.fit.sk)} с²/м${graph.throughOrigin ? "" : `, b = ${withError(result.fit.b, result.fit.sb)} с²`}, R² = ${fmt(result.fit.r2, 4)}, точек — ${result.n}, разных длин — ${result.lengths}.</p>
       ${adviceFor(result, state)
         .map((a) => `<p class="note">${escapeHtml(a)}</p>`)
         .join("")}`
    : `<p class="note">${escapeHtml(result.reason)}</p>`;
  const conclusion = state.conclusion.trim() ? escapeHtml(state.conclusion).replace(/\n/g, "<br>") : "<span class='muted'>Вывод не написан.</span>";
  const date = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeStyle: "short" }).format(new Date());
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)} — отчёт DeltaLab</title>
<style>
body{font:15px/1.5 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;color:#1d1d1f;max-width:860px;margin:32px auto;padding:0 20px}
h1{font-size:28px;margin:0 0 4px}h2{font-size:19px;margin:28px 0 8px}
.muted{color:#6e6e73}.big{font-size:26px;font-weight:700;margin:4px 0}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums;font-size:14px}
th,td{padding:6px 8px;border-bottom:1px solid #e5e5ea;text-align:right}th{color:#6e6e73;font-weight:500}.l{text-align:left}
.note{border-left:3px solid #0071e3;padding:2px 0 2px 10px;margin:8px 0}
svg{max-width:100%;height:auto}
@media print{body{margin:0}}
</style></head><body>
<h1>${escapeHtml(title)}</h1>
<p class="muted">Лабораторная работа «Математический маятник» · DeltaLab · ${escapeHtml(username)} · ${escapeHtml(date)}</p>
<h2>Цель</h2><p>Определить ускорение свободного падения g по зависимости квадрата периода колебаний маятника от его длины.</p>
<h2>Кратко об опыте</h2><table>${summary}</table>
<h2>Журнал измерений</h2>
<table><thead><tr><th>№</th><th class="l">Груз</th><th>l, см</th><th>θ₀, °</th><th>N</th><th>t, с</th><th>T, с</th><th>T², с²</th></tr></thead><tbody>${rows || "<tr><td colspan='8' class='l muted'>Нет измерений</td></tr>"}</tbody></table>
<h2>График T²(l)</h2>${chart}
<h2>Результат</h2>${resultHtml}
<h2>Вывод</h2><p>${conclusion}</p>
<p class="muted" style="margin-top:32px;font-size:12px">Время измерено секундомером, который нажимал ученик; длина — рулеткой с ценой деления 1 мм. Погрешность g — случайная, по методу наименьших квадратов.</p>
</body></html>`;
}

export function safeFileName(title: string): string {
  return (title.replace(/[\\/:*?"<>|]+/g, " ").trim() || "отчёт").slice(0, 60);
}
