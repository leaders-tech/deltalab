/*
This file shows the admin-only report log: problems that logged-in users sent with the "Сообщить о проблеме" button,
with their attached files (pictures are shown as previews). Admins mark reports as fixed and copy the open ones
as plain text to hand them to Claude for fixing. Only the main admin sees the delete button.
Edit this file when the report log page or the copied text format changes.
Copy this file as a starting point when you add another admin-only list with actions.
*/

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../app/auth";
import { apiUrl, postJson } from "../shared/api";
import type { Report, ReportFile, ReportStatus } from "../shared/types";
import { formatDate } from "../shared/projects";

type Filter = ReportStatus | "all";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "new", label: "Новые" },
  { id: "done", label: "Исправленные" },
  { id: "all", label: "Все" },
];

export function sizeText(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} МБ`;
}

export function fileUrl(file: ReportFile): string {
  return apiUrl(`/admin/reports/files/${file.id}`);
}

function isPicture(file: ReportFile): boolean {
  return file.content_type.startsWith("image/");
}

/** Plain text of the reports, ready to paste into a chat with Claude. Files are listed by name: attach them by hand. */
export function reportsToText(reports: Report[]): string {
  const blocks = reports.map((report) => {
    const state = report.status === "done" ? "исправлено" : "новый";
    const lines = [
      `#${report.id} · ${formatDate(report.created_at)} · ${report.username ?? "удалённый пользователь"} · ${state}`,
      `Страница: ${report.page || "—"}`,
    ];
    if (report.contact) {
      lines.push(`Контакт: ${report.contact}`);
    }
    if (report.user_agent) {
      lines.push(`Браузер: ${report.user_agent}`);
    }
    if (report.files.length > 0) {
      lines.push(`Файлы (приложу отдельно): ${report.files.map((file) => `${file.filename} (${sizeText(file.size)})`).join(", ")}`);
    }
    lines.push("", report.message);
    return lines.join("\n");
  });
  return [`Репорты DeltaLab: ${reports.length}`, ...blocks].join("\n\n---\n\n");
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

  const load = useCallback(async (which: Filter) => {
    setError("");
    try {
      const data = await postJson<{ reports: Report[] }>("/admin/reports/list", which === "all" ? {} : { status: which });
      setReports(data.reports);
    } catch (loadError) {
      setError(errorText(loadError, "Не удалось загрузить репорты."));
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
      setError(errorText(actionError, "Не удалось изменить статус."));
    }
  };

  const remove = async (report: Report) => {
    if (!window.confirm(`Удалить репорт #${report.id} насовсем?`)) {
      return;
    }
    setError("");
    try {
      await postJson("/admin/reports/delete", { id: report.id });
      await load(filter);
    } catch (actionError) {
      setError(errorText(actionError, "Не удалось удалить репорт."));
    }
  };

  const copyAll = async () => {
    const text = reportsToText(reports);
    setNotice("");
    setCopyText("");
    try {
      await navigator.clipboard.writeText(text);
      setNotice(`Скопировано репортов: ${reports.length}. Вставьте текст в чат с Claude.`);
    } catch {
      // Some browsers block the clipboard. Then show the text so it can be copied by hand.
      setCopyText(text);
    }
  };

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>Репорты</h1>
          <p>Сообщения о проблемах от пользователей. Показано: {reports.length}.</p>
        </div>
        <button className="btn" type="button" onClick={() => void copyAll()} disabled={reports.length === 0}>
          Скопировать для Claude
        </button>
      </div>

      <div className="report-filters" role="group" aria-label="Какие репорты показать">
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

      {error ? (
        <p role="alert" className="alert">
          {error}
        </p>
      ) : null}
      {notice ? <p className="report-notice">{notice}</p> : null}
      {copyText ? (
        <label className="report-copy">
          Браузер не дал скопировать автоматически. Выделите текст и скопируйте его:
          <textarea readOnly value={copyText} rows={10} onFocus={(event) => event.currentTarget.select()} />
        </label>
      ) : null}

      {loaded && reports.length === 0 && !error ? <p className="center-note">Здесь пусто.</p> : null}

      <ul className="report-list">
        {reports.map((report) => (
          <li key={report.id} className={report.status === "done" ? "report-item done" : "report-item"}>
            <div className="report-meta">
              <strong>#{report.id}</strong>
              <span>{formatDate(report.created_at)}</span>
              <span>{report.username ?? "удалённый пользователь"}</span>
              {report.contact ? <span>Контакт: {report.contact}</span> : null}
              {report.page ? <span className="report-page">{report.page}</span> : null}
            </div>
            <p className="report-message">{report.message}</p>
            {report.files.length > 0 ? (
              <ul className="report-files" aria-label={`Файлы репорта #${report.id}`}>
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
              {report.status === "new" ? (
                <button className="btn sm" type="button" onClick={() => void setStatus(report, "done")}>
                  Исправлено
                </button>
              ) : (
                <button className="btn secondary sm" type="button" onClick={() => void setStatus(report, "new")}>
                  Вернуть в новые
                </button>
              )}
              {canDelete ? (
                <button className="btn danger sm" type="button" onClick={() => void remove(report)}>
                  Удалить
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
