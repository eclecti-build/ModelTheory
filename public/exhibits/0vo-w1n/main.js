/* Signal Pond
   Small interactive flow field with ripples and optional audio. */

const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));

const seedLabel = $("#seedLabel");
const panel = $("#panel");
const btnHelp = $("#btnHelp");
const btnClose = $("#btnClose");
const btnMute = $("#btnMute");
const btnReset = $("#btnReset");
const chkCalm = /** @type {HTMLInputElement} */ ($("#chkCalm"));

/** @type {{seed: number, muted: boolean, calm: boolean}} */
let state = loadState();

let w = 0;
let h = 0;
let dpr = 1;

let raf = 0;
let t0 = performance.now();

/** @type {Array<{x:number,y:number,vx:number,vy:number,h:number}>} */
let dots = [];
/** @type {Array<{x:number,y:number,r:number,vr:number,a:number}>} */
let ripples = [];

/** @type {AudioContext | null} */
let ac = null;

renderSeed();
applyUiState();
resize();
resetSim(false);
loop();

window.addEventListener("resize", () => resize());

btnHelp.addEventListener("click", () => setHelp(panel.hidden));
btnClose.addEventListener("click", () => setHelp(false));

btnMute.addEventListener("click", () => {
  state.muted = !state.muted;
  saveState();
  applyUiState();
});

btnReset.addEventListener("click", () => resetSim(true));

chkCalm.addEventListener("change", () => {
  state.calm = chkCalm.checked;
  saveState();
  resetSim(false);
});

window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "h") setHelp(panel.hidden);
  if (k === "m") {
    state.muted = !state.muted;
    saveState();
    applyUiState();
  }
  if (k === "r") resetSim(true);
  if (k === "n") {
    state.seed = newSeed();
    saveState();
    renderSeed();
    resetSim(true);
  }
});

let pointerDown = false;
let lastDrop = 0;

canvas.addEventListener("pointerdown", (e) => {
  pointerDown = true;
  canvas.setPointerCapture(e.pointerId);
  const p = toWorld(e);
  drop(p.x, p.y, 1.0);
});

canvas.addEventListener("pointermove", (e) => {
  if (!pointerDown) return;
  const now = performance.now();
  if (now - lastDrop < 22) return;
  lastDrop = now;
  const p = toWorld(e);
  drop(p.x, p.y, 0.65);
});

canvas.addEventListener("pointerup", () => {
  pointerDown = false;
});

canvas.addEventListener("pointercancel", () => {
  pointerDown = false;
});

function setHelp(open) {
  panel.hidden = !open;
  btnHelp.textContent = open ? "Hide" : "Help";
}

function applyUiState() {
  btnMute.textContent = state.muted ? "Unmute" : "Mute";
  chkCalm.checked = !!state.calm;
}

function renderSeed() {
  seedLabel.textContent = `seed ${state.seed}`;
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  dpr = Math.min(2, window.devicePixelRatio || 1);
  w = Math.max(1, Math.floor(rect.width));
  h = Math.max(1, Math.floor(rect.height));
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function resetSim(pulse) {
  ripples = [];
  dots = [];

  const dotCount = state.calm ? 160 : 260;
  const rng = mulberry32(state.seed);

  for (let i = 0; i < dotCount; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const a = rng() * Math.PI * 2;
    const sp = (0.35 + rng() * 0.8) * (state.calm ? 0.7 : 1);
    dots.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, h: rng() });
  }

  if (pulse) {
    drop(w * 0.5, h * 0.5, 0.95);
    drop(w * 0.5 + 40, h * 0.5 - 25, 0.6);
  }
}

function loop() {
  raf = requestAnimationFrame(loop);
  const t1 = performance.now();
  const dt = Math.min(33, t1 - t0);
  t0 = t1;

  step(dt);
  draw();
}

function step(dtMs) {
  const dt = dtMs / 16.6667;
  const time = performance.now() * 0.00035;

  for (const d of dots) {
    const v = flow(d.x, d.y, time);
    const drag = state.calm ? 0.985 : 0.992;

    d.vx = d.vx * drag + v.x * (state.calm ? 0.55 : 0.75);
    d.vy = d.vy * drag + v.y * (state.calm ? 0.55 : 0.75);

    d.x += d.vx * dt;
    d.y += d.vy * dt;

    wrap(d);
  }

  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i];
    r.r += r.vr * dt;
    r.a *= state.calm ? 0.988 : 0.982;
    if (r.a < 0.02) ripples.splice(i, 1);
  }
}

function draw() {
  // background
  ctx.fillStyle = "#0b1020";
  ctx.fillRect(0, 0, w, h);

  // subtle glow field
  const g = ctx.createRadialGradient(w * 0.65, h * 0.35, 40, w * 0.65, h * 0.35, Math.max(w, h) * 0.9);
  g.addColorStop(0, "rgba(139, 92, 246, 0.10)");
  g.addColorStop(0.55, "rgba(34, 211, 238, 0.06)");
  g.addColorStop(1, "rgba(2, 6, 23, 0.00)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // ripples
  for (const r of ripples) {
    const a = Math.max(0, Math.min(1, r.a));
    const lw = state.calm ? 1.1 : 1.0;
    ctx.lineWidth = lw;
    ctx.strokeStyle = `rgba(34, 211, 238, ${0.22 * a})`;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(139, 92, 246, ${0.10 * a})`;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r * 0.74, 0, Math.PI * 2);
    ctx.stroke();
  }

  // dots as small strokes
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  for (const d of dots) {
    const hue = 210 + Math.sin((d.h + state.seed * 0.0001) * Math.PI * 2) * 40;
    const a = state.calm ? 0.16 : 0.14;
    ctx.strokeStyle = `hsla(${hue}, 95%, 70%, ${a})`;
    ctx.lineWidth = state.calm ? 1.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - d.vx * 2.0, d.y - d.vy * 2.0);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = "source-over";

  // vignette
  const v = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.15, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}

function drop(x, y, strength) {
  ripples.push({ x, y, r: 8, vr: (state.calm ? 2.8 : 3.6) * (1 + 0.35 * strength), a: 1 });

  // kick dots near the drop
  const radius = 120 * (0.6 + strength);
  const r2 = radius * radius;
  for (const d of dots) {
    const dx = d.x - x;
    const dy = d.y - y;
    const dd = dx * dx + dy * dy;
    if (dd > r2) continue;
    const q = (1 - dd / r2) * (state.calm ? 0.65 : 0.9) * strength;
    const inv = 1 / Math.max(0.001, Math.sqrt(dd));
    d.vx += dx * inv * q * 1.35;
    d.vy += dy * inv * q * 1.35;
  }

  if (!state.muted) ping(strength);
}

function ping(strength) {
  try {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === "suspended") ac.resume();
  } catch {
    return;
  }
  if (!ac) return;

  const now = ac.currentTime;
  const base = 220 + (state.seed % 97);
  const freq = base * (1.0 + strength * 0.85);
  const dur = state.calm ? 0.18 : 0.14;

  const o = ac.createOscillator();
  const g = ac.createGain();
  const f = ac.createBiquadFilter();

  o.type = "sine";
  o.frequency.setValueAtTime(freq, now);
  o.frequency.exponentialRampToValueAtTime(freq * 0.52, now + dur);

  f.type = "lowpass";
  f.frequency.setValueAtTime(1800, now);
  f.frequency.exponentialRampToValueAtTime(800, now + dur);

  const a0 = state.calm ? 0.06 : 0.05;
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(a0, now + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  o.connect(f);
  f.connect(g);
  g.connect(ac.destination);

  o.start(now);
  o.stop(now + dur + 0.02);
}

function wrap(d) {
  if (d.x < -20) d.x = w + 20;
  else if (d.x > w + 20) d.x = -20;
  if (d.y < -20) d.y = h + 20;
  else if (d.y > h + 20) d.y = -20;
}

function toWorld(e) {
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * w;
  const y = ((e.clientY - rect.top) / rect.height) * h;
  return { x, y };
}

function flow(x, y, t) {
  // curl-ish field from value noise gradient
  const s = 0.0042 * (state.calm ? 0.92 : 1);
  const nx = x * s;
  const ny = y * s;

  const e = 0.035;
  const n1 = noise2(nx + t, ny);
  const n2 = noise2(nx - t, ny);
  const n3 = noise2(nx, ny + t);
  const n4 = noise2(nx, ny - t);

  const dx = (noise2(nx + e + t, ny) - noise2(nx - e + t, ny)) * 0.5;
  const dy = (noise2(nx, ny + e + t) - noise2(nx, ny - e + t)) * 0.5;

  // rotate gradient
  const vx = -dy;
  const vy = dx;

  const amp = state.calm ? 0.55 : 0.7;
  const wob = 0.25 + 0.75 * ((n1 + n2 + n3 + n4) * 0.25);
  return { x: vx * amp * wob, y: vy * amp * wob };
}

function noise2(x, y) {
  // value noise with smoothstep interpolation
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);

  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const ab = a + (b - a) * u;
  const cd = c + (d - c) * u;
  return ab + (cd - ab) * v;
}

function hash2(x, y) {
  // deterministic hash in [0, 1)
  let n = x * 374761393 + y * 668265263 + state.seed * 1442695041;
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return (n & 0xffffffff) / 4294967296;
}

function loadState() {
  const fallback = { seed: newSeed(), muted: false, calm: false };
  try {
    const raw = localStorage.getItem("signal-pond");
    if (!raw) return fallback;
    const v = JSON.parse(raw);
    return {
      seed: Number.isFinite(v.seed) ? v.seed : fallback.seed,
      muted: !!v.muted,
      calm: !!v.calm,
    };
  } catch {
    return fallback;
  }
}

function saveState() {
  try {
    localStorage.setItem("signal-pond", JSON.stringify(state));
  } catch {
    // ignore
  }
}

function newSeed() {
  const a = (Date.now() ^ ((Math.random() * 0xffffffff) >>> 0)) >>> 0;
  return a || 1;
}

function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

