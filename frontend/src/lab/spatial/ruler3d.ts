/*
This file builds the steel ruler of the v2 lab in 3D: millimetre, half-centimetre and centimetre marks with a number
at every centimetre, drawn on canvas textures. Its zero is at the suspension point and it reads downwards, so the
student reads the thread length right off it (the true length is never shown as a number anywhere else).
Edit this file when the look, the size or the position of the ruler changes.
Copy it as a starting point for another instrument with a printed scale.
*/

import * as THREE from "three";

export const RULER = {
  x: 0.045, // m, centre of the ruler; the ball hangs at x = 0, so the marked edge faces it
  z: -0.035,
  width: 0.024,
  thickness: 0.0015,
  aboveZero: 0.008, // blank steel above the zero mark, as on a real ruler
};

const PX_PER_MM = 8;
const CHUNK_MM = 250; // one texture per 25 cm keeps every texture small enough for any graphics card

/**
 * Draw marks and numbers for the millimetres fromMm..toMm of the ruler (0 is the zero mark, lastMm the last mark).
 * Marks a little outside the chunk are drawn too: the canvas cuts them, so neighbouring chunks join without a seam.
 */
function drawChunk(fromMm: number, toMm: number, topBlankMm: number, lastMm: number): HTMLCanvasElement {
  const width = Math.round(RULER.width * 1000 * PX_PER_MM);
  const height = Math.round((toMm - fromMm + topBlankMm) * PX_PER_MM);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.fillStyle = "#dfe2e5";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#1d1d1f";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  for (let mm = Math.max(0, fromMm - 4); mm <= Math.min(lastMm, toMm + 4); mm += 1) {
    const y = (mm - fromMm + topBlankMm) * PX_PER_MM;
    const cm = mm % 10 === 0;
    const half = mm % 5 === 0;
    const length = (cm ? 8 : half ? 5.5 : 3.2) * PX_PER_MM;
    ctx.fillRect(0, y - (cm ? 1.4 : 1), length, cm ? 2.8 : 2);
    if (cm) {
      const bold = mm % 100 === 0;
      ctx.font = `${bold ? 700 : 600} ${(bold ? 6 : 5) * PX_PER_MM}px Inter, system-ui, sans-serif`;
      ctx.fillText(String(mm / 10), length + 1.2 * PX_PER_MM, y);
    }
  }
  return canvas;
}

/** The ruler from the table (y = 0) up to just above the suspension point at `zeroHeight`. */
export function buildRuler(zeroHeight: number, anisotropy = 1): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const totalMm = Math.floor(zeroHeight * 1000); // marks from the zero down to the table
  const disposables: { dispose: () => void }[] = [];
  const steel = new THREE.MeshStandardMaterial({ color: 0xc9cdd0, metalness: 0.35, roughness: 0.45 });
  disposables.push(steel);
  const bodyHeight = zeroHeight + RULER.aboveZero;
  const body = new THREE.Mesh(new THREE.BoxGeometry(RULER.width, bodyHeight, RULER.thickness), steel);
  body.position.set(RULER.x, bodyHeight / 2, RULER.z);
  disposables.push(body.geometry);
  group.add(body);
  const front = RULER.z + RULER.thickness / 2 + 0.0002;
  for (let from = 0; from < totalMm; from += CHUNK_MM) {
    const to = Math.min(totalMm, from + CHUNK_MM);
    const blank = from === 0 ? RULER.aboveZero * 1000 : 0;
    const texture = new THREE.CanvasTexture(drawChunk(from, to, blank, totalMm));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = anisotropy;
    const material = new THREE.MeshStandardMaterial({ map: texture, metalness: 0.2, roughness: 0.55 });
    const heightM = (to - from) / 1000 + blank / 1000;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(RULER.width, heightM), material);
    // The chunk's top edge sits `blank` above the mark `from`.
    face.position.set(RULER.x, zeroHeight - from / 1000 + blank / 1000 - heightM / 2, front);
    face.userData.rulerFromMm = from;
    disposables.push(texture, material, face.geometry);
    group.add(face);
  }
  return { group, dispose: () => disposables.forEach((item) => item.dispose()) };
}
