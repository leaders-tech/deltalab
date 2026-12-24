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
import { type Change, FreeScene, type FreeMode } from "../freelab/FreeScene";
import {
  commandFor,
  DEFAULTS,
  KINDS,
  LINK_KINDS,
  LINK_LIMITS,
  MAX_OBJECTS,
  newId,
  normalizeState,
  record,
  redo,
  SCREWED,
  SPRING_K,
  SURFACE_LIMITS,
  undo,
  withoutObject,
  type Arrangement,
  type FreeKind,
  type FreeLink,
  type FreeObject,
  type FreeState,
  type History,
  type LinkKind,
} from "../freelab/layout";
import type { Refusal } from "../freelab/place";
import type { CursorHint } from "../lab3d/Bench";
import { BenchHelp, CursorHintLabel } from "../lab3d/BenchHelp";
import { typing } from "../lab3d/input";
import { MATERIALS } from "../lab3d/catalog";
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
  roller: "free.kind.roller",
  tube: "free.kind.tube",
  cone: "free.kind.cone",
  prism: "free.kind.prism",
  weight: "free.kind.weight",
  incline: "free.kind.incline",
  stand: "free.kind.stand",
  pulley: "free.kind.pulley",
  beaker: "free.kind.beaker",
};

const LINK_NAME: Record<LinkKind, Key> = {
  thread: "free.thread",
  spring: "free.spring",
  pulley: "free.pulleyThread",
  hinge: "free.hinge",
};

/** The labels of the sizes of each kind (the units are in the labels). */
const SIZE_NAMES: Record<FreeKind, Key[]> = {
  ball: ["free.size.diameter"],
  block: ["free.size.width", "free.size.height", "free.size.depth"],
  cylinder: ["free.size.diameter", "free.size.height"],
  roller: ["free.size.diameter", "free.size.length"],
  tube: ["free.size.diameter", "free.size.length", "free.size.wall"],
  cone: ["free.size.diameter", "free.size.height"],
  prism: ["free.size.base", "free.size.height", "free.size.length"],
  weight: ["free.size.mass"],
  incline: ["free.size.angle", "free.size.length", "free.size.width"],
  stand: ["free.size.height"],
  pulley: ["free.size.height"],
  beaker: ["free.size.diameter", "free.size.height", "free.size.water"],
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

/** What to say when an object cannot be moved, turned or resized as asked: {name} is in its way. */
const REFUSED: Record<Change, Key> = {
  move: "free.occupied",
  lift: "free.occupied",
  turn: "free.occupiedTurn",
  size: "free.occupiedSize",
};
/** A message about a place, over the 3D window. */
type Notice = { key: Key; by?: string };

/** The rows of the "?" panel about arranging the table. */
const ARRANGE_HELP: { group: Key; rows: [Key, Key][] }[] = [
  {
    group: "free.help.arrange",
    rows: [
      ["free.help.keysDrag", "free.help.doDrag"],
      ["free.help.keysAlt", "free.help.doAlt"],
      ["free.help.keysShiftDrag", "free.help.doShiftDrag"],
      ["free.help.keysRing", "free.help.doRing"],
      ["free.help.keysLift", "free.help.doLift"],
      ["free.help.keysNudge", "free.help.doNudge"],
      ["free.help.keysTurn", "free.help.doTurn"],
      ["free.help.keysDelete", "free.help.doDelete"],
      ["free.help.keysUndo", "free.help.doUndo"],
      ["free.help.keysRedo", "free.help.doRedo"],
      ["free.help.keysDuplicate", "free.help.doDuplicate"],
      ["free.help.keysLink", "free.help.doLink"],
      ["free.help.keysRun", "free.help.doRun"],
      ["free.help.keysEsc", "free.help.doEsc"],
    ],
  },
];

/** The turn of an object as the field shows it: degrees in (−180, 180], to a tenth. */
const turnDegrees = (yaw: number): number => {
  const degrees = Math.round(((yaw * 180) / Math.PI) * 10) / 10;
  const wrapped = ((((degrees + 180) % 360) + 360) % 360) - 180;
  return wrapped === -180 ? 180 : Math.round(wrapped * 10) / 10;
};

/** The surface of a stand and a pulley is not edited (nothing slides on them in an experiment). */
const FIXED_SURFACE = new Set<FreeKind>(["stand", "pulley", "beaker"]);

/**
A number field that keeps what the student types until Enter or leaving it, then gives the value within its limits. When
onCommit answers false (the change does not fit on the table), the field shows the value there is again.
*/
function SizeField({
  label,
  value,
  min,
  max,
  onCommit,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onCommit: (value: number) => boolean | void;
  hint?: string;
}) {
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
    if (next !== value && onCommit(next) === false) setText(String(value));
  };
  return (
    <label className="free-field" title={hint}>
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

const noticeOf = (change: Change, refusal: Refusal): Notice =>
  refusal.by !== null ? { key: REFUSED[change], by: refusal.by } : { key: refusal.why === "high" ? "free.tooHigh" : "free.hingeTooLow" };

export function FreeLabPage({ project, onProject }: { project: Project; onProject: (project: Project) => void }) {
  const [state, setState] = useState<FreeState>(() => normalizeState(project.state));
  const [history, setHistory] = useState<History>({ past: [], future: [] });
  const [scene, setScene] = useState<FreeScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<FreeMode>("build");
  const [hint, setHint] = useState<{ hint: CursorHint | null; at: { x: number; y: number } | null }>({ hint: null, at: null });
  /** Tying a thread or a spring: the tool, and the first end once it is picked. */
  const [linkTool, setLinkTool] = useState<LinkKind | null>(null);
  /** The ends picked so far (a thread over a pulley: the first object, the pulley, the second object). */
  const [linkPicks, setLinkPicks] = useState<string[]>([]);
  const [linkWrong, setLinkWrong] = useState<Key | null>(null);
  /** Why something could not be put where it was asked to. */
  const [notice, setNotice] = useState<Notice | null>(null);
  const pickRef = useRef<(id: string) => void>(() => undefined);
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
  const change = useCallback((next: Arrangement, before?: Arrangement) => {
    const { objects, links } = latest.current.state;
    setHistory((current) => record(current, before ?? { objects, links }));
    setState((current) => ({ ...current, objects: next.objects, links: next.links }));
  }, []);

  // A message goes after a while; one about a refused place goes sooner, when the object gets a free one.
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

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
          onEdit: (objects, before) => change({ objects, links: latest.current.state.links }, { objects: before, links: latest.current.state.links }),
          onPickLink: (id) => pickRef.current(id),
          onHint: (h, at) => setHint({ hint: h, at }),
          onRefuse: (what) => setNotice(what && noticeOf(what.change, what.refusal)),
        });
        // A project saved when objects could still overlap: they are put side by side, and the student is told.
        const { objects, links } = latest.current.state;
        created.setArrangement(objects, links);
        const apart = created.untangled();
        if (apart) {
          setState((current) => ({ ...current, objects: apart }));
          setNotice({ key: "free.untangled" });
        }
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
    scene?.setArrangement(state.objects, state.links);
  }, [scene, state.objects, state.links]);

  useEffect(() => {
    if (scene) scene.linkTool = linkTool;
  }, [scene, linkTool]);

  /** An end of a thread or a spring is picked; with the second one it is tied, as long as the two ends stand now. */
  const kindOf = (id: string) => state.objects.find((o) => o.id === id)?.kind;
  const screwed = (id: string) => {
    const kind = kindOf(id);
    return kind !== undefined && SCREWED.has(kind);
  };

  /** An end of a link is picked; with the last one the link is made. */
  pickRef.current = (id: string) => {
    if (!linkTool || !scene) return;
    if (linkPicks.includes(id)) return;
    const picks = [...linkPicks, id];
    const step = picks.length;
    setLinkWrong(null);
    // A hinge swings what is picked first: it cannot be screwed to the table; a pulley thread goes over a pulley.
    if (linkTool === "hinge" && step === 1 && screwed(id)) return setLinkWrong("free.linkWrongHinge");
    if (linkTool === "pulley" && step === 2 && kindOf(id) !== "pulley") return setLinkWrong("free.linkWrongPulley");
    if (linkTool === "pulley" && step !== 2 && kindOf(id) === "pulley") return setLinkWrong("free.linkWrongPulleyEnd");
    const needed = linkTool === "pulley" ? 3 : 2;
    if (step < needed) {
      setLinkPicks(picks);
      if (step === 1) scene.select(id);
      return;
    }
    const taken = new Set([...state.objects.map((o) => o.id), ...state.links.map((l) => l.id)]);
    const limit = (value: number) => Math.min(Math.max(Math.round(value * 1000), LINK_LIMITS.length[0]), LINK_LIMITS.length[1]);
    let objects = state.objects;
    let link: FreeLink;
    if (linkTool === "pulley") {
      const [a, via, b] = picks;
      link = { id: newId(taken), kind: "pulley", a, b, via, length: limit(scene.pulleyLength(a, via, b)), k: SPRING_K };
    } else if (linkTool === "hinge") {
      const [a, b] = picks;
      const hung = scene.hungUnder(a, b);
      if (!hung) return;
      objects = hung;
      link = { id: newId(taken), kind: "hinge", a, b, length: LINK_LIMITS.length[0], k: SPRING_K };
    } else {
      const [a, b] = picks;
      const p = scene.hookOf(a);
      const q = scene.hookOf(b);
      link = { id: newId(taken), kind: linkTool, a, b, length: p && q ? limit(p.distanceTo(q)) : 300, k: SPRING_K };
    }
    change({ objects, links: [...state.links, link] });
    setLinkTool(null);
    setLinkPicks([]);
  };

  const startLink = (kind: LinkKind) => {
    setLinkPicks([]);
    setLinkWrong(null);
    setLinkTool((current) => (current === kind ? null : kind));
  };

  const cancelLink = () => {
    setLinkTool(null);
    setLinkPicks([]);
    setLinkWrong(null);
  };

  /** What the student does next while tying a link. */
  const linkStep = (): string => {
    if (!linkTool) return t("free.linksHint");
    if (linkWrong) return t(linkWrong);
    const first = linkPicks[0] ? nameOf(linkPicks[0]) : "";
    if (linkTool === "hinge") return linkPicks.length === 0 ? t("free.hingeFirst") : t("free.hingeSecond", { first });
    if (linkTool === "pulley") return linkPicks.length === 0 ? t("free.linkFirst") : linkPicks.length === 1 ? t("free.pulleySecond", { first }) : t("free.pulleyThird", { first });
    return linkPicks.length === 0 ? t("free.linkFirst") : t("free.linkSecond", { first });
  };


  const editLink = (id: string, patch: Partial<FreeLink>) =>
    change({ objects: state.objects, links: state.links.map((l) => (l.id === id ? { ...l, ...patch } : l)) });

  /** "Weight 2": the name of the kind and the number of the object among those of its kind. */
  const nameOf = (id: string): string => {
    const object = state.objects.find((o) => o.id === id);
    if (!object) return "?";
    const same = state.objects.filter((o) => o.kind === object.kind);
    return same.length > 1 ? `${t(KIND_NAME[object.kind])} ${same.indexOf(object) + 1}` : t(KIND_NAME[object.kind]);
  };

  const building = mode === "build";
  const selectedObject = state.objects.find((o) => o.id === selected) ?? null;

  const add = (kind: FreeKind) => {
    if (!scene || mode !== "build" || state.objects.length >= MAX_OBJECTS) return;
    const spec = DEFAULTS[kind];
    const object: FreeObject = {
      id: newId(new Set(state.objects.map((o) => o.id))),
      kind,
      material: spec.material,
      size: [...spec.size],
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
    };
    const spot = scene.spotFor(object);
    if (!spot) return setNotice({ key: "free.noRoom" });
    setNotice(null);
    change({ objects: [...state.objects, { ...object, ...spot }], links: state.links });
    setTimeout(() => scene.select(object.id), 0);
  };

  const edit = (id: string, patch: Partial<FreeObject>) =>
    change({ objects: state.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)), links: state.links });

  /** Other sizes for an object, when it fits on the table with them. */
  const resize = (id: string, size: number[]): boolean => {
    if (!building) return false;
    const next = scene?.resized(id, size);
    if (!next) return false;
    edit(id, next);
    return true;
  };

  const remove = useCallback(() => {
    const { state: s, selected: id, mode: m } = latest.current;
    if (!id || m !== "build") return;
    change(withoutObject({ objects: s.objects, links: s.links }, id));
  }, [change]);

  const duplicate = useCallback(() => {
    const { state: s, selected: id, mode: m } = latest.current;
    const original = s.objects.find((o) => o.id === id);
    if (!original || !scene || m !== "build" || s.objects.length >= MAX_OBJECTS) return;
    const copy: FreeObject = { ...original, size: [...original.size], id: newId(new Set(s.objects.map((o) => o.id))), y: 0 };
    const spot = scene.spotFor(copy, original.x, original.z);
    if (!spot) return setNotice({ key: "free.noRoom" });
    setNotice(null);
    change({ objects: [...s.objects, { ...copy, ...spot }], links: s.links });
    setTimeout(() => scene.select(copy.id), 0);
  }, [change, scene]);

  const step = useCallback((back: boolean) => {
    const { state: s, history: h, mode: m } = latest.current;
    if (m !== "build") return;
    const present = { objects: s.objects, links: s.links };
    const result = back ? undo(h, present) : redo(h, present);
    if (!result) return;
    setHistory(result.history);
    setState((current) => ({ ...current, objects: result.arrangement.objects, links: result.arrangement.links }));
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
        case "lift":
          if (!building || !latest.current.selected) return;
          scene.lift(command.dy);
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
          cancelLink();
          scene.select(null);
          return;
      }
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [scene, remove, duplicate, step, toggleRun]);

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
                        onChange={(event) =>
                          // A new material brings its own surface: a friction or a bounce set by hand goes.
                          edit(selectedObject.id, { material: event.target.value as FreeObject["material"], friction: undefined, bounce: undefined })
                        }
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
                      onCommit={(value) => resize(selectedObject.id, selectedObject.size.map((v, j) => (j === i ? value : v)))}
                    />
                  ))}
                  {/* A stand, a pulley, an incline and a beaker are screwed to the table: they are not raised. */}
                  {screwed(selectedObject.id) ? null : (
                    <SizeField
                      label={t("free.size.heightAbove")}
                      value={Math.round(selectedObject.y * 1000)}
                      min={0}
                      max={1000}
                      onCommit={(value) => building && scene?.setHeight(selectedObject.id, value / 1000)}
                    />
                  )}
                  <SizeField
                    label={t("free.size.turn")}
                    value={turnDegrees(selectedObject.yaw)}
                    min={-180}
                    max={180}
                    onCommit={(value) => building && scene?.turnTo(selectedObject.id, (value * Math.PI) / 180)}
                  />
                  {FIXED_SURFACE.has(selectedObject.kind) ? null : (
                    <>
                      <SizeField
                        label={t("free.friction")}
                        hint={t("free.surfaceHint")}
                        value={selectedObject.friction ?? MATERIALS[selectedObject.material].surface.friction}
                        min={SURFACE_LIMITS.friction[0]}
                        max={SURFACE_LIMITS.friction[1]}
                        onCommit={(value) => building && edit(selectedObject.id, { friction: value })}
                      />
                      <SizeField
                        label={t("free.bounce")}
                        hint={t("free.surfaceHint")}
                        value={selectedObject.bounce ?? MATERIALS[selectedObject.material].surface.restitution}
                        min={SURFACE_LIMITS.bounce[0]}
                        max={SURFACE_LIMITS.bounce[1]}
                        onCommit={(value) => building && edit(selectedObject.id, { bounce: value })}
                      />
                    </>
                  )}
                  <div className="free-actions">
                    <button
                      type="button"
                      className="btn secondary sm"
                      disabled={!building}
                      onClick={() => scene?.turn(Math.PI / 12)}
                      aria-label={t("free.turnLeft")}
                      title={t("free.turnLeft")}
                    >
                      ↺ 15°
                    </button>
                    <button
                      type="button"
                      className="btn secondary sm"
                      disabled={!building}
                      onClick={() => scene?.turn(-Math.PI / 12)}
                      aria-label={t("free.turnRight")}
                      title={t("free.turnRight")}
                    >
                      ↻ 15°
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
            <section className="card free-card">
              <h2>{t("free.links")}</h2>
              <p className="muted small" role="status">
                {linkStep()}
              </p>
              <div className="free-kinds">
                {LINK_KINDS.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    className="btn secondary sm"
                    aria-pressed={linkTool === kind}
                    disabled={!scene || !building || state.objects.length < (kind === "pulley" ? 3 : 2)}
                    onClick={() => startLink(kind)}
                  >
                    {t(LINK_NAME[kind])}
                  </button>
                ))}
                {linkTool ? (
                  <button type="button" className="btn ghost sm" title="Esc" onClick={cancelLink}>
                    {t("common.cancel")}
                  </button>
                ) : null}
              </div>
              {state.links.map((link) => (
                <div key={link.id} className="free-link">
                  <div className="free-link-head">
                    <span>
                      {t(LINK_NAME[link.kind])}: {nameOf(link.a)} — {nameOf(link.b)}
                    </span>
                    <button
                      type="button"
                      className="btn ghost sm"
                      disabled={!building}
                      aria-label={t("free.removeLink")}
                      title={t("free.removeLink")}
                      onClick={() => change({ objects: state.objects, links: state.links.filter((l) => l.id !== link.id) })}
                    >
                      ✕
                    </button>
                  </div>
                  {link.kind === "hinge" ? null : (
                    <SizeField
                      label={t(link.kind === "spring" ? "free.springRest" : "free.threadLength")}
                      value={link.length}
                      min={LINK_LIMITS.length[0]}
                      max={LINK_LIMITS.length[1]}
                      onCommit={(value) => building && editLink(link.id, { length: value })}
                    />
                  )}
                  {link.kind === "spring" ? (
                    <SizeField
                      label={t("free.springK")}
                      value={link.k}
                      min={LINK_LIMITS.k[0]}
                      max={LINK_LIMITS.k[1]}
                      onCommit={(value) => building && editLink(link.id, { k: value })}
                    />
                  ) : null}
                </div>
              ))}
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
              {notice ? (
                <p className="alert free-notice" role="alert">
                  {t(notice.key, { name: notice.by ? nameOf(notice.by) : "" })}
                </p>
              ) : null}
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
