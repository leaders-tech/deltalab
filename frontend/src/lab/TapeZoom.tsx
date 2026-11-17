/*
This file shows a magnified piece of the measuring tape next to the ball, so the student can read the length to 1 mm.
Edit this file when the look of the tape or the magnified range changes.
Copy this file as a starting point for another magnified instrument scale.
*/

import { useEffect, useRef, useState } from "react";
import { BOBS, HOOK, type BobId } from "./physics";

const VIEW_MM = 56; // height of the magnified window in millimetres
const HEIGHT = 300;

type Props = {
  stringLength: number;
  bob: BobId;
};

export function TapeZoom({ stringLength, bob }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [width, setWidth] = useState(320);

  // Redraw when the panel gets wider or narrower.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => setWidth(canvas.clientWidth || 320));
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ball = BOBS[bob];
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(HEIGHT * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const topMm = (stringLength + HOOK) * 1000;
    const diameterMm = ball.diameter * 1000;
    const centreMm = topMm + diameterMm / 2;
    // The window is centred on a whole centimetre near the ball, not on the ball itself,
    // so the middle of the window never gives the answer away.
    const windowCentre = Math.round(centreMm / 10) * 10 + 3;
    const fromMm = windowCentre - VIEW_MM / 2;
    const px = HEIGHT / VIEW_MM;
    const y = (mm: number) => (mm - fromMm) * px;

    ctx.clearRect(0, 0, width, HEIGHT);
    ctx.fillStyle = "#fbfbfd";
    ctx.fillRect(0, 0, width, HEIGHT);

    // Tape
    const tapeLeft = width / 2 - 70;
    const tapeRight = width / 2 + 4;
    ctx.fillStyle = "#f3d54e";
    ctx.fillRect(tapeLeft, 0, tapeRight - tapeLeft, HEIGHT);
    ctx.strokeStyle = "rgba(0,0,0,.18)";
    ctx.lineWidth = 1;
    ctx.strokeRect(tapeLeft + 0.5, -1, tapeRight - tapeLeft - 1, HEIGHT + 2);

    ctx.fillStyle = "#1d1d1f";
    ctx.font = "600 15px Inter, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (let mm = Math.floor(fromMm); mm <= fromMm + VIEW_MM + 1; mm += 1) {
      if (mm < 0) continue;
      const yy = Math.round(y(mm)) + 0.5;
      const length = mm % 10 === 0 ? 30 : mm % 5 === 0 ? 20 : 11;
      ctx.lineWidth = mm % 10 === 0 ? 1.6 : 1;
      ctx.beginPath();
      ctx.moveTo(tapeRight - length, yy);
      ctx.lineTo(tapeRight, yy);
      ctx.stroke();
      if (mm % 10 === 0) {
        ctx.fillText(String(mm / 10), tapeLeft + 8, yy);
      }
    }
    ctx.font = "500 11px Inter, system-ui, sans-serif";
    ctx.fillStyle = "rgba(29,29,31,.55)";
    ctx.fillText("см", tapeLeft + 8, 12);

    // String, hook and ball. The ball touches the tick marks so its edges can be compared with them.
    const r = (diameterMm / 2) * px;
    const cx = tapeRight + r - 3;
    ctx.strokeStyle = "#1d1d1f";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, y(stringLength * 1000));
    ctx.stroke();
    ctx.fillStyle = "#9aa0a8";
    ctx.fillRect(cx - 2, y(stringLength * 1000), 4, HOOK * 1000 * px);

    const gradient = ctx.createRadialGradient(cx - r * 0.35, y(centreMm) - r * 0.35, r * 0.1, cx, y(centreMm), r);
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.35, ball.color);
    gradient.addColorStop(1, "#4a4f57");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(cx, y(centreMm), r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,.45)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }, [stringLength, bob, width]);

  return (
    <canvas
      ref={canvasRef}
      className="tape-zoom"
      style={{ height: HEIGHT }}
      role="img"
      aria-label="Увеличенный участок рулетки рядом с шаром. Ноль рулетки — в точке подвеса."
    />
  );
}
