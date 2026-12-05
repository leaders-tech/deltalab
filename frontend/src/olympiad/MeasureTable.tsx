/*
This file is the student's table of the topic § 2.1 (Table 1): the column headers (symbol and unit), the readings,
the average and the instrument error typed by the student, and the random and total errors counted by the site.
The "Проверить таблицу" button checks the table against the rules of the topic (tableCheck.ts): ✓ and ✗ for the rules,
"!" for readings that do not fit the box. After the volume check the review of the result is shown here, by the table.
Edit this file when the table or the messages of the check or of the review change.
Copy this file as a starting point for the table of another olympiad topic.
*/

import { useState } from "react";
import { DIMENSIONS } from "./matchbox";
import {
  checkTable,
  formatWithError,
  LENGTH_UNITS,
  MAX_ROWS,
  MIN_ROWS,
  processColumn,
  type Check,
  type Column,
  type Finding,
  type LengthUnit,
  type Problem,
} from "./tableCheck";
import { TexText } from "../shared/Tex";
import { t, type Key } from "../shared/i18n";

const COLUMN_HINT: Key[] = ["olymp.t21.colLength", "olymp.t21.colWidth", "olymp.t21.colHeight"];
const UNIT_LABEL: Record<Exclude<LengthUnit, "">, Key> = { mm: "unit.mm", cm: "unit.cm", m: "unit.m" };
const RULE_OK: Record<Problem["rule"], Key> = {
  names: "olymp.t21.ok1",
  units: "olymp.t21.ok2",
  count: "olymp.t21.okCount",
  precision: "olymp.t21.ok3",
  readings: "olymp.t21.okReadings",
  processing: "olymp.t21.ok4",
};

function columnTitle(columns: Column[], index: number): string {
  return columns[index].name.trim() || t(COLUMN_HINT[index]);
}

function problemText(problem: Problem, columns: Column[]): string {
  const column = problem.column ? columnTitle(columns, problem.column - 1) : "";
  switch (problem.rule) {
    case "names":
      return t("olymp.t21.bad1");
    case "units":
      return t("olymp.t21.bad2");
    case "count":
      return t("olymp.t21.badCount");
    case "precision":
      return t("olymp.t21.bad3", { value: problem.value ?? "", column });
    case "readings":
      return t(problem.side === "high" ? "olymp.t21.warnReadingHigh" : "olymp.t21.warnReadingLow", { value: problem.value ?? "", column });
    case "processing":
      return problem.what === "instrument" ? t("olymp.t21.badInstrument", { column }) : t("olymp.t21.badMean", { column });
  }
}

/** Errors shown with the unit of their column, one significant digit like everywhere in the table. */
function withUnit(value: number, unit: Exclude<LengthUnit, "">): string {
  return `${formatWithError(0, value).error} ${t(UNIT_LABEL[unit])}`;
}

function percent(value: number): string {
  return formatWithError(0, value).error;
}

function findingText(finding: Finding, columns: Column[]): string {
  const column = "column" in finding ? columnTitle(columns, finding.column - 1) : "";
  switch (finding.kind) {
    case "reading":
      return t(finding.side === "high" ? "olymp.t21.warnReadingHigh" : "olymp.t21.warnReadingLow", { value: finding.value, column });
    case "mean":
      return t(finding.side === "high" ? "olymp.t21.reviewMeanHigh" : "olymp.t21.reviewMeanLow", { column });
    case "spread":
      return t("olymp.t21.reviewSpread", { column, random: withUnit(finding.random, finding.unit), instrument: withUnit(finding.instrument, finding.unit) });
    case "largest":
      return t("olymp.t21.reviewLargest", { column, part: percent(finding.part), total: percent(finding.total) });
    case "good":
      return t("olymp.t21.reviewGood");
    case "together":
      return t("olymp.t21.reviewTogether");
  }
}

const FINDING_MARK: Record<Finding["kind"], string> = {
  reading: "warn",
  mean: "warn",
  spread: "info",
  together: "warn",
  largest: "info",
  good: "ok",
};

/** The id of the review, for the button under the volume that leads back to the table. */
export const REVIEW_ID = "olymp-review";

type Props = {
  columns: Column[];
  onChange: (columns: Column[]) => void;
  onCheck?: (check: Check) => void;
  review?: Finding[] | null;
};

export function MeasureTable({ columns, onChange, onCheck, review }: Props) {
  const [check, setCheck] = useState<Check | null>(null);
  const rows = columns[0].values.length;

  const update = (index: number, patch: Partial<Column>) => {
    setCheck(null);
    onChange(columns.map((column, i) => (i === index ? { ...column, ...patch } : column)));
  };
  const setRows = (count: number) => {
    setCheck(null);
    onChange(
      columns.map((column) => ({
        ...column,
        values: Array.from({ length: count }, (_, i) => column.values[i] ?? ""),
      })),
    );
  };

  return (
    <div className="olymp-table">
      <div className="table-scroll">
        <table className="data olymp-data">
          <caption>{t("olymp.t21.tableTitle")}</caption>
          <thead>
            <tr>
              <th scope="col" colSpan={2} className="left">
                {t("olymp.t21.quantity")}
              </th>
              {columns.map((column, i) => (
                <th key={DIMENSIONS[i]} scope="col">
                  <span className="olymp-col-hint">{t(COLUMN_HINT[i])}</span>
                  <span className="olymp-head">
                    <input
                      className="input olymp-cell"
                      value={column.name}
                      maxLength={12}
                      placeholder={t("olymp.t21.namePlaceholder")}
                      aria-label={t("olymp.t21.colName", { column: t(COLUMN_HINT[i]) })}
                      onChange={(event) => update(i, { name: event.target.value })}
                    />
                    <select
                      className="input olymp-unit"
                      value={column.unit}
                      aria-label={t("olymp.t21.colUnit", { column: t(COLUMN_HINT[i]) })}
                      onChange={(event) => update(i, { unit: event.target.value as LengthUnit })}
                    >
                      <option value="">{t("olymp.t21.unitNone")}</option>
                      {LENGTH_UNITS.map((unit) => (
                        <option key={unit} value={unit}>
                          {t(UNIT_LABEL[unit])}
                        </option>
                      ))}
                    </select>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }, (_, row) => (
              <tr key={row}>
                {row === 0 ? (
                  <th scope="rowgroup" rowSpan={rows} className="left">
                    {t("olymp.t21.results")}
                  </th>
                ) : null}
                <th scope="row" className="olymp-n">
                  {row + 1}
                </th>
                {columns.map((column, i) => (
                  <td key={DIMENSIONS[i]}>
                    <input
                      className="input olymp-cell"
                      inputMode="decimal"
                      value={column.values[row]}
                      aria-label={t("olymp.t21.cell", { column: columnTitle(columns, i), n: row + 1 })}
                      onChange={(event) => update(i, { values: column.values.map((value, k) => (k === row ? event.target.value : value)) })}
                    />
                  </td>
                ))}
              </tr>
            ))}
            <tr className="olymp-proc">
              <th scope="row" colSpan={2} className="left">
                {t("olymp.t21.mean")}
              </th>
              {columns.map((column, i) => (
                <td key={DIMENSIONS[i]}>
                  <input
                    className="input olymp-cell"
                    inputMode="decimal"
                    value={column.mean}
                    aria-label={t("olymp.t21.cellMean", { column: columnTitle(columns, i) })}
                    onChange={(event) => update(i, { mean: event.target.value })}
                  />
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" colSpan={2} className="left">
                {t("olymp.t21.instrument")}
              </th>
              {columns.map((column, i) => (
                <td key={DIMENSIONS[i]}>
                  <input
                    className="input olymp-cell"
                    inputMode="decimal"
                    value={column.instrument}
                    aria-label={t("olymp.t21.cellInstrument", { column: columnTitle(columns, i) })}
                    onChange={(event) => update(i, { instrument: event.target.value })}
                  />
                </td>
              ))}
            </tr>
            {(["random", "full"] as const).map((kind) => (
              <tr key={kind} className="olymp-auto">
                <th scope="row" colSpan={2} className="left">
                  {t(kind === "random" ? "olymp.t21.random" : "olymp.t21.full")}
                  <span className="olymp-auto-note">{t("olymp.t21.auto")}</span>
                </th>
                {columns.map((column, i) => {
                  const result = processColumn(column);
                  const value = result ? (kind === "random" ? result.random : result.full) : NaN;
                  return <td key={DIMENSIONS[i]}>{Number.isFinite(value) ? formatWithError(0, value).error : "—"}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="olymp-actions">
        <button
          type="button"
          className="btn"
          onClick={() => {
            const result = checkTable(columns);
            setCheck(result);
            onCheck?.(result);
          }}
        >
          {t("olymp.t21.check")}
        </button>
        <button type="button" className="btn secondary" disabled={rows >= MAX_ROWS} onClick={() => setRows(rows + 1)}>
          {t("olymp.t21.addRow")}
        </button>
        <button type="button" className="btn secondary" disabled={rows <= MIN_ROWS} onClick={() => setRows(rows - 1)}>
          {t("olymp.t21.removeRow")}
        </button>
      </div>

      {check ? (
        <ul className="olymp-check" aria-live="polite">
          {check.passed.map((rule) => (
            <li key={rule} className="ok">
              <TexText text={t(RULE_OK[rule])} />
            </li>
          ))}
          {check.problems.map((problem) => (
            <li key={problem.rule} className="bad">
              <TexText text={problemText(problem, columns)} />
            </li>
          ))}
          {check.warnings.map((warning, i) => (
            <li key={`warn-${i}`} className="warn">
              <TexText text={problemText(warning, columns)} />
            </li>
          ))}
          {check.ok ? <li className="ok done">{t("olymp.t21.allGood")}</li> : null}
        </ul>
      ) : null}

      {review && review.length ? (
        <section className="olymp-review" id={REVIEW_ID} tabIndex={-1} aria-labelledby={`${REVIEW_ID}-title`}>
          <h3 id={`${REVIEW_ID}-title`}>{t("olymp.t21.reviewTitle")}</h3>
          <ul className="olymp-check">
            {review.map((finding, i) => (
              <li key={i} className={FINDING_MARK[finding.kind]}>
                <TexText text={findingText(finding, columns)} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <details className="olymp-formulas">
        <summary>{t("olymp.t21.formulasTitle")}</summary>
        <p>
          <TexText text={t("olymp.t21.fMean")} />
        </p>
        <p>
          <TexText text={t("olymp.t21.fInstrument")} />
        </p>
        <p>
          <TexText text={t("olymp.t21.fRandom")} />
        </p>
        <p>
          <TexText text={t("olymp.t21.fFull")} />
        </p>
        <p className="muted">{t("olymp.t21.fMore")}</p>
      </details>
    </div>
  );
}
