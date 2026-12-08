/*
This file is the 3D lab table for the topics of the olympiad section: a dark bench, the light, the camera the student
can turn, and the physical world on it (LabWorld.ts: rigid bodies, vessels, water). The student holds the mouse button
on an object to take it: the hand carries it after the cursor, the arrow keys lean it (Shift: slowly), Q and E turn it
round, R stands it upright, the wheel, Ctrl+↑/↓ (Cmd on a Mac) or PageUp and PageDown raise and lower it; letting go of the button lets it go,
and from then on only physics moves it: it falls, slides, rolls, tips over or stands, pushes the others. Parts of an
object made to be pressed (the keys of a calculator) are pressed, not carried. Only what is drawn of a body takes the
mouse: the water, the streams and the puddles never do.
The camera (input.ts reads the devices): the left button on the empty table or the right button turns it, the middle
button or Shift with a drag moves it, the mouse wheel or a pinch on a touchpad brings it closer, two fingers sliding on a
touchpad move it; neither the page nor the browser scrolls or zooms. F, L and T show the table from the front, the side
and above, Home brings the camera back to the start. A hint follows the cursor: what the button does on what is under it.
Edit this file when the controls, the light or the camera change.
Copy this file as a starting point for the table of another topic (VaseScene.ts is an example).
*/

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { LabBody, LEAN_SPEED, LEAN_SPEED_FINE, MM, TURN_SPEED } from "./LabBody";
import { panScale, typing, viewForKey, viewPose, type ViewKind, wheelIntent } from "./input";
import { LabWorld } from "./LabWorld";
import { physicsLoaded } from "./physics";
import type { Vessel } from "./Vessel";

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
  /** The hint at the cursor: what the button does here (null: no hint), and where the cursor is on the canvas (CSS px). */
  onHint?: (hint: CursorHint | null, at: { x: number; y: number } | null) => void;
};

/**
take: a body to take; press: a part to press; held: a body is in the hand; move: a body to move (editing); moving: it
moves; link: a body to pick for a link; turn: the ring that turns the selected body (editing).
*/
export type CursorHint = "take" | "press" | "held" | "move" | "moving" | "link" | "turn";

/** What is under the cursor: the body, the point on it, the pressable part. */
export type Pick = { body: LabBody; point: THREE.Vector3; press: string | null };

const HOLD_HEIGHT_MAX = 0.3;

export abstract class Bench {
  protected renderer: THREE.WebGLRenderer;
  protected scene = new THREE.Scene();
  protected camera = new THREE.PerspectiveCamera(30, 1, 0.005, 5);
  protected controls: OrbitControls;
  protected readonly lab: LabWorld;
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
  private activity = false;
  private quiet = 0;
  protected halfWidth: number;
  protected halfDepth: number;
  private wheelMemory = { touchpadAt: -1e9 };
  private pinchScale = 1;
  private hint: CursorHint | null = null;

  constructor(
    protected canvas: HTMLCanvasElement,
    protected options: BenchOptions,
    protected events: BenchEvents = {},
  ) {
    if (!physicsLoaded()) throw new Error("The physics engine is not loaded: await loadPhysics() first");
    this.lab = new LabWorld({ width: options.table.width, depth: options.table.depth });
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.localClippingEnabled = true;
    this.halfWidth = options.table.width / 2 - 0.03;
    this.halfDepth = options.table.depth / 2 - 0.03;
    // The wall behind the table has the colour of the page behind 3D (#e1e7ed). It is drawn, not left transparent:
    // water refracts what is behind it, and a transparent wall would make it look milky white.
    this.scene.background = new THREE.Color(0xe1e7ed);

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
    this.scene.add(this.lab.water.group);
    // Lines and points are picked only when the ray really passes through them (the default reach is a whole metre).
    this.raycaster.params.Line = { threshold: 0.0005 };
    this.raycaster.params.Points = { threshold: 0.0005 };

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.zoomToCursor = true;
    this.controls.minDistance = 0.04;
    this.controls.maxDistance = 1.4;
    this.controls.minPolarAngle = 0.1;
    // The eye may go down to the water level, but not under the table.
    this.controls.maxPolarAngle = Math.PI / 2 + 0.02;
    // The left button turns the camera only on the empty table (on a body it takes the body), the right one anywhere;
    // the middle one moves it, and so does Shift with any of them.
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
    this.controls.addEventListener("change", () => (this.dirty = true));
    this.controls.addEventListener("start", () => (this.fly = null));

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);

    canvas.addEventListener("pointerdown", this.onPointerDown, true);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerUp);
    canvas.addEventListener("wheel", this.onWheel, { capture: true, passive: false });
    canvas.addEventListener("contextmenu", this.onContextMenu);
    canvas.addEventListener("pointerleave", this.onPointerLeave);
    // Safari sends a pinch on a touchpad as gesture events, not as a wheel.
    canvas.addEventListener("gesturestart", this.onGesture as EventListener, { passive: false });
    canvas.addEventListener("gesturechange", this.onGesture as EventListener, { passive: false });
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

  protected get bodies(): LabBody[] {
    return this.lab.bodies;
  }

  protected get vessels(): Vessel[] {
    return this.lab.vessels;
  }

  protected addBody<T extends LabBody>(body: T): T {
    body.orient();
    this.lab.add(body);
    this.scene.add(body.group);
    return body;
  }

  /** The camera of the scene when it is reset: where it stands and what it looks at. */
  protected abstract framing(): { position: THREE.Vector3; target: THREE.Vector3 };

  resetView(instant = false): void {
    this.flyTo(this.framing(), instant);
  }

  /** The table from the front, the side or above (around the point the start looks at), or back to the start. */
  view(kind: ViewKind, instant = false): void {
    if (kind === "reset") {
      this.resetView(instant);
      return;
    }
    // A hair above the orbit's limit, so the orbit does not push the camera back while it flies there.
    const pose = viewPose(kind, this.framing(), this.controls.minPolarAngle + 1e-3);
    this.flyTo({ position: new THREE.Vector3(pose.position.x, pose.position.y, pose.position.z), target: new THREE.Vector3(pose.target.x, pose.target.y, pose.target.z) }, instant);
  }

  /** Moves the camera and the point it looks at by a drag of the picture of (dx, dy) CSS pixels. */
  panBy(dx: number, dy: number): void {
    this.fly = null;
    const distance = this.camera.position.distanceTo(this.controls.target);
    const k = panScale(distance, this.camera.fov, this.canvas.clientHeight);
    const e = this.camera.matrixWorld.elements;
    const right = new THREE.Vector3(e[0], e[1], e[2]);
    const up = new THREE.Vector3(e[4], e[5], e[6]);
    const shift = right.multiplyScalar(-dx * k).add(up.multiplyScalar(dy * k));
    this.camera.position.add(shift);
    this.controls.target.add(shift);
    this.dirty = true;
  }

  /** Brings the camera closer (factor < 1) or farther (> 1) from the point it looks at, within the limits of the orbit. */
  zoomBy(factor: number): void {
    this.fly = null;
    const offset = this.camera.position.clone().sub(this.controls.target);
    const length = Math.min(Math.max(offset.length() * factor, this.controls.minDistance), this.controls.maxDistance);
    this.camera.position.copy(this.controls.target).add(offset.setLength(length));
    this.dirty = true;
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
    this.lab.water.wipe();
    this.dirty = true;
  }

  // ---- pointer and keys -------------------------------------------------------------------------------------------

  protected toPoint(event: { clientX: number; clientY: number }): THREE.Vector2 | null {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -(((event.clientY - rect.top) / rect.height) * 2 - 1));
  }

  /** The body under the pointer, the point of it, and the pressable part if the pointer is on one. */
  protected pick(event: { clientX: number; clientY: number }): Pick | null {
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

  // ---- editing: a scene that arranges its table (the free lab) takes the mouse first -----------------------------

  /** The left button went down (hit: what is under it). True: the scene took it, the hand and the orbit do nothing. */
  protected editDown(_event: PointerEvent, _hit: Pick | null): boolean {
    return false;
  }

  /** The pointer moved; true while the scene is busy with it (a drag of its own). */
  protected editMove(_event: PointerEvent): boolean {
    return false;
  }

  /** The button went up; true if it ended a drag of the scene. */
  protected editUp(_event: PointerEvent): boolean {
    return false;
  }

  /** The hint over what the cursor hovers (a scene may say "move" instead of "take"). */
  protected hoverHint(hit: Pick | null): CursorHint | null {
    const takes = hit && !(hit.body.spec.fixed && !(hit.press && hit.body.press));
    return takes ? (hit.press && hit.body.press ? "press" : "take") : null;
  }

  /** Takes the pointer for a drag of the scene: the orbit stops, the moves come even outside the picture. */
  protected capture(event: PointerEvent): void {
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
  }

  protected showHint(hint: CursorHint | null, event: { clientX: number; clientY: number } | null): void {
    this.setHint(hint, event);
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || this.held || this.pressed) return;
    const hit = this.pick(event);
    if (this.editDown(event, hit)) {
      this.capture(event);
      this.dirty = true;
      return;
    }
    // A fixed body (an incline screwed down) is not taken: the press turns the camera as on the empty table.
    if (!hit || (hit.body.spec.fixed && !(hit.press && hit.body.press))) return;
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
      this.setHint("held", event);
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
    if (this.editMove(event)) {
      this.dirty = true;
      return;
    }
    if (this.held) {
      const point = this.toPoint(event);
      if (!point) return;
      this.cursor = point;
      const hit = this.aim(point.clone().add(this.dragOffset), this.held.handGoal.y);
      if (!hit) return;
      this.held.handGoal.x = Math.min(Math.max(hit.x, -this.halfWidth), this.halfWidth);
      this.held.handGoal.z = Math.min(Math.max(hit.z, -this.halfDepth), this.halfDepth);
      this.setHint("held", event);
      return;
    }
    if (event.buttons === 0) {
      const hint = this.hoverHint(this.pick(event));
      this.canvas.style.cursor = hint === "press" ? "pointer" : hint ? "grab" : "";
      this.setHint(hint, event);
    } else if (this.hint) {
      this.setHint(null, null);
    }
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (this.editUp(event)) {
      this.controls.enabled = true;
      this.canvas.style.cursor = "";
      try {
        this.canvas.releasePointerCapture(event.pointerId);
      } catch {
        // The pointer was not captured.
      }
      this.dirty = true;
      return;
    }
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
    this.setHint(null, null);
  }

  private onWheel = (event: WheelEvent): void => {
    if (!this.held) {
      // A mouse wheel and a pinch go on to the orbit (it zooms to the cursor); two fingers on a touchpad move the view.
      if (wheelIntent(event, this.wheelMemory, event.timeStamp) === "zoom") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.camera.updateMatrixWorld();
      this.panBy(-event.deltaX, -event.deltaY);
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    this.held.handGoal.y = Math.min(Math.max(this.held.handGoal.y - event.deltaY * 0.0004, 0), HOLD_HEIGHT_MAX);
    this.anchor();
  };

  private onContextMenu = (event: Event): void => {
    // The right button turns the camera; the menu of the browser would get in the way.
    event.preventDefault();
  };

  private onGesture = (event: Event & { scale?: number }): void => {
    event.preventDefault();
    const scale = event.scale ?? 1;
    if (event.type === "gesturestart") this.pinchScale = 1;
    else if (scale > 0) this.zoomBy(this.pinchScale / scale);
    this.pinchScale = scale;
  };

  private onPointerLeave = (): void => {
    if (this.held) return;
    this.setHint(null, null);
  };

  private setHint(hint: CursorHint | null, event: { clientX: number; clientY: number } | null): void {
    const rect = this.canvas.getBoundingClientRect();
    const at = event ? { x: event.clientX - rect.left, y: event.clientY - rect.top } : null;
    if (hint === this.hint && hint === null) return;
    this.hint = hint;
    this.events.onHint?.(hint, hint ? at : null);
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") this.keys.add(event.code);
    if (typing(event.target)) return;
    const view = viewForKey(event);
    if (view && !event.repeat) {
      this.view(view);
      event.preventDefault();
      return;
    }
    // Ctrl+↑/↓ (Cmd on a Mac) raise and lower the body in the hand, a step on every press and repeat: a Mac does not
    // tell when an arrow pressed with Cmd is let go, so nothing is held down for it.
    if (this.held && (event.ctrlKey || event.metaKey) && !event.altKey && (event.code === "ArrowUp" || event.code === "ArrowDown")) {
      const step = (event.shiftKey ? 0.05 : 0.01) * (event.code === "ArrowUp" ? 1 : -1);
      this.held.handGoal.y = Math.min(Math.max(this.held.handGoal.y + step, 0), HOLD_HEIGHT_MAX);
      this.anchor();
      event.preventDefault();
      return;
    }
    if (!this.held || event.ctrlKey || event.metaKey || event.altKey) return;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyQ", "KeyE", "KeyR", "PageUp", "PageDown"].includes(event.code)) {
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
    if (this.keys.has("KeyR")) body.straighten(seconds);
    if (rise) {
      body.handGoal.y = Math.min(Math.max(body.handGoal.y + rise * 0.15 * seconds, 0), HOLD_HEIGHT_MAX);
      this.anchor();
    }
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
    if (this.held) {
      const goal = this.held.handGoal;
      goal.x = Math.min(Math.max(goal.x, -this.halfWidth), this.halfWidth);
      goal.z = Math.min(Math.max(goal.z, -this.halfDepth), this.halfDepth);
    }
    const moved = this.lab.step(seconds);
    let waving = false;
    for (const vessel of this.vessels) {
      vessel.refresh();
      if (vessel.volume > 0 && vessel.sloshAngle() > 2e-4) waving = true;
    }
    if (this.lab.water.render()) this.dirty = true;
    if (moved || waving) {
      this.activity = this.activity || moved;
      this.dirty = true;
    }
    const still = !this.held && !moved && this.lab.calm();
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
    return { x: body.position.x / MM, y: body.position.y / MM, z: body.position.z / MM, lean: body.tilt(), state: body.state };
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown, true);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
    this.canvas.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("pointercancel", this.onPointerUp);
    this.canvas.removeEventListener("wheel", this.onWheel, true);
    this.canvas.removeEventListener("contextmenu", this.onContextMenu);
    this.canvas.removeEventListener("pointerleave", this.onPointerLeave);
    this.canvas.removeEventListener("gesturestart", this.onGesture as EventListener);
    this.canvas.removeEventListener("gesturechange", this.onGesture as EventListener);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.lab.dispose();
    for (const item of this.disposables) item.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
