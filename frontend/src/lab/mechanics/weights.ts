/* Links individual 100 g weights to apparatus. Edit with attachment rules; copy for another bench item. */
import type { BenchItem } from "./MechanicsBench";

export type WeightTarget = "spring" | "leverLeft" | "leverRight" | "pulleyLoad" | "pulleyCounter" | "block" | "scale" | "cart";
export type WeightLink = { itemId: string; target: WeightTarget };
export const WEIGHT_MASS = 0.1;

/** Move a weight to one apparatus, replacing any previous attachment. */
export function attachWeight(items: BenchItem[], links: WeightLink[], itemId: string, target: WeightTarget): WeightLink[] {
  if (!items.some((item) => item.id === itemId && item.kind === "weights")) return links;
  return [...links.filter((link) => link.itemId !== itemId), { itemId, target }];
}

export function detachWeight(links: WeightLink[], itemId: string): WeightLink[] {
  return links.filter((link) => link.itemId !== itemId);
}

/** Count only extant weight objects, ignoring stale saved links and duplicates. */
export function weightCount(items: BenchItem[], links: WeightLink[], target: WeightTarget): number {
  const ids = new Set(items.filter((item) => item.kind === "weights").map((item) => item.id));
  const attached = new Map<string, WeightTarget>();
  for (const link of links) if (ids.has(link.itemId)) attached.set(link.itemId, link.target);
  return [...attached.values()].filter((value) => value === target).length;
}
export function attachedMass(items: BenchItem[], links: WeightLink[], target: WeightTarget): number {
  return weightCount(items, links, target) * WEIGHT_MASS;
}
