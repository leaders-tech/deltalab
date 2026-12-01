/*
This file draws the pendulum lab in 3D with three.js: the table, the camera, the swinging string and ball, and dragging the ball.
The thread is straight while the ball pulls it tight and bends like a real one when the ball is lifted (thread.ts).
The equipment on the table and its drag-and-drop assembly live in bench.ts; their 3D models in equipment.ts.
Edit this file when the camera, the table, the lights, or dragging the ball change. The physics itself lives in physics.ts.
Copy this file as a starting point when another experiment needs its own 3D scene.
*/

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { BOBS, HOOK, ROD_HEIGHT } from "./physics";
import type { PlaceOptions, Setup, SetupItemId } from "./state";
import { Bench } from "./bench";
import { ROD_Z, TABLE, makeBallMaterial, type PartId } from "./equipment";
import { Thread } from "./thread";

const THREAD_RADIUS = 0.0008; // m, drawn a little thicker than a real thread so it stays visible
const UP = new THREE.Vector3(0, 1, 0);

export type SceneEvents = {
  onGrab: () => void;
  /** The hand moves the ball centre to (x, y): metres from the suspension point in the swing plane, y up. */
  onDrag: (x: number, y: number) => void;
  onRelease: () => void;
  onPlace: (item: SetupItemId, options: PlaceOptions) => void;
  onRemove: (item: SetupItemId) => void;
  onHint: (text: string) => void;
  /** The label next to the mouse: the name of the piece under it, or null. x and y are canvas pixels. */
  onHover: (label: string | null, x: number, y: number) => void;
};

/** Camera distance and target that fit all points into the view from the given direction. */
export function fitView(points: THREE.Vector3[], direction: THREE.Vector3, fovDegrees: number, aspect: number) {
  const target = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
  const dir = direction.clone().normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize();
  const up = dir.clone().cross(right).normalize();
  const tanV = Math.tan((fovDegrees * Math.PI) / 360);
  const tanH = tanV * aspect;
  let distance = 0;
  for (const p of points) {
    const q = p.clone().sub(target);
    const towardCamera = q.dot(dir);
    distance = Math.max(distance, towardCamera + Math.abs(q.dot(right)) / tanH, towardCamera + Math.abs(q.dot(up)) / tanV);
  }
  return { target, distance };
}

/** The eight corners of a box given by two opposite corners. */
function corners(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): THREE.Vector3[] {
  const result: THREE.Vector3[] = [];
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) result.push(new THREE.Vector3(x, y, z));
  return result;
}

export class LabScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.02, 30);
  private controls: OrbitControls;
  private resizeObserver: ResizeObserver;
  private materials: Record<string, THREE.Material>;
  readonly bench: Bench;
  private setup: Setup | null = null;
  private assembling = false;
  private swing = new THREE.Group();
  private stringMesh: THREE.Mesh;
  private bentString: THREE.Mesh; // the thread while it is slack and bent
  private thread = new Thread();
  private stringHit: THREE.Mesh;
  private hookMesh: THREE.Mesh;
  private ball: THREE.Mesh;
  private hitBall: THREE.Mesh;
  private ballMaterial: THREE.MeshPhysicalMaterial | null = null;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragging: number | null = null; // pointer that swings the ball
  private carrying: number | null = null; // pointer that carries a piece of equipment
  private hovering = false;
  private hoverLabel: string | null = null;
  private theta = 0;
  /** Where the ball centre is while the thread is slack (from the suspension point), null while it is tight. */
  private slack: THREE.Vector3 | null = null;
  private stretch = 0; // m, the thread is a little longer for a moment after it snaps tight
  private grabOffset = new THREE.Vector3(); // from the pointer to the ball centre, so a grab does not make the ball jump
  private fly: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;
  private dirty = true;
  private lastNow = 0;
  draggable = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private events: SceneEvents,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d8dc, 0.45));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(0.8, 2.6, 1.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -1.2;
    sun.shadow.camera.right = 1.2;
    sun.shadow.camera.top = 1.2;
    sun.shadow.camera.bottom = -1.2;
    sun.shadow.camera.far = 6;
    sun.shadow.bias = -0.0004;
    sun.shadow.radius = 4;
    this.scene.add(sun);

    this.materials = {
      table: new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.85 }),
      tableEdge: new THREE.MeshStandardMaterial({ color: 0xcfc6b6, roughness: 0.8 }),
      alu: new THREE.MeshStandardMaterial({ color: 0xdfe1e4, metalness: 0.85, roughness: 0.22 }),
      thread: new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.6 }),
      hidden: new THREE.MeshBasicMaterial({ visible: false }),
    };

    // The table: always there. Its back part holds the stand while it lies on its side.
    const table = new THREE.Mesh(new THREE.BoxGeometry(TABLE.width, 0.04, TABLE.depth), this.materials.table);
    table.position.set(0, -0.02, TABLE.centerZ);
    table.receiveShadow = true;
    this.scene.add(table);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(TABLE.width, 0.012, TABLE.depth), this.materials.tableEdge);
    edge.position.set(0, -0.046, TABLE.centerZ);
    this.scene.add(edge);

    // The swinging part. Its pieces are shown only when the string and the ball are in place.
    this.stringMesh = new THREE.Mesh(new THREE.CylinderGeometry(THREAD_RADIUS, THREAD_RADIUS, 1, 6), this.materials.thread);
    this.stringMesh.castShadow = true;
    this.bentString = new THREE.Mesh(new THREE.BufferGeometry(), this.materials.thread);
    this.bentString.castShadow = true;
    this.bentString.visible = false;
    // A thick invisible copy of the string, so the string can be caught with the mouse to take it off.
    this.stringHit = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1, 6), this.materials.hidden);
    this.hookMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, HOOK, 8), this.materials.alu);
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32));
    this.ball.castShadow = true;
    this.hitBall = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), this.materials.hidden);
    this.swing.add(this.stringMesh, this.bentString, this.stringHit, this.hookMesh, this.ball, this.hitBall);
    this.scene.add(this.swing);

    this.bench = new Bench(
      this.scene,
      this.camera,
      canvas,
      {
        onPlace: (item, options) => this.events.onPlace(item, options),
        onRemove: (item) => this.events.onRemove(item),
        onHint: (text) => this.events.onHint(text),
      },
      () => this.ball.getWorldPosition(new THREE.Vector3()),
    );
    this.bench.addAlias(this.stringHit, "string");

    // Listen before OrbitControls so a press on the ball or on equipment can switch the camera controls off first.
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerCancel);
    canvas.addEventListener("pointerleave", this.onPointerLeave);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.minDistance = 0.45;
    this.controls.maxDistance = 4.2;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = 1.62;
    this.controls.minAzimuthAngle = -1.25;
    this.controls.maxAzimuthAngle = 1.25;
    this.controls.addEventListener("change", () => {
      this.dirty = true;
    });
    // When the student turns the camera, stop any automatic camera move.
    this.controls.addEventListener("start", () => {
      this.fly = null;
    });

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
    this.resetView(true);

    // Playwright tests drag equipment by its place on the screen; only the dev server exposes this.
    if (import.meta.env.DEV) {
      (canvas as HTMLCanvasElement & { labDebug?: unknown }).labDebug = {
        screenPoint: (id: PartId) => this.bench.screenPoint(id),
        mountScreenPoint: (id: PartId) => this.bench.mountScreenPoint(id),
        settled: () => !this.fly && !this.bench.isDragging,
      };
    }
  }

  private resize(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (!width || !height) {
      return;
    }
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.assembling) this.resetView(true);
    this.dirty = true;
  }

  /** Height range the camera should show for the current setup while measuring. */
  private frame(): { centre: number; height: number } {
    const s = this.setup;
    if (!s || !s.stand) {
      return { centre: 0.25, height: 0.7 };
    }
    const top = Math.max(s.clamp ? s.clampHeight + 0.08 : ROD_HEIGHT * 0.6, 0.4);
    return { centre: top / 2, height: top + 0.15 };
  }

  /** While assembling: the whole working area of the table, the lying equipment, and the setup. */
  private benchFraming(): { position: THREE.Vector3; target: THREE.Vector3 } {
    const s = this.setup;
    const points = corners(-0.47, 0, 0.03, 0.42, 0.05, 0.27); // the strip with the small equipment
    points.push(new THREE.Vector3(0, -0.07, 0.4)); // room below the front edge for the hint at the bottom of the window
    if (!s?.stand) {
      points.push(...corners(-0.7, 0, -0.52, -0.46, 0.3, -0.2)); // the foot of the stand waiting at the back
      points.push(...corners(-0.1, 0, -0.46, 0.1, 0, -0.2)); // the mark where it must stand
    } else {
      const top = s.clamp ? s.clampHeight + 0.1 : 1.0;
      points.push(...corners(-0.12, 0, ROD_Z - 0.16, 0.12, top, 0.05));
    }
    // Seen from higher up than while measuring: tall things look shorter, the table and the small parts look bigger.
    const azimuth = 0.32;
    const elevation = 0.68;
    const direction = new THREE.Vector3(Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), Math.cos(azimuth) * Math.cos(elevation));
    const { target, distance } = fitView(points, direction, this.camera.fov, Math.max(0.5, this.camera.aspect));
    return { position: target.clone().add(direction.multiplyScalar(distance * 1.04)), target };
  }

  /** Camera position and target that show the whole setup from the front and a little to the side. */
  private framing(): { position: THREE.Vector3; target: THREE.Vector3 } {
    if (this.assembling) return this.benchFraming();
    const { centre, height } = this.frame();
    const fov = (this.camera.fov * Math.PI) / 180;
    const fitHeight = height / (2 * Math.tan(fov / 2));
    const fitWidth = (height * 0.9) / (2 * Math.tan(fov / 2) * Math.max(0.6, this.camera.aspect));
    const distance = Math.max(fitHeight, fitWidth) * 1.08;
    const azimuth = 0.38;
    const elevation = 0.12;
    const target = new THREE.Vector3(0, centre, -0.05);
    const position = new THREE.Vector3(
      Math.sin(azimuth) * Math.cos(elevation) * distance,
      centre + Math.sin(elevation) * distance,
      Math.cos(azimuth) * Math.cos(elevation) * distance - 0.05,
    );
    return { position, target };
  }

  /** Move the camera to the front view: at once, or smoothly. */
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

  /** Assembling (stage 1): equipment can be dragged and the camera shows the whole table. */
  setAssembling(on: boolean): void {
    if (on === this.assembling) return;
    this.assembling = on;
    this.bench.assembling = on;
    if (!on) {
      this.bench.cancel();
      this.events.onHover(null, 0, 0);
    }
    // Right after the page opens there is nothing to fly from yet.
    this.resetView(this.lastNow === 0);
  }

  setSetup(setup: Setup): void {
    const previous = this.setup;
    this.setup = setup;
    this.bench.setSetup(setup);
    if (setup.bob) {
      if (!previous || previous.bob !== setup.bob) {
        this.ballMaterial?.dispose();
        this.ballMaterial = makeBallMaterial(setup.bob);
        this.ball.material = this.ballMaterial;
      }
    }
    if (!previous || previous.stand !== setup.stand || previous.clamp !== setup.clamp || previous.clampHeight !== setup.clampHeight) {
      this.resetView(!previous);
    }
    this.dirty = true;
  }

  /** The ball on the tight thread at the angle theta (radians from the vertical). */
  setTheta(theta: number): void {
    if (theta !== this.theta || this.slack) {
      this.theta = theta;
      this.slack = null;
      this.dirty = true;
    }
  }

  /** The thread is this much longer for a moment after it snapped tight, m (ThreadSpring in physics.ts). */
  setStretch(stretch: number): void {
    if (stretch !== this.stretch) {
      this.stretch = stretch;
      this.dirty = true;
    }
  }

  /** The ball on a slack thread, its centre at (x, y) metres from the suspension point in the swing plane. */
  setSlack(x: number, y: number): void {
    if (!this.slack) this.slack = new THREE.Vector3();
    this.slack.set(x, y, 0);
    this.dirty = true;
  }

  /** Put a cylinder of height 1 along the line from a to b. */
  private static along(mesh: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3): void {
    const direction = b.clone().sub(a);
    const length = direction.length();
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.scale.set(1, Math.max(0.0001, length), 1);
    if (length > 1e-9) mesh.quaternion.setFromUnitVectors(UP, direction.divideScalar(length));
  }

  /** Put the string and the ball where the (maybe still moving) setup says. */
  private drawSwing(now: number, dt: number): void {
    const view = this.bench.view();
    if (!view) return;
    const pivot = new THREE.Vector3(0, view.clampHeight, 0);
    const shown = this.bench.stringShown(now);
    const bob = view.bob ? BOBS[view.bob] : null;
    const ballShown = !!bob && this.bench.ballShown() && shown >= 1;
    const r = bob ? bob.diameter / 2 : 0;
    const hook = HOOK + r; // from the end of the thread to the ball centre
    const ball = pivot.clone();
    if (!ballShown) {
      // No ball yet: the thread hangs straight down while it unrolls.
      ball.y -= view.stringLength * shown;
      this.thread.calm();
      this.thread.setStraight(pivot, ball, 0);
    } else if (this.slack) {
      ball.add(this.slack);
      this.thread.step(dt, pivot, ball, view.stringLength, hook);
    } else {
      const d = view.stringLength + this.stretch + hook;
      ball.add(new THREE.Vector3(Math.sin(this.theta) * d, -Math.cos(this.theta) * d, 0));
      this.thread.setStraight(pivot, ball, hook, dt);
    }
    const end = this.thread.end;
    this.stringMesh.visible = shown > 0 && this.thread.straight;
    LabScene.along(this.stringMesh, pivot, end);
    this.bentString.visible = shown > 0 && !this.thread.straight;
    if (this.bentString.visible) {
      this.bentString.geometry.dispose();
      const curve = new THREE.CatmullRomCurve3(this.thread.points, false, "centripetal");
      this.bentString.geometry = new THREE.TubeGeometry(curve, 64, THREAD_RADIUS, 6, false);
    }
    this.stringHit.visible = shown > 0;
    LabScene.along(this.stringHit, pivot, end);
    this.hookMesh.visible = ballShown;
    this.ball.visible = ballShown;
    this.hitBall.visible = false;
    if (bob) {
      // The hook is rigid: it sticks out of the ball towards the end of the thread.
      const towardBall = ball.clone().sub(end);
      if (towardBall.lengthSq() < 1e-12) towardBall.set(0, -1, 0);
      towardBall.setLength(HOOK);
      LabScene.along(this.hookMesh, end, end.clone().add(towardBall));
      this.hookMesh.scale.y = 1; // its geometry already has the hook's length
      this.ball.position.copy(ball);
      this.ball.scale.setScalar(r);
      this.hitBall.scale.setScalar(Math.max(0.035, r * 2.2));
      this.hitBall.position.copy(this.ball.position);
    }
  }

  /** Draw a frame if something changed. Returns true while an animation still runs. */
  render(now: number): boolean {
    const dt = this.lastNow ? Math.min(0.1, (now - this.lastNow) / 1000) : 0;
    this.lastNow = now;
    let animating = this.bench.update(now, dt);
    this.drawSwing(now, dt);
    if (this.slack || !this.thread.straight) animating = true; // the slack or still trembling thread keeps moving
    if (this.fly && this.dragging === null && this.carrying === null) {
      // The same flight time on fast and slow computers.
      const k = 1 - Math.exp(-dt * 6);
      this.camera.position.lerp(this.fly.position, k);
      this.controls.target.lerp(this.fly.target, k);
      if (this.camera.position.distanceToSquared(this.fly.position) < 1e-6 && this.controls.target.distanceToSquared(this.fly.target) < 1e-6) {
        this.camera.position.copy(this.fly.position);
        this.controls.target.copy(this.fly.target);
        this.fly = null;
      }
      animating = true;
    }
    if (this.controls.update() || animating) {
      this.dirty = true;
    }
    if (this.dirty && this.canvas.clientWidth > 0) {
      this.renderer.render(this.scene, this.camera);
      this.dirty = false;
    }
    return animating;
  }

  private aim(event: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
  }

  private localXY(event: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  private hitsBall(event: PointerEvent): boolean {
    if (!this.draggable || !this.ball.visible) {
      return false;
    }
    this.aim(event);
    return this.raycaster.intersectObject(this.hitBall, false).length > 0;
  }

  /** The pointer in the swing plane z = 0, from the suspension point. */
  private pointerPoint(event: PointerEvent): THREE.Vector3 | null {
    this.aim(event);
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const point = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(plane, point) || !this.setup) {
      return null;
    }
    return point.sub(new THREE.Vector3(0, this.setup.clampHeight, 0));
  }

  /** Tell the engine where the hand moves the ball centre. */
  private dragTo(event: PointerEvent): void {
    const point = this.pointerPoint(event);
    if (point) this.events.onDrag(point.x + this.grabOffset.x, point.y + this.grabOffset.y);
  }

  private setHover(label: string | null, event: PointerEvent | null): void {
    const { x, y } = event ? this.localXY(event) : { x: 0, y: 0 };
    if (label !== this.hoverLabel || label) this.events.onHover(label, x, y);
    this.hoverLabel = label;
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) {
      return;
    }
    if (this.hitsBall(event)) {
      event.preventDefault();
      this.controls.enabled = false;
      this.dragging = event.pointerId;
      this.canvas.setPointerCapture(event.pointerId);
      this.canvas.style.cursor = "grabbing";
      this.setHover(null, null);
      this.events.onGrab();
      const point = this.pointerPoint(event);
      const centre = this.ball.position.clone().sub(new THREE.Vector3(0, this.setup?.clampHeight ?? 0, 0));
      this.grabOffset.copy(point ? centre.sub(point) : new THREE.Vector3());
      this.grabOffset.z = 0;
      this.dragTo(event);
      return;
    }
    if (!this.assembling) {
      return;
    }
    this.aim(event);
    const picked = this.bench.pick(this.raycaster);
    if (!picked) {
      return;
    }
    // A press on equipment never turns the camera, even when the piece cannot be picked up.
    event.preventDefault();
    this.controls.enabled = false;
    this.carrying = event.pointerId;
    this.canvas.setPointerCapture(event.pointerId);
    this.setHover(null, null);
    const { x, y } = this.localXY(event);
    if (this.bench.begin(picked.id, picked.point, this.raycaster, x, y)) {
      this.canvas.style.cursor = "grabbing";
    }
    this.dirty = true;
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (this.dragging === event.pointerId) {
      this.dragTo(event);
      return;
    }
    if (this.carrying === event.pointerId) {
      this.aim(event);
      const { x, y } = this.localXY(event);
      this.bench.move(this.raycaster, x, y);
      this.dirty = true;
      return;
    }
    if (event.pointerType === "mouse" && event.buttons === 0) {
      const overBall = this.hitsBall(event);
      let part: PartId | null = null;
      if (!overBall && this.assembling) {
        this.aim(event);
        part = this.bench.pick(this.raycaster)?.id ?? null;
      }
      const over = overBall || part !== null;
      if (over !== this.hovering) {
        this.hovering = over;
        this.canvas.style.cursor = over ? "grab" : "";
      }
      this.setHover(part ? this.bench.label(part) : null, event);
    }
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (this.carrying === event.pointerId) {
      this.carrying = null;
      this.bench.end();
      this.controls.enabled = true;
      this.canvas.style.cursor = "";
      this.hovering = false;
      this.dirty = true;
      return;
    }
    if (this.dragging !== event.pointerId) {
      return;
    }
    this.dragging = null;
    this.controls.enabled = true;
    this.canvas.style.cursor = this.hovering ? "grab" : "";
    this.events.onRelease();
  };

  private onPointerCancel = (event: PointerEvent): void => {
    if (this.carrying === event.pointerId) {
      this.carrying = null;
      this.bench.cancel();
      this.controls.enabled = true;
      this.canvas.style.cursor = "";
      return;
    }
    this.onPointerUp(event);
  };

  private onPointerLeave = (): void => {
    if (this.dragging === null && this.carrying === null) {
      if (this.hovering) {
        this.hovering = false;
        this.canvas.style.cursor = "";
      }
      this.setHover(null, null);
    }
  };

  get isDragging(): boolean {
    return this.dragging !== null;
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerCancel);
    this.canvas.removeEventListener("pointerleave", this.onPointerLeave);
    this.controls.dispose();
    this.bench.dispose();
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) object.geometry.dispose();
    });
    Object.values(this.materials).forEach((material) => material.dispose());
    this.ballMaterial?.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
