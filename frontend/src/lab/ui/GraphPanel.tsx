/*
This file shows stage 3 "График": the chart, the choice of what to plot, and g found from the slope with its error.
Edit this file when graph options or the advice next to the result change.
Copy this file as a starting point for the graph stage of another experiment.
*/

import { fmt, withError } from "../analysis";
import { BOBS, BOB_IDS, G, type BobId } from "../physics";
import { computeG, points } from "../series";
import { adviceFor } from "../advice";
import type { LabState } from "../state";
import { Chart } from "./Chart";

type Props = {
  state: LabState;
  update: (change: (state: LabState) => LabState) => void;
};

export function GraphPanel({ state, update }: Props) {
  const { graph } = state;
  const shown = points(state.measurements, graph.bob);
  const result = computeG(state.measurements, { throughOrigin: graph.throughOrigin, bob: graph.bob });
  const presentBobs = BOB_IDS.filter((id) => state.measurements.some((m) => m.bob === id));
  const setGraph = (change: Partial<LabState["graph"]>) => update((s) => ({ ...s, graph: { ...s.graph, ...change } }));

  return (
    <div className="graph-layout">
      <section className="chart-card" aria-labelledby="chart-title">
        <h2 id="chart-title" className="visually-hidden">
          График
        </h2>
        <div className="chart-controls">
          <div className="segmented" role="group" aria-label="Что откладывать по вертикали">
            <button type="button" aria-pressed={graph.kind === "T2"} onClick={() => setGraph({ kind: "T2" })}>
              T² от l
            </button>
            <button type="button" aria-pressed={graph.kind === "T"} onClick={() => setGraph({ kind: "T" })}>
              T от l
            </button>
          </div>
          <label className="check">
            <input type="checkbox" checked={graph.throughOrigin} onChange={(event) => setGraph({ throughOrigin: event.target.checked })} />
            Прямая через начало координат
          </label>
          {presentBobs.length > 1 ? (
            <label className="check">
              Груз:
              <select value={graph.bob} onChange={(event) => setGraph({ bob: event.target.value as BobId | "all" })}>
                <option value="all">все</option>
                {presentBobs.map((id) => (
                  <option key={id} value={id}>
                    {BOBS[id].name.toLowerCase()}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
        <Chart points={shown} kind={graph.kind} fit={result.ok ? result.fit : null} />
        {graph.kind === "T" ? (
          <p className="small muted" style={{ margin: "4px 0 8px" }}>
            Кривая — это та же прямая T² = k·l + b, пересчитанная в T. По графику T(l) наклон не найти: он не прямой.
          </p>
        ) : null}
      </section>

      <aside className="side">
        <section className="panel">
          <h2>Ускорение свободного падения</h2>
          <div className="panel-body">
            {result.ok ? (
              <>
                <p className="result-big">
                  g = {withError(result.g, result.sg)} <small>м/с²</small>
                </p>
                <dl className="kv">
                  <dt>Наклон k</dt>
                  <dd>{withError(result.fit.k, result.fit.sk)} с²/м</dd>
                  {!graph.throughOrigin ? (
                    <>
                      <dt>Свободный член b</dt>
                      <dd>{withError(result.fit.b, result.fit.sb)} с²</dd>
                    </>
                  ) : null}
                  <dt>Точек / разных длин</dt>
                  <dd>
                    {result.n} / {result.lengths}
                  </dd>
                  <dt>R²</dt>
                  <dd>{fmt(result.fit.r2, 4)}</dd>
                  <dt>Табличное g</dt>
                  <dd>≈ 9,81 м/с²</dd>
                  <dt>Отличие</dt>
                  <dd>
                    {fmt(result.g - G, 2)} м/с² ({fmt((Math.abs(result.g - G) / G) * 100, 1)} %)
                  </dd>
                </dl>
                {adviceFor(result, state).map((text) => (
                  <p key={text} className="hint">
                    {text}
                  </p>
                ))}
                <p className="small muted">Погрешность здесь — случайная, по разбросу точек вокруг прямой (метод наименьших квадратов).</p>
              </>
            ) : (
              <p className="hint warn">{result.reason}</p>
            )}
          </div>
        </section>
        <section className="panel">
          <h2>Почему T² от l</h2>
          <p className="lead" style={{ fontSize: 14, color: "var(--deep)" }}>
            Для малых колебаний T = 2π√(l/g). Возведём в квадрат: T² = (4π²/g)·l — это прямая через ноль. Её наклон k = 4π²/g, отсюда g = 4π²/k.
          </p>
        </section>
      </aside>
    </div>
  );
}
