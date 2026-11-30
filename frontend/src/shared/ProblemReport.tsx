/*
This file is the "Сообщить о проблеме" corner button and form for every page of the React app (the lab included).
It sends the message, an optional contact, the page address, and up to 5 files to /api/reports/create.
Files come from the button, a pasted screenshot, or drag and drop anywhere on the form; each shows a small preview.
Only logged-in users see it. The landing page has the same form in plain JS (src/landing/report.js); keep them alike.
Edit this file when the report form changes. Do not copy it; App.tsx already shows it on every page.
*/

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "../app/auth";
import { ApiError, postJson } from "./api";
import { ACCEPT_FILES, addFiles, dragHasFiles, fileBadge, MIN_MESSAGE_LENGTH, namePastedFiles, previewKind, sizeText } from "./reportFiles";
import { t } from "./i18n";

type Status = { text: string; kind: "" | "error" | "ok" };

/** Turn an error from the server into a clear message for the student. */
export function reportErrorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return t("problem.needLogin");
    if (error.status === 413) return t("problem.tooBig");
    return error.message;
  }
  return t("problem.failed");
}

/** A small picture of an attached file: the screenshot itself, the first frame of a video, or its type. */
function FileThumb({ file }: { file: File }) {
  const kind = previewKind(file);
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (kind === "other") return;
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file, kind]);
  if (kind === "image" && url) return <img className="report-thumb" src={url} alt={t("problem.preview", { name: file.name })} />;
  if (kind === "video" && url)
    return <video className="report-thumb" src={url} muted preload="metadata" aria-label={t("problem.preview", { name: file.name })} />;
  return (
    <span className="report-thumb report-badge" aria-hidden="true">
      {fileBadge(file)}
    </span>
  );
}

function ReportForm({ onClose }: { onClose: () => void }) {
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<Status>({ text: "", kind: "" });
  const [sending, setSending] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);
  const [dragging, setDragging] = useState(false);
  // dragenter/dragleave fire for every child element; count them so the hint does not blink.
  const dragDepth = useRef(0);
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
      setStatus({ text: t("problem.empty"), kind: "error" });
      return;
    }
    const form = new FormData();
    form.append("message", message);
    form.append("contact", contact);
    form.append("page", window.location.href);
    files.forEach((file) => form.append("files", file, file.name));

    setSending(true);
    setStatus({ text: files.length ? t("problem.sendingFiles") : t("problem.sending"), kind: "" });
    try {
      await postJson("/reports/create", form);
      setMessage("");
      setFiles([]);
      setStatus({ text: t("problem.thanks"), kind: "ok" });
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
      // Files dropped anywhere while the form is open are attached (the browser would otherwise open them).
      onDragEnter={(event) => {
        if (!dragHasFiles(event)) return;
        event.preventDefault();
        dragDepth.current += 1;
        setDragging(true);
      }}
      onDragOver={(event) => {
        if (!dragHasFiles(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={() => {
        dragDepth.current = Math.max(0, dragDepth.current - 1);
        if (dragDepth.current === 0) setDragging(false);
      }}
      onDrop={(event) => {
        if (!dragHasFiles(event)) return;
        event.preventDefault();
        dragDepth.current = 0;
        setDragging(false);
        pick([...event.dataTransfer.files]);
      }}
    >
      <div
        className={`modal narrow report-modal ${dragging ? "dragging" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        data-drop-text={t("problem.dropHere")}
      >
        <form onSubmit={(event) => void send(event)} noValidate>
          <h2 id={`${id}-title`}>{t("problem.title")}</h2>
          <p className="report-hint">{t("problem.hint")}</p>
          <label className="field">
            <span>{t("problem.message")}</span>
            <textarea
              className="input"
              rows={5}
              maxLength={3000}
              autoFocus
              placeholder={t("problem.placeholder")}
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
              {t("problem.contact")} <em className="muted">{t("problem.optional")}</em>
            </span>
            <input
              className="input"
              maxLength={120}
              autoComplete="off"
              placeholder={t("problem.contactPlaceholder")}
              value={contact}
              onChange={(event) => setContact(event.target.value)}
            />
          </label>
          <div className="report-attach-row">
            <label className="btn secondary sm report-attach">
              {t("problem.attach")}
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
            <span>{t("problem.attachHint")}</span>
          </div>
          <ul className="report-picked" aria-label={t("problem.attached")}>
            {files.map((file, index) => (
              <li key={`${index}-${file.name}`}>
                <FileThumb file={file} />
                <span className="report-file-name">
                  {file.name} · {sizeText(file.size)}
                </span>
                <button
                  type="button"
                  aria-label={t("problem.removeFile", { name: file.name })}
                  onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
                >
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
              {t("common.close")}
            </button>
            <button type="submit" className="btn" disabled={sending}>
              {t("problem.send")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/** The report button in the bottom-right corner of the page, and its form. */
export function ProblemReport() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (!user) return null;
  return (
    <>
      <button type="button" className="report-open" onClick={() => setOpen(true)}>
        {t("problem.open")}
      </button>
      {/* The form goes straight into <body>, above everything else on the page. */}
      {open ? createPortal(<ReportForm onClose={close} />, document.body) : null}
    </>
  );
}
