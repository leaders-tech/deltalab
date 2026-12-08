/*
This file is the lab table of the topic § 2.2 in 3D: a dark bench with a glass vase of a curved shape, a jug, a measuring
cylinder and a 20 cm school ruler on a steel foot. Every object is a rigid body of real shape and mass (src/lab3d/LabBody.ts,
src/lab3d/Vessel.ts): the vase, the jug and the cylinder are hollow (a bottom and a wall of many small pieces), so things
can be put into them, they stand, slide, tip over and push each other as the physics engine says. The student holds the
mouse button on one to take it, carries it, leans it with the arrow keys (Shift: slowly), turns it with Q and E, stands
it upright with R, raises it with the wheel, and lets go. Water is real too (src/lab3d/fluid.ts, Vessel.ts, Water.ts): it
runs over the lowest part of a tilted rim by the weir law (the jug through its spout), flies as a stream that narrows
and breaks into drops, lands in a vessel or on the table, sloshes when a vessel is moved, makes the jug heavier.
The scene never prints a volume: the student reads the cylinder and the ruler. When everything stands still again the
scene says how much water the vase and the cylinder hold (onSettle). "Глаза на уровень" puts the eye level with the water.
Edit this file when the objects, their sizes, the glass or the camera change.
Copy this file as a starting point when another olympiad topic needs its own 3D table.
*/

import * as THREE from "three";
import { fitView } from "../lab/scene";
import { Bench, type BenchEvents } from "../lab3d/Bench";
import { LabBody, latheWall, MM, SURFACES, type Part } from "../lab3d/LabBody";
import { glassMaterial } from "../lab3d/materials";
import { ring } from "../lab3d/fluid";
import { spoutLoop, Vessel } from "../lab3d/Vessel";
import { RULER_END, RULER_START, RULER_THICKNESS, RULER_WIDTH, rulerTexture } from "./matchboxTextures";
import { BOTTOM, CYLINDER_MAX_ML, INNER_HEIGHT, innerRadius, OUTER_MAX, WALL } from "./vase";
import { t } from "../shared/i18n";

export type VaseEvents = {
  /** Everything stands still: the water now in the vase and in the cylinder, ml. */
  onSettle: (water: { vase: number; cylinder: number }) => void;
  /** The body in the hand (null: none). */
  onHold?: (name: string | null) => void;
  /** The hint at the cursor (Bench.ts). */
  onHint?: BenchEvents["onHint"];
};

/** The ruler: a 20 cm school ruler standing on its end just beyond the widest place of the vase. */
const RULER_SCALE = 200;
const RULER_X = OUTER_MAX + 1; // mm from the axis of the vase to the scale edge of the ruler
/** The measuring cylinder: inner radius, inner bottom above the table, height, mm. */
export const CYL = { x: -(OUTER_MAX + 42), z: 18, inner: 14.5, outer: 16, bottom: 8, top: 112, base: 5 };
const CYL_MM_PER_ML = 1000 / (Math.PI * CYL.inner ** 2);
/** The jug stands left of the cylinder; its spout is on the side of the cylinder. Sizes in mm. */
export const JUG = { x: CYL.x - 78, z: CYL.z + 6, radius: 34, height: 128, bottom: 6, spout: 43 };
/** The outer outline of the jug: [height, radius], mm. */
const JUG_OUTER: [number, number][] = [
  [0, JUG.radius - 4],
  [3, JUG.radius - 1],
  [40, JUG.radius + 3],
  [70, JUG.radius + 4],
  [100, JUG.radius + 1],
  [118, JUG.radius - 2],
  [JUG.height, JUG.radius],
];
function along(points: [number, number][], y: number): number {
  for (let i = 1; i < points.length; i += 1) {
    if (y <= points[i][0]) {
      const [y0, r0] = points[i - 1];
      const [y1, r1] = points[i];
      return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
    }
  }
  return points[points.length - 1][1];
}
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
  return along(JUG_INNER, y);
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
  // The axis is left out: the two flat discs of the bottom are drawn apart (a lathe through the axis gets a star of bad normals).
  points.push(new THREE.Vector2(foot - 2, 0), new THREE.Vector2(foot, 2));
  for (let y = BOTTOM; y <= BOTTOM + INNER_HEIGHT; y += 2) points.push(new THREE.Vector2(innerRadius(y - BOTTOM) + WALL, y));
  const rim = innerRadius(INNER_HEIGHT);
  const top = BOTTOM + INNER_HEIGHT;
  points.push(new THREE.Vector2(rim + WALL * 0.85, top + 0.9), new THREE.Vector2(rim + WALL / 2, top + 1.3), new THREE.Vector2(rim + WALL * 0.15, top + 0.9));
  for (let y = INNER_HEIGHT; y >= 0; y -= 2) points.push(new THREE.Vector2(innerRadius(y), y + BOTTOM));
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
    this.events.onHint = (hint, at) => this.vaseEvents.onHint?.(hint, at);
    this.vase = this.buildVase();
    this.cylinder = this.buildCylinder();
    this.jug = this.buildJug();
    this.ruler = this.buildRuler();
    this.setTable();
    this.jug.volume = JUG_FULL_ML;
    for (const vessel of this.vessels) {
      vessel.updateLoad();
      vessel.refresh();
    }

    // Playwright drives the bodies with the mouse and reads the water; only the dev server exposes this.
    if (import.meta.env.DEV) {
      (canvas as HTMLCanvasElement & { vaseDebug?: unknown }).vaseDebug = {
        volume: () => this.vase.volume,
        cylinder: () => this.cylinder.volume,
        jug: () => this.jug.volume,
        level: () => this.vase.surfaceHeight() / MM,
        held: () => this.holding(),
        settled: () => !this.held && this.lab.calm(),
        puddles: () => this.lab.water.spilt(),
        total: () => this.lab.totalWater(),
        screen: (name: string, local?: [number, number, number]) => this.screenOf(name, local),
        body: (name: string) => this.bodyState(name),
        hand: (name: string, x: number, y: number, z: number, lean: number) => {
          const body = this.bodies.find((item) => item.spec.name === name);
          if (!body) return;
          if (body.state !== "held") body.grab(body.toWorld(new THREE.Vector3(0, Math.min(0.06, (body.spec.height * MM) / 2), 0)));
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
      body.place(x * MM, z * MM);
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
      for (const vessel of this.vessels) {
        vessel.updateLoad();
        vessel.refresh();
      }
      this.dirty = true;
    }
  }

  // ---- the objects ------------------------------------------------------------------------------------------------

  private buildVase(): Vessel {
    const top = BOTTOM + INNER_HEIGHT;
    const rim = innerRadius(INNER_HEIGHT);
    const inner = (y: number) => innerRadius(y - BOTTOM);
    // Glass, 2.5 g/cm³: a thick heavy bottom and a 3 mm wall.
    const parts: Part[] = [
      { kind: "cylinder", radius: innerRadius(0) + WALL, height: BOTTOM, at: [0, BOTTOM / 2, 0], mass: 0.32 },
      ...latheWall(inner, BOTTOM, top, { bands: 14, sectors: 18, mass: 0.3, thick: WALL }),
    ];
    const vase = this.addBody(
      new Vessel({
        name: "vase",
        parts,
        surface: SURFACES.glass,
        height: top + 1,
        lift: 22,
        interior: { height: INNER_HEIGHT, radius: innerRadius },
        bottom: BOTTOM,
        wall: WALL,
        lips: ring(rim, INNER_HEIGHT),
      }),
    );
    // Glass: the back faces first, then the water, then the front faces, so the water is seen through the glass.
    const geometry = new THREE.LatheGeometry(glassOutline(), 128);
    const backMaterial = glassMaterial(THREE.BackSide);
    const frontMaterial = glassMaterial(THREE.FrontSide);
    const back = new THREE.Mesh(geometry, backMaterial);
    const front = new THREE.Mesh(geometry, frontMaterial);
    back.renderOrder = 1;
    front.renderOrder = 4;
    front.castShadow = true;
    // The underside of the foot (facing down) and the inner bottom (facing up).
    const under = new THREE.CircleGeometry((innerRadius(0) + WALL - 2) * MM, 96);
    under.rotateX(Math.PI / 2);
    const floor = new THREE.CircleGeometry(innerRadius(0) * MM, 96);
    floor.rotateX(-Math.PI / 2);
    floor.translate(0, BOTTOM * MM, 0);
    for (const disc of [under, floor]) {
      const discBack = new THREE.Mesh(disc, backMaterial);
      const discFront = new THREE.Mesh(disc, frontMaterial);
      discBack.renderOrder = 1;
      discFront.renderOrder = 4;
      vase.group.add(discBack, discFront);
    }
    vase.group.add(back, front);
    this.track(geometry, under, floor, backMaterial, frontMaterial);
    return vase;
  }

  private buildCylinder(): Vessel {
    const parts: Part[] = [
      // The hexagonal foot is drawn; for the engine it is round (24.5 mm, between the flats and the corners).
      { kind: "cylinder", radius: 24.5, height: CYL.base, at: [0, CYL.base / 2, 0], mass: 0.045 },
      { kind: "cylinder", radius: CYL.outer, height: CYL.bottom - CYL.base, at: [0, (CYL.base + CYL.bottom) / 2, 0], mass: 0.01 },
      ...latheWall(() => CYL.inner, CYL.bottom, CYL.top, { bands: 6, sectors: 12, mass: 0.05, thick: CYL.outer - CYL.inner }),
    ];
    const cylinder = this.addBody(
      new Vessel({
        name: "cylinder",
        parts,
        surface: SURFACES.glass,
        height: CYL.top + 1,
        lift: 20,
        interior: { height: CYL.top - CYL.bottom, radius: () => CYL.inner },
        bottom: CYL.bottom,
        wall: CYL.outer - CYL.inner,
        lips: ring(CYL.inner + 0.5, CYL.top - CYL.bottom),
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
    const back = new THREE.Mesh(tubeGeometry, glassMaterial(THREE.BackSide));
    const front = new THREE.Mesh(tubeGeometry, glassMaterial(THREE.FrontSide));
    back.renderOrder = 1;
    front.renderOrder = 4;
    const marksMap = cylinderScaleTexture();
    const marksMaterial = new THREE.MeshBasicMaterial({ map: marksMap, transparent: true, depthWrite: false });
    const band = 90;
    const marks = new THREE.Mesh(new THREE.CylinderGeometry(CYL.outer + 0.05, CYL.outer + 0.05, band, 24, 1, true, -0.55, 1.1), marksMaterial);
    marks.scale.setScalar(MM);
    marks.position.y = (CYL.bottom + band / 2) * MM;
    marks.renderOrder = 5;
    group.add(base, back, front, marks);
    this.track(baseMaterial, base.geometry, tubeGeometry, back.material as THREE.Material, front.material as THREE.Material, marksMap, marksMaterial, marks.geometry);
    return cylinder;
  }

  /** A white china jug with a handle and a spout toward +x. Its origin is the middle of its bottom. */
  private buildJug(): Vessel {
    const r = JUG.radius;
    const inner = (y: number) => jugInnerRadius(y - JUG.bottom);
    const outer = (y: number) => along(JUG_OUTER, y);
    // The handle: a half ring of radius 26 mm and thickness 9 mm on the side away from the spout, as short slabs.
    const handle: Part[] = [];
    const segments = 6;
    for (let i = 0; i < segments; i += 1) {
      const a = Math.PI / 2 + ((i + 0.5) / segments) * Math.PI;
      handle.push({ kind: "box", size: [9, 2 * 26 * Math.sin(Math.PI / segments / 2) + 3, 9], at: [-(r + 2) + 26 * Math.cos(a), 72 + 26 * Math.sin(a), 0], turn: [0, 0, a], mass: 0.006 });
    }
    // The china wall is 4–6 mm thick; for the engine it is a slab of the mean thickness on the inner surface.
    const parts: Part[] = [
      { kind: "cylinder", radius: r - 4, height: JUG.bottom, at: [0, JUG.bottom / 2, 0], mass: 0.06 },
      ...latheWall(inner, JUG.bottom, JUG.height, { bands: 8, sectors: 16, mass: 0.32, thick: Math.max(outer(70) - inner(70), 3) }),
      ...handle,
      { kind: "box", size: [14, 5, 12], at: [r + 2, JUG.height - 4, 0], turn: [0, 0, 0.35], mass: 0.008 },
    ];
    const depth = JUG.height - JUG.bottom;
    const jug = this.addBody(
      new Vessel({
        name: "jug",
        parts,
        surface: SURFACES.china,
        height: JUG.height,
        lift: 24,
        interior: { height: depth, radius: jugInnerRadius },
        bottom: JUG.bottom,
        wall: 4,
        lips: spoutLoop(jugInnerRadius(depth), depth, JUG.spout, 4, 0.32),
        refill: JUG_FULL_ML,
        meniscus: 1.2,
      }),
    );
    const outline: THREE.Vector2[] = JUG_OUTER.map(([y, x]) => new THREE.Vector2(x * MM, y * MM));
    outline.unshift(new THREE.Vector2(0, 0));
    for (let y = depth; y >= 0; y -= 8) outline.push(new THREE.Vector2((jugInnerRadius(y) + 0.1) * MM, (y + JUG.bottom) * MM));
    outline.push(new THREE.Vector2(0, JUG.bottom * MM));
    const china = new THREE.MeshPhysicalMaterial({ color: 0xf4f6f8, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.1, side: THREE.DoubleSide });
    const body = new THREE.Mesh(new THREE.LatheGeometry(outline, 64), china);
    body.castShadow = true;
    body.receiveShadow = true;
    const spout = new THREE.Mesh(new THREE.ConeGeometry(7 * MM, 16 * MM, 24, 1, true), china);
    spout.position.set((r + 4) * MM, (JUG.height - 6) * MM, 0);
    spout.rotation.z = -Math.PI / 2.6;
    const grip = new THREE.Mesh(new THREE.TorusGeometry(26 * MM, 4.5 * MM, 12, 32, Math.PI), china);
    grip.position.set(-(r + 2) * MM, 72 * MM, 0);
    grip.rotation.z = Math.PI / 2;
    grip.castShadow = true;
    jug.group.add(body, spout, grip);
    this.track(china, body.geometry, spout.geometry, grip.geometry);
    return jug;
  }

  private buildRuler(): LabBody {
    const total = RULER_START + RULER_SCALE + RULER_END;
    // A wooden ruler (about 10 g) held upright by a small steel foot behind it (85 g), so it does not tip over at a touch.
    const ruler = this.addBody(
      new LabBody({
        name: "ruler",
        parts: [
          { kind: "box", size: [RULER_WIDTH, total, RULER_THICKNESS], at: [0, total / 2, 0], mass: 0.01 },
          { kind: "box", size: [34, 16, 20], at: [0, 8, -(RULER_THICKNESS / 2 + 10)], mass: 0.085 },
        ],
        surface: SURFACES.wood,
        height: total,
        lift: 12,
      }),
    );
    const wood = new THREE.MeshStandardMaterial({ color: 0xd9b57a, roughness: 0.75 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x6d7378, roughness: 0.35, metalness: 0.85 });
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
    const block = new THREE.Mesh(new THREE.BoxGeometry(34 * MM, 16 * MM, 20 * MM), steel);
    block.position.set(0, 8 * MM, -(RULER_THICKNESS / 2 + 10) * MM);
    block.castShadow = true;
    block.receiveShadow = true;
    ruler.group.add(body, face, block);
    this.track(body.geometry, wood, steel, face.geometry, scale, map, block.geometry);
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
