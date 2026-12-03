/*
This file tests the matchbox in 3D: seen from above, where the ruler edge crosses the box, the drawn box ends exactly
where matchbox.ts says (so what the student reads on the ruler is the true size), for the length, the width and the
height (the box on its side). It also checks that the box lies on the table, in its middle.
Edit this file when matchboxShape.ts changes. Copy a test pattern here when another topic gets 3D equipment.
*/

import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { DIMENSIONS, FACES, sizeAt } from "./matchbox";
import { buildBoxGeometry, placement } from "./matchboxShape";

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
