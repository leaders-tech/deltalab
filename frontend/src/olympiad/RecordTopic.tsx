/*
This file is the olympiad topic § 2.3 "Запись численного результата": the three parts of a record (number, error, unit),
the rules of rounding with examples, and six exercises: a calculator in 3D shows a number and an error with all their
digits, the student writes the error rounded, the number to the same place, a common factor 10^k if wanted, the unit and,
if he likes, the relative error; "Проверить запись" names every rule that holds and every mistake (recordCheck.ts). The
student's work is kept only in this browser (localStorage).
Edit this file when the texts or the order of the blocks of this topic change.
Copy this file as a starting point for the page of the next olympiad topic.
*/

import { useEffect, useState } from "react";
import { CalculatorStage } from "./CalculatorStage";
import { checkAnswer, emptyAnswer, EXERCISES, UNITS, type Answer, type UnitId, type Verdict, type Why } from "./recordCheck";
import { TexText } from "../shared/Tex";
import { numTex } from "../shared/tex";
import { DECIMAL, t, type Key } from "../shared/i18n";

const STORAGE_KEY = "deltalab_olymp_2-3";
const RULES: Key[] = ["olymp.t23.rule1", "olymp.t23.rule2", "olymp.t23.rule3", "olymp.t23.rule4", "olymp.t23.rule5"];
const EXAMPLES: Key[] = ["olymp.t23.example1", "olymp.t23.example2", "olymp.t23.example3"];
const STATEMENTS: Key[] = ["olymp.t23.ex1", "olymp.t23.ex2", "olymp.t23.ex3", "olymp.t23.ex4", "olymp.t23.ex5", "olymp.t23.ex6"];

const UNIT_NAME: Record<UnitId, Key> = {
  mm: "olymp.t23.unitMm",
  cm: "olymp.t23.unitCm",
  m: "olymp.t23.unitM",
  g: "olymp.t23.unitG",
  kg: "olymp.t23.unitKg",
  s: "olymp.t23.unitS",
  Hz: "olymp.t23.unitHz",
  cm3: "olymp.t23.unitCm3",
  gcm3: "olymp.t23.unitGcm3",
};

const OK_TEXT: Record<Verdict["rule"], Key> = {
  error: "olymp.t23.okError",
  value: "olymp.t23.okValue",
  unit: "olymp.t23.okUnit",
  eps: "olymp.t23.okEps",
};

const BAD_TEXT: Record<Why, Key> = {
  errorNumber: "olymp.t23.badErrorNumber",
  errorRaw: "olymp.t23.badErrorRaw",
  errorMany: "olymp.t23.badErrorMany",
  errorFew: "olymp.t23.badErrorFew",
  errorWrong: "olymp.t23.badErrorWrong",
  valueNumber: "olymp.t23.badValueNumber",
  valueMany: "olymp.t23.badValueMany",
  valueFew: "olymp.t23.badValueFew",
  valueWrong: "olymp.t23.badValueWrong",
  power: "olymp.t23.badPower",
  unit: "olymp.t23.badUnit",
  eps: "olymp.t23.badEps",
};

/** `answers`: what the student typed for each exercise; `solved`: which exercises were checked and right. */
type Saved = { index: number; answers: Answer[]; solved: boolean[] };

function freshState(): Saved {
  return { index: 0, answers: EXERCISES.map(emptyAnswer), solved: EXERCISES.map(() => false) };
}

const text = (value: unknown, length = 24) => (typeof value === "string" ? value.slice(0, length) : "");

/** Reads the saved work; anything broken or missing starts from the beginning. */
export function loadSaved(raw: string | null): Saved {
  const empty = freshState();
  try {
    const data = JSON.parse(raw ?? "null") as Partial<Saved> | null;
    if (!data || typeof data !== "object") return empty;
    const index = Number.isInteger(data.index) ? Math.min(Math.max(data.index as number, 0), EXERCISES.length - 1) : 0;
    const answers = empty.answers.map((blank, i) => {
      const given = Array.isArray(data.answers) ? (data.answers[i] as Partial<Answer> | null) : null;
      if (!given || typeof given !== "object") return blank;
      const unit = UNITS.includes(given.unit as UnitId) ? (given.unit as string) : "";
      return { value: text(given.value), error: text(given.error), power: text(given.power, 3), unit, eps: text(given.eps) };
    });
    const solved = empty.solved.map((_, i) => Array.isArray(data.solved) && data.solved[i] === true);
    return { index, answers, solved };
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

/** A number of an exercise as the site writes it: a comma in Russian and Kazakh, a point in English. */
const shown = (value: string) => value.replace(".", DECIMAL);

export function RecordTopic() {
  const [saved, setSaved] = useState<Saved>(() => loadSaved(readStorage()));
  const [verdicts, setVerdicts] = useState<Verdict[] | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // Private mode without storage: the work just is not kept after a reload.
    }
  }, [saved]);

  const exercise = EXERCISES[saved.index];
  const answer = saved.answers[saved.index];
  const solvedCount = saved.solved.filter(Boolean).length;
  const lines = [
    { symbol: exercise.symbol, text: shown(exercise.value) },
    { symbol: `Δ${exercise.symbol}`, text: shown(exercise.error) },
  ];

  const change = (patch: Partial<Answer>) => {
    setVerdicts(null);
    setSaved((state) => ({ ...state, answers: state.answers.map((item, i) => (i === state.index ? { ...item, ...patch } : item)) }));
  };

  const go = (index: number) => {
    setVerdicts(null);
    setSaved((state) => ({ ...state, index: Math.min(Math.max(index, 0), EXERCISES.length - 1) }));
  };

  const check = () => {
    const result = checkAnswer(exercise, answer);
    setVerdicts(result.verdicts);
    if (result.correct) setSaved((state) => ({ ...state, solved: state.solved.map((done, i) => done || i === state.index) }));
  };

  const correct = verdicts !== null && verdicts.every((verdict) => verdict.why === null);

  return (
    <>
      <section className="olymp-card">
        <h2>{t("olymp.t23.taskTitle")}</h2>
        <p className="olymp-task">{t("olymp.t23.task")}</p>
        <p>{t("olymp.t23.taskEquipment")}</p>
      </section>

      <section className="olymp-card">
        <h2>{t("olymp.t23.rulesTitle")}</h2>
        <ol className="olymp-rules">
          {RULES.map((key) => (
            <li key={key}>
              <TexText text={t(key)} />
            </li>
          ))}
        </ol>
        <h3>{t("olymp.t23.examplesTitle")}</h3>
        <ul className="olymp-examples">
          {EXAMPLES.map((key) => (
            <li key={key}>
              <TexText text={t(key)} />
            </li>
          ))}
        </ul>
      </section>

      <section className="olymp-card">
        <h2>{t("olymp.t23.labTitle")}</h2>
        <p className="muted">
          <TexText text={t("olymp.t23.labLead")} />
        </p>
        <div className="olymp-lab">
          <CalculatorStage lines={lines} />
          <div className="olymp-record">
            <p className="olymp-record-head">
              <strong>{t("olymp.t23.exercise", { n: saved.index + 1, total: EXERCISES.length })}</strong>
              <span className="muted">{t("olymp.t23.score", { n: solvedCount, total: EXERCISES.length })}</span>
            </p>
            <p>
              <TexText
                text={t(STATEMENTS[saved.index], { value: numTex(shown(exercise.value)), error: numTex(shown(exercise.error)) })}
              />
            </p>
            <form
              className="olymp-answer"
              aria-label={t("olymp.t23.answer")}
              onSubmit={(event) => {
                event.preventDefault();
                check();
              }}
            >
              <div className="olymp-answer-line">
                <span aria-hidden="true">(</span>
                <input
                  className="input olymp-cell olymp-answer-number"
                  inputMode="decimal"
                  autoComplete="off"
                  value={answer.value}
                  aria-label={t("olymp.t23.valueLabel")}
                  onChange={(event) => change({ value: event.target.value })}
                />
                <span aria-hidden="true">±</span>
                <input
                  className="input olymp-cell olymp-answer-number"
                  inputMode="decimal"
                  autoComplete="off"
                  value={answer.error}
                  aria-label={t("olymp.t23.errorLabel")}
                  onChange={(event) => change({ error: event.target.value })}
                />
                <span aria-hidden="true">) · 10</span>
                <input
                  className="input olymp-cell olymp-answer-power"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={3}
                  value={answer.power}
                  aria-label={t("olymp.t23.powerLabel")}
                  onChange={(event) => change({ power: event.target.value })}
                />
                <select className="input olymp-answer-unit" value={answer.unit} aria-label={t("olymp.t23.unitLabel")} onChange={(event) => change({ unit: event.target.value })}>
                  <option value="">{t("olymp.t23.unitNone")}</option>
                  {UNITS.map((unit) => (
                    <option key={unit} value={unit}>
                      {t(UNIT_NAME[unit])}
                    </option>
                  ))}
                </select>
              </div>
              <label className="olymp-answer-eps">
                <span>{t("olymp.t23.epsLabel")}</span>
                <input className="input olymp-cell" inputMode="decimal" autoComplete="off" value={answer.eps} onChange={(event) => change({ eps: event.target.value })} />
              </label>
              <div className="olymp-dims">
                <button type="submit" className="btn sm">
                  {t("olymp.t23.check")}
                </button>
                <button type="button" className="btn secondary sm" disabled={saved.index === 0} onClick={() => go(saved.index - 1)}>
                  {t("olymp.t23.prev")}
                </button>
                <button type="button" className="btn secondary sm" disabled={saved.index === EXERCISES.length - 1} onClick={() => go(saved.index + 1)}>
                  {t("olymp.t23.next")}
                </button>
              </div>
            </form>
            {verdicts ? (
              <ul className="olymp-check" aria-live="polite">
                {verdicts.map((verdict) => (
                  <li key={verdict.rule} className={verdict.why === null ? "ok" : "bad"}>
                    {verdict.why === null ? t(OK_TEXT[verdict.rule]) : t(BAD_TEXT[verdict.why])}
                  </li>
                ))}
                {correct ? <li className="ok done">{t("olymp.t23.good")}</li> : null}
              </ul>
            ) : null}
            <button
              type="button"
              className="btn ghost sm olymp-clear"
              onClick={() => {
                setSaved(freshState());
                setVerdicts(null);
              }}
            >
              {t("olymp.t23.clear")}
            </button>
          </div>
        </div>
      </section>

      <section className="olymp-card">
        <h2>{t("olymp.t23.homeTitle")}</h2>
        <p>{t("olymp.t23.home")}</p>
      </section>

      <p className="muted small olymp-source">{t("olymp.t23.source")}</p>
    </>
  );
}
