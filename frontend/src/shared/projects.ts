/*
This file keeps the list of lab templates and small text helpers for project cards.
Edit this file when a template is added or becomes ready, or when card texts change.
Formulas in descriptions are LaTeX between $…$ (drawn by TexText).
Copy a helper here when another page needs a small formatting function.
*/

import { formatDateTime, t, tn } from "./i18n";

export type Template = { id: string; name: string; description: string; ready: boolean };

export const TEMPLATES: Template[] = [
  { id: "pendulum", name: t("tpl.pendulum.name"), description: t("tpl.pendulum.text"), ready: true },
  { id: "freelab", name: t("tpl.freelab.name"), description: t("tpl.freelab.text"), ready: true },
  { id: "spring", name: t("tpl.spring.name"), description: t("tpl.spring.text"), ready: false },
  { id: "circuit", name: t("tpl.circuit.name"), description: t("tpl.circuit.text"), ready: false },
  { id: "heat", name: t("tpl.heat.name"), description: t("tpl.heat.text"), ready: false },
];

/** Whether projects of this template open in the current lab. Projects made in a lab that was removed (for example
 "pendulum-v2" or "mechanics" after the rollback of 30.11) stay in the database untouched but do not open. */
export function templateReady(id: string): boolean {
  return TEMPLATES.some((item) => item.id === id && item.ready);
}

/** The template name in the site language (the server keeps only the template id). */
export function templateName(id: string, fallback = ""): string {
  return TEMPLATES.find((item) => item.id === id)?.name ?? fallback;
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : formatDateTime(date);
}

export function measurementsLabel(count: number): string {
  return count === 0 ? t("projects.noMeasurements") : tn("projects.measurements", count);
}
