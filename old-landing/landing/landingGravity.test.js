/*
This file tests that the landing demo does not print a ready g (#51): g is found from the length and the period that
the swing really has, g = 4 pi^2 l / T^2. At a small angle it is about 9.81; at a big angle it is lower, as the physics says.
Edit this file when the demo readouts or the model in landingPhysics.js change.
Copy a test pattern here when another demo number must come from the model, not from a constant.
*/

import { describe, expect, it } from 'vitest';
import { Pendulum, gFromPeriod, period as exactPeriod, smallAnglePeriod } from './landingPhysics.js';
import main from './main.js?raw';

const RAD = Math.PI / 180;

// The same way the page measures the period: the time between two crossings of the lowest point in the same direction.
function measuredPeriod(length, degrees, damping = 0.12) {
  const model = new Pendulum({ length, amplitude: degrees * RAD, damping });
  const dt = 1 / 240;
  let last = null;
  for (let i = 0; i < 240 * 30; i += 1) {
    const theta = model.theta;
    const time = model.time;
    model.step(dt);
    if (theta > 0 && model.theta <= 0 && model.omega < 0) {
      const crossing = time + (dt * theta) / (theta - model.theta);
      if (last !== null) return crossing - last;
      last = crossing;
    }
  }
  throw new Error('no full period');
}

describe('g found from the measured period (#51)', () => {
  it('is 4 pi^2 l / T^2', () => {
    expect(gFromPeriod(1, 2)).toBeCloseTo(Math.PI * Math.PI, 12);
    expect(gFromPeriod(0.8, smallAnglePeriod(0.8))).toBeCloseTo(9.81, 10);
  });

  it('rejects a length or a period that is not positive', () => {
    expect(() => gFromPeriod(0, 1)).toThrow();
    expect(() => gFromPeriod(1, 0)).toThrow();
  });

  it('gives about 9.81 for the swing of a small angle, at any length', () => {
    for (const length of [0.4, 0.8, 1.2]) {
      expect(gFromPeriod(length, measuredPeriod(length, 2))).toBeCloseTo(9.81, 1);
    }
  });

  it('gives a lower g for a big angle, as the period gets longer (no constant 9.81)', () => {
    for (const degrees of [20, 50]) {
      // Without damping the amplitude stays the same, so the exact period of that amplitude can be compared.
      const found = gFromPeriod(0.8, measuredPeriod(0.8, degrees, 0));
      const expected = 9.81 * (smallAnglePeriod(0.8) / exactPeriod(0.8, degrees * RAD)) ** 2;
      expect(found).toBeCloseTo(expected, 1);
      expect(found).toBeLessThan(9.81);
    }
  });

  it('prints the found g on the page, and no longer the fixed number', () => {
    expect(main).toContain("gFromPeriod(model.length, period)");
    expect(main).not.toContain("ru(9.81)");
  });
});
