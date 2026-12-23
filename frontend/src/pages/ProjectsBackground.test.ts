/*
This file checks that every page has a white background (report #58, then the whole site by the owner's decision of 23.12)
and that the project cards keep a thin frame, so they do not vanish on white.
Edit this file when the background of the pages or the look of .project-card changes.
Copy a test pattern here when another page needs its own page background.
*/

import { describe, expect, it } from "vitest";
// "?raw" gives the file as text (a Vite feature).
import appCss from "../app.css?raw";
import ui from "../shared/ui.css?raw";
import page from "./ProjectsPage.tsx?raw";
import olympiadPage from "./OlympiadPage.tsx?raw";
import olympiadTopic from "./OlympiadTopicPage.tsx?raw";

const rule = (selector: string) => {
  const start = appCss.indexOf(`${selector} {`);
  expect(start, `no rule for ${selector}`).toBeGreaterThanOrEqual(0);
  return appCss.slice(start, appCss.indexOf("}", start));
};

describe("projects page background", () => {
  it("paints the body white on every page", () => {
    expect(page).toContain('className="page projects-page"');
    expect(ui.slice(ui.indexOf("\nbody {"))).toMatch(/^[^}]*background: var\(--paper\);/);
    // The app must not paint the body in another colour again.
    expect(appCss).not.toMatch(/(^|\n)body[^{]*\{[^}]*background/);
  });

  it("keeps a frame on the cards of the olympiad preparation", () => {
    expect(olympiadPage).toContain('className="page olymp-index"');
    expect(olympiadTopic).toContain('className="page olymp-page"');
    expect(rule(".olymp-card")).toContain("border: 1px solid var(--hair)");
  });

  it("keeps a thin frame on the cards, so white cards stay visible on the white page", () => {
    expect(rule(".project-card")).toContain("border: 1px solid var(--hair)");
  });
});
