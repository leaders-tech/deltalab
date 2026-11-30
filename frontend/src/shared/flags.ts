/*
This file draws the round flags next to the language names: Russia for Russian, the United Kingdom for English and
Kazakhstan for Kazakh. Each flag is a square SVG that the .flag circle (flags.css) cuts into a round icon.
Edit this file when a language is added or a flag looks wrong. Do not copy this file.
*/

import "./flags.css";
import type { Lang } from "./i18n";

// The sun of the Kazakh flag: 32 thin rays around a disc.
function kazakhSun(): string {
  const rays: string[] = [];
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * 2 * Math.PI;
    const side = Math.PI / 64;
    const point = (r: number, angle: number) => `${(15 + r * Math.cos(angle)).toFixed(2)},${(12.5 + r * Math.sin(angle)).toFixed(2)}`;
    rays.push(`<polygon points="${point(5, a - side)} ${point(8.6, a)} ${point(5, a + side)}"/>`);
  }
  return `<g fill="#FFCE00">${rays.join("")}<circle cx="15" cy="12.5" r="4.3"/></g>`;
}

export const FLAG_SVG: Record<Lang, string> = {
  // In a circle, three stripes of equal height leave the top and bottom ones with little room, so the white looked thin
  // (report #27). The stripes cover equal thirds of the circle instead: white and red 11.03 high, blue 7.94 in the middle.
  ru:
    '<svg viewBox="0 0 30 30" aria-hidden="true">' +
    '<rect width="30" height="11.03" fill="#fff"/><rect y="11.03" width="30" height="7.94" fill="#0039A6"/>' +
    '<rect y="18.97" width="30" height="11.03" fill="#D52B1E"/></svg>',
  // The middle square of the Union Jack (60×30): the cross and the diagonals, red stripes shifted as on the real flag.
  en:
    '<svg viewBox="15 0 30 30" aria-hidden="true">' +
    '<rect width="60" height="30" fill="#012169"/>' +
    '<path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" stroke-width="6"/>' +
    '<g fill="#C8102E"><polygon points="0,0 30,15 29.11,16.79 -0.89,1.79"/>' +
    '<polygon points="30,15 60,30 60.89,28.21 30.89,13.21"/>' +
    '<polygon points="30,15 0,30 0.89,31.79 30.89,16.79"/>' +
    '<polygon points="30,15 60,0 59.11,-1.79 29.11,13.21"/></g>' +
    '<path d="M30,0 v30 M0,15 h60" stroke="#fff" stroke-width="10"/>' +
    '<path d="M30,0 v30 M0,15 h60" stroke="#C8102E" stroke-width="6"/></svg>',
  kk:
    '<svg viewBox="0 0 30 30" aria-hidden="true">' +
    '<rect width="30" height="30" fill="#00ABC2"/>' +
    kazakhSun() +
    '<path d="M6.6 18.6C9.6 19.4 12.4 19.8 15 21.7 17.6 19.8 20.4 19.4 23.4 18.6 21.6 21 18.6 22.4 15 24.2 11.4 22.4 8.4 21 6.6 18.6Z" fill="#FFCE00"/>' +
    "</svg>",
};

/** The round flag of a language as HTML, for pages built without React. */
export function flagHtml(id: Lang): string {
  return `<span class="flag" aria-hidden="true">${FLAG_SVG[id]}</span>`;
}
