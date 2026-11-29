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
});
