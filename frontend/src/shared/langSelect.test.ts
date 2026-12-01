/*
This file tests the language menu of the top bars (langSelect.ts): round flags, the list of three languages,
opening and closing with the mouse and the keyboard, and choosing a language.
Edit this file when the language menu changes. Copy a test pattern here when you add another menu check.
*/

import { afterEach, describe, expect, it, vi } from "vitest";
import { FLAG_SVG } from "./flags";
import { setLang } from "./i18n";
import { createLangSelect } from "./langSelect";

vi.mock("./i18n", async (original) => ({ ...(await original<typeof import("./i18n")>()), setLang: vi.fn() }));

function mount() {
  const root = createLangSelect();
  document.body.append(root);
  const button = root.querySelector<HTMLButtonElement>(".lang-select-button")!;
  const menu = root.querySelector<HTMLElement>("[role=menu]")!;
  const items = [...menu.querySelectorAll<HTMLButtonElement>("[role=menuitemradio]")];
  return { root, button, menu, items };
}

afterEach(() => {
  document.body.innerHTML = "";
  vi.mocked(setLang).mockClear();
});

describe("language menu", () => {
  it("shows the round flag and code of the current language and lists only Russian, English and Kazakh", () => {
    const { button, items } = mount();
    expect(button.textContent).toContain("RU");
    expect(button.querySelector(".flag svg")).not.toBeNull();
    expect(button.getAttribute("aria-label")).toBe("Язык: Русский");
    expect(items.map((item) => item.textContent)).toEqual(["Русский", "English", "Қазақша"]);
    expect(items.every((item) => item.querySelector(".flag svg"))).toBe(true);
    expect(items.map((item) => item.getAttribute("aria-checked"))).toEqual(["true", "false", "false"]);
  });

  it("opens on click with the current language focused and closes on a click outside", () => {
    const { button, menu, items } = mount();
    expect(menu.hidden).toBe(true);
    button.click();
    expect(menu.hidden).toBe(false);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(items[0]);
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(menu.hidden).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("false");
  });

  it("moves with the arrows and closes on Escape, back on the button", () => {
    const { button, menu, items } = mount();
    button.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    expect(document.activeElement).toBe(items[0]);
    const press = (key: string) => (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    press("ArrowDown");
    expect(document.activeElement).toBe(items[1]);
    press("ArrowUp");
    press("ArrowUp");
    expect(document.activeElement).toBe(items[2]);
    press("Home");
    expect(document.activeElement).toBe(items[0]);
    press("Escape");
    expect(menu.hidden).toBe(true);
    expect(document.activeElement).toBe(button);
  });

  it("switches the language only when another one is picked", () => {
    const { button, menu, items } = mount();
    button.click();
    items[0].click();
    expect(setLang).not.toHaveBeenCalled();
    expect(menu.hidden).toBe(true);
    button.click();
    items[2].click();
    expect(setLang).toHaveBeenCalledWith("kk");
  });
});

describe("flags", () => {
  it("has a flag for every language", () => {
    expect(Object.keys(FLAG_SVG).sort()).toEqual(["en", "kk", "ru"]);
  });

  it("gives each stripe of the Russian flag an equal third of the circle, so the white is not thin (report #27)", () => {
    const stripes = [...FLAG_SVG.ru.matchAll(/<rect (?:y="([\d.]+)" )?width="30" height="([\d.]+)"/g)].map((m) => {
      const top = Number(m[1] ?? 0);
      return [top, top + Number(m[2])];
    });
    expect(stripes).toHaveLength(3);
    // Area of the circle (radius 15, centre 15,15) between two heights, summed in thin slices.
    const area = ([from, to]: number[]) => {
      let sum = 0;
      for (let y = from + 0.0005; y < to; y += 0.001) sum += 2 * Math.sqrt(Math.max(0, 225 - (y - 15) ** 2)) * 0.001;
      return sum;
    };
    for (const stripe of stripes) expect(area(stripe) / (Math.PI * 225)).toBeCloseTo(1 / 3, 2);
  });

  it("uses the real UK and Kazakh flags, safe to show many times on one page (report #32)", () => {
    // Union Jack: navy field, white and red crosses. Kazakhstan: sky-blue field with the golden sun, eagle and ornament.
    expect(FLAG_SVG.en).toMatch(/fill="#012169"/);
    expect(FLAG_SVG.en).toMatch(/fill="#C8102E"/);
    expect(FLAG_SVG.kk).toMatch(/fill="#00abc2"/);
    expect(FLAG_SVG.kk).toMatch(/fill="#ffec2d"/);
    expect(FLAG_SVG.kk.match(/<path/g)!.length).toBeGreaterThan(40); // rays, eagle and ornament, not a sketch
    for (const svg of Object.values(FLAG_SVG)) {
      expect(svg.startsWith("<svg viewBox=")).toBe(true);
      expect(svg).toContain('aria-hidden="true"');
      // Flags appear several times at once (menu, quick panel, settings): no ids, no <use> pointing at ids.
      expect(svg).not.toMatch(/\sid=|<use|xlink/);
    }
  });
});
