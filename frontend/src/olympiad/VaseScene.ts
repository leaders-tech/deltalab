/*
This file draws the experiment of the topic § 2.2 in 3D with three.js: a dark lab table, a glass vase of a curved shape,
a jug, a measuring cylinder and a 20 cm school ruler standing on the table next to the vase. While the student holds a
button the jug tilts over the cylinder and water runs into it (setJug); "Перелить в вазу" lifts the cylinder, tilts it
over the vase and pours it out (transfer). The water levels come from vase.ts; the scene never prints them: the student
reads them on the scale of the cylinder and on the ruler. "Глаза на уровень" puts the eye level with the water in the
vase or in the cylinder, as a careful experimenter does. The light is set so that the glass and the water stand out (#49).
Edit this file when the camera, the lights, the glass, the water or the pouring change.
Copy this file as a starting point when another olympiad topic needs its own 3D table.
*/

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { fitView } from "../lab/scene";
import { RULER_END, RULER_START, RULER_THICKNESS, RULER_WIDTH, rulerTexture } from "./matchboxTextures";
import { BOTTOM, CYLINDER_MAX_ML, depthOf, INNER_HEIGHT, innerRadius, OUTER_MAX, WALL } from "./vase";
import { t } from "../shared/i18n";

export type VaseEvents = {
  /** True while water is being poured: the next pour waits for it. */
  onBusy: (busy: boolean) => void;
};

const MM = 0.001;
/** The ruler: a 20 cm school ruler standing on its end just beyond the widest place of the vase. */
const RULER_SCALE = 200;
const RULER_X = OUTER_MAX + 1; // mm from the axis of the vase to the scale edge of the ruler
/** The measuring cylinder: inner radius, inner bottom above the table, height, mm. */
const CYL = { x: -(OUTER_MAX + 42), z: 18, inner: 14.5, outer: 16, bottom: 8, top: 112, base: 5 };
const CYL_MM_PER_ML = 1000 / (Math.PI * CYL.inner ** 2);
/** The jug stands left of the cylinder; its spout is on the side of the cylinder. Sizes in mm. */
const JUG = { x: CYL.x - 78, z: CYL.z + 6, radius: 34, height: 128 };
/** Where the tip of the spout is in the jug's own frame, and the tilt of the jug while it pours. */
const SPOUT = new THREE.Vector3((JUG.radius + 9) * MM, (JUG.height - 2) * MM, 0);
const JUG_TILT = -1.15;
/** The mouth of the cylinder (on the side it pours from) and its tilt over the vase. */
const MOUTH = new THREE.Vector3((CYL.inner + 1.2) * MM, (CYL.top + 0.8) * MM, 0);
const CYL_TILT = -1.95;
const MOVE_MS = 650;
const POUR_MS = 1100;

/** A pose between resting (0) and pouring (1): the place and the turn about the z axis. */
type Pose = { rest: THREE.Vector3; pour: THREE.Vector3; tilt: number };

/** The place of a group whose point `tip` (in its own frame, turned by `tilt` about z) must be at `target`. */
function placeFor(target: THREE.Vector3, tip: THREE.Vector3, tilt: number): THREE.Vector3 {
  return target.clone().sub(tip.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), tilt));
}

function applyPose(group: THREE.Object3D, pose: Pose, k: number): void {
  const eased = k * k * (3 - 2 * k);
  group.position.lerpVectors(pose.rest, pose.pour, eased);
  group.rotation.set(0, 0, pose.tilt * eased);
}

/** The cylinder lifted over the vase, its mouth a little inside the rim; the jug tilted over the cylinder. */
export const CYLINDER_POSE: Pose = {
  rest: new THREE.Vector3(CYL.x * MM, 0, CYL.z * MM),
  pour: placeFor(new THREE.Vector3(-14 * MM, (BOTTOM + INNER_HEIGHT + 34) * MM, 0), MOUTH, CYL_TILT),
  tilt: CYL_TILT,
};
export const JUG_POSE: Pose = {
  rest: new THREE.Vector3(JUG.x * MM, 0, JUG.z * MM),
  pour: placeFor(new THREE.Vector3((CYL.x + 3) * MM, (CYL.top + 26) * MM, CYL.z * MM), SPOUT, JUG_TILT),
  tilt: JUG_TILT,
};

/** Where a point of a group (in its own frame) is on the table at the pose k (0 resting … 1 pouring), metres. */
export function pointAt(pose: Pose, tip: THREE.Vector3, k: number): THREE.Vector3 {
  const group = new THREE.Object3D();
  applyPose(group, pose, k);
  group.updateMatrixWorld();
  return group.localToWorld(tip.clone());
}

export { CYL, JUG, MOUTH, SPOUT };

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

/** The water in the vase up to `depth` mm above the inner bottom, a hair inside the glass. */
function waterOutline(depth: number): THREE.Vector2[] {
  const inset = 0.15;
  const points = [new THREE.Vector2(0, BOTTOM + 0.05)];
  for (let y = 0; y < depth; y += 1.5) points.push(new THREE.Vector2(innerRadius(y) - inset, BOTTOM + Math.max(y, 0.05)));
  points.push(new THREE.Vector2(innerRadius(depth) - inset, BOTTOM + depth), new THREE.Vector2(0, BOTTOM + depth));
  return points.map((point) => point.multiplyScalar(MM));
}

export class VaseScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.005, 5);
  private controls: OrbitControls;
  private resizeObserver: ResizeObserver;
  private water: THREE.Mesh;
  private meniscus: THREE.Mesh;
  private stream: THREE.Mesh;
  private cylinderWater: THREE.Mesh;
  private cylinderGroup = new THREE.Group();
  private jug: THREE.Group;
  private jugStream: THREE.Mesh;
  private cylinderPose: Pose;
  private jugPose: Pose;
  private waterMaterial: THREE.Material;
  private disposables: { dispose: () => void }[] = [];
  /** Water in the vase and in the cylinder now, ml. */
  private volume = 0;
  private cylinder = 0;
  /** The jug: whether it is pouring now, and how far it is tilted (0 resting … 1 pouring). */
  private jugPouring = false;
  private jugK = 0;
  private pour: { from: number; to: number; cylinder: number; start: number } | null = null;
  private fly: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;
  private frame = 0;
  private dirty = true;
  private lastNow = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private events: VaseEvents,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    // Light for glass (#49): the room gives the glass its bright edges and reflections, a key light from the front
    // left lights the jug, the ruler and the scales, a cool light from behind outlines the glass and the water.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 1.35;
    pmrem.dispose();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x404850, 0.7));
    const back = new THREE.DirectionalLight(0xdcefff, 1.1);
    back.position.set(-0.2, 0.5, -0.9);
    this.scene.add(back);
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(-0.35, 1.0, 0.7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -0.25, right: 0.25, top: 0.3, bottom: -0.25, near: 0.2, far: 2.5 });
    sun.shadow.bias = -0.0002;
    sun.shadow.radius = 3;
    this.scene.add(sun);

    // A dark lab bench: clear glass and water are seen against it, not lost on a white table (#49).
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.8), new THREE.MeshStandardMaterial({ color: 0x46515b, roughness: 0.55 }));
    table.position.y = -0.015;
    table.receiveShadow = true;
    this.scene.add(table);
    this.track(table.geometry, table.material as THREE.Material);

    // Glass: the back faces first, then the water, then the front faces, so the water is seen through the glass.
    const glassGeometry = new THREE.LatheGeometry(glassOutline(), 96);
    const glass = (side: THREE.Side) =>
      new THREE.MeshPhysicalMaterial({
        color: 0xe8f6ff,
        roughness: 0.04,
        metalness: 0,
        transparent: true,
        opacity: 0.26,
        envMapIntensity: 1.6,
        depthWrite: false,
        side,
        clearcoat: 1,
      });
    const glassBack = new THREE.Mesh(glassGeometry, glass(THREE.BackSide));
    const glassFront = new THREE.Mesh(glassGeometry, glass(THREE.FrontSide));
    glassBack.renderOrder = 1;
    glassFront.renderOrder = 4;
    glassFront.castShadow = true;
    this.scene.add(glassBack, glassFront);
    this.track(glassGeometry, glassBack.material as THREE.Material, glassFront.material as THREE.Material);

    this.waterMaterial = new THREE.MeshPhysicalMaterial({ color: 0x5fb2e6, roughness: 0.12, transparent: true, opacity: 0.62, depthWrite: false });
    this.water = new THREE.Mesh(new THREE.BufferGeometry(), this.waterMaterial);
    this.water.renderOrder = 2;
    this.water.visible = false;
    // The edge of the water at the glass is seen as a thin darker band: that is where the level is read.
    this.meniscus = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 1, 96, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x2f6f99, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.meniscus.renderOrder = 3;
    this.meniscus.visible = false;
    this.stream = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16, 1, true), this.waterMaterial);
    this.stream.renderOrder = 2;
    this.stream.visible = false;
    this.jugStream = new THREE.Mesh(this.stream.geometry, this.waterMaterial);
    this.jugStream.renderOrder = 2;
    this.jugStream.visible = false;
    this.scene.add(this.water, this.meniscus, this.stream, this.jugStream);
    this.track(this.waterMaterial, this.meniscus.geometry, this.meniscus.material as THREE.Material, this.stream.geometry);

    this.buildRuler();
    this.cylinderWater = this.buildCylinder();
    this.jug = this.buildJug();
    this.cylinderPose = CYLINDER_POSE;
    this.jugPose = JUG_POSE;
    applyPose(this.cylinderGroup, this.cylinderPose, 0);
    applyPose(this.jug, this.jugPose, 0);
    this.setCylinderWater(0);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.zoomToCursor = true;
    this.controls.minDistance = 0.04;
    this.controls.maxDistance = 1.2;
    this.controls.minPolarAngle = 0.1;
    // The eye may go down to the water level, but not under the table.
    this.controls.maxPolarAngle = Math.PI / 2 + 0.02;
    this.controls.minAzimuthAngle = -1.4;
    this.controls.maxAzimuthAngle = 1.4;
    this.controls.addEventListener("change", () => (this.dirty = true));
    this.controls.addEventListener("start", () => (this.fly = null));

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
    this.resetView(true);

    // Playwright checks the level and waits for the pour; only the dev server exposes this.
    if (import.meta.env.DEV) {
      (canvas as HTMLCanvasElement & { vaseDebug?: unknown }).vaseDebug = {
        volume: () => this.volume,
        cylinder: () => this.cylinder,
        level: () => BOTTOM + depthOf(this.volume * 1000),
        settled: () => !this.pour && !this.fly && (this.jugK === 0 || this.jugK === 1),
      };
    }
    this.frame = requestAnimationFrame(this.loop);
  }

  private track(...items: { dispose: () => void }[]): void {
    this.disposables.push(...items);
  }

  private buildRuler(): void {
    const total = RULER_START + RULER_SCALE + RULER_END;
    const wood = new THREE.MeshStandardMaterial({ color: 0xd9b57a, roughness: 0.75 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(RULER_WIDTH * MM, total * MM, RULER_THICKNESS * MM), wood);
    body.position.set((RULER_X + RULER_WIDTH / 2) * MM, (total / 2) * MM, 0);
    body.castShadow = true;
    // The face with the scale looks at the student; the scale edge is next to the vase, zero at the bottom.
    const map = rulerTexture(RULER_SCALE);
    map.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const scale = new THREE.MeshStandardMaterial({ map, roughness: 0.7 });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(total * MM, RULER_WIDTH * MM), scale);
    face.rotation.z = Math.PI / 2;
    face.position.set((RULER_X + RULER_WIDTH / 2) * MM, (total / 2) * MM, (RULER_THICKNESS / 2 + 0.02) * MM);
    // A small wooden block behind keeps the ruler upright.
    const block = new THREE.Mesh(new THREE.BoxGeometry(34 * MM, 16 * MM, 20 * MM), wood);
    block.position.set((RULER_X + RULER_WIDTH / 2) * MM, 8 * MM, -(RULER_THICKNESS / 2 + 10) * MM);
    block.castShadow = true;
    block.receiveShadow = true;
    this.scene.add(body, face, block);
    this.track(body.geometry, wood, face.geometry, scale, map, block.geometry);
  }

  private buildCylinder(): THREE.Mesh {
    const group = this.cylinderGroup;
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
    const water = new THREE.Mesh(new THREE.CylinderGeometry(CYL.inner - 0.15, CYL.inner - 0.15, 1, 48), this.waterMaterial);
    water.renderOrder = 2;
    group.add(base, back, front, marks, water);
    this.scene.add(group);
    this.track(
      baseMaterial,
      base.geometry,
      tubeGeometry,
      back.material as THREE.Material,
      front.material as THREE.Material,
      marksMap,
      marksMaterial,
      marks.geometry,
      water.geometry,
    );
    return water;
  }

  /** A white jug with a handle and a spout, water inside. Its origin is the middle of its bottom. */
  private buildJug(): THREE.Group {
    const group = new THREE.Group();
    const r = JUG.radius;
    const outline = [
      [0, 0],
      [r - 4, 0],
      [r - 1, 3],
      [r + 3, 40],
      [r + 4, 70],
      [r + 1, 100],
      [r - 2, 118],
      [r, JUG.height],
      [r - 2.5, JUG.height],
      [r - 4.5, 118],
      [r - 1.5, 70],
      [r - 4, 6],
      [0, 6],
    ].map(([x, y]) => new THREE.Vector2(x * MM, y * MM));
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
    const surface = new THREE.Mesh(new THREE.CircleGeometry((r - 1.5) * MM, 48), this.waterMaterial);
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = 98 * MM;
    group.add(body, spout, handle, surface);
    this.scene.add(group);
    this.track(china, body.geometry, spout.geometry, handle.geometry, surface.geometry);
    return group;
  }

  private setCylinderWater(ml: number): void {
    this.cylinder = ml;
    const height = Math.max(ml * CYL_MM_PER_ML, 0.01);
    this.cylinderWater.scale.set(MM, height * MM, MM);
    this.cylinderWater.position.y = (CYL.bottom + height / 2) * MM;
    this.cylinderWater.visible = ml > 0.05;
    this.dirty = true;
  }

  /** Shows `ml` of water in the vase. */
  private setVolume(ml: number): void {
    this.volume = ml;
    const depth = depthOf(ml * 1000);
    this.water.visible = depth > 0.05;
    this.meniscus.visible = this.water.visible;
    if (this.water.visible) {
      this.water.geometry.dispose();
      this.water.geometry = new THREE.LatheGeometry(waterOutline(depth), 96);
      const r = innerRadius(depth) - 0.1;
      this.meniscus.scale.set(r * MM, 0.5 * MM, r * MM);
      this.meniscus.position.y = (BOTTOM + depth - 0.25) * MM;
    }
    this.dirty = true;
  }

  /** Sets the water in the vase and in the cylinder at once (a reload, "Вылить воду"). */
  setWater(vaseMl: number, cylinderMl: number): void {
    this.pour = null;
    this.stream.visible = false;
    applyPose(this.cylinderGroup, this.cylinderPose, 0);
    this.setVolume(vaseMl);
    this.setCylinderWater(Math.min(cylinderMl, CYLINDER_MAX_ML));
    this.events.onBusy(false);
  }

  /** The water in the cylinder while the jug pours into it; `pouring` tilts the jug over the cylinder. */
  setJug(pouring: boolean, cylinderMl: number): void {
    this.jugPouring = pouring;
    this.setCylinderWater(Math.min(cylinderMl, CYLINDER_MAX_ML));
  }

  /** Lifts the cylinder over the vase and pours all its water into the vase, then puts the cylinder back. */
  transfer(vaseFrom: number, vaseTo: number): void {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      this.setWater(vaseTo, 0);
      return;
    }
    this.pour = { from: vaseFrom, to: vaseTo, cylinder: this.cylinder, start: performance.now() };
    this.events.onBusy(true);
  }

  /** Main camera: the vase, the ruler and the cylinder, from the front and a little above. */
  private framing(): { position: THREE.Vector3; target: THREE.Vector3 } {
    const points: THREE.Vector3[] = [];
    const top = (BOTTOM + INNER_HEIGHT + 4) * MM;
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

  resetView(instant = false): void {
    this.flyTo(this.framing(), instant);
  }

  /** The eye level with the water surface, close to the place where the water meets the glass next to the ruler. */
  eyeLevel(): void {
    const y = (BOTTOM + depthOf(this.volume * 1000)) * MM;
    const target = new THREE.Vector3((OUTER_MAX - 4) * MM, y, 0);
    this.flyTo({ position: target.clone().add(new THREE.Vector3(0, 0, 0.15)), target }, false);
  }

  /** The eye level with the water in the cylinder, in front of its scale. */
  eyeLevelCylinder(): void {
    const y = (CYL.bottom + this.cylinder * CYL_MM_PER_ML) * MM;
    const target = new THREE.Vector3(CYL.x * MM, y, (CYL.z + CYL.outer) * MM);
    this.flyTo({ position: target.clone().add(new THREE.Vector3(0, 0, 0.11)), target }, false);
  }

  private flyTo(goal: { position: THREE.Vector3; target: THREE.Vector3 }, instant: boolean): void {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (instant || reduced) {
      this.fly = null;
      this.camera.position.copy(goal.position);
      this.controls.target.copy(goal.target);
      this.controls.update();
    } else {
      this.fly = goal;
    }
    this.dirty = true;
  }

  private resize(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  private loop = (now: number): void => {
    this.frame = requestAnimationFrame(this.loop);
    const dt = this.lastNow ? Math.min(0.1, (now - this.lastNow) / 1000) : 0;
    this.lastNow = now;
    // The jug tilts over the cylinder while the button is held and goes back when it is let go.
    const jugGoal = this.jugPouring ? 1 : 0;
    if (this.jugK !== jugGoal) {
      this.jugK = jugGoal > this.jugK ? Math.min(1, this.jugK + dt * 4) : Math.max(0, this.jugK - dt * 4);
      applyPose(this.jug, this.jugPose, this.jugK);
      this.dirty = true;
    }
    this.jugStream.visible = this.jugPouring && this.jugK > 0.9;
    if (this.jugStream.visible) {
      const spout = this.jug.localToWorld(SPOUT.clone());
      const surface = (CYL.bottom + this.cylinder * CYL_MM_PER_ML) * MM;
      this.jugStream.scale.set(1.6 * MM, Math.max(spout.y - surface, 0.001), 1.6 * MM);
      this.jugStream.position.set(spout.x, (spout.y + surface) / 2, spout.z);
      this.dirty = true;
    }
    if (this.pour) {
      // Lift and tilt the cylinder over the vase, pour, put it back.
      const elapsed = now - this.pour.start;
      const lift = Math.min(1, elapsed / MOVE_MS);
      const flowing = Math.min(1, Math.max(0, (elapsed - MOVE_MS) / POUR_MS));
      const back = Math.min(1, Math.max(0, (elapsed - MOVE_MS - POUR_MS) / MOVE_MS));
      applyPose(this.cylinderGroup, this.cylinderPose, back > 0 ? 1 - back : lift);
      const poured = this.pour.from + (this.pour.to - this.pour.from) * flowing;
      this.setVolume(poured);
      this.setCylinderWater(this.pour.cylinder * (1 - flowing));
      // In the tilted cylinder the water runs to the mouth: only the stream is shown.
      this.cylinderWater.visible = lift < 0.3 && this.cylinder > 0.05;
      const mouth = this.cylinderGroup.localToWorld(MOUTH.clone());
      const surface = (BOTTOM + depthOf(poured * 1000)) * MM;
      this.stream.visible = lift >= 1 && flowing > 0 && flowing < 1;
      this.stream.scale.set(2.2 * MM, Math.max(mouth.y - surface, 0.001), 2.2 * MM);
      this.stream.position.set(mouth.x, (mouth.y + surface) / 2, mouth.z);
      if (back >= 1) {
        this.pour = null;
        this.stream.visible = false;
        this.setCylinderWater(0);
        this.events.onBusy(false);
      }
      this.dirty = true;
    }
    if (this.fly) {
      const k = 1 - Math.exp(-dt * 6);
      this.camera.position.lerp(this.fly.position, k);
      this.controls.target.lerp(this.fly.target, k);
      if (this.camera.position.distanceToSquared(this.fly.position) < 1e-9 && this.controls.target.distanceToSquared(this.fly.target) < 1e-9) {
        this.fly = null;
      }
      this.dirty = true;
    }
    if (this.controls.update()) this.dirty = true;
    if (this.dirty && this.canvas.clientWidth > 0) {
      this.renderer.render(this.scene, this.camera);
      this.dirty = false;
    }
  };

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.water.geometry.dispose();
    for (const item of this.disposables) item.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
