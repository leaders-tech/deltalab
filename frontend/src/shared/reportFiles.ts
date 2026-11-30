/*
This file keeps the limits and small helpers for files attached to a problem report.
Both report forms use it: the landing page (src/landing/report.js) and the React app (src/shared/ProblemReport.tsx).
Edit this file when the attachment limits change. Keep the numbers in sync with backend/reports/files.py.
Do not copy this file; import it.
*/

import { DECIMAL, t } from "./i18n";

export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 10 * 1024 * 1024;
export const MIN_MESSAGE_LENGTH = 5;

/** File types the file picker offers. The backend checks the real type again by the first bytes. */
export const ACCEPT_FILES = "image/png,image/jpeg,image/gif,image/webp,application/pdf,video/mp4,video/webm,video/quicktime,.txt,.log,.json,.csv";

/** File size in the site language: "12 КБ" or "1,5 МБ" ("1.5 MB" in English). */
export function sizeText(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} ${t("unit.kb")}`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", DECIMAL)} ${t("unit.mb")}`;
}

/**
 * Add new files to the list while they fit the limits.
 * Returns the new list and the error text ('' when every file was added).
 */
export function addFiles(current: File[], newFiles: File[]): { files: File[]; error: string } {
  const files = [...current];
  for (const file of newFiles) {
    if (files.length >= MAX_FILES) return { files, error: t("problem.tooMany", { n: MAX_FILES }) };
    if (file.size > MAX_FILE_BYTES) return { files, error: t("problem.fileTooBig", { name: file.name }) };
    const total = files.reduce((sum, f) => sum + f.size, 0) + file.size;
    if (total > MAX_TOTAL_BYTES) return { files, error: t("problem.totalTooBig") };
    files.push(file);
  }
  return { files, error: "" };
}

/** A screenshot pasted from the clipboard is usually called "image.png"; give it a clearer name. */
export function namePastedFiles(pasted: File[], now = new Date()): File[] {
  const stamp = now.toTimeString().slice(0, 8).replaceAll(":", "-");
  return pasted.map((file, i) =>
    file.name && file.name !== "image.png" ? file : new File([file], `${t("problem.screenshot")}-${stamp}${i ? `-${i + 1}` : ""}.png`, { type: file.type }),
  );
}

/** Which preview a file gets in the report form: the picture itself, a frame of the video, or a type badge. */
export function previewKind(file: File): "image" | "video" | "other" {
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("video/")) return "video";
  return "other";
}

/** A short type badge for a file without a picture: PDF, TXT, LOG… */
export function fileBadge(file: File): string {
  const dot = file.name.lastIndexOf(".");
  const kind = dot > 0 ? file.name.slice(dot + 1) : file.type.split("/")[1] || "?";
  return kind.slice(0, 4).toUpperCase();
}

/** True when a drag carries files from the computer (not selected text or a link). */
export function dragHasFiles(event: { dataTransfer: DataTransfer | null }): boolean {
  return [...(event.dataTransfer?.types ?? [])].includes("Files");
}
