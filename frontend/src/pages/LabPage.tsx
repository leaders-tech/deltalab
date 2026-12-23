/*
This file shows one lab project: the top bar with the title and save status, the four stages, and the 3D window.
It loads the project, keeps its state, and saves it to the server automatically. A new project opens with the foreword
(task, equipment, order of work, #48); the side panel and the journal fold away with an animation so that the 3D window
takes most of the screen, and the 3D window with its panel opens on the whole screen.
Edit this file when the lab page layout, stage switching, or saving changes.
Copy this file as a starting point when another template needs its own lab page.
*/

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { FreeLabPage } from "./FreeLabPage";
import { TitleEditor } from "../shared/TitleEditor";
import { useAutosave } from "../shared/useAutosave";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../app/auth";
import { ApiError, postJson } from "../shared/api";
import { ButtonArrow, Logo } from "../shared/icons";
import type { Project } from "../shared/types";
import type { LabEngine } from "../lab/engine";
import { templateReady } from "../shared/projects";
import { normalizeState, pendulumReady, STAGES, type LabState, type Setup, type Stage } from "../lab/state";
import { LabStage } from "../lab/ui/LabStage";
import { SetupPanel } from "../lab/ui/SetupPanel";
import { MeasurePanel } from "../lab/ui/MeasurePanel";
import { Journal } from "../lab/ui/Journal";
import { GraphPanel } from "../lab/ui/GraphPanel";
import { ReportPanel } from "../lab/ui/ReportPanel";
import { IntroDialog } from "../lab/ui/IntroDialog";
import { useFullscreen } from "../shared/Fullscreen";
import { QuickPanel } from "../app/QuickPanel";
import { t } from "../shared/i18n";

/** The next step of the assembly, shown at the bottom of the 3D window in stage 1. */
function assemblyTip(setup: Setup): string {
  if (!setup.stand) return t("lab.tip.stand");
  if (!setup.clamp) return t("lab.tip.clamp");
  if (!setup.string) return t("lab.tip.string");
  if (!setup.bob) return t("lab.tip.bob");
  if (!setup.tape || !setup.stopwatch) return t("lab.tip.instruments");
  return t("lab.tip.pull");
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d={open ? "M9 6l6 6-6 6" : "M15 6l-6 6 6 6"} />
    </svg>
  );
}

/** A window that folds away with an animation and leaves a tab with its name to open it again (#48). */
function Foldable({ kind, name, folded, onToggle, children }: { kind: "side" | "journal"; name: string; folded: boolean; onToggle: () => void; children: ReactNode }) {
  const label = t(folded ? "lab.unfold" : "lab.fold", { name });
  return (
    <div className={`fold fold-${kind}${folded ? " folded" : ""}`}>
      <button type="button" className="fold-toggle" aria-expanded={!folded} aria-label={label} title={label} onClick={onToggle}>
        <Chevron open={kind === "side" ? !folded : folded} />
        <span className="fold-name">{name}</span>
      </button>
      <div className="fold-body" inert={folded}>
        {children}
      </div>
    </div>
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
  const saveStatus = useAutosave<LabState>(id, state);
  // The foreword opens by itself until it is read, and again from the "Задание" button.
  const [introOpen, setIntroOpen] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [sideFolded, setSideFolded] = useState(false);
  const [journalFolded, setJournalFolded] = useState(false);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const fullscreen = useFullscreen(gridRef);

  useEffect(() => {
    if (!reveal) return;
    const timer = window.setTimeout(() => setReveal(false), 700);
    return () => window.clearTimeout(timer);
  }, [reveal]);

  const validId = Number.isInteger(id) && id > 0;

  useEffect(() => {
    if (!validId) return;
    postJson<{ project: Project }>("/projects/get", { id })
      .then((data) => {
        setProject(data.project);
        // A free lab keeps its own state (FreeLabPage): it is never read as a pendulum, so this page never saves over it.
        // A project of a removed lab is shown read-only below: no lab state, so autosave never overwrites its data.
        if (data.project.template !== "freelab" && templateReady(data.project.template)) setState(normalizeState(data.project.state));
      })
      .catch((loadError) => {
        setError(loadError instanceof ApiError && loadError.status === 404 ? t("lab.notFoundOther") : loadError.message);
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
          <section className="auth-card auth-note">
            <h1>{t("lab.openFailed")}</h1>
            <p className="lead">{error || t("lab.notFound")}</p>
            <Link className="btn arrow" to="/projects">
              <span>{t("common.toMyProjects")}</span>
              <ButtonArrow />
            </Link>
          </section>
        </div>
      </div>
    );
  }

  if (project && project.template === "freelab") {
    return <FreeLabPage project={project} onProject={setProject} />;
  }

  if (project && !templateReady(project.template)) {
    return (
      <div className="lab">
        <div className="auth-wrap">
          <section className="auth-card auth-note">
            <h1>{t("lab.unavailableTitle")}</h1>
            <p className="lead">{t("lab.unavailableText")}</p>
            <Link className="btn arrow" to="/projects">
              <span>{t("common.toMyProjects")}</span>
              <ButtonArrow />
            </Link>
          </section>
        </div>
      </div>
    );
  }

  if (!project || !state) {
    return <p className="center-note">{t("lab.opening")}</p>;
  }

  const stage = state.stage;
  const show3d = stage === "setup" || stage === "measure";
  const ready = pendulumReady(state.setup);
  const tip = stage === "setup" ? assemblyTip(state.setup) : !state.setup.stand ? null : !ready ? t("lab.tip.orbit") : t("lab.tip.pullZoom");
  const showIntro = introOpen || !state.intro;
  const side =
    stage === "setup" ? (
      <SetupPanel setup={state.setup} onChange={(setup) => update((s) => ({ ...s, setup }))} onNext={() => setStage("measure")} />
    ) : stage === "measure" ? (
      <MeasurePanel engine={engine} state={state} update={update} goToSetup={() => setStage("setup")} />
    ) : null;
  const gridClass = ["lab-grid", sideFolded ? "wide" : "", fullscreen.on ? "lab-full" : ""].filter(Boolean).join(" ");
  const journal = (onDelete?: (mid: string) => void) => (
    <Foldable kind="journal" name={t("journal.title")} folded={journalFolded} onToggle={() => setJournalFolded((value) => !value)}>
      <Journal state={state} onDelete={onDelete} />
    </Foldable>
  );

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
          <button type="button" className="btn ghost sm" onClick={() => setIntroOpen(true)}>
            {t("lab.intro.open")}
          </button>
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

      <main className={reveal ? "lab-main lab-reveal" : "lab-main"}>
        <div className={show3d ? gridClass : ""} ref={gridRef}>
          <div className="stage-col sticky">
            <LabStage
              setup={state.setup}
              hidden={!show3d}
              onEngine={setEngine}
              tip={show3d ? tip : null}
              assembling={stage === "setup"}
              onSetupChange={(setup) => update((s) => ({ ...s, setup }))}
              fullscreen={show3d ? fullscreen : undefined}
            />
          </div>
          {side ? (
            <Foldable kind="side" name={t(stage === "setup" ? "setup.title" : "measure.aside")} folded={sideFolded} onToggle={() => setSideFolded((value) => !value)}>
              {side}
            </Foldable>
          ) : null}
        </div>
        {stage === "measure" ? journal((mid) => update((s) => ({ ...s, measurements: s.measurements.filter((m) => m.id !== mid) }))) : null}
        {stage === "graph" ? (
          <>
            <GraphPanel state={state} update={update} />
            {journal()}
          </>
        ) : null}
        {stage === "report" ? <ReportPanel title={project.title} username={user?.username ?? ""} state={state} update={update} /> : null}
      </main>
      {showIntro ? (
        <IntroDialog
          onClose={() => {
            setIntroOpen(false);
            if (!state.intro) update((s) => ({ ...s, intro: true }));
            setReveal(true);
          }}
        />
      ) : null}
    </div>
  );
}
