/*
This file shows one lab project: the top bar with the title and save status, the four stages, and the 3D window.
It loads the project, keeps its state, and saves it to the server automatically.
Edit this file when the lab page layout, stage switching, or saving changes.
Copy this file as a starting point when another template needs its own lab page.
*/

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../app/auth";
import { ApiError, apiUrl, postJson } from "../shared/api";
import { Logo } from "../shared/icons";
import type { Project } from "../shared/types";
import type { LabEngine } from "../lab/engine";
import { normalizeState, pendulumReady, STAGES, type LabState, type Setup, type Stage } from "../lab/state";
import { LabStage } from "../lab/ui/LabStage";
import { SetupPanel } from "../lab/ui/SetupPanel";
import { MeasurePanel } from "../lab/ui/MeasurePanel";
import { Journal } from "../lab/ui/Journal";
import { GraphPanel } from "../lab/ui/GraphPanel";
import { ReportPanel } from "../lab/ui/ReportPanel";
import { QuickPanel } from "../app/QuickPanel";
import { t } from "../shared/i18n";

const MechanicsLab = lazy(() => import("../lab/mechanics/MechanicsLab").then((module) => ({ default: module.MechanicsLab })));
const SpatialLabPage = lazy(() => import("./SpatialLabPage").then((module) => ({ default: module.SpatialLabPage })));

type SaveStatus = "saved" | "saving" | "error";

/** Save the state a moment after the last change; on leaving the page send what is still waiting. */
function useAutosave(projectId: number, state: LabState | null) {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const pending = useRef<LabState | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const running = useRef<Promise<void>>(Promise.resolve());
  const initialState = useRef<LabState | null>(null);

  const retry = useRef<() => void>(() => {});

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    running.current = running.current.then(async () => {
      const next = pending.current;
      if (!next) return;
      pending.current = null;
      try {
        await postJson("/projects/save", { id: projectId, state: next });
        setStatus(pending.current ? "saving" : "saved");
      } catch {
        // Keep the newest unsaved state and try again a bit later.
        pending.current = pending.current ?? next;
        setStatus("error");
        timer.current = window.setTimeout(() => retry.current(), 5000);
      }
    });
    return running.current;
  }, [projectId]);

  useEffect(() => {
    retry.current = () => void flush();
  }, [flush]);

  useEffect(() => {
    if (!state) return;
    if (!initialState.current) initialState.current = state;
    if (state === initialState.current) return;
    pending.current = state;
    setStatus("saving");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 700);
  }, [state, flush]);

  useEffect(() => {
    const sendNow = () => {
      if (!pending.current) return;
      const body = new Blob([JSON.stringify({ id: projectId, state: pending.current })], { type: "application/json" });
      if (navigator.sendBeacon(apiUrl("/projects/save"), body)) pending.current = null;
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") sendNow();
    };
    window.addEventListener("pagehide", sendNow);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", sendNow);
      document.removeEventListener("visibilitychange", onHide);
      // Leaving the lab inside the app (for example back to the list): save right away.
      void flush();
    };
  }, [projectId, flush]);

  return status;
}

/** The next step of the assembly, shown at the bottom of the 3D window in stage 1. */
function assemblyTip(setup: Setup): string {
  if (!setup.stand) return t("lab.tip.stand");
  if (!setup.clamp) return t("lab.tip.clamp");
  if (!setup.string) return t("lab.tip.string");
  if (!setup.bob) return t("lab.tip.bob");
  if (!setup.tape || !setup.stopwatch) return t("lab.tip.instruments");
  return t("lab.tip.pull");
}

function TitleEditor({ project, onRenamed }: { project: Project; onRenamed: (title: string) => void }) {
  const [value, setValue] = useState(project.title);
  const [error, setError] = useState("");

  const commit = async () => {
    const title = value.trim();
    if (!title || title === project.title) {
      setValue(project.title);
      return;
    }
    try {
      const data = await postJson<{ title: string }>("/projects/rename", { id: project.id, title });
      onRenamed(data.title);
      setError("");
    } catch (renameError) {
      setValue(project.title);
      setError(renameError instanceof Error ? renameError.message : t("projects.renameFailed"));
    }
  };

  return (
    <input
      className="title-input"
      value={value}
      maxLength={80}
      aria-label={t("projects.titleLabel")}
      title={error || t("lab.titleHint")}
      aria-invalid={error ? true : undefined}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => void commit()}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          setValue(project.title);
          event.currentTarget.blur();
        }
      }}
    />
  );
}

export function LabPage() {
  const { projectId } = useParams();
  return <LabProject key={projectId} />;
}

function LabProject() {
  const { projectId } = useParams();
  const id = Number(projectId);
  const { user } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [state, setState] = useState<LabState | null>(null);
  const [error, setError] = useState("");
  const [engine, setEngine] = useState<LabEngine | null>(null);
  const saveStatus = useAutosave(id, state);

  const validId = Number.isInteger(id) && id > 0;

  useEffect(() => {
    if (!validId) return;
    let cancelled = false;
    postJson<{ project: Project }>("/projects/get", { id })
      .then((data) => {
        if (cancelled) return;
        setProject(data.project);
        if (data.project.template !== "pendulum-v2" && data.project.template !== "mechanics") setState(normalizeState(data.project.state));
      })
      .catch((loadError) => {
        if (!cancelled) setError(loadError instanceof ApiError && loadError.status === 404 ? t("lab.notFoundOther") : loadError.message);
      });
    return () => { cancelled = true; };
  }, [id, validId]);

  useEffect(() => {
    if (project) document.title = `${project.title} — DeltaLab`;
    return () => {
      document.title = "DeltaLab";
    };
  }, [project]);

  const update = useCallback((change: (s: LabState) => LabState) => {
    setState((current) => (current ? change(current) : current));
  }, []);

  const setStage = (stage: Stage) => update((s) => ({ ...s, stage }));

  if (error || !validId) {
    return (
      <div className="lab">
        <div className="auth-wrap">
          <section className="auth-card" style={{ textAlign: "center" }}>
            <h1>{t("lab.openFailed")}</h1>
            <p className="lead">{error || t("lab.notFound")}</p>
            <Link className="btn lg" style={{ marginTop: 24 }} to="/projects">
              {t("common.toMyProjects")}
            </Link>
          </section>
        </div>
      </div>
    );
  }

  if (project?.template === "mechanics") {
    return <Suspense fallback={<p className="center-note">{t("lab.opening")}</p>}><MechanicsLab project={project} /></Suspense>;
  }

  if (project?.template === "pendulum-v2") {
    return <Suspense fallback={<p className="center-note">{t("lab.opening")}</p>}><SpatialLabPage key={project.id} project={project} /></Suspense>;
  }

  if (!project || !state) {
    return <p className="center-note">{t("lab.opening")}</p>;
  }

  const stage = state.stage;
  const show3d = stage === "setup" || stage === "measure";
  const ready = pendulumReady(state.setup);
  const tip = stage === "setup" ? assemblyTip(state.setup) : !state.setup.stand ? null : !ready ? t("lab.tip.orbit") : t("lab.tip.pullZoom");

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
          <TitleEditor key={project.title} project={project} onRenamed={(title) => setProject({ ...project, title })} />
        </div>
        <nav className="stages" aria-label={t("lab.stages")}>
          {STAGES.map((item, index) => (
            <button
              key={item.id}
              type="button"
              aria-label={`${index + 1}. ${item.title}`}
              aria-current={stage === item.id ? "step" : undefined}
              onClick={() => setStage(item.id)}
            >
              <span className="num">{index + 1}</span>
              <span className="label">{item.title}</span>
            </button>
          ))}
        </nav>
        <div className="labbar-right" aria-live="polite">
          <span className={`save-dot ${saveStatus === "saved" ? "" : saveStatus}`} aria-hidden="true" />
          <span>{saveStatus === "saved" ? t("lab.saved") : saveStatus === "saving" ? t("common.saving") : t("lab.saveOffline")}</span>
        </div>
      </header>

      <main className="lab-main">
        <div className={show3d ? "lab-grid" : ""}>
          <div className="stage-col sticky">
            <LabStage
              setup={state.setup}
              hidden={!show3d}
              onEngine={setEngine}
              tip={show3d ? tip : null}
              assembling={stage === "setup"}
              onSetupChange={(setup) => update((s) => ({ ...s, setup }))}
            />
          </div>
          {stage === "setup" ? (
            <SetupPanel setup={state.setup} onChange={(setup) => update((s) => ({ ...s, setup }))} onNext={() => setStage("measure")} />
          ) : null}
          {stage === "measure" ? <MeasurePanel engine={engine} state={state} update={update} goToSetup={() => setStage("setup")} /> : null}
        </div>
        {stage === "measure" ? (
          <Journal state={state} onDelete={(mid) => update((s) => ({ ...s, measurements: s.measurements.filter((m) => m.id !== mid) }))} />
        ) : null}
        {stage === "graph" ? (
          <>
            <GraphPanel state={state} update={update} />
            <Journal state={state} />
          </>
        ) : null}
        {stage === "report" ? <ReportPanel title={project.title} username={user?.username ?? ""} state={state} update={update} /> : null}
      </main>
    </div>
  );
}
