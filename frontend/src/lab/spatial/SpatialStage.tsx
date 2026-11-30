/* Draw and operate the spatial pendulum. Edit for the spatial scene or controls; copy for another independent experiment. */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { BOBS, HOOK } from "../physics";
import { makeMaterials, makeBallMaterial, TABLE } from "../equipment";
import { DEFAULT_SETUP, normalizeState, placeItem, removeItem, type Setup } from "../state";
import { SetupPanel } from "../ui/SetupPanel";
import { t } from "../../shared/i18n";
import { Bench } from "../bench";
import { SpatialPendulum } from "./physics";
import { RulerZoom } from "./RulerZoom";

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

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: element, antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    const world = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 30);
    camera.position.set(1.4, 1.2, 2.5);
    const controls = new OrbitControls(camera, element);
    controls.target.set(0, 0.63, -0.15);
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
    // A rigid 120 cm stainless ruler, its zero aligned with the suspension point.
    if (setup.tape && setup.clamp) {
      const ruler = new THREE.Mesh(
        new THREE.BoxGeometry(0.024, 1.2, 0.0015),
        new THREE.MeshStandardMaterial({ color: 0xc9cdd0, metalness: 0.8, roughness: 0.3 }),
      );
      ruler.position.set(0.045, 0.6, -0.035);
      world.add(ruler);
      const marks = new THREE.BufferGeometry();
      const vertices: number[] = [];
      for (let mm = 0; mm <= setup.clampHeight * 1000; mm += 5) {
        const len = mm % 10 === 0 ? 0.012 : 0.007;
        vertices.push(0.057 - len, setup.clampHeight - mm / 1000, -0.0339, 0.057, setup.clampHeight - mm / 1000, -0.0339);
      }
      marks.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
      world.add(new THREE.LineSegments(marks, new THREE.LineBasicMaterial({ color: 0x303438 })));
    }
    const ready = !!(setup.stand && setup.clamp && setup.string && setup.bob);
    const bob = setup.bob ? BOBS[setup.bob] : BOBS.steel30;
    const sim = new SpatialPendulum(setup.stringLength + HOOK + bob.diameter / 2, bob.diameter / 2, setup.clampHeight);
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
        sim.bob,
      );
      lastPoint.copy(sim.bob);
      lastTime = e.timeStamp;
      velocity.set(0, 0, 0);
      sim.hold(sim.bob);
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
      ball.position.copy(sim.bob);
      currentBall = sim.bob.clone();
      const onScale = dragging && setup.protractor && Math.abs(sim.bob.z) < 0.015 && sim.bob.distanceTo(sim.pivot) >= sim.length * 0.98;
      const angle = onScale ? Math.round((Math.abs(Math.atan2(sim.bob.x, sim.pivot.y - sim.bob.y)) * 180) / Math.PI) : null;
      setReading((last) => (last === angle ? last : angle));
      controls.update();
      renderer.render(world, camera);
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
      renderer.dispose();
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
