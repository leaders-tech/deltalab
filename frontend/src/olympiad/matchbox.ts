/*
This file is the physical truth of the olympiad topic § 2.1: an old, slightly crumpled matchbox and a ruler.
Each size of the box differs a little from place to place, so readings taken in different places differ.
The page never shows these numbers: the student reads them on the ruler. No random noise is added.
Edit this file when the box shape changes; update matchbox.test.ts too.
Copy this file as a starting point for the equipment of another olympiad topic.
*/

export type Dimension = "a" | "b" | "c";

export const DIMENSIONS: Dimension[] = ["a", "b", "c"];

/** Division value of the wooden ruler, mm. A reading is written to half of it. */
export const RULER_DIVISION = 1;
export const HALF_DIVISION = RULER_DIVISION / 2;

/**
One face of the box turned so that the measured size lies along the ruler.
At the place t (mm across the face, 0 ≤ t ≤ span) the box goes from near(t) to far(t) along the ruler (mm).
*/
export type Face = {
  dim: Dimension;
  span: number;
  near: (t: number) => number;
  far: (t: number) => number;
};

type Wave = [amplitude: number, periods: number, phase: number];

function waves(t: number, span: number, parts: Wave[]): number {
  let sum = 0;
  for (const [amplitude, periods, phase] of parts) {
    sum += amplitude * Math.sin((2 * Math.PI * periods * t) / span + phase);
  }
  return sum;
}

/** A soft dent of the cardboard: depth (mm) at the centre, fading over the width (mm). */
function dent(t: number, centre: number, width: number, depth: number): number {
  const x = (t - centre) / width;
  return depth * Math.exp(-x * x);
}

const LENGTH = 51.8;
const WIDTH = 36.4;
const HEIGHT = 15.3;

export const FACES: Record<Dimension, Face> = {
  // Length a: the top of the box, the ruler along the long side; t goes across the width.
  a: {
    dim: "a",
    span: WIDTH,
    near: (t) =>
      waves(t, WIDTH, [
        [0.25, 1.1, 0.4],
        [0.12, 2.6, 1.9],
      ]),
    far: (t) => LENGTH + waves(t, WIDTH, [[0.35, 0.9, 2.2]]) - dent(t, 0.68 * WIDTH, 4, 0.8),
  },
  // Width b: the top of the box turned by 90°, the ruler across the box; t goes along the length.
  b: {
    dim: "b",
    span: LENGTH,
    near: (t) =>
      waves(t, LENGTH, [
        [0.2, 1.3, 2.8],
        [0.1, 3.1, 0.7],
      ]),
    far: (t) => WIDTH + waves(t, LENGTH, [[0.3, 0.8, 0.9]]) + dent(t, 0.3 * LENGTH, 6, 0.45),
  },
  // Height c: the side of the box with the striking strip; t goes along the length. The middle is pressed in.
  c: {
    dim: "c",
    span: LENGTH,
    near: (t) => waves(t, LENGTH, [[0.15, 1.7, 1.2]]),
    far: (t) => HEIGHT + waves(t, LENGTH, [[0.25, 1.2, 3.6]]) - dent(t, 0.55 * LENGTH, 9, 0.9),
  },
};

/** Places where the ruler edge may cross the face: not on the rounded corners. */
export const EDGE_MARGIN = 1;

export function sizeAt(dim: Dimension, t: number): number {
  const face = FACES[dim];
  return face.far(t) - face.near(t);
}

function samples(dim: Dimension): number[] {
  const face = FACES[dim];
  const steps = 400;
  const from = EDGE_MARGIN;
  const to = face.span - EDGE_MARGIN;
  const result: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    result.push(sizeAt(dim, from + ((to - from) * i) / steps));
  }
  return result;
}

/** The true size of the box: the average over all places where it can be measured, mm. */
export function trueSize(dim: Dimension): number {
  const values = samples(dim);
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** The smallest and the largest size over all places, mm. */
export function sizeRange(dim: Dimension): { min: number; max: number } {
  const values = samples(dim);
  return { min: Math.min(...values), max: Math.max(...values) };
}

/** The true volume, found the same way the student finds it: the product of the average sizes, mm³. */
export function trueVolume(): number {
  return trueSize("a") * trueSize("b") * trueSize("c");
}
