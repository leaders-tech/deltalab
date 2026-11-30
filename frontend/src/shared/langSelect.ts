/*
This file builds the language menu of the top bars: a button with the round flag and the short code (RU, EN, KK)
that opens a small list of languages with their flags and full names. It works with the mouse and the keyboard
(arrows, Home/End, Escape). The landing page uses createLangSelect(); the React app wraps it in LanguagePicker.tsx.
Edit this file when the language menu changes. Do not copy this file.
*/

import "./langSelect.css";
import { flagHtml } from "./flags";
import { LANGS, lang, setLang, t } from "./i18n";

const CHEVRON_SVG =
  '<svg class="lang-chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CHECK_SVG =
  '<svg class="lang-check" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5 6.5 11.5 12.5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function createLangSelect(): HTMLDivElement {
  const current = LANGS.find((item) => item.id === lang)!;
  const root = document.createElement("div");
  root.className = "lang-select";

  const button = document.createElement("button");
  button.type = "button";
  button.className = "lang-select-button";
  button.title = t("lang.choose");
  button.setAttribute("aria-label", `${t("lang.label")}: ${current.name}`);
  button.setAttribute("aria-haspopup", "menu");
  button.setAttribute("aria-expanded", "false");
  button.innerHTML = `${flagHtml(current.id)}<span>${current.short}</span>${CHEVRON_SVG}`;

  const menu = document.createElement("div");
  menu.className = "lang-select-menu";
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", t("lang.label"));
  menu.hidden = true;
  const items = LANGS.map((item) => {
    const choice = document.createElement("button");
    choice.type = "button";
    choice.lang = item.id;
    choice.setAttribute("role", "menuitemradio");
    choice.setAttribute("aria-checked", String(item.id === lang));
    choice.tabIndex = -1;
    choice.innerHTML = `${flagHtml(item.id)}<span></span>${CHECK_SVG}`;
    choice.querySelector("span:not(.flag)")!.textContent = item.name;
    choice.addEventListener("click", () => {
      close(false);
      if (item.id !== lang) setLang(item.id);
    });
    menu.append(choice);
    return choice;
  });
  root.append(button, menu);

  function onOutside(event: PointerEvent) {
    if (!root.contains(event.target as Node)) close(false);
  }

  function open(focusIndex = items.findIndex((item) => item.lang === lang)) {
    menu.hidden = false;
    button.setAttribute("aria-expanded", "true");
    items[Math.max(0, focusIndex)].focus();
    document.addEventListener("pointerdown", onOutside);
  }

  function close(focusButton: boolean) {
    if (menu.hidden) return;
    menu.hidden = true;
    button.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", onOutside);
    if (focusButton) button.focus();
  }

  button.addEventListener("click", () => (menu.hidden ? open() : close(false)));
  button.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      open(event.key === "ArrowDown" ? 0 : items.length - 1);
    }
  });
  menu.addEventListener("keydown", (event) => {
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const moves: Record<string, number> = {
      ArrowDown: (index + 1) % items.length,
      ArrowUp: (index - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    };
    if (event.key in moves) {
      event.preventDefault();
      items[moves[event.key]].focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    } else if (event.key === "Tab") {
      close(false);
    }
  });
  return root;
}
