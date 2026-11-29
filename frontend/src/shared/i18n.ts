/*
This file picks the site language and gives every page its texts: t("key", { name }) for a text,
tn("key", n) for a text that depends on a number, applyI18n() for the landing page HTML (data-i18n attributes).
The language is chosen once per page load: saved choice → cookie → browser language → Russian.
setLang() saves a new choice and reloads the page, so every text (3D labels and the landing page too) changes at once.
The cookie "deltalab_lang" also tells the backend in which language to write error messages.
Edit this file when a language is added or the way of choosing it changes. The texts live in src/shared/locales/.
Do not copy this file.
*/

import { de } from "./locales/de";
import { en } from "./locales/en";
import { kk } from "./locales/kk";
import { ru, type Key, type Messages, type Plural } from "./locales/ru";
import { tt } from "./locales/tt";

export type Lang = "ru" | "en" | "kk" | "tt" | "de";
export type { Key };

/** The languages in the order of the language menu. `name` is written in that language itself. */
export const LANGS: { id: Lang; name: string; short: string; locale: string }[] = [
  { id: "ru", name: "Русский", short: "RU", locale: "ru-RU" },
  { id: "en", name: "English", short: "EN", locale: "en-GB" },
  { id: "kk", name: "Қазақша", short: "KK", locale: "kk-KZ" },
  { id: "tt", name: "Татарча", short: "TT", locale: "tt-RU" },
  { id: "de", name: "Deutsch", short: "DE", locale: "de-DE" },
];

const MESSAGES: Record<Lang, Messages> = { ru, en, kk, tt, de };
const STORAGE_KEY = "deltalab_lang";
const COOKIE = "deltalab_lang";

export function isLang(value: unknown): value is Lang {
  return typeof value === "string" && LANGS.some((item) => item.id === value);
}

/** Which language to show: saved choice, then cookie, then the browser's languages, then Russian. */
export function detectLang(saved: string | null, cookie: string, browser: readonly string[]): Lang {
  if (isLang(saved)) return saved;
  const fromCookie = /(?:^|;\s*)deltalab_lang=([a-z]+)/.exec(cookie)?.[1];
  if (isLang(fromCookie)) return fromCookie;
  for (const tag of browser) {
    const base = tag.toLowerCase().split("-")[0];
    if (isLang(base)) return base;
  }
  return "ru";
}

function readSaved(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export const lang: Lang = typeof document === "undefined" ? "ru" : detectLang(readSaved(), document.cookie, navigator.languages ?? [navigator.language]);
export const locale = LANGS.find((item) => item.id === lang)!.locale;
/** English writes 9.81, the other languages 9,81. */
export const DECIMAL = lang === "en" ? "." : ",";

function rememberCookie(value: Lang) {
  document.cookie = `${COOKIE}=${value}; path=/; max-age=31536000; SameSite=Lax`;
}

if (typeof document !== "undefined") {
  document.documentElement.lang = lang;
  rememberCookie(lang);
}

/** A noun inside a sentence: lower case, except in German, where nouns keep their capital letter. */
export function lowerNoun(text: string): string {
  return lang === "de" ? text : text.toLowerCase();
}

// Browsers often have no date names for Kazakh and Tatar (Chrome writes "М11"), so these two are written by hand.
const KK_MONTHS = ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"];
const MONTHS: Partial<Record<Lang, { name: string[]; ofYear: string[]; year: string }>> = {
  kk: {
    name: KK_MONTHS,
    ofYear: KK_MONTHS,
    year: "{y} жылғы",
  },
  tt: {
    name: ["гыйнвар", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"],
    ofYear: ["гыйнвары", "феврале", "марты", "апреле", "мае", "июне", "июле", "августы", "сентябре", "октябре", "ноябре", "декабре"],
    year: "{y} елның",
  },
};

/** A date with time in the site language: "29 ноября, 16:05"; withYear adds the year ("29 ноября 2026 г., 16:05"). */
export function formatDateTime(date: Date, withYear = false, language: Lang = lang): string {
  const months = MONTHS[language];
  if (!months) {
    const localeOf = LANGS.find((item) => item.id === language)!.locale;
    const options: Intl.DateTimeFormatOptions = withYear
      ? { dateStyle: "long", timeStyle: "short" }
      : { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" };
    return new Intl.DateTimeFormat(localeOf, options).format(date);
  }
  const time = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  const day = date.getDate();
  if (!withYear) return `${day} ${months.name[date.getMonth()]}, ${time}`;
  return `${fill(months.year, { y: date.getFullYear() })} ${day} ${months.ofYear[date.getMonth()]}, ${time}`;
}

/** Save a new language and reload the page with it. */
export function setLang(value: Lang): void {
  try {
    localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Private mode without storage: the cookie still keeps the choice.
  }
  rememberCookie(value);
  location.reload();
}

function fill(text: string, params?: Record<string, string | number>): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (all, name: string) => (name in params ? String(params[name]) : all));
}

/** A text in any language (for tests and previews). Falls back to Russian if a text is somehow missing. */
export function translate(language: Lang, key: Key, params?: Record<string, string | number>): string {
  const value = (MESSAGES[language][key] ?? ru[key]) as string | Plural;
  if (typeof value !== "string") {
    return tnIn(language, key, Number(params?.n ?? 0), params);
  }
  return fill(value, params);
}

function tnIn(language: Lang, key: Key, n: number, params?: Record<string, string | number>): string {
  const value = (MESSAGES[language][key] ?? ru[key]) as string | Plural;
  if (typeof value === "string") return fill(value, { n, ...params });
  const localeOf = LANGS.find((item) => item.id === language)!.locale;
  const form = new Intl.PluralRules(localeOf).select(n) as keyof Plural;
  return fill(value[form] ?? value.other, { n, ...params });
}

/** A text in the current language. {name} parts are filled from params. */
export function t(key: Key, params?: Record<string, string | number>): string {
  return translate(lang, key, params);
}

/** A text that depends on a number, with the right plural form: tn("projects.measurements", 5) → "5 измерений". */
export function tn(key: Key, n: number, params?: Record<string, string | number>): string {
  return tnIn(lang, key, n, params);
}

/**
 * Landing page: fill elements marked in the HTML.
 * data-i18n="key" sets the inner HTML (texts may hold <span data-tex> formulas);
 * data-i18n-attr="aria-label:key;placeholder:key" sets attributes.
 */
export function applyI18n(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
    el.innerHTML = t(el.dataset.i18n as Key);
  });
  root.querySelectorAll<HTMLElement>("[data-i18n-attr]").forEach((el) => {
    for (const pair of (el.dataset.i18nAttr ?? "").split(";")) {
      const [attr, key] = pair.split(":").map((part) => part.trim());
      if (attr && key) el.setAttribute(attr, t(key as Key));
    }
  });
}
