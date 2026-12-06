/*
This file is the olympiad topic § 2.2 "Графики": the task, the rules of a good graph, the experiment with the vase
(carry the jug with the mouse and lean it with the arrow keys to measure about 40 ml in the cylinder, then carry the cylinder
over the vase and pour, read the level on the ruler; the site keeps the water really poured after each portion to check the table), Table 2, the graph on millimetre paper with a line drawn by hand,
and what the graph tells: the shape of the vase. The student's work is kept only in this browser (localStorage).
Edit this file when the texts or the order of the blocks of this topic change.
Copy this file as a starting point for the page of the next olympiad topic.
*/

import { useEffect, useState } from "react";
import { GraphPaper } from "./GraphPaper";
import { emptyAxis, idealPours, idealVolumes, SCALES, tablePoints, type Axis, type LinePoint, type Quantity } from "./graphCheck";
import { capacityMl, CYLINDER_MAX_ML, MAX_PORTIONS } from "./vase";
import { VaseShape } from "./VaseShape";
import { VaseStage } from "./VaseStage";
import { VaseTable } from "./VaseTable";
import { TexText } from "../shared/Tex";
import { t, type Key } from "../shared/i18n";

const STORAGE_KEY = "deltalab_olymp_2-2";
const RULES: Key[] = ["olymp.t22.rule1", "olymp.t22.rule2", "olymp.t22.rule3", "olymp.t22.rule4"];
const MAX_LINE = 2000;

/**
`pours`: the water in the vase after each portion poured into it, ml (the site knows it, the page never shows it);
`vase`: the water in the vase now, ml (it is not a portion when water is poured out again); `cylinder`: the water in the
measuring cylinder, ml; `volumes` and `readings`: the rows V and h written by the student.
*/
type Saved = { pours: number[]; vase: number; cylinder: number; volumes: string[]; readings: string[]; x: Axis; y: Axis; line: LinePoint[] };

const emptyRow = () => Array.from({ length: MAX_PORTIONS }, () => "");

function freshState(): Saved {
  return { pours: [], vase: 0, cylinder: 0, volumes: emptyRow(), readings: emptyRow(), x: emptyAxis(), y: emptyAxis(), line: [] };
}

const lastFilled = (row: string[]) => row.reduce((found, value, i) => (value.trim() ? i + 1 : found), 0);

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
    const readings = empty.readings.map((_, i) => text(Array.isArray(data.readings) ? data.readings[i] : ""));
    // Work saved before #49 had only the number of 40 ml portions and a volume row filled by the site.
    const old = data as { portions?: unknown };
    const oldPortions = Number.isInteger(old.portions) ? Math.min(Math.max(old.portions as number, 0), MAX_PORTIONS) : 0;
    let pours: number[] = [];
    if (Array.isArray(data.pours)) {
      for (const value of data.pours.slice(0, MAX_PORTIONS)) {
        const last = pours.length ? pours[pours.length - 1] : 0;
        if (typeof value !== "number" || !Number.isFinite(value) || value <= last || value > capacityMl()) break;
        pours.push(value);
      }
    } else {
      pours = idealPours(oldPortions);
    }
    const cylinder = typeof data.cylinder === "number" && Number.isFinite(data.cylinder) ? Math.min(Math.max(data.cylinder, 0), CYLINDER_MAX_ML) : 0;
    const ideal = idealVolumes(MAX_PORTIONS);
    const oldColumns = Math.max(oldPortions, lastFilled(readings));
    const volumes = empty.volumes.map((_, i) =>
      Array.isArray(data.volumes) ? text(data.volumes[i]) : i < oldColumns && !Array.isArray(data.pours) ? ideal[i] : "",
    );
    const line = Array.isArray(data.line)
      ? data.line
          .slice(0, MAX_LINE)
          .filter(
            (point): point is LinePoint =>
              Array.isArray(point) && point.length === 2 && point.every((value) => typeof value === "number" && Number.isFinite(value)),
          )
      : [];
    const lastPour = pours.length ? pours[pours.length - 1] : 0;
    const vase = typeof data.vase === "number" && Number.isFinite(data.vase) ? Math.min(Math.max(data.vase, 0), capacityMl()) : lastPour;
    return { pours, vase, cylinder, volumes, readings, x: readAxis(data.x), y: readAxis(data.y), line };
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

/**
Everything on the table stands still: this much water is in the vase and in the cylinder. Water that came into the vase
is one portion (the site writes down how much water the vase holds then); water poured out of the vase starts the table
again from what is left.
*/
export function settle(state: Saved, water: { vase: number; cylinder: number }): Saved {
  let pours = state.pours;
  if (water.vase > state.vase + 0.05) {
    if (pours.length < MAX_PORTIONS) pours = [...pours, water.vase];
  } else if (water.vase < state.vase - 0.05) {
    pours = [];
  }
  const cylinder = Math.min(Math.max(water.cylinder, 0), CYLINDER_MAX_ML);
  if (pours === state.pours && water.vase === state.vase && cylinder === state.cylinder) return state;
  return { ...state, pours, vase: water.vase, cylinder };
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

  const columns = Math.max(saved.pours.length, lastFilled(saved.readings), lastFilled(saved.volumes));
  const points = tablePoints(saved.readings.slice(0, columns), saved.volumes.slice(0, columns));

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
            vase={saved.vase}
            cylinder={saved.cylinder}
            portions={saved.pours.length}
            onSettle={(water) => setSaved((state) => settle(state, water))}
            onEmptyVase={() => setSaved((state) => ({ ...state, pours: [], vase: 0 }))}
            onEmptyCylinder={() => setSaved((state) => ({ ...state, cylinder: 0 }))}
          />
          <div>
            <VaseTable
              key={version}
              volumes={saved.volumes}
              readings={saved.readings}
              pours={saved.pours}
              columns={columns}
              onChange={(volumes, readings) => setSaved((state) => ({ ...state, volumes, readings }))}
            />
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
