/*
This file checks the assembly rules of the pendulum setup: the order of equipment, the clamp height, and what hangs on what,
and when the foreword of the lab opens by itself (#48).
These rules are used both by the buttons in the equipment list and by dragging equipment in 3D.
Edit this file when state.ts assembly rules change.
Copy this pattern when another experiment gets its own assembly rules.
*/

import { describe, expect, it } from "vitest";
import { BOBS, CLAMP_MAX, CLAMP_MIN, maxStringLength } from "./physics";
import { DEFAULT_SETUP, defaultState, fitString, hangingOn, normalizeState, placeItem, removeItem, roundClampHeight, type PlaceOptions, type Setup, type SetupItemId } from "./state";

const full: Setup = { ...DEFAULT_SETUP, stand: true, clamp: true, string: true, bob: "steel30", tape: true, protractor: true, stopwatch: true };

function placed(setup: Setup, item: SetupItemId, options?: PlaceOptions): Setup {
  const result = placeItem(setup, item, options);
  if ("error" in result) throw new Error(result.error);
  return result.setup;
}

describe("placing equipment", () => {
  it("keeps the order stand → clamp → string → ball", () => {
    expect(placeItem(DEFAULT_SETUP, "clamp")).toEqual({ error: "Сначала поставьте штатив." });
    const stand = placed(DEFAULT_SETUP, "stand");
    expect(placeItem(stand, "string")).toHaveProperty("error");
    const clamp = placed(stand, "clamp");
    expect(placeItem(clamp, "bob", { bob: "brass20" })).toHaveProperty("error");
    const string = placed(clamp, "string");
    expect(placed(string, "bob", { bob: "brass20" }).bob).toBe("brass20");
  });

  it("hangs the steel ball when no ball is named, and swaps a hanging ball", () => {
    const ready = { ...DEFAULT_SETUP, stand: true, clamp: true, string: true };
    expect(placed(ready, "bob").bob).toBe("steel30");
    expect(placed({ ...ready, bob: "steel30" }, "bob", { bob: "wood30" }).bob).toBe("wood30");
  });

  it("needs the clamp for the tape and the protractor, but not for the stopwatch", () => {
    expect(placeItem(DEFAULT_SETUP, "tape")).toHaveProperty("error");
    expect(placeItem(DEFAULT_SETUP, "protractor")).toHaveProperty("error");
    expect(placed(DEFAULT_SETUP, "stopwatch").stopwatch).toBe(true);
  });

  it("puts the clamp at the height where it was dropped, in whole centimetres inside the rod limits", () => {
    const stand = placed(DEFAULT_SETUP, "stand");
    expect(placed(stand, "clamp", { clampHeight: 0.7349 }).clampHeight).toBe(0.73);
    expect(placed(stand, "clamp", { clampHeight: 5 }).clampHeight).toBe(CLAMP_MAX);
    expect(placed(stand, "clamp", { clampHeight: 0 }).clampHeight).toBe(CLAMP_MIN);
    expect(placed(stand, "clamp").clampHeight).toBe(DEFAULT_SETUP.clampHeight);
  });

  it("moves a fixed clamp and shortens the string so the ball never touches the table", () => {
    const long = { ...full, stringLength: 0.9 };
    const lowered = placed(long, "clamp", { clampHeight: 0.6 });
    expect(lowered.clampHeight).toBe(0.6);
    expect(lowered.stringLength).toBeCloseTo(maxStringLength(0.6, BOBS.steel30), 12);
    expect(lowered.bob).toBe("steel30");
  });
});

describe("taking equipment off", () => {
  it("knows what hangs on what", () => {
    expect(hangingOn(full, "stand")).toEqual(["clamp"]);
    expect(hangingOn(full, "clamp")).toEqual(["string", "tape", "protractor"]);
    expect(hangingOn(full, "string")).toEqual(["bob"]);
    expect(hangingOn({ ...full, bob: null }, "string")).toEqual([]);
    expect(hangingOn(full, "stopwatch")).toEqual([]);
  });

  it("removes everything that hangs on a removed item", () => {
    const noClamp = removeItem(full, "clamp");
    expect(noClamp).toMatchObject({ stand: true, clamp: false, string: false, bob: null, tape: false, protractor: false, stopwatch: true });
  });

  it("rounds clamp heights like the slider", () => {
    expect(roundClampHeight(1.004)).toBe(1);
    expect(roundClampHeight(0.995)).toBe(1);
  });

  it("leaves a string that already fits unchanged", () => {
    const setup = { ...full, stringLength: 0.5 };
    expect(fitString(setup)).toBe(setup);
  });
});

describe("the foreword (#48)", () => {
  it("opens by itself in a new project until it is read", () => {
    expect(defaultState().intro).toBe(false);
    expect(normalizeState({}).intro).toBe(false);
    expect(normalizeState({ intro: true }).intro).toBe(true);
    expect(normalizeState({ intro: "yes" }).intro).toBe(false);
  });

  it("does not open by itself in a project that was started before the foreword existed", () => {
    expect(normalizeState({ setup: { stand: true } }).intro).toBe(true);
    const measured = normalizeState({ measurements: [{ id: "a", L_cm: 60, N: 10, t: 15.5, angle: 5, bob: "steel30", at: "" }] });
    expect(measured.intro).toBe(true);
    // Once the flag is saved, it decides.
    expect(normalizeState({ setup: { stand: true }, intro: false }).intro).toBe(false);
  });
});
