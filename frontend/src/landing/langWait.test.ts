/*
This file tests the small script in the <head> of index.html that hides the landing page while it is still in the
Russian fallback text and another language is chosen (report #23: Russian flashed first), and that main.js shows
the page again. Edit it when that script or the way the language is chosen changes. Do not copy it.
*/

import { afterEach, describe, expect, it, vi } from "vitest";
import html from "../../index.html?raw";
import main from "./main.js?raw";
import { detectLang, LANGS } from "../shared/i18n";

const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1];

function runHeadScript(saved: string | null, cookie: string, browser: string[]) {
  localStorage.clear();
  if (saved) localStorage.setItem("deltalab_lang", saved);
  document.cookie = "deltalab_lang=; max-age=0; path=/";
  if (cookie) document.cookie = cookie;
  vi.spyOn(navigator, "languages", "get").mockReturnValue(browser);
  document.documentElement.className = "";
  document.documentElement.lang = "ru";
  new Function(script)();
  return document.documentElement;
}

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.setItem("deltalab_lang", "ru");
});

describe("hiding the Russian fallback of the landing page", () => {
  it("knows the same languages as the site", () => {
    const list = /var langs = (\[[^\]]*\])/.exec(script)![1];
    expect(JSON.parse(list)).toEqual(LANGS.map((item) => item.id));
  });

  it.each([
    ["en", "", ["ru-RU"]],
    [null, "deltalab_lang=kk", ["en-US"]],
    [null, "", ["fr-FR", "en-GB"]],
    [null, "", ["ru-RU"]],
    ["ru", "", ["en-US"]],
    [null, "", ["de-DE"]],
  ] as const)("saved=%s cookie=%s browser=%s: hides exactly when the page will not stay Russian", (saved, cookie, browser) => {
    const root = runHeadScript(saved, cookie, [...browser]);
    const expected = detectLang(saved, cookie, browser);
    expect(root.classList.contains("i18n-wait")).toBe(expected !== "ru");
    expect(root.lang).toBe(expected);
  });

  it("is a classic inline script with its CSS rule, and main.js shows the page after the texts and formulas", () => {
    expect(html).toContain("html.i18n-wait body{visibility:hidden}");
    expect(html.indexOf("<script>")).toBeLessThan(html.indexOf("<body>"));
    const shown = main.indexOf("classList.remove('i18n-wait')");
    expect(shown).toBeGreaterThan(main.indexOf("applyI18n(document)"));
    expect(shown).toBeGreaterThan(main.indexOf("renderTexIn(document)"));
  });
});
