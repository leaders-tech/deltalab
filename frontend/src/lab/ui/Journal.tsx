/*
This file shows the journal of measurements and the averages of every series (same length, same ball).
Edit this file when journal columns or the series table change.
Copy this file as a starting point for the data table of another experiment.
*/

import { fmt } from "../analysis";
import { BOBS } from "../physics";
import { groups, SERIES_HEX } from "../series";
import { period, type LabState } from "../state";
import { Tex } from "../../shared/TexView";
import { t } from "../../shared/i18n";

type Props = {
  state: LabState;
  onDelete?: (id: string) => void;
  compact?: boolean;
};

export function BobTag({ bob }: { bob: keyof typeof BOBS }) {
  return (
    <span className="bob-tag">
      <i style={{ background: SERIES_HEX[bob] }} aria-hidden="true" />
      {BOBS[bob].name.split(" ")[0]}
    </span>
  );
}

export function Journal({ state, onDelete }: Props) {
  const rows = state.measurements;
  const series = groups(rows);

  return (
    <section className="journal" aria-labelledby="journal-title">
      <div className="journal-head">
        <h2 id="journal-title">{t("journal.title")}</h2>
        <span className="muted small">{rows.length === 0 ? t("journal.empty") : t("journal.count", { rows: rows.length, series: series.length })}</span>
      </div>
      {rows.length > 0 ? (
        <div className="table-scroll">
          <table className="data">
            <thead>
              <tr>
                <th>№</th>
                <th className="left">{t("journal.bob")}</th>
                <th>
                  <Tex tex="l" />, {t("unit.cm")}
                </th>
                <th>
                  <Tex tex="\theta_0" />, °
                </th>
                <th>
                  <Tex tex="N" />
                </th>
                <th>
                  <Tex tex="t" />, {t("unit.s")}
                </th>
                <th>
                  <Tex tex="T = t/N" />, {t("unit.s")}
                </th>
                <th>
                  <Tex tex="T^2" />, <Tex tex={`\\text{${t("unit.s")}}^2`} />
                </th>
                {onDelete ? <th aria-label={t("common.delete")} /> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((m, index) => {
                const T = period(m);
                return (
                  <tr key={m.id}>
                    <td>{index + 1}</td>
                    <td className="left">
                      <BobTag bob={m.bob} />
                    </td>
                    <td>{fmt(m.L_cm, 1)}</td>
                    <td>{m.angle === null ? "—" : m.angle}</td>
                    <td>{m.N}</td>
                    <td>{fmt(m.t, 2)}</td>
                    <td>{fmt(T, 3)}</td>
                    <td>{fmt(T * T, 3)}</td>
                    {onDelete ? (
                      <td>
                        <button
                          type="button"
                          className="row-del"
                          aria-label={t("journal.deleteRow", { n: index + 1 })}
                          title={t("common.delete")}
                          onClick={() => onDelete(m.id)}
                        >
                          ×
                        </button>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {series.some((s) => s.n > 1) ? (
        <>
          <h3 style={{ fontSize: 15, fontWeight: 600, margin: "18px 0 6px" }}>{t("journal.means")}</h3>
          <div className="table-scroll">
            <table className="data">
              <thead>
                <tr>
                  <th className="left">{t("journal.bob")}</th>
                  <th>
                    <Tex tex="l" />, {t("unit.cm")}
                  </th>
                  <th>{t("journal.runs")}</th>
                  <th>
                    <Tex tex="\langle T \rangle" />, {t("unit.s")}
                  </th>
                  <th>
                    <Tex tex="\Delta T" /> {t("journal.stdError")}, {t("unit.s")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {series.map((s) => (
                  <tr key={s.key}>
                    <td className="left">
                      <BobTag bob={s.bob} />
                    </td>
                    <td>{fmt(s.L_cm, 1)}</td>
                    <td>{s.n}</td>
                    <td>{fmt(s.T, 3)}</td>
                    <td>{s.n > 1 ? fmt(s.sT, 3) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </section>
  );
}
