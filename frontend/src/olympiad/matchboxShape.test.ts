/*
This file tests the matchbox in 3D: seen from above, where the ruler edge crosses the box, the drawn box ends exactly
where matchbox.ts says (so what the student reads on the ruler is the true size), for the length, the width and the
height (the box on its side). It also checks that the box lies on the table, in its middle, and that the ruler laid on
the crumpled box touches it without going into it (#40).
Edit this file when matchboxShape.ts changes. Copy a test pattern here when another topic gets 3D equipment.
*/

import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { DIMENSIONS, FACES, sizeAt } from "./matchbox";
import { boxPoints, buildBoxGeometry, placement, restHeight, restOn } from "./matchboxShape";

const geometry = buildBoxGeometry();

/** The box seen from straight above along the line z: its leftmost and rightmost points, in metres. */
function edgesAlong(mesh: THREE.Mesh, z: number): { left: number; right: number } {
  const raycaster = new THREE.Raycaster();
  const hits = (x: number) => {
    raycaster.set(new THREE.Vector3(x, 0.2, z), new THREE.Vector3(0, -1, 0));
    return raycaster.intersectObject(mesh, false).length > 0;
  };
  // Walk in 0.5 mm steps from the outside to the box, then halve the step until it is 1 µm.
  const edge = (from: number, step: number) => {
    let outside = from;
    while (!hits(outside + step)) outside += step;
    let inside = outside + step;
    while (Math.abs(inside - outside) > 1e-6) {
      const middle = (inside + outside) / 2;
      if (hits(middle)) inside = middle;
      else outside = middle;
    }
    return inside;
  };
  return { left: edge(-0.04, 0.0005), right: edge(0.04, -0.0005) };
}

describe("matchbox in 3D", () => {
  for (const dim of DIMENSIONS) {
    it(`${dim}: the drawn box ends where the model says, all across the box`, () => {
      const p = placement(dim, geometry);
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(p.matrix);
      mesh.updateMatrixWorld(true);
      const face = FACES[dim];
      for (const across of [3, face.span * 0.3, face.span * 0.5, face.span * 0.8]) {
        const { left, right } = edgesAlong(mesh, p.worldZ(across));
        // 0.1 mm: far below the half division of the ruler.
        expect(Math.abs(left - p.worldX(face.near(across))) * 1000, `left at ${across}`).toBeLessThan(0.1);
        expect(Math.abs(right - p.worldX(face.far(across))) * 1000, `right at ${across}`).toBeLessThan(0.1);
        expect(Math.abs((right - left) * 1000 - sizeAt(dim, across))).toBeLessThan(0.15);
      }
    });
  }

  it("lies on the table in its middle, the measured size along the ruler (x)", () => {
    for (const dim of DIMENSIONS) {
      const p = placement(dim, geometry);
      expect(p.bounds.min.y).toBeCloseTo(0, 9);
      expect((p.bounds.min.x + p.bounds.max.x) / 2).toBeCloseTo(0, 9);
      expect((p.bounds.min.z + p.bounds.max.z) / 2).toBeCloseTo(0, 9);
      expect((p.bounds.max.x - p.bounds.min.x) * 1000).toBeGreaterThan(sizeAt(dim, FACES[dim].span / 2) - 1.5);
      expect(p.acrossAt(p.worldZ(12.3))).toBeCloseTo(12.3, 9);
    }
    // For the height the box lies on its side: it is as high as the box is wide.
    expect(placement("c", geometry).bounds.max.y * 1000).toBeGreaterThan(35);
    expect(placement("a", geometry).bounds.max.y * 1000).toBeLessThan(17);
  });
});

describe("the ruler on the crumpled box (#40)", () => {
  const mm = 0.001;
  for (const dim of DIMENSIONS) {
    it(`${dim}: touches the box like a tangent and never goes into it`, () => {
      const p = placement(dim, geometry);
      const points = boxPoints(geometry, p);
      const face = FACES[dim];
      for (const across of [1, face.span * 0.25, face.span * 0.5, face.span * 0.75, face.span - 1]) {
        for (const zero of [-6, 0, 3]) {
          const x = p.worldX(zero);
          const z = p.worldZ(across);
          const area = { minX: x - 5 * mm, maxX: x + 155 * mm, minZ: z, maxZ: z + 25 * mm };
          const rest = restOn(points, area)!;
          expect(rest, `${across} ${zero}`).not.toBeNull();
          let gap = Infinity;
          for (let i = 0; i < points.length; i += 3) {
            if (points[i] < area.minX || points[i] > area.maxX || points[i + 2] < area.minZ || points[i + 2] > area.maxZ) continue;
            const under = restHeight(rest, points[i], points[i + 2]) - points[i + 1];
            expect(under, `a point of the box above the ruler at ${across} ${zero}`).toBeGreaterThan(-1e-9);
            gap = Math.min(gap, under);
          }
          expect(gap * 1000, `the ruler hangs over the box at ${across} ${zero}`).toBeLessThan(0.001);
          expect(Math.abs(rest.slopeX)).toBeLessThanOrEqual(0.15);
          expect(Math.abs(rest.slopeZ)).toBeLessThanOrEqual(0.15);
        }
      }
    });
  }

  it("lies lower than the highest point of the box where the box under it is pressed in", () => {
    // The box on its side for the height: its top goes up and down along the length, so a flat ruler at the highest
    // point of the whole box would hang in the air over most places (report #40).
    const p = placement("c", geometry);
    const points = boxPoints(geometry, p);
    let lower = 0;
    for (let across = 2; across < FACES.c.span - 2; across += 2) {
      const x = p.worldX(0);
      const z = p.worldZ(across);
      const rest = restOn(points, { minX: x - 5 * mm, maxX: x + 155 * mm, minZ: z, maxZ: z + 25 * mm })!;
      if (restHeight(rest, x, z) < p.bounds.max.y - 0.2 * mm) lower += 1;
    }
    expect(lower).toBeGreaterThan(3);
  });

  it("is not found where no part of the box is under it", () => {
    const p = placement("a", geometry);
    expect(restOn(boxPoints(geometry, p), { minX: 0.5, maxX: 0.6, minZ: 0.5, maxZ: 0.6 })).toBeNull();
  });
});
