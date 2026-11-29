/*
This file builds the language menu for the top bar: a globe icon and the short code (RU, EN, KK, TT, DE) over an
invisible <select> with the full names, so the native list opens on click and works with the keyboard.
The landing page uses createLangSelect(); the React app uses <LangSelect /> from LangSelect.tsx with the same look.
Edit this file when the language menu changes. Do not copy this file.
*/

import "./langSelect.css";
import { LANGS, lang, setLang, t, type Lang } from "./i18n";

export const GLOBE_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.1 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.1-3.6-8.5S9.6 5.8 12 3.5Z" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';

export function createLangSelect(): HTMLLabelElement {
  const label = document.createElement("label");
  label.className = "lang-select";
  label.title = t("lang.choose");
  label.innerHTML = GLOBE_SVG;
  const code = document.createElement("span");
  code.setAttribute("aria-hidden", "true");
  code.textContent = LANGS.find((item) => item.id === lang)!.short;
  label.append(code);
  const select = document.createElement("select");
  select.setAttribute("aria-label", t("lang.label"));
  for (const item of LANGS) {
    const option = document.createElement("option");
    option.value = item.id;
    option.lang = item.id;
    option.textContent = item.name;
    option.selected = item.id === lang;
    select.append(option);
  }
  select.addEventListener("change", () => setLang(select.value as Lang));
  label.append(select);
  return label;
}
