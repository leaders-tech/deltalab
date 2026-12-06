/*
This file is the brain of the pocket calculator of the topic § 2.3: what happens when a key is pressed. It works like a
real school calculator: digits are typed into the display (up to ten), + − × ÷ wait for the second number and a second
operation key works out the first one (2 + 3 × shows 5), "=" gives the result and pressing it again repeats the last
operation (2 + 3 = = gives 8), % takes a part of the first number, √ x² 1/x and π work at once, ± changes the sign, ⌫ erases
the last digit and C clears everything. The result is rounded to ten digits as the display shows them, so 0,1 + 0,2 is
0,3 and not 0,30000000000000004. A division by zero or a number that is too large gives an error until C is pressed.
Numbers inside are written with a point; the display shows the comma or the point of the language (DECIMAL).
Edit this file when the keys or the way the calculator counts change; update calc.test.ts too.
Copy this file as a starting point for another calculator (a scientific one, a financial one).
*/

export type Operation = "+" | "−" | "×" | "÷";
export type CalcKey = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "." | "±" | Operation | "=" | "C" | "⌫" | "%" | "√" | "x²" | "1/x" | "π";

/** The keys of the calculator row by row, top to bottom. */
export const KEY_ROWS: CalcKey[][] = [
  ["√", "x²", "1/x", "π"],
  ["C", "⌫", "%", "÷"],
  ["7", "8", "9", "×"],
  ["4", "5", "6", "−"],
  ["1", "2", "3", "+"],
  ["±", "0", ".", "="],
];

export const KEYS: CalcKey[] = KEY_ROWS.flat();

/** The most digits the display holds. */
export const DIGITS = 10;

export type CalcState = {
  /** The number on the display: the text of what is typed, or the number of a result. */
  shown: string;
  /** The result on the display with all its digits (the display rounds it to ten, the calculator inside keeps it); null while typing. */
  exact: number | null;
  /** Is the display being typed (the next digit continues it) or is it a result (the next digit starts a new number)? */
  typing: boolean;
  /** The first number and the operation waiting for the second one. */
  first: number | null;
  operation: Operation | null;
  /** The last operation and its second number, for the repeated "=". */
  again: { operation: Operation; operand: number } | null;
  error: boolean;
};

export const START: CalcState = { shown: "0", exact: null, typing: false, first: null, operation: null, again: null, error: false };

/** The number of a text (a point for the decimal place). */
export function valueOf(state: CalcState): number {
  return !state.typing && state.exact !== null ? state.exact : Number(state.shown);
}

/** A result as the display writes it: ten digits, no trailing zeros, an exponent when it is too large or too small. */
export function format(x: number): string {
  if (!Number.isFinite(x)) return "0";
  if (x === 0) return "0";
  const rounded = Number(x.toPrecision(DIGITS));
  const size = Math.abs(rounded);
  if (size >= 1e10 || size < 1e-9) {
    const [mantissa, exponent] = rounded.toExponential(DIGITS - 1).split("e");
    const clean = mantissa.includes(".") ? mantissa.replace(/\.?0+$/, "") : mantissa;
    return `${clean}e${Number(exponent)}`;
  }
  // Written out with all its digits, not in exponent form (JS would use it for 1e-7).
  const text = size < 1e-6 ? rounded.toFixed(15).replace(/\.?0+$/, "") : String(rounded);
  return text;
}

function apply(operation: Operation, a: number, b: number): number {
  switch (operation) {
    case "+":
      return a + b;
    case "−":
      return a - b;
    case "×":
      return a * b;
    case "÷":
      return a / b;
  }
}

const failed = (): CalcState => ({ ...START, error: true });

function result(state: CalcState, x: number, patch: Partial<CalcState> = {}): CalcState {
  if (!Number.isFinite(x) || Math.abs(x) >= 1e100) return failed();
  return { ...state, shown: format(x), exact: x, typing: false, ...patch };
}

function digitsIn(text: string): number {
  return text.replace(/[-.]/g, "").length;
}

/** The state after a key is pressed. */
export function press(state: CalcState, key: CalcKey): CalcState {
  if (key === "C") return START;
  if (state.error) return state;

  if (key >= "0" && key <= "9" && key.length === 1) {
    if (state.typing) {
      if (digitsIn(state.shown) >= DIGITS) return state;
      return { ...state, exact: null, shown: state.shown === "0" ? key : state.shown === "-0" ? `-${key}` : state.shown + key };
    }
    // A digit after a result starts a new calculation (but not while an operation waits for its second number).
    const fresh = state.operation === null;
    return { ...state, shown: key, exact: null, typing: true, again: fresh ? null : state.again };
  }

  switch (key) {
    case ".": {
      if (!state.typing) return { ...state, shown: "0.", exact: null, typing: true, again: state.operation === null ? null : state.again };
      if (state.shown.includes(".") || digitsIn(state.shown) >= DIGITS) return state;
      return { ...state, shown: `${state.shown}.` };
    }
    case "±": {
      if (valueOf(state) === 0) return state;
      return { ...state, shown: state.shown.startsWith("-") ? state.shown.slice(1) : `-${state.shown}`, exact: state.exact === null ? null : -state.exact };
    }
    case "⌫": {
      if (!state.typing) return state;
      const left = state.shown.slice(0, -1);
      return { ...state, shown: left === "" || left === "-" ? "0" : left };
    }
    case "+":
    case "−":
    case "×":
    case "÷": {
      // A second operation key works out the first one; two keys in a row only change the operation.
      if (state.operation !== null && state.first !== null && state.typing) {
        const total = apply(state.operation, state.first, valueOf(state));
        if (state.operation === "÷" && valueOf(state) === 0) return failed();
        return result(state, total, { first: total, operation: key, again: null });
      }
      if (state.operation !== null && !state.typing) return { ...state, operation: key };
      return { ...state, first: valueOf(state), operation: key, typing: false, again: null };
    }
    case "=": {
      if (state.operation !== null && state.first !== null) {
        const operand = valueOf(state);
        if (state.operation === "÷" && operand === 0) return failed();
        const total = apply(state.operation, state.first, operand);
        return result(state, total, { first: null, operation: null, again: { operation: state.operation, operand } });
      }
      if (state.again) {
        if (state.again.operation === "÷" && state.again.operand === 0) return failed();
        return result(state, apply(state.again.operation, valueOf(state), state.again.operand));
      }
      return { ...state, typing: false };
    }
    case "%": {
      const x = valueOf(state);
      if (state.operation !== null && state.first !== null) {
        const part = state.operation === "+" || state.operation === "−" ? (state.first * x) / 100 : x / 100;
        return result(state, part);
      }
      return result(state, x / 100);
    }
    case "√":
      return valueOf(state) < 0 ? failed() : result(state, Math.sqrt(valueOf(state)));
    case "x²":
      return result(state, valueOf(state) ** 2);
    case "1/x":
      return valueOf(state) === 0 ? failed() : result(state, 1 / valueOf(state));
    case "π":
      return result(state, Math.PI);
    default:
      return state;
  }
}

/** The text of the main line of the display; the decimal place is written with `decimal`. */
export function displayText(state: CalcState, decimal = "."): string {
  if (state.error) return "Error";
  const text = state.shown.replace(".", decimal);
  return text.replace("e", "E");
}

/** The small line above the number: the first number and the operation that wait for the second number. */
export function pendingText(state: CalcState, decimal = "."): string {
  if (state.error || state.operation === null || state.first === null) return "";
  return `${format(state.first).replace(".", decimal).replace("e", "E")} ${state.operation}`;
}

/** The key a computer key stands for (the calculator can be used from the keyboard as well), or null. */
export function keyFor(event: { key: string; shiftKey?: boolean }): CalcKey | null {
  const { key } = event;
  if (key.length === 1 && key >= "0" && key <= "9") return key as CalcKey;
  switch (key) {
    case ".":
    case ",":
      return ".";
    case "+":
      return "+";
    case "-":
      return "−";
    case "*":
    case "x":
      return "×";
    case "/":
      return "÷";
    case "Enter":
    case "=":
      return "=";
    case "Backspace":
      return "⌫";
    case "Delete":
    case "c":
    case "C":
      return "C";
    case "%":
      return "%";
    default:
      return null;
  }
}
