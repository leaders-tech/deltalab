/*
This file checks the interface palette in the shared tokens, that both pages take them from there, old accent regressions,
the contrast of the text on buttons and the background behind the 3D experiment.
Edit this file when the accent colour changes.
*/

import { describe, expect, it } from "vitest";
// "?raw" gives the file as text (a Vite feature).
import appCss from "../app.css?raw";
import landingCss from "../landing/landing.css?raw";
import landingJs from "../landing/main.js?raw";
import bench from "../lab/bench.ts?raw";
import equipment from "../lab/equipment.ts?raw";
import report from "../lab/report.tsx?raw";
import langCss from "./langSelect.css?raw";
import tokens from "./tokens.css?raw";
import ui from "./ui.css?raw";

const OLD_RED = [/#770101/i, /#8c0a0a/i, /0x770101/i, /rgba\(119, 1, 1/];
const OLD_BLUE = [/#0071e3/i, /#0077ed/i, /#0066cc/i, /0x0071e3/i, /rgba\(0, 113, 227/, /rgba\(0, 102, 204/, /#b3d7ff/i, /--blue\b/];

describe("accent colour", () => {
  it("uses the Sky and Gold palette, written once for the app and the landing page", () => {
    for (const token of ["--paper: #ffffff;", "--canvas: #eff8fb;", "--ink: #0d2633;", "--accent: #0091b3;", "--accent-ink: #ffffff;", "--gold: #c99700;"]) {
      expect(tokens).toContain(token);
    }
    expect(ui).toContain('@import "./tokens.css";');
    expect(appCss).toContain('@import "./shared/ui.css";');
    expect(landingCss).toContain('@import "../shared/ui.css";');
    // A colour token written again in a page would let the two looks drift apart, as --line and --bad did.
    for (const css of [appCss, landingCss, langCss]) expect(css).not.toMatch(/--(ink|gray|hair|line|bad|accent|btn|paper|soft):/);
  });

  it("puts white button text on a colour dark enough to read (owner's choice, 23.12)", () => {
    const hex = /--btn: #([0-9a-f]{6});/i.exec(tokens)![1];
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    expect(1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05)).toBeGreaterThan(4.5);
    expect(ui.slice(ui.indexOf(".btn,\n.pill {"))).toMatch(/^[^}]*background: var\(--btn\);/);
  });

  it("leaves no black where the accent belongs", () => {
    expect(bench).toContain("const ACCENT = 0x0091b3");
    expect(equipment).toContain("accent: new THREE.MeshStandardMaterial({ color: 0x0091b3");
    for (const text of [langCss, report]) expect(text).not.toMatch(/#000000/);
  });

  it("keeps the accent foreground on the app top-bar button when link styles apply", () => {
    const start = appCss.indexOf(".topnav nav a.btn {");
    expect(start).toBeGreaterThanOrEqual(0);
    expect(appCss.slice(start, appCss.indexOf("}", start))).toContain("color: var(--accent-ink);");
  });

  it("leaves no old blue or red accent anywhere", () => {
    for (const text of [tokens, ui, appCss, landingCss, langCss, landingJs, bench, equipment, report]) {
      for (const old of [...OLD_BLUE, ...OLD_RED]) expect(text).not.toMatch(old);
    }
  });

  it("puts a calm grey-blue, not yellow, behind the 3D experiment", () => {
    const start = appCss.indexOf(".stage3d {");
    expect(appCss.slice(start, appCss.indexOf("}", start))).toContain("background: var(--lab-bg);");
    const hex = /--lab-bg: #([0-9a-f]{6});/i.exec(tokens)![1];
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    expect(b).toBeGreaterThan(r); // blue, not yellow
    expect(b).toBeGreaterThanOrEqual(g);
    expect(b - r).toBeLessThanOrEqual(16); // only a little colour: grey-blue
    expect(r).toBeGreaterThan(200); // light, the equipment stays easy to see
  });
});
