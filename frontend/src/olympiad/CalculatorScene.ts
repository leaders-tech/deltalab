/*
This file is the lab table of the topic § 2.3 in 3D: a pocket calculator with real keys, a slip of paper with the numbers of
the exercise and a pencil, on a bench (lab3d/Bench.ts). Everything is a rigid body of real shape and mass: the calculator
stands on rubber feet, the pencil is a hexagonal prism (it rolls a little and stops on a face), the slip is a sheet of
paper. Everything can be taken with the mouse held on it, carried, leaned, turned and let go; physics does the rest. The keys go down under the finger as long as the mouse button is held and the calculator counts
(calc.ts): press them with the mouse, or type the digits and the signs on the keyboard while the picture has the focus.
The display shows the typed number and the operation that waits for the second one.
Edit this file when the calculator, the slip, the pencil, the light or the camera change.
Copy this file as a starting point when another olympiad topic needs a small 3D table with pressable parts.
*/

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { fitView } from "../lab/scene";
import { type CalcKey, type CalcState, displayText, KEY_ROWS, keyFor, pendingText, press, START } from "./calc";
import { Bench } from "./lab3d/Bench";
import { LabBody, MM, SURFACES } from "./lab3d/LabBody";
import { DECIMAL, t } from "../shared/i18n";

/** One line of the slip: the symbol of the quantity and its number with all the digits. */
export type DisplayLine = { symbol: string; text: string };

/** The calculator: width, thickness and length, metres. The display is near the far end. */
const BODY = { width: 0.08, height: 0.014, length: 0.14 };
const KEY = { width: 0.0152, height: 0.005, depth: 0.0106, pitchX: 0.0188, pitchZ: 0.0152, firstZ: -0.0185, travel: 0.0021 };
const SLIP = { width: 0.148, depth: 0.105, thickness: 0.0006 };
const PENCIL = { length: 0.15, radius: 0.0035 };

/** Where the things stand when the table is set, metres: [x, z] and the turn about the vertical axis. */
const PLACES = {
  calculator: { x: -0.09, z: 0.005, yaw: 0 },
  slip: { x: 0.085, z: -0.03, yaw: 0.05 },
  pencil: { x: 0.08, z: 0.065, yaw: -0.12 },
};

type KeyKind = "function" | "edit" | "digit" | "operation";
const KIND: Partial<Record<CalcKey, KeyKind>> = {
  "√": "function",
  "x²": "function",
  "1/x": "function",
  π: "function",
  C: "edit",
  "⌫": "edit",
  "%": "edit",
  "÷": "operation",
  "×": "operation",
  "−": "operation",
  "+": "operation",
  "=": "operation",
};
const KEY_COLOR: Record<KeyKind, [number, string]> = {
  function: [0x2c353b, "#f3f6f8"],
  edit: [0x56616a, "#f3f6f8"],
  digit: [0xe8ecef, "#1d2a33"],
  operation: [0xb85a0e, "#ffffff"],
};

function labelTexture(label: string, color: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not available");
  ctx.fillStyle = color;
  ctx.font = `700 ${label.length > 2 ? 40 : 54}px Inter, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 64, 50);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The display: a canvas drawn again when the calculator changes. */
class Display {
  readonly canvas = document.createElement("canvas");
  readonly texture: THREE.CanvasTexture;

  constructor() {
    this.canvas.width = 640;
    this.canvas.height = 300;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.draw("", "0");
  }

  draw(small: string, main: string): void {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas is not available");
    const { width, height } = this.canvas;
    ctx.fillStyle = "#cbd6bd";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#1f261b";
    ctx.textBaseline = "middle";
    ctx.textAlign = "right";
    ctx.font = "600 46px ui-monospace, Menlo, Consolas, monospace";
    ctx.globalAlpha = 0.7;
    ctx.fillText(small, width - 24, 62);
    ctx.globalAlpha = 1;
    let size = 112;
    do {
      ctx.font = `700 ${size}px ui-monospace, Menlo, Consolas, monospace`;
      size -= 6;
    } while (ctx.measureText(main).width > width - 48 && size > 40);
    ctx.fillText(main, width - 24, 182);
    this.texture.needsUpdate = true;
  }
}

type KeyPart = { mesh: THREE.Mesh; base: number; depth: number; down: boolean; tap: number };

/** The calculator: a body with keys that go down when pressed. */
class Calculator extends LabBody {
  readonly parts = new Map<CalcKey, KeyPart>();

  constructor(
    onKey: (key: CalcKey) => void,
    readonly display: Display,
    track: (...items: { dispose: () => void }[]) => void,
  ) {
    super({
      name: "calculator",
      parts: [{ kind: "box", size: [BODY.width / MM, BODY.height / MM, BODY.length / MM], at: [0, BODY.height / MM / 2, 0], round: 5, mass: 0.1 }],
      surface: SURFACES.rubber,
      height: BODY.height / MM,
      lift: 18,
    });
    const body = new THREE.Mesh(new RoundedBoxGeometry(BODY.width, BODY.height, BODY.length, 4, 0.006), new THREE.MeshStandardMaterial({ color: 0x2d3338, roughness: 0.45 }));
    body.position.y = BODY.height / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    this.group.add(body);
    track(body.geometry, body.material as THREE.Material);

    const top = BODY.height + 0.0003;
    const solar = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.007), new THREE.MeshStandardMaterial({ color: 0x3b2b24, roughness: 0.3 }));
    solar.rotation.x = -Math.PI / 2;
    solar.position.set(0, top, -0.0615);
    this.group.add(solar);
    track(solar.geometry, solar.material as THREE.Material);

    const screenMaterial = new THREE.MeshBasicMaterial({ map: display.texture, toneMapped: false });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.0285), screenMaterial);
    screen.rotation.x = -Math.PI / 2;
    screen.position.set(0, top + 0.0002, -0.0425);
    this.group.add(screen);
    track(screen.geometry, screenMaterial, display.texture);

    const geometry = new RoundedBoxGeometry(KEY.width, KEY.height, KEY.depth, 2, 0.0018);
    const labelGeometry = new THREE.PlaneGeometry(KEY.width * 0.9, KEY.depth * 0.9);
    track(geometry, labelGeometry);
    const materials = new Map<KeyKind, THREE.MeshStandardMaterial>();
    for (const [kind, [color]] of Object.entries(KEY_COLOR) as [KeyKind, [number, string]][]) {
      const material = new THREE.MeshStandardMaterial({ color, roughness: 0.5 });
      materials.set(kind, material);
      track(material);
    }
    KEY_ROWS.forEach((row, r) => {
      row.forEach((id, c) => {
        const kind = KIND[id] ?? "digit";
        const mesh = new THREE.Mesh(geometry, materials.get(kind)!);
        const base = BODY.height + 0.0013;
        mesh.position.set((c - 1.5) * KEY.pitchX, base, KEY.firstZ + r * KEY.pitchZ);
        mesh.castShadow = true;
        mesh.userData.press = id;
        const labelMaterial = new THREE.MeshBasicMaterial({ map: labelTexture(id, KEY_COLOR[kind][1]), transparent: true, depthWrite: false, toneMapped: false });
        const label = new THREE.Mesh(labelGeometry, labelMaterial);
        label.rotation.x = -Math.PI / 2;
        label.position.y = KEY.height / 2 + 0.00015;
        mesh.add(label);
        track(labelMaterial, labelMaterial.map!);
        this.group.add(mesh);
        this.parts.set(id, { mesh, base, depth: 0, down: false, tap: 0 });
      });
    });

    this.press = (id, down) => {
      const part = this.parts.get(id as CalcKey);
      if (!part) return;
      part.down = down;
      if (down) onKey(id as CalcKey);
    };
  }

  /** A key tapped from the keyboard: it goes down for a moment. */
  tap(key: CalcKey): void {
    const part = this.parts.get(key);
    if (part) part.tap = 0.13;
  }

  /** Moves the keys toward where they should be; true while something moves. */
  animate(seconds: number): boolean {
    let moving = false;
    const k = 1 - Math.exp(-seconds * 45);
    for (const part of this.parts.values()) {
      part.tap = Math.max(0, part.tap - seconds);
      const goal = part.down || part.tap > 0 ? 1 : 0;
      const next = part.depth + (goal - part.depth) * k;
      part.depth = Math.abs(goal - next) < 0.002 ? goal : next;
      const y = part.base - KEY.travel * part.depth;
      if (Math.abs(part.mesh.position.y - y) > 1e-7) {
        part.mesh.position.y = y;
        moving = true;
      }
    }
    return moving;
  }
}

function slipTexture(lines: DisplayLine[]): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1184;
  canvas.height = 840;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not available");
  ctx.fillStyle = "#f4f1e6";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#cfe0ee";
  ctx.lineWidth = 2;
  for (let y = 120; y < canvas.height; y += 56) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }
  ctx.strokeStyle = "#e8a9a9";
  ctx.beginPath();
  ctx.moveTo(120, 0);
  ctx.lineTo(120, canvas.height);
  ctx.stroke();
  ctx.fillStyle = "#2b3a67";
  ctx.textBaseline = "alphabetic";
  ctx.font = "italic 600 54px Georgia, 'Times New Roman', serif";
  ctx.fillText(t("olymp.t23.slipTitle"), 150, 100);
  ctx.font = "italic 500 92px Georgia, 'Times New Roman', serif";
  lines.slice(0, 3).forEach((line, i) => {
    ctx.fillText(`${line.symbol} = ${line.text}`, 150, 290 + i * 168);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export class CalculatorScene extends Bench {
  private calculator: Calculator;
  private slip: LabBody;
  private pencil: LabBody;
  private display = new Display();
  private slipMaterial: THREE.MeshBasicMaterial;
  private state: CalcState = START;
  private onKeyboard = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey || this.held) return;
    const key = keyFor(event);
    if (!key) return;
    event.preventDefault();
    this.calculator.tap(key);
    this.pressKey(key);
  };
  private onFocusClick = (): void => this.canvas.focus({ preventScroll: true });

  constructor(canvas: HTMLCanvasElement, events: { onHold?: (name: string | null) => void } = {}) {
    super(canvas, { table: { width: 0.6, depth: 0.4, color: 0x46515b }, calm: 0.3 }, events);
    this.calculator = this.addBody(new Calculator((key) => this.pressKey(key), this.display, (...items) => this.track(...items)));

    // The slip: a sheet of paper with the numbers of the exercise.
    const paper = new THREE.MeshStandardMaterial({ color: 0xfbf9f1, roughness: 0.9 });
    this.slipMaterial = new THREE.MeshBasicMaterial({ map: slipTexture([]), toneMapped: false });
    this.slip = new LabBody({
      name: "slip",
      parts: [{ kind: "box", size: [SLIP.width / MM, SLIP.thickness / MM, SLIP.depth / MM], at: [0, SLIP.thickness / MM / 2, 0], mass: 0.0013 }],
      surface: SURFACES.paper,
      height: SLIP.thickness / MM,
      lift: 8,
      ccd: true,
    });
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(SLIP.width, SLIP.thickness, SLIP.depth), [paper, paper, this.slipMaterial, paper, paper, paper]);
    sheet.position.y = SLIP.thickness / 2;
    sheet.receiveShadow = true;
    sheet.castShadow = true;
    this.slip.group.add(sheet);
    this.track(sheet.geometry, paper, this.slipMaterial);
    this.addBody(this.slip);

    // The pencil: a hexagonal prism of wood lying on a face; for the engine a square bar as wide as the hexagon across
    // its flats (so it lies still on any face, as a hexagonal pencil does), and a short bar for the sharpened end.
    const flat = PENCIL.radius * Math.cos(Math.PI / 6) / MM;
    const half = PENCIL.length / MM / 2;
    this.pencil = new LabBody({
      name: "pencil",
      parts: [
        { kind: "box", size: [2 * half - 14, 2 * flat, 2 * flat], at: [7, flat, 0], mass: 0.0055 },
        { kind: "box", size: [14, flat, flat], at: [-half + 7, flat, 0], mass: 0.0005 },
      ],
      surface: SURFACES.wood,
      height: 2 * flat,
      lift: 10,
      ccd: true,
    });
    const woodBody = new THREE.Mesh(new THREE.CylinderGeometry(PENCIL.radius, PENCIL.radius, PENCIL.length - 0.012, 6), new THREE.MeshStandardMaterial({ color: 0xe0b341, roughness: 0.55 }));
    woodBody.rotation.z = Math.PI / 2;
    woodBody.position.set(0.004, PENCIL.radius * Math.cos(Math.PI / 6), 0);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(PENCIL.radius, 0.014, 6), new THREE.MeshStandardMaterial({ color: 0xd9b88f, roughness: 0.7 }));
    cone.rotation.z = Math.PI / 2;
    cone.position.set(-PENCIL.length / 2 + 0.007, PENCIL.radius * Math.cos(Math.PI / 6), 0);
    const lead = new THREE.Mesh(new THREE.ConeGeometry(0.0009, 0.003, 6), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.5 }));
    lead.rotation.z = Math.PI / 2;
    lead.position.set(-PENCIL.length / 2 - 0.0005, PENCIL.radius * Math.cos(Math.PI / 6), 0);
    const eraser = new THREE.Mesh(new THREE.CylinderGeometry(PENCIL.radius * 0.95, PENCIL.radius * 0.95, 0.008, 12), new THREE.MeshStandardMaterial({ color: 0xe58a97, roughness: 0.8 }));
    eraser.rotation.z = Math.PI / 2;
    eraser.position.set(PENCIL.length / 2 - 0.004, PENCIL.radius * Math.cos(Math.PI / 6), 0);
    this.pencil.group.add(woodBody, cone, lead, eraser);
    this.pencil.group.traverse((item) => {
      item.castShadow = true;
    });
    for (const mesh of [woodBody, cone, lead, eraser]) this.track(mesh.geometry, mesh.material as THREE.Material);
    this.addBody(this.pencil);

    this.setTable();
    this.drawDisplay();
    canvas.addEventListener("keydown", this.onKeyboard);
    canvas.addEventListener("pointerdown", this.onFocusClick);

    // Playwright presses the keys with the mouse and reads the display; only the dev server exposes this.
    if (import.meta.env.DEV) {
      (canvas as HTMLCanvasElement & { calcDebug?: unknown }).calcDebug = {
        display: () => displayText(this.state, "."),
        pending: () => pendingText(this.state, "."),
        screen: (name: string, local?: [number, number, number]) => this.screenOf(name, local),
        key: (key: CalcKey) => {
          const part = this.calculator.parts.get(key);
          if (!part) return null;
          const at = this.calculator.toWorld(part.mesh.position.clone().setY(BODY.height + KEY.height / 2)).project(this.camera);
          const rect = this.canvas.getBoundingClientRect();
          return { x: ((at.x + 1) / 2) * rect.width, y: ((1 - at.y) / 2) * rect.height };
        },
        depth: (key: CalcKey) => this.calculator.parts.get(key)?.depth ?? 0,
        body: (name: string) => this.bodyState(name),
        hand: (name: string, x: number, y: number, z: number, lean: number) => {
          const body = this.bodies.find((item) => item.spec.name === name);
          if (!body) return;
          if (body.state !== "held") body.grab(body.toWorld(new THREE.Vector3(0, (body.spec.height * MM) / 2, 0)));
          body.handGoal.set(x * MM, y * MM, z * MM);
          body.lean.set(lean, 0);
        },
        drop: (name: string) => this.bodies.find((item) => item.spec.name === name)?.release(),
      };
    }
    this.start();
  }

  /** Puts the things where they stand when the table is set. */
  private setTable(): void {
    const items: [LabBody, { x: number; z: number; yaw: number }][] = [
      [this.calculator, PLACES.calculator],
      [this.slip, PLACES.slip],
      [this.pencil, PLACES.pencil],
    ];
    for (const [body, place] of items) body.place(place.x, place.z, place.yaw);
    this.dirty = true;
  }

  /** Brings the things back to their places (not the number on the display). */
  resetTable(): void {
    if (this.held) this.letGo();
    this.setTable();
  }

  private pressKey(key: CalcKey): void {
    this.state = press(this.state, key);
    this.drawDisplay();
  }

  private drawDisplay(): void {
    this.display.draw(pendingText(this.state, DECIMAL), displayText(this.state, DECIMAL));
    this.dirty = true;
  }

  /** Clears the calculator (the C key does the same). */
  clear(): void {
    this.state = START;
    this.drawDisplay();
  }

  /** Writes the numbers of the exercise on the slip. */
  setSlip(lines: DisplayLine[]): void {
    this.slipMaterial.map?.dispose();
    this.slipMaterial.map = slipTexture(lines);
    this.slipMaterial.needsUpdate = true;
    this.dirty = true;
  }

  protected frameHook(seconds: number): void {
    if (this.calculator.animate(seconds)) this.dirty = true;
  }

  protected framing(): { position: THREE.Vector3; target: THREE.Vector3 } {
    const points: THREE.Vector3[] = [];
    for (const x of [-0.14, 0.16]) for (const y of [0, 0.06]) for (const z of [-0.07, 0.09]) points.push(new THREE.Vector3(x, y, z));
    const direction = new THREE.Vector3(0, Math.sin(0.95), Math.cos(0.95));
    const { target, distance } = fitView(points, direction, this.camera.fov, Math.max(0.5, this.camera.aspect));
    return { position: target.clone().add(direction.multiplyScalar(distance * 1.04)), target };
  }

  /** The eye close above the keys and the display of the calculator. */
  closeUp(): void {
    const target = this.calculator.position.clone().add(new THREE.Vector3(0, BODY.height, -0.01));
    const direction = new THREE.Vector3(0, Math.sin(1.1), Math.cos(1.1));
    this.flyTo({ position: target.clone().add(direction.multiplyScalar(0.2)), target }, false);
  }

  dispose(): void {
    this.canvas.removeEventListener("keydown", this.onKeyboard);
    this.canvas.removeEventListener("pointerdown", this.onFocusClick);
    this.slipMaterial.map?.dispose();
    super.dispose();
  }
}
