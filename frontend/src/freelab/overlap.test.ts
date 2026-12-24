/*
This file tests the heights at which one shape would be inside another (overlap.ts): exact numbers for shapes set by hand, and
for hundreds of random places and turns of every pair of shapes a check that does not know how the answer was found: the body
of all shifts lies under each of its tangent planes, so the highest shift is the lowest height at which such a plane crosses
the vertical line.
Edit this file when overlap.ts changes.
*/

import { beforeAll, describe, expect, it } from "vitest";
import { ball, beaker, block, cone, cylinder, incline, prism, pulleyStand, stand } from "../lab3d/catalog";
import type { LabBody } from "../lab3d/LabBody";
import { loadPhysics } from "../lab3d/physics";
import { crossing, posed, type Posed, reach } from "./overlap";

beforeAll(async () => {
  await loadPhysics();
});

const TOUCH = 1e-4;
const one = (body: LabBody, x = 0, y = 0, z = 0, yaw = 0): Posed => posed(body, x, y, z, yaw)[0];
const brick = () => block("wood", [60, 30, 40]);
const rod = () => cylinder("aluminium", 40, 80, true);

/** The lowest value of a convex function on [−1000, 1000] (golden section). */
function lowest(f: (x: number) => number): number {
  const k = (Math.sqrt(5) - 1) / 2;
  let [low, high] = [-1000, 1000];
  let [p, q] = [high - k * (high - low), low + k * (high - low)];
  let [fp, fq] = [f(p), f(q)];
  for (let i = 0; i < 55; i += 1) {
    if (fp < fq) {
      [high, q, fq] = [q, p, fp];
      p = high - k * (high - low);
      fp = f(p);
    } else {
      [low, p, fp] = [p, q, fq];
      q = low + k * (high - low);
      fq = f(q);
    }
  }
  return Math.min(fp, fq);
}

describe("shapes set by hand", () => {
  it("a brick over a brick: from its own height under the foot to its height over it", () => {
    const hit = crossing(one(brick(), 0.01, 0, 0.005, 0.3), one(brick()), TOUCH)!;
    expect(hit.from).toBeCloseTo(-0.03, 6);
    expect(hit.to).toBeCloseTo(0.03, 6);
  });

  it("touching side by side, or a hair into each other there, passes by; half a millimetre does not", () => {
    expect(crossing(one(brick(), 0.06), one(brick()), TOUCH)).toBeNull();
    expect(crossing(one(brick(), 0.05995), one(brick()), TOUCH)).toBeNull();
    expect(crossing(one(brick(), 0.0595), one(brick()), TOUCH)).not.toBeNull();
    expect(crossing(one(rod(), 0, 0, 0.04), one(rod()), TOUCH)).toBeNull();
  });

  it("round shapes: two crossed cylinders, a ball beside the top of a ball, a ball on a slope", () => {
    expect(crossing(one(rod(), 0, 0, 0, Math.PI / 2), one(rod()), TOUCH)!.to).toBeCloseTo(0.04, 6);
    // Centres 15 mm apart sideways, both balls 12.5 mm: √(25² − 15²) = 20 mm apart in height.
    expect(crossing(one(ball("steel", 25), 0.015), one(ball("steel", 25)), TOUCH)!.to).toBeCloseTo(0.02, 6);
    const wedge = incline({ angle: 30, length: 400, width: 120 });
    const centre = 0.2 * Math.tan(Math.PI / 6) + 0.0125 / Math.cos(Math.PI / 6);
    expect(crossing(one(ball("steel", 25)), one(wedge), TOUCH)!.to).toBeCloseTo(centre - 0.0125, 6);
  });

  it("a body reaches as far as its real shape, turned too", () => {
    const r = reach(rod(), Math.PI / 4);
    // Half the length and the radius, each at 45°.
    expect(r.x1).toBeCloseTo((0.04 + 0.02) * Math.SQRT1_2, 6);
    expect(r.y1).toBeCloseTo(0.04, 6);
    expect(reach(cone("wood", 40, 60), 1).y1).toBeCloseTo(0.06, 6);
  });
});

describe("random places and turns of every pair", () => {
  it("the heights are where the tangent planes say (0.01 mm), and what passes by has a gap", () => {
    let seed = 5;
    const random = (from: number, to: number): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return from + ((to - from) * seed) / 2147483648;
    };
    const bodies = [
      ball("steel", 60),
      brick(),
      rod(),
      cylinder("steel", 30, 60),
      cone("wood", 40, 60),
      prism("wood", 60, 40, 80),
      incline({ angle: 50, length: 100, width: 60 }),
      stand(200),
      pulleyStand(150),
      beaker(60, 80, 0),
    ];
    let over = 0;
    let past = 0;
    for (const a of bodies) {
      for (const b of bodies) {
        for (let k = 0; k < 8; k += 1) {
          const still = k === 0;
          const p = posed(a, still ? 0 : random(-0.05, 0.05), 0, still ? 0 : random(-0.05, 0.05), k < 3 ? 0 : random(0, 6));
          const q = posed(b, 0, 0, 0, k < 3 ? 0 : random(0, 6));
          const [first, second] = [p[Math.floor(random(0, p.length))], q[Math.floor(random(0, q.length))]];
          // How far the body of all shifts b − a reaches along (x, y, z).
          const local = ({ piece, m, at }: Posed, x: number, y: number, z: number): number => {
            const d: [number, number, number] = [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z];
            const f = piece.far(d, 0);
            return at[0] * x + at[1] * y + at[2] * z + f[0] * d[0] + f[1] * d[1] + f[2] * d[2];
          };
          const support = (x: number, y: number, z: number): number => local(second, x, y, z) + local(first, -x, -y, -z);
          const hit = crossing(first, second, TOUCH);
          if (!hit) {
            // Some direction along the table keeps them apart (or lets them in by no more than a touch).
            let least = Infinity;
            for (let i = 0; i < 3600; i += 1) least = Math.min(least, support(Math.cos((i * Math.PI) / 1800), 0, Math.sin((i * Math.PI) / 1800)));
            expect(least).toBeLessThan(2.5 * TOUCH);
            past += 1;
            continue;
          }
          over += 1;
          for (const way of [1, -1]) {
            // The lowest crossing of a tangent plane, its normal (u, way, v): it is a convex function of u and of v.
            const best = lowest((u) => lowest((v) => support(u, way, v)));
            const found = way > 0 ? hit.to : -hit.from;
            expect(found).toBeLessThan(best + 1e-6);
            expect(best - found).toBeLessThan(1e-5);
          }
        }
      }
    }
    expect(over).toBeGreaterThan(200);
    expect(past).toBeGreaterThan(80);
  });
});
