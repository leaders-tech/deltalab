/*
This file writes the hints next to the result: does g agree with the table value, and what could have gone wrong.
Formulas in the hints are LaTeX between $…$; the page draws them with TexText.
Edit this file when the hints change.
Copy this pattern when another experiment needs hints from its own data.
*/

import { G } from "./physics";
import type { GResult } from "./series";
import type { LabState } from "./state";
import { t } from "../shared/i18n";

export function adviceFor(result: GResult, state: LabState): string[] {
  if (!result.ok) return [];
  const advice: string[] = [];
  const diff = Math.abs(result.g - G);
  if (diff <= 2 * result.sg) {
    advice.push(t("advice.agrees"));
  } else {
    advice.push(t("advice.systematic"));
  }
  if (!state.graph.throughOrigin && Math.abs(result.fit.b) > 2 * result.fit.sb && result.fit.sb > 0) {
    advice.push(t("advice.offset"));
  }
  const big = state.measurements.some((m) => m.angle !== null && m.angle > 15);
  if (big) {
    advice.push(t("advice.bigAngle"));
  }
  if (state.measurements.some((m) => m.N < 5)) {
    advice.push(t("advice.fewSwings"));
  }
  return advice;
}
