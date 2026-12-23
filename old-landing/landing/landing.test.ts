/*
This file checks landing page rules that came from reports: the logo words start together with the triangle,
the accent button in the top bar has white text, the readout does not push the sliders, the cards have no gap under
the title, the ball on the stand is small, and "Дальше — не только механика" shows electricity, thermodynamics and
optics first and the springs last (#47).
Edit this file when the logo animation or the top bar buttons change.
Copy a test pattern here when another landing CSS rule must not break again.
*/

import { describe, expect, it } from "vitest";
// "?raw" gives the file as text (a Vite feature).
import css from "./landing.css?raw";
import main from "./main.js?raw";
import { NEXT_TOPICS, topicAt } from "./nextTopics";
import html from "../../index.html?raw";
import { t } from "../shared/i18n";

function rule(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  expect(start, `no rule for ${selector}`).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf("}", start));
}

describe("landing.css", () => {
  it("shows «Скоро · …» as a plain caption, with no coloured background (report #46)", () => {
    const rule = css.match(/\n\.new \{[^}]*\}/)![0];
    expect(rule).not.toMatch(/background/);
    expect(rule).not.toMatch(/padding/);
  });

  it("starts the logo words together with the triangle (report #12)", () => {
    const delay = (text: string) => /animation:\s*\S+\s+[\d.]+s\s+([\d.]+)s/.exec(text)?.[1];
    expect(delay(rule(".hero-logo .dl-w"))).toBe(delay(rule(".hero-logo .dl-left")));
    expect(delay(rule(".hero-logo .dl-w"))).toBe(delay(rule(".hero-logo .dl-bottom")));
  });

  it("keeps the accent foreground on the button in the top bar (report #13)", () => {
    expect(rule(".nav .pill")).toContain("color: var(--accent-ink);");
  });

  it("gives each readout value a box of fixed width, so a changing time does not move the sliders (report #30)", () => {
    const readout = rule(".readout");
    expect(readout).toMatch(/grid-template-columns: \d+px \d+px \d+px/);
    expect(rule(".readout dd")).toContain("font-variant-numeric: tabular-nums");
    // Room for "100,0 с" in the time box at 28px (about 17px per digit).
    const time = Number(/grid-template-columns: \d+px \d+px (\d+)px/.exec(readout)![1]);
    expect(time).toBeGreaterThanOrEqual(5 * 17 + 8 + 20);
  });

  it("puts the card text right under its title (report #31)", () => {
    expect(rule(".card")).not.toContain("min-height");
    expect(rule(".card p")).not.toContain("margin-top: auto");
    expect(Number(/margin-top: (\d+)px/.exec(rule(".card p"))![1])).toBeLessThanOrEqual(16);
  });

  it("shows the «Кому пригодится» cards as text on a white page with corner brackets (report #56)", () => {
    expect(rule(".gray")).toContain("background: var(--paper)");
    expect(rule(".scrolly.gray")).toContain("background: var(--paper)");
    const card = rule(".card");
    expect(card).toContain("background: transparent");
    expect(card).not.toContain("border-radius");
    // The grouped rule ".card::before, .card::after" comes first; the single rules below it place each bracket.
    const topLeft = css.slice(css.lastIndexOf("\n.card::before {"), css.lastIndexOf("\n.card::after {"));
    const bottomRight = css.slice(css.lastIndexOf("\n.card::after {"), css.indexOf("\n.card h3 {"));
    expect(topLeft).toMatch(/top: 0;[\s\S]*left: 0;[\s\S]*border-top-width: 2px;[\s\S]*border-left-width: 2px/);
    expect(bottomRight).toMatch(/right: 0;[\s\S]*bottom: 0;[\s\S]*border-right-width: 2px;[\s\S]*border-bottom-width: 2px/);
  });

  it("paints the footer white, with no blue band or line (report #57)", () => {
    expect(rule("footer")).toContain("background: var(--paper)");
    expect(rule("footer")).not.toContain("canvas");
    expect(rule("footer .wrap")).not.toContain("border");
  });

  it("draws a smaller ball on the stand (report #33)", () => {
    expect(Number(/const BOB_R = ([\d.]+)/.exec(main)![1])).toBeLessThan(0.3);
    expect(main).toContain("new THREE.SphereGeometry(BOB_R");
  });
});

describe("what comes next (#47)", () => {
  it("shows electricity, thermodynamics and optics first and the springs last", () => {
    expect(NEXT_TOPICS.map((topic) => topic.id)).toEqual(["circuit", "heat", "optics", "spring"]);
    for (const topic of NEXT_TOPICS) {
      for (const key of [topic.kind, topic.name, topic.text]) expect(t(key)).not.toBe(key);
    }
    expect(t(NEXT_TOPICS[2].name)).toBe("Линзы и лазер");
  });

  it("gives each experiment an equal part of the section", () => {
    expect(topicAt(0)).toEqual({ index: 0, fraction: 0 });
    expect(topicAt(0.3).index).toBe(1);
    expect(topicAt(0.6).index).toBe(2);
    expect(topicAt(0.8).index).toBe(3);
    expect(topicAt(1).index).toBe(3);
    expect(topicAt(-1).index).toBe(0);
  });

  it("starts the page with the first experiment and a dot for each", () => {
    expect(html).toContain('<span class="new" id="mechKind">Скоро · Электричество</span>');
    expect(html.match(/<div class="dots" aria-hidden="true">(.*?)<\/div>/)![1].match(/<i/g)).toHaveLength(NEXT_TOPICS.length);
  });
});
