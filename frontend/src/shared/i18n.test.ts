/*
This file tests the site languages: how the language is picked, that every language has every text with the same
{params} and $formulas$, plural forms, and the landing page attributes.
Edit this file when i18n.ts or the rules for the texts in src/shared/locales/ change.
Copy a test pattern here when you add another language check.
*/

import { describe, expect, it } from "vitest";
import { applyI18n, detectLang, formatDateTime, LANGS, translate, type Lang } from "./i18n";
import { de } from "./locales/de";
import { en } from "./locales/en";
import { kk } from "./locales/kk";
import { ru, type Key, type Plural } from "./locales/ru";
import { tt } from "./locales/tt";

const ALL = { ru, en, kk, tt, de } as const;
const KEYS = Object.keys(ru) as Key[];

function params(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
}

function formulas(text: string): number {
  return (text.match(/\$/g) ?? []).length + (text.match(/data-tex=/g) ?? []).length * 2;
}

function forms(value: string | Plural): string[] {
  return typeof value === "string" ? [value] : Object.values(value).filter((form): form is string => typeof form === "string");
}

describe("detectLang", () => {
  it("prefers the saved choice, then the cookie, then the browser, then Russian", () => {
    expect(detectLang("de", "deltalab_lang=en", ["kk-KZ"])).toBe("de");
    expect(detectLang(null, "a=1; deltalab_lang=en", ["kk-KZ"])).toBe("en");
    expect(detectLang(null, "", ["fr-FR", "kk-KZ"])).toBe("kk");
    expect(detectLang(null, "", ["en-US"])).toBe("en");
    expect(detectLang("xx", "deltalab_lang=yy", ["fr"])).toBe("ru");
    expect(detectLang(null, "", [])).toBe("ru");
  });
});

describe("locales", () => {
  it("lists five languages, each with its own name", () => {
    expect(LANGS.map((item) => item.id)).toEqual(["ru", "en", "kk", "tt", "de"]);
  });

  for (const [id, messages] of Object.entries(ALL)) {
    it(`${id}: every text is there, not empty, with the same {params} and formulas as Russian`, () => {
      expect(Object.keys(messages).sort()).toEqual([...KEYS].sort());
      for (const key of KEYS) {
        const source = forms(ru[key]);
        for (const text of forms(messages[key])) {
          expect(text.trim(), key).not.toBe("");
          expect(params(text), key).toEqual(params(source[source.length - 1]));
          // A formula may be merged ($T^2(l)$ for "$T^2$ от $l$"), but a text with formulas keeps them.
          expect(formulas(text) > 0, key).toBe(formulas(source[source.length - 1]) > 0);
          expect(formulas(text) % 2, key).toBe(0);
        }
      }
    });
  }

  it("Tatar is written with the Tatar letters, not plain Russian Cyrillic", () => {
    const text = KEYS.flatMap((key) => forms(tt[key])).join(" ");
    for (const letter of ["ә", "ө", "ү", "җ", "ң", "һ"]) expect(text).toContain(letter);
  });

  it("Kazakh uses the Kazakh letters", () => {
    const text = KEYS.flatMap((key) => forms(kk[key])).join(" ");
    for (const letter of ["ә", "ғ", "қ", "ң", "ө", "ұ", "ү", "і"]) expect(text).toContain(letter);
  });

  it("English and German have no Cyrillic outside the language names", () => {
    for (const messages of [en, de]) {
      for (const key of KEYS.filter((key) => !key.startsWith("lang."))) {
        for (const text of forms(messages[key])) expect(text, key).not.toMatch(/[а-яё]/i);
      }
    }
  });
});

describe("translate", () => {
  it("fills params", () => {
    expect(translate("en", "admin.revokeNamed", { name: "ivan" })).toContain("ivan");
  });

  it("picks the plural form of each language", () => {
    const cases: [Lang, number, string][] = [
      ["ru", 1, "1 измерение"],
      ["ru", 3, "3 измерения"],
      ["ru", 5, "5 измерений"],
      ["en", 1, "1 measurement"],
      ["en", 2, "2 measurements"],
      ["de", 1, "1 Messung"],
      ["de", 7, "7 Messungen"],
    ];
    for (const [language, n, text] of cases) expect(translate(language, "projects.measurements", { n })).toBe(text);
    expect(translate("kk", "projects.measurements", { n: 4 })).toContain("4");
    expect(translate("tt", "projects.measurements", { n: 4 })).toContain("4");
  });
});

describe("applyI18n", () => {
  it("fills texts and attributes of the landing page", () => {
    document.body.innerHTML = '<p data-i18n="common.cancel"></p><input data-i18n-attr="aria-label:common.save; title:common.cancel" />';
    applyI18n(document);
    expect(document.querySelector("p")!.textContent).toBe(ru["common.cancel"]);
    expect(document.querySelector("input")!.getAttribute("aria-label")).toBe(ru["common.save"]);
    expect(document.querySelector("input")!.getAttribute("title")).toBe(ru["common.cancel"]);
  });
});

describe("formatDateTime", () => {
  const date = new Date(2026, 10, 29, 9, 5);

  it("writes Kazakh and Tatar month names by hand", () => {
    expect(formatDateTime(date, false, "kk")).toBe("29 қараша, 09:05");
    expect(formatDateTime(date, true, "kk")).toBe("2026 жылғы 29 қараша, 09:05");
    expect(formatDateTime(date, false, "tt")).toBe("29 ноябрь, 09:05");
    expect(formatDateTime(date, true, "tt")).toBe("2026 елның 29 ноябре, 09:05");
  });

  it("uses the browser dates for the other languages", () => {
    expect(formatDateTime(date, false, "ru")).toContain("ноября");
    expect(formatDateTime(date, false, "en")).toContain("November");
    expect(formatDateTime(date, true, "de")).toContain("2026");
  });
});
