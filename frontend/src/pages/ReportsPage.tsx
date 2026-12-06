/*
This file shows the admin-only report log: problems that logged-in users sent with the "Сообщить о проблеме" button,
with their attached files (pictures are shown as previews). Admins mark reports as fixed or "later" and copy the shown ones
for Claude (reports marked "later" are never copied): Markdown with the fixing instructions (reportPrompt.ts) goes to the clipboard, and a zip with the same
text as reports.md plus all attached files is downloaded.
Only the main admin sees the delete button.
Edit this file when the report log page or the copied text format changes.
Copy this file as a starting point when you add another admin-only list with actions.
*/

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../app/auth";
import { apiUrl, postForFile, postJson } from "../shared/api";
import type { Report, ReportFile, ReportStatus } from "../shared/types";
import { formatDate } from "../shared/projects";
import { AdminTabs } from "./AdminTabs";
import { FIX_PROMPT } from "./reportPrompt";
import { DECIMAL, t } from "../shared/i18n";

type Filter = ReportStatus | "all";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "new", label: t("reports.new") },
  { id: "later", label: t("reports.later") },
  { id: "done", label: t("reports.done") },
  { id: "all", label: t("reports.all") },
];

export function sizeText(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} ${t("unit.kb")}`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", DECIMAL)} ${t("unit.mb")}`;
}

export function fileUrl(file: ReportFile): string {
  return apiUrl(`/admin/reports/files/${file.id}`);
}

function isPicture(file: ReportFile): boolean {
  return file.content_type.startsWith("image/");
}

/** File names inside the zip. Same rule as unique_name in backend/reports/archive.py: a repeated name gets " (2)". */
export function zipNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    const dot = name.lastIndexOf(".");
    const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
    let candidate = name;
    for (let number = 2; used.has(candidate); number += 1) {
      candidate = `${stem} (${number})${ext}`;
    }
    used.add(candidate);
    return candidate;
  });
}

/** Reports marked "later" are a private to-do list: they are never copied for Claude. */
export function forClaude(reports: Report[]): Report[] {
  return reports.filter((report) => report.status !== "later");
}

/** Quote the user's message as Markdown, line by line, so it cannot break the layout around it. */
function quote(text: string): string {
  return text
    .trim()
    .split("\n")
    .map((line) => (line.trim() ? `> ${line}` : ">"))
    .join("\n");
}

/**
 * The reports as Markdown, ready for Claude: the fixing instructions (FIX_PROMPT) and then one section per report.
 * Always in Russian, whatever the site language: it is a task for Claude, not a page text.
 * The same text goes to the clipboard and into reports.md in the zip, where the files lie in folders report-<id>.
 */
export function reportsToMarkdown(reports: Report[]): string {
  const sections = reports.map((report) => {
    const lines = [
      `## Репорт #${report.id}`,
      "",
      `- Когда: ${formatDate(report.created_at)}`,
      `- Пользователь: ${report.username ?? "удалённый пользователь"}`,
      `- Статус: ${report.status === "done" ? "исправлено" : report.status === "later" ? "позже" : "новый"}`,
      `- Страница: ${report.page || "—"}`,
    ];
    if (report.contact) {
      lines.push(`- Контакт: ${report.contact}`);
    }
    if (report.user_agent) {
      lines.push(`- Браузер: ${report.user_agent}`);
    }
    if (report.files.length > 0) {
      const names = zipNames(report.files.map((file) => file.filename));
      const files = report.files.map((file, i) => `[${names[i]}](<report-${report.id}/${names[i]}>) (${sizeText(file.size)})`);
      lines.push(`- Файлы (папка \`report-${report.id}/\`): ${files.join(", ")}`);
    }
    lines.push("", "Сообщение:", "", quote(report.message));
    return lines.join("\n");
  });
  return `# Репорты DeltaLab: ${reports.length}\n\n${FIX_PROMPT}\n\n---\n\n${sections.join("\n\n---\n\n")}\n`;
}

/** Make the browser save a file that came from the server. */
export function saveFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before the link is freed.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function ReportsPage() {
  const canDelete = Boolean(useAuth().user?.is_owner);
  const [filter, setFilter] = useState<Filter>("new");
  const [reports, setReports] = useState<Report[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copyText, setCopyText] = useState("");
  const [zipping, setZipping] = useState(false);
  // Report #25: an admin can fix or clarify the text of a report (and its contact) before copying it for Claude.
  const [editing, setEditing] = useState<{ id: number; message: string; contact: string } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const load = useCallback(async (which: Filter) => {
    setError("");
    try {
      const data = await postJson<{ reports: Report[] }>("/admin/reports/list", which === "all" ? {} : { status: which });
      setReports(data.reports);
    } catch (loadError) {
      setError(errorText(loadError, t("reports.loadFailed")));
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void load(filter);
  }, [filter, load]);

  const setStatus = async (report: Report, status: ReportStatus) => {
    setError("");
    try {
      await postJson("/admin/reports/status", { id: report.id, status });
      await load(filter);
    } catch (actionError) {
      setError(errorText(actionError, t("reports.statusFailed")));
    }
  };

  const saveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setError("");
    setSavingEdit(true);
    try {
      await postJson("/admin/reports/update", editing);
      setEditing(null);
      await load(filter);
    } catch (actionError) {
      setError(errorText(actionError, t("reports.editFailed")));
    } finally {
      setSavingEdit(false);
    }
  };

  const remove = async (report: Report) => {
    if (!window.confirm(t("reports.deleteConfirm", { id: report.id }))) {
      return;
    }
    setError("");
    try {
      await postJson("/admin/reports/delete", { id: report.id });
      await load(filter);
    } catch (actionError) {
      setError(errorText(actionError, t("reports.deleteFailed")));
    }
  };

  const copyAll = async () => {
    const toCopy = forClaude(reports);
    if (toCopy.length === 0) {
      return;
    }
    const text = reportsToMarkdown(toCopy);
    setNotice("");
    setCopyText("");
    setError("");
    // Copy first: the browser allows the clipboard only right after the click, not after a slow download.
    let copied = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Some browsers block the clipboard. Then show the text so it can be copied by hand.
      copied = false;
      setCopyText(text);
    }
    setZipping(true);
    try {
      const zip = await postForFile("/admin/reports/archive", { ids: toCopy.map((report) => report.id), text });
      saveFile(zip.blob, zip.filename);
      setNotice(`${copied ? t("reports.copied", { n: toCopy.length }) : ""}${t("reports.zipDone", { file: zip.filename })}`);
    } catch (zipError) {
      setError(errorText(zipError, t("reports.zipFailed")));
      if (copied) {
        setNotice(t("reports.copiedNoZip", { n: toCopy.length }));
      }
    } finally {
      setZipping(false);
    }
  };

  return (
    <main className="page">
      <AdminTabs />
      <div className="page-head">
        <div>
          <h1>{t("common.reports")}</h1>
          <p>{t("reports.lead", { n: reports.length })}</p>
        </div>
        <button className="btn" type="button" onClick={() => void copyAll()} disabled={forClaude(reports).length === 0 || zipping}>
          {zipping ? t("reports.zipping") : t("reports.copy")}
        </button>
      </div>

      <div className="report-filters" role="group" aria-label={t("reports.filter")}>
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={item.id === filter ? "btn sm" : "btn secondary sm"}
            aria-pressed={item.id === filter}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {filter === "later" ? <p className="report-later-note">{t("reports.laterNote")}</p> : null}

      {error ? (
        <p role="alert" className="alert">
          {error}
        </p>
      ) : null}
      {notice ? <p className="report-notice">{notice}</p> : null}
      {copyText ? (
        <label className="report-copy">
          {t("reports.manualCopy")}
          <textarea readOnly value={copyText} rows={10} onFocus={(event) => event.currentTarget.select()} />
        </label>
      ) : null}

      {loaded && reports.length === 0 && !error ? <p className="center-note">{t("reports.empty")}</p> : null}

      <ul className="report-list">
        {reports.map((report) => (
          <li key={report.id} className={report.status === "new" ? "report-item" : `report-item ${report.status}`}>
            <div className="report-meta">
              <strong>#{report.id}</strong>
              <span>{formatDate(report.created_at)}</span>
              <span>{report.username ?? t("reports.deletedUser")}</span>
              {report.contact ? <span>{t("reports.contact", { contact: report.contact })}</span> : null}
              {report.page ? <span className="report-page">{report.page}</span> : null}
            </div>
            {editing?.id === report.id ? (
              <form className="report-edit" onSubmit={(event) => void saveEdit(event)}>
                <label className="field">
                  <span>{t("reports.editMessage")}</span>
                  <textarea
                    className="input"
                    rows={5}
                    maxLength={3000}
                    autoFocus
                    value={editing.message}
                    onChange={(event) => setEditing({ ...editing, message: event.target.value })}
                  />
                </label>
                <label className="field">
                  <span>{t("reports.editContact")}</span>
                  <input
                    className="input"
                    maxLength={120}
                    value={editing.contact}
                    onChange={(event) => setEditing({ ...editing, contact: event.target.value })}
                  />
                </label>
                <div className="report-actions">
                  <button className="btn sm" type="submit" disabled={savingEdit}>
                    {t("common.save")}
                  </button>
                  <button className="btn secondary sm" type="button" onClick={() => setEditing(null)}>
                    {t("common.cancel")}
                  </button>
                </div>
              </form>
            ) : (
              <p className="report-message">{report.message}</p>
            )}
            {report.files.length > 0 ? (
              <ul className="report-files" aria-label={t("reports.files", { id: report.id })}>
                {report.files.map((file) => (
                  <li key={file.id}>
                    <a href={fileUrl(file)} target="_blank" rel="noreferrer" title={file.filename}>
                      {isPicture(file) ? <img src={fileUrl(file)} alt={file.filename} loading="lazy" /> : null}
                      <span>
                        {file.filename} · {sizeText(file.size)}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="report-actions">
              {report.status !== "done" ? (
                <button className="btn sm" type="button" onClick={() => void setStatus(report, "done")}>
                  {t("reports.markDone")}
                </button>
              ) : null}
              {report.status === "new" ? (
                <button className="btn secondary sm" type="button" onClick={() => void setStatus(report, "later")}>
                  {t("reports.markLater")}
                </button>
              ) : (
                <button className="btn secondary sm" type="button" onClick={() => void setStatus(report, "new")}>
                  {t("reports.markNew")}
                </button>
              )}
              {editing?.id !== report.id ? (
                <button
                  className="btn secondary sm"
                  type="button"
                  aria-label={t("reports.editNamed", { id: report.id })}
                  onClick={() => setEditing({ id: report.id, message: report.message, contact: report.contact })}
                >
                  {t("reports.edit")}
                </button>
              ) : null}
              {canDelete ? (
                <button className="btn danger sm" type="button" onClick={() => void remove(report)}>
                  {t("common.delete")}
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
