/* Checks separate weight attachments and masses. Edit with weights.ts; copy for another bench item. */
import { describe, expect, it } from "vitest";
import { attachWeight, attachedMass, detachWeight, weightCount } from "./weights";

const items = [{ id: "w1", kind: "weights", x: 0, z: 0 }, { id: "w2", kind: "weights", x: 0, z: 0 }, { id: "block", kind: "block", x: 0, z: 0 }];
describe("individual weights", () => {
  it("moves one weight between apparatus without duplicating its mass", () => {
    const first = attachWeight(items, [], "w1", "spring");
    const second = attachWeight(items, first, "w1", "leverLeft");
    expect(weightCount(items, second, "spring")).toBe(0);
    expect(attachedMass(items, second, "leverLeft")).toBeCloseTo(.1);
    expect(detachWeight(second, "w1")).toEqual([]);
  });
  it("counts only weights still present on the bench", () => {
    const links = attachWeight(items, attachWeight(items, [], "w1", "block"), "w2", "block");
    expect(attachedMass(items, links, "block")).toBeCloseTo(.2);
    expect(attachedMass(items.filter((item) => item.id !== "w1"), links, "block")).toBeCloseTo(.1);
    expect(attachWeight(items, links, "block", "spring")).toEqual(links);
  });
});
