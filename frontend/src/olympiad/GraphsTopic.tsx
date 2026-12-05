/*
This file is the olympiad topic § 2.2 "Графики": the task, the rules of a good graph, the experiment with the vase
(pour 40 ml at a time and read the level on the ruler), Table 2, the graph on millimetre paper with a line drawn by hand,
and what the graph tells: the shape of the vase. The student's work is kept only in this browser (localStorage).
Edit this file when the texts or the order of the blocks of this topic change.
Copy this file as a starting point for the page of the next olympiad topic.
*/

import { useEffect, useState } from "react";
import { GraphPaper } from "./GraphPaper";
import { emptyAxis, SCALES, tablePoints, type Axis, type LinePoint, type Quantity } from "./graphCheck";
import { MAX_PORTIONS } from "./vase";
import { VaseShape } from "./VaseShape";
import { VaseStage } from "./VaseStage";
import { VaseTable } from "./VaseTable";
import { TexText } from "../shared/Tex";
import { t, type Key } from "../shared/i18n";

const STORAGE_KEY = "deltalab_olymp_2-2";
const RULES: Key[] = ["olymp.t22.rule1", "olymp.t22.rule2", "olymp.t22.rule3", "olymp.t22.rule4"];
const MAX_LINE = 2000;

type Saved = { portions: number; readings: string[]; x: Axis; y: Axis; line: LinePoint[] };

function freshState(): Saved {
  return { portions: 0, readings: Array.from({ length: MAX_PORTIONS }, () => ""), x: emptyAxis(), y: emptyAxis(), line: [] };
}

const text = (value: unknown, length = 20) => (typeof value === "string" ? value.slice(0, length) : "");

function readAxis(value: unknown): Axis {
  const data = (value ?? {}) as Partial<Axis>;
  const quantity: Quantity = data.quantity === "V" || data.quantity === "h" ? data.quantity : "";
  const scale = SCALES.map(String).includes(data.scale as string) ? (data.scale as string) : "";
  return { quantity, start: text(data.start, 12), scale };
}

/** Reads the saved work; anything broken or missing starts from the beginning. */
export function loadSaved(raw: string | null): Saved {
  const empty = freshState();
  try {
    const data = JSON.parse(raw ?? "null") as Partial<Saved> | null;
    if (!data || typeof data !== "object") return empty;
    const portions = Number.isInteger(data.portions) ? Math.min(Math.max(data.portions as number, 0), MAX_PORTIONS) : 0;
    const readings = empty.readings.map((_, i) => text(Array.isArray(data.readings) ? data.readings[i] : ""));
    const line = Array.isArray(data.line)
      ? data.line
          .slice(0, MAX_LINE)
          .filter(
            (point): point is LinePoint =>
              Array.isArray(point) && point.length === 2 && point.every((value) => typeof value === "number" && Number.isFinite(value)),
          )
      : [];
    return { portions, readings, x: readAxis(data.x), y: readAxis(data.y), line };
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

export function GraphsTopic() {
  const [saved, setSaved] = useState<Saved>(() => loadSaved(readStorage()));
  // A new table after "Очистить всё" also forgets the last checks.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // Private mode without storage: the work just is not kept after a reload.
    }
  }, [saved]);

  const lastFilled = saved.readings.reduce((found, value, i) => (value.trim() ? i + 1 : found), 0);
  const columns = Math.max(saved.portions, lastFilled);
  const points = tablePoints(saved.readings.slice(0, columns));

  return (
    <>
      <section className="olymp-card">
        <h2>{t("olymp.t22.taskTitle")}</h2>
        <p className="olymp-task">{t("olymp.t22.task")}</p>
        <p>{t("olymp.t22.taskEquipment")}</p>
      </section>

      <section className="olymp-card">
        <h2>{t("olymp.t22.rulesTitle")}</h2>
        <ol className="olymp-rules">
          {RULES.map((key) => (
            <li key={key}>
              <TexText text={t(key)} />
            </li>
          ))}
        </ol>
        <p>
          <TexText text={t("olymp.t22.tableNote")} />
        </p>
      </section>

      <section className="olymp-card">
        <h2>{t("olymp.t22.labTitle")}</h2>
        <p className="muted">
          <TexText text={t("olymp.t22.labLead")} />
        </p>
        <div className="olymp-lab">
          <VaseStage
            portions={saved.portions}
            onPour={() => setSaved((state) => ({ ...state, portions: Math.min(state.portions + 1, MAX_PORTIONS) }))}
            onEmpty={() => setSaved((state) => ({ ...state, portions: 0 }))}
          />
          <div>
            <VaseTable key={version} readings={saved.readings} columns={columns} onChange={(readings) => setSaved((state) => ({ ...state, readings }))} />
            <button
              type="button"
              className="btn ghost sm olymp-clear"
              onClick={() => {
                setSaved(freshState());
                setVersion((value) => value + 1);
              }}
            >
              {t("olymp.t22.clear")}
            </button>
          </div>
        </div>
      </section>

      <section className="olymp-card">
        <h2>{t("olymp.t22.graphTitle")}</h2>
        <p>
          <TexText text={t("olymp.t22.graphLead")} />
        </p>
        <GraphPaper
          key={version}
          points={points}
          xAxis={saved.x}
          yAxis={saved.y}
          line={saved.line}
          onAxes={(x, y) => setSaved((state) => ({ ...state, x, y }))}
          onLine={(line) => setSaved((state) => ({ ...state, line: line.slice(0, MAX_LINE) }))}
        />
      </section>

      <section className="olymp-card">
        <h2>{t("olymp.t22.shapeTitle")}</h2>
        <VaseShape points={points} line={saved.line} />
      </section>

      <section className="olymp-card">
        <h2>{t("olymp.t22.homeTitle")}</h2>
        <p>{t("olymp.t22.home")}</p>
      </section>

      <p className="muted small olymp-source">{t("olymp.t22.source")}</p>
    </>
  );
}
