/*
This file checks a measurement before it goes into the journal and formats the stopwatch.
Edit this file when the checks before writing a measurement change. Update measure.test.ts too.
Copy this pattern when another experiment needs its own checks before writing data.
*/

import { parseNumber } from "./analysis";
import type { Measurement } from "./state";
import { DECIMAL, t } from "../shared/i18n";

export function formatStopwatch(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(2).padStart(5, "0").replace(".", DECIMAL)}`;
}

/** Check what the student wants to write down. Returns an error text or a ready measurement. */
export function prepareMeasurement(input: {
  lengthText: string;
  oscillations: number;
  stopwatch: number;
  running: boolean;
  angle: number | null;
  bob: Measurement["bob"] | null;
}): string | Omit<Measurement, "id" | "at"> {
  if (!input.bob) return t("measure.needBob");
  if (input.running) return t("measure.stopStopwatch");
  if (!(input.stopwatch > 0)) return t("measure.needTime");
  const L = parseNumber(input.lengthText);
  if (!Number.isFinite(L)) return t("measure.needLength");
  if (L < 5 || L > 200) return t("measure.checkLength");
  if (!Number.isInteger(input.oscillations) || input.oscillations < 1 || input.oscillations > 100) return t("measure.badOscillations");
  return { L_cm: Math.round(L * 100) / 100, N: input.oscillations, t: input.stopwatch, angle: input.angle, bob: input.bob };
}
