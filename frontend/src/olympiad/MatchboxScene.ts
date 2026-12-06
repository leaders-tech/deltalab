/*
This file draws the experiment of the topic § 2.1 in 3D with three.js: a table, the crumpled matchbox and a wooden ruler
lying on it (the scale on its far edge, like a real school ruler; tilted so that it always touches the box). The student
drags the ruler (mouse, finger or arrow keys) and turns the view. Only as a hint (setZooms) two magnifiers below the
main view look straight down at the left and the right edge of the box where the ruler edge crosses them.
The box shape comes from matchbox.ts through matchboxShape.ts; the scene never prints a size of the box.
Edit this file when the camera, the lights, the magnifiers, or moving the ruler change.
Copy this file as a starting point when another olympiad topic needs its own 3D table.
*/

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { fitView } from "../lab/scene";
import { EDGE_MARGIN, FACES, type Dimension } from "./matchbox";
import { boxPoints, buildBoxGeometry, LENGTH_SPAN, placement, restHeight, restOn, WIDTH_SPAN, type Placement } from "./matchboxShape";
import {
  bottomTexture,
  endTexture,
  labelTexture,
  RULER_END,
  RULER_LENGTH,
  RULER_START,
  RULER_THICKNESS,
  RULER_WIDTH,
  rulerTexture,
  stripTexture,
} from "./matchboxTextures";

/** Where the ruler lies: its zero at `zero` mm along the box, its scale edge at `across` mm across the box. */
export type RulerPlace = { zero: number; across: number };
export type Rect = { x: number; y: number; width: number; height: number };
/** The main view on top and, when they are shown, two magnifiers below it, in CSS pixels from the top left corner of the canvas. */
export type StageLayout = { main: Rect; zooms: [Rect, Rect] | null };

export type MatchboxEvents = {
  onRuler: (dim: Dimension, place: RulerPlace) => void;
  onLayout: (layout: StageLayout) => void;
};

const GAP = 10;
// The camera may tilt from straight down (0) to nearly level (MAX_POLAR); the main view looks almost straight down (#55).
const MIN_POLAR = 0.05;
const MAX_POLAR = 1.35;
export const TOP_VIEW_POLAR = 0.06;
const ZOOM_PX_PER_MM = 18; // the scale of the magnifiers: a half millimetre is 9 pixels
const ZOOM_BEYOND = 3.2; // mm of the box beyond the ruler edge seen in a magnifier; the rest shows the ruler scale

/** The magnifiers take the lower strip of the canvas, the main view the rest. Without magnifiers the main view takes it all. */
export function stageLayout(width: number, height: number, zooms = true): StageLayout {
  if (!zooms) return { main: { x: 0, y: 0, width, height }, zooms: null };
  const zoomHeight = Math.round(Math.min(Math.max(height * 0.38, 150), 280));
  const zoomWidth = Math.floor((width - 3 * GAP) / 2);
  const top = height - zoomHeight - GAP;
  return {
    main: { x: 0, y: 0, width, height: Math.max(1, top - GAP) },
    zooms: [
      { x: GAP, y: top, width: zoomWidth, height: zoomHeight },
      { x: width - GAP - zoomWidth, y: top, width: zoomWidth, height: zoomHeight },
    ],
  };
}

/** The direction from the box to the camera in the main view: almost straight above, the ruler scale on the far side (#55). */
export function topViewDirection(): THREE.Vector3 {
  return new THREE.Vector3(0, Math.cos(TOP_VIEW_POLAR), Math.sin(TOP_VIEW_POLAR));
}

/** At the start the ruler zero is a little left of the box edge: the student decides how to put it. */
export function startPlace(dim: Dimension): RulerPlace {
  return { zero: -6.3, across: Math.round(FACES[dim].span * 0.3) };
}

export function clampPlace(dim: Dimension, place: RulerPlace): RulerPlace {
  const face = FACES[dim];
  return {
    zero: Math.min(Math.max(place.zero, -RULER_LENGTH + 10), face.far(place.across) + 12),
    across: Math.min(Math.max(place.across, EDGE_MARGIN), face.span - EDGE_MARGIN),
  };
}

export class MatchboxScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.005, 5);
  private zoomCameras = [new THREE.OrthographicCamera(), new THREE.OrthographicCamera()];
  private controls: OrbitControls;
  private resizeObserver: ResizeObserver;
  private layout: StageLayout = stageLayout(1, 1);
  private box: THREE.Mesh;
  private ruler = new THREE.Group();
  private rulerHit: THREE.Mesh;
  private placements: Record<Dimension, Placement>;
  private points: Record<Dimension, Float32Array>;
  private zoomsOn = false;
  private places: Record<Dimension, RulerPlace> = { a: startPlace("a"), b: startPlace("b"), c: startPlace("c") };
  private dim: Dimension = "a";
  private turn: { from: THREE.Quaternion; fromPos: THREE.Vector3; start: number } | null = null;
  private fly: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;
  private raycaster = new THREE.Raycaster();
  private drag: { pointer: number; start: THREE.Vector3; from: RulerPlace; plane: THREE.Plane } | null = null;
  private blockedPointer: number | null = null;
  private disposables: { dispose: () => void }[] = [];
  private frame = 0;
  private dirty = true;
  private lastNow = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private events: MatchboxEvents,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.autoClear = false;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d8dc, 0.5));
    // The light is above and in front of the box: shadows fall behind it, never next to the edges being read.
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(0.0, 1.0, 0.42);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -0.18, right: 0.18, top: 0.18, bottom: -0.18, near: 0.2, far: 2 });
    sun.shadow.bias = -0.0002;
    sun.shadow.normalBias = 0.0004;
    sun.shadow.radius = 3;
    this.scene.add(sun);

    const table = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.8), new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.92 }));
    table.position.y = -0.015;
    table.receiveShadow = true;
    this.scene.add(table);
    this.disposables.push(table.geometry, table.material as THREE.Material);

    // The box.
    const geometry = buildBoxGeometry();
    const length = LENGTH_SPAN;
    const width = WIDTH_SPAN;
    const height = FACES.c.far(0) - FACES.c.near(0);
    // The polygon offset pushes the box a little deeper than it is: the sides of the box seen exactly edge-on from above
    // in a magnifier must never show through the ruler lying on it.
    const paper = (map: THREE.Texture) =>
      new THREE.MeshStandardMaterial({ map, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
    const end = paper(endTexture(width, height));
    const materials = [end, end, paper(labelTexture(length, width)), paper(bottomTexture(length, width)), paper(stripTexture(length, height))];
    materials.push(materials[4]);
    this.box = new THREE.Mesh(geometry, materials);
    this.box.matrixAutoUpdate = false;
    this.box.castShadow = true;
    this.box.receiveShadow = true;
    this.scene.add(this.box);
    this.disposables.push(geometry, ...new Set(materials), ...materials.map((m) => m.map!));
    this.placements = { a: placement("a", geometry), b: placement("b", geometry), c: placement("c", geometry) };
    this.points = {
      a: boxPoints(geometry, this.placements.a),
      b: boxPoints(geometry, this.placements.b),
      c: boxPoints(geometry, this.placements.c),
    };

    // The ruler: its zero at the group origin, the scale along its far edge (z = 0), the body in front of it, towards
    // the student: the numbers are below the strokes, as on a real school ruler (#39).
    const mm = 0.001;
    const total = RULER_START + RULER_LENGTH + RULER_END;
    const wood = new THREE.MeshStandardMaterial({ color: 0xd9b57a, roughness: 0.75 });
    const scale = new THREE.MeshStandardMaterial({ map: rulerTexture(), roughness: 0.7 });
    (scale.map as THREE.Texture).anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const body = new THREE.Mesh(new THREE.BoxGeometry(total * mm, RULER_THICKNESS * mm, RULER_WIDTH * mm), [wood, wood, scale, wood, wood, wood]);
    body.position.set(((RULER_LENGTH + RULER_END - RULER_START) / 2) * mm, (RULER_THICKNESS / 2) * mm, (RULER_WIDTH / 2) * mm);
    // The ruler lies on top of everything: it only casts a shadow (receiving one would make stripes on its scale).
    body.castShadow = true;
    // A wider invisible copy makes the ruler easy to catch with a finger.
    this.rulerHit = new THREE.Mesh(new THREE.BoxGeometry(total * mm, 6 * mm, (RULER_WIDTH + 6) * mm), new THREE.MeshBasicMaterial({ visible: false }));
    this.rulerHit.position.copy(body.position);
    this.ruler.add(body, this.rulerHit);
    this.scene.add(this.ruler);
    this.disposables.push(body.geometry, wood, scale, scale.map!, this.rulerHit.geometry, this.rulerHit.material as THREE.Material);

    for (const camera of this.zoomCameras) camera.up.set(0, 0, -1);

    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerUp);
    canvas.addEventListener("keydown", this.onKey);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    // Without magnifiers the student reads the ruler in the main view: the wheel zooms to the place under the cursor (#38).
    this.controls.zoomToCursor = true;
    this.controls.minDistance = 0.04;
    this.controls.maxDistance = 0.6;
    this.controls.minPolarAngle = MIN_POLAR;
    this.controls.maxPolarAngle = MAX_POLAR;
    this.controls.minAzimuthAngle = -1.3;
    this.controls.maxAzimuthAngle = 1.3;
    this.controls.addEventListener("change", () => (this.dirty = true));
    this.controls.addEventListener("start", () => (this.fly = null));

    this.placeBox(this.placements.a);
    this.placeRuler();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
    this.resetView(true);

    // Playwright drags the ruler by its place on the screen; only the dev server exposes this.
    if (import.meta.env.DEV) {
      (canvas as HTMLCanvasElement & { olympDebug?: unknown }).olympDebug = {
        rulerScreenPoint: () => this.rulerScreenPoint(),
        place: () => ({ ...this.places[this.dim] }),
        settled: () => !this.fly && !this.turn,
      };
    }
    this.frame = requestAnimationFrame(this.loop);
  }

  get dimension(): Dimension {
    return this.dim;
  }

  place(dim: Dimension): RulerPlace {
    return { ...this.places[dim] };
  }

  /** Measure another size: the box turns (onto its side for the height) and the camera follows it. */
  setDimension(dim: Dimension): void {
    if (dim === this.dim) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.turn = reduced ? null : { from: this.box.quaternion.clone(), fromPos: this.box.position.clone(), start: performance.now() };
    this.dim = dim;
    if (!this.turn) this.placeBox(this.placements[dim]);
    this.ruler.visible = !this.turn;
    this.placeRuler();
    this.resetView(reduced);
    this.events.onRuler(dim, this.place(dim));
  }

  /** Shows or hides the two magnifiers under the main view. */
  setZooms(on: boolean): void {
    if (on === this.zoomsOn) return;
    this.zoomsOn = on;
    this.resize();
  }

  setAcross(across: number): void {
    this.setPlace({ ...this.places[this.dim], across });
  }

  private setPlace(place: RulerPlace): void {
    const next = clampPlace(this.dim, place);
    this.places[this.dim] = next;
    this.placeRuler();
    this.events.onRuler(this.dim, { ...next });
  }

  private placeBox(p: Placement): void {
    this.box.quaternion.copy(p.quaternion);
    this.box.position.copy(p.position);
    this.box.updateMatrix();
    this.dirty = true;
  }

  private placeRuler(): void {
    const p = this.placements[this.dim];
    const place = this.places[this.dim];
    const x = p.worldX(place.zero);
    const z = p.worldZ(place.across);
    const mm = 0.001;
    // The ruler lies on the box like a tangent: tilted along and across so that it touches the box (#40).
    const rest = restOn(this.points[this.dim], {
      minX: x - RULER_START * mm,
      maxX: x + (RULER_LENGTH + RULER_END) * mm,
      minZ: z,
      maxZ: z + RULER_WIDTH * mm,
    }) ?? { x, z, y: p.bounds.max.y, slopeX: 0, slopeZ: 0 };
    const alongAxis = new THREE.Vector3(1, rest.slopeX, 0).normalize();
    const upAxis = new THREE.Vector3(-rest.slopeX, 1, -rest.slopeZ).normalize();
    const acrossAxis = new THREE.Vector3().crossVectors(alongAxis, upAxis);
    this.ruler.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(alongAxis, upAxis, acrossAxis));
    // A hair above the box, so that the box never shows through the ruler.
    this.ruler.position.set(x, restHeight(rest, x, z) + 0.00005, z);
    this.dirty = true;
  }

  /** Main camera: the box and the ruler on it, seen from above (the "Вид сверху" button, #55). */
  private framing(): { position: THREE.Vector3; target: THREE.Vector3 } {
    const p = this.placements[this.dim];
    const b = p.bounds;
    // Only the part of the ruler with the numbers: the rest of it may go out of the picture.
    const rulerFront = p.worldZ(this.places[this.dim].across) + 0.012;
    const points: THREE.Vector3[] = [];
    for (const x of [b.min.x - 0.014, b.max.x + 0.014]) {
      for (const y of [0, b.max.y + 0.002]) {
        for (const z of [b.min.z - 0.005, Math.max(b.max.z, rulerFront) + 0.003]) points.push(new THREE.Vector3(x, y, z));
      }
    }
    const direction = topViewDirection();
    const { target, distance } = fitView(points, direction, this.camera.fov, Math.max(0.6, this.camera.aspect));
    return { position: target.clone().add(direction.multiplyScalar(distance * 1.06)), target };
  }

  resetView(instant = false): void {
    const goal = this.framing();
    if (instant) {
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
    this.layout = stageLayout(width, height, this.zoomsOn);
    this.camera.aspect = this.layout.main.width / this.layout.main.height;
    this.camera.updateProjectionMatrix();
    this.events.onLayout(this.layout);
    this.resetView(true);
  }

  /** The two magnifiers look straight down at the box edges where the ruler edge crosses them. */
  private aimZooms(): void {
    if (!this.layout.zooms) return;
    const p = this.placements[this.dim];
    const place = this.places[this.dim];
    const face = FACES[this.dim];
    const edges = [face.near(place.across), face.far(place.across)];
    const z = p.worldZ(place.across);
    edges.forEach((edge, i) => {
      const camera = this.zoomCameras[i];
      const rect = this.layout.zooms![i];
      const halfWidth = rect.width / 2 / ZOOM_PX_PER_MM / 1000;
      const halfHeight = rect.height / 2 / ZOOM_PX_PER_MM / 1000;
      // The window sits on a whole millimetre near the edge plus a fixed shift, so its middle never gives the answer away.
      const x = p.worldX(Math.round(edge) + 0.35);
      // The top of the window shows the box beyond the ruler edge, the rest the ruler scale with its numbers.
      const centreZ = z - ZOOM_BEYOND / 1000 + halfHeight;
      Object.assign(camera, { left: -halfWidth, right: halfWidth, top: halfHeight, bottom: -halfHeight, near: 0.01, far: 1 });
      camera.position.set(x, 0.3, centreZ);
      camera.lookAt(x, 0, centreZ);
      camera.updateProjectionMatrix();
    });
  }

  private loop = (now: number): void => {
    this.frame = requestAnimationFrame(this.loop);
    const dt = this.lastNow ? Math.min(0.1, (now - this.lastNow) / 1000) : 0;
    this.lastNow = now;
    if (this.turn) {
      const k = Math.min(1, (now - this.turn.start) / 500);
      const ease = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      const goal = this.placements[this.dim];
      this.box.quaternion.copy(this.turn.from).slerp(goal.quaternion, ease);
      this.box.position.lerpVectors(this.turn.fromPos, goal.position, ease);
      // Lift the box a little while it turns, so it does not go through the table.
      this.box.position.y += Math.sin(Math.PI * ease) * 0.012;
      this.box.updateMatrix();
      if (k >= 1) {
        this.turn = null;
        this.placeBox(goal);
        this.ruler.visible = true;
      }
      this.dirty = true;
    }
    if (this.fly && !this.drag) {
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
      this.draw();
      this.dirty = false;
    }
  };

  private viewport(rect: Rect): void {
    const y = this.canvas.clientHeight - rect.y - rect.height;
    this.renderer.setViewport(rect.x, y, rect.width, rect.height);
    this.renderer.setScissor(rect.x, y, rect.width, rect.height);
  }

  private draw(): void {
    const r = this.renderer;
    r.setScissorTest(false);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.setScissorTest(true);
    this.viewport(this.layout.main);
    r.render(this.scene, this.camera);
    if (this.turn || !this.layout.zooms) return;
    this.aimZooms();
    this.layout.zooms.forEach((rect, i) => {
      this.viewport(rect);
      r.setClearColor(0xffffff, 1);
      r.clear();
      r.render(this.scene, this.zoomCameras[i]);
    });
  }

  private pointerAt(event: PointerEvent): { x: number; y: number; inMain: boolean } {
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const main = this.layout.main;
    return { x, y, inMain: y >= main.y && y <= main.y + main.height };
  }

  private aim(x: number, y: number): void {
    const main = this.layout.main;
    const ndc = new THREE.Vector2(((x - main.x) / main.width) * 2 - 1, -((y - main.y) / main.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    const at = this.pointerAt(event);
    if (!at.inMain) {
      // The magnifiers do not turn the main view.
      this.controls.enabled = false;
      this.blockedPointer = event.pointerId;
      return;
    }
    if (!this.ruler.visible) return;
    this.aim(at.x, at.y);
    const hit = this.raycaster.intersectObject(this.rulerHit, false)[0];
    if (!hit) return;
    event.preventDefault();
    this.canvas.focus({ preventScroll: true });
    this.controls.enabled = false;
    this.canvas.setPointerCapture(event.pointerId);
    this.canvas.style.cursor = "grabbing";
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.ruler.position.y);
    const start = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(plane, start)) return;
    this.drag = { pointer: event.pointerId, start, from: { ...this.places[this.dim] }, plane };
  };

  private onPointerMove = (event: PointerEvent): void => {
    const at = this.pointerAt(event);
    if (this.drag && this.drag.pointer === event.pointerId) {
      this.aim(at.x, at.y);
      const point = new THREE.Vector3();
      if (!this.raycaster.ray.intersectPlane(this.drag.plane, point)) return;
      const p = this.placements[this.dim];
      const z = p.worldZ(this.drag.from.across) + point.z - this.drag.start.z;
      this.setPlace({ zero: this.drag.from.zero + (point.x - this.drag.start.x) * 1000, across: p.acrossAt(z) });
      return;
    }
    if (event.pointerType === "mouse" && event.buttons === 0 && at.inMain && this.ruler.visible) {
      this.aim(at.x, at.y);
      this.canvas.style.cursor = this.raycaster.intersectObject(this.rulerHit, false).length ? "grab" : "";
    }
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (this.drag && this.drag.pointer === event.pointerId) {
      this.drag = null;
      this.canvas.style.cursor = "grab";
    }
    if (this.blockedPointer === event.pointerId) this.blockedPointer = null;
    this.controls.enabled = true;
  };

  /** Arrows: ←/→ slide the ruler by 0.1 mm (Shift: 1 mm), ↑/↓ move it across the box by 0.5 mm (Shift: 2 mm). */
  private onKey = (event: KeyboardEvent): void => {
    const place = this.places[this.dim];
    const big = event.shiftKey;
    const p = this.placements[this.dim];
    // ↑ moves the ruler away from the student on the screen, whichever way the box is turned.
    const away = p.acrossAt(p.worldZ(place.across) - 0.001) - place.across;
    const steps: Record<string, RulerPlace> = {
      ArrowLeft: { zero: place.zero - (big ? 1 : 0.1), across: place.across },
      ArrowRight: { zero: place.zero + (big ? 1 : 0.1), across: place.across },
      ArrowUp: { zero: place.zero, across: place.across + away * (big ? 2 : 0.5) },
      ArrowDown: { zero: place.zero, across: place.across - away * (big ? 2 : 0.5) },
    };
    if (!steps[event.key] || !this.ruler.visible) return;
    event.preventDefault();
    this.setPlace(steps[event.key]);
  };

  /** A point on the ruler body on the screen (CSS pixels from the canvas corner), for browser tests. */
  private rulerScreenPoint(): { x: number; y: number } {
    const main = this.layout.main;
    const point = this.ruler.localToWorld(new THREE.Vector3(0.03, 0.0016, 0.012)).project(this.camera);
    return { x: main.x + ((point.x + 1) / 2) * main.width, y: main.y + ((1 - point.y) / 2) * main.height };
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerUp);
    this.canvas.removeEventListener("keydown", this.onKey);
    this.controls.dispose();
    for (const item of this.disposables) item.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
