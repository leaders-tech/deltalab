/*
This file shows LaTeX in the React app: <Tex tex="g = 4\pi^2/k" /> for one formula and
<TexText text="Наклон прямой $T^2(l)$ …" /> for text with formulas inside $…$.
Edit this file when formulas need another look in the app.
Do not copy this file. Use these two components for every formula or physics symbol in the app.
*/

import { texHtml, textWithTexHtml } from "./tex";

/** mathml: only MathML, which needs no KaTeX CSS (for the downloaded report file). */
export function Tex({ tex, display = false, mathml = false }: { tex: string; display?: boolean; mathml?: boolean }) {
  // KaTeX builds the HTML itself from the formula; the formulas are our own strings, so this is safe.
  const html = texHtml(tex, display, mathml ? "mathml" : "htmlAndMathml");
  return <span className={display ? "tex-block" : "tex"} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function TexText({ text }: { text: string }) {
  return <span dangerouslySetInnerHTML={{ __html: textWithTexHtml(text) }} />;
}
