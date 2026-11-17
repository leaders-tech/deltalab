/*
This file checks a measurement before it goes into the journal and formats the stopwatch.
Edit this file when the checks before writing a measurement change. Update measure.test.ts too.
Copy this pattern when another experiment needs its own checks before writing data.
*/

import { parseNumber } from "./analysis";
import type { Measurement } from "./state";

export function formatStopwatch(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(2).padStart(5, "0").replace(".", ",")}`;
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
  if (!input.bob) return "Сначала подвесьте груз.";
  if (input.running) return "Остановите секундомер.";
  if (!(input.stopwatch > 0)) return "Сначала измерьте время секундомером.";
  const L = parseNumber(input.lengthText);
  if (!Number.isFinite(L)) return "Введите длину маятника в сантиметрах, например 62,4.";
  if (L < 5 || L > 200) return "Проверьте длину: введите её в сантиметрах.";
  if (!Number.isInteger(input.oscillations) || input.oscillations < 1 || input.oscillations > 100) return "Число колебаний — целое, от 1 до 100.";
  return { L_cm: Math.round(L * 100) / 100, N: input.oscillations, t: input.stopwatch, angle: input.angle, bob: input.bob };
}
