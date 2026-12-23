/*
This file runs the decoration of the landing page: the running lines, the blocks that come up on scroll, the thin
line drawings under the three features, the videos, and the «Сейчас / Скоро» switch.
main.js calls initDecor() once, after the texts are in the chosen language.
Edit this file when these parts of the landing page change. The pendulum and the scroll scenes live in main.js.
Do not copy this file.
*/

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Calls `change(element, isVisible)` when an element comes on screen or leaves it. */
function watch(elements, change, options) {
  if (!('IntersectionObserver' in window)) return elements.forEach((el) => change(el, true));
  const observer = new IntersectionObserver((entries) => entries.forEach((e) => change(e.target, e.isIntersecting, observer)), options);
  elements.forEach((el) => observer.observe(el));
}

/** A running line needs the same list twice in a row; screen readers get only the first one. */
function loopLines() {
  if (reduced) return;
  document.querySelectorAll('.marquee').forEach((line) => {
    const track = line.querySelector('.track');
    const copy = track.firstElementChild.cloneNode(true);
    copy.setAttribute('aria-hidden', 'true');
    track.append(copy);
    line.classList.add('looped');
  });
}

function reveal() {
  if (reduced || !('IntersectionObserver' in window)) return;
  document.documentElement.classList.add('js-rv');
  watch([...document.querySelectorAll('.rv')], (el, visible, observer) => {
    if (!visible) return;
    el.classList.add('on');
    observer.unobserve(el);
  }, { threshold: 0.12 });
}

/** A video plays only while it is on screen. With "reduce motion" it stays a still picture. */
function videos() {
  if (reduced) return;
  watch([...document.querySelectorAll('video')], (video, visible) => {
    video.muted = true;
    if (visible) video.play()?.catch(() => undefined);
    else video.pause();
  }, { rootMargin: '200px' });
}

function planSwitch() {
  const buttons = [...document.querySelectorAll('[data-plans]')];
  buttons.forEach((button) => button.addEventListener('click', () => {
    buttons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
    document.getElementById('plansNow').hidden = button.dataset.plans !== 'now';
    document.getElementById('plansSoon').hidden = button.dataset.plans !== 'soon';
  }));
}

/* ---------- the line drawings: 34 thin curves that slowly move ---------- */
function drawArt(canvas, seconds) {
  const g = canvas.getContext('2d');
  if (!g) return;
  const density = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * density) || canvas.height !== Math.round(h * density)) {
    canvas.width = Math.round(w * density);
    canvas.height = Math.round(h * density);
  }
  g.setTransform(density, 0, 0, density, 0, 0);
  g.clearRect(0, 0, w, h);
  g.lineWidth = 0.8;
  const kind = Number(canvas.dataset.art);
  for (let i = 0; i < 34; i += 1) {
    const u = i / 34;
    g.strokeStyle = `rgba(0, 145, 179, ${kind === 0 ? 0.15 + 0.65 * u : 0.55})`;
    g.beginPath();
    if (kind === 0) {
      for (let j = 0; j <= 60; j += 1) {
        const v = j / 60, a = Math.sin(seconds * 0.35 + u * 3.2) * 0.5;
        const x = w * (0.02 + 0.96 * v) + Math.sin(v * 3.14 + u * 2.4 + a) * w * 0.16 * (1 - u);
        const y = h * 0.08 + h * 0.86 * Math.pow(v, 0.6 + u * 1.4) + Math.sin(v * 5 + seconds * 0.6 + u * 4) * 7;
        if (j) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
    } else if (kind === 1) {
      const a = u * Math.PI * 2 + seconds * 0.12, r = 36 + 14 * Math.sin(a * 2 + seconds * 0.4);
      g.save();
      g.translate(w / 2 + Math.cos(a) * w * 0.3, h * 0.42 + Math.sin(a) * h * 0.28);
      g.rotate(a * 1.6);
      g.rect(-r, -r * 0.62, r * 2, r * 1.24);
      g.restore();
    } else {
      const a = u * Math.PI + seconds * 0.14;
      g.ellipse(w / 2 + Math.cos(a * 2) * w * 0.09, h * 0.46 + Math.sin(a * 2) * h * 0.06, w * 0.46, h * 0.1 + h * 0.12 * Math.abs(Math.sin(a)), Math.sin(a) * 0.42, 0, 7);
    }
    g.stroke();
  }
}

function art() {
  const seen = new Set();
  let frame = null;
  const loop = (now) => {
    seen.forEach((canvas) => drawArt(canvas, now / 1000));
    frame = seen.size && !reduced ? requestAnimationFrame(loop) : null;
  };
  watch([...document.querySelectorAll('canvas[data-art]')], (canvas, visible) => {
    if (visible) seen.add(canvas);
    else seen.delete(canvas);
    if (seen.size && frame === null) frame = requestAnimationFrame(loop);
  });
}

export function initDecor() {
  loopLines();
  reveal();
  videos();
  planSwitch();
  art();
}
