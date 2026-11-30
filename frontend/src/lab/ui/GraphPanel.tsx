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
import { Tex, TexText } from "../../shared/TexView";
import { numTex } from "../../shared/tex";
import { lowerNoun, t } from "../../shared/i18n";

/** m/s² as LaTeX in the units of the site language. */
const MS2 = `\\text{${t("unit.m")}/${t("unit.s")}}^2`;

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
          {t("lab.stage.graph")}
        </h2>
        <div className="chart-controls">
          <div className="segmented" role="group" aria-label={t("graph.plotWhat")}>
            <button type="button" aria-pressed={graph.kind === "T2"} onClick={() => setGraph({ kind: "T2" })}>
              <TexText text={t("graph.t2l")} />
            </button>
            <button type="button" aria-pressed={graph.kind === "T"} onClick={() => setGraph({ kind: "T" })}>
              <TexText text={t("graph.tl")} />
            </button>
          </div>
          <label className="check">
            <input type="checkbox" checked={graph.throughOrigin} onChange={(event) => setGraph({ throughOrigin: event.target.checked })} />
            {t("graph.throughOrigin")}
          </label>
          {presentBobs.length > 1 ? (
            <label className="check">
              {t("graph.bob")}
              <select value={graph.bob} onChange={(event) => setGraph({ bob: event.target.value as BobId | "all" })}>
                <option value="all">{t("graph.allBobs")}</option>
                {presentBobs.map((id) => (
                  <option key={id} value={id}>
                    {lowerNoun(BOBS[id].name)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
        <Chart points={shown} kind={graph.kind} fit={result.ok ? result.fit : null} />
        {graph.kind === "T" ? (
          <p className="small muted" style={{ margin: "4px 0 8px" }}>
            <TexText text={t("graph.curveNote")} />
          </p>
        ) : null}
      </section>

      <aside className="side">
        <section className="panel">
          <h2>{t("graph.gTitle")}</h2>
          <div className="panel-body">
            {result.ok ? (
              <>
                <p className="result-big">
                  <Tex tex={`g = ${numTex(withError(result.g, result.sg))}\\ ${MS2}`} />
                </p>
                <dl className="kv">
                  <dt>
                    {t("graph.slope")} <Tex tex="k" />
                  </dt>
                  <dd>
                    <Tex tex={`${numTex(withError(result.fit.k, result.fit.sk))}\\ \\text{${t("unit.s")}}^2/\\text{${t("unit.m")}}`} />
                  </dd>
                  {!graph.throughOrigin ? (
                    <>
                      <dt>
                        {t("graph.intercept")} <Tex tex="b" />
                      </dt>
                      <dd>
                        <Tex tex={`${numTex(withError(result.fit.b, result.fit.sb))}\\ \\text{${t("unit.s")}}^2`} />
                      </dd>
                    </>
                  ) : null}
                  <dt>{t("graph.points")}</dt>
                  <dd>
                    {result.n} / {result.lengths}
                  </dd>
                  <dt>
                    <Tex tex="R^2" />
                  </dt>
                  <dd>
                    <Tex tex={numTex(fmt(result.fit.r2, 4))} />
                  </dd>
                  <dt>
                    {t("graph.tableG")} <Tex tex="g" />
                  </dt>
                  <dd>
                    <Tex tex={`\\approx ${numTex(fmt(9.81, 2))}\\ ${MS2}`} />
                  </dd>
                  <dt>{t("graph.difference")}</dt>
                  <dd>
                    <Tex tex={`${numTex(fmt(result.g - G, 2))}\\ ${MS2}\\ (${numTex(fmt((Math.abs(result.g - G) / G) * 100, 1))}\\,\\%)`} />
                  </dd>
                </dl>
                {adviceFor(result, state).map((text) => (
                  <p key={text} className="hint">
                    <TexText text={text} />
                  </p>
                ))}
                <p className="small muted">{t("graph.errorNote")}</p>
              </>
            ) : (
              <p className="hint warn">{result.reason}</p>
            )}
          </div>
        </section>
        <section className="panel">
          <h2>
            <TexText text={t("graph.whyT2")} />
          </h2>
          <div className="lead" style={{ fontSize: 14, color: "var(--deep)" }}>
            <p>
              <TexText text={t("graph.why1")} />
            </p>
            <Tex display tex="T^2 = \frac{4\pi^2}{g}\,l" />
            <p>
              <TexText text={t("graph.why2")} />
            </p>
            <Tex display tex="g = \frac{4\pi^2}{k}." />
          </div>
        </section>
      </aside>
    </div>
  );
}
