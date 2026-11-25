/*
This file tests the LaTeX helpers: formulas inside text, escaping of the plain text, and numbers with a decimal comma.
Edit this file when tex.ts changes.
Copy a test pattern here when you add another text helper.
*/

import { describe, expect, it } from "vitest";
import { numTex, texHtml, textWithTexHtml } from "./tex";

describe("tex helpers", () => {
  it("draws a formula with KaTeX", () => {
    const html = texHtml("T^2");
    expect(html).toContain('class="katex"');
    expect(html).toContain('<annotation encoding="application/x-tex">T^2</annotation>');
  });

  it("can give MathML only, for the report file", () => {
    const html = texHtml("g", false, "mathml");
    expect(html).toContain("<math");
    expect(html).not.toContain("katex-html");
  });

  it("turns $…$ parts of a text into formulas and escapes the rest", () => {
    const html = textWithTexHtml("Наклон <b> $k = 4\\pi^2/g$ и $$g = 4\\pi^2/k$$");
    expect(html).toContain("Наклон &lt;b&gt; ");
    expect(html).toContain("k = 4\\pi^2/g</annotation>");
    expect(html).toContain('class="katex-display"');
  });

  it("leaves a text without formulas as plain text", () => {
    expect(textWithTexHtml("Цена 5 рублей")).toBe("Цена 5 рублей");
  });

  it("writes numbers with a decimal comma for LaTeX", () => {
    expect(numTex("9,81 ± 0,05")).toBe("9{,}81 \\pm 0{,}05");
    expect(numTex("−0,12")).toBe("-0{,}12");
  });
});
