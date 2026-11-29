/*
This file is the language menu of the React app top bar: the same look as on the landing page (langSelect.ts).
Edit this file when the language menu changes. Do not copy this file.
*/

import "./langSelect.css";
import { LANGS, lang, setLang, t, type Lang } from "./i18n";

export function LangSelect() {
  return (
    <label className="lang-select" title={t("lang.choose")}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.1 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.1-3.6-8.5S9.6 5.8 12 3.5Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      </svg>
      <span aria-hidden="true">{LANGS.find((item) => item.id === lang)!.short}</span>
      <select aria-label={t("lang.label")} value={lang} onChange={(event) => setLang(event.target.value as Lang)}>
        {LANGS.map((item) => (
          <option key={item.id} value={item.id} lang={item.id}>
            {item.name}
          </option>
        ))}
      </select>
    </label>
  );
}
