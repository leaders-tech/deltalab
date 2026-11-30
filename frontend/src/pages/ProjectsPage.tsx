/*
This file shows "My projects": the user's lab projects, the button to create a new one from a template, rename, and delete.
Edit this file when the project list, the templates in the create dialog, or project actions change.
Copy this file as a starting point when you add another logged-in list page.
*/

import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../app/auth";
import { postJson } from "../shared/api";
import { PencilIcon, PendulumArt, TrashIcon } from "../shared/icons";
import type { Project, ProjectSummary } from "../shared/types";
import { TEMPLATES, formatDate, measurementsLabel, templateName, type Template } from "../shared/projects";
import { TexText } from "../shared/TexView";
import { lowerNoun, t } from "../shared/i18n";

function CreateDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [template, setTemplate] = useState("pendulum-v2");
  const [title, setTitle] = useState(t("tpl.pendulum.name"));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const titleTouched = useRef(false);

  const pick = (item: Template) => {
    setTemplate(item.id);
    if (!titleTouched.current) setTitle(item.name);
  };

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await postJson<{ project: Project }>("/projects/create", { template, title: title.trim() });
      navigate(`/projects/${data.project.id}`);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : t("projects.createFailed"));
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} labelledBy="create-title">
      <form onSubmit={create}>
        <h2 id="create-title">{t("projects.createTitle")}</h2>
        <p className="muted" style={{ marginTop: 6 }}>
          {t("projects.createLead")}
        </p>
        <div className="templates" role="group" aria-label={t("projects.template")}>
          {TEMPLATES.map((item) => (
            <button key={item.id} type="button" className="template" aria-pressed={template === item.id} disabled={!item.ready} onClick={() => pick(item)}>
              {item.ready ? <span className="badge blue">{t("projects.available")}</span> : <span className="badge">{t("projects.soon")}</span>}
              <span className="t-name">{item.name}</span>
              <span className="t-desc">
                <TexText text={item.description} />
              </span>
            </button>
          ))}
        </div>
        <label className="field">
          <span>{t("projects.titleLabel")}</span>
          <input
            className="input"
            maxLength={80}
            value={title}
            onChange={(event) => {
              titleTouched.current = true;
              setTitle(event.target.value);
            }}
          />
        </label>
        {error ? (
          <p role="alert" className="alert" style={{ marginTop: 12 }}>
            {error}
          </p>
        ) : null}
        <div className="modal-foot">
          <button type="button" className="btn secondary" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="submit" className="btn" disabled={busy || !title.trim()}>
            {busy ? t("projects.creating") : t("projects.create")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function Modal({ children, onClose, labelledBy, narrow }: { children: React.ReactNode; onClose: () => void; labelledBy: string; narrow?: boolean }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={narrow ? "modal narrow" : "modal"} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        {children}
      </div>
    </div>
  );
}

function RenameDialog({ project, onClose, onDone }: { project: ProjectSummary; onClose: () => void; onDone: (title: string) => void }) {
  const [title, setTitle] = useState(project.title);
  const [error, setError] = useState("");
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const data = await postJson<{ title: string }>("/projects/rename", { id: project.id, title: title.trim() });
      onDone(data.title);
    } catch (renameError) {
      setError(renameError instanceof Error ? renameError.message : t("projects.renameFailed"));
    }
  };
  return (
    <Modal onClose={onClose} labelledBy="rename-title" narrow>
      <form onSubmit={save}>
        <h2 id="rename-title">{t("projects.rename")}</h2>
        <label className="field" style={{ marginTop: 16 }}>
          <span>{t("projects.titleLabel")}</span>
          <input className="input" autoFocus maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
        {error ? (
          <p role="alert" className="alert" style={{ marginTop: 12 }}>
            {error}
          </p>
        ) : null}
        <div className="modal-foot">
          <button type="button" className="btn secondary" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="submit" className="btn" disabled={!title.trim()}>
            {t("common.save")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteDialog({ project, onClose, onDone }: { project: ProjectSummary; onClose: () => void; onDone: () => void }) {
  const [error, setError] = useState("");
  const remove = async () => {
    try {
      await postJson("/projects/delete", { id: project.id });
      onDone();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : t("projects.deleteFailed"));
    }
  };
  return (
    <Modal onClose={onClose} labelledBy="delete-title" narrow>
      <h2 id="delete-title">{t("projects.deleteTitle")}</h2>
      <p style={{ marginTop: 10 }}>
        {t("projects.deleteText", {
          title: project.title,
          measurements: lowerNoun(measurementsLabel(project.measurement_count)),
        })}
      </p>
      {error ? (
        <p role="alert" className="alert" style={{ marginTop: 12 }}>
          {error}
        </p>
      ) : null}
      <div className="modal-foot">
        <button type="button" className="btn secondary" onClick={onClose}>
          {t("common.cancel")}
        </button>
        <button type="button" className="btn danger" onClick={() => void remove()}>
          {t("common.delete")}
        </button>
      </div>
    </Modal>
  );
}

export function ProjectsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const copying = useRef<Set<number>>(new Set());
  const [copyingId, setCopyingId] = useState<number | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<ProjectSummary | null>(null);
  const [deleting, setDeleting] = useState<ProjectSummary | null>(null);


  const copy = async (project: ProjectSummary) => {
    if (copying.current.has(project.id)) return;
    copying.current.add(project.id);
    setCopyingId(project.id);
    setError("");
    try {
      const data = await postJson<{ project: Project }>("/projects/copy", { id: project.id });
      navigate(`/projects/${data.project.id}`);
    } catch (copyError) {
      setError(copyError instanceof Error ? copyError.message : t("projects.copyFailed"));
      copying.current.delete(project.id);
      setCopyingId(null);
    }
  };

  useEffect(() => {
    postJson<{ projects: ProjectSummary[] }>("/projects/list")
      .then((data) => setProjects(data.projects))
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : t("projects.loadFailed")));
  }, []);

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>{t("common.myProjects")}</h1>
          <p>{t("projects.hello", { name: user?.username ?? "" })}</p>
        </div>
      </div>

      {error ? (
        <p role="alert" className="alert">
          {error}
        </p>
      ) : null}

      {projects === null && !error ? <p className="center-note">{t("projects.loading")}</p> : null}

      {projects?.length === 0 ? (
        <section className="empty">
          <PendulumArt />
          <h2>{t("projects.emptyTitle")}</h2>
          <p>{t("projects.emptyText")}</p>
          <button className="btn lg" type="button" onClick={() => setCreating(true)}>
            {t("projects.createNew")}
          </button>
        </section>
      ) : null}

      {projects && projects.length > 0 ? (
        <div className="project-grid">
          <button type="button" className="project-card new-card" onClick={() => setCreating(true)}>
            <span className="plus" aria-hidden="true">
              +
            </span>
            {t("projects.new")}
          </button>
          {projects.map((project) => (
            <article key={project.id} className="project-card">
              <div className="thumb">
                <PendulumArt />
              </div>
              <span className="badge blue">{templateName(project.template, project.template_name)}</span>
              <h3>
                {/* The link stretches over the whole card (see .card-link in app.css). */}
                <Link className="card-link" to={`/projects/${project.id}`}>
                  {project.title}
                </Link>
              </h3>
              <div className="meta">
                <span>{measurementsLabel(project.measurement_count)}</span>
                <span>{formatDate(project.updated_at)}</span>
              </div>
              {project.template === "pendulum" ? (
                <button type="button" className="btn secondary project-copy" disabled={copyingId === project.id} onClick={() => void copy(project)}>
                  {t("projects.copyNewDesign")}
                </button>
              ) : null}
              <div className="card-actions">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={t("projects.renameNamed", { title: project.title })}
                  title={t("projects.rename")}
                  onClick={() => setRenaming(project)}
                >
                  <PencilIcon />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={t("projects.deleteNamed", { title: project.title })}
                  title={t("common.delete")}
                  onClick={() => setDeleting(project)}
                >
                  <TrashIcon />
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : null}

      {creating ? <CreateDialog onClose={() => setCreating(false)} /> : null}
      {renaming ? (
        <RenameDialog
          project={renaming}
          onClose={() => setRenaming(null)}
          onDone={(title) => {
            setProjects((list) => list?.map((p) => (p.id === renaming.id ? { ...p, title } : p)) ?? null);
            setRenaming(null);
          }}
        />
      ) : null}
      {deleting ? (
        <DeleteDialog
          project={deleting}
          onClose={() => setDeleting(null)}
          onDone={() => {
            setProjects((list) => list?.filter((p) => p.id !== deleting.id) ?? null);
            setDeleting(null);
          }}
        />
      ) : null}
    </main>
  );
}
