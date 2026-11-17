/*
This file draws the pendulum lab in 3D with three.js: the table, the stand, the clamp, the string, the ball, and the instruments.
Edit this file when equipment looks, the camera, or dragging the ball change. The physics itself lives in physics.ts.
Copy this file as a starting point when another experiment needs its own 3D scene.
*/

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { ARM_LENGTH, BOBS, HOOK, ROD_HEIGHT } from "./physics";
import type { Setup } from "./state";

const MAX_DRAG = (75 * Math.PI) / 180;
const TAPE_X = 0.03; // the tape hangs a little to the right of the string
const TAPE_Z = -0.028; // and behind the swing plane, so the ball passes in front of it
const PROTRACTOR_R = 0.085;

export type SceneEvents = {
  onGrab: () => void;
  onDrag: (theta: number) => void;
  onRelease: () => void;
};

type Item = { group: THREE.Object3D; born: number };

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

export class LabScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.02, 30);
  private controls: OrbitControls;
  private resizeObserver: ResizeObserver;
  private materials: Record<string, THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial>;
  private items = new Map<string, Item>();
  private setup: Setup | null = null;
  private swing = new THREE.Group();
  private stringMesh: THREE.Mesh;
  private hookMesh: THREE.Mesh;
  private ball: THREE.Mesh;
  private hitBall: THREE.Mesh;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private dragging: number | null = null;
  private hovering = false;
  private theta = 0;
  private fly: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;
  private dirty = true;
  private ballBorn = 0;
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
    sun.shadow.camera.left = -1;
    sun.shadow.camera.right = 1;
    sun.shadow.camera.top = 1;
    sun.shadow.camera.bottom = -1;
    sun.shadow.camera.far = 6;
    sun.shadow.bias = -0.0004;
    sun.shadow.radius = 4;
    this.scene.add(sun);

    this.materials = {
      table: new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.85 }),
      tableEdge: new THREE.MeshStandardMaterial({ color: 0xcfc6b6, roughness: 0.8 }),
      alu: new THREE.MeshStandardMaterial({ color: 0xdfe1e4, metalness: 0.85, roughness: 0.22 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x2e3642, metalness: 0.35, roughness: 0.42 }),
      thread: new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.6 }),
      ball: new THREE.MeshPhysicalMaterial({ color: 0xb8bec6, metalness: 0.9, roughness: 0.25, clearcoat: 0.6 }),
      white: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }),
      accent: new THREE.MeshStandardMaterial({ color: 0x0071e3, roughness: 0.4 }),
    };

    // The table: always there.
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.04, 0.9), this.materials.table);
    table.position.set(0, -0.02, -0.12);
    table.receiveShadow = true;
    this.scene.add(table);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.012, 0.9), this.materials.tableEdge);
    edge.position.set(0, -0.046, -0.12);
    this.scene.add(edge);

    // The swinging part. Its pieces are shown only when the string and the ball are installed.
    this.stringMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0008, 1, 6), this.materials.thread);
    this.stringMesh.castShadow = true;
    this.hookMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, HOOK, 8), this.materials.alu);
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), this.materials.ball);
    this.ball.castShadow = true;
    this.hitBall = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
    this.swing.add(this.stringMesh, this.hookMesh, this.ball, this.hitBall);
    this.scene.add(this.swing);

    // Listen before OrbitControls so a press on the ball can switch the camera controls off first.
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerUp);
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
    this.dirty = true;
  }

  /** Height range the camera should show for the current setup. */
  private frame(): { centre: number; height: number } {
    const s = this.setup;
    if (!s || !s.stand) {
      return { centre: 0.25, height: 0.7 };
    }
    const top = Math.max(s.clamp ? s.clampHeight + 0.08 : ROD_HEIGHT * 0.6, 0.4);
    return { centre: top / 2, height: top + 0.15 };
  }

  /** Camera position and target that show the whole setup from the front and a little to the side. */
  private framing(): { position: THREE.Vector3; target: THREE.Vector3 } {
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

  private add(id: string, build: () => THREE.Object3D): void {
    if (this.items.has(id)) {
      return;
    }
    const group = build();
    group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    this.scene.add(group);
    this.items.set(id, { group, born: performance.now() });
  }

  private remove(id: string): void {
    const item = this.items.get(id);
    if (!item) {
      return;
    }
    this.scene.remove(item.group);
    item.group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const material = object.material as THREE.Material & { map?: THREE.Texture | null };
        if (material.map) {
          material.map.dispose();
          material.dispose();
        }
      }
    });
    this.items.delete(id);
  }

  setSetup(setup: Setup): void {
    const previous = this.setup;
    this.setup = setup;
    const H = setup.clampHeight;
    const rodZ = -ARM_LENGTH;

    if (setup.stand) {
      this.add("stand", () => {
        const g = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.022, 0.26), this.materials.dark);
        base.position.set(0, 0.011, rodZ - 0.03);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, ROD_HEIGHT, 24), this.materials.alu);
        rod.position.set(0, 0.022 + ROD_HEIGHT / 2, rodZ);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.008, 16, 10), this.materials.alu);
        cap.position.set(0, 0.022 + ROD_HEIGHT, rodZ);
        g.add(base, rod, cap);
        return g;
      });
    } else this.remove("stand");

    // The clamp moves with its height, so rebuild it when the height changes.
    if (setup.clamp && previous?.clampHeight !== H) {
      const born = this.items.get("clamp")?.born;
      this.remove("clamp");
      this.add("clamp", () => this.buildClamp(H));
      if (born !== undefined) this.items.get("clamp")!.born = born;
    }
    if (setup.clamp) this.add("clamp", () => this.buildClamp(H));
    else this.remove("clamp");

    if (setup.tape && (previous?.clampHeight !== H || !this.items.has("tape"))) {
      const born = this.items.get("tape")?.born;
      this.remove("tape");
      this.add("tape", () => this.buildTape(H));
      if (born !== undefined) this.items.get("tape")!.born = born;
    }
    if (!setup.tape) this.remove("tape");

    if (setup.protractor && (previous?.clampHeight !== H || !this.items.has("protractor"))) {
      const born = this.items.get("protractor")?.born;
      this.remove("protractor");
      this.add("protractor", () => this.buildProtractor(H));
      if (born !== undefined) this.items.get("protractor")!.born = born;
    }
    if (!setup.protractor) this.remove("protractor");

    if (setup.stopwatch) this.add("stopwatch", () => this.buildStopwatch());
    else this.remove("stopwatch");

    // Swinging part.
    this.swing.position.set(0, H, 0);
    this.stringMesh.visible = setup.string;
    this.stringMesh.scale.y = setup.stringLength;
    this.stringMesh.position.y = -setup.stringLength / 2;
    const bob = setup.bob ? BOBS[setup.bob] : null;
    this.hookMesh.visible = !!bob && setup.string;
    this.ball.visible = !!bob && setup.string;
    this.hitBall.visible = false;
    if (bob) {
      const r = bob.diameter / 2;
      this.hookMesh.position.y = -setup.stringLength - HOOK / 2;
      this.ball.position.y = -(setup.stringLength + HOOK + r);
      this.hitBall.scale.setScalar(Math.max(0.035, r * 2.2));
      this.hitBall.position.copy(this.ball.position);
      const material = this.materials.ball as THREE.MeshPhysicalMaterial;
      material.color.set(bob.color);
      material.metalness = bob.metalness;
      material.roughness = bob.roughness;
      material.clearcoat = bob.metalness > 0.5 ? 0.6 : 0.1;
      if (previous && previous.bob !== setup.bob) this.ballBorn = performance.now();
    }

    if (!previous || previous.stand !== setup.stand || previous.clamp !== setup.clamp || previous.clampHeight !== setup.clampHeight) {
      this.resetView(!previous);
    }
    this.dirty = true;
  }

  private buildClamp(H: number): THREE.Object3D {
    const g = new THREE.Group();
    const rodZ = -ARM_LENGTH;
    const muff = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.04, 0.036), this.materials.dark);
    muff.position.set(0, H, rodZ);
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 12), this.materials.alu);
    screw.rotation.z = Math.PI / 2;
    screw.position.set(0.035, H, rodZ);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.01, 20), this.materials.dark);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(0.062, H, rodZ);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, ARM_LENGTH, 16), this.materials.alu);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(0, H, rodZ / 2);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.006, 0.0018, 10, 24), this.materials.alu);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(0, H + 0.004, 0);
    g.add(muff, screw, knob, arm, ring);
    return g;
  }

  private buildTape(H: number): THREE.Object3D {
    const g = new THREE.Group();
    const length = Math.min(1.5, H);
    const lengthMm = Math.round(length * 1000);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(0.016, length),
      new THREE.MeshStandardMaterial({ map: makeTapeTexture(lengthMm), roughness: 0.6, side: THREE.DoubleSide }),
    );
    face.position.set(TAPE_X, H - length / 2, TAPE_Z);
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.012, 0.01), this.materials.dark);
    clip.position.set(TAPE_X, H + 0.004, TAPE_Z);
    const weight = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 20), this.materials.dark);
    weight.position.set(TAPE_X, H - length + 0.006, TAPE_Z);
    g.add(face, clip, weight);
    return g;
  }

  private buildProtractor(H: number): THREE.Object3D {
    const g = new THREE.Group();
    const disk = new THREE.Mesh(
      new THREE.CircleGeometry(PROTRACTOR_R, 96, Math.PI, Math.PI),
      new THREE.MeshStandardMaterial({ map: makeProtractorTexture(), transparent: true, roughness: 0.3, side: THREE.DoubleSide, depthWrite: false }),
    );
    disk.position.set(0, H, -0.006);
    disk.castShadow = false;
    g.add(disk);
    return g;
  }

  private buildStopwatch(): THREE.Object3D {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.014, 40), this.materials.dark);
    body.position.y = 0.007;
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.002, 40), this.materials.white);
    face.position.y = 0.0145;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.0025, 0.001, 0.022), this.materials.accent);
    hand.position.set(0, 0.016, -0.008);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.01, 16), this.materials.alu);
    crown.rotation.x = Math.PI / 2;
    crown.position.set(0, 0.007, -0.038);
    g.add(body, face, hand, crown);
    g.position.set(0.32, 0, 0.12);
    g.rotation.y = -0.5;
    return g;
  }

  setTheta(theta: number): void {
    if (theta !== this.theta) {
      this.theta = theta;
      this.swing.rotation.z = theta;
      this.dirty = true;
    }
  }

  /** Draw a frame if something changed. Returns true while an animation still runs. */
  render(now: number): boolean {
    let animating = false;
    // New equipment drops onto the table with a small bounce.
    // The last step of an animation must be drawn too, even when that frame came late (slow first frame).
    for (const item of this.items.values()) {
      const k = Math.min(1, (now - item.born) / 450);
      const ease = k >= 1 ? 1 : 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
      const y = (1 - ease) * 0.12;
      const scale = Math.max(0.001, 0.6 + 0.4 * ease);
      if (item.group.position.y !== y || item.group.scale.x !== scale) {
        item.group.position.y = y;
        item.group.scale.setScalar(scale);
        this.dirty = true;
      }
      if (k < 1) animating = true;
    }
    // A new ball grows from the hook.
    const r = this.setup?.bob ? BOBS[this.setup.bob].diameter / 2 : 0;
    if (r > 0) {
      const k = Math.min(1, (now - this.ballBorn) / 380);
      const ease = k >= 1 ? 1 : 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * Math.pow(k - 1, 2);
      const scale = Math.max(0.0001, r * ease);
      if (this.ball.scale.x !== scale) {
        this.ball.scale.setScalar(scale);
        this.dirty = true;
      }
      if (k < 1) animating = true;
    }
    if (this.fly && this.dragging === null) {
      this.camera.position.lerp(this.fly.position, 0.1);
      this.controls.target.lerp(this.fly.target, 0.1);
      if (this.camera.position.distanceToSquared(this.fly.position) < 1e-7 && this.controls.target.distanceToSquared(this.fly.target) < 1e-7) {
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

  private hitsBall(event: PointerEvent): boolean {
    if (!this.draggable || !this.ball.visible) {
      return false;
    }
    this.aim(event);
    return this.raycaster.intersectObject(this.hitBall, false).length > 0;
  }

  /** Angle of the pointer around the suspension point, in the swing plane z = 0. */
  private pointerAngle(event: PointerEvent): number | null {
    this.aim(event);
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const point = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(plane, point) || !this.setup) {
      return null;
    }
    const angle = Math.atan2(point.x, this.setup.clampHeight - point.y);
    return Math.max(-MAX_DRAG, Math.min(MAX_DRAG, angle));
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || !this.hitsBall(event)) {
      return;
    }
    event.preventDefault();
    this.controls.enabled = false;
    this.dragging = event.pointerId;
    this.canvas.setPointerCapture(event.pointerId);
    this.canvas.style.cursor = "grabbing";
    this.events.onGrab();
    const angle = this.pointerAngle(event);
    if (angle !== null) this.events.onDrag(angle);
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (this.dragging === event.pointerId) {
      const angle = this.pointerAngle(event);
      if (angle !== null) this.events.onDrag(angle);
      return;
    }
    if (event.pointerType === "mouse" && event.buttons === 0) {
      const over = this.hitsBall(event);
      if (over !== this.hovering) {
        this.hovering = over;
        this.canvas.style.cursor = over ? "grab" : "";
      }
    }
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (this.dragging !== event.pointerId) {
      return;
    }
    this.dragging = null;
    this.controls.enabled = true;
    this.canvas.style.cursor = this.hovering ? "grab" : "";
    this.events.onRelease();
  };

  private onPointerLeave = (): void => {
    if (this.dragging === null && this.hovering) {
      this.hovering = false;
      this.canvas.style.cursor = "";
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
    this.canvas.removeEventListener("pointercancel", this.onPointerUp);
    this.canvas.removeEventListener("pointerleave", this.onPointerLeave);
    this.controls.dispose();
    for (const id of [...this.items.keys()]) this.remove(id);
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) object.geometry.dispose();
    });
    Object.values(this.materials).forEach((material) => material.dispose());
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
