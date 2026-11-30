/* Checks that heavy loads cannot pass through the bench. Edit with spring contact rules. */
import { describe, expect, it } from "vitest";
import { RubberLoad, SpringLoad } from "./physics";
import { springMaxExtension, stepSpringToTable } from "./MechanicsSpring";

describe("spring table contact", () => {
  it.each(["spring", "rubber"] as const)("stops a heavily loaded %s at the table", (kind) => {
    const weights = 12;
    const model = kind === "spring" ? new SpringLoad(weights * .1, 10) : new RubberLoad(weights * .1, 10);
    let hit = false;
    for (let n = 0; n < 500 && !hit; n++) hit = stepSpringToTable(model, .01, weights);
    expect(hit).toBe(true);
    expect(model.state.position).toBeCloseTo(springMaxExtension(weights));
    expect(model.state.velocity).toBe(0);
    expect(.9 - .2 - model.state.position - .04 * weights).toBeGreaterThanOrEqual(-1e-10);
  });
});
