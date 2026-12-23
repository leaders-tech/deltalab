/*
This file tests the landing page parts of the design of 23.12.2026: the running lines, the «Сейчас / Скоро» switch,
the videos, and that the Russian text written in index.html is the same as in the locale file.
Edit this file when decor.js or these parts of index.html change. Do not copy it.
*/

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import html from "../../index.html?raw";
import { ru } from "../shared/locales/ru";

const page = new DOMParser().parseFromString(html, "text/html");

describe("the landing page markup", () => {
  it("writes the same Russian fallback as the locale file, for every data-i18n key", () => {
    const wrong = [];
    page.querySelectorAll("[data-i18n]").forEach((el) => {
      const expected = document.createElement("div");
      expected.innerHTML = ru[el.dataset.i18n];
      // index.html writes a plain-text formula inside data-tex spans until the real one is drawn, so leave formulas out.
      const words = (node) => {
        const copy = node.cloneNode(true);
        copy.querySelectorAll("[data-tex]").forEach((formula) => formula.replaceChildren());
        return copy.textContent;
      };
      if (words(el) !== words(expected)) wrong.push(el.dataset.i18n);
    });
    expect(wrong).toEqual([]);
  });

  it("shows sign-up buttons to guests only and project buttons to logged-in users only", () => {
    for (const link of page.querySelectorAll('a[href="/register"], a[href="/login"]')) expect(link.closest("[data-guest]")).not.toBeNull();
    for (const link of page.querySelectorAll('a[href="/projects"]')) expect(link.closest("[data-user][hidden]")).not.toBeNull();
  });

  it("has a place for every link inside the page", () => {
    for (const link of page.querySelectorAll('a[href^="#"]')) expect(page.querySelector(link.getAttribute("href")), link.outerHTML).not.toBeNull();
  });

  it("keeps the videos silent, inside the page, and with a still picture", () => {
    const videos = [...page.querySelectorAll("video")];
    expect(videos).toHaveLength(2);
    for (const video of videos) {
      expect(video.hasAttribute("muted")).toBe(true);
      expect(video.hasAttribute("playsinline")).toBe(true);
      expect(video.getAttribute("poster")).toMatch(/\.jpg$/);
    }
  });
});

describe("decor.js", () => {
  beforeAll(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
  });
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("copies each running line once, hidden from screen readers, and switches the plans", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    const { initDecor } = await import("./decor.js");
    document.body.innerHTML = `
      <div class="marquee"><div class="track"><ul><li>Штатив</li></ul></div></div>
      <button data-plans="now" aria-pressed="true"></button><button data-plans="soon" aria-pressed="false"></button>
      <div id="plansNow"></div><div id="plansSoon" hidden></div>`;
    initDecor();

    const lists = document.querySelectorAll(".track ul");
    expect(lists).toHaveLength(2);
    expect(lists[0].hasAttribute("aria-hidden")).toBe(false);
    expect(lists[1].getAttribute("aria-hidden")).toBe("true");

    const [now, soon] = document.querySelectorAll("button");
    soon.click();
    expect(document.getElementById("plansSoon").hidden).toBe(false);
    expect(document.getElementById("plansNow").hidden).toBe(true);
    expect(soon.getAttribute("aria-pressed")).toBe("true");
    now.click();
    expect(document.getElementById("plansNow").hidden).toBe(false);
    expect(document.getElementById("plansSoon").hidden).toBe(true);
  });
});
