/*
This file shows stage 4 "Вывод": a summary of the experiment, the student's conclusion, questions to check yourself, and the report download.
Edit this file when the summary, the questions, or the downloaded report change.
Copy this file as a starting point for the conclusion stage of another experiment.
*/

import { withError } from "../analysis";
import { buildReport, safeFileName, summaryLines } from "../report";
import { computeG } from "../series";
import type { LabState } from "../state";
import { Tex, TexText } from "../../shared/Tex";
import { numTex } from "../../shared/tex";

type Props = {
  title: string;
  username: string;
  state: LabState;
  update: (change: (state: LabState) => LabState) => void;
};

const QUESTIONS = [
  {
    q: "Зачем засекать время 10 колебаний, а не одного?",
    a: "Секундомер вы нажимаете сами, и ошибка нажатия примерно одна и та же (порядка 0,1–0,2 с) при любом числе колебаний. Если поделить её на 10 колебаний, ошибка периода станет в 10 раз меньше.",
  },
  {
    q: "Зависит ли период от массы груза?",
    a: "Проверьте сами: повторите серию со стальным и деревянным шаром одинакового диаметра при той же длине. Сравните средние периоды с учётом их погрешностей.",
  },
  {
    q: "Как влияет начальный угол?",
    a: "Сделайте опыты при 5° и при 40° с одной длиной. Формула $T = 2\\pi\\sqrt{l/g}$ верна для малых углов; при больших период немного больше.",
  },
  {
    q: "Почему $g$ считают по наклону, а не по одной точке?",
    a: "Наклон прямой $T^2(l)$ не меняется, если все длины измерены с одинаковой постоянной ошибкой (например, не до центра шара). А по одной точке такая ошибка сразу испортит результат.",
  },
  {
    q: "Почему деревянный шар затухает быстрее?",
    a: "Сила сопротивления воздуха зависит от размера шара, а не от массы. У лёгкого шара той же величины она даёт большее замедление.",
  },
];

export function ReportPanel({ title, username, state, update }: Props) {
  const { graph } = state;
  const result = computeG(state.measurements, { throughOrigin: graph.throughOrigin, bob: graph.bob });

  const download = () => {
    const blob = new Blob([buildReport(title, username, state)], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${safeFileName(title)} — отчёт.html`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="report-grid">
      <section className="panel">
        <h2>Ваш вывод</h2>
        <p className="lead">Что получилось, совпало ли с табличным значением, откуда погрешность и что бы вы улучшили.</p>
        <div className="panel-body">
          <textarea
            className="input"
            style={{ minHeight: 260 }}
            maxLength={20000}
            value={state.conclusion}
            placeholder="Например: по наклону графика T²(l) получили g = … ± … м/с². Это совпадает / не совпадает с табличным 9,81 м/с², потому что…"
            onChange={(event) => {
              const value = event.target.value;
              update((s) => ({ ...s, conclusion: value }));
            }}
            aria-label="Вывод"
          />
          <div className="btn-row">
            <button type="button" className="btn lg" onClick={download}>
              Скачать отчёт
            </button>
          </div>
          <p className="small muted">Отчёт — HTML-файл: откройте его в браузере и распечатайте или сохраните в PDF.</p>
        </div>

        <h2 style={{ marginTop: 26 }}>Проверьте себя</h2>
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
          <h2>Итог опыта</h2>
          <div className="panel-body">
            {result.ok ? (
              <p className="result-big">
                <Tex tex={`g = ${numTex(withError(result.g, result.sg))}\\ \\text{м/с}^2`} />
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
