/*
This file paints the pictures on the 3D equipment of the topic § 2.1: the wooden ruler with its millimetre scale (also
used by the ruler standing by the vase in § 2.2) and the sides of the matchbox (label, striking strips, ends). They are
drawn on 2D canvases, so no image files are needed.
Edit this file when the look of the ruler or the box changes.
Copy a function here when another olympiad topic needs a painted surface.
*/

import * as THREE from "three";
import { t } from "../shared/i18n";

/** The ruler: zero is RULER_START mm from its left end, the scale goes to RULER_LENGTH mm. */
export const RULER_START = 5;
export const RULER_LENGTH = 150;
export const RULER_END = 5;
export const RULER_WIDTH = 25; // mm
export const RULER_THICKNESS = 1.6; // mm

/** A repeatable random number generator: the same wood grain and dots every time. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function texture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const result = new THREE.CanvasTexture(canvas);
  result.colorSpace = THREE.SRGBColorSpace;
  result.anisotropy = 8;
  return result;
}

function canvasOf(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not available");
  return { canvas, ctx };
}

/**
The top of the ruler. The scale is at the top of the picture, the numbers below the strokes, as on a real school ruler.
`length` is the length of the scale, mm: 150 for the ruler of § 2.1, 200 for the ruler standing by the vase in § 2.2.
*/
export function rulerTexture(length = RULER_LENGTH): THREE.CanvasTexture {
  const px = 16; // pixels per millimetre
  const total = RULER_START + length + RULER_END;
  const { canvas, ctx } = canvasOf(total * px, RULER_WIDTH * px);
  const random = seeded(7);
  ctx.fillStyle = "#e7c78f";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Wood grain: long soft stripes.
  for (let i = 0; i < 60; i += 1) {
    const y = random() * canvas.height;
    ctx.strokeStyle = `rgba(150, 105, 45, ${0.05 + random() * 0.08})`;
    ctx.lineWidth = 1 + random() * 4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(canvas.width * 0.3, y + (random() - 0.5) * 30, canvas.width * 0.7, y + (random() - 0.5) * 30, canvas.width, y);
    ctx.stroke();
  }
  // The scale edge is the far edge of the ruler (the top of the picture): the strokes go down from it.
  ctx.fillStyle = "#24190c";
  for (let mm = 0; mm <= length; mm += 1) {
    const stroke = mm % 10 === 0 ? 5.5 : mm % 5 === 0 ? 4 : 2.6;
    const x = (RULER_START + mm) * px;
    const width = 0.16 * px;
    ctx.fillRect(x - width / 2, 0, width, stroke * px);
  }
  ctx.font = `600 ${3.2 * px}px Inter, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let cm = 0; cm * 10 <= length; cm += 1) {
    ctx.fillText(String(cm), (RULER_START + cm * 10) * px, 8.2 * px);
  }
  ctx.font = `500 ${2.6 * px}px Inter, system-ui, sans-serif`;
  ctx.fillStyle = "#5c4421";
  ctx.fillText(t("unit.cm"), (RULER_START + length - 4) * px, 16 * px);
  return texture(canvas);
}

const CARDBOARD = "#8c5d33";

/** The top of the box: a cardboard rim and a label with a match on it (no words, no brand). */
export function labelTexture(lengthMm: number, widthMm: number): THREE.CanvasTexture {
  const px = 12;
  const { canvas, ctx } = canvasOf(lengthMm * px, widthMm * px);
  ctx.fillStyle = CARDBOARD;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const inset = 3 * px;
  ctx.fillStyle = "#8f1d1d";
  ctx.fillRect(inset, inset, canvas.width - 2 * inset, canvas.height - 2 * inset);
  ctx.strokeStyle = "#f3e3c3";
  ctx.lineWidth = 0.5 * px;
  ctx.strokeRect(inset + 1.5 * px, inset + 1.5 * px, canvas.width - 2 * inset - 3 * px, canvas.height - 2 * inset - 3 * px);
  // A match lying across the label.
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.35);
  ctx.fillStyle = "#e9c98d";
  ctx.fillRect(-14 * px, -0.9 * px, 24 * px, 1.8 * px);
  ctx.fillStyle = "#3b1d12";
  ctx.beginPath();
  ctx.ellipse(11 * px, 0, 2.4 * px, 1.6 * px, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f2a531";
  ctx.beginPath();
  ctx.moveTo(13 * px, -1.4 * px);
  ctx.quadraticCurveTo(19 * px, -1 * px, 17 * px, 0);
  ctx.quadraticCurveTo(19 * px, 1 * px, 13 * px, 1.4 * px);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  return texture(canvas);
}

/** The bottom of the box: plain cardboard with a printed frame. */
export function bottomTexture(lengthMm: number, widthMm: number): THREE.CanvasTexture {
  const px = 8;
  const { canvas, ctx } = canvasOf(lengthMm * px, widthMm * px);
  ctx.fillStyle = CARDBOARD;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "rgba(90, 50, 20, 0.35)";
  ctx.lineWidth = 0.4 * px;
  ctx.strokeRect(4 * px, 4 * px, canvas.width - 8 * px, canvas.height - 8 * px);
  return texture(canvas);
}

/** A long side of the box: the dark striking strip with a thin cardboard rim. */
export function stripTexture(lengthMm: number, heightMm: number): THREE.CanvasTexture {
  const px = 12;
  const { canvas, ctx } = canvasOf(lengthMm * px, heightMm * px);
  ctx.fillStyle = CARDBOARD;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const rim = 1.6 * px;
  ctx.fillStyle = "#4f3426";
  ctx.fillRect(rim, rim, canvas.width - 2 * rim, canvas.height - 2 * rim);
  const random = seeded(11);
  for (let i = 0; i < 2500; i += 1) {
    ctx.fillStyle = random() > 0.5 ? "rgba(255, 230, 200, 0.10)" : "rgba(0, 0, 0, 0.18)";
    ctx.fillRect(rim + random() * (canvas.width - 2 * rim), rim + random() * (canvas.height - 2 * rim), 2, 2);
  }
  return texture(canvas);
}

/** An end of the box: the sleeve around the end of the inner tray. */
export function endTexture(widthMm: number, heightMm: number): THREE.CanvasTexture {
  const px = 12;
  const { canvas, ctx } = canvasOf(widthMm * px, heightMm * px);
  ctx.fillStyle = CARDBOARD;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const wall = 0.8 * px;
  ctx.fillStyle = "#d9bb8c";
  ctx.fillRect(wall, wall, canvas.width - 2 * wall, canvas.height - 2 * wall);
  ctx.strokeStyle = "rgba(80, 45, 15, 0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(wall, wall, canvas.width - 2 * wall, canvas.height - 2 * wall);
  return texture(canvas);
}
