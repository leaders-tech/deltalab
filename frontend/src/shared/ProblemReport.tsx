/*
This file is the "Сообщить о проблеме" button and form for every page of the React app (the lab included).
It sends the message, an optional contact, the page address, and up to 5 files to /api/reports/create.
Only logged-in users see it. The landing page has the same form in plain JS (src/landing/report.js); keep them alike.
Edit this file when the report form changes. Do not copy it; render <ProblemReport /> where the button is needed.
*/

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "../app/auth";
import { ApiError, postJson } from "./api";
import { ACCEPT_FILES, addFiles, MIN_MESSAGE_LENGTH, namePastedFiles, sizeText } from "./reportFiles";

type Status = { text: string; kind: "" | "error" | "ok" };

/** Turn an error from the server into a clear message for the student. */
export function reportErrorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "Войдите в аккаунт, чтобы отправить сообщение.";
    if (error.status === 413) return "Файлы слишком большие. Уберите часть файлов.";
    return error.message;
  }
  return "Не удалось отправить. Попробуйте позже.";
}

function ReportForm({ onClose }: { onClose: () => void }) {
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<Status>({ text: "", kind: "" });
  const [sending, setSending] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);
  const id = useId();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Do not close a form that is already gone.
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const pick = (newFiles: File[]) => {
    const result = addFiles(files, newFiles);
    setFiles(result.files);
    setStatus({ text: result.error, kind: result.error ? "error" : "" });
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (message.trim().length < MIN_MESSAGE_LENGTH) {
      setStatus({ text: "Опишите проблему хотя бы парой слов.", kind: "error" });
      return;
    }
    const form = new FormData();
    form.append("message", message);
    form.append("contact", contact);
    form.append("page", window.location.href);
    files.forEach((file) => form.append("files", file, file.name));

    setSending(true);
    setStatus({ text: files.length ? "Отправляем сообщение и файлы…" : "Отправляем…", kind: "" });
    try {
      await postJson("/reports/create", form);
      setMessage("");
      setFiles([]);
      setStatus({ text: "Спасибо! Мы получили сообщение и посмотрим.", kind: "ok" });
      closeTimer.current = window.setTimeout(onClose, 1800);
    } catch (sendError) {
      setStatus({ text: reportErrorText(sendError), kind: "error" });
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal narrow report-modal" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
        <form onSubmit={(event) => void send(event)} noValidate>
          <h2 id={`${id}-title`}>Что-то не так?</h2>
          <p className="report-hint">Опишите, что сломалось или неудобно: что вы делали и что увидели. Мы прочитаем каждое сообщение.</p>
          <label className="field">
            <span>Сообщение</span>
            <textarea
              className="input"
              rows={5}
              maxLength={3000}
              autoFocus
              placeholder="Например: шар не перетаскивается на телефоне"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              onPaste={(event) => {
                // A screenshot copied to the clipboard can be pasted right into the message field.
                const pasted = [...event.clipboardData.files];
                if (!pasted.length) return;
                event.preventDefault();
                pick(namePastedFiles(pasted));
              }}
            />
          </label>
          <label className="field" style={{ marginTop: 12 }}>
            <span>
              Как с вами связаться <em className="muted">(необязательно)</em>
            </span>
            <input
              className="input"
              maxLength={120}
              autoComplete="off"
              placeholder="Telegram или почта"
              value={contact}
              onChange={(event) => setContact(event.target.value)}
            />
          </label>
          <div className="report-attach-row">
            <label className="btn secondary sm report-attach">
              Прикрепить файлы
              <input
                className="report-file-input"
                type="file"
                multiple
                accept={ACCEPT_FILES}
                onChange={(event) => {
                  pick([...(event.target.files ?? [])]);
                  event.target.value = "";
                }}
              />
            </label>
            <span>Скриншоты, видео, PDF, текст. До 5 файлов, каждый до 5 МБ. Скриншот можно вставить прямо в сообщение.</span>
          </div>
          <ul className="report-picked" aria-label="Прикреплённые файлы">
            {files.map((file, index) => (
              <li key={`${index}-${file.name}`}>
                <span>
                  {file.name} · {sizeText(file.size)}
                </span>
                <button type="button" aria-label={`Убрать файл ${file.name}`} onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}>
                  ×
                </button>
              </li>
            ))}
          </ul>
          <p className="report-status" data-kind={status.kind} role="status" aria-live="polite">
            {status.text}
          </p>
          <div className="report-btns">
            <button type="button" className="btn secondary" onClick={onClose}>
              Закрыть
            </button>
            <button type="submit" className="btn" disabled={sending}>
              Отправить
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * The report button and its form. "floating" sits in the bottom-right corner of the page;
 * "inline" is a small button for a top bar (the lab, where a corner button would cover the panels).
 */
export function ProblemReport({ variant = "floating" }: { variant?: "floating" | "inline" }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (!user) return null;
  return (
    <>
      <button
        type="button"
        className={variant === "floating" ? "report-open" : "btn ghost sm report-inline"}
        aria-label="Сообщить о проблеме"
        title="Сообщить о проблеме"
        onClick={() => setOpen(true)}
      >
        {/* On a phone the lab top bar is narrow, so the button there says it shorter. */}
        <span className="report-long">Сообщить о проблеме</span>
        <span className="report-short" aria-hidden="true">
          Проблема?
        </span>
      </button>
      {/* The form goes straight into <body>: inside the lab top bar (it has backdrop-filter) a fixed window would be cut to the bar. */}
      {open ? createPortal(<ReportForm onClose={close} />, document.body) : null}
    </>
  );
}
