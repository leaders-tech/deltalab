/*
This file runs the landing page: the scroll scene of the lab steps, the draggable 3D demo,
the "what comes next" scene, the LaTeX formulas, the buttons that depend on login, and the quick panel on the left
(src/shared/quickPanel.ts) for logged-in visitors.
The running lines, the videos and the other decoration are in decor.js.
Edit this file when the landing page behaviour changes. The lab itself lives in the React app (src/lab).
Do not copy this file. Start new interactive pages in the React app instead.
*/

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Pendulum, clamp, gFromPeriod } from './landingPhysics.js';
import { NEXT_TOPICS, topicAt } from './nextTopics';
import 'katex/dist/katex.min.css';
import './landing.css';
import './report.js';
import { initDecor } from './decor.js';
import { renderTexIn } from '../shared/tex';
import { applyI18n, DECIMAL, t } from '../shared/i18n';
import { createLangSelect } from '../shared/langSelect';
import { mountQuickPanel } from '../shared/quickPanel';
import { postJson } from '../shared/api';
const $ = (id) => document.getElementById(id);

const RAD = Math.PI / 180, TAU = Math.PI * 2;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sat = (t) => clamp(t, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const soft = (t) => { const c = .9, c3 = c + 1; return 1 + c3 * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
// Numbers as the language writes them: 9,81 (9.81 in English).
const ru = (n, d = 2) => n.toFixed(d).replace('.', DECIMAL);
const follow = (cur, target, dt, speed = 4.5) => (cur === null || reduced ? target : cur + (target - cur) * (1 - Math.exp(-dt * speed)));
const progressOf = (el) => { const r = el.getBoundingClientRect(); return sat(-r.top / Math.max(1, r.height - innerHeight)); };
// Shrink an object; hide it completely when it is almost gone, otherwise a 0.001-sized mesh still shows as a dot.
const shrink = (obj, s) => { obj.scale.setScalar(Math.max(.001, s)); obj.visible = s > .003; };

/* ---------- pendulum physics (works even without 3D) ---------- */
// The arm sticks out of the stand towards the viewer (along z), so the swing plane z = 0 is free:
// the ball and the thread never pass through the rod, the base, or the arm, at any length and angle.
const WORLD_PER_M = 2.6, PIVOT_Y = 2.0, MAX = 60 * RAD, ARM = 1.7, RING_R = .075, ARM_Y = PIVOT_Y + RING_R;
const BOB_R = .2; // world units, the radius of the ball
const lengthControl = $('lengthControl'), angleControl = $('angleControl'), playBtn = $('playBtn');
const model = new Pendulum({ length: .8, amplitude: 20 * RAD, damping: .12 });
let angle = 20 * RAD, playing = !reduced, dragging = false, period = null, lastCross = null, heroVisible = true;
let hero = null;

// g is not a constant here: it is found from the length and the measured period, as in the real experiment (#51).
function readouts() {
  $('periodValue').textContent = period === null ? '—' : ru(period);
  $('gValue').textContent = period === null ? '—' : ru(gFromPeriod(model.length, period));
  $('timeValue').textContent = ru(model.time, 1);
}
function syncLabels() {
  $('lengthValue').textContent = Math.round(model.length * 100) + ' ' + t('unit.cm');
  $('angleValue').textContent = ru(Math.abs(angle) / RAD, 1).replace(/[.,]0$/, '') + '°';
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
function setPlaying(v) { playing = v; playBtn.textContent = v ? t('landing.pause') : t('landing.play'); playBtn.setAttribute('aria-pressed', String(v)); kick(); }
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

// Texts in the chosen language first (data-i18n), then the formulas: some texts hold <span data-tex> formulas.
applyI18n(document);
$('gUnit').dataset.tex = `\\text{${t('unit.m')}/${t('unit.s')}}^2`;
$('mechKind').textContent = t('landing.soon') + ' · ' + t(NEXT_TOPICS[0].kind);
$('mechName').textContent = t(NEXT_TOPICS[0].name);
$('mechText').textContent = t(NEXT_TOPICS[0].text);
$('langHost').replaceWith(createLangSelect());
// Every formula on the page is written in LaTeX (data-tex) and drawn by KaTeX.
renderTexIn(document);
// The running lines are copied from the finished texts, so this comes after them.
initDecor();
// The page waited hidden for its language (the inline script in index.html); show it now.
document.documentElement.classList.remove('i18n-wait');

// One colour for every weight and block on the page.
const FINISH = '#dddc8c';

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
    bob: new THREE.MeshPhysicalMaterial({ color: FINISH, metalness: .1, roughness: .28, clearcoat: .9, clearcoatRoughness: .12 }),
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
    // The ball is a third smaller than it was (report #33), so it looks like a lab weight next to the stand.
    const bob = new THREE.Mesh(new THREE.SphereGeometry(BOB_R, 64, 40), m.bob); swing.add(bob);
    const setLength = (L) => { thread.scale.y = L - BOB_R; thread.position.y = -(L - BOB_R) / 2; bob.position.y = -L; };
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
    return { v, sync };
  })();

  /* ---------- 2. the steps window: the stand assembles with scroll, then measures and plots ---------- */
  (() => {
    const section = $('lab'), v = makeView($('buildCanvas'), 30), m = materials();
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
    const sweepMat = new THREE.MeshStandardMaterial({ color: 0x0091b3, roughness: .4 });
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
  })();

  /* ---------- 3. what comes next (#47): circuit (electricity) → heating (thermodynamics) → lens and laser (optics) → spring (mechanics) ---------- */
  (() => {
    const section = $('next'), v = makeView($('mechCanvas'), 30), m = materials();
    v.scrolly = true;
    v.scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d8dc, .5));
    const stageG = new THREE.Group(); v.scene.add(stageG);
    const mk = () => { const g = new THREE.Group(); stageG.add(g); return g; };
    const mat = (color, roughness = .5, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const box = (w, h, d, material, x, y, z, parent) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); b.position.set(x, y, z); parent.add(b); return b; };
    const cyl = (r, h, material, parent, segments = 24) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, segments), material); parent.add(c); return c; };

    // electric circuit as on a lab table: a battery holder with two cells, a switch, a rheostat, a lamp on a stand
    // and a pointer ammeter, joined by wires with plugs. Moving the rheostat slider changes the current: the lamp
    // and the needle follow it.
    const circuit = mk();
    const bench = new THREE.Group(); bench.rotation.x = .62; bench.position.y = .35; circuit.add(bench);
    const plastic = mat(0x2b2f36, .55), whitePlastic = mat(0xeceff1, .5), brass = mat(0xc9a443, .3, .8), steel = mat(0xb8bec6, .3, .85);
    const red = mat(0xc8362c, .45), black = mat(0x1d1f23, .45), blue = mat(0x2f62b8, .45);
    box(3.7, .1, 2.3, mat(0xd8c7a3, .8), 0, -.05, 0, bench);
    const post = (x, y, z, material) => { const p = cyl(.055, .14, material, bench, 16); p.position.set(x, y + .07, z); const cap = cyl(.075, .05, material, bench, 16); cap.position.set(x, y + .16, z); return new THREE.Vector3(x, y + .19, z); };
    // battery holder with two AA cells
    box(1.0, .2, .62, plastic, -1.15, .1, -.55, bench);
    for (const z of [-.68, -.42]) {
      const cell = cyl(.1, .72, mat(0x1c1c1c, .35, .2), bench, 28); cell.rotation.z = Math.PI / 2; cell.position.set(-1.15, .3, z);
      const band = cyl(.102, .2, mat(0xc77b30, .3, .7), bench, 28); band.rotation.z = Math.PI / 2; band.position.set(-.88, .3, z);
      const tip = cyl(.04, .05, steel, bench, 16); tip.rotation.z = Math.PI / 2; tip.position.set(-.77, .3, z);
    }
    const batPlus = post(-.55, .2, -.36, red), batMinus = post(-.55, .2, -.74, black);
    // knife switch on a white base
    box(.66, .08, .3, whitePlastic, -1.15, .04, .5, bench);
    const swA = post(-1.38, .08, .5, brass), swB = post(-.92, .08, .5, brass);
    const lever = box(.5, .03, .06, steel, -1.15, .27, .5, bench); lever.rotation.z = .04;
    box(.05, .12, .05, black, -1.4, .32, .5, bench);
    // rheostat: a ceramic tube wound with wire, a slider on a bar
    box(1.0, .08, .34, plastic, .3, .04, .52, bench);
    const rheoTube = cyl(.11, .82, whitePlastic, bench, 28); rheoTube.rotation.z = Math.PI / 2; rheoTube.position.set(.3, .26, .52);
    class Winding extends THREE.Curve { getPoint(t, o = new THREE.Vector3()) { const a = t * 46 * TAU; return o.set(-.38 + t * .76, Math.cos(a) * .115, Math.sin(a) * .115); } }
    const winding = new THREE.Mesh(new THREE.TubeGeometry(new Winding(), 900, .008, 6, false), mat(0x9a6a3a, .35, .7)); winding.position.set(.3, .26, .52); bench.add(winding);
    const bar = cyl(.02, .9, steel, bench, 12); bar.rotation.z = Math.PI / 2; bar.position.set(.3, .45, .52);
    const slider = box(.1, .14, .1, black, .3, .4, .52, bench);
    const rhA = post(-.15, .08, .64, brass), rhB = post(.75, .08, .64, brass);
    // lamp in a socket on a stand
    box(.56, .1, .42, plastic, .3, .05, -.55, bench);
    const socket = cyl(.1, .16, steel, bench, 24); socket.position.set(.3, .18, -.55);
    const bulbGlass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .05, transparent: true, opacity: .35 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.2, 40, 28), bulbGlass); bulb.position.set(.3, .44, -.55); bench.add(bulb);
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffb43a, emissiveIntensity: .6 });
    const filament = new THREE.Mesh(new THREE.TorusGeometry(.06, .012, 8, 24, Math.PI), glowMat); filament.position.set(.3, .44, -.55); bench.add(filament);
    const lampLight = new THREE.PointLight(0xffc46b, 0, 2.4); lampLight.position.set(.3, .5, -.55); bench.add(lampLight);
    const lampA = post(.1, .1, -.42, brass), lampB = post(.5, .1, -.42, brass);
    // pointer ammeter: a case with a scale, a needle and two terminals
    const meter = new THREE.Group(); meter.position.set(1.32, 0, .05); bench.add(meter);
    box(.78, .56, .5, mat(0x3a3f46, .5), 0, .28, 0, meter);
    const scale = document.createElement('canvas'); scale.width = 256; scale.height = 160;
    const sc = scale.getContext('2d');
    if (sc) {
      sc.fillStyle = '#ffffff'; sc.fillRect(0, 0, 256, 160); sc.strokeStyle = '#1d1f23'; sc.fillStyle = '#1d1f23'; sc.lineWidth = 3;
      sc.beginPath(); sc.arc(128, 150, 110, Math.PI * 1.15, Math.PI * 1.85); sc.stroke();
      for (let k = 0; k <= 10; k++) { const a = Math.PI * (1.15 + .07 * k), r1 = 110, r2 = k % 5 ? 98 : 90; sc.beginPath(); sc.moveTo(128 + Math.cos(a) * r1, 150 + Math.sin(a) * r1); sc.lineTo(128 + Math.cos(a) * r2, 150 + Math.sin(a) * r2); sc.stroke(); }
      sc.font = '600 30px Onest, sans-serif'; sc.textAlign = 'center'; sc.fillText('A', 128, 118);
    }
    const scaleMap = new THREE.CanvasTexture(scale); scaleMap.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(.62, .39), new THREE.MeshBasicMaterial({ map: scaleMap })); face.position.set(0, .3, .251); meter.add(face);
    const needle = box(.016, .3, .01, red, 0, .13, .256, meter); needle.geometry.translate(0, .15, 0); needle.position.set(0, .13, .256);
    const amA = post(1.14, .56, .05, red), amB = post(1.5, .56, .05, black);
    // wires: soft curves between the terminals, a plug at each end
    const wire = (from, to, material, lift = .35) => {
      const mid = from.clone().lerp(to, .5); mid.y += lift;
      const curve = new THREE.CatmullRomCurve3([from, from.clone().lerp(mid, .5).add(new THREE.Vector3(0, lift * .4, 0)), mid, to.clone().lerp(mid, .5).add(new THREE.Vector3(0, lift * .4, 0)), to]);
      bench.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 60, .022, 8, false), material));
      for (const end of [from, to]) { const plug = cyl(.04, .12, material, bench, 12); plug.position.copy(end).add(new THREE.Vector3(0, .05, 0)); }
    };
    wire(batMinus, swA, black, .3);
    wire(swB, rhA, blue, .4);
    wire(rhB, amA, blue, .35);
    wire(amB, lampB, red, .5);
    wire(lampA, batPlus, red, .35);

    // heating water: a beaker, a glowing heater coil, a thermometer whose column rises
    const heat = mk();
    const table = new THREE.Mesh(new THREE.BoxGeometry(2.6, .12, 1.4), m.dark); table.position.y = -1.22; heat.add(table);
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .05, transparent: true, opacity: .28, side: THREE.DoubleSide });
    const beaker = new THREE.Mesh(new THREE.CylinderGeometry(.78, .78, 1.9, 56, 1, true), glass); beaker.position.y = -.21; heat.add(beaker);
    const bottom = new THREE.Mesh(new THREE.CylinderGeometry(.78, .78, .04, 56), glass); bottom.position.y = -1.14; heat.add(bottom);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(.75, .75, 1.3, 56), new THREE.MeshStandardMaterial({ color: 0xa9cbe8, transparent: true, opacity: .55, roughness: .2 }));
    water.position.y = -.5; heat.add(water);
    class Coil extends THREE.Curve { getPoint(t, o = new THREE.Vector3()) { const a = t * 6 * TAU; return o.set(Math.cos(a) * .3 - .2, -.95 + t * .5, Math.sin(a) * .3); } }
    const coilMat = new THREE.MeshStandardMaterial({ color: 0x8a8f98, emissive: 0xff5a1f, emissiveIntensity: 0, roughness: .4 });
    heat.add(new THREE.Mesh(new THREE.TubeGeometry(new Coil(), 300, .03, 8, false), coilMat));
    for (const x of [-.5, .1]) { const lead = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 1.9, 8), m.dark); lead.position.set(x, .25, 0); heat.add(lead); }
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 2.7, 24), glass); tube.position.set(.42, .55, .1); heat.add(tube);
    const redMat = new THREE.MeshStandardMaterial({ color: 0xd93025, roughness: .35 });
    const tBulb = new THREE.Mesh(new THREE.SphereGeometry(.11, 20, 14), redMat); tBulb.position.set(.42, -.8, .1); heat.add(tBulb);
    const column = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 1, 12), redMat); column.geometry.translate(0, .5, 0); column.position.set(.42, -.72, .1); heat.add(column);
    for (let i = 0; i < 9; i++) { const tick = new THREE.Mesh(new THREE.BoxGeometry(.12, .015, .015), m.dark); tick.position.set(.56, -.4 + i * .25, .1); heat.add(tick); }
    const bubbles = [];
    for (let i = 0; i < 7; i++) { const bb = new THREE.Mesh(new THREE.SphereGeometry(.04 + (i % 3) * .015, 12, 8), glass); heat.add(bb); bubbles.push(bb); }

    // optics: a laser with three parallel beams, a converging lens in a holder and a white screen on an optical bench.
    // The beams meet in the focus behind the lens; the screen moves along the bench and the spot on it grows and shrinks.
    const optics = mk();
    const BEAM_Y = [-.16, 0, .16], LENS_X = -.15, FOCUS = 1.0;
    box(4.2, .1, .9, mat(0x2b2f36, .6), 0, -1.22, 0, optics);
    box(3.9, .1, .22, mat(0xb8bec6, .3, .8), 0, -1.12, 0, optics);
    const carriage = (x) => { const c = new THREE.Group(); c.position.x = x; optics.add(c); box(.32, .12, .34, plastic, 0, -1.02, 0, c); const rod = cyl(.035, .9, steel, c, 12); rod.position.y = -.5; return c; };
    const laser = carriage(-1.6);
    const laserBody = cyl(.17, .7, black, laser, 32); laserBody.rotation.z = Math.PI / 2; laserBody.position.set(0, 0, 0);
    const aperture = cyl(.12, .04, mat(0x3a0d0d, .4), laser, 24); aperture.rotation.z = Math.PI / 2; aperture.position.set(.36, 0, 0);
    box(.1, .06, .06, red, -.1, .2, 0, laser);
    const lensHolder = carriage(LENS_X);
    const lensProfile = [];
    for (let i = 0; i <= 24; i++) { const r = .36 * Math.sin((i / 24) * Math.PI / 2); lensProfile.push(new THREE.Vector2(r, .07 * Math.cos((i / 24) * Math.PI / 2))); }
    for (let i = 24; i >= 0; i--) { const r = .36 * Math.sin((i / 24) * Math.PI / 2); lensProfile.push(new THREE.Vector2(r, -.07 * Math.cos((i / 24) * Math.PI / 2))); }
    const lens = new THREE.Mesh(new THREE.LatheGeometry(lensProfile, 48), new THREE.MeshPhysicalMaterial({ color: 0xcfeaff, roughness: .02, transparent: true, opacity: .45, clearcoat: 1 }));
    lens.rotation.z = Math.PI / 2; lensHolder.add(lens);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.38, .03, 12, 64), steel); ring.rotation.y = Math.PI / 2; lensHolder.add(ring);
    const screen = carriage(1.3);
    box(.04, .95, .95, whitePlastic, 0, 0, 0, screen);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: .85 });
    const spotMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: .9 });
    const spot = new THREE.Mesh(new THREE.CircleGeometry(1, 40), spotMat); spot.rotation.y = -Math.PI / 2; spot.position.set(-.025, 0, 0); screen.add(spot);
    const unitBeam = new THREE.CylinderGeometry(.012, .012, 1, 8);
    const beams = BEAM_Y.map(() => [new THREE.Mesh(unitBeam, beamMat), new THREE.Mesh(unitBeam, beamMat)]);
    beams.forEach(([a, b]) => optics.add(a, b));
    const up = new THREE.Vector3(0, 1, 0);
    const beamBetween = (mesh, from, to) => { const d = to.clone().sub(from); mesh.position.copy(from).add(to).multiplyScalar(.5); mesh.scale.set(1, Math.max(d.length(), .001), 1); mesh.quaternion.setFromUnitVectors(up, d.normalize()); };

    // spring
    const spring = mk();
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.2, .14, 1), m.dark); top.position.y = 2.1; spring.add(top);
    class Helix extends THREE.Curve { getPoint(t, o = new THREE.Vector3()) { const a = t * 13 * TAU; return o.set(Math.cos(a) * .32, -t, Math.sin(a) * .32); } }
    const coil = new THREE.Mesh(new THREE.TubeGeometry(new Helix(), 700, .032, 10, false), m.alu); coil.position.y = 2.03; spring.add(coil);
    const mass = new THREE.Mesh(new THREE.BoxGeometry(.75, .75, .75), m.bob); spring.add(mass);
    const hookS = new THREE.Mesh(new THREE.TorusGeometry(.08, .02, 10, 24), m.alu); spring.add(hookS);

    const models = { circuit, heat, optics, spring };
    const groups = NEXT_TOPICS.map((topic) => models[topic.id]);
    const texts = NEXT_TOPICS.map((topic) => [t(topic.kind), t(topic.name), t(topic.text)]);
    const last = groups.length - 1;
    const label = $('mechLabel'), dots = [...document.querySelectorAll('#next .dots i')];
    let shown = 0, swapTimer = null;
    function showLabel(i) {
      if (i === shown) return; shown = i; label.classList.add('out'); clearTimeout(swapTimer);
      swapTimer = setTimeout(() => { $('mechKind').textContent = t('landing.soon') + ' · ' + texts[i][0]; $('mechName').textContent = texts[i][1]; $('mechText').textContent = texts[i][2]; label.classList.remove('out'); }, 320);
      dots.forEach((d, k) => d.classList.toggle('on', k === i));
    }
    let sp = null;
    v.tick = (dt, t) => {
      sp = follow(sp, progressOf(section), dt, 4);
      const { index: cur, fraction: f } = topicAt(sp);
      const tt = reduced ? f * 4 : t;
      groups.forEach((g, j) => {
        if (j !== cur) { g.visible = false; return; }
        const inK = j === 0 ? 1 : ease(sat(f / .3)), outK = j === last ? 0 : ease(sat((f - .72) / .28));
        shrink(g, (j === 0 ? 1 : soft(sat(f / .3))) * (1 - outK));
        g.rotation.y = (1 - inK) * -Math.PI + outK * Math.PI * .6 + (reduced ? 0 : Math.sin(t * .3) * .22) - .35;
        g.position.y = outK * 2.2 - (1 - inK) * .8;
      });
      // circuit: the rheostat slider moves, the current follows it, and so do the needle and the lamp
      const k = .5 + .5 * Math.sin(tt * .8);
      slider.position.x = -.05 + k * .7;
      const current = .25 + .7 * (1 - k);
      needle.rotation.z = .55 - current * 1.1;
      glowMat.emissiveIntensity = .1 + current * 1.6;
      lampLight.intensity = current * 1.2;
      lever.rotation.z = .04;
      // heating: the coil glows, the column climbs, bubbles rise from the coil; then it starts again
      const h = (tt % 6) / 6;
      coilMat.emissiveIntensity = h < .85 ? ease(sat(h / .15)) * 1.2 : 1.2 * (1 - (h - .85) / .15);
      column.scale.y = .25 + 1.85 * ease(sat(h / .9));
      bubbles.forEach((bb, i) => { const q = ((tt * .5 + i / bubbles.length) % 1); bb.visible = h > .3 && h < .95; bb.position.set(-.2 + Math.sin(i * 2.4) * .25, -.75 + q * .85, Math.cos(i * 2.4) * .25); });
      // optics: the beams go parallel to the lens, then to the focus; the screen slides along the bench
      const sx = LENS_X + FOCUS + .5 * Math.sin(tt * .6);
      screen.position.x = sx;
      const along = (sx - LENS_X) / FOCUS;
      BEAM_Y.forEach((y, i) => {
        beamBetween(beams[i][0], new THREE.Vector3(-1.24, y, 0), new THREE.Vector3(LENS_X, y, 0));
        beamBetween(beams[i][1], new THREE.Vector3(LENS_X, y, 0), new THREE.Vector3(sx - .03, y * (1 - along), 0));
      });
      spot.scale.setScalar(.03 + Math.abs(BEAM_Y[2] * (1 - along)));
      // spring: y(t) oscillates, coil stretches
      const L = 1.55 + .42 * Math.sin(tt * 3.3);
      coil.scale.y = L; mass.position.y = 2.03 - L - .45; hookS.position.y = 2.03 - L - .02;
      const wide = v.camera.aspect > 1.1;
      stageG.position.set(wide ? 1.9 : 0, wide ? 0 : -1.1, 0);
      const fit = 2 * Math.tan(15 * RAD), dist = Math.max(6.4 / fit, (wide ? 9.5 : 5.6) / (fit * v.camera.aspect));
      v.camera.position.set(0, .8, dist); v.camera.lookAt(0, .1, 0);
      showLabel(cur);
      v.dirty = true;
      return !reduced;
    };
  })();
  kick();
}

/* ---------- buttons and the quick panel for visitors who are already logged in ---------- */
async function currentUser() {
  // The backend sets this non-secret cookie on login; without it there is no session to check.
  if (!document.cookie.split(';').some((part) => part.trim().startsWith('deltalab_session='))) return null;
  const post = (path) => fetch(path, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  try {
    let response = await post('/api/auth/me');
    if (!response.ok && (await post('/api/auth/refresh')).ok) response = await post('/api/auth/me');
    return response.ok ? (await response.json()).data.user : null;
  } catch {
    return null;
  }
}
currentUser().then((user) => {
  if (!user) return;
  document.querySelectorAll('[data-guest]').forEach((el) => { el.hidden = true; });
  document.querySelectorAll('[data-user]').forEach((el) => { el.hidden = false; });
  mountQuickPanel($('qpHost'), {
    user,
    onLogout: async () => {
      await postJson('/auth/logout').catch(() => undefined);
      location.reload();
    },
  });
});
