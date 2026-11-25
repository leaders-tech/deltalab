/*
This file turns LaTeX into HTML with KaTeX. Every formula and physics symbol on the site goes through it:
the landing page (data-tex attributes), the app pages (Tex.tsx), and the downloaded report.
Edit this file when the KaTeX options change.
Do not copy this file. Import texHtml, textWithTexHtml, or renderTexIn from here.
*/

import katex from "katex";

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);
}

/** One formula. "mathml" output needs no CSS and no fonts: it is used for the downloaded report file. */
export function texHtml(tex: string, display = false, output: "htmlAndMathml" | "mathml" = "htmlAndMathml"): string {
  return katex.renderToString(tex, { displayMode: display, throwOnError: false, output });
}

/** Text with formulas inside: $…$ is an inline formula, $$…$$ a formula on its own line. The rest is escaped. */
export function textWithTexHtml(text: string, output: "htmlAndMathml" | "mathml" = "htmlAndMathml"): string {
  return text
    .split(/(\$\$[^$]+\$\$|\$[^$]+\$)/)
    .map((part) => {
      if (part.startsWith("$$") && part.endsWith("$$") && part.length > 4) return texHtml(part.slice(2, -2), true, output);
      if (part.startsWith("$") && part.endsWith("$") && part.length > 2) return texHtml(part.slice(1, -1), false, output);
      return escapeHtml(part);
    })
    .join("");
}

/** A number from fmt/withError ("9,81 ± 0,05", "−0,12") as LaTeX: the decimal comma without extra space. */
export function numTex(text: string): string {
  return text.replace(/,/g, "{,}").replace(/±/g, "\\pm").replace(/−/g, "-");
}

/** Landing page: draw every element with a data-tex attribute. data-display puts the formula on its own line. */
export function renderTexIn(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>("[data-tex]").forEach((el) => {
    const tex = el.dataset.tex ?? "";
    // The plain text inside the element stays only as a fallback when KaTeX fails.
    katex.render(tex, el, { displayMode: el.hasAttribute("data-display"), throwOnError: false });
  });
}
