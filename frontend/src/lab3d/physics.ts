/*
This file loads the rigid body engine of the 3D lab tables (Rapier, a WebAssembly physics library) and keeps the
constants of the real world they share: gravity, the density of water and of air, the surface tension, how much a step lasts.
The engine (about 1.7 MB) is downloaded only when a lab table is opened: every table waits for loadPhysics() before it is
built (the Stage components do it), the tests await it too. Until then RAPIER throws if anything touches it.
Edit this file when the physics library or the common constants change.
Copy nothing from here: a new kind of object is a LabBody (LabBody.ts), a new table extends Bench (Bench.ts).
*/

import type * as Engine from "@dimforge/rapier3d-compat";

export type { Engine };

let engine: typeof Engine | null = null;

/** The engine itself (RAPIER.World, RAPIER.ColliderDesc, ...), once loadPhysics() has finished. */
export const RAPIER = new Proxy({} as typeof Engine, {
  get(_, key) {
    if (!engine) throw new Error("The physics engine is not loaded: await loadPhysics() first");
    return engine[key as keyof typeof Engine];
  },
});

/** Gravity, m/s². */
export const G = 9.81;
/** Water at room temperature: density kg/m³, surface tension N/m, the capillary length √(σ/ρg) m. */
export const WATER = { density: 998, tension: 0.072, capillary: Math.sqrt(0.072 / (998 * 9.81)) };
/** Air at room temperature (20 °C, 1 atm): density kg/m³. */
export const AIR = { density: 1.204 };
/** The physics runs with this fixed step, seconds: small enough for thin glass walls and a pencil of 7 mm. */
export const STEP = 1 / 240;

let ready: Promise<void> | null = null;
let loaded = false;

/** Loads the engine once; resolves when it can be used. */
export function loadPhysics(): Promise<void> {
  if (!ready) {
    ready = import("@dimforge/rapier3d-compat").then(async (module) => {
      await module.default.init();
      engine = module.default as unknown as typeof Engine;
      loaded = true;
    });
  }
  return ready;
}

/** Whether the engine is loaded (a table is built only then). */
export function physicsLoaded(): boolean {
  return loaded;
}
