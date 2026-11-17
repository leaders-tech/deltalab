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
import { TEMPLATES, formatDate, measurementsLabel, type Template } from "../shared/projects";

function CreateDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [template, setTemplate] = useState("pendulum");
  const [title, setTitle] = useState("Математический маятник");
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
      setError(createError instanceof Error ? createError.message : "Не удалось создать проект.");
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} labelledBy="create-title">
      <form onSubmit={create}>
        <h2 id="create-title">Новый проект</h2>
        <p className="muted" style={{ marginTop: 6 }}>
          Выберите шаблон установки. Пока доступен один — остальные появятся позже.
        </p>
        <div className="templates" role="group" aria-label="Шаблон">
          {TEMPLATES.map((item) => (
            <button key={item.id} type="button" className="template" aria-pressed={template === item.id} disabled={!item.ready} onClick={() => pick(item)}>
              {item.ready ? <span className="badge blue">Доступно</span> : <span className="badge">Скоро</span>}
              <span className="t-name">{item.name}</span>
              <span className="t-desc">{item.description}</span>
            </button>
          ))}
        </div>
        <label className="field">
          <span>Название проекта</span>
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
            Отмена
          </button>
          <button type="submit" className="btn" disabled={busy || !title.trim()}>
            {busy ? "Создаём…" : "Создать"}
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
      setError(renameError instanceof Error ? renameError.message : "Не удалось переименовать.");
    }
  };
  return (
    <Modal onClose={onClose} labelledBy="rename-title" narrow>
      <form onSubmit={save}>
        <h2 id="rename-title">Переименовать</h2>
        <label className="field" style={{ marginTop: 16 }}>
          <span>Название проекта</span>
          <input className="input" autoFocus maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
        {error ? (
          <p role="alert" className="alert" style={{ marginTop: 12 }}>
            {error}
          </p>
        ) : null}
        <div className="modal-foot">
          <button type="button" className="btn secondary" onClick={onClose}>
            Отмена
          </button>
          <button type="submit" className="btn" disabled={!title.trim()}>
            Сохранить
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
      setError(deleteError instanceof Error ? deleteError.message : "Не удалось удалить.");
    }
  };
  return (
    <Modal onClose={onClose} labelledBy="delete-title" narrow>
      <h2 id="delete-title">Удалить проект?</h2>
      <p style={{ marginTop: 10 }}>
        «{project.title}» и {measurementsLabel(project.measurement_count).toLowerCase()} будут удалены навсегда.
      </p>
      {error ? (
        <p role="alert" className="alert" style={{ marginTop: 12 }}>
          {error}
        </p>
      ) : null}
      <div className="modal-foot">
        <button type="button" className="btn secondary" onClick={onClose}>
          Отмена
        </button>
        <button type="button" className="btn danger" onClick={() => void remove()}>
          Удалить
        </button>
      </div>
    </Modal>
  );
}

export function ProjectsPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<ProjectSummary | null>(null);
  const [deleting, setDeleting] = useState<ProjectSummary | null>(null);

  useEffect(() => {
    postJson<{ projects: ProjectSummary[] }>("/projects/list")
      .then((data) => setProjects(data.projects))
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : "Не удалось загрузить проекты."));
  }, []);

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>Мои проекты</h1>
          <p>Привет, {user?.username}! Здесь хранятся ваши установки и измерения.</p>
        </div>
        <button className="btn lg" type="button" onClick={() => setCreating(true)}>
          Создать новый проект
        </button>
      </div>

      {error ? (
        <p role="alert" className="alert">
          {error}
        </p>
      ) : null}

      {projects === null && !error ? <p className="center-note">Загружаем проекты…</p> : null}

      {projects?.length === 0 ? (
        <section className="empty">
          <PendulumArt />
          <h2>Пока нет ни одного проекта</h2>
          <p>Создайте первый: соберите маятник, снимите показания и найдите ускорение свободного падения.</p>
          <button className="btn lg" type="button" onClick={() => setCreating(true)}>
            Создать новый проект
          </button>
        </section>
      ) : null}

      {projects && projects.length > 0 ? (
        <div className="project-grid">
          <button type="button" className="project-card new-card" onClick={() => setCreating(true)}>
            <span className="plus" aria-hidden="true">
              +
            </span>
            Новый проект
          </button>
          {projects.map((project) => (
            <article key={project.id} className="project-card">
              <div className="thumb">
                <PendulumArt />
              </div>
              <span className="badge blue">{project.template_name}</span>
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
              <div className="card-actions">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Переименовать «${project.title}»`}
                  title="Переименовать"
                  onClick={() => setRenaming(project)}
                >
                  <PencilIcon />
                </button>
                <button type="button" className="icon-btn" aria-label={`Удалить «${project.title}»`} title="Удалить" onClick={() => setDeleting(project)}>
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
