/*
This file lists the topics of "Подготовка к экспериментальной части олимпиад по физике". Each topic is one paragraph
of the book by A. I. Slobodyanyuk "Физическая олимпиада: экспериментальный тур" (section = the paragraph number).
Edit this file when a topic is added: add it here, its texts to the locales, and its page to OlympiadTopicPage.tsx.
Do not copy this file.
*/

import { t } from "../shared/i18n";

export type OlympiadTopic = { id: string; section: string; title: string; text: string; lead: string; equipment: string };

/** The id goes into the address: /olympiad/2-1 for § 2.1. */
export const OLYMPIAD_TOPICS: OlympiadTopic[] = [
  {
    id: "2-1",
    section: "2.1",
    title: t("olymp.t21.title"),
    text: t("olymp.t21.card"),
    lead: t("olymp.t21.lead"),
    equipment: t("olymp.t21.equipment"),
  },
  {
    id: "2-2",
    section: "2.2",
    title: t("olymp.t22.title"),
    text: t("olymp.t22.card"),
    lead: t("olymp.t22.lead"),
    equipment: t("olymp.t22.equipment"),
  },
  {
    id: "2-3",
    section: "2.3",
    title: t("olymp.t23.title"),
    text: t("olymp.t23.card"),
    lead: t("olymp.t23.lead"),
    equipment: t("olymp.t23.equipment"),
  },
];

export function findTopic(id: string | undefined): OlympiadTopic | undefined {
  return OLYMPIAD_TOPICS.find((topic) => topic.id === id);
}
