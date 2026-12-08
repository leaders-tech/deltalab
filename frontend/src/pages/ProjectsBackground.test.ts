/*
This file checks that the pages "Мои проекты" and the olympiad preparation ("Обучение") have a white background (report #58) and that the project cards keep a thin
frame, so they do not vanish on white.
Edit this file when the background of /projects or the look of .project-card changes.
Copy a test pattern here when another page needs its own page background.
*/

import { describe, expect, it } from "vitest";
// "?raw" gives the file as text (a Vite feature).
import appCss from "../app.css?raw";
import page from "./ProjectsPage.tsx?raw";
import olympiadPage from "./OlympiadPage.tsx?raw";
import olympiadTopic from "./OlympiadTopicPage.tsx?raw";

const rule = (selector: string) => {
  const start = appCss.indexOf(`${selector} {`);
  expect(start, `no rule for ${selector}`).toBeGreaterThanOrEqual(0);
  return appCss.slice(start, appCss.indexOf("}", start));
};

describe("projects page background", () => {
  it("marks the page and paints the body white while it is open", () => {
    expect(page).toContain('className="page projects-page"');
    expect(rule("body:has(.projects-page, .olymp-index, .olymp-page)")).toContain("background: var(--paper)");
  });

  it("paints the olympiad preparation pages white too, with a frame on their cards", () => {
    expect(olympiadPage).toContain('className="page olymp-index"');
    expect(olympiadTopic).toContain('className="page olymp-page"');
    expect(rule(".olymp-card")).toContain("border: 1px solid var(--hair)");
  });

  it("keeps a thin frame on the cards, so white cards stay visible on the white page", () => {
    expect(rule(".project-card")).toContain("border: 1px solid var(--hair)");
  });
});
