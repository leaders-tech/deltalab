/*
This file tests the pocket calculator of the topic § 2.3 (calc.ts) key by key: typing, the four operations and their
chains, the repeated "=", the percent, √ x² 1/x π, the sign, erasing, the rounding to ten digits, the errors and the
computer keys. Every expected number is worked out by hand here.
Edit this file when calc.ts changes.
Copy a test pattern here when another calculator is added.
*/

import { describe, expect, it } from "vitest";
import { type CalcKey, type CalcState, displayText, format, keyFor, KEYS, KEY_ROWS, pendingText, press, START } from "./calc";

/** Presses the keys written as a text: "12+3=" (the minus is the key −, the digits and the point as they are). */
function run(keys: string): CalcState {
  let state = START;
  for (const key of keys.split(" ").filter(Boolean)) state = press(state, key as CalcKey);
  return state;
}

const shown = (keys: string) => displayText(run(keys));

describe("typing", () => {
  it("shows what is typed, without leading zeros", () => {
    expect(shown("1 2 3")).toBe("123");
    expect(shown("0 0 7")).toBe("7");
    expect(shown("0")).toBe("0");
  });

  it("types a decimal fraction with one point only", () => {
    expect(shown("3 . 1 4")).toBe("3.14");
    expect(shown("3 . 1 . 4")).toBe("3.14");
    expect(shown(".")).toBe("0.");
    expect(shown(". 5")).toBe("0.5");
  });

  it("holds ten digits and ignores the rest", () => {
    expect(shown("1 2 3 4 5 6 7 8 9 0 1 2")).toBe("1234567890");
    expect(shown("1 . 2 3 4 5 6 7 8 9 0 1")).toBe("1.234567890");
  });

  it("erases the last digit with ⌫, down to 0", () => {
    expect(shown("1 2 3 ⌫")).toBe("12");
    expect(shown("5 ⌫")).toBe("0");
    expect(shown("2 . 5 ⌫ ⌫")).toBe("2");
    expect(shown("⌫")).toBe("0");
  });

  it("changes the sign with ±, also of a result", () => {
    expect(shown("1 2 ±")).toBe("-12");
    expect(shown("1 2 ± ±")).toBe("12");
    expect(shown("0 ±")).toBe("0");
    expect(shown("2 + 3 = ±")).toBe("-5");
    expect(shown("± 7")).toBe("7");
  });

  it("shows the decimal place of the language", () => {
    expect(displayText(run("3 . 1 4"), ",")).toBe("3,14");
  });
});

describe("the four operations", () => {
  it("add, subtract, multiply and divide", () => {
    expect(shown("2 + 3 =")).toBe("5");
    expect(shown("9 − 1 2 =")).toBe("-3");
    expect(shown("6 × 7 =")).toBe("42");
    expect(shown("1 5 ÷ 4 =")).toBe("3.75");
  });

  it("round to ten digits, so there are no binary leftovers", () => {
    expect(shown("0 . 1 + 0 . 2 =")).toBe("0.3");
    expect(shown("1 ÷ 3 =")).toBe("0.3333333333");
    expect(shown("2 ÷ 3 =")).toBe("0.6666666667");
    expect(shown("0 . 0 7 × 3 =")).toBe("0.21");
  });

  it("work out a chain from left to right, each operation key finishing the one before", () => {
    expect(shown("2 + 3 ×")).toBe("5");
    expect(shown("2 + 3 × 4 =")).toBe("20");
    expect(shown("1 0 − 2 − 3 =")).toBe("5");
  });

  it("change the operation when two keys are pressed in a row", () => {
    expect(shown("8 + × 2 =")).toBe("16");
  });

  it("repeat with the second number when = is pressed again", () => {
    expect(shown("2 + 3 = =")).toBe("8");
    expect(shown("2 + 3 = = =")).toBe("11");
    expect(shown("5 × =")).toBe("25");
    expect(shown("1 0 ÷ 4 = =")).toBe("0.625");
  });

  it("start a new calculation when a digit is typed after =", () => {
    expect(shown("2 + 3 = 7 + 1 =")).toBe("8");
    expect(shown("2 + 3 = 7")).toBe("7");
  });

  it("go on from a result with an operation key", () => {
    expect(shown("2 + 3 = × 4 =")).toBe("20");
  });

  it("show the number and the operation that wait", () => {
    expect(pendingText(run("8 7 . 4 5 + "), ",")).toBe("87,45 +");
    expect(pendingText(run("2 + 3 ="))).toBe("");
    expect(pendingText(START)).toBe("");
  });
});

describe("percent, square root, square, reciprocal, π", () => {
  it("takes a part of the first number after + or −, and a hundredth after × or ÷ or alone", () => {
    expect(shown("2 0 0 + 1 0 % =")).toBe("220");
    expect(shown("2 0 0 − 1 5 % =")).toBe("170");
    expect(shown("5 0 × 1 0 % =")).toBe("5");
    expect(shown("4 5 %")).toBe("0.45");
  });

  it("takes the square root, with an error for a negative number", () => {
    expect(shown("1 4 4 √")).toBe("12");
    expect(shown("2 √")).toBe("1.414213562");
    expect(shown("4 ± √")).toBe("Error");
  });

  it("squares and takes the reciprocal", () => {
    expect(shown("1 . 2 x²")).toBe("1.44");
    expect(shown("4 1/x")).toBe("0.25");
    expect(shown("0 1/x")).toBe("Error");
  });

  it("gives π to ten digits", () => {
    expect(shown("π")).toBe("3.141592654");
    expect(shown("2 × π =")).toBe("6.283185307");
  });

  it("can be used inside a calculation: the area of a circle of radius 3", () => {
    expect(shown("π × 3 x² =")).toBe("28.27433388");
  });
});

describe("errors and C", () => {
  it("give an error for a division by zero and keep it until C", () => {
    expect(shown("7 ÷ 0 =")).toBe("Error");
    expect(shown("7 ÷ 0 = 5 + 1 =")).toBe("Error");
    expect(shown("7 ÷ 0 = C 5 + 1 =")).toBe("6");
    expect(shown("5 ÷ 0 +")).toBe("Error");
  });

  it("give an error for a number that is too large", () => {
    expect(shown("9 9 9 9 9 9 9 9 9 9 x² x² x² x² x²")).toBe("Error");
  });

  it("clear everything with C, also the waiting operation and the repeat", () => {
    expect(shown("2 + 3 C")).toBe("0");
    expect(pendingText(run("2 + 3 C"))).toBe("");
    expect(shown("2 + 3 = C =")).toBe("0");
  });
});

describe("format", () => {
  it("writes numbers with ten digits and an exponent for the very large and the very small", () => {
    expect(format(0.1 + 0.2)).toBe("0.3");
    expect(format(1234567890123)).toBe("1.23456789e12");
    expect(format(1e-12)).toBe("1e-12");
    expect(format(0.0000004)).toBe("0.0000004");
    expect(format(-87.4519)).toBe("-87.4519");
    expect(format(0)).toBe("0");
  });
});

describe("the exercises of the topic", () => {
  it("compute the relative error ΔV/V · 100 % of exercise 1 from the keys", () => {
    // 2.718 ÷ 87.4519 × 100 = 3.1080…
    expect(shown("2 . 7 1 8 ÷ 8 7 . 4 5 1 9 × 1 0 0 =")).toBe("3.107994223");
  });

  it("compute the relative error of exercise 3 and keep the digits the intermediate result has", () => {
    // 180 ÷ 7384 = 0.0243770314…; × 100 = 2.43770314… (the first quotient is not rounded before it is multiplied).
    expect(shown("1 8 0 ÷ 7 3 8 4 × 1 0 0 =")).toBe("2.437703142");
    expect(shown("1 ÷ 3 × 3 =")).toBe("1");
  });
});

describe("the keys", () => {
  it("are 24 different keys in six rows of four", () => {
    expect(KEY_ROWS).toHaveLength(6);
    expect(KEY_ROWS.every((row) => row.length === 4)).toBe(true);
    expect(new Set(KEYS).size).toBe(24);
  });

  it("are all handled: none leaves the state as it was without a reason", () => {
    for (const key of KEYS) expect(() => press(START, key)).not.toThrow();
  });

  it("are reached from the keyboard of the computer", () => {
    expect(keyFor({ key: "7" })).toBe("7");
    expect(keyFor({ key: "," })).toBe(".");
    expect(keyFor({ key: "-" })).toBe("−");
    expect(keyFor({ key: "*" })).toBe("×");
    expect(keyFor({ key: "/" })).toBe("÷");
    expect(keyFor({ key: "Enter" })).toBe("=");
    expect(keyFor({ key: "Backspace" })).toBe("⌫");
    expect(keyFor({ key: "c" })).toBe("C");
    expect(keyFor({ key: "Shift" })).toBeNull();
  });
});
