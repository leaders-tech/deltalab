/*
This file checks landing page CSS rules that came from reports: the logo words start together with the triangle,
and the accent button in the top bar has white text.
Edit this file when the logo animation or the top bar buttons change.
Copy a test pattern here when another landing CSS rule must not break again.
*/

import { describe, expect, it } from "vitest";
// "?raw" gives the file as text (a Vite feature).
import css from "./landing.css?raw";

function rule(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  expect(start, `no rule for ${selector}`).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf("}", start));
}

describe("landing.css", () => {
  it("starts the logo words together with the triangle (report #12)", () => {
    const delay = (text: string) => /animation:\s*\S+\s+[\d.]+s\s+([\d.]+)s/.exec(text)?.[1];
    expect(delay(rule(".hero-logo .dl-w"))).toBe(delay(rule(".hero-logo .dl-left")));
    expect(delay(rule(".hero-logo .dl-w"))).toBe(delay(rule(".hero-logo .dl-bottom")));
  });

  it("keeps white text on the accent button in the top bar (report #13)", () => {
    expect(rule(".nav .pill")).toContain("color: #fff");
  });
});
