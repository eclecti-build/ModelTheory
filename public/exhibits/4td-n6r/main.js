const canvas = document.getElementById("c");
const statusEl = document.getElementById("status");
const soundBtn = document.getElementById("soundBtn");
const modeBtn = document.getElementById("modeBtn");
const saveBtn = document.getElementById("saveBtn");
const resetBtn = document.getElementById("resetBtn");

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

let dpr = Math.max(1, Math.min(2.25, window.devicePixelRatio || 1));
let w = 0;
let h = 0;
let paused = false;

const modes = [
  { name: "Fold", id: 0 },
  { name: "Drift", id: 1 },
  { name: "Lattice", id: 2 },
];
let modeIdx = 0;

let points = [];
let drag = { active: false, index: -1, dx: 0, dy: 0 };

let worker = null;
let field = null; // { gw, gh, vx, vy, pot }
let fieldReq = 0;
let fieldPending = false;
let wobble = 0;

const particles = [];
let showParticles = true;

const storageKey = "mt:4td-n6r:v1";

function setStatus(text) {
  statusEl.textContent = text;
}

function setModeLabel() {
  modeBtn.textContent = `Mode: ${modes[modeIdx].name}`;
}

function makeWorker() {
  try {
    return new Worker("./worker.js", { type: "module" });
  } catch {
    return new Worker("./worker.js");
  }
}

function resize() {
  const r = canvas.getBoundingClientRect();
  w = Math.max(1, Math.floor(r.width));
  h = Math.max(1, Math.floor(r.height));
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
}

function pxToN(x, y) {
  return { x: clamp(x / w, 0, 1), y: clamp(y / h, 0, 1) };
}

function nToPx(x, y) {
  return { x: x * w, y: y * h };
}

function seededSpin(x, y) {
  const s = Math.sin(x * 91.17 + y * 57.83) * 10000;
  return s - Math.floor(s) < 0.5 ? -1 : 1;
}

function addPoint(nx, ny) {
  const spin = seededSpin(nx, ny);
  const weight = 0.7 + Math.random() * 0.7;
  points.push({ x: nx, y: ny, spin, weight });
}

function findNearest(nx, ny) {
  let best = -1;
  let bestD = 1e9;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const dx = (nx - p.x) * (w / Math.max(1, h));
    const dy = ny - p.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, dist2: bestD };
}

function initParticles(count = 520) {
  particles.length = 0;
  for (let i = 0; i < count; i++) {
    particles.push({
      x: Math.random(),
      y: Math.random(),
      v: 0.2 + Math.random() * 0.9,
      life: Math.random() * 1,
    });
  }
}

function sampleField(nx, ny) {
  if (!field) return { x: 0, y: 0, p: 0 };
  const { gw, gh, vx, vy, pot } = field;
  const x = clamp(nx, 0, 1) * gw - 0.5;
  const y = clamp(ny, 0, 1) * gh - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = x0 + 1;
  const y1 = y0 + 1;
  const tx = x - x0;
  const ty = y - y0;

  const idx = (ix, iy) => {
    const cx = clamp(ix, 0, gw - 1);
    const cy = clamp(iy, 0, gh - 1);
    return cy * gw + cx;
  };

  const i00 = idx(x0, y0);
  const i10 = idx(x1, y0);
  const i01 = idx(x0, y1);
  const i11 = idx(x1, y1);

  const fx0 = lerp(vx[i00], vx[i10], tx);
  const fx1 = lerp(vx[i01], vx[i11], tx);
  const fy0 = lerp(vy[i00], vy[i10], tx);
  const fy1 = lerp(vy[i01], vy[i11], tx);
  const p0 = lerp(pot[i00], pot[i10], tx);
  const p1 = lerp(pot[i01], pot[i11], tx);

  return { x: lerp(fx0, fx1, ty), y: lerp(fy0, fy1, ty), p: lerp(p0, p1, ty) };
}

function requestField() {
  if (!worker || fieldPending) return;
  fieldPending = true;
  fieldReq++;

  const gw = Math.floor(clamp(w / 14, 34, 96));
  const gh = Math.floor(clamp(h / 14, 34, 96));
  const aspect = w / Math.max(1, h);
  const strength = clamp(0.88 + points.length * 0.06, 0.7, 1.5);
  const payload = {
    points,
    mode: modes[modeIdx].id,
    gw,
    gh,
    aspect,
    strength,
    wobble,
  };

  worker.postMessage({ type: "compute", id: fieldReq, payload });
}

function colorMix(t) {
  const a = [9, 18, 42];
  const b = [210, 168, 255];
  const c = [107, 245, 219];
  const u = clamp(t, 0, 1);
  const m = u < 0.55 ? u / 0.55 : (u - 0.55) / 0.45;
  const p = u < 0.55 ? b : c;
  const q = u < 0.55 ? c : a;
  const r = [
    Math.round(lerp(a[0], p[0], u) * 0.92 + lerp(p[0], q[0], m) * 0.08),
    Math.round(lerp(a[1], p[1], u) * 0.92 + lerp(p[1], q[1], m) * 0.08),
    Math.round(lerp(a[2], p[2], u) * 0.92 + lerp(p[2], q[2], m) * 0.08),
  ];
  return `rgb(${r[0]} ${r[1]} ${r[2]})`;
}

function draw(ctx, t) {
  const cw = canvas.width;
  const ch = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  ctx.scale(dpr, dpr);

  // Background.
  const g = ctx.createRadialGradient(w * 0.55, h * 0.45, 0, w * 0.55, h * 0.45, Math.max(w, h) * 0.8);
  g.addColorStop(0, "rgba(14, 16, 28, 1)");
  g.addColorStop(1, "rgba(6, 7, 12, 1)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Field streamlines.
  const lines = Math.floor(clamp((w * h) / 58000, 14, 40));
  const steps = 56;
  for (let i = 0; i < lines; i++) {
    let x = Math.random();
    let y = Math.random();
    const drift = 0.55 + Math.random() * 0.75;
    ctx.beginPath();
    for (let s = 0; s < steps; s++) {
      const f = sampleField(x, y);
      const sp = Math.hypot(f.x, f.y) + 1e-6;
      const dt = (0.0017 * drift) / sp;
      x += f.x * dt;
      y += f.y * dt;
      if (x < -0.05 || x > 1.05 || y < -0.05 || y > 1.05) break;
      const pxy = nToPx(x, y);
      if (s === 0) ctx.moveTo(pxy.x, pxy.y);
      else ctx.lineTo(pxy.x, pxy.y);
    }
    const f0 = sampleField(Math.random(), Math.random());
    ctx.strokeStyle = `rgba(210, 220, 255, ${0.06 + f0.p * 0.12})`;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Potential haze.
  ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = "rgba(210, 168, 255, 0.04)";
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = "source-over";

  // Particles.
  if (showParticles) {
    ctx.globalCompositeOperation = "lighter";
    for (const p of particles) {
      const f = sampleField(p.x, p.y);
      const sp = Math.hypot(f.x, f.y) + 1e-6;
      const dt = (0.0012 * p.v) / sp;
      p.x += f.x * dt;
      p.y += f.y * dt;
      p.life += 0.006 + f.p * 0.02;
      if (p.x < -0.03 || p.x > 1.03 || p.y < -0.03 || p.y > 1.03 || p.life > 1) {
        p.x = Math.random();
        p.y = Math.random();
        p.life = 0;
      }
      const alpha = 0.08 + f.p * 0.12;
      ctx.fillStyle = `rgba(107, 245, 219, ${alpha})`;
      const q = nToPx(p.x, p.y);
      ctx.fillRect(q.x, q.y, 1.2, 1.2);
    }
    ctx.globalCompositeOperation = "source-over";
  }

  // Stones.
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = nToPx(p.x, p.y);
    const r = 7 + p.weight * 4;
    const ring = sampleField(p.x, p.y).p;
    ctx.beginPath();
    ctx.arc(q.x, q.y, r + 5 + ring * 10, 0, TAU);
    ctx.strokeStyle = `rgba(210, 168, 255, ${0.05 + ring * 0.12})`;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(q.x, q.y, r, 0, TAU);
    ctx.fillStyle = p.spin > 0 ? "rgba(210, 168, 255, 0.95)" : "rgba(107, 245, 219, 0.90)";
    ctx.fill();
    ctx.strokeStyle = "rgba(10, 12, 18, 0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Soft vignette.
  const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.15, w / 2, h / 2, Math.max(w, h) * 0.75);
  vg.addColorStop(0, "rgba(0, 0, 0, 0)");
  vg.addColorStop(1, "rgba(0, 0, 0, 0.42)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);

  // Corner label (quiet).
  ctx.fillStyle = "rgba(255, 255, 255, 0.10)";
  ctx.font = "12px ui-sans-serif, system-ui";
  const label = `${modes[modeIdx].name.toLowerCase()}  •  stones ${points.length}`;
  ctx.fillText(label, 14, h - 14);
}

// Audio.
let audio = null;

function makeAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  const ctx = new Ctx();
  const master = ctx.createGain();
  master.gain.value = 0.0;
  master.connect(ctx.destination);

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1600;
  filter.Q.value = 0.8;
  filter.connect(master);

  const voices = [];
  for (let i = 0; i < 8; i++) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    g.gain.value = 0;
    o.connect(g);
    g.connect(filter);
    o.start();
    voices.push({ o, g, freq: 110 });
  }

  return { ctx, master, filter, voices, enabled: false };
}

function setSoundEnabled(on) {
  if (!audio) {
    audio = makeAudio();
  }
  if (!audio) {
    setStatus("Sound is not available in this browser.");
    soundBtn.disabled = true;
    soundBtn.textContent = "Sound unavailable";
    return;
  }

  audio.enabled = on;
  if (audio.ctx.state === "suspended") audio.ctx.resume().catch(() => {});

  const target = on ? 0.22 : 0.0;
  const now = audio.ctx.currentTime;
  audio.master.gain.cancelScheduledValues(now);
  audio.master.gain.setTargetAtTime(target, now, 0.06);

  soundBtn.textContent = on ? "Stop sound" : "Start sound";
  setStatus(on ? "Sound on. It follows your stones." : "Sound off.");
}

function updateAudio() {
  if (!audio || !audio.enabled) return;
  const { ctx, voices, filter } = audio;
  const n = points.length;
  const base = 78;
  const chord = [0, 3, 7, 10, 14, 17, 21, 24];

  // Map stones to voices. Smooth changes.
  for (let i = 0; i < voices.length; i++) {
    const v = voices[i];
    const p = points[i % Math.max(1, n)] || { x: 0.48, y: 0.52, spin: 1, weight: 0.9 };
    const t = (p.x * 0.75 + (1 - p.y) * 0.25) * 0.95 + 0.05;
    const semis = base + chord[i] + Math.round(t * 12) + (p.spin > 0 ? 0 : -2);
    const freq = 440 * Math.pow(2, (semis - 69) / 12);
    v.freq = lerp(v.freq, freq, 0.03);
    v.o.frequency.setTargetAtTime(v.freq, ctx.currentTime, 0.03);

    const amp = clamp(0.018 + p.weight * 0.01, 0.01, 0.04) * (n > 0 ? 1 : 0.5);
    v.g.gain.setTargetAtTime(amp, ctx.currentTime, 0.05);
  }

  // Filter motion.
  const energy = points.reduce((s, p) => s + p.weight, 0);
  const f = clamp(900 + energy * 210, 900, 2200);
  filter.frequency.setTargetAtTime(f, ctx.currentTime, 0.08);
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return false;
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.points)) return false;
    points = data.points
      .filter((p) => p && typeof p.x === "number" && typeof p.y === "number")
      .map((p) => ({
        x: clamp(p.x, 0, 1),
        y: clamp(p.y, 0, 1),
        spin: p.spin === -1 ? -1 : 1,
        weight: clamp(typeof p.weight === "number" ? p.weight : 1, 0.4, 1.6),
      }));
    modeIdx = clamp(Number.isFinite(data.modeIdx) ? data.modeIdx : 0, 0, modes.length - 1);
    setModeLabel();
    return true;
  } catch {
    return false;
  }
}

function saveNow() {
  const data = { points, modeIdx, t: Date.now() };
  try {
    localStorage.setItem(storageKey, JSON.stringify(data));
    setStatus("Saved.");
  } catch {
    setStatus("Could not save. Storage may be blocked here.");
  }
}

function resetNow() {
  points = [];
  initParticles();
  setStatus("Cleared.");
  requestField();
}

function cycleMode() {
  modeIdx = (modeIdx + 1) % modes.length;
  setModeLabel();
  requestField();
}

function setupInput() {
  const toLocal = (ev) => {
    const r = canvas.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  };

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    const p = toLocal(ev);
    const n = pxToN(p.x, p.y);
    const near = findNearest(n.x, n.y);
    const hit = near.index >= 0 && near.dist2 < 0.0014;

    if (ev.shiftKey && hit) {
      points.splice(near.index, 1);
      setStatus("Removed a stone.");
      requestField();
      return;
    }

    if (hit) {
      drag.active = true;
      drag.index = near.index;
      drag.dx = points[near.index].x - n.x;
      drag.dy = points[near.index].y - n.y;
      setStatus("Dragging.");
      return;
    }

    addPoint(n.x, n.y);
    setStatus("Planted.");
    requestField();
  });

  canvas.addEventListener("pointermove", (ev) => {
    if (!drag.active) return;
    const p = toLocal(ev);
    const n = pxToN(p.x, p.y);
    const idx = drag.index;
    if (idx < 0 || idx >= points.length) return;
    points[idx].x = clamp(n.x + drag.dx, 0, 1);
    points[idx].y = clamp(n.y + drag.dy, 0, 1);
    requestField();
  });

  canvas.addEventListener("pointerup", () => {
    drag.active = false;
    drag.index = -1;
    setStatus("Ready.");
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.key === " " || ev.code === "Space") {
      paused = !paused;
      setStatus(paused ? "Paused." : "Running.");
      ev.preventDefault();
      return;
    }
    if (ev.key.toLowerCase() === "m") {
      cycleMode();
      return;
    }
    if (ev.key.toLowerCase() === "p") {
      showParticles = !showParticles;
      setStatus(showParticles ? "Particles on." : "Particles off.");
      return;
    }
    if (ev.key.toLowerCase() === "s") {
      setSoundEnabled(!(audio && audio.enabled));
      return;
    }
  });
}

function setupUI() {
  soundBtn.addEventListener("click", () => setSoundEnabled(!(audio && audio.enabled)));
  modeBtn.addEventListener("click", cycleMode);
  saveBtn.addEventListener("click", saveNow);
  resetBtn.addEventListener("click", () => {
    resetNow();
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  });
  setModeLabel();
}

function start() {
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) {
    setStatus("Canvas is not available.");
    return;
  }

  resize();
  initParticles();
  worker = makeWorker();
  worker.onmessage = (e) => {
    const msg = e.data;
    if (!msg || msg.type !== "field") return;
    if (msg.id !== fieldReq) return;
    fieldPending = false;
    field = {
      gw: msg.gw,
      gh: msg.gh,
      vx: msg.vx,
      vy: msg.vy,
      pot: msg.pot,
    };
  };

  const hadSave = loadSaved();
  if (hadSave) setStatus("Loaded your last garden.");
  else setStatus("Ready.");

  requestField();

  let last = performance.now();
  let accum = 0;

  function frame(now) {
    const dt = Math.min(32, now - last);
    last = now;

    if (!paused) {
      wobble += dt * 0.0011;
      accum += dt;
      if (!fieldPending && accum > 120) {
        accum = 0;
        requestField();
      }
      updateAudio();
    }

    draw(ctx, now * 0.001);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.addEventListener("resize", () => {
    dpr = Math.max(1, Math.min(2.25, window.devicePixelRatio || 1));
    resize();
    requestField();
  });
}

setupUI();
setupInput();
start();
