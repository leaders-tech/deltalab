/*
This file draws the equipment of the topic § 2.3 in 3D with three.js: a pocket calculator on a lab table. Its display
shows the number and the error of a result with all their digits (show), the student writes them down rounded. The
display is a canvas texture; the keys are only there to make the calculator a calculator. The view can be turned.
Edit this file when the calculator, the table, the light or the camera change.
Copy this file as a starting point when another olympiad topic needs a small 3D table.
*/

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { fitView } from "../lab/scene";

/** One line of the display: the symbol of the quantity and its number with all the digits. */
export type DisplayLine = { symbol: string; text: string };

/** The calculator: width, thickness and length, metres. It lies on the table, the display is near its far end. */
const BODY = { width: 0.08, height: 0.014, length: 0.15 };

function displayTexture(lines: DisplayLine[]): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 300;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas is not available");
  ctx.fillStyle = "#cbd6bd";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#1f261b";
  ctx.textBaseline = "middle";
  lines.slice(0, 2).forEach((line, i) => {
    const y = 85 + i * 135;
    ctx.textAlign = "left";
    ctx.font = "600 46px Inter, system-ui, sans-serif";
    ctx.fillText(line.symbol, 24, y);
    ctx.textAlign = "right";
    ctx.font = "700 74px ui-monospace, Menlo, Consolas, monospace";
    ctx.fillText(line.text, canvas.width - 24, y);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export class CalculatorScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.01, 5);
  private controls: OrbitControls;
  private resizeObserver: ResizeObserver;
  private display: THREE.Mesh;
  private displayMaterial: THREE.MeshBasicMaterial;
  private disposables: { dispose: () => void }[] = [];
  private frame = 0;
  private dirty = true;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a949c, 0.9));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(-0.3, 1, 0.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -0.2, right: 0.2, top: 0.2, bottom: -0.2, near: 0.2, far: 2 });
    sun.shadow.bias = -0.0002;
    this.scene.add(sun);

    const table = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 0.4), new THREE.MeshStandardMaterial({ color: 0xc8d0d6, roughness: 0.6 }));
    table.position.y = -0.015;
    table.receiveShadow = true;
    this.scene.add(table);
    this.track(table.geometry, table.material as THREE.Material);

    // The calculator: a body, a solar strip, the display, and a grid of keys.
    const body = new THREE.Mesh(
      new RoundedBoxGeometry(BODY.width, BODY.height, BODY.length, 4, 0.006),
      new THREE.MeshStandardMaterial({ color: 0x2d3338, roughness: 0.45 }),
    );
    body.position.y = BODY.height / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    this.scene.add(body);
    this.track(body.geometry, body.material as THREE.Material);

    const top = BODY.height + 0.0003;
    const solar = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.008), new THREE.MeshStandardMaterial({ color: 0x3b2b24, roughness: 0.3 }));
    solar.rotation.x = -Math.PI / 2;
    solar.position.set(0, top, -0.066);
    this.scene.add(solar);
    this.track(solar.geometry, solar.material as THREE.Material);

    this.displayMaterial = new THREE.MeshBasicMaterial({ map: displayTexture([]) });
    this.display = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.031), this.displayMaterial);
    this.display.rotation.x = -Math.PI / 2;
    this.display.position.set(0, top + 0.0002, -0.04);
    this.scene.add(this.display);
    this.track(this.display.geometry, this.displayMaterial);

    const keyGeometry = new RoundedBoxGeometry(0.014, 0.005, 0.0105, 2, 0.0018);
    const darkKey = new THREE.MeshStandardMaterial({ color: 0x59636b, roughness: 0.5 });
    const lightKey = new THREE.MeshStandardMaterial({ color: 0xe8ecef, roughness: 0.5 });
    const orangeKey = new THREE.MeshStandardMaterial({ color: 0xe2873a, roughness: 0.5 });
    this.track(keyGeometry, darkKey, lightKey, orangeKey);
    for (let row = 0; row < 5; row += 1) {
      for (let column = 0; column < 4; column += 1) {
        const key = new THREE.Mesh(keyGeometry, column === 3 ? orangeKey : row === 0 ? darkKey : lightKey);
        key.position.set(-0.0285 + column * 0.019, BODY.height + 0.0014, -0.005 + row * 0.0145);
        key.castShadow = true;
        this.scene.add(key);
      }
    }

    // A pencil beside the calculator, for the record on paper.
    const pencil = new THREE.Group();
    const wood = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.15, 6), new THREE.MeshStandardMaterial({ color: 0xe0b341, roughness: 0.6 }));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0035, 0.012, 6), new THREE.MeshStandardMaterial({ color: 0xd9b88f, roughness: 0.7 }));
    tip.position.y = -0.081;
    tip.rotation.x = Math.PI;
    pencil.add(wood, tip);
    pencil.rotation.set(Math.PI / 2, 0, 0.12);
    pencil.position.set(0.075, 0.0035, 0.01);
    pencil.traverse((item) => (item.castShadow = true));
    this.scene.add(pencil);
    this.track(wood.geometry, wood.material as THREE.Material, tip.geometry, tip.material as THREE.Material);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.zoomToCursor = true;
    this.controls.minDistance = 0.08;
    this.controls.maxDistance = 0.8;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
    this.controls.addEventListener("change", () => (this.dirty = true));

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
    this.resetView();
    this.frame = requestAnimationFrame(this.loop);
  }

  private track(...items: { dispose: () => void }[]): void {
    this.disposables.push(...items);
  }

  /** Writes the lines on the display. */
  show(lines: DisplayLine[]): void {
    this.displayMaterial.map?.dispose();
    this.displayMaterial.map = displayTexture(lines);
    this.displayMaterial.needsUpdate = true;
    this.dirty = true;
  }

  /** The camera above the calculator, a little from the front, so that the display is read easily. */
  resetView(): void {
    const half = BODY.width / 2 + 0.09;
    const points = [-half, half].flatMap((x) => [0, BODY.height].flatMap((y) => [-BODY.length / 2, BODY.length / 2].map((z) => new THREE.Vector3(x, y, z))));
    const direction = new THREE.Vector3(0, Math.sin(1.0), Math.cos(1.0));
    const { target, distance } = fitView(points, direction, this.camera.fov, Math.max(0.5, this.camera.aspect));
    this.camera.position.copy(target.clone().add(direction.multiplyScalar(distance * 1.05)));
    this.controls.target.copy(target);
    this.controls.update();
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

  private loop = (): void => {
    this.frame = requestAnimationFrame(this.loop);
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
    this.displayMaterial.map?.dispose();
    for (const item of this.disposables) item.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
  }
}
