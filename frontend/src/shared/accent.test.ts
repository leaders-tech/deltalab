/*
This file checks the accent colour of the site (report #29): the dark red #770101 in both stylesheets, and no old blue
left in the styles, the downloaded report, or the 3D accent parts of the lab and the landing page.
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

const OLD_BLUE = [/#0071e3/i, /#0077ed/i, /#0066cc/i, /0x0071e3/i, /rgba\(0, 113, 227/, /rgba\(0, 102, 204/, /#b3d7ff/i, /--blue\b/];

describe("accent colour", () => {
  it("is the red #770101 on the app pages and on the landing page", () => {
    for (const css of [appCss, landingCss]) {
      expect(css).toContain("--accent: #770101;");
      expect(css).toContain("--link: #770101;");
    }
  });

  it("keeps white text on the accent button in the app top bar, which the dark link colour used to cover", () => {
    const start = appCss.indexOf(".topnav nav a.btn {");
    expect(start).toBeGreaterThanOrEqual(0);
    expect(appCss.slice(start, appCss.indexOf("}", start))).toContain("color: #fff");
  });

  it("leaves no old blue accent anywhere", () => {
    for (const text of [appCss, landingCss, langCss, landingJs, bench, equipment, report]) {
      for (const blue of OLD_BLUE) expect(text).not.toMatch(blue);
    }
  });
});
