/* Draw and operate the spatial pendulum. Edit for the spatial scene or controls; copy for another independent experiment. */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { BOBS } from "../physics";
import { makeMaterials, makeBallMaterial, TABLE } from "../equipment";
import { DEFAULT_SETUP, normalizeState, placeItem, removeItem, type Setup } from "../state";
import { SetupPanel } from "../ui/SetupPanel";
import { t } from "../../shared/i18n";
import { Bench } from "../bench";
import { SpatialPendulum } from "./physics";
import { RulerZoom } from "./RulerZoom";
import { buildRuler } from "./ruler3d";

type Props = { initialState?: unknown; onStateChange?: (state: unknown) => void; panelTarget?: HTMLElement | null; panelMode?: "equipment" | "measurements" };

type SceneHandle = { reset: () => void };

export function SpatialStage({ initialState, onStateChange, panelTarget, panelMode = "equipment" }: Props) {
  const [setup, setSetup] = useState<Setup>(() => {
    const normalized = normalizeState(initialState).setup;
    return initialState && typeof initialState === "object" && "setup" in initialState ? normalized : { ...DEFAULT_SETUP };
  });
  const [reading, setReading] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [stopped, setStopped] = useState(true);
  const [throwEnabled, setThrowEnabled] = useState(false);
  const [sidePlane, setSidePlane] = useState(false);
  const mode = useRef({ throwEnabled, sidePlane });
  mode.current = { throwEnabled, sidePlane };
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<SceneHandle | null>(null);
  const changed = useRef(onStateChange);
  changed.current = onStateChange;
  useEffect(() => {
    changed.current?.({ setup });
  }, [setup]);

  // One WebGL renderer for the life of the page: the scene below is rebuilt on every setup change (a slider moves many
  // times a second), and a new renderer each time would run out of WebGL contexts in the browser.
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  // Where the student was looking from, kept across those rebuilds.
  const view = useRef<{ position: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    try {
      const renderer = new THREE.WebGLRenderer({ canvas: element, antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      rendererRef.current = renderer;
    } catch {
      setFailed(true);
    }
    return () => {
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    const element = canvas.current;
    const renderer = rendererRef.current;
    if (!element || !renderer) return;
    const world = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 30);
    camera.position.copy(view.current?.position ?? new THREE.Vector3(1.4, 1.2, 2.5));
    const controls = new OrbitControls(camera, element);
    controls.target.copy(view.current?.target ?? new THREE.Vector3(0, 0.63, -0.15));
    controls.enableDamping = true;
    controls.minDistance = 0.45;
    controls.maxDistance = 5;
    controls.maxPolarAngle = Math.PI / 2 + 0.05;
    world.add(new THREE.HemisphereLight(0xffffff, 0xb8b9bc, 2));
    const light = new THREE.DirectionalLight(0xffffff, 2);
    light.position.set(2, 4, 3);
    world.add(light);
    const materials = makeMaterials();
    const ballMaterials = { steel30: makeBallMaterial("steel30"), brass20: makeBallMaterial("brass20"), wood30: makeBallMaterial("wood30") };
    const table = new THREE.Mesh(new THREE.BoxGeometry(TABLE.width, 0.04, TABLE.depth), new THREE.MeshStandardMaterial({ color: 0xe9e4da }));
    table.position.set(0, -0.02, TABLE.centerZ);
    world.add(table);
    let currentBall = new THREE.Vector3(0, setup.clampHeight - setup.stringLength, 0);
    const bench = new Bench(
      world,
      camera,
      element,
      {
        onPlace: (item, options) => {
          const result = placeItem(setup, item, options);
          if (!("error" in result)) setSetup(result.setup);
        },
        onRemove: (item) => setSetup(removeItem(setup, item)),
        onHint: () => {},
      },
      () => currentBall,
      false,
    );
    bench.setSetup(setup);
    bench.assembling = true;
    // The steel ruler: zero at the suspension point, a number at every centimetre (ruler3d.ts).
    const ruler = setup.tape && setup.clamp ? buildRuler(setup.clampHeight, Math.min(8, renderer.capabilities.getMaxAnisotropy())) : null;
    if (ruler) world.add(ruler.group);
    const ready = !!(setup.stand && setup.clamp && setup.string && setup.bob);
    const bob = setup.bob ? BOBS[setup.bob] : BOBS.steel30;
    const sim = new SpatialPendulum(setup.stringLength, bob, setup.clampHeight);
    const geometry = new THREE.BufferGeometry().setFromPoints(sim.points);
    const rope = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0x262626 }));
    const ball = new THREE.Mesh(new THREE.SphereGeometry(bob.diameter / 2, 32, 24), ballMaterials[bob.id]);
    rope.visible = ready;
    ball.visible = ready;
    world.add(rope, ball);
    const ray = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let carrying = false;
    let dragging = false;
    let dragPlane = new THREE.Plane();
    let horizontalDrag = false;
    let lastPoint = new THREE.Vector3();
    let lastTime = 0;
    let velocity = new THREE.Vector3();
    const aim = (e: PointerEvent) => {
      const rect = element.getBoundingClientRect();
      pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, (-(e.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(pointer, camera);
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      aim(e);
      if (!ready || !ray.intersectObject(ball).length) {
        const picked = bench.pick(ray);
        if (!picked) return;
        const rect = element.getBoundingClientRect();
        carrying = true;
        controls.enabled = false;
        element.setPointerCapture(e.pointerId);
        bench.begin(picked.id, picked.point, ray, e.clientX - rect.left, e.clientY - rect.top);
        e.stopImmediatePropagation();
        return;
      }
      setStopped(false);
      dragging = true;
      controls.enabled = false;
      element.setPointerCapture(e.pointerId);
      horizontalDrag = mode.current.sidePlane || e.shiftKey;
      dragPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        horizontalDrag ? new THREE.Vector3(0, 1, 0) : camera.getWorldDirection(new THREE.Vector3()),
        sim.ball,
      );
      lastPoint.copy(sim.ball);
      lastTime = e.timeStamp;
      velocity.set(0, 0, 0);
      sim.hold(sim.ball);
      e.stopImmediatePropagation();
    };
    const move = (e: PointerEvent) => {
      if (carrying) {
        aim(e);
        const rect = element.getBoundingClientRect();
        bench.move(ray, e.clientX - rect.left, e.clientY - rect.top);
        return;
      }
      if (!dragging) return;
      const horizontal = mode.current.sidePlane || e.shiftKey;
      if (horizontal !== horizontalDrag) {
        horizontalDrag = horizontal;
        dragPlane.setFromNormalAndCoplanarPoint(horizontal ? new THREE.Vector3(0, 1, 0) : camera.getWorldDirection(new THREE.Vector3()), lastPoint);
        velocity.set(0, 0, 0);
      }
      aim(e);
      const point = ray.ray.intersectPlane(dragPlane, new THREE.Vector3());
      if (!point) return;
      const target = sim.hold(point);
      const dt = (e.timeStamp - lastTime) / 1000;
      if (dt > 0.005 && dt < 0.2) velocity.copy(target).sub(lastPoint).divideScalar(dt).clampLength(0, 5);
      lastPoint.copy(target);
      lastTime = e.timeStamp;
    };
    const up = (e: PointerEvent) => {
      if (carrying) {
        carrying = false;
        bench.end();
        controls.enabled = true;
        return;
      }
      if (!dragging) return;
      dragging = false;
      controls.enabled = true;
      sim.release(mode.current.throwEnabled && e.timeStamp - lastTime < 100 ? velocity : new THREE.Vector3());
    };
    element.addEventListener("pointerdown", down, true);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("pointercancel", up);
    const resize = () => {
      const w = element.clientWidth,
        h = element.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    scene.current = {
      reset: () => {
        sim.reset();
      },
    };
    let raf = 0,
      previous = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (previous) sim.step(Math.min((now - previous) / 1000, 0.05));
      const dt = previous ? Math.min((now - previous) / 1000, 0.05) : 0;
      previous = now;
      bench.update(now, dt);
      geometry.setFromPoints(sim.points);
      ball.position.copy(sim.ball);
      currentBall = sim.ball.clone();
      const onScale = dragging && setup.protractor && Math.abs(sim.ball.z) < 0.015 && sim.ball.distanceTo(sim.pivot) >= sim.length * 0.98;
      const angle = onScale ? Math.round((Math.abs(Math.atan2(sim.ball.x, sim.pivot.y - sim.ball.y)) * 180) / Math.PI) : null;
      setReading((last) => (last === angle ? last : angle));
      controls.update();
      // The table, graph and conclusion tabs hide the scene: keep the physics running but do not draw it,
      // which saves weak school laptops a lot of work.
      if (element.checkVisibility?.({ visibilityProperty: true }) !== false) renderer.render(world, camera);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      element.removeEventListener("pointerdown", down, true);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("pointercancel", up);
      controls.dispose();
      bench.dispose();
      world.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments || o instanceof THREE.Line) o.geometry.dispose();
      });
      Object.values(materials).forEach((m) => m.dispose());
      Object.values(ballMaterials).forEach((m) => m.dispose());
      ruler?.dispose();
      view.current = { position: camera.position.clone(), target: controls.target.clone() };
      scene.current = null;
    };
  }, [setup]);

  return (
    <>
      <div className="stage3d">
        <canvas ref={canvas} role="img" aria-label={t("lab.scene")} />
        {failed ? <p className="no3d">{t("lab.noWebgl")}</p> : null}
        {reading !== null ? (
          <span className="stage-tip">
            {reading}
            {t("measure.byProtractor")}
          </span>
        ) : null}
        <div className="stage-tools">
          <label>
            <input type="checkbox" checked={throwEnabled} onChange={(e) => setThrowEnabled(e.target.checked)} /> {t("spatial.throw")}
          </label>
          <label>
            {t("spatial.plane")}{" "}
            <select value={sidePlane ? "side" : "front"} onChange={(e) => setSidePlane(e.target.value === "side")}>
              <option value="front">{t("spatial.frontPlane")}</option>
              <option value="side">{t("spatial.sidePlane")}</option>
            </select>
          </label>
          <button
            className="btn secondary sm"
            type="button"
            onClick={() => {
              scene.current?.reset();
              setStopped(true);
            }}
          >
            {t("measure.stop")}
          </button>
        </div>
      </div>
      {panelTarget
        ? createPortal(
            <div>
              {panelMode === "equipment" ? <SetupPanel spatial setup={setup} onChange={setSetup} onNext={() => {}} /> : null}
              {setup.tape && setup.bob && stopped ? <RulerZoom stringLength={setup.stringLength} bob={setup.bob} /> : null}
            </div>,
            panelTarget,
          )
        : null}
    </>
  );
}
