/*
This file builds the lab equipment in 3D (stand, clamp, string coil, balls, tape, protractor, stopwatch)
and says where each piece lies on the table and where it is mounted in the finished setup.
Edit this file when the look of equipment, its place on the table, or its mounting point changes.
Copy one build function as a starting point when another experiment needs a new piece of equipment.
*/

import * as THREE from "three";
import { ARM_LENGTH, BOBS, HOOK, ROD_HEIGHT, type BobId } from "./physics";
import type { Setup, SetupItemId } from "./state";
import { t } from "../shared/i18n";

// The table top is y = 0. The suspension point is (0, clampHeight, 0); the pendulum swings in the plane z = 0.
export const ROD_Z = -ARM_LENGTH; // the rod stands behind the swing plane
export const ROD_X = -0.028; // the boss holds the rod and the arm side by side, so the rod stands a little left of the arm
export const ROD_R = 0.006; // the rod is 12 mm thick
// The foot of the stand: a black steel sheet with its long sides bent down. The rod stands `back` from its back edge,
// the rest of the foot reaches forward under the arm.
export const FOOT = { width: 0.14, length: 0.24, height: 0.022, back: 0.04 };
export const FOOT_Z = FOOT.length / 2 - FOOT.back; // from the rod to the middle of the foot
export const RING_R = 0.0075; // the ring goes around the arm; its lowest point is the suspension point
export const TAPE_X = 0.03; // the tape hangs a little to the right of the string
export const TAPE_Z = -0.028; // and behind the swing plane, so the ball passes in front of it
export const PROTRACTOR_R = 0.085;
export const STOPWATCH_SPOT = new THREE.Vector3(0.3, 0, 0.06);
export const TABLE = { width: 1.7, depth: 1.0, centerZ: -0.17 };

export type PartId = "stand" | "clamp" | "string" | BobId | "tape" | "protractor" | "stopwatch";
export const PART_IDS: PartId[] = ["stand", "clamp", "string", "steel30", "brass20", "wood30", "tape", "protractor", "stopwatch"];

/** How a part moves under the mouse: slides on the table, floats in the air, or slides along the stand rod. */
export type DragMode = "table" | "air" | "rod";

export type Pose = { position: THREE.Vector3; quaternion: THREE.Quaternion };

export function pose(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Pose {
  return { position: new THREE.Vector3(x, y, z), quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)) };
}

export function itemOf(id: PartId): SetupItemId {
  return id === "steel30" || id === "brass20" || id === "wood30" ? "bob" : id;
}

export function isInstalled(setup: Setup, id: PartId): boolean {
  const item = itemOf(id);
  return item === "bob" ? setup.bob === id : setup[item];
}

export function partName(id: PartId): string {
  if (id === "steel30" || id === "brass20" || id === "wood30") return `${BOBS[id].name}, ${BOBS[id].label}`;
  return {
    stand: t("eq.stand"),
    clamp: t("eq.clamp"),
    string: t("eq.string"),
    tape: t("eq.tape"),
    protractor: t("eq.protractor"),
    stopwatch: t("eq.stopwatch"),
  }[id];
}

export function dragMode(id: PartId): DragMode {
  if (id === "stand" || id === "stopwatch") return "table";
  if (id === "clamp") return "rod";
  return "air";
}

// Where every piece lies on the table before it is used: the small things in a strip at the front edge,
// the stand at the back on the left, next to the red mark where it has to stand.
const BALL_X: Record<BobId, number> = { steel30: -0.22, brass20: -0.17, wood30: -0.12 };
export const HOLDER = { x: -0.17, z: 0.24, width: 0.16, depth: 0.05, height: 0.008 };

export function trayPose(id: PartId): Pose {
  switch (id) {
    case "stand":
      return pose(-0.58, 0, -0.36, 0, 0.35, 0);
    case "clamp":
      return pose(-0.44, 0.02, 0.1, 0, Math.PI / 2, 0);
    case "string":
      return pose(-0.36, 0, 0.24);
    case "steel30":
    case "brass20":
    case "wood30":
      return pose(BALL_X[id], HOLDER.height + BOBS[id].diameter / 2, HOLDER.z);
    case "tape":
      return pose(0, 0, 0.24, 0, 0.5, 0);
    case "protractor":
      return pose(0.15, 0.001, 0.17, -Math.PI / 2, 0, 0);
    case "stopwatch":
      return pose(0.37, 0, 0.22, 0, -0.4, 0);
  }
}

/** Where a part sits in the finished setup. `height` is the suspension point height (it may be a preview while dragging). */
export function mountPose(id: PartId, setup: Setup, height = setup.clampHeight): Pose {
  switch (id) {
    case "stand":
      return pose(ROD_X, 0, ROD_Z);
    case "clamp":
      return pose(0, height + RING_R, ROD_Z);
    case "string":
      return pose(0, height, 0);
    case "steel30":
    case "brass20":
    case "wood30":
      return pose(0, height - (setup.stringLength + HOOK + BOBS[id].diameter / 2), 0);
    case "tape":
      return pose(TAPE_X, height + RING_R, TAPE_Z);
    case "protractor":
      return pose(0, height, -0.006);
    case "stopwatch":
      return pose(STOPWATCH_SPOT.x, 0, STOPWATCH_SPOT.z, 0, -0.5, 0);
  }
}

/* ---------- materials and textures ---------- */

export type Materials = Record<"alu" | "dark" | "paint" | "plastic" | "brass" | "thread" | "white" | "accent" | "yellow" | "mark", THREE.Material>;

export function makeMaterials(): Materials {
  return {
    alu: new THREE.MeshStandardMaterial({ color: 0xdfe1e4, metalness: 0.85, roughness: 0.22 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2e3642, metalness: 0.35, roughness: 0.42 }),
    paint: new THREE.MeshStandardMaterial({ color: 0x17191c, metalness: 0.4, roughness: 0.38 }), // the black stand and boss
    plastic: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.75 }), // knobs and rubber pads
    brass: new THREE.MeshStandardMaterial({ color: 0xc8a24c, metalness: 0.85, roughness: 0.32 }), // screws
    thread: new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.6 }),
    white: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }),
    accent: new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.4 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xf3d54e, roughness: 0.45 }),
    // Invisible meshes that make small parts easier to catch with the mouse.
    mark: new THREE.MeshBasicMaterial({ visible: false }),
  };
}

export function makeBallMaterial(id: BobId): THREE.MeshPhysicalMaterial {
  const bob = BOBS[id];
  return new THREE.MeshPhysicalMaterial({
    color: bob.color,
    metalness: bob.metalness,
    roughness: bob.roughness,
    clearcoat: bob.metalness > 0.5 ? 0.6 : 0.1,
  });
}

function makeTapeTexture(lengthMm: number): THREE.CanvasTexture {
  // One pixel per millimetre is enough for the 3D view. Exact reading happens in the zoomed tape view.
  const canvas = document.createElement("canvas");
  canvas.width = 48;
  canvas.height = Math.max(16, Math.round(lengthMm));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#f3d54e";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#1d1d1f";
  for (let mm = 0; mm <= lengthMm; mm += 5) {
    const long = mm % 10 === 0;
    ctx.fillRect(0, mm, long ? 18 : 10, 1);
  }
  ctx.font = "bold 13px Inter, system-ui, sans-serif";
  ctx.textAlign = "right";
  for (let cm = 10; cm * 10 <= lengthMm; cm += 10) {
    ctx.fillText(String(cm), 44, cm * 10 + 5);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function makeProtractorTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const c = size / 2;
  const r = size / 2 - 2;
  ctx.fillStyle = "rgba(235, 244, 255, 0.55)";
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI);
  ctx.fill();
  ctx.strokeStyle = "#1d1d1f";
  ctx.fillStyle = "#1d1d1f";
  ctx.font = "bold 22px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // 0° points straight down; angles grow to both sides up to 90°.
  for (let deg = -90; deg <= 90; deg += 1) {
    const a = Math.PI / 2 - (deg * Math.PI) / 180;
    const len = deg % 10 === 0 ? 40 : deg % 5 === 0 ? 26 : 14;
    ctx.lineWidth = deg % 10 === 0 ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
    ctx.lineTo(c + Math.cos(a) * (r - len), c + Math.sin(a) * (r - len));
    ctx.stroke();
    if (deg % 10 === 0 && Math.abs(deg) <= 80) {
      ctx.fillText(String(Math.abs(deg)), c + Math.cos(a) * (r - 62), c + Math.sin(a) * (r - 62));
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/* ---------- the parts ---------- */

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  return m;
}

/** A box between two corners: x1…x2, y1…y2, z1…z2. */
function box(material: THREE.Material, x1: number, x2: number, y1: number, y2: number, z1: number, z2: number): THREE.Mesh {
  return mesh(new THREE.BoxGeometry(x2 - x1, y2 - y1, z2 - z1), material, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
}

/** A round bar along x from x1 to x2 (a screw, a collar), on the line y = 0, z = 0. */
function barX(material: THREE.Material, radius: number, x1: number, x2: number): THREE.Mesh {
  const bar = mesh(new THREE.CylinderGeometry(radius, radius, x2 - x1, 20), material, (x1 + x2) / 2, 0, 0);
  bar.rotation.z = Math.PI / 2;
  return bar;
}

/** Origin: the foot of the rod. Made like the school stand: a bent steel sheet on four rubber pads and a chrome rod. */
function buildStand(m: Materials): THREE.Group {
  const g = new THREE.Group();
  const { width: w, length: l, height: h } = FOOT;
  const sheet = 0.002; // steel sheet thickness
  const bend = 0.005; // outer radius of the bends
  const pad = 0.006; // rubber pads
  const cut = 0.011; // in the middle the bent sides are cut higher, so the foot stands only on its four ends
  const end = 0.05; // length of each end that reaches down to a pad
  // The cross-section of the sheet (the top and the two sides bent down), pulled along the whole foot.
  const s = new THREE.Shape();
  s.moveTo(-w / 2, cut);
  s.lineTo(-w / 2, h - bend);
  s.absarc(-w / 2 + bend, h - bend, bend, Math.PI, Math.PI / 2, true);
  s.lineTo(w / 2 - bend, h);
  s.absarc(w / 2 - bend, h - bend, bend, Math.PI / 2, 0, true);
  s.lineTo(w / 2, cut);
  s.lineTo(w / 2 - sheet, cut);
  s.lineTo(w / 2 - sheet, h - bend);
  s.absarc(w / 2 - bend, h - bend, bend - sheet, 0, Math.PI / 2, false);
  s.lineTo(-w / 2 + bend, h - sheet);
  s.absarc(-w / 2 + bend, h - bend, bend - sheet, Math.PI / 2, Math.PI, false);
  s.lineTo(-w / 2 + sheet, cut);
  s.closePath();
  const body = new THREE.ExtrudeGeometry(s, { depth: l, bevelEnabled: false, curveSegments: 6 });
  body.translate(0, 0, FOOT_Z - l / 2);
  g.add(new THREE.Mesh(body, m.paint));
  // The four ends of the bent sides reach down to the rubber pads.
  const back = FOOT_Z - l / 2;
  const front = FOOT_Z + l / 2;
  for (const x of [-w / 2 + sheet / 2, w / 2 - sheet / 2]) {
    for (const [z1, z2] of [
      [back, back + end],
      [front - end, front],
    ]) {
      g.add(box(m.paint, x - sheet / 2, x + sheet / 2, pad, cut, z1, z2));
      g.add(box(m.plastic, x - 0.0035, x + 0.0035, 0, pad, z1, z2));
    }
  }
  // Under the sheet the rod is held by a washer and a nut.
  const under = h - sheet;
  g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.0015, 24), m.alu, 0, under - 0.00075, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.006, 6), m.alu, 0, under - 0.0045, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.004, 12), m.alu, 0, under - 0.0095, 0));
  g.add(mesh(new THREE.CylinderGeometry(ROD_R, ROD_R, ROD_HEIGHT, 28), m.alu, 0, h + ROD_HEIGHT / 2, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, ROD_HEIGHT, 8), m.mark, 0, h + ROD_HEIGHT / 2, 0));
  return g;
}

/**
 * The boss with the arm. Origin: on the axis of the arm, where the boss holds it; the arm points along +z to the ring.
 * The boss is like the school one: a black block with a hook for the rod (at x = ROD_X) and a hook for the arm,
 * each with a brass screw and a black star knob. Both screws lie on one line along x.
 */
function buildClamp(m: Materials): THREE.Group {
  const g = new THREE.Group();
  const reach = ARM_LENGTH + 0.014; // the arm goes a little past the ring
  const tail = 0.025; // and a little out of the back of the boss
  const armR = 0.0045;
  const rodIn = ROD_X + ROD_R; // the side of the rod that touches the block
  const rodOut = ROD_X - ROD_R; // the side of the rod the screw presses on
  // The block between the rod and the arm.
  g.add(box(m.paint, rodIn - 0.001, -armR + 0.001, -0.011, 0.011, -0.011, 0.011));
  // The hook around the rod: behind the rod and on its far side, open to the front.
  g.add(box(m.paint, rodOut - 0.01, rodIn, -0.009, 0.009, -ROD_R - 0.006, -ROD_R - 0.001));
  g.add(box(m.paint, rodOut - 0.01, rodOut - 0.005, -0.009, 0.009, -ROD_R - 0.006, 0.007));
  // The hook around the arm: under the arm and on its far side, open at the top.
  g.add(box(m.paint, -0.006, armR + 0.01, -armR - 0.006, -armR - 0.001, -0.009, 0.009));
  g.add(box(m.paint, armR + 0.005, armR + 0.01, -armR - 0.006, 0.009, -0.009, 0.009));
  // Collars on the hooks, screws and knobs.
  const star = new THREE.Shape();
  for (let i = 0; i < 84; i += 1) {
    const a = (i / 84) * Math.PI * 2;
    const r = 0.0128 + 0.0016 * Math.cos(7 * a); // seven round lobes
    if (i === 0) star.moveTo(r, 0);
    else star.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  star.closePath();
  const head = new THREE.ExtrudeGeometry(star, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.001, bevelSegments: 2 });
  head.translate(0, 0, -0.003);
  head.rotateY(Math.PI / 2);
  const rodWall = rodOut - 0.01;
  const armWall = armR + 0.01;
  g.add(barX(m.paint, 0.006, rodWall - 0.008, rodWall), barX(m.paint, 0.006, armWall, armWall + 0.008));
  g.add(barX(m.brass, 0.0028, rodWall - 0.018, rodOut), barX(m.brass, 0.0028, armR, armWall + 0.018));
  g.add(barX(m.plastic, 0.0065, rodWall - 0.024, rodWall - 0.018), barX(m.plastic, 0.0065, armWall + 0.018, armWall + 0.024));
  // The star knobs turn a little while the boss slides along the rod (bench.ts, report #35).
  const rodKnob = mesh(head, m.plastic, rodWall - 0.0285, 0, 0);
  const armKnob = mesh(head, m.plastic, armWall + 0.0285, 0, 0);
  rodKnob.userData.knob = true;
  armKnob.userData.knob = true;
  g.add(rodKnob, armKnob);
  const arm = mesh(new THREE.CylinderGeometry(armR, armR, reach + tail, 16), m.alu, 0, 0, (reach - tail) / 2);
  arm.rotation.x = Math.PI / 2;
  const tip = mesh(new THREE.SphereGeometry(0.006, 14, 10), m.alu, 0, 0, reach);
  // The ring lies across the arm (its axis is the arm axis), so the arm passes through the hole and does not cut the ring.
  const ring = mesh(new THREE.TorusGeometry(RING_R, 0.0018, 10, 28), m.alu, 0, 0, ARM_LENGTH);
  const hit = mesh(new THREE.BoxGeometry(0.07, 0.07, reach + 0.04), m.mark, 0, 0, reach / 2);
  const hitBoss = box(m.mark, rodWall - 0.04, armWall + 0.04, -0.025, 0.025, -0.025, 0.025);
  g.add(arm, tip, ring, hit, hitBoss);
  return g;
}

/** A small skein of thread lying on the table. Origin: on the table under its centre. */
function buildCoil(m: Materials): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i += 1) {
    const turn = mesh(new THREE.TorusGeometry(0.018 + i * 0.002, 0.0016, 8, 40), m.thread, 0, 0.0016 + i * 0.0026, 0);
    turn.rotation.x = Math.PI / 2;
    g.add(turn);
  }
  const end = mesh(new THREE.CylinderGeometry(0.0008, 0.0008, 0.03, 6), m.thread, 0.026, 0.002, 0.008);
  end.rotation.z = Math.PI / 2;
  end.rotation.y = 0.5;
  g.add(end, mesh(new THREE.SphereGeometry(0.035, 10, 8), m.mark, 0, 0.01, 0));
  return g;
}

/** A ball with its small hook. Origin: the centre of the ball. */
function buildBall(id: BobId, m: Materials, material: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const r = BOBS[id].diameter / 2;
  g.add(mesh(new THREE.SphereGeometry(r, 40, 28), material));
  g.add(mesh(new THREE.CylinderGeometry(0.0016, 0.0016, HOOK, 8), m.alu, 0, r + HOOK / 2, 0));
  g.add(mesh(new THREE.SphereGeometry(0.024, 10, 8), m.mark));
  return g;
}

/** The tape measure in its round case. Origin: on the table under its centre. */
function buildTapeCase(m: Materials): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.022, 32), m.yellow, 0, 0.011, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.024, 20), m.dark, 0, 0.012, 0));
  g.add(mesh(new THREE.BoxGeometry(0.02, 0.004, 0.016), m.dark, 0.032, 0.004, 0));
  g.add(mesh(new THREE.SphereGeometry(0.036, 10, 8), m.mark, 0, 0.012, 0));
  return g;
}

/** Origin: the centre of the straight edge, which is put at the suspension point. */
function buildProtractor(): THREE.Group {
  const g = new THREE.Group();
  const disk = new THREE.Mesh(
    new THREE.CircleGeometry(PROTRACTOR_R, 96, Math.PI, Math.PI),
    new THREE.MeshStandardMaterial({ map: makeProtractorTexture(), transparent: true, roughness: 0.3, side: THREE.DoubleSide, depthWrite: false }),
  );
  disk.castShadow = false;
  // A dark rim, so the clear protractor is seen on the light table too.
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(PROTRACTOR_R, 0.0012, 6, 64, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x2e3642, roughness: 0.5 }),
  );
  rim.rotation.z = Math.PI;
  const edge = new THREE.Mesh(new THREE.BoxGeometry(PROTRACTOR_R * 2, 0.0024, 0.0024), rim.material);
  g.add(disk, rim, edge);
  return g;
}

/** Origin: on the table under its centre. */
function buildStopwatch(m: Materials): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.014, 40), m.dark, 0, 0.007, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.002, 40), m.white, 0, 0.0145, 0));
  g.add(mesh(new THREE.BoxGeometry(0.0025, 0.001, 0.022), m.accent, 0, 0.016, -0.008));
  const crown = mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.01, 16), m.alu, 0, 0.007, -0.038);
  crown.rotation.x = Math.PI / 2;
  g.add(crown, mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 12), m.mark, 0, 0.012, 0));
  return g;
}

export function buildPart(id: PartId, m: Materials, ballMaterials: Record<BobId, THREE.Material>): THREE.Group {
  switch (id) {
    case "stand":
      return buildStand(m);
    case "clamp":
      return buildClamp(m);
    case "string":
      return buildCoil(m);
    case "steel30":
    case "brass20":
    case "wood30":
      return buildBall(id, m, ballMaterials[id]);
    case "tape":
      return buildTapeCase(m);
    case "protractor":
      return buildProtractor();
    case "stopwatch":
      return buildStopwatch(m);
  }
}

/** The small dark tray the balls lie in, so they do not roll off the table. */
export function buildBallHolder(m: Materials): THREE.Mesh {
  return mesh(new THREE.BoxGeometry(HOLDER.width, HOLDER.height, HOLDER.depth), m.dark, HOLDER.x, HOLDER.height / 2, HOLDER.z);
}

/**
 * The tape as it hangs in the setup: zero at the suspension point, the clip on the arm, a small weight at the bottom.
 * Origin: the suspension point height, on the tape line. The group grows downwards when it is scaled in y.
 */
export function buildHangingTape(height: number, m: Materials): THREE.Group {
  const g = new THREE.Group();
  const length = Math.min(1.5, height);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(0.016, length),
    new THREE.MeshStandardMaterial({ map: makeTapeTexture(Math.round(length * 1000)), roughness: 0.6, side: THREE.DoubleSide }),
  );
  face.position.set(0, -length / 2, 0);
  // The clip grips the arm: it reaches from the tape to the arm axis.
  const clip = mesh(new THREE.BoxGeometry(0.046, 0.012, 0.012), m.dark, -0.014, RING_R, 0);
  const weight = mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 20), m.dark, 0, -length + 0.006, 0);
  g.add(face, clip, weight);
  g.position.set(TAPE_X, height, TAPE_Z);
  return g;
}
