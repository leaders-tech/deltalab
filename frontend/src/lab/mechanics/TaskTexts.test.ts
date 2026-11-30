/* Verifies translated mechanics assignment formulas and equipment. Edit when task texts change. */
import katex from "katex";
import { describe, expect, it } from "vitest";
import { ru } from "../../shared/locales/ru";
import { en } from "../../shared/locales/en";
import { kk } from "../../shared/locales/kk";

const messages = { ru, en, kk };
const tasks = ["spring", "friction", "lever", "incline"] as const;
const parts = ["assignment", "hint", "example", "graph"] as const;
const equipment = {
  ru: {
    spring: ["муфта", "крючки", "пружина", "грузы", "линейка"],
    friction: ["плоскость", "брусок", "динамометр", "линейка", "секундомер"],
    lever: ["рычаг", "грузы", "линейка"],
    incline: ["плоскость", "брусок", "динамометр", "линейка", "секундомер"],
  },
  en: {
    spring: ["clamp", "hooks", "spring", "weights", "ruler"],
    friction: ["plane", "block", "force meter", "ruler", "stopwatch"],
    lever: ["lever", "weights", "ruler"],
    incline: ["plane", "block", "force meter", "ruler", "stopwatch"],
  },
  kk: {
    spring: ["муфта", "ілмектер", "серіппе", "жүктер", "сызғыш"],
    friction: ["жазықтық", "білеуше", "динамометр", "сызғыш", "секундомер"],
    lever: ["иінтірек", "жүктер", "сызғыш"],
    incline: ["жазықтық", "білеуше", "динамометр", "сызғыш", "секундомер"],
  },
};

describe("mechanics task translations", () => {
  for (const [language, texts] of Object.entries(messages)) {
    it(`renders all ${language} task formulas as valid KaTeX`, () => {
      for (const task of tasks)
        for (const part of parts) {
          const value = texts[`mechanics.${task}.${part}`];
          expect(value.trim()).not.toBe("");
          expect((value.match(/\$/g) ?? []).length % 2).toBe(0);
          for (const match of value.matchAll(/\$([^$]+)\$/g)) {
            expect(() => katex.renderToString(match[1], { throwOnError: true, strict: false })).not.toThrow();
            expect(match[1]).not.toMatch(/\\\\[a-zA-Z,%]/);
          }
        }
    });
    it(`lists apparatus for all ${language} tasks`, () => {
      for (const task of tasks)
        for (const item of equipment[language as keyof typeof equipment][task]) expect(texts[`mechanics.${task}.equipment`].toLowerCase()).toContain(item);
    });
  }
});
