/*
This file builds the downloadable HTML report and the short summary of an experiment.
Formulas in the report are LaTeX turned into MathML (m() and mt() below): browsers draw MathML without extra files.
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
import { numTex, texHtml, textWithTexHtml } from "../shared/tex";
import { formatDateTime, lang, lowerNoun, t } from "../shared/i18n";

/** One formula, and text with $…$ formulas, as MathML for the report file. */
const m = (tex: string, display = false) => texHtml(tex, display, "mathml");
const mt = (text: string) => textWithTexHtml(text, "mathml");

export function summaryLines(state: LabState): { label: string; value: string }[] {
  const list = state.measurements;
  const lengths = list.map((m) => m.L_cm);
  const angles = list.map((m) => m.angle).filter((a): a is number => a !== null);
  const usedBobs = BOB_IDS.filter((id) => list.some((m) => m.bob === id)).map((id) => `${lowerNoun(BOBS[id].name)} (${BOBS[id].label})`);
  return [
    { label: t("doc.measurements"), value: String(list.length) },
    { label: t("doc.series"), value: String(groups(list).length) },
    {
      label: t("doc.lengths"),
      value: lengths.length ? t("doc.lengthRange", { min: fmt(Math.min(...lengths), 1), max: fmt(Math.max(...lengths), 1) }) : "—",
    },
    {
      label: t("doc.angles"),
      value: angles.length ? t("doc.angleRange", { min: Math.min(...angles), max: Math.max(...angles) }) : t("doc.notMeasured"),
    },
    { label: t("doc.bobs"), value: usedBobs.length ? usedBobs.join(", ") : "—" },
  ];
}

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A standalone HTML report: opens in any browser and prints to PDF. Written in the site language. */
export function buildReport(title: string, username: string, state: LabState): string {
  const { graph } = state;
  const cm = t("unit.cm");
  const sec = t("unit.s");
  const ms2 = `\\text{${t("unit.m")}/${sec}}^2`;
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
    ? `<p class="big">${m(`g = ${numTex(withError(result.g, result.sg))}\\ ${ms2}`)}</p>
       <p>${escapeHtml(t("doc.bySlope"))} ${m(graph.throughOrigin ? "T^2 = k\\,l" : "T^2 = k\\,l + b")}: ${m(`k = ${numTex(withError(result.fit.k, result.fit.sk))}\\ \\text{${sec}}^2/\\text{${t("unit.m")}}`)}${graph.throughOrigin ? "" : `, ${m(`b = ${numTex(withError(result.fit.b, result.fit.sb))}\\ \\text{${sec}}^2`)}`}, ${m(`R^2 = ${numTex(fmt(result.fit.r2, 4))}`)}, ${escapeHtml(t("doc.points", { n: result.n, lengths: result.lengths }))}.</p>
       ${adviceFor(result, state)
         .map((a) => `<p class="note">${mt(a)}</p>`)
         .join("")}`
    : `<p class="note">${escapeHtml(result.reason)}</p>`;
  const conclusion = state.conclusion.trim()
    ? escapeHtml(state.conclusion).replace(/\n/g, "<br>")
    : `<span class='muted'>${escapeHtml(t("doc.noConclusion"))}</span>`;
  const date = formatDateTime(new Date(), true);
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)} — ${escapeHtml(t("doc.titleSuffix"))}</title>
<style>
body{font:15px/1.5 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;color:#1d1d1f;max-width:860px;margin:32px auto;padding:0 20px}
h1{font-size:28px;margin:0 0 4px}h2{font-size:19px;margin:28px 0 8px}
.muted{color:#6e6e73}.big{font-size:26px;font-weight:700;margin:4px 0}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums;font-size:14px}
th,td{padding:6px 8px;border-bottom:1px solid #e5e5ea;text-align:right}th{color:#6e6e73;font-weight:500}.l{text-align:left}
.note{border-left:3px solid #770101;padding:2px 0 2px 10px;margin:8px 0}
svg{max-width:100%;height:auto}
.chart-wrap>div{position:relative;margin:20px 0}.axis-title{position:absolute;font-size:14px;white-space:nowrap}.axis-title.y{top:-14px}.axis-title.x{bottom:-10px}
math{font-size:1.05em}
@media print{body{margin:0}}
</style></head><body>
<h1>${escapeHtml(title)}</h1>
<p class="muted">${escapeHtml(t("doc.labWork"))} · DeltaLab · ${escapeHtml(username)} · ${escapeHtml(date)}</p>
<h2>${escapeHtml(t("doc.aim"))}</h2><p>${mt(t("doc.aimText"))}</p>
<h2>${escapeHtml(t("doc.brief"))}</h2><table>${summary}</table>
<h2>${escapeHtml(t("doc.journal"))}</h2>
<table><thead><tr><th>№</th><th class="l">${escapeHtml(t("journal.bob"))}</th><th>${m("l")}, ${cm}</th><th>${m("\\theta_0")}, °</th><th>${m("N")}</th><th>${m("t")}, ${sec}</th><th>${m("T")}, ${sec}</th><th>${m("T^2")}, ${m(`\\text{${sec}}^2`)}</th></tr></thead><tbody>${rows || `<tr><td colspan='8' class='l muted'>${escapeHtml(t("projects.noMeasurements"))}</td></tr>`}</tbody></table>
<h2>${escapeHtml(t("doc.graph"))} ${m("T^2(l)")}</h2>${chart}
<h2>${escapeHtml(t("doc.result"))}</h2>${resultHtml}
<h2>${escapeHtml(t("doc.conclusion"))}</h2><p>${conclusion}</p>
<p class="muted" style="margin-top:32px;font-size:12px">${mt(t("doc.footnote"))}</p>
</body></html>`;
}

export function safeFileName(title: string): string {
  return (title.replace(/[\\/:*?"<>|]+/g, " ").trim() || t("report.fileSuffix")).slice(0, 60);
}
