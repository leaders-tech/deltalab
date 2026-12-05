/*
This file is the olympiad topic § 2.1 "Таблицы": a short theory, the experiment with the matchbox and the ruler,
the student's table and the volume of the box. The student's work is kept only in this browser (localStorage).
Edit this file when the texts or the order of the blocks of this topic change.
Copy this file as a starting point for the page of the next olympiad topic.
*/

import { useEffect, useState } from "react";
import { MeasureTable, REVIEW_ID } from "./MeasureTable";
import { MatchboxStage } from "./MatchboxStage";
import { checkVolume, emptyColumn, formatWithError, MAX_ROWS, MIN_ROWS, reviewResult, type Column, type VolumeCheck, type VolumeUnit } from "./tableCheck";
import { Tex, TexText } from "../shared/Tex";
import { numTex } from "../shared/tex";
import { t, type Key } from "../shared/i18n";

const STORAGE_KEY = "deltalab_olymp_2-1";
const RULES: Key[] = ["olymp.t21.rule1", "olymp.t21.rule2", "olymp.t21.rule3", "olymp.t21.rule4"];

type Saved = { columns: Column[]; volume: string; volumeUnit: VolumeUnit };

function freshState(): Saved {
  return { columns: [emptyColumn(), emptyColumn(), emptyColumn()], volume: "", volumeUnit: "cm3" };
}

const text = (value: unknown) => (typeof value === "string" ? value.slice(0, 20) : "");

/** Reads the saved work; anything broken or missing starts from an empty table. */
export function loadSaved(raw: string | null): Saved {
  const empty = freshState();
  try {
    const data = JSON.parse(raw ?? "null") as Partial<Saved> | null;
    if (!data || !Array.isArray(data.columns) || data.columns.length !== 3) return empty;
    const rows = Math.min(Math.max(...data.columns.map((c) => (Array.isArray(c?.values) ? c.values.length : 0)), MIN_ROWS), MAX_ROWS);
    const columns = data.columns.map((c) => ({
      name: text(c?.name),
      unit: ["mm", "cm", "m"].includes(c?.unit as string) ? (c.unit as Column["unit"]) : "",
      values: Array.from({ length: rows }, (_, i) => text(Array.isArray(c?.values) ? c.values[i] : "")),
      mean: text(c?.mean),
      instrument: text(c?.instrument),
    }));
    return { columns, volume: text(data.volume), volumeUnit: data.volumeUnit === "mm3" ? "mm3" : "cm3" };
  } catch {
    return empty;
  }
}

function readStorage(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function VolumeResult({ result, unit }: { result: VolumeCheck; unit: VolumeUnit }) {
  if (!result.ok) {
    const key: Key = result.reason === "table" ? "olymp.t21.volumeNeedTable" : result.reason === "number" ? "olymp.t21.volumeNumber" : "olymp.t21.volumeWrong";
    return (
      <p role="alert" className="alert">
        {t(key)}
      </p>
    );
  }
  const shown = formatWithError(result.volume, result.error);
  return (
    <div className="olymp-volume-result">
      <p className="olymp-answer">
        <TexText
          text={t("olymp.t21.volumeResult", { value: numTex(`(${shown.value} ± ${shown.error})`), unit: t(unit === "mm3" ? "unit.mm3" : "unit.cm3") })}
        />
      </p>
      <p className="muted small">
        <TexText text={t("olymp.t21.volumeError")} />
      </p>
      <p className={result.withinTruth ? "alert ok" : "alert"}>{t(result.withinTruth ? "olymp.t21.truthOk" : "olymp.t21.truthBad")}</p>
      <p>
        <button
          type="button"
          className="btn secondary sm"
          onClick={() => {
            const review = document.getElementById(REVIEW_ID);
            review?.scrollIntoView({ behavior: "smooth", block: "center" });
            review?.focus({ preventScroll: true });
          }}
        >
          {t("olymp.t21.reviewGo")}
        </button>
      </p>
    </div>
  );
}

export function TablesTopic() {
  const [saved, setSaved] = useState<Saved>(() => loadSaved(readStorage()));
  const [volumeCheck, setVolumeCheck] = useState<VolumeCheck | null>(null);
  // A new table after "Очистить всё" also forgets the last check of the old one.
  const [tableVersion, setTableVersion] = useState(0);
  // The magnifiers are offered only when the readings do not fit the box (#38).
  const [loupeOffered, setLoupeOffered] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // Private mode without storage: the work just is not kept after a reload.
    }
  }, [saved]);

  const clear = () => {
    setSaved(freshState());
    setVolumeCheck(null);
    setTableVersion((version) => version + 1);
  };

  return (
    <>
      <section className="olymp-card">
        <h2>{t("olymp.t21.taskTitle")}</h2>
        <p className="olymp-task">{t("olymp.t21.task")}</p>
        <p>{t("olymp.t21.taskEquipment")}</p>
        <p>
          <TexText text={t("olymp.t21.model")} />
        </p>
        <Tex tex="V = abc" display />
        <p>{t("olymp.t21.crumpled")}</p>
      </section>

      <section className="olymp-card">
        <h2>{t("olymp.t21.rulesTitle")}</h2>
        <ol className="olymp-rules">
          {RULES.map((key) => (
            <li key={key}>
              <TexText text={t(key)} />
            </li>
          ))}
        </ol>
        <p>
          <TexText text={t("olymp.t21.indirect")} />
        </p>
      </section>

      <section className="olymp-card">
        <h2>{t("olymp.t21.labTitle")}</h2>
        <p className="muted">{t("olymp.t21.labLead")}</p>
        <div className="olymp-lab">
          <MatchboxStage loupeOffered={loupeOffered} />
          <div>
            <MeasureTable
              key={tableVersion}
              columns={saved.columns}
              onChange={(columns) => {
                setVolumeCheck(null);
                setSaved((state) => ({ ...state, columns }));
              }}
              onCheck={(check) => {
                if (check.warnings.length) setLoupeOffered(true);
              }}
              review={volumeCheck?.ok ? reviewResult(saved.columns) : null}
            />
            <button type="button" className="btn ghost sm olymp-clear" onClick={clear}>
              {t("olymp.t21.clear")}
            </button>
          </div>
        </div>
      </section>

      <section className="olymp-card">
        <h2>{t("olymp.t21.volumeTitle")}</h2>
        <p>
          <TexText text={t("olymp.t21.volumeLead")} />
        </p>
        <form
          className="olymp-volume"
          onSubmit={(event) => {
            event.preventDefault();
            const result = checkVolume(saved.columns, saved.volume, saved.volumeUnit);
            setVolumeCheck(result);
            if (result.ok && !result.withinTruth) setLoupeOffered(true);
          }}
        >
          <label className="inline-field">
            <TexText text={t("olymp.t21.volumeLabel")} />
            <input
              className="input"
              inputMode="decimal"
              value={saved.volume}
              onChange={(event) => {
                setVolumeCheck(null);
                setSaved((state) => ({ ...state, volume: event.target.value }));
              }}
            />
          </label>
          <select
            className="input olymp-unit"
            value={saved.volumeUnit}
            aria-label={t("olymp.t21.volumeUnit")}
            onChange={(event) => {
              setVolumeCheck(null);
              setSaved((state) => ({ ...state, volumeUnit: event.target.value as VolumeUnit }));
            }}
          >
            <option value="cm3">{t("unit.cm3")}</option>
            <option value="mm3">{t("unit.mm3")}</option>
          </select>
          <button type="submit" className="btn">
            {t("olymp.t21.volumeCheck")}
          </button>
        </form>
        {volumeCheck ? <VolumeResult result={volumeCheck} unit={saved.volumeUnit} /> : null}
      </section>

      <section className="olymp-card">
        <h2>{t("olymp.t21.homeTitle")}</h2>
        <p>{t("olymp.t21.home")}</p>
      </section>

      <p className="muted small olymp-source">{t("olymp.t21.source")}</p>
    </>
  );
}
