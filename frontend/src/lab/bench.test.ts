/*
This file checks the geometry behind dragging equipment in 3D: sliding the clamp along the rod, staying on the table,
and that every piece has a place on the table that does not overlap another piece or the swing plane.
Edit this file when bench.ts or the places in equipment.ts change.
Copy this pattern to test the drag-and-drop geometry of another experiment.
*/

import * as THREE from "three";
import { clampToTable, rodHeightFromRay, tableDistance } from "./bench";
import { FOOT, PART_IDS, ROD_X, ROD_Z, STOPWATCH_SPOT, TABLE, isInstalled, itemOf, mountPose, trayPose } from "./equipment";
import { DEFAULT_SETUP } from "./state";

describe("sliding the clamp along the rod", () => {
  it("finds the height on the rod that is closest to the mouse ray", () => {
    // A level ray straight at the rod hits it at the ray height.
    expect(rodHeightFromRay(new THREE.Vector3(2, 0.8, ROD_Z), new THREE.Vector3(-1, 0, 0), 0, ROD_Z)).toBeCloseTo(0.8, 12);
    // A ray from above, aimed at the rod point at 0.5 m, gives 0.5 m.
    const eye = new THREE.Vector3(1.2, 1.4, 1.5);
    const aim = new THREE.Vector3(0, 0.5, ROD_Z);
    expect(rodHeightFromRay(eye, aim.clone().sub(eye), 0, ROD_Z)).toBeCloseTo(0.5, 10);
  });

  it("does not break on a ray along the rod", () => {
    expect(rodHeightFromRay(new THREE.Vector3(0, 2, ROD_Z), new THREE.Vector3(0, -1, 0), 0, ROD_Z)).toBe(2);
  });
});

describe("the table", () => {
  it("measures distances on the table top only", () => {
    expect(tableDistance(new THREE.Vector3(0, 5, 0), new THREE.Vector3(0.3, 0, 0.4))).toBeCloseTo(0.5, 12);
  });

  it("keeps sliding pieces on the table", () => {
    const p = clampToTable(new THREE.Vector3(9, 0, -9));
    expect(Math.abs(p.x)).toBeLessThan(TABLE.width / 2);
    expect(p.z).toBeGreaterThan(TABLE.centerZ - TABLE.depth / 2);
  });

  it("gives every piece its own place on the table, away from the swing plane", () => {
    const smallParts = PART_IDS.filter((id) => id !== "stand");
    for (const a of smallParts) {
      const pa = trayPose(a).position;
      expect(Math.abs(pa.x)).toBeLessThan(TABLE.width / 2);
      expect(pa.z).toBeGreaterThan(0.02); // in front of the plane z = 0 where the ball swings
      for (const b of smallParts) {
        if (a === b) continue;
        expect(tableDistance(pa, trayPose(b).position)).toBeGreaterThan(0.04);
      }
    }
    // The stand waits away from its mark, so it really has to be moved there.
    expect(tableDistance(trayPose("stand").position, mountPose("stand", DEFAULT_SETUP).position)).toBeGreaterThan(0.3);
    expect(tableDistance(trayPose("stopwatch").position, STOPWATCH_SPOT)).toBeGreaterThan(0.12);
  });
});

describe("mounted places", () => {
  it("hangs the ball at the end of the string and the clamp ring at the suspension point", () => {
    const setup = { ...DEFAULT_SETUP, stand: true, clamp: true, string: true, bob: "brass20" as const, clampHeight: 0.9, stringLength: 0.5 };
    const ball = mountPose("brass20", setup).position;
    expect(ball.y).toBeCloseTo(0.9 - (0.5 + 0.007 + 0.01), 12);
    expect(mountPose("string", setup).position.y).toBeCloseTo(0.9, 12);
    // The clamp follows a preview height while it slides.
    expect(mountPose("clamp", setup, 0.6).position.y).toBeGreaterThan(0.6);
    expect(isInstalled(setup, "brass20")).toBe(true);
    expect(isInstalled(setup, "steel30")).toBe(false);
    expect(itemOf("wood30")).toBe("bob");
  });

  it("stands the rod on its foot, and the foot stays behind the swinging ball", () => {
    expect(mountPose("stand", DEFAULT_SETUP).position.x).toBe(ROD_X);
    expect(Math.abs(ROD_X)).toBeLessThan(FOOT.width / 2);
    // The front edge of the foot is far enough behind the plane z = 0, so even a 3 cm ball never touches it.
    expect(ROD_Z - FOOT.back + FOOT.length).toBeLessThan(-0.05);
  });
});
