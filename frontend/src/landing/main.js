/*
This file runs the landing page: the draggable 3D pendulum, the scroll scenes, and the buttons that depend on login.
Edit this file when the landing page behaviour changes. The lab itself lives in the React app (src/lab).
Do not copy this file. Start new interactive pages in the React app instead.
*/

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Pendulum, clamp } from './landingPhysics.js';
import './landing.css';
import './report.js';
const $ = (id) => document.getElementById(id);

const RAD = Math.PI / 180, TAU = Math.PI * 2;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sat = (t) => clamp(t, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const soft = (t) => { const c = .9, c3 = c + 1; return 1 + c3 * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const ru = (n, d = 2) => n.toFixed(d).replace('.', ',');
const follow = (cur, target, dt, speed = 4.5) => (cur === null || reduced ? target : cur + (target - cur) * (1 - Math.exp(-dt * speed)));
const progressOf = (el) => { const r = el.getBoundingClientRect(); return sat(-r.top / Math.max(1, r.height - innerHeight)); };
// Shrink an object; hide it completely when it is almost gone, otherwise a 0.001-sized mesh still shows as a dot.
const shrink = (obj, s) => { obj.scale.setScalar(Math.max(.001, s)); obj.visible = s > .003; };

/* ---------- pendulum physics (works even without 3D) ---------- */
// The arm sticks out of the stand towards the viewer (along z), so the swing plane z = 0 is free:
// the ball and the thread never pass through the rod, the base, or the arm, at any length and angle.
const WORLD_PER_M = 2.6, PIVOT_Y = 2.0, MAX = 60 * RAD, ARM = 1.7, RING_R = .075, ARM_Y = PIVOT_Y + RING_R;
const lengthControl = $('lengthControl'), angleControl = $('angleControl'), playBtn = $('playBtn');
const model = new Pendulum({ length: .8, amplitude: 20 * RAD, damping: .12 });
let angle = 20 * RAD, playing = !reduced, dragging = false, period = null, lastCross = null, heroVisible = true;
let hero = null, build = null, mech = null;

function readouts() { $('periodValue').textContent = period === null ? '—' : ru(period); $('timeValue').textContent = ru(model.time, 1); }
function syncLabels() {
  $('lengthValue').textContent = Math.round(model.length * 100) + ' см';
  $('angleValue').textContent = ru(Math.abs(angle) / RAD, 1).replace(/,0$/, '') + '°';
  angleControl.value = (Math.abs(angle) / RAD).toFixed(1);
}
function clearRun() { period = null; lastCross = null; }
function stepHero(dt) {
  if (!playing || dragging) return false;
  const th0 = model.theta, t0 = model.time;
  model.step(dt);
  if (th0 > 0 && model.theta <= 0 && model.omega < 0) {
    const c = t0 + dt * th0 / (th0 - model.theta);
    if (lastCross !== null) period = c - lastCross;
    lastCross = c;
  }
  readouts();
  return true;
}
function reset(fromAngle) {
  if (fromAngle) angle = clamp(Number(angleControl.value), 0, 60) * RAD;
  model.reset({ length: clamp(Number(lengthControl.value), 40, 120) / 100, amplitude: angle });
  clearRun(); syncLabels(); readouts(); if (hero) hero.sync(true); kick();
}
function setPlaying(v) { playing = v; playBtn.textContent = v ? 'Пауза' : 'Пуск'; playBtn.setAttribute('aria-pressed', String(v)); kick(); }
lengthControl.addEventListener('input', () => reset(false));
angleControl.addEventListener('input', () => reset(true));
$('resetBtn').addEventListener('click', () => reset(false));
playBtn.addEventListener('click', () => setPlaying(!playing));
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !heroVisible) return;
  if (e.code === 'KeyP') { setPlaying(!playing); e.preventDefault(); }
  if (e.code === 'KeyR') { reset(false); e.preventDefault(); }
});
new IntersectionObserver((en) => { heroVisible = en[0].isIntersecting; if (heroVisible) kick(); }).observe(document.querySelector('.stage'));

/* ---------- finishes ---------- */
let finish = '#dddc8c';
document.querySelectorAll('.sw').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.sw').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  $('finishName').textContent = b.dataset.n;
  document.querySelector('.stage').style.setProperty('--tint', b.dataset.t);
  finish = b.dataset.c;
  [hero, build, mech].forEach((v) => v && v.setFinish(finish));
  kick();
}));

/* ---------- one render loop for every scene ---------- */
const views = [];
let raf = null, last = 0;
function kick() { if (raf === null) raf = requestAnimationFrame(loop); }
function loop(now) {
  raf = null;
  const dt = last ? Math.min(.05, (now - last) / 1000) : 0;
  last = now;
  let again = false;
  if (heroVisible && stepHero(dt)) { again = true; if (hero) hero.sync(); }
  for (const v of views) {
    if (!v.visible) continue;
    if (v.tick && v.tick(dt, now / 1000)) again = true;
    if (v.dirty) { v.renderer.render(v.scene, v.camera); v.dirty = false; }
  }
  if (again) kick(); else last = 0;
}
addEventListener('scroll', () => { views.forEach((v) => { if (v.scrolly) v.dirty = true; }); kick(); }, { passive: true });

readouts(); syncLabels(); setPlaying(playing);

// Some old computers have no WebGL: then the page still works, only without the 3D scenes.
let webgl = false;
try {
  const probe = document.createElement('canvas');
  webgl = !!(probe.getContext('webgl2') || probe.getContext('webgl'));
} catch { webgl = false; }
if (!webgl) document.querySelector('.stage').classList.add('no3d');

if (webgl) {
  function makeView(canvas, fov = 30) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose();
    const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(3, 6, 5); scene.add(key);
    const camera = new THREE.PerspectiveCamera(fov, 1, .1, 100);
    const v = { canvas, renderer, scene, camera, visible: false, dirty: true };
    new ResizeObserver(() => {
      const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false); camera.aspect = w / h; if (v.onResize) v.onResize(); camera.updateProjectionMatrix(); v.dirty = true; kick();
    }).observe(canvas);
    new IntersectionObserver((en) => { v.visible = en[0].isIntersecting; if (v.visible) { v.dirty = true; kick(); } }, { rootMargin: '120px' }).observe(canvas);
    views.push(v);
    return v;
  }
  const materials = () => ({
    alu: new THREE.MeshStandardMaterial({ color: 0xdfe1e4, metalness: .85, roughness: .22 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2e3642, metalness: .35, roughness: .42 }),
    thread: new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: .6 }),
    bob: new THREE.MeshPhysicalMaterial({ color: finish, metalness: .1, roughness: .28, clearcoat: .9, clearcoatRoughness: .12 }),
  });
  // The stand: a long base, the rod at the back, a muff with a screw, and the arm pointing forward to the suspension ring.
  // Sizes do not overlap: the ring (inner radius .059) goes around the arm (radius .045), the thread starts at the ring bottom.
  function buildStand(m) {
    const g = new THREE.Group(), parts = [];
    const add = (mesh, x, y, z, rx = 0, rz = 0) => { mesh.position.set(x, y, z); mesh.rotation.set(rx, 0, rz); mesh.userData.home = { p: mesh.position.clone(), r: mesh.rotation.clone() }; g.add(mesh); parts.push(mesh); return mesh; };
    add(new THREE.Mesh(new THREE.BoxGeometry(1.5, .14, 2.4), m.dark), 0, -2.27, -ARM / 2 - .1);
    add(new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 4.5, 32), m.alu), 0, .05, -ARM);
    add(new THREE.Mesh(new THREE.BoxGeometry(.26, .26, .26), m.dark), 0, ARM_Y, -ARM);
    add(new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .14, 24), m.alu), .2, ARM_Y, -ARM, 0, Math.PI / 2);
    add(new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, ARM + .25, 32), m.alu), 0, ARM_Y, (-ARM + .25) / 2, Math.PI / 2);
    add(new THREE.Mesh(new THREE.SphereGeometry(.07, 20, 14), m.alu), 0, ARM_Y, .25);
    add(new THREE.Mesh(new THREE.TorusGeometry(RING_R, .016, 12, 40), m.alu), 0, ARM_Y, 0);
    const swing = new THREE.Group(); swing.position.set(0, PIVOT_Y, 0); g.add(swing);
    const thread = new THREE.Mesh(new THREE.CylinderGeometry(.013, .013, 1, 8), m.thread); swing.add(thread);
    const bob = new THREE.Mesh(new THREE.SphereGeometry(.3, 64, 40), m.bob); swing.add(bob);
    const setLength = (L) => { thread.scale.y = L - .3; thread.position.y = -(L - .3) / 2; bob.position.y = -L; };
    return { g, parts, swing, bob, setLength };
  }

  /* ---------- 1. hero: draggable pendulum, drops in on load ---------- */
  hero = (() => {
    const canvas = $('heroCanvas'), v = makeView(canvas, 30), m = materials();
    v.scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d8dc, .5));
    // Turned so the rod stands to the left behind the ball; the swing plane still faces the viewer.
    const st = buildStand(m), rig = st.g; rig.rotation.y = .5; v.scene.add(rig);
    const hit = new THREE.Mesh(new THREE.SphereGeometry(.8, 12, 8), new THREE.MeshBasicMaterial({ visible: false })); st.swing.add(hit);
    const arcMat = new THREE.LineDashedMaterial({ color: 0x86868b, dashSize: .07, gapSize: .07 });
    let arc = null;
    function rebuildArc() {
      if (arc) { rig.remove(arc); arc.geometry.dispose(); }
      const L = model.length * WORLD_PER_M, ext = Math.max(Math.abs(angle), 10 * RAD), pts = [];
      for (let i = 0; i <= 48; i++) { const a = -ext + 2 * ext * i / 48; pts.push(new THREE.Vector3(Math.sin(a) * L, PIVOT_Y - Math.cos(a) * L, 0)); }
      arc = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), arcMat); arc.computeLineDistances(); rig.add(arc);
    }
    function sync(full) {
      st.setLength(model.length * WORLD_PER_M); hit.position.y = st.bob.position.y;
      st.swing.rotation.z = model.theta; if (full) rebuildArc(); v.dirty = true;
    }
    v.onResize = () => {
      // Room for the whole stand plus a margin at the bottom, so the hint pill never covers the base.
      const fit = 2 * Math.tan(15 * RAD), dist = Math.max(6.2 / fit, 5.4 / (fit * v.camera.aspect));
      v.camera.position.set(0, .3, dist); v.camera.lookAt(-.3, -.3, 0);
    };
    // intro: parts fall onto the table one by one, then the ball pops in
    let intro = reduced ? 1 : 0;
    const settle = () => {
      st.parts.forEach((p, i) => { const k = sat((intro * 1.6 - i * .11) / 1); const e = 1 - Math.pow(1 - k, 4); p.position.y = p.userData.home.p.y + (1 - e) * 3.2; p.rotation.y = (1 - e) * .9; });
      shrink(st.swing, intro >= 1 ? 1 : soft(sat((intro - .55) / .45))); if (arc) arc.visible = intro > .9;
    };
    let hs = 1;
    v.tick = (dt) => {
      const want = hover ? 1.07 : 1, moving = Math.abs(want - hs) > .001;
      if (moving) { hs = follow(hs, want, dt, 12); st.bob.scale.setScalar(hs); v.dirty = true; }
      if (intro >= 1) return moving;
      intro = Math.min(1, intro + dt / 2.6); settle(); v.dirty = true; return true;
    };
    settle();

    // dragging
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(), tmp = new THREE.Vector3();
    let pid = null, grabOffset = 0, samples = [], hover = false;
    const aim = (x, y) => { const r = canvas.getBoundingClientRect(); ndc.set((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, v.camera); };
    function onPlane(x, y) {
      aim(x, y);
      plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1).applyQuaternion(rig.quaternion), rig.localToWorld(new THREE.Vector3(0, PIVOT_Y, 0)));
      return ray.ray.intersectPlane(plane, tmp) ? rig.worldToLocal(tmp.clone()) : null;
    }
    function nearBob(x, y) {
      if (intro < 1) return false;
      aim(x, y); if (ray.intersectObject(hit).length) return true;
      const p = onPlane(x, y); if (!p) return false;
      const L = model.length * WORLD_PER_M;
      return Math.hypot(p.x - Math.sin(model.theta) * L, p.y - (PIVOT_Y - Math.cos(model.theta) * L)) < .75;
    }
    const cursorAngle = (p) => Math.atan2(p.x, PIVOT_Y - p.y);
    function setHover(on) { if (on === hover) return; hover = on; canvas.classList.toggle('grab', on); kick(); }
    function moveTo(x, y) {
      const p = onPlane(x, y); if (!p) return;
      let a = cursorAngle(p) + grabOffset; a = Math.atan2(Math.sin(a), Math.cos(a));
      angle = clamp(a, -MAX, MAX); model.setState(angle, 0);
      const now = performance.now(); samples.push({ t: now, a: angle }); while (samples.length > 2 && now - samples[0].t > 120) samples.shift();
      syncLabels(); sync(true); kick();
    }
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !nearBob(e.clientX, e.clientY)) return;
      const p = onPlane(e.clientX, e.clientY); if (!p) return;
      e.preventDefault(); dragging = true; pid = e.pointerId; canvas.classList.add('drag'); canvas.setPointerCapture(pid);
      grabOffset = model.theta - cursorAngle(p); samples = []; clearRun(); moveTo(e.clientX, e.clientY);
    });
    canvas.addEventListener('touchstart', (e) => { const t = e.touches[0]; if (t && nearBob(t.clientX, t.clientY)) e.preventDefault(); }, { passive: false });
    canvas.addEventListener('touchmove', (e) => { if (dragging) e.preventDefault(); }, { passive: false });
    canvas.addEventListener('pointermove', (e) => {
      if (dragging && e.pointerId === pid) moveTo(e.clientX, e.clientY);
      else if (e.pointerType === 'mouse' && !dragging) setHover(nearBob(e.clientX, e.clientY));
    });
    canvas.addEventListener('pointerleave', () => { if (!dragging) setHover(false); });
    const up = (e) => {
      if (!dragging || e.pointerId !== pid) return;
      dragging = false; pid = null; canvas.classList.remove('drag');
      let omega = 0;
      if (samples.length > 1) { const a = samples[0], b = samples[samples.length - 1]; if (b.t - a.t > 8) omega = (b.a - a.a) / ((b.t - a.t) / 1000); }
      model.setState(angle, clamp(omega, -7, 7)); model.time = 0; clearRun(); readouts(); sync(true);
      if (!playing) setPlaying(true); else kick();
    };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

    rebuildArc(); sync(true);
    return { v, sync, setFinish: (c) => { m.bob.color.set(c); v.dirty = true; } };
  })();

  /* ---------- 2. the stand explodes and assembles with scroll, then measures and plots ---------- */
  build = (() => {
    const section = $('build'), v = makeView($('buildCanvas'), 30), m = materials();
    v.scrolly = true;
    v.scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d8dc, .5));
    const st = buildStand(m), world = new THREE.Group(); world.add(st.g); v.scene.add(world);
    st.setLength(.8 * WORLD_PER_M);
    const all = [...st.parts, st.swing];
    st.swing.userData.home = { p: st.swing.position.clone(), r: st.swing.rotation.clone() };
    // Where each part starts before it flies into place: base, rod, muff, screw, arm, end cap, ring, thread with ball.
    // Chosen by hand so the flying parts stay inside the picture and to the right of the text column.
    const offsets = [[.9, -.6, 1.6], [1.9, .1, -1.2], [-.6, .9, 1.4], [1.4, 1.2, .8], [1.6, .5, 1.2], [2.2, .9, .4], [-.4, .5, 1.8], [1.2, -.3, 1.6]];
    // The thread with the ball only tilts while it flies: turned upside down it would stick out of the top of the picture.
    const flyOut = all.map((p, i) => ({
      d: new THREE.Vector3(...offsets[i % offsets.length]),
      r: p === st.swing ? new THREE.Euler(0, .6, .7) : new THREE.Euler(i * 1.3 + .6, i * .9 + 1.1, i * 2.1 + .3),
    }));
    // stopwatch
    const watch = new THREE.Group(); watch.position.set(1.15, 1.25, .9); world.add(watch);
    watch.add(new THREE.Mesh(new THREE.TorusGeometry(.48, .035, 16, 96), m.alu));
    const face = new THREE.Mesh(new THREE.CylinderGeometry(.46, .46, .05, 64), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5 }));
    face.rotation.x = Math.PI / 2; watch.add(face);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .14, 20), m.alu); crown.position.y = .58; watch.add(crown);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(.035, .36, .03), m.dark); hand.geometry.translate(0, .18, 0); hand.position.z = .045; watch.add(hand);
    let sweep = null;
    const sweepMat = new THREE.MeshStandardMaterial({ color: 0x0071e3, roughness: .4 });
    function setSweep(f) {
      if (sweep) { watch.remove(sweep); sweep.geometry.dispose(); }
      if (f <= .002) { sweep = null; return; }
      sweep = new THREE.Mesh(new THREE.TorusGeometry(.4, .022, 8, 64, f * TAU), sweepMat);
      sweep.rotation.z = Math.PI / 2; sweep.scale.x = -1; sweep.position.z = .04; watch.add(sweep);
    }
    // 3D graph: axes, points that pop in, best-fit rod
    const graph = new THREE.Group(); graph.position.set(2.3, -1.4, 0); graph.rotation.y = -.25; world.add(graph);
    const axis = (len, rz) => { const a = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, len, 12), m.dark); a.geometry.translate(0, len / 2, 0); a.rotation.z = rz; graph.add(a); return a; };
    const ax = axis(3, -Math.PI / 2), ay = axis(2.6, 0);
    const pts = [[.5, .45], [1.1, .95], [1.7, 1.45], [2.3, 1.95]].map(([x, y]) => { const s = new THREE.Mesh(new THREE.SphereGeometry(.11, 32, 20), m.bob); s.position.set(x, y, 0); graph.add(s); return s; });
    const fitLen = Math.hypot(2.5, 2.1);
    const fitRod = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, fitLen, 12), sweepMat);
    fitRod.geometry.translate(0, fitLen / 2, 0); fitRod.position.set(.1, .12, 0); fitRod.rotation.z = -Math.atan2(2.5, 2.1); graph.add(fitRod);

    const steps = [...document.querySelectorAll('#steps li')], formula = $('formula');
    let shownStep = -1;
    v.onResize = () => {};
    let sp = null;
    v.tick = (dt, t) => {
      sp = follow(sp, progressOf(section), dt); const p = sp;
      // assembly 0 → .36
      const a = ease(sat(p / .36));
      all.forEach((part, i) => {
        const k = ease(sat((a * 1.25) - i * .04)), o = flyOut[i], h = part.userData.home;
        part.position.set(h.p.x + o.d.x * (1 - k), h.p.y + o.d.y * (1 - k), h.p.z + o.d.z * (1 - k));
        part.rotation.set(h.r.x + o.r.x * (1 - k), h.r.y + o.r.y * (1 - k), h.r.z + o.r.z * (1 - k));
      });
      // measuring .38 → .62: real swing, stopwatch sweeps
      const meas = ease(sat((p - .35) / .08)), amp = (reduced ? 0 : .42) * meas * lerp(1, .55, ease(sat((p - .6) / .1)));
      if (a >= 1) st.swing.rotation.z = amp * Math.cos(TAU * t / 1.79);
      // The stopwatch leaves before the graph grows, so it never sits on top of the graph axes.
      const ws = soft(sat((p - .35) / .09)) * (1 - ease(sat((p - .56) / .06)));
      shrink(watch, ws);
      const f = reduced ? sat((p - .4) / .2) : (meas > 0 ? (t % 3.6) / 3.6 : 0);
      hand.rotation.z = -f * TAU; setSweep(p > .38 ? f : 0);
      // plotting .6 → .82
      const gp = sat((p - .6) / .22);
      const axisK = ease(sat(gp / .25));
      ax.scale.y = ay.scale.y = Math.max(.001, axisK); ax.visible = ay.visible = axisK > .003;
      pts.forEach((s, i) => shrink(s, soft(sat((gp - .18 - i * .13) / .22))));
      const fitK = ease(sat((gp - .8) / .2));
      fitRod.scale.y = Math.max(.001, fitK); fitRod.visible = fitK > .003;
      // camera: orbit while assembling, then glide right to the graph
      const fit = 2 * Math.tan(15 * RAD), wide = v.camera.aspect;
      const dist = Math.max(6.6 / fit, 7.8 / (fit * wide)) * lerp(1, 1.18, ease(sat((p - .55) / .25)));
      const orbit = lerp(-1.05, -.3, a) + (reduced ? 0 : Math.sin(t * .25) * .04);
      // On a narrow screen glide further right, otherwise the end of the graph is cut off by the screen edge.
      const tx = lerp(-1.2, wide > 1.1 ? .9 : 2.1, ease(sat((p - .55) / .25)));
      const shift = wide > 1.1 ? -1.6 : 0;
      v.camera.position.set(tx + shift + Math.sin(orbit) * dist, .6 + (wide > 1.1 ? 0 : 1.2), Math.cos(orbit) * dist);
      v.camera.lookAt(tx + shift, wide > 1.1 ? 0 : .9, 0);
      // overlay
      const idx = p < .37 ? 0 : p < .6 ? 1 : p < .82 ? 2 : 3;
      if (idx !== shownStep) { shownStep = idx; steps.forEach((li, i) => li.classList.toggle('on', i === idx)); formula.classList.toggle('on', idx >= 2 && p > .8); }
      formula.classList.toggle('on', p > .8);
      v.dirty = true;
      return !reduced;
    };
    return { v, setFinish: (c) => { m.bob.color.set(c); v.dirty = true; } };
  })();

  /* ---------- 3. spring → pulley → incline: each flies in spinning and runs ---------- */
  mech = (() => {
    const section = $('mech'), v = makeView($('mechCanvas'), 30), m = materials();
    v.scrolly = true;
    v.scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d8dc, .5));
    const stageG = new THREE.Group(); v.scene.add(stageG);
    const mk = () => { const g = new THREE.Group(); stageG.add(g); return g; };

    // spring
    const spring = mk();
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.2, .14, 1), m.dark); top.position.y = 2.1; spring.add(top);
    class Helix extends THREE.Curve { getPoint(t, o = new THREE.Vector3()) { const a = t * 13 * TAU; return o.set(Math.cos(a) * .32, -t, Math.sin(a) * .32); } }
    const coil = new THREE.Mesh(new THREE.TubeGeometry(new Helix(), 700, .032, 10, false), m.alu); coil.position.y = 2.03; spring.add(coil);
    const mass = new THREE.Mesh(new THREE.BoxGeometry(.75, .75, .75), m.bob); spring.add(mass);
    const hookS = new THREE.Mesh(new THREE.TorusGeometry(.08, .02, 10, 24), m.alu); spring.add(hookS);

    // pulley
    const pulley = mk();
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.6, .12, .8), m.dark); bar.position.y = 2.35; pulley.add(bar);
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(.08, .45, .3), m.dark); bracket.position.y = 2.08; pulley.add(bracket);
    const wheel = new THREE.Group(); wheel.position.y = 1.7; pulley.add(wheel);
    wheel.add(new THREE.Mesh(new THREE.TorusGeometry(.55, .07, 20, 80), m.alu));
    const disk = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .1, 64), m.dark); disk.rotation.x = Math.PI / 2; wheel.add(disk);
    for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(.9, .06, .12), m.alu); s.rotation.z = i * Math.PI / 3; s.position.z = .06; wheel.add(s); }
    const ropeL = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, 1, 8), m.thread), ropeR = ropeL.clone();
    ropeL.geometry.translate(0, -.5, 0); ropeL.position.set(-.6, 1.7, 0); ropeR.position.set(.6, 1.7, 0); pulley.add(ropeL, ropeR);
    const mL = new THREE.Mesh(new THREE.BoxGeometry(.55, .55, .55), m.bob), mR = new THREE.Mesh(new THREE.CylinderGeometry(.24, .24, .42, 40), m.dark);
    pulley.add(mL, mR);

    // incline
    const ramp = mk();
    const shape = new THREE.Shape(); shape.moveTo(-1.7, -1.2); shape.lineTo(1.7, -1.2); shape.lineTo(-1.7, .9); shape.lineTo(-1.7, -1.2);
    const wedge = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 1.1, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 3 }), m.alu);
    wedge.position.z = -.55; ramp.add(wedge);
    const slope = Math.atan2(2.1, 3.4), slopeLen = Math.hypot(3.4, 2.1);
    const block = new THREE.Mesh(new THREE.BoxGeometry(.5, .32, .5), m.bob); block.rotation.z = -slope; ramp.add(block);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(4.6, .08, 1.4), m.dark); floor.position.y = -1.26; ramp.add(floor);

    const groups = [spring, pulley, ramp];
    const texts = [
      ['Пружины', 'Растягиваешь пружину, меряешь жёсткость и период колебаний груза.'],
      ['Блоки', 'Два груза на нити через блок. Меряешь ускорение и проверяешь второй закон Ньютона.'],
      ['Наклонная плоскость', 'Брусок скользит по наклонной. По времени спуска находишь коэффициент трения.'],
    ];
    const label = $('mechLabel'), dots = [...document.querySelectorAll('#mech .dots i')];
    let shown = 0, swapTimer = null;
    function showLabel(i) {
      if (i === shown) return; shown = i; label.classList.add('out'); clearTimeout(swapTimer);
      swapTimer = setTimeout(() => { $('mechName').textContent = texts[i][0]; $('mechText').textContent = texts[i][1]; label.classList.remove('out'); }, 320);
      dots.forEach((d, k) => d.classList.toggle('on', k === i));
    }
    let sp = null;
    v.tick = (dt, t) => {
      sp = follow(sp, progressOf(section), dt, 4); const p = sp, seg = Math.min(2.999, p * 3), cur = Math.floor(seg), f = seg - cur;
      const tt = reduced ? f * 4 : t;
      groups.forEach((g, j) => {
        if (j !== cur) { g.visible = false; return; }
        const inK = j === 0 ? 1 : ease(sat(f / .3)), outK = j === 2 ? 0 : ease(sat((f - .72) / .28));
        shrink(g, (j === 0 ? 1 : soft(sat(f / .3))) * (1 - outK));
        g.rotation.y = (1 - inK) * -Math.PI + outK * Math.PI * .6 + (reduced ? 0 : Math.sin(t * .3) * .22) - .35;
        g.position.y = outK * 2.2 - (1 - inK) * .8;
      });
      // spring: y(t) oscillates, coil stretches
      const L = 1.55 + .42 * Math.sin(tt * 3.3);
      coil.scale.y = L; mass.position.y = 2.03 - L - .45; hookS.position.y = 2.03 - L - .02;
      // pulley: heavier cube pulls, lighter cylinder rises, then they swap back
      const d = .55 * Math.sin(tt * 1.4);
      wheel.rotation.z = d / .55;
      const yL = .35 - d, yR = .35 + d;
      ropeL.scale.y = 1.7 - (yL + .28); mL.position.set(-.6, yL, 0);
      ropeR.scale.y = 1.7 - (yR + .21); ropeR.position.y = 1.7; mR.position.set(.6, yR, 0);
      // incline: block slides down with constant acceleration, loops
      const u = Math.pow((tt % 2.6) / 2.6, 2), s = .25 + u * (slopeLen - .7);
      block.position.set(-1.7 + Math.cos(slope) * s + Math.sin(slope) * .17, .9 - Math.sin(slope) * s + Math.cos(slope) * .17, 0);
      const wide = v.camera.aspect > 1.1;
      stageG.position.set(wide ? 1.9 : 0, wide ? 0 : -1.1, 0);
      const fit = 2 * Math.tan(15 * RAD), dist = Math.max(6.4 / fit, (wide ? 9.5 : 5.6) / (fit * v.camera.aspect));
      v.camera.position.set(0, .8, dist); v.camera.lookAt(0, .1, 0);
      showLabel(cur);
      v.dirty = true;
      return !reduced;
    };
    return { v, setFinish: (c) => { m.bob.color.set(c); v.dirty = true; } };
  })();
  kick();
}

/* ---------- buttons for visitors who are already logged in ---------- */
async function loggedIn() {
  // The backend sets this non-secret cookie on login; without it there is no session to check.
  if (!document.cookie.split(';').some((part) => part.trim().startsWith('deltalab_session='))) return false;
  const post = (path) => fetch(path, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  try {
    if ((await post('/api/auth/me')).ok) return true;
    return (await post('/api/auth/refresh')).ok;
  } catch {
    return false;
  }
}
loggedIn().then((yes) => {
  if (!yes) return;
  document.querySelectorAll('[data-guest]').forEach((el) => { el.hidden = true; });
  document.querySelectorAll('[data-user]').forEach((el) => { el.hidden = false; });
});
