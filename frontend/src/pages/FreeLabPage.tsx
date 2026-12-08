/*
This file is a project of the free lab: the top bar (back, name, saving), on the left the catalogue of objects and the
properties of the selected object, on the right the 3D table (freelab/FreeScene.ts) with the buttons "run", "pause" and
"back to the start". The page keeps the arrangement of the table, saves it (shared/useAutosave.ts), undoes and redoes it,
and turns the keys into commands (freelab/layout.ts). The physics is never saved: "run" always starts from the arrangement.
Edit this file when the panels of the free lab, its buttons or its keys change.
Copy this file as a starting point for the page of another kind of project with a 3D table.
*/

import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { QuickPanel } from "../app/QuickPanel";
import { FreeScene, type FreeMode } from "../freelab/FreeScene";
import {
  commandFor,
  DEFAULTS,
  KINDS,
  MAX_OBJECTS,
  newId,
  normalizeState,
  record,
  redo,
  undo,
  type FreeKind,
  type FreeObject,
  type FreeState,
  type History,
} from "../freelab/layout";
import type { CursorHint } from "../lab3d/Bench";
import { BenchHelp, CursorHintLabel } from "../lab3d/BenchHelp";
import { typing } from "../lab3d/input";
import { loadPhysics, physicsLoaded } from "../lab3d/physics";
import { FullscreenButton, useFullscreen } from "../shared/Fullscreen";
import { t, type Key } from "../shared/i18n";
import { Logo } from "../shared/icons";
import { TitleEditor } from "../shared/TitleEditor";
import type { Project } from "../shared/types";
import { useAutosave } from "../shared/useAutosave";

const KIND_NAME: Record<FreeKind, Key> = {
  ball: "free.kind.ball",
  block: "free.kind.block",
  cylinder: "free.kind.cylinder",
  weight: "free.kind.weight",
  incline: "free.kind.incline",
};

/** The labels of the sizes of each kind (the units are in the labels). */
const SIZE_NAMES: Record<FreeKind, Key[]> = {
  ball: ["free.size.diameter"],
  block: ["free.size.width", "free.size.height", "free.size.depth"],
  cylinder: ["free.size.diameter", "free.size.height"],
  weight: ["free.size.mass"],
  incline: ["free.size.angle", "free.size.length", "free.size.width"],
};

const MATERIAL_NAME: Record<string, Key> = {
  steel: "free.mat.steel",
  brass: "free.mat.brass",
  aluminium: "free.mat.aluminium",
  wood: "free.mat.wood",
  plastic: "free.mat.plastic",
  rubber: "free.mat.rubber",
  glass: "free.mat.glass",
};

/** The rows of the "?" panel about arranging the table. */
const ARRANGE_HELP: { group: Key; rows: [Key, Key][] }[] = [
  {
    group: "free.help.arrange",
    rows: [
      ["free.help.keysDrag", "free.help.doDrag"],
      ["free.help.keysAlt", "free.help.doAlt"],
      ["free.help.keysNudge", "free.help.doNudge"],
      ["free.help.keysTurn", "free.help.doTurn"],
      ["free.help.keysDelete", "free.help.doDelete"],
      ["free.help.keysUndo", "free.help.doUndo"],
      ["free.help.keysRedo", "free.help.doRedo"],
      ["free.help.keysDuplicate", "free.help.doDuplicate"],
      ["free.help.keysRun", "free.help.doRun"],
      ["free.help.keysEsc", "free.help.doEsc"],
    ],
  },
];

/** A number field that keeps what the student types until Enter or leaving it, then gives the value within its limits. */
function SizeField({ label, value, min, max, onCommit }: { label: string; value: number; min: number; max: number; onCommit: (value: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const number = Number(text.replace(",", "."));
    if (!Number.isFinite(number)) {
      setText(String(value));
      return;
    }
    const next = Math.min(Math.max(number, min), max);
    setText(String(next));
    if (next !== value) onCommit(next);
  };
  return (
    <label className="free-field">
      <span>{label}</span>
      <input
        type="text"
        inputMode="decimal"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") {
            setText(String(value));
            event.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}

export function FreeLabPage({ project, onProject }: { project: Project; onProject: (project: Project) => void }) {
  const [state, setState] = useState<FreeState>(() => normalizeState(project.state));
  const [history, setHistory] = useState<History>({ past: [], future: [] });
  const [scene, setScene] = useState<FreeScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<FreeMode>("build");
  const [hint, setHint] = useState<{ hint: CursorHint | null; at: { x: number; y: number } | null }>({ hint: null, at: null });
  const saveStatus = useAutosave<FreeState>(project.id, state);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const fullscreen = useFullscreen(boxRef);
  // The latest values for the handlers of the scene and of the keys (they are made once).
  const latest = useRef({ state, history, selected, mode });
  latest.current = { state, history, selected, mode };

  useEffect(() => {
    document.title = `${project.title} — DeltaLab`;
    return () => {
      document.title = "DeltaLab";
    };
  }, [project.title]);

  /** A new arrangement by the student: it is kept and the one before goes to the undo history. */
  const change = useCallback((objects: FreeObject[], before: FreeObject[] = latest.current.state.objects) => {
    setHistory((current) => record(current, before));
    setState((current) => ({ ...current, objects }));
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let gone = false;
    let created: FreeScene | null = null;
    const make = () => {
      if (gone) return;
      try {
        created = new FreeScene(canvas, {
          onSelect: setSelected,
          onMode: setMode,
          onEdit: (objects, before) => change(objects, before),
          onHint: (h, at) => setHint({ hint: h, at }),
        });
      } catch {
        setFailed(true);
        return;
      }
      setScene(created);
    };
    if (physicsLoaded()) make();
    else loadPhysics().then(make, () => !gone && setFailed(true));
    return () => {
      gone = true;
      created?.dispose();
    };
  }, [change]);

  useEffect(() => {
    scene?.setObjects(state.objects);
  }, [scene, state.objects]);

  const selectedObject = state.objects.find((o) => o.id === selected) ?? null;

  const add = (kind: FreeKind) => {
    if (!scene || mode !== "build" || state.objects.length >= MAX_OBJECTS) return;
    const spec = DEFAULTS[kind];
    const half = kind === "incline" ? { hx: spec.size[1] / 2000, hz: spec.size[2] / 2000 } : { hx: 0.04, hz: 0.04 };
    const spot = scene.freeSpot(half.hx, half.hz);
    const object: FreeObject = {
      id: newId(new Set(state.objects.map((o) => o.id))),
      kind,
      material: spec.material,
      size: [...spec.size],
      x: spot.x,
      y: 0,
      z: spot.z,
      yaw: 0,
    };
    change([...state.objects, object]);
    setTimeout(() => scene.select(object.id), 0);
  };

  const edit = (id: string, patch: Partial<FreeObject>) => change(state.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)));

  const remove = useCallback(() => {
    const { state: s, selected: id, mode: m } = latest.current;
    if (!id || m !== "build") return;
    change(s.objects.filter((o) => o.id !== id));
  }, [change]);

  const duplicate = useCallback(() => {
    const { state: s, selected: id, mode: m } = latest.current;
    const original = s.objects.find((o) => o.id === id);
    if (!original || !scene || m !== "build" || s.objects.length >= MAX_OBJECTS) return;
    const copy: FreeObject = {
      ...original,
      size: [...original.size],
      id: newId(new Set(s.objects.map((o) => o.id))),
      x: original.x + 0.06,
      z: original.z + 0.06,
      y: 0,
    };
    change([...s.objects, copy]);
    setTimeout(() => scene.select(copy.id), 0);
  }, [change, scene]);

  const step = useCallback((back: boolean) => {
    const { state: s, history: h, mode: m } = latest.current;
    if (m !== "build") return;
    const result = back ? undo(h, s.objects) : redo(h, s.objects);
    if (!result) return;
    setHistory(result.history);
    setState((current) => ({ ...current, objects: result.objects }));
  }, []);

  const toggleRun = useCallback(() => {
    if (!scene) return;
    if (scene.mode === "run") scene.pause();
    else scene.run();
  }, [scene]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!scene || typing(event.target) || (event.repeat && event.code === "Space")) return;
      const command = commandFor(event);
      if (!command) return;
      const building = scene.mode === "build";
      switch (command.kind) {
        case "nudge":
          if (!building || !latest.current.selected) return;
          scene.nudge(command.dx, command.dz);
          break;
        case "turn":
          if (!building || !latest.current.selected) return;
          scene.turn(command.angle);
          break;
        case "delete":
          if (!building || !latest.current.selected) return;
          remove();
          break;
        case "undo":
          step(true);
          break;
        case "redo":
          step(false);
          break;
        case "duplicate":
          duplicate();
          break;
        case "run":
          toggleRun();
          break;
        case "deselect":
          scene.select(null);
          return;
      }
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [scene, remove, duplicate, step, toggleRun]);

  const building = mode === "build";
  return (
    <div className="lab">
      <header className="labbar">
        <div className="labbar-left">
          <QuickPanel />
          <Link to="/projects" className="logo" title={t("common.toMyProjects")} aria-label={t("common.toMyProjects")}>
            <Logo />
          </Link>
          <Link to="/projects" className="btn ghost sm">
            {t("lab.backToProjects")}
          </Link>
          <TitleEditor key={project.title} project={project} onRenamed={(title) => onProject({ ...project, title })} />
        </div>
        <div className="labbar-right" aria-live="polite">
          <span className={`save-dot ${saveStatus === "saved" ? "" : saveStatus}`} aria-hidden="true" />
          <span>{saveStatus === "saved" ? t("lab.saved") : saveStatus === "saving" ? t("common.saving") : t("lab.saveOffline")}</span>
        </div>
      </header>

      <main className="lab-main">
        <div className="free-grid">
          <aside className="free-side">
            <section className="card free-card">
              <h2>{t("free.catalogue")}</h2>
              <p className="muted small">{building ? t("free.catalogueHint") : t("free.catalogueRunning")}</p>
              <div className="free-kinds">
                {KINDS.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    className="btn secondary sm"
                    disabled={!scene || !building || state.objects.length >= MAX_OBJECTS}
                    onClick={() => add(kind)}
                  >
                    {t(KIND_NAME[kind])}
                  </button>
                ))}
              </div>
              <p className="muted small">{t("free.count", { n: state.objects.length, max: MAX_OBJECTS })}</p>
            </section>
            <section className="card free-card">
              <h2>{t("free.properties")}</h2>
              {selectedObject ? (
                <div className="free-props">
                  <p className="free-selected">{t(KIND_NAME[selectedObject.kind])}</p>
                  {DEFAULTS[selectedObject.kind].materials.length > 1 ? (
                    <label className="free-field">
                      <span>{t("free.material")}</span>
                      <select
                        value={selectedObject.material}
                        disabled={!building}
                        onChange={(event) => edit(selectedObject.id, { material: event.target.value as FreeObject["material"] })}
                      >
                        {DEFAULTS[selectedObject.kind].materials.map((m) => (
                          <option key={m} value={m}>
                            {t(MATERIAL_NAME[m])}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  {SIZE_NAMES[selectedObject.kind].map((name, i) => (
                    <SizeField
                      key={`${selectedObject.id}-${i}`}
                      label={t(name)}
                      value={selectedObject.size[i]}
                      min={DEFAULTS[selectedObject.kind].min[i]}
                      max={DEFAULTS[selectedObject.kind].max[i]}
                      onCommit={(value) => building && edit(selectedObject.id, { size: selectedObject.size.map((v, j) => (j === i ? value : v)) })}
                    />
                  ))}
                  <div className="free-actions">
                    <button
                      type="button"
                      className="btn secondary sm"
                      disabled={!building}
                      onClick={() => scene?.turn(Math.PI / 12)}
                      aria-label={t("free.turnLeft")}
                      title={t("free.turnLeft")}
                    >
                      ⟲ 15°
                    </button>
                    <button
                      type="button"
                      className="btn secondary sm"
                      disabled={!building}
                      onClick={() => scene?.turn(-Math.PI / 12)}
                      aria-label={t("free.turnRight")}
                      title={t("free.turnRight")}
                    >
                      ⟳ 15°
                    </button>
                    <button type="button" className="btn secondary sm" disabled={!building} onClick={duplicate} title="Ctrl+D">
                      {t("free.duplicate")}
                    </button>
                    <button type="button" className="btn secondary sm" disabled={!building} onClick={remove} title="Delete">
                      {t("free.delete")}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="muted small">{t("free.nothingSelected")}</p>
              )}
            </section>
          </aside>

          <div className="free-stage-col" ref={boxRef}>
            <div className="free-runbar" role="group" aria-label={t("free.experiment")}>
              {mode === "run" ? (
                <button type="button" className="btn sm" disabled={!scene} onClick={() => scene?.pause()} title="Space">
                  {t("free.pause")}
                </button>
              ) : (
                <button type="button" className="btn sm" disabled={!scene} onClick={() => scene?.run()} title="Space">
                  {mode === "pause" ? t("free.resume") : t("free.run")}
                </button>
              )}
              <button type="button" className="btn secondary sm" disabled={!scene || building} onClick={() => scene?.reset()}>
                {t("free.reset")}
              </button>
              <button type="button" className="btn secondary sm" disabled={!building || history.past.length === 0} onClick={() => step(true)} title="Ctrl+Z">
                {t("free.undo")}
              </button>
              <button type="button" className="btn secondary sm" disabled={!building || history.future.length === 0} onClick={() => step(false)} title="Ctrl+Y">
                {t("free.redo")}
              </button>
              <span className="free-mode" role="status">
                {mode === "build" ? t("free.modeBuild") : mode === "run" ? t("free.modeRun") : t("free.modePause")}
              </span>
            </div>
            <div className="olymp-stage free-stage">
              <canvas ref={canvasRef} tabIndex={0} role="img" aria-label={t("free.view")} />
              {failed ? <p className="no3d">{t("lab.noWebgl")}</p> : null}
              <FullscreenButton state={fullscreen} />
              <CursorHintLabel hint={hint.hint} at={hint.at} />
              {!failed && scene ? (
                <div className="stage-tools">
                  <BenchHelp extra={ARRANGE_HELP} />
                  <button type="button" className="btn secondary sm" title="Home" onClick={() => scene.resetView()}>
                    {t("lab3d.resetCamera")}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
