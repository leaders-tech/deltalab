/*
This file gives the round flags next to the language names: Russia for Russian, the United Kingdom for English and
Kazakhstan for Kazakh. Each flag is a square SVG that the .flag circle (flags.css) cuts into a round icon. The UK and
Kazakh flags are the real artwork from flag-icons (MIT, flags/README.md); the Russian stripes are drawn here.
Edit this file when a language is added or a flag looks wrong. Do not copy this file.
*/

import "./flags.css";
import gbFlag from "./flags/gb.svg?raw";
import kzFlag from "./flags/kz.svg?raw";
import type { Lang } from "./i18n";

export const FLAG_SVG: Record<Lang, string> = {
  // In a circle, three stripes of equal height leave the top and bottom ones with little room, so the white looked thin
  // (report #27). The stripes cover equal thirds of the circle instead: white and red 11.03 high, blue 7.94 in the middle.
  ru:
    '<svg viewBox="0 0 30 30" aria-hidden="true">' +
    '<rect width="30" height="11.03" fill="#fff"/><rect y="11.03" width="30" height="7.94" fill="#0039A6"/>' +
    '<rect y="18.97" width="30" height="11.03" fill="#D52B1E"/></svg>',
  // The real flags (report #32): the square versions from the flag-icons package, see flags/README.md.
  en: gbFlag,
  kk: kzFlag,
};

/** The round flag of a language as HTML, for pages built without React. */
export function flagHtml(id: Lang): string {
  return `<span class="flag" aria-hidden="true">${FLAG_SVG[id]}</span>`;
}
