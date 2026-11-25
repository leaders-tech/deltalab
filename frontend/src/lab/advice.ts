/*
This file writes the hints next to the result: does g agree with the table value, and what could have gone wrong.
Formulas in the hints are LaTeX between $…$; the page draws them with TexText.
Edit this file when the hints change.
Copy this pattern when another experiment needs hints from its own data.
*/

import { G } from "./physics";
import type { GResult } from "./series";
import type { LabState } from "./state";

export function adviceFor(result: GResult, state: LabState): string[] {
  if (!result.ok) return [];
  const advice: string[] = [];
  const diff = Math.abs(result.g - G);
  if (diff <= 2 * result.sg) {
    advice.push("Результат совпадает с табличным значением в пределах двух погрешностей.");
  } else {
    advice.push("Расхождение с табличным значением больше двух погрешностей — значит, есть систематическая ошибка. Проверьте, как измерялись длина и время.");
  }
  if (!state.graph.throughOrigin && Math.abs(result.fit.b) > 2 * result.fit.sb && result.fit.sb > 0) {
    advice.push(
      "Прямая заметно не проходит через ноль. Частая причина — длину мерили не до центра шара: тогда ко всем $l$ прибавляется одна и та же поправка. Наклон от этого не меняется, поэтому $g$ находят по наклону.",
    );
  }
  const big = state.measurements.some((m) => m.angle !== null && m.angle > 15);
  if (big) {
    advice.push("Есть опыты с углом больше 15°. При больших углах период длиннее, чем $2\\pi\\sqrt{l/g}$, и точки идут выше прямой.");
  }
  if (state.measurements.some((m) => m.N < 5)) {
    advice.push("Есть опыты, где засекали меньше 5 колебаний. Время реакции (~0,1–0,2 с) тогда даёт большую ошибку периода — лучше засекать 10–20 колебаний.");
  }
  return advice;
}
