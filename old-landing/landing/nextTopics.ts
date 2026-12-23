/*
This file lists the experiments shown in "Дальше — не только механика" on the landing page, in their order (#47): first
what is not mechanics — electricity, thermodynamics, optics — and the springs (mechanics) last. It also says which of
them the page shows at a scroll position of the section.
Edit this file when an experiment is added to that section or the order changes; update landing.test.ts too.
Copy the pattern when another section of the landing page shows several scenes one after another.
*/

import type { Key } from "../shared/i18n";

export type NextTopic = { id: "circuit" | "heat" | "optics" | "spring"; kind: Key; name: Key; text: Key };

/** Each experiment: the id of its 3D model in main.js and the keys of its texts. */
export const NEXT_TOPICS: NextTopic[] = [
  { id: "circuit", kind: "landing.mech.kind2", name: "landing.mech.name2", text: "landing.mech.text2" },
  { id: "heat", kind: "landing.mech.kind3", name: "landing.mech.name3", text: "landing.mech.text3" },
  { id: "optics", kind: "landing.mech.kind4", name: "landing.mech.name4", text: "landing.mech.text4" },
  { id: "spring", kind: "landing.mech.kind1", name: "landing.mech.name1", text: "landing.mech.text1" },
];

/** Which experiment is shown (index) and how far into its part of the section the page is (0…1). */
export function topicAt(progress: number): { index: number; fraction: number } {
  const count = NEXT_TOPICS.length;
  const seg = Math.min(count - 0.001, Math.max(0, progress) * count);
  const index = Math.floor(seg);
  return { index, fraction: seg - index };
}
