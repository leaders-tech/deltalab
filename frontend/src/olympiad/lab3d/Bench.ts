/*
This file is the 3D lab table for the topics of the olympiad section: a dark bench, the light, the camera the student
can turn, and the objects on it (LabBody.ts, Vessel.ts). The student holds the mouse button on an object to take it,
carries it where he likes, leans it with the arrow keys (Shift: slowly), turns it round with Q and E, raises and lowers
it with the wheel or PageUp and PageDown, and lets go of the button to put it down: it falls to the table and stands
upright. Parts of an object that are made to be pressed (the keys of a calculator) are pressed, not carried. Water runs
by the physics of fluid.ts: it leaves a tilted vessel over the lowest point of the rim, flies as a stream and ends in
another vessel, on the glass or on the table, where it makes a puddle.
Edit this file when the controls, the light or the way things move on the table change.
Copy this file as a starting point for the table of another topic (VaseScene.ts is an example).
*/

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { fall } from "./fluid";
import { keepOnTable, LabBody, LEAN_SPEED, LEAN_SPEED_FINE, MM, separate, shove, TURN_SPEED } from "./LabBody";
import { Vessel, type Outflow } from "./Vessel";

export type BenchOptions = {
  /** The table: width, depth, colour. Metres. */
  table: { width: number; depth: number; color: number };
  /** Between the arrival of the last motion and the report that things are quiet again, seconds. */
  calm?: number;
};

export type BenchEvents = {
  /** Everything stands still again after something moved or poured. */
  onCalm?: () => void;
  /** The body in the hand changed (null: the hand is empty). */
  onHold?: (name: string | null) => void;
};

const HOLD_HEIGHT_MAX = 0.3;

type Puddle = { x: number; z: number; ml: number; mesh: THREE.Mesh };

export abstract class Bench {
  protected renderer: THREE.WebGLRenderer;
  protected scene = new THREE.Scene();
  protected camera = new THREE.PerspectiveCamera(30, 1, 0.005, 5);
  protected controls: OrbitControls;
  protected bodies: LabBody[] = [];
  protected vessels: Vessel[] = [];
  protected held: LabBody | null = null;
  protected disposables: { dispose: () => void }[] = [];
  protected dirty = true;
  private resizeObserver: ResizeObserver;
  private frame = 0;
  private lastNow = 0;
  private fly: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;
  private keys = new Set<string>();
  /** What the on-screen buttons ask for on a touch screen: the lean sideways and away, and the turn. */
  private touch = { x: 0, z: 0, turn: 0 };
  private raycaster = new THREE.Raycaster();
  private cursor: THREE.Vector2 | null = null;
  private dragOffset = new THREE.Vector2();
  private pressed: { body: LabBody; id: string } | null = null;
  private streams = new Map<Vessel, THREE.Mesh>();
  private puddles: Puddle[] = [];
  private activity = false;
  private quiet = 0;
  private streaming = false;
  private waterStream: THREE.Material;
  private halfWidth: number;
  private halfDepth: number;

  constructor(
    protected canvas: HTMLCanvasElement,
    protected options: BenchOptions,
    protected events: BenchEvents = {},
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.localClippingEnabled = true;
    this.halfWidth = options.table.width / 2 - 0.03;
    this.halfDepth = options.table.depth / 2 - 0.03;

    // Light for glass (#49): the room gives the glass its bright edges, a key light from the front left lights the
    // things, a cool light from behind outlines the glass and the water.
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
    Object.assign(sun.shadow.camera, { left: -0.45, right: 0.45, top: 0.4, bottom: -0.35, near: 0.2, far: 2.5 });
    sun.shadow.bias = -0.0002;
    sun.shadow.radius = 3;
    this.scene.add(sun);

    const table = new THREE.Mesh(
      new THREE.BoxGeometry(options.table.width, 0.03, options.table.depth),
      new THREE.MeshStandardMaterial({ color: options.table.color, roughness: 0.55 }),
    );
    table.position.y = -0.015;
    table.receiveShadow = true;
    this.scene.add(table);
    this.track(table.geometry, table.material as THREE.Material);
    this.waterStream = new THREE.MeshPhysicalMaterial({ color: 0x5fb2e6, roughness: 0.1, transparent: true, opacity: 0.7, depthWrite: false });
    this.track(this.waterStream);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.zoomToCursor = true;
    this.controls.minDistance = 0.04;
    this.controls.maxDistance = 1.4;
    this.controls.minPolarAngle = 0.1;
    // The eye may go down to the water level, but not under the table.
    this.controls.maxPolarAngle = Math.PI / 2 + 0.02;
    this.controls.addEventListener("change", () => (this.dirty = true));
    this.controls.addEventListener("start", () => (this.fly = null));

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);

    canvas.addEventListener("pointerdown", this.onPointerDown, true);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerUp);
    canvas.addEventListener("wheel", this.onWheel, { capture: true, passive: false });
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
  }

  /** Starts the loop; a scene calls it when all its objects are placed. */
  protected start(): void {
    this.resize();
    this.resetView(true);
    this.frame = requestAnimationFrame(this.loop);
  }

  protected track(...items: { dispose: () => void }[]): void {
    this.disposables.push(...items);
  }

  protected addBody<T extends LabBody>(body: T): T {
    this.bodies.push(body);
    if (body instanceof Vessel) this.vessels.push(body);
    this.scene.add(body.group);
    body.orient();
    body.apply();
    return body;
  }

  /** The camera of the scene when it is reset: where it stands and what it looks at. */
  protected abstract framing(): { position: THREE.Vector3; target: THREE.Vector3 };

  resetView(instant = false): void {
    this.flyTo(this.framing(), instant);
  }

  protected flyTo(goal: { position: THREE.Vector3; target: THREE.Vector3 }, instant: boolean): void {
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

  /** The name of the body in the hand, if any. */
  holding(): string | null {
    return this.held?.spec.name ?? null;
  }

  /** The on-screen tilt buttons: -1, 0 or 1 to the right and away from the viewer, and the turn. */
  setTouch(x: number, z: number, turn = 0): void {
    this.touch = { x, z, turn };
  }

  /** Puts the held body on the table. */
  letGo(): void {
    this.release();
  }

  /** Wipes the puddles off the table. */
  wipe(): void {
    for (const puddle of this.puddles) {
      this.scene.remove(puddle.mesh);
      puddle.mesh.geometry.dispose();
      (puddle.mesh.material as THREE.Material).dispose();
    }
    this.puddles = [];
    this.dirty = true;
  }

  // ---- pointer and keys -------------------------------------------------------------------------------------------

  private toPoint(event: { clientX: number; clientY: number }): THREE.Vector2 | null {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -(((event.clientY - rect.top) / rect.height) * 2 - 1));
  }

  /** The body under the pointer, the point of it, and the pressable part if the pointer is on one. */
  protected pick(event: { clientX: number; clientY: number }): { body: LabBody; point: THREE.Vector3; press: string | null } | null {
    const point = this.toPoint(event);
    if (!point) return null;
    this.raycaster.setFromCamera(point, this.camera);
    const hits = this.raycaster.intersectObjects(
      this.bodies.map((body) => body.group),
      true,
    );
    for (const hit of hits) {
      if (!hit.object.visible || hit.object.userData.noPick) continue;
      let press: string | null = null;
      for (let item: THREE.Object3D | null = hit.object; item; item = item.parent) {
        if (typeof item.userData.press === "string" && press === null) press = item.userData.press;
        const body = item.userData.body as LabBody | undefined;
        if (body) return { body, point: hit.point.clone(), press };
      }
    }
    return null;
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || this.held || this.pressed) return;
    const hit = this.pick(event);
    if (!hit) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    this.canvas.focus({ preventScroll: true });
    this.controls.enabled = false;
    this.fly = null;
    try {
      this.canvas.setPointerCapture(event.pointerId);
    } catch {
      // Without pointer capture the move events still arrive over the picture.
    }
    if (hit.press && hit.body.press) {
      this.pressed = { body: hit.body, id: hit.press };
      hit.body.press(hit.press, true);
    } else {
      this.held = hit.body;
      hit.body.grab(hit.point);
      this.cursor = this.toPoint(event);
      this.anchor();
      this.events.onHold?.(hit.body.spec.name);
      this.canvas.style.cursor = "grabbing";
    }
    this.activity = true;
    this.dirty = true;
  };

  /** Where the cursor ray crosses the horizontal plane of the hand (null when it does not). */
  private aim(point: THREE.Vector2, height: number): { x: number; z: number } | null {
    this.raycaster.setFromCamera(point, this.camera);
    const { origin, direction } = this.raycaster.ray;
    if (direction.y > -0.02) return null;
    const t = (height - origin.y) / direction.y;
    if (t < 0) return null;
    return { x: origin.x + direction.x * t, z: origin.z + direction.z * t };
  }

  /** Remembers where the hand is on the picture relative to the cursor, so the body follows the cursor one to one. */
  private anchor(): void {
    if (!this.held || !this.cursor) return;
    const shown = this.held.handGoal.clone().project(this.camera);
    this.dragOffset.set(shown.x - this.cursor.x, shown.y - this.cursor.y);
  }

  private onPointerMove = (event: PointerEvent): void => {
    if (this.held) {
      const point = this.toPoint(event);
      if (!point) return;
      this.cursor = point;
      const hit = this.aim(point.clone().add(this.dragOffset), this.held.handGoal.y);
      if (!hit) return;
      this.held.handGoal.x = Math.min(Math.max(hit.x, -this.halfWidth), this.halfWidth);
      this.held.handGoal.z = Math.min(Math.max(hit.z, -this.halfDepth), this.halfDepth);
      return;
    }
    if (event.buttons === 0) {
      const hit = this.pick(event);
      this.canvas.style.cursor = hit ? (hit.press ? "pointer" : "grab") : "";
    }
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (this.pressed) {
      const { body, id } = this.pressed;
      this.pressed = null;
      body.press?.(id, false);
    }
    if (this.held) this.release();
    this.controls.enabled = true;
    this.canvas.style.cursor = "";
    try {
      this.canvas.releasePointerCapture(event.pointerId);
    } catch {
      // The pointer was not captured.
    }
  };

  private release(): void {
    if (!this.held) return;
    const body = this.held;
    this.held = null;
    body.release();
    this.events.onHold?.(null);
    this.activity = true;
    this.canvas.style.cursor = "";
    this.controls.enabled = true;
  }

  private onWheel = (event: WheelEvent): void => {
    if (!this.held) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.held.handGoal.y = Math.min(Math.max(this.held.handGoal.y - event.deltaY * 0.0004, 0), HOLD_HEIGHT_MAX);
    this.anchor();
  };

  private static typing(target: EventTarget | null): boolean {
    return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName));
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") this.keys.add(event.code);
    if (!this.held || Bench.typing(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyQ", "KeyE", "PageUp", "PageDown"].includes(event.code)) {
      this.keys.add(event.code);
      event.preventDefault();
    } else if (event.code === "Escape") {
      this.release();
      event.preventDefault();
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private onBlur = (): void => {
    this.keys.clear();
  };

  /** Leans, turns and raises the body in the hand by what the keys ask. */
  private control(seconds: number, shift: boolean): void {
    const body = this.held;
    if (!body) return;
    const right = (this.keys.has("ArrowRight") ? 1 : 0) - (this.keys.has("ArrowLeft") ? 1 : 0) + this.touch.x;
    const away = (this.keys.has("ArrowUp") ? 1 : 0) - (this.keys.has("ArrowDown") ? 1 : 0) + this.touch.z;
    const turn = (this.keys.has("KeyE") ? 1 : 0) - (this.keys.has("KeyQ") ? 1 : 0) + this.touch.turn;
    const rise = (this.keys.has("PageUp") ? 1 : 0) - (this.keys.has("PageDown") ? 1 : 0);
    if (right || away) {
      // "Right" leans the top of the body toward the right of the picture, "up" away from the viewer.
      const e = this.camera.matrixWorld.elements;
      const sideways = new THREE.Vector2(e[0], e[2]).normalize();
      const forward = new THREE.Vector2(-e[8], -e[10]).normalize();
      const speed = (shift ? LEAN_SPEED_FINE : LEAN_SPEED) * seconds;
      body.leanBy((sideways.x * right + forward.x * away) * speed, (sideways.y * right + forward.y * away) * speed);
    }
    if (turn) body.yaw += turn * TURN_SPEED * seconds;
    if (rise) {
      body.handGoal.y = Math.min(Math.max(body.handGoal.y + rise * 0.15 * seconds, 0), HOLD_HEIGHT_MAX);
      this.anchor();
    }
  }

  // ---- water ------------------------------------------------------------------------------------------------------

  private addPuddle(x: number, z: number, ml: number): void {
    let puddle = this.puddles.find((p) => Math.hypot(p.x - x, p.z - z) < 0.045);
    if (!puddle && this.puddles.length >= 10) puddle = this.puddles[0];
    if (!puddle) {
      const mesh = new THREE.Mesh(
        new THREE.CircleGeometry(1, 40),
        new THREE.MeshPhysicalMaterial({ color: 0x5fb2e6, roughness: 0.05, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.0004;
      mesh.userData.noPick = true;
      mesh.renderOrder = 1;
      this.scene.add(mesh);
      puddle = { x, z, ml: 0, mesh };
      this.puddles.push(puddle);
    }
    const total = puddle.ml + ml;
    puddle.x = (puddle.x * puddle.ml + x * ml) / total;
    puddle.z = (puddle.z * puddle.ml + z * ml) / total;
    puddle.ml = total;
    // A puddle 2.5 mm deep.
    const radius = Math.min(0.11, Math.sqrt((puddle.ml * 1000) / (Math.PI * 2.5)) * MM);
    puddle.mesh.position.x = puddle.x;
    puddle.mesh.position.z = puddle.z;
    puddle.mesh.scale.set(radius, radius, 1);
    this.dirty = true;
  }

  /** Where a stream thrown from the lip goes: into a vessel, on its glass, or on the table. */
  private trace(source: Vessel, out: Outflow): { points: THREE.Vector3[]; end: THREE.Vector3; target: Vessel | null } {
    const others = this.vessels.filter((v) => v !== source);
    const surfaces = new Map(others.map((v) => [v, v.volume > 0.02 ? v.surfaceHeight() : -1] as const));
    let target: Vessel | null = null;
    const speed = 0.1 + 0.014 * out.rate;
    const path = fall(
      out.from,
      { x: out.direction.x * speed, y: 0, z: out.direction.z * speed },
      (p) => {
        if (p.y <= 0) return true;
        const point = new THREE.Vector3(p.x, p.y, p.z);
        for (const other of others) {
          if (other.holds(point)) {
            const inside = other.worldToInside(point);
            if (p.y <= (surfaces.get(other) ?? -1) || inside.y <= 1) {
              target = other;
              return true;
            }
          } else if (other.inGlass(point)) {
            return true;
          }
        }
        return false;
      },
    );
    const points = path.points.map((p) => new THREE.Vector3(p.x, Math.max(p.y, 0), p.z));
    return { points, end: points[points.length - 1], target };
  }

  private updateFluids(seconds: number): void {
    const active = new Set<Vessel>();
    for (const vessel of this.vessels) {
      const out = vessel.pour(seconds);
      if (!out) continue;
      const { points, end, target } = this.trace(vessel, out);
      if (target) target.volume += out.ml;
      else this.addPuddle(end.x, end.z, out.ml);
      this.showStream(vessel, points, out.rate);
      active.add(vessel);
    }
    for (const [vessel, mesh] of this.streams) {
      if (!active.has(vessel) && mesh.visible) {
        mesh.visible = false;
        this.dirty = true;
      }
    }
    this.streaming = active.size > 0;
    if (this.streaming) this.activity = true;
  }

  private showStream(vessel: Vessel, points: THREE.Vector3[], rate: number): void {
    let mesh = this.streams.get(vessel);
    if (!mesh) {
      mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.waterStream);
      mesh.renderOrder = 5;
      mesh.userData.noPick = true;
      this.scene.add(mesh);
      this.streams.set(vessel, mesh);
    }
    mesh.geometry.dispose();
    const keep = points.filter((_, i) => i % 4 === 0 || i === points.length - 1);
    if (keep.length < 2) {
      mesh.visible = false;
      return;
    }
    const curve = new THREE.CatmullRomCurve3(keep);
    const radius = (0.45 + 0.4 * Math.sqrt(Math.max(rate, 0))) * MM;
    mesh.geometry = new THREE.TubeGeometry(curve, Math.max(keep.length * 2, 6), radius, 8, false);
    mesh.visible = true;
    this.dirty = true;
  }

  // ---- the loop ---------------------------------------------------------------------------------------------------

  protected resize(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  /** One step of the world; the loop calls it, and the tests can call it too. */
  step(seconds: number, shift = false): void {
    this.camera.updateMatrixWorld();
    this.control(seconds, shift);
    let moved = false;
    for (const body of this.bodies) {
      if (body.state === "held") {
        body.stepHeld(seconds);
        shove(body, this.bodies);
        moved = true;
      } else if (body.state === "falling" || body.lean.lengthSq() > 0 || body.lowest() > 1e-5) {
        if (body.state === "rest") body.state = "falling";
        moved = body.stepFree(seconds) || moved;
      }
    }
    if (separate(this.bodies, seconds)) moved = true;
    for (const body of this.bodies) keepOnTable(body, this.halfWidth, this.halfDepth);
    this.updateFluids(seconds);
    for (const vessel of this.vessels) vessel.refresh();
    if (moved) {
      this.activity = true;
      this.dirty = true;
    }
    const still = !this.held && !this.streaming && !moved && this.bodies.every((body) => body.state === "rest");
    if (still) {
      this.quiet += seconds;
      if (this.activity && this.quiet >= (this.options.calm ?? 0.35)) {
        this.activity = false;
        this.events.onCalm?.();
      }
    } else {
      this.quiet = 0;
    }
  }

  protected loop = (now: number): void => {
    this.frame = requestAnimationFrame(this.loop);
    const dt = this.lastNow ? Math.min(0.05, (now - this.lastNow) / 1000) : 0;
    this.lastNow = now;
    this.step(dt, this.keys.has("ShiftLeft") || this.keys.has("ShiftRight"));
    this.frameHook(dt);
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

  /** A scene can do its own work every frame (the display of a calculator, for example). */
  protected frameHook(_seconds: number): void {
    // Nothing by default.
  }

  /** Where a point of a body (its frame, mm) is in the picture, in CSS pixels from the top left of the canvas. */
  screenOf(name: string, local: [number, number, number] = [0, 0, 0]): { x: number; y: number } | null {
    const body = this.bodies.find((b) => b.spec.name === name);
    if (!body) return null;
    const p = body.toWorld(new THREE.Vector3(local[0] * MM, local[1] * MM, local[2] * MM)).project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return { x: ((p.x + 1) / 2) * rect.width, y: ((1 - p.y) / 2) * rect.height };
  }

  /** The state for the tests: where the bodies are, in millimetres. */
  bodyState(name: string): { x: number; y: number; z: number; lean: number; state: string } | null {
    const body = this.bodies.find((b) => b.spec.name === name);
    if (!body) return null;
    return { x: body.position.x / MM, y: body.position.y / MM, z: body.position.z / MM, lean: body.lean.length(), state: body.state };
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown, true);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerUp);
    this.canvas.removeEventListener("wheel", this.onWheel, true);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    for (const vessel of this.vessels) vessel.dispose();
    for (const mesh of this.streams.values()) mesh.geometry.dispose();
    this.wipe();
    for (const item of this.disposables) item.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
