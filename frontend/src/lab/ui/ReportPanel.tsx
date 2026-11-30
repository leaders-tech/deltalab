/*
This file shows stage 4 "Вывод": a summary of the experiment, the student's conclusion, questions to check yourself, and the report download.
Edit this file when the summary, the questions, or the downloaded report change.
Copy this file as a starting point for the conclusion stage of another experiment.
*/

import { withError } from "../analysis";
import { buildReport, safeFileName, summaryLines } from "../report";
import { computeG } from "../series";
import type { LabState } from "../state";
import { Tex, TexText } from "../../shared/TexView";
import { numTex } from "../../shared/tex";
import { t } from "../../shared/i18n";

type Props = {
  title: string;
  username: string;
  state: LabState;
  update: (change: (state: LabState) => LabState) => void;
};

const QUESTIONS = ([1, 2, 3, 4, 5] as const).map((n) => ({
  q: t(`report.q${n}`),
  a: t(`report.a${n}`),
}));

export function ReportPanel({ title, username, state, update }: Props) {
  const { graph } = state;
  const result = computeG(state.measurements, { throughOrigin: graph.throughOrigin, bob: graph.bob });

  const download = () => {
    const blob = new Blob([buildReport(title, username, state)], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${safeFileName(title)} — ${t("report.fileSuffix")}.html`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="report-grid">
      <section className="panel">
        <h2>{t("report.yours")}</h2>
        <p className="lead">{t("report.yoursLead")}</p>
        <div className="panel-body">
          <textarea
            className="input"
            style={{ minHeight: 260 }}
            maxLength={20000}
            value={state.conclusion}
            placeholder={t("report.placeholder")}
            onChange={(event) => {
              const value = event.target.value;
              update((s) => ({ ...s, conclusion: value }));
            }}
            aria-label={t("report.conclusion")}
          />
          <div className="btn-row">
            <button type="button" className="btn lg" onClick={download}>
              {t("report.download")}
            </button>
          </div>
          <p className="small muted">{t("report.downloadNote")}</p>
        </div>

        <h2 style={{ marginTop: 26 }}>{t("report.checkYourself")}</h2>
        <ul className="questions panel-body">
          {QUESTIONS.map((item) => (
            <li key={item.q}>
              <details>
                <summary>
                  <TexText text={item.q} />
                </summary>
                <p>
                  <TexText text={item.a} />
                </p>
              </details>
            </li>
          ))}
        </ul>
      </section>

      <aside className="side">
        <section className="panel">
          <h2>{t("report.summary")}</h2>
          <div className="panel-body">
            {result.ok ? (
              <p className="result-big">
                <Tex tex={`g = ${numTex(withError(result.g, result.sg))}\\ \\text{${t("unit.m")}/${t("unit.s")}}^2`} />
              </p>
            ) : (
              <p className="hint warn">{result.reason}</p>
            )}
            <dl className="kv">
              {summaryLines(state).map((line) => (
                <div key={line.label} style={{ display: "contents" }}>
                  <dt>{line.label}</dt>
                  <dd>{line.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </aside>
    </div>
  );
}
