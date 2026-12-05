/*
This file draws the experiment of the topic § 2.2 in 3D with three.js: a table, a glass vase of a curved shape, a
measuring cylinder with 40 ml of water and a 20 cm school ruler standing on the table next to the vase. A pour moves
40 ml from the cylinder into the vase (the cylinder is filled again for the next portion). The water level comes from
vase.ts; the scene never prints it: the student reads it on the ruler. "Глаза на уровень воды" puts the eye level with
the water, as a careful experimenter does.
Edit this file when the camera, the lights, the glass, the water or the pouring change.
Copy this file as a starting point when another olympiad topic needs its own 3D table.
*/

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { fitView } from "../lab/scene";
import { RULER_END, RULER_START, RULER_THICKNESS, RULER_WIDTH, rulerTexture } from "./matchboxTextures";
import { BOTTOM, depthOf, INNER_HEIGHT, innerRadius, OUTER_MAX, PORTION_ML, WALL } from "./vase";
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
const POUR_MS = 900;
const REFILL_MS = 350;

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
  private waterMaterial: THREE.Material;
  private disposables: { dispose: () => void }[] = [];
  private portions = 0;
  /** Water in the vase now, ml; it differs from portions × 40 only while pouring. */
  private volume = 0;
  private pour: { from: number; to: number; start: number } | null = null;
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

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d8dc, 0.55));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(0.25, 1.0, 0.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -0.25, right: 0.25, top: 0.3, bottom: -0.25, near: 0.2, far: 2.5 });
    sun.shadow.bias = -0.0002;
    sun.shadow.radius = 3;
    this.scene.add(sun);

    const table = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.8), new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.92 }));
    table.position.y = -0.015;
    table.receiveShadow = true;
    this.scene.add(table);
    this.track(table.geometry, table.material as THREE.Material);

    // Glass: the back faces first, then the water, then the front faces, so the water is seen through the glass.
    const glassGeometry = new THREE.LatheGeometry(glassOutline(), 96);
    const glass = (side: THREE.Side) =>
      new THREE.MeshPhysicalMaterial({
        color: 0xeef8ff,
        roughness: 0.05,
        metalness: 0,
        transparent: true,
        opacity: 0.2,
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

    this.waterMaterial = new THREE.MeshPhysicalMaterial({ color: 0x8cc8ea, roughness: 0.15, transparent: true, opacity: 0.55, depthWrite: false });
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
    this.scene.add(this.water, this.meniscus, this.stream);
    this.track(this.waterMaterial, this.meniscus.geometry, this.meniscus.material as THREE.Material, this.stream.geometry);

    this.buildRuler();
    this.cylinderWater = this.buildCylinder();
    this.setCylinderWater(PORTION_ML);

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
        level: () => BOTTOM + depthOf(this.volume * 1000),
        settled: () => !this.pour && !this.fly,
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
    const group = new THREE.Group();
    group.position.set(CYL.x * MM, 0, CYL.z * MM);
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

  private setCylinderWater(ml: number): void {
    const height = Math.max(ml * CYL_MM_PER_ML, 0.01);
    this.cylinderWater.scale.set(MM, height * MM, MM);
    this.cylinderWater.position.y = (CYL.bottom + height / 2) * MM;
    this.cylinderWater.visible = ml > 0.05;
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

  /** The water in the vase after `portions` portions; `animate` pours the last one from the cylinder. */
  setPortions(portions: number, animate: boolean): void {
    const target = portions * PORTION_ML;
    this.portions = portions;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (animate && !reduced && target > this.volume) {
      this.pour = { from: this.volume, to: target, start: performance.now() };
      this.events.onBusy(true);
    } else {
      this.pour = null;
      this.stream.visible = false;
      this.setVolume(target);
      this.setCylinderWater(PORTION_ML);
      this.events.onBusy(false);
    }
  }

  /** Main camera: the vase, the ruler and the cylinder, from the front and a little above. */
  private framing(): { position: THREE.Vector3; target: THREE.Vector3 } {
    const points: THREE.Vector3[] = [];
    const top = (BOTTOM + INNER_HEIGHT + 4) * MM;
    for (const x of [(CYL.x - 25) * MM, (RULER_X + RULER_WIDTH + 2) * MM]) {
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
    const y = (BOTTOM + depthOf(this.portions * PORTION_ML * 1000)) * MM;
    const target = new THREE.Vector3((OUTER_MAX - 4) * MM, y, 0);
    this.flyTo({ position: target.clone().add(new THREE.Vector3(0, 0, 0.15)), target }, false);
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
    if (this.pour) {
      const elapsed = now - this.pour.start;
      const k = Math.min(1, elapsed / POUR_MS);
      const poured = this.pour.from + (this.pour.to - this.pour.from) * k;
      this.setVolume(poured);
      const share = (this.pour.to - poured) / PORTION_ML;
      this.setCylinderWater(k < 1 ? PORTION_ML * Math.min(share, 1) : PORTION_ML * Math.min((elapsed - POUR_MS) / REFILL_MS, 1));
      // A thin stream falls from above the rim to the water while pouring.
      const surface = BOTTOM + depthOf(poured * 1000);
      const from = BOTTOM + INNER_HEIGHT + 30;
      this.stream.visible = k < 1;
      this.stream.scale.set(2 * MM, (from - surface) * MM, 2 * MM);
      this.stream.position.set(-6 * MM, ((from + surface) / 2) * MM, 0);
      if (elapsed >= POUR_MS + REFILL_MS) {
        this.pour = null;
        this.setCylinderWater(PORTION_ML);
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
