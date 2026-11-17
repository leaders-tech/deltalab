/*
This file picks round numbers for chart axes.
Edit this file when axis ticks should be chosen differently.
Copy this pattern when another chart needs a small axis helper.
*/

/** About six round ticks (1, 2 or 5 × 10ⁿ apart) from 0 to at least `max`. */
export function niceTicks(max: number, count = 6): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((f) => f * power).find((s) => s >= raw) ?? 10 * power;
  const ticks: number[] = [];
  // toPrecision removes float dust such as 0.6000000000000001.
  for (let i = 0; i * step <= max + step * 0.999; i += 1) ticks.push(Number((i * step).toPrecision(12)));
  return ticks;
}
