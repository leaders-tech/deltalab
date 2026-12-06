/*
This file is the physical truth of the olympiad topic § 2.2: a glass vase of a curved shape, a jug, a measuring
cylinder the student fills from the jug and pours into the vase by tilting them with the arrow keys (portions of about
40 ml, as even as the student makes them), and a school ruler standing on the table next to the vase. The water level comes from the inner shape of the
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
/**
How a vessel in the hand is tilted (the arrow keys, #56): the tilt is a number from 0 (upright) to 1 (as far as it
turns). The arrow keys turn it by TILT_SPEED per second, with Shift by TILT_SPEED_FINE, and it stays where it was left.
*/
export const TILT_SPEED = 0.6;
export const TILT_SPEED_FINE = 0.15;
/** The jug starts to pour when its spout is over the opening of the cylinder; the more it is tilted, the stronger the stream. */
export const JUG_POUR_FROM = 0.66;
export const JUG_RATE_MAX = 14;
/** The cylinder pours into the vase at full tilt, ml/s; the less water is left in it, the further it must be turned. */
export const CYLINDER_RATE_MAX = 30;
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

/** The tilt after `seconds` of holding an arrow key: `direction` is +1 (more), -1 (less) or 0; `fine` is Shift. */
export function tiltStep(tilt: number, direction: number, seconds: number, fine: boolean): number {
  const speed = fine ? TILT_SPEED_FINE : TILT_SPEED;
  return Math.min(1, Math.max(0, tilt + Math.sign(direction) * speed * Math.max(seconds, 0)));
}

/** How fast water runs from the tilted jug, ml/s: nothing until the spout is over the cylinder, drops, then a stream. */
export function jugRate(tilt: number): number {
  if (tilt <= JUG_POUR_FROM) return 0;
  const s = Math.min(1, (tilt - JUG_POUR_FROM) / (1 - JUG_POUR_FROM));
  return JUG_RATE_MAX * s * s;
}

/** The tilt from which the cylinder with `ml` of water in it starts to pour. */
export function cylinderPourFrom(ml: number): number {
  return 0.45 + 0.4 * (1 - Math.min(Math.max(ml, 0), CYLINDER_MAX_ML) / CYLINDER_MAX_ML);
}

/** How fast water runs out of the tilted cylinder, ml/s. Fully tilted, it runs dry. */
export function cylinderRate(tilt: number, ml: number): number {
  if (ml <= 0) return 0;
  const from = cylinderPourFrom(ml);
  if (tilt <= from) return 0;
  return CYLINDER_RATE_MAX * Math.min(1, (tilt - from) / (1 - from)) ** 1.5;
}

/** The water in the vase and in the cylinder after the cylinder at `tilt` poured for `seconds`; the vase never overflows. */
export function pourCylinder(vaseMl: number, cylinderMl: number, tilt: number, seconds: number): { vase: number; cylinder: number } {
  const room = Math.max(0, capacityMl() - VASE_SPARE_ML - vaseMl);
  const moved = Math.min(cylinderMl, room, cylinderRate(tilt, cylinderMl) * Math.max(seconds, 0));
  return { vase: vaseMl + moved, cylinder: cylinderMl - moved };
}

/** Outer radius of the glass (mm) at the height y above the table. */
export function outerRadius(yAboveTable: number): number {
  return innerRadius(yAboveTable - BOTTOM) + WALL;
}

/** The widest place of the glass, mm: the ruler stands just beyond it. */
export const OUTER_MAX = Math.max(...Array.from({ length: INNER_HEIGHT + 1 }, (_, y) => innerRadius(y))) + WALL;
