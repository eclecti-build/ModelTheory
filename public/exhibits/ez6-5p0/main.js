const qs = (sel, el = document) => el.querySelector(sel);

const svg = qs("#scene");
const gPaper = qs("#paperLayer");
const gThreads = qs("#threads");
const gKnots = qs("#knots");
const soundBtn = qs("#soundBtn");
const pauseBtn = qs("#pauseBtn");
const exportBtn = qs("#exportBtn");
const statusEl = qs("#status");

const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function gaussian(d, r) {
  const x = d / Math.max(1e-6, r);
  return Math.exp(-(x * x));
}

function nowMs() {
  return performance.now();
}

function createSvgEl(name) {
  return document.createElementNS("http://www.w3.org/2000/svg", name);
}

function setAttrs(el, attrs) {
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
}

function formatHsla(h, s, l, a) {
  const hh = ((h % 360) + 360) % 360;
  return `hsla(${hh} ${s}% ${l}% / ${a})`;
}

function catmullRomToBezier(points) {
  if (points.length < 2) return "";
  const p = points;
  let d = `M ${p[0].x.toFixed(2)} ${p[0].y.toFixed(2)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[Math.max(0, i - 1)];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = p[Math.min(p.length - 1, i + 2)];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

let W = 1000;
let H = 700;

const pointer = {
  x: 0,
  y: 0,
  dx: 0,
  dy: 0,
  active: false,
  down: false,
};

const knots = [];

function resetPointer() {
  pointer.active = false;
  pointer.down = false;
}

function clearKnots() {
  knots.length = 0;
  while (gKnots.firstChild) gKnots.removeChild(gKnots.firstChild);
}

function addKnot(x, y) {
  const k = {
    x,
    y,
    strength: 1,
    t0: nowMs(),
  };
  knots.push(k);

  const c = createSvgEl("circle");
  setAttrs(c, {
    cx: x,
    cy: y,
    r: 5.2,
    fill: "rgba(32, 50, 60, 0.10)",
    stroke: "rgba(32, 50, 60, 0.28)",
    "stroke-width": 1.1,
  });
  gKnots.appendChild(c);

  const dot = createSvgEl("circle");
  setAttrs(dot, {
    cx: x,
    cy: y,
    r: 1.7,
    fill: "rgba(32, 50, 60, 0.42)",
  });
  gKnots.appendChild(dot);
}

function updateViewBox() {
  const rect = svg.getBoundingClientRect();
  W = Math.max(320, Math.floor(rect.width));
  H = Math.max(420, Math.floor(rect.height));
  setAttrs(svg, { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none" });

  if (!gPaper.firstChild) {
    const r = createSvgEl("rect");
    r.dataset.paper = "1";
    gPaper.appendChild(r);
  }
  const paperRect = gPaper.querySelector("rect[data-paper='1']");
  setAttrs(paperRect, { x: 0, y: 0, width: W, height: H, fill: "rgba(255,255,255,0.42)" });
}

function screenToSvg(clientX, clientY) {
  const r = svg.getBoundingClientRect();
  const x = ((clientX - r.left) / Math.max(1, r.width)) * W;
  const y = ((clientY - r.top) / Math.max(1, r.height)) * H;
  return { x, y };
}

function bindPointer() {
  svg.addEventListener("pointerdown", (e) => {
    svg.setPointerCapture?.(e.pointerId);
    pointer.down = true;
    pointer.active = true;
    const p = screenToSvg(e.clientX, e.clientY);
    pointer.dx = p.x - pointer.x;
    pointer.dy = p.y - pointer.y;
    pointer.x = p.x;
    pointer.y = p.y;
  });

  svg.addEventListener("pointermove", (e) => {
    const p = screenToSvg(e.clientX, e.clientY);
    pointer.active = true;
    pointer.dx = p.x - pointer.x;
    pointer.dy = p.y - pointer.y;
    pointer.x = p.x;
    pointer.y = p.y;
  });

  svg.addEventListener("pointerup", (e) => {
    svg.releasePointerCapture?.(e.pointerId);
    pointer.down = false;
  });

  svg.addEventListener("pointerleave", () => {
    pointer.down = false;
  });

  svg.addEventListener("click", (e) => {
    if (e.detail !== 1) return;
    const p = screenToSvg(e.clientX, e.clientY);
    addKnot(p.x, p.y);
  });
}

function bindKeys() {
  window.addEventListener("keydown", (e) => {
    if (e.key === "r" || e.key === "R") {
      clearKnots();
      resetPointer();
      setStatus();
    }
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      togglePause();
    }
  });
}

class ThreadField {
  constructor() {
    this.threads = [];
    this.seed = Math.random() * 1000;
    this.t0 = nowMs();
  }

  rebuild() {
    this.threads = [];
    while (gThreads.firstChild) gThreads.removeChild(gThreads.firstChild);

    const count = clamp(Math.floor(Math.min(14, Math.max(9, W / 120))), 9, 14);
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const baseY = lerp(H * 0.18, H * 0.88, t);
      const hue = lerp(28, 220, t) + (Math.random() * 22 - 11);
      const width = lerp(2.2, 4.6, 1 - Math.abs(t - 0.5) * 2);
      const alpha = lerp(0.42, 0.68, 1 - Math.abs(t - 0.5) * 1.6);

      const path = createSvgEl("path");
      setAttrs(path, {
        fill: "none",
        stroke: formatHsla(hue, 78, 52, alpha),
        "stroke-width": width.toFixed(2),
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        opacity: "1",
      });

      const highlight = createSvgEl("path");
      setAttrs(highlight, {
        fill: "none",
        stroke: "rgba(255,255,255,0.28)",
        "stroke-width": (width * 0.66).toFixed(2),
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        opacity: "1",
      });

      gThreads.appendChild(path);
      gThreads.appendChild(highlight);

      const pts = [];
      const n = clamp(Math.floor(W / 34), 26, 56);
      for (let j = 0; j < n; j++) {
        const x = (j / (n - 1)) * W;
        pts.push({
          x,
          y: baseY,
          y0: baseY,
          v: 0,
          phase: Math.random() * Math.PI * 2,
        });
      }

      this.threads.push({
        baseY,
        hue,
        width,
        alpha,
        path,
        highlight,
        pts,
        wobble: lerp(10, 28, Math.random()),
        drift: lerp(0.35, 0.75, Math.random()),
      });
    }
  }

  step(t) {
    const time = (t - this.t0) * 0.001;
    const motion = prefersReducedMotion ? 0 : 1;

    const hasPointer = pointer.active;
    const px = pointer.x;
    const py = pointer.y;
    const pEnergy = clamp(Math.hypot(pointer.dx, pointer.dy) / 38, 0, 1);

    const radius = lerp(Math.min(W, H) * 0.08, Math.min(W, H) * 0.22, pEnergy);
    const pull = lerp(0.65, 1.15, pEnergy);

    for (const th of this.threads) {
      const pts = th.pts;
      const kCount = knots.length;

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];

        const wave =
          Math.sin(time * (0.7 + th.drift) + p.phase) * 0.55 +
          Math.sin(time * (1.25 + th.drift * 0.6) + p.phase * 1.7) * 0.28;

        let target = p.y0 + wave * th.wobble * motion;

        if (hasPointer) {
          const d = Math.hypot(p.x - px, p.y0 - py);
          const w = gaussian(d, radius);
          target += (py - p.y0) * w * 0.65 * pull * motion;
          target += Math.sin(time * 2.2 + p.x * 0.008) * w * 10 * motion;
        }

        if (kCount) {
          for (let k = 0; k < kCount; k++) {
            const kk = knots[k];
            const age = (t - kk.t0) * 0.001;
            const life = 0.35 + smoothstep(0.0, 1.0, age / 0.9) * 0.65;
            const d = Math.hypot(p.x - kk.x, p.y0 - kk.y);
            const w = gaussian(d, Math.min(W, H) * 0.12) * life;
            target += (kk.y - p.y0) * w * 0.35 * motion;
            target += Math.cos(time * 1.6 + p.x * 0.01) * w * 6.5 * motion;
          }
        }

        const kSpring = 0.042;
        const damping = 0.86;
        p.v = (p.v + (target - p.y) * kSpring) * damping;
        p.y = p.y + p.v;
      }

      const d = catmullRomToBezier(pts);
      th.path.setAttribute("d", d);
      th.highlight.setAttribute("d", d);
    }
  }
}

const field = new ThreadField();

let paused = prefersReducedMotion;
let raf = 0;
let lastTick = 0;

function setStatus() {
  const s = [];
  s.push(audio.on ? "Sound is on." : "Sound is off.");
  s.push(paused ? "Motion is paused." : "Motion is on.");
  if (knots.length) s.push(`${knots.length} knot${knots.length === 1 ? "" : "s"}.`);
  statusEl.textContent = s.join(" ");
}

function frame(t) {
  raf = requestAnimationFrame(frame);
  if (paused) return;
  if (t - lastTick < 16) return;
  lastTick = t;
  field.step(t);
  audio.tick(t);
}

function startLoop() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
}

function togglePause() {
  paused = !paused;
  pauseBtn.setAttribute("aria-pressed", paused ? "true" : "false");
  pauseBtn.textContent = paused ? "Resume" : "Pause";
  setStatus();
}

pauseBtn.addEventListener("click", () => togglePause());

function exportSvg() {
  const clone = svg.cloneNode(true);
  clone.removeAttribute("style");
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(W));
  clone.setAttribute("height", String(H));

  const serializer = new XMLSerializer();
  const xml = serializer.serializeToString(clone);
  const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = "threading-weather.svg";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

exportBtn.addEventListener("click", exportSvg);

const audio = (() => {
  let ctx = null;
  let master = null;
  let chord = [];
  let filter = null;
  let noise = null;
  let noiseGain = null;
  let on = false;
  let lastGate = 0;

  function makeImpulse(context, seconds = 1.35, decay = 2.4) {
    const rate = context.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = context.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
      }
    }
    return buf;
  }

  function start() {
    if (on) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.0;
    master.connect(ctx.destination);

    filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1100;
    filter.Q.value = 0.7;

    const convolver = ctx.createConvolver();
    convolver.buffer = makeImpulse(ctx);

    const wet = ctx.createGain();
    wet.gain.value = 0.26;
    const dry = ctx.createGain();
    dry.gain.value = 0.88;

    filter.connect(dry);
    filter.connect(convolver);
    convolver.connect(wet);
    wet.connect(master);
    dry.connect(master);

    const base = 196; // G3
    const ratios = [1, 5 / 4, 3 / 2, 2];
    chord = ratios.slice(0, 3).map((r, i) => {
      const o = ctx.createOscillator();
      o.type = i === 1 ? "triangle" : "sine";
      o.frequency.value = base * r;
      const g = ctx.createGain();
      g.gain.value = 0.0;
      o.connect(g);
      g.connect(filter);
      o.start();
      return { o, g, r };
    });

    const bufSize = 2 * ctx.sampleRate;
    const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;

    noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.0;
    noise.connect(noiseGain);
    noiseGain.connect(filter);
    noise.start();

    const t = ctx.currentTime;
    master.gain.setTargetAtTime(0.16, t, 0.12);

    on = true;
  }

  function stop() {
    if (!on) return;
    try {
      const t = ctx.currentTime;
      master.gain.setTargetAtTime(0.0, t, 0.06);
      chord.forEach(({ o, g }) => {
        g.gain.setTargetAtTime(0.0, t, 0.06);
        o.stop(t + 0.12);
      });
      noiseGain.gain.setTargetAtTime(0.0, t, 0.06);
      noise.stop(t + 0.12);
      setTimeout(() => ctx?.close?.(), 200);
    } catch {
      // ignore
    }
    ctx = null;
    master = null;
    chord = [];
    filter = null;
    noise = null;
    noiseGain = null;
    on = false;
  }

  function tick(tMs) {
    if (!on || !ctx) return;
    const t = ctx.currentTime;

    const x = pointer.active ? pointer.x / Math.max(1, W) : 0.5;
    const y = pointer.active ? pointer.y / Math.max(1, H) : 0.5;
    const energy = clamp(Math.hypot(pointer.dx, pointer.dy) / 30, 0, 1);
    const knotsAmt = clamp(knots.length / 10, 0, 1);

    const scale = [0, 2, 4, 7, 9, 12];
    const step = scale[Math.floor(x * scale.length) % scale.length];
    const base = 196 * Math.pow(2, step / 12);

    chord.forEach(({ o, g, r }, i) => {
      o.frequency.setTargetAtTime(base * r, t, 0.08);
      const target = (0.024 + i * 0.006) * (0.35 + energy * 0.9) * (0.7 + knotsAmt * 0.5);
      g.gain.setTargetAtTime(target, t, 0.06);
    });

    if (filter) {
      const fc = lerp(600, 2200, 1 - y) + energy * 900;
      filter.frequency.setTargetAtTime(fc, t, 0.06);
    }

    if (noiseGain) {
      const n = (0.006 + energy * 0.02) * (0.3 + knotsAmt);
      noiseGain.gain.setTargetAtTime(n, t, 0.08);
    }

    if (pointer.down && tMs - lastGate > 240) {
      lastGate = tMs;
      const bump = 0.12 + energy * 0.22;
      master.gain.setTargetAtTime(0.13 + bump * 0.12, t, 0.05);
      master.gain.setTargetAtTime(0.16, t + 0.09, 0.08);
    }
  }

  return {
    get on() {
      return on;
    },
    start,
    stop,
    tick,
  };
})();

function toggleSound() {
  if (audio.on) {
    audio.stop();
    soundBtn.textContent = "Enable sound";
  } else {
    audio.start();
    soundBtn.textContent = "Disable sound";
  }
  setStatus();
}

soundBtn.addEventListener("click", () => toggleSound());

function init() {
  updateViewBox();
  field.rebuild();
  field.step(nowMs());
  bindPointer();
  bindKeys();

  const ro = new ResizeObserver(() => {
    updateViewBox();
    field.rebuild();
    field.step(nowMs());
  });
  ro.observe(svg);

  pauseBtn.textContent = paused ? "Resume" : "Pause";
  pauseBtn.setAttribute("aria-pressed", paused ? "true" : "false");

  setStatus();
  startLoop();
}

init();
