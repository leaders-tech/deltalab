/*
This file tests the numbered 3D ruler (ruler3d.ts): its zero is at the suspension point, it reaches the table,
and every centimetre has its number (report #26: the ruler had only marks).
Edit it when the ruler changes; copy a test here for another printed scale.
*/

import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { buildRuler, RULER } from "./ruler3d";

function fakeCanvasContext() {
  const labels: string[] = [];
  const context = {
    fillStyle: "",
    font: "",
    textAlign: "",
    textBaseline: "",
    fillRect: vi.fn(),
    fillText: (text: string) => labels.push(text),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as unknown as CanvasRenderingContext2D);
  return labels;
}

afterEach(() => vi.restoreAllMocks());

describe("3D ruler", () => {
  it("prints a number at every centimetre from the zero to the table", () => {
    const labels = fakeCanvasContext();
    buildRuler(0.9).dispose();
    const unique = new Set(labels);
    for (let cm = 0; cm <= 90; cm += 1) expect(unique.has(String(cm)), `${cm} cm`).toBe(true);
    expect(unique.has("91")).toBe(false);
  });

  it("has its zero at the suspension point and stands on the table", () => {
    fakeCanvasContext();
    const { group, dispose } = buildRuler(1.1);
    const box = new THREE.Box3().setFromObject(group);
    expect(box.min.y).toBeCloseTo(0, 6);
    expect(box.max.y).toBeCloseTo(1.1 + RULER.aboveZero, 6);
    const faces = group.children.filter((child) => child.userData.rulerFromMm !== undefined) as THREE.Mesh[];
    expect(faces).toHaveLength(Math.ceil(1100 / 250));
    // The first scale face starts `aboveZero` above the zero mark, the rest follow without gaps.
    const top = (mesh: THREE.Mesh) => {
      mesh.geometry.computeBoundingBox();
      return mesh.position.y + mesh.geometry.boundingBox!.max.y;
    };
    expect(top(faces[0])).toBeCloseTo(1.1 + RULER.aboveZero, 6);
    for (const face of faces.slice(1)) expect(top(face)).toBeCloseTo(1.1 - face.userData.rulerFromMm / 1000, 6);
    dispose();
  });
});
