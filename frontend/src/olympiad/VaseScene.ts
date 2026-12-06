/*
This file is the lab table of the topic § 2.2 in 3D: a dark bench with a glass vase of a curved shape, a jug, a measuring
cylinder and a 20 cm school ruler. Every object is a real body (lab3d/LabBody.ts, lab3d/Vessel.ts): the student holds the
mouse button on it, carries it where he likes, leans it with the arrow keys (Shift: slowly), turns it with Q and E,
raises it with the wheel, and lets go to put it down. Water runs by the physics of lab3d/fluid.ts: out of a tilted
vessel over the lowest point of its rim, as drops or a stream, into another vessel, on its glass or on the table.
The vase can be carried and tilted too. The scene never prints a volume: the student reads the cylinder and the ruler.
When everything stands still again the scene says how much water the vase and the cylinder hold (onSettle).
"Глаза на уровень" puts the eye level with the water, as a careful experimenter does.
Edit this file when the objects, their sizes, the glass or the camera change.
Copy this file as a starting point when another olympiad topic needs its own 3D table.
*/

import * as THREE from "three";
import { fitView } from "../lab/scene";
import { Bench } from "./lab3d/Bench";
import { boxHull, LabBody, MM, roundHull } from "./lab3d/LabBody";
import { ring } from "./lab3d/fluid";
import { Vessel } from "./lab3d/Vessel";
import { RULER_END, RULER_START, RULER_THICKNESS, RULER_WIDTH, rulerTexture } from "./matchboxTextures";
import { BOTTOM, CYLINDER_MAX_ML, INNER_HEIGHT, innerRadius, OUTER_MAX, WALL } from "./vase";
import { t } from "../shared/i18n";

export type VaseEvents = {
  /** Everything stands still: the water now in the vase and in the cylinder, ml. */
  onSettle: (water: { vase: number; cylinder: number }) => void;
  /** The body in the hand (null: none). */
  onHold?: (name: string | null) => void;
};

/** The ruler: a 20 cm school ruler standing on its end just beyond the widest place of the vase. */
const RULER_SCALE = 200;
const RULER_X = OUTER_MAX + 1; // mm from the axis of the vase to the scale edge of the ruler
/** The measuring cylinder: inner radius, inner bottom above the table, height, mm. */
export const CYL = { x: -(OUTER_MAX + 42), z: 18, inner: 14.5, outer: 16, bottom: 8, top: 112, base: 5 };
const CYL_MM_PER_ML = 1000 / (Math.PI * CYL.inner ** 2);
/** The jug stands left of the cylinder; its spout is on the side of the cylinder. Sizes in mm. */
export const JUG = { x: CYL.x - 78, z: CYL.z + 6, radius: 34, height: 128, bottom: 6, spout: 43 };
/** The inner radius of the jug (mm) at the height y above its inner bottom. */
const JUG_INNER: [number, number][] = [
  [0, 30],
  [30, 32],
  [64, 32.5],
  [96, 31],
  [112, 29.5],
  [122, 31.5],
];
function jugInnerRadius(y: number): number {
  for (let i = 1; i < JUG_INNER.length; i += 1) {
    if (y <= JUG_INNER[i][0]) {
      const [y0, r0] = JUG_INNER[i - 1];
      const [y1, r1] = JUG_INNER[i];
      return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
    }
  }
  return JUG_INNER[JUG_INNER.length - 1][1];
}
/** The jug is full to this much, ml (it is filled from the tap while it stands on the table). */
export const JUG_FULL_ML = 330;

/** Where the bodies stand when the table is set, mm: [x, z]. */
const PLACES: Record<string, [number, number]> = {
  vase: [0, 0],
  cylinder: [CYL.x, CYL.z],
  jug: [JUG.x, JUG.z],
  ruler: [RULER_X + RULER_WIDTH / 2, 0],
};

/** The marks of the measuring cylinder (0…50 ml, a stroke every millilitre) on a transparent band. */
function cylinderScaleTexture(): THREE.CanvasTexture {
  const px = 12; // pixels per millimetre of height
  const top = 90; // mm of the band above the inner bottom
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = top * px;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not available");
  ctx.fillStyle = "#1d2a33";
  ctx.font = `600 ${3.4 * px}px Inter, system-ui, sans-serif`;
  ctx.textBaseline = "middle";
  for (let ml = 0; ml <= 50; ml += 1) {
    const y = canvas.height - ml * CYL_MM_PER_ML * px;
    const length = ml % 10 === 0 ? 90 : ml % 5 === 0 ? 62 : 38;
    ctx.fillRect(40, y - 1.2, length, 2.4);
    if (ml % 10 === 0) ctx.fillText(String(ml), 140, y);
  }
  ctx.font = `600 ${3 * px}px Inter, system-ui, sans-serif`;
  ctx.fillText(t("olymp.t22.ml"), 140, canvas.height - 56 * CYL_MM_PER_ML * px);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The glass of the vase as one closed outline turned around the axis: outside up, the rim, inside down. */
function glassOutline(): THREE.Vector2[] {
  const points: THREE.Vector2[] = [];
  const foot = innerRadius(0) + WALL;
  points.push(new THREE.Vector2(0, 0), new THREE.Vector2(foot - 2, 0), new THREE.Vector2(foot, 2));
  for (let y = BOTTOM; y <= BOTTOM + INNER_HEIGHT; y += 2) points.push(new THREE.Vector2(innerRadius(y - BOTTOM) + WALL, y));
  const rim = innerRadius(INNER_HEIGHT);
  const top = BOTTOM + INNER_HEIGHT;
  points.push(new THREE.Vector2(rim + WALL * 0.85, top + 0.9), new THREE.Vector2(rim + WALL / 2, top + 1.3), new THREE.Vector2(rim + WALL * 0.15, top + 0.9));
  for (let y = INNER_HEIGHT; y >= 0; y -= 2) points.push(new THREE.Vector2(innerRadius(y), y + BOTTOM));
  points.push(new THREE.Vector2(0, BOTTOM));
  return points.map((point) => point.multiplyScalar(MM));
}

export class VaseScene extends Bench {
  private vase: Vessel;
  private jug: Vessel;
  private cylinder: Vessel;
  private ruler: LabBody;
  private reported = { vase: -1, cylinder: -1 };

  constructor(
    canvas: HTMLCanvasElement,
    private vaseEvents: VaseEvents,
  ) {
    super(canvas, { table: { width: 1.2, depth: 0.8, color: 0x46515b } });
    this.events.onCalm = () => this.report();
    this.events.onHold = (name) => this.vaseEvents.onHold?.(name);
    this.vase = this.buildVase();
    this.cylinder = this.buildCylinder();
    this.jug = this.buildJug();
    this.ruler = this.buildRuler();
    this.setTable();
    this.jug.volume = JUG_FULL_ML;
    for (const vessel of this.vessels) vessel.refresh();

    // Playwright drives the bodies with the mouse and reads the water; only the dev server exposes this.
    if (import.meta.env.DEV) {
      (canvas as HTMLCanvasElement & { vaseDebug?: unknown }).vaseDebug = {
        volume: () => this.vase.volume,
        cylinder: () => this.cylinder.volume,
        jug: () => this.jug.volume,
        level: () => this.vase.surfaceHeight() / MM,
        held: () => this.holding(),
        settled: () => !this.held && this.bodies.every((body) => body.state === "rest"),
        screen: (name: string, local?: [number, number, number]) => this.screenOf(name, local),
        body: (name: string) => this.bodyState(name),
        hand: (name: string, x: number, y: number, z: number, lean: number) => {
          const body = this.bodies.find((item) => item.spec.name === name);
          if (!body) return;
          if (body.state !== "held") body.grab(body.position.clone().add(new THREE.Vector3(0, 0.06, 0)));
          body.handGoal.set(x * MM, y * MM, z * MM);
          body.lean.set(lean, 0);
        },
        point: (name: string, x: number, y: number, z: number) => {
          const body = this.bodies.find((item) => item.spec.name === name);
          const at = body?.toWorld(new THREE.Vector3(x * MM, y * MM, z * MM));
          return at ? { x: at.x / MM, y: at.y / MM, z: at.z / MM } : null;
        },
        drop: (name: string) => this.bodies.find((item) => item.spec.name === name)?.release(),
      };
    }
    this.start();
  }

  /** Puts the bodies where they stand when the table is set, upright. */
  private setTable(): void {
    for (const body of this.bodies) {
      const [x, z] = PLACES[body.spec.name];
      body.position.set(x * MM, 0, z * MM);
      body.yaw = 0;
      body.lean.set(0, 0);
      body.state = "rest";
      body.orient();
      body.apply();
    }
    this.dirty = true;
  }

  /** The table is set again: the bodies stand in their places and the puddles are wiped (the water stays). */
  resetTable(): void {
    if (this.held) this.letGo();
    this.setTable();
    this.wipe();
  }

  private report(): void {
    const water = { vase: this.vase.volume, cylinder: this.cylinder.volume };
    if (Math.abs(water.vase - this.reported.vase) < 1e-6 && Math.abs(water.cylinder - this.reported.cylinder) < 1e-6) return;
    this.reported = water;
    this.vaseEvents.onSettle(water);
  }

  /** The page sets the water (a new table, or work saved before): the scene shows it. */
  setLiquid(vaseMl: number, cylinderMl: number): void {
    if (Math.abs(vaseMl - this.vase.volume) > 1e-6 || Math.abs(cylinderMl - this.cylinder.volume) > 1e-6) {
      this.vase.volume = Math.max(0, vaseMl);
      this.cylinder.volume = Math.min(Math.max(0, cylinderMl), CYLINDER_MAX_ML);
      this.reported = { vase: this.vase.volume, cylinder: this.cylinder.volume };
      for (const vessel of this.vessels) vessel.refresh();
      this.dirty = true;
    }
  }

  // ---- the objects ------------------------------------------------------------------------------------------------

  private buildVase(): Vessel {
    const top = BOTTOM + INNER_HEIGHT;
    const rim = innerRadius(INNER_HEIGHT);
    const vase = this.addBody(
      new Vessel({
        name: "vase",
        mass: 1.2,
        footprint: [[0, 0, OUTER_MAX]],
        height: top + 2,
        lift: 22,
        hull: roundHull(innerRadius(0) + WALL, rim + WALL, top + 1),
        interior: { height: INNER_HEIGHT, radius: innerRadius },
        bottom: BOTTOM,
        wall: WALL,
        lips: ring(rim, INNER_HEIGHT),
        tau: 0.3,
      }),
    );
    // Glass: the back faces first, then the water, then the front faces, so the water is seen through the glass.
    const geometry = new THREE.LatheGeometry(glassOutline(), 96);
    const glass = (side: THREE.Side) =>
      new THREE.MeshPhysicalMaterial({ color: 0xe8f6ff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.26, envMapIntensity: 1.6, depthWrite: false, side, clearcoat: 1 });
    const back = new THREE.Mesh(geometry, glass(THREE.BackSide));
    const front = new THREE.Mesh(geometry, glass(THREE.FrontSide));
    back.renderOrder = 1;
    front.renderOrder = 4;
    front.castShadow = true;
    vase.group.add(back, front);
    this.track(geometry, back.material as THREE.Material, front.material as THREE.Material);
    return vase;
  }

  private buildCylinder(): Vessel {
    const cylinder = this.addBody(
      new Vessel({
        name: "cylinder",
        mass: 0.15,
        footprint: [[0, 0, 25]],
        height: CYL.top + 1,
        lift: 20,
        hull: roundHull(25, CYL.outer, CYL.top),
        interior: { height: CYL.top - CYL.bottom, radius: () => CYL.inner },
        bottom: CYL.bottom,
        wall: CYL.outer - CYL.inner,
        lips: ring(CYL.inner + 0.5, CYL.top - CYL.bottom),
        tau: 0.22,
      }),
    );
    const group = cylinder.group;
    const baseMaterial = new THREE.MeshPhysicalMaterial({ color: 0xeef8ff, roughness: 0.1, transparent: true, opacity: 0.5 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(24 * MM, 25 * MM, CYL.base * MM, 6), baseMaterial);
    base.position.y = (CYL.base / 2) * MM;
    base.castShadow = true;
    const tubeOutline = [
      new THREE.Vector2(0, CYL.base),
      new THREE.Vector2(CYL.outer, CYL.base),
      new THREE.Vector2(CYL.outer, CYL.top),
      new THREE.Vector2(CYL.inner + 0.7, CYL.top + 0.8),
      new THREE.Vector2(CYL.inner, CYL.top),
      new THREE.Vector2(CYL.inner, CYL.bottom),
      new THREE.Vector2(0, CYL.bottom),
    ].map((point) => point.multiplyScalar(MM));
    const tubeGeometry = new THREE.LatheGeometry(tubeOutline, 64);
    const glass = (side: THREE.Side) =>
      new THREE.MeshPhysicalMaterial({ color: 0xeef8ff, roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false, side, clearcoat: 1 });
    const back = new THREE.Mesh(tubeGeometry, glass(THREE.BackSide));
    const front = new THREE.Mesh(tubeGeometry, glass(THREE.FrontSide));
    back.renderOrder = 1;
    front.renderOrder = 4;
    const marksMap = cylinderScaleTexture();
    const marksMaterial = new THREE.MeshBasicMaterial({ map: marksMap, transparent: true, depthWrite: false });
    const band = 90;
    const marks = new THREE.Mesh(new THREE.CylinderGeometry(CYL.outer + 0.05, CYL.outer + 0.05, band, 24, 1, true, -0.55, 1.1), marksMaterial);
    marks.scale.setScalar(MM);
    marks.position.y = (CYL.bottom + band / 2) * MM;
    marks.renderOrder = 5;
    marks.userData.noPick = true;
    group.add(base, back, front, marks);
    this.track(baseMaterial, base.geometry, tubeGeometry, back.material as THREE.Material, front.material as THREE.Material, marksMap, marksMaterial, marks.geometry);
    return cylinder;
  }

  /** A white jug with a handle and a spout. Its origin is the middle of its bottom. */
  private buildJug(): Vessel {
    const jug = this.addBody(
      new Vessel({
        name: "jug",
        mass: 0.4,
        footprint: [[0, 0, JUG.radius]],
        height: JUG.height,
        lift: 24,
        hull: roundHull(JUG.radius - 4, JUG.radius + 3, JUG.height),
        interior: { height: JUG.height - JUG.bottom, radius: jugInnerRadius },
        bottom: JUG.bottom,
        wall: 3,
        lips: [...ring(jugInnerRadius(JUG.height - JUG.bottom), JUG.height - JUG.bottom), { x: JUG.spout, y: JUG.height - JUG.bottom - 2, z: 0 }],
        tau: 0.4,
        refill: JUG_FULL_ML,
      }),
    );
    const r = JUG.radius;
    const outline: THREE.Vector2[] = [
      [0, 0],
      [r - 4, 0],
      [r - 1, 3],
      [r + 3, 40],
      [r + 4, 70],
      [r + 1, 100],
      [r - 2, 118],
      [r, JUG.height],
    ].map(([x, y]) => new THREE.Vector2(x * MM, y * MM));
    for (let y = JUG.height - JUG.bottom; y >= 0; y -= 8) outline.push(new THREE.Vector2((jugInnerRadius(y) + 0.1) * MM, (y + JUG.bottom) * MM));
    outline.push(new THREE.Vector2(0, JUG.bottom * MM));
    const china = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.35, side: THREE.DoubleSide });
    const body = new THREE.Mesh(new THREE.LatheGeometry(outline, 64), china);
    body.castShadow = true;
    body.receiveShadow = true;
    const spout = new THREE.Mesh(new THREE.ConeGeometry(7 * MM, 16 * MM, 24, 1, true), china);
    spout.position.set((r + 4) * MM, (JUG.height - 6) * MM, 0);
    spout.rotation.z = -Math.PI / 2.6;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(26 * MM, 4.5 * MM, 12, 32, Math.PI), china);
    handle.position.set(-(r + 2) * MM, 72 * MM, 0);
    handle.rotation.z = Math.PI / 2;
    handle.castShadow = true;
    jug.group.add(body, spout, handle);
    this.track(china, body.geometry, spout.geometry, handle.geometry);
    return jug;
  }

  private buildRuler(): LabBody {
    const total = RULER_START + RULER_SCALE + RULER_END;
    const ruler = this.addBody(
      new LabBody({
        name: "ruler",
        mass: 0.06,
        footprint: [
          [0, 0, RULER_WIDTH / 2 + 2],
          [0, -(RULER_THICKNESS / 2 + 10), 12],
        ],
        height: total,
        lift: 12,
        hull: boxHull(RULER_WIDTH, total, RULER_THICKNESS + 20),
      }),
    );
    const wood = new THREE.MeshStandardMaterial({ color: 0xd9b57a, roughness: 0.75 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(RULER_WIDTH * MM, total * MM, RULER_THICKNESS * MM), wood);
    body.position.set(0, (total / 2) * MM, 0);
    body.castShadow = true;
    // The face with the scale looks at the student; the scale edge is next to the vase, zero at the bottom.
    const map = rulerTexture(RULER_SCALE);
    map.anisotropy = 8;
    const scale = new THREE.MeshStandardMaterial({ map, roughness: 0.7 });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(total * MM, RULER_WIDTH * MM), scale);
    face.rotation.z = Math.PI / 2;
    face.position.set(0, (total / 2) * MM, (RULER_THICKNESS / 2 + 0.02) * MM);
    // A small wooden block behind keeps the ruler upright.
    const block = new THREE.Mesh(new THREE.BoxGeometry(34 * MM, 16 * MM, 20 * MM), wood);
    block.position.set(0, 8 * MM, -(RULER_THICKNESS / 2 + 10) * MM);
    block.castShadow = true;
    block.receiveShadow = true;
    ruler.group.add(body, face, block);
    this.track(body.geometry, wood, face.geometry, scale, map, block.geometry);
    return ruler;
  }

  // ---- the camera -------------------------------------------------------------------------------------------------

  /** Main camera: the vase, the ruler and the vessels, from the front and a little above. */
  protected framing(): { position: THREE.Vector3; target: THREE.Vector3 } {
    const points: THREE.Vector3[] = [];
    // The picture also holds a vessel carried over the vase.
    const top = 0.3;
    for (const x of [(JUG.x - JUG.radius - 30) * MM, (RULER_X + RULER_WIDTH + 2) * MM]) {
      for (const y of [0, top]) {
        for (const z of [-OUTER_MAX * MM, OUTER_MAX * MM]) points.push(new THREE.Vector3(x, y, z));
      }
    }
    const azimuth = 0.08;
    const elevation = 0.32;
    const direction = new THREE.Vector3(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation));
    // On a narrow phone screen the view moves back so that the ruler and the cylinder stay in the picture.
    const { target, distance } = fitView(points, direction, this.camera.fov, Math.max(0.35, this.camera.aspect));
    return { position: target.clone().add(direction.multiplyScalar(distance * 1.04)), target };
  }

  /** The eye level with the water surface of the vase, close to the place where the water meets the glass next to the ruler. */
  eyeLevel(): void {
    const y = this.vase.surfaceHeight();
    const target = new THREE.Vector3(this.vase.position.x + (OUTER_MAX - 4) * MM, y, this.vase.position.z);
    this.flyTo({ position: target.clone().add(new THREE.Vector3(0, 0, 0.15)), target }, false);
  }

  /** The eye level with the water in the cylinder, in front of its scale. */
  eyeLevelCylinder(): void {
    const target = new THREE.Vector3(this.cylinder.position.x, this.cylinder.surfaceHeight(), this.cylinder.position.z + CYL.outer * MM);
    this.flyTo({ position: target.clone().add(new THREE.Vector3(0, 0, 0.11)), target }, false);
  }

  /** Millilitres per millimetre on the scale of the cylinder (for the tests). */
  static mmPerMl = CYL_MM_PER_ML;
}
