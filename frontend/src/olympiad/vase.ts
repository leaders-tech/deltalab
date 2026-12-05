/*
This file is the physical truth of the olympiad topic § 2.2: a glass vase of a curved shape, a jug, a measuring
cylinder the student fills from the jug and pours into the vase (portions of about 40 ml, as even as the student makes
them), and a school ruler standing on the table next to the vase. The water level comes from the inner shape of the
vase (the volume below a level is the sum of thin discs πr²·dy). The page never shows the volumes or the levels: the
student reads them on the scale of the cylinder and on the ruler. No random noise is added.
Edit this file when the shape of the vase or the equipment changes; update vase.test.ts too.
Copy this file as a starting point for the equipment of another olympiad topic.
*/

/** The portion the task asks for, ml (= cm³): the student measures it in the cylinder himself. */
export const PORTION_ML = 40;
/** Table 2 has room for 20 portions; the vase takes them (about 800 ml) with room to spare. */
export const MAX_PORTIONS = 20;
/** The measuring cylinder: its scale goes to 50 ml with a stroke every millilitre; above the scale it holds a little more. */
export const CYLINDER_SCALE_ML = 50;
export const CYLINDER_DIVISION = 1;
export const CYLINDER_MAX_ML = 64;
/** How fast water runs from the jug while the student holds the button, ml/s: a stream, or drop by drop to finish. */
export const JUG_RATE = { stream: 12, drops: 1 } as const;
/** The vase is not filled closer than this to the rim, ml: the student stops pouring before it overflows. */
export const VASE_SPARE_ML = 30;
/** Glass bottom thickness and wall thickness, mm. */
export const BOTTOM = 10;
export const WALL = 3;
/** The ruler stands on its end: its zero is this many mm above the table (the ruler has a margin before zero). */
export const RULER_ZERO = 5;
/** Division value of the ruler, mm. A reading is written to half of it. */
export const RULER_DIVISION = 1;
export const HALF_DIVISION = RULER_DIVISION / 2;

/** The inner shape of the vase: [height above the inner bottom, inner radius], mm. A bulge, a waist and a wide mouth. */
export const PROFILE: [number, number][] = [
  [0, 33],
  [12, 42],
  [30, 51],
  [48, 52],
  [68, 45],
  [86, 39],
  [100, 40],
  [114, 46],
  [126, 52],
  [136, 55],
];

/** Inner depth of the vase from the bottom to the rim, mm. */
export const INNER_HEIGHT = PROFILE[PROFILE.length - 1][0];

function slope(i: number): number {
  const last = PROFILE.length - 1;
  const a = PROFILE[Math.max(i - 1, 0)];
  const b = PROFILE[Math.min(i + 1, last)];
  return (b[1] - a[1]) / (b[0] - a[0]);
}

/** Inner radius (mm) at the height y (mm) above the inner bottom: a smooth curve through PROFILE. */
export function innerRadius(y: number): number {
  const last = PROFILE.length - 1;
  const clamped = Math.min(Math.max(y, 0), INNER_HEIGHT);
  let i = 0;
  while (i < last - 1 && clamped > PROFILE[i + 1][0]) i += 1;
  const [y0, r0] = PROFILE[i];
  const [y1, r1] = PROFILE[i + 1];
  const h = y1 - y0;
  const s = (clamped - y0) / h;
  // Cubic Hermite pieces: the curve and its slope are continuous, so the glass has no edges.
  const h00 = 2 * s ** 3 - 3 * s ** 2 + 1;
  const h10 = s ** 3 - 2 * s ** 2 + s;
  const h01 = -2 * s ** 3 + 3 * s ** 2;
  const h11 = s ** 3 - s ** 2;
  return h00 * r0 + h10 * h * slope(i) + h01 * r1 + h11 * h * slope(i + 1);
}

const STEP = 0.02; // mm
// VOLUME[k] is the water volume (mm³) when the depth is k·STEP.
const VOLUME: Float64Array = (() => {
  const count = Math.round(INNER_HEIGHT / STEP);
  const table = new Float64Array(count + 1);
  let previous = innerRadius(0) ** 2;
  for (let k = 1; k <= count; k += 1) {
    const current = innerRadius(k * STEP) ** 2;
    table[k] = table[k - 1] + (Math.PI * (previous + current) * STEP) / 2;
    previous = current;
  }
  return table;
})();

/** Volume of water (mm³) when it stands `depth` mm above the inner bottom. */
export function volumeBelow(depth: number): number {
  const position = Math.min(Math.max(depth, 0), INNER_HEIGHT) / STEP;
  const k = Math.min(Math.floor(position), VOLUME.length - 2);
  return VOLUME[k] + (VOLUME[k + 1] - VOLUME[k]) * (position - k);
}

/** How deep (mm) the given volume of water (mm³) stands in the vase. */
export function depthOf(volumeMm3: number): number {
  if (volumeMm3 <= 0) return 0;
  if (volumeMm3 >= VOLUME[VOLUME.length - 1]) return INNER_HEIGHT;
  let low = 0;
  let high = VOLUME.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (VOLUME[middle] <= volumeMm3) low = middle;
    else high = middle;
  }
  return (low + (volumeMm3 - VOLUME[low]) / (VOLUME[high] - VOLUME[low])) * STEP;
}

/** Everything the vase can hold, ml. */
export function capacityMl(): number {
  return VOLUME[VOLUME.length - 1] / 1000;
}

/** Height of the water surface above the table (mm) with `ml` of water in the vase. */
export function levelAt(ml: number): number {
  return BOTTOM + depthOf(ml * 1000);
}

/** What a careful student reads on the ruler with `ml` of water in the vase, mm (not rounded). */
export function readingAt(ml: number): number {
  return levelAt(ml) - RULER_ZERO;
}

/** The level after `portions` portions of exactly 40 ml (the ideal experiment, for the tests and the page texts). */
export function levelAboveTable(portions: number): number {
  return levelAt(portions * PORTION_ML);
}

export function trueReading(portions: number): number {
  return readingAt(portions * PORTION_ML);
}

/** Water in the cylinder after the jug ran at `rate` ml/s for `seconds`: never more than the cylinder holds. */
export function fillCylinder(ml: number, rate: number, seconds: number): number {
  return Math.min(CYLINDER_MAX_ML, Math.max(0, ml + rate * Math.max(seconds, 0)));
}

/** Whether the cylinder may be poured into the vase now: not empty, and the vase does not overflow. */
export function canTransfer(vaseMl: number, cylinderMl: number, transfers: number): boolean {
  return cylinderMl > 0.05 && transfers < MAX_PORTIONS && vaseMl + cylinderMl <= capacityMl() - VASE_SPARE_ML;
}

/** Outer radius of the glass (mm) at the height y above the table. */
export function outerRadius(yAboveTable: number): number {
  return innerRadius(yAboveTable - BOTTOM) + WALL;
}

/** The widest place of the glass, mm: the ruler stands just beyond it. */
export const OUTER_MAX = Math.max(...Array.from({ length: INNER_HEIGHT + 1 }, (_, y) => innerRadius(y))) + WALL;
