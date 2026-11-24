/*
This file shows one lab project: the top bar with the title, the problem report button and save status, the four stages,
and the 3D window.
It loads the project, keeps its state, and saves it to the server automatically.
Edit this file when the lab page layout, stage switching, or saving changes.
Copy this file as a starting point when another template needs its own lab page.
*/

import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../app/auth";
import { ApiError, apiUrl, postJson } from "../shared/api";
import { Logo } from "../shared/icons";
import { ProblemReport } from "../shared/ProblemReport";
import type { Project } from "../shared/types";
import type { LabEngine } from "../lab/engine";
import { normalizeState, pendulumReady, STAGES, type LabState, type Setup, type Stage } from "../lab/state";
import { LabStage } from "../lab/ui/LabStage";
import { SetupPanel } from "../lab/ui/SetupPanel";
import { MeasurePanel } from "../lab/ui/MeasurePanel";
import { Journal } from "../lab/ui/Journal";
import { GraphPanel } from "../lab/ui/GraphPanel";
import { ReportPanel } from "../lab/ui/ReportPanel";

type SaveStatus = "saved" | "saving" | "error";

/** Save the state a moment after the last change; on leaving the page send what is still waiting. */
function useAutosave(projectId: number, state: LabState | null) {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const pending = useRef<LabState | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const running = useRef<Promise<void>>(Promise.resolve());
  const loaded = useRef(false);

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
    if (!loaded.current) {
      loaded.current = true;
      return;
    }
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
  if (!setup.stand) return "Перетащите штатив со стола на синюю разметку";
  if (!setup.clamp) return "Перетащите муфту с лапкой на стойку штатива";
  if (!setup.string) return "Перетащите моток нити к кольцу на лапке";
  if (!setup.bob) return "Перетащите шар к концу нити";
  if (!setup.tape || !setup.stopwatch) return "Добавьте рулетку и секундомер — тоже перетаскиванием";
  return "Потяни шар и отпусти";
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
      setError(renameError instanceof Error ? renameError.message : "Не удалось переименовать.");
    }
  };

  return (
    <input
      className="title-input"
      value={value}
      maxLength={80}
      aria-label="Название проекта"
      title={error || "Название проекта — нажмите, чтобы изменить"}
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
    postJson<{ project: Project }>("/projects/get", { id })
      .then((data) => {
        setProject(data.project);
        setState(normalizeState(data.project.state));
      })
      .catch((loadError) => {
        setError(loadError instanceof ApiError && loadError.status === 404 ? "Проект не найден или принадлежит другому пользователю." : loadError.message);
      });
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
            <h1>Не получилось открыть</h1>
            <p className="lead">{error || "Проект не найден."}</p>
            <Link className="btn lg" style={{ marginTop: 24 }} to="/projects">
              К моим проектам
            </Link>
          </section>
        </div>
      </div>
    );
  }

  if (!project || !state) {
    return <p className="center-note">Открываем лабораторию…</p>;
  }

  const stage = state.stage;
  const show3d = stage === "setup" || stage === "measure";
  const ready = pendulumReady(state.setup);
  const tip =
    stage === "setup"
      ? assemblyTip(state.setup)
      : !state.setup.stand
        ? null
        : !ready
          ? "Мышью можно вращать и приближать стол"
          : "Потяни шар и отпусти · колёсико — приблизить";

  return (
    <div className="lab">
      <header className="labbar">
        <div className="labbar-left">
          <Link to="/projects" className="logo" title="К моим проектам" aria-label="К моим проектам">
            <Logo />
          </Link>
          <Link to="/projects" className="btn ghost sm">
            ← Проекты
          </Link>
          <TitleEditor key={project.title} project={project} onRenamed={(title) => setProject({ ...project, title })} />
        </div>
        <nav className="stages" aria-label="Этапы работы">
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
        <div className="labbar-right">
          <ProblemReport variant="inline" />
          <span className="save-status" aria-live="polite">
            <span className={`save-dot ${saveStatus === "saved" ? "" : saveStatus}`} aria-hidden="true" />
            <span>{saveStatus === "saved" ? "Сохранено" : saveStatus === "saving" ? "Сохраняем…" : "Нет связи — повторим"}</span>
          </span>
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
