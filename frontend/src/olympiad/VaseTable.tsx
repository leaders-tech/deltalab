/*
This file is Table 2 of the topic § 2.2: laid out horizontally, as in the book, in blocks of ten portions. The upper row
is the volume of water in the vase in units of 10² cm³ (the student adds up what the cylinder showed, #49), the lower row
the level h that the student reads on the ruler. "Проверить таблицу" checks it (graphCheck.ts) against the water really
poured: ✓ and ✗ for the rules, "!" for a volume or a reading that does not fit it.
Edit this file when the table or the messages of its check change.
Copy this file as a starting point for a horizontal table of another olympiad topic.
*/

import { useState } from "react";
import { checkReadings, type TableCheck, type TableProblem, type TableRule } from "./graphCheck";
import { TexText } from "../shared/Tex";
import { t, type Key } from "../shared/i18n";

/** Columns in one block of the table; a longer table goes on in the next block below. */
const BLOCK = 10;

const RULE_OK: Record<TableRule, Key> = {
  count: "olymp.t22.okCount",
  volumes: "olymp.t22.okVolumes",
  precision: "olymp.t22.okPrecision",
  readings: "olymp.t22.okReadings",
};

function problemText(problem: TableProblem): string {
  const params = { value: problem.value ?? "", n: problem.n ?? 0 };
  switch (problem.rule) {
    case "count":
      return t("olymp.t22.badCount");
    case "volumes":
      return t("olymp.t22.badVolumes", params);
    case "precision":
      return t("olymp.t22.badHalf", params);
    case "readings":
      if (problem.row === "V") return t(problem.side === "high" ? "olymp.t22.warnVHigh" : "olymp.t22.warnVLow", params);
      return t(problem.side === "high" ? "olymp.t22.warnHigh" : "olymp.t22.warnLow", params);
  }
}

type Props = {
  volumes: string[];
  readings: string[];
  /** The water really in the vase after each portion, ml: the check compares the table with it. */
  pours: number[];
  columns: number;
  onChange: (volumes: string[], readings: string[]) => void;
};

export function VaseTable({ volumes, readings, pours, columns, onChange }: Props) {
  // A check is shown only for the table it was made for: a new portion or a new number hides it.
  const [checked, setChecked] = useState<{ check: TableCheck; table: string } | null>(null);
  const table = JSON.stringify([columns, volumes, readings, pours]);
  const check = checked && checked.table === table ? checked.check : null;
  const blocks = Array.from({ length: Math.ceil(columns / BLOCK) }, (_, b) =>
    Array.from({ length: Math.min(BLOCK, columns - b * BLOCK) }, (_, i) => b * BLOCK + i),
  );

  return (
    <div className="olymp-table">
      <h3 className="olymp-table-title">{t("olymp.t22.tableTitle")}</h3>
      {columns === 0 ? <p className="muted">{t("olymp.t22.tableEmpty")}</p> : null}
      {blocks.map((block, b) => (
        <div key={b} className="table-scroll">
          <table className="data olymp-data olymp-wide">
            <tbody>
              <tr>
                <th scope="row" className="left">
                  <TexText text={t("olymp.t22.rowV")} />
                </th>
                {block.map((i) => (
                  <td key={i}>
                    <input
                      className="input olymp-cell"
                      inputMode="decimal"
                      value={volumes[i] ?? ""}
                      aria-label={t("olymp.t22.cellV", { n: i + 1 })}
                      onChange={(event) => onChange(volumes.map((value, k) => (k === i ? event.target.value : value)), readings)}
                    />
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row" className="left">
                  <TexText text={t("olymp.t22.rowH")} />
                </th>
                {block.map((i) => (
                  <td key={i}>
                    <input
                      className="input olymp-cell"
                      inputMode="decimal"
                      value={readings[i] ?? ""}
                      aria-label={t("olymp.t22.cell", { n: i + 1 })}
                      onChange={(event) => onChange(volumes, readings.map((value, k) => (k === i ? event.target.value : value)))}
                    />
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      ))}

      <div className="olymp-actions">
        <button type="button" className="btn" disabled={columns === 0} onClick={() => setChecked({ check: checkReadings(readings.slice(0, columns), volumes.slice(0, columns), pours), table })}>
          {t("olymp.t22.check")}
        </button>
      </div>

      {check ? (
        <ul className="olymp-check" aria-live="polite">
          {check.passed.map((rule) => (
            <li key={rule} className="ok">
              {t(RULE_OK[rule])}
            </li>
          ))}
          {check.problems.map((problem) => (
            <li key={problem.rule} className="bad">
              <TexText text={problemText(problem)} />
            </li>
          ))}
          {check.warnings.map((warning, i) => (
            <li key={`warn-${i}`} className="warn">
              <TexText text={problemText(warning)} />
            </li>
          ))}
          {check.ok ? <li className="ok done">{t("olymp.t22.tableGood")}</li> : null}
        </ul>
      ) : null}
    </div>
  );
}
