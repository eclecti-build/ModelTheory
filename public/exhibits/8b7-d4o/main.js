const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));

const uiScore = $("#score");
const uiStatus = $("#status");
const uiSentences = $("#sentences");
const btnNew = /** @type {HTMLButtonElement} */ ($("#newTheory"));
const btnShuffle = /** @type {HTMLButtonElement} */ ($("#shuffle"));
const btnAudio = /** @type {HTMLButtonElement} */ ($("#audio"));
const btnHelp = /** @type {HTMLButtonElement} */ ($("#help"));
const helpPanel = $("#helpPanel");
const btnCloseHelp = /** @type {HTMLButtonElement} */ ($("#closeHelp"));

/** @typedef {{x:number,y:number,vx:number,vy:number,label:string}} Point */
/** @typedef {{a:number,b:number,min:number,max:number,weight:number,text:string}} Constraint */

const TAU = Math.PI * 2;
const LABELS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** @type {Point[]} */
let points = [];
/** @type {Constraint[]} */
let constraints = [];

let w = 1;
let h = 1;
let dpr = 1;

let dragged = -1;
let pointer = { x: 0, y: 0, down: false, id: -1 };

let seed = 0;
let startedAt = performance.now();
let lastT = performance.now();

const storageKey = "mt_8b7d4o_v1";

function clamp(x, a, b) {
  return Math.max(a, Math.min(b, x));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(t) {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
}

function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.hypot(dx, dy);
}

function hash32(x) {
  x |= 0;
  x = (x + 0x7ed55d16) + (x << 12);
  x = (x ^ 0xc761c23c) ^ (x >>> 19);
  x = (x + 0x165667b1) + (x << 5);
  x = (x + 0xd3a2646c) ^ (x << 9);
  x = (x + 0xfd7046c5) + (x << 3);
  x = (x ^ 0xb55a4f09) ^ (x >>> 16);
  return x >>> 0;
}

function rngFactory(s) {
  let state = hash32(s || 1);
  return () => {
    state = hash32(state + 0x9e3779b9);
    return (state & 0xffffff) / 0x1000000;
  };
}

function resize() {
  const r = canvas.getBoundingClientRect();
  dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  w = Math.max(1, Math.floor(r.width));
  h = Math.max(1, Math.floor(r.height));
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function initPoints(rng, n = 9) {
  points = [];
  const pad = Math.min(w, h) * 0.12;
  for (let i = 0; i < n; i++) {
    const x = lerp(pad, w - pad, rng());
    const y = lerp(pad, h - pad, rng());
    points.push({
      x,
      y,
      vx: (rng() - 0.5) * 60,
      vy: (rng() - 0.5) * 60,
      label: LABELS[i % LABELS.length],
    });
  }
}

function pickPair(rng, n) {
  let a = (rng() * n) | 0;
  let b = (rng() * n) | 0;
  if (b === a) b = (b + 1 + ((rng() * (n - 1)) | 0)) % n;
  if (a > b) [a, b] = [b, a];
  return [a, b];
}

function buildTheory(theSeed) {
  seed = theSeed >>> 0;
  const rng = rngFactory(seed);

  const n = clamp(((rng() * 6) | 0) + 7, 7, 12);
  initPoints(rng, n);

  const minDim = Math.min(w, h);
  const nearMax = minDim * lerp(0.12, 0.2, rng());
  const farMin = minDim * lerp(0.38, 0.52, rng());

  constraints = [];
  const count = clamp(((rng() * 8) | 0) + 10, 10, 18);

  const used = new Set();
  for (let i = 0; i < count; i++) {
    let pair = pickPair(rng, n);
    let key = `${pair[0]}-${pair[1]}`;
    let guard = 0;
    while (used.has(key) && guard++ < 30) {
      pair = pickPair(rng, n);
      key = `${pair[0]}-${pair[1]}`;
    }
    used.add(key);

    const a = pair[0];
    const b = pair[1];

    const kind = rng() < 0.5 ? "near" : "far";
    const weight = lerp(0.6, 1.4, rng());

    const fuzz = lerp(0.04, 0.09, rng()) * minDim;
    let min = 0;
    let max = 0;
    let text = "";
    if (kind === "near") {
      min = Math.max(0, nearMax - fuzz * 1.6);
      max = nearMax + fuzz;
      text = `${points[a].label} stays near ${points[b].label}.`;
    } else {
      min = Math.max(0, farMin - fuzz);
      max = Math.max(min + 8, farMin + fuzz * 1.6);
      text = `${points[a].label} stays far from ${points[b].label}.`;
    }

    constraints.push({ a, b, min, max, weight, text });
  }

  startedAt = performance.now();
  renderSentences();
}

function renderSentences() {
  uiSentences.innerHTML = "";
  for (let i = 0; i < constraints.length; i++) {
    const row = document.createElement("div");
    row.className = "sRow";
    const dot = document.createElement("div");
    dot.className = "sDot";
    const txt = document.createElement("div");
    txt.className = "sText";
    txt.textContent = constraints[i].text;
    row.appendChild(dot);
    row.appendChild(txt);
    uiSentences.appendChild(row);
  }
}

function scoreModel() {
  let e = 0;
  for (const c of constraints) {
    const A = points[c.a];
    const B = points[c.b];
    const d = dist(A.x, A.y, B.x, B.y);
    let v = 0;
    if (d < c.min) v = (c.min - d) / (c.min + 1e-6);
    if (d > c.max) v = (d - c.max) / (c.max + 1e-6);
    e += v * v * c.weight;
  }
  const sc = Math.exp(-e * 0.55);
  return clamp(sc, 0, 1);
}

function step(dt) {
  const minDim = Math.min(w, h);
  const pad = minDim * 0.08;

  const centerX = w * 0.52 + Math.sin((performance.now() - startedAt) * 0.00025) * minDim * 0.03;
  const centerY = h * 0.54 + Math.cos((performance.now() - startedAt) * 0.00022) * minDim * 0.03;

  for (let i = 0; i < points.length; i++) {
    points[i].ax = 0;
    points[i].ay = 0;
  }

  for (const c of constraints) {
    const A = points[c.a];
    const B = points[c.b];
    const dx = B.x - A.x;
    const dy = B.y - A.y;
    const d = Math.hypot(dx, dy) + 1e-6;
    const nx = dx / d;
    const ny = dy / d;

    let push = 0;
    if (d < c.min) push = -(c.min - d);
    if (d > c.max) push = +(d - c.max);

    const k = 7.5 * c.weight;
    const fx = nx * push * k;
    const fy = ny * push * k;

    A.ax += fx;
    A.ay += fy;
    B.ax -= fx;
    B.ay -= fy;
  }

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const dx = p.x - centerX;
    const dy = p.y - centerY;
    const cd = Math.hypot(dx, dy) + 1e-6;
    const ring = minDim * 0.26;
    const ringErr = (cd - ring);
    const ringForce = -ringErr * 0.25;
    p.ax += (dx / cd) * ringForce;
    p.ay += (dy / cd) * ringForce;

    if (i !== dragged) {
      const px = p.x - pointer.x;
      const py = p.y - pointer.y;
      const pd = Math.hypot(px, py);
      const radius = minDim * 0.12;
      if (pd < radius && pointer.down) {
        const t = 1 - pd / radius;
        p.ax += (px / (pd + 1e-6)) * (t * t) * 90;
        p.ay += (py / (pd + 1e-6)) * (t * t) * 90;
      }
    }
  }

  for (let i = 0; i < points.length; i++) {
    const p = points[i];

    if (i === dragged) {
      p.x = pointer.x;
      p.y = pointer.y;
      p.vx = 0;
      p.vy = 0;
      continue;
    }

    const damp = Math.pow(0.0005, dt);
    p.vx = (p.vx + (p.ax || 0) * dt) * damp;
    p.vy = (p.vy + (p.ay || 0) * dt) * damp;

    const maxV = 600;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > maxV) {
      p.vx = (p.vx / sp) * maxV;
      p.vy = (p.vy / sp) * maxV;
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (p.x < pad) {
      p.x = pad;
      p.vx *= -0.55;
    }
    if (p.x > w - pad) {
      p.x = w - pad;
      p.vx *= -0.55;
    }
    if (p.y < pad) {
      p.y = pad;
      p.vy *= -0.55;
    }
    if (p.y > h - pad) {
      p.y = h - pad;
      p.vy *= -0.55;
    }
  }
}

function draw() {
  const t = performance.now();
  const minDim = Math.min(w, h);

  ctx.fillStyle = "#070a10";
  ctx.fillRect(0, 0, w, h);

  const sc = scoreModel();
  const scPct = Math.round(sc * 100);
  uiScore.textContent = `Score: ${scPct}%`;

  if (scPct >= 92) {
    uiStatus.textContent = "Witness found.";
  } else if (scPct >= 75) {
    uiStatus.textContent = "Close.";
  } else {
    uiStatus.textContent = "";
  }

  const glow = smoothstep((sc - 0.65) / 0.35);
  const pulse = 0.5 + 0.5 * Math.sin(t * 0.004 + seed * 0.001);
  const halo = lerp(0.0, 1.0, glow) * lerp(0.35, 1.0, pulse);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const grad = ctx.createRadialGradient(w * 0.52, h * 0.54, minDim * 0.08, w * 0.52, h * 0.54, minDim * 0.62);
  grad.addColorStop(0, `rgba(96,140,255,${0.10 + halo * 0.22})`);
  grad.addColorStop(0.5, `rgba(120,70,255,${0.05 + halo * 0.08})`);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  for (let i = 0; i < constraints.length; i++) {
    const c = constraints[i];
    const A = points[c.a];
    const B = points[c.b];
    const d = dist(A.x, A.y, B.x, B.y);
    const ok = d >= c.min && d <= c.max;
    const badness = d < c.min ? (c.min - d) / (c.min + 1e-6) : d > c.max ? (d - c.max) / (c.max + 1e-6) : 0;

    const a = ok ? 0.18 + glow * 0.25 : 0.10 + clamp(badness, 0, 1) * 0.35;
    const hue = ok ? 210 : 5;
    ctx.strokeStyle = `hsla(${hue}, 88%, 70%, ${a})`;
    ctx.lineWidth = ok ? 1.2 : 1.4;
    ctx.beginPath();
    ctx.moveTo(A.x, A.y);
    ctx.lineTo(B.x, B.y);
    ctx.stroke();
  }

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const r = lerp(8.5, 10.5, glow) + (i === dragged ? 2.0 : 0.0);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = `rgba(130,170,255,${0.06 + 0.12 * glow})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 2.2, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "rgba(14, 16, 24, 0.78)";
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 1.5, 0, TAU);
    ctx.fill();

    ctx.fillStyle = `rgba(214,232,255,${0.92})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.fill();

    ctx.fillStyle = "rgba(8, 9, 14, 0.85)";
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(p.label, p.x, p.y + 0.5);
  }

  drawHint(sc, minDim);

  audioTick(sc, constraints);
}

function drawHint(sc, minDim) {
  const t = performance.now();
  const calm = smoothstep((sc - 0.6) / 0.35);
  const a = 0.25 + calm * 0.55;

  const x = w - 14;
  const y = h - 14;
  const r = minDim * 0.08;
  const wobble = 0.12 + 0.88 * (0.5 + 0.5 * Math.sin(t * 0.002));

  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = a;
  ctx.globalCompositeOperation = "lighter";

  ctx.strokeStyle = `rgba(150, 255, 190, ${0.08 + calm * 0.18})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, r * lerp(0.7, 1.2, wobble), 0, TAU);
  ctx.stroke();

  ctx.strokeStyle = `rgba(120, 170, 255, ${0.08 + calm * 0.18})`;
  ctx.beginPath();
  ctx.arc(0, 0, r * lerp(0.35, 0.7, 1 - wobble), 0, TAU);
  ctx.stroke();

  ctx.restore();
}

function shufflePoints() {
  const rng = rngFactory(seed ^ 0xa5b35705);
  const pad = Math.min(w, h) * 0.14;
  for (const p of points) {
    p.x = lerp(pad, w - pad, rng());
    p.y = lerp(pad, h - pad, rng());
    p.vx = (rng() - 0.5) * 120;
    p.vy = (rng() - 0.5) * 120;
  }
  startedAt = performance.now();
}

function nextSeed() {
  const now = Date.now() >>> 0;
  return hash32((seed ^ now) + (Math.random() * 1e9) | 0);
}

function setHelp(open) {
  const isOpen = open ?? helpPanel.hidden;
  helpPanel.hidden = !isOpen;
}

// --- Audio (gesture gated) ---

/** @type {AudioContext | null} */
let audioCtx = null;
let master = null;
let oscA = null;
let oscB = null;
let oscC = null;
let noise = null;
let lp = null;
let audioOn = false;

function updateAudioButton() {
  btnAudio.textContent = audioOn ? "Sound: on" : "Sound: off";
}

function createNoiseBuffer(ctx, seconds = 2.0) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const b = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = (Math.random() * 2 - 1);
    last = last * 0.985 + white * 0.015;
    data[i] = last;
  }
  return b;
}

async function ensureAudio() {
  if (audioCtx) return true;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    master = audioCtx.createGain();
    master.gain.value = 0.0;
    master.connect(audioCtx.destination);

    lp = audioCtx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 900;
    lp.Q.value = 0.7;
    lp.connect(master);

    oscA = audioCtx.createOscillator();
    oscB = audioCtx.createOscillator();
    oscC = audioCtx.createOscillator();
    oscA.type = "sine";
    oscB.type = "triangle";
    oscC.type = "sine";

    const gA = audioCtx.createGain();
    const gB = audioCtx.createGain();
    const gC = audioCtx.createGain();
    gA.gain.value = 0.0;
    gB.gain.value = 0.0;
    gC.gain.value = 0.0;

    oscA.connect(gA).connect(lp);
    oscB.connect(gB).connect(lp);
    oscC.connect(gC).connect(lp);

    noise = audioCtx.createBufferSource();
    noise.buffer = createNoiseBuffer(audioCtx, 2.2);
    noise.loop = true;
    const gN = audioCtx.createGain();
    gN.gain.value = 0.0;
    noise.connect(gN).connect(lp);

    oscA.start();
    oscB.start();
    oscC.start();
    noise.start();

    audioCtx._nodes = { gA, gB, gC, gN };
    return true;
  } catch {
    audioCtx = null;
    return false;
  }
}

function setAudio(on) {
  audioOn = !!on;
  updateAudioButton();
  trySave();
}

function audioTick(sc, cons) {
  if (!audioOn || !audioCtx || !master || !lp) return;
  if (audioCtx.state !== "running") return;

  const t = audioCtx.currentTime;
  const calm = smoothstep((sc - 0.55) / 0.42);
  const tension = 1 - calm;

  const n = points.length || 1;
  const density = clamp(cons.length / (n * 1.6), 0, 1);

  const base = 120 + density * 160;
  const spread = 180 + tension * 240;
  const wobble = 0.5 + 0.5 * Math.sin(performance.now() * 0.0013 + seed * 0.002);

  const fA = base + spread * (0.15 + 0.6 * wobble);
  const fB = base * 1.5 + spread * (0.05 + 0.35 * (1 - wobble));
  const fC = base * 2.1 + spread * (0.08 + 0.25 * wobble);

  oscA.frequency.setTargetAtTime(fA, t, 0.03);
  oscB.frequency.setTargetAtTime(fB, t, 0.04);
  oscC.frequency.setTargetAtTime(fC, t, 0.05);

  const nodes = audioCtx._nodes;
  const aGain = (0.012 + calm * 0.028);
  const bGain = (0.010 + calm * 0.020);
  const cGain = (0.006 + calm * 0.016);
  const nGain = (0.008 + tension * 0.020);

  nodes.gA.gain.setTargetAtTime(aGain, t, 0.06);
  nodes.gB.gain.setTargetAtTime(bGain, t, 0.07);
  nodes.gC.gain.setTargetAtTime(cGain, t, 0.07);
  nodes.gN.gain.setTargetAtTime(nGain, t, 0.08);

  const m = 0.10 + calm * 0.35;
  master.gain.setTargetAtTime(m, t, 0.10);
  lp.frequency.setTargetAtTime(450 + calm * 2400, t, 0.10);
}

// --- Persistence ---

function tryLoad() {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (typeof data.seed === "number") seed = data.seed >>> 0;
    if (typeof data.audioOn === "boolean") audioOn = data.audioOn;
  } catch {
    // ignore
  }
}

function trySave() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ seed, audioOn }));
  } catch {
    // ignore
  }
}

// --- Events ---

function canvasToLocal(ev) {
  const r = canvas.getBoundingClientRect();
  return {
    x: clamp(ev.clientX - r.left, 0, r.width),
    y: clamp(ev.clientY - r.top, 0, r.height),
  };
}

canvas.addEventListener("pointerdown", (ev) => {
  canvas.setPointerCapture(ev.pointerId);
  pointer.down = true;
  pointer.id = ev.pointerId;
  const p = canvasToLocal(ev);
  pointer.x = p.x;
  pointer.y = p.y;

  const minDim = Math.min(w, h);
  const pickR = Math.max(14, minDim * 0.022);
  dragged = -1;
  for (let i = 0; i < points.length; i++) {
    const d = dist(points[i].x, points[i].y, p.x, p.y);
    if (d <= pickR) {
      dragged = i;
      break;
    }
  }
});

canvas.addEventListener("pointermove", (ev) => {
  const p = canvasToLocal(ev);
  pointer.x = p.x;
  pointer.y = p.y;
});

canvas.addEventListener("pointerup", () => {
  pointer.down = false;
  dragged = -1;
});

canvas.addEventListener("pointercancel", () => {
  pointer.down = false;
  dragged = -1;
});

btnNew.addEventListener("click", () => {
  buildTheory(nextSeed());
  trySave();
});

btnShuffle.addEventListener("click", () => {
  shufflePoints();
});

btnAudio.addEventListener("click", async () => {
  if (!audioOn) {
    const ok = await ensureAudio();
    if (!ok) {
      uiStatus.textContent = "Sound not available.";
      return;
    }
    try {
      await audioCtx.resume();
    } catch {
      // ignore
    }
    setAudio(true);
  } else {
    setAudio(false);
    if (master && audioCtx) {
      master.gain.setTargetAtTime(0, audioCtx.currentTime, 0.08);
    }
  }
});

btnHelp.addEventListener("click", () => setHelp(true));
btnCloseHelp.addEventListener("click", () => setHelp(false));
helpPanel.addEventListener("click", (ev) => {
  if (ev.target === helpPanel) setHelp(false);
});

window.addEventListener("keydown", (ev) => {
  if (ev.key === "?") setHelp(!helpPanel.hidden);
  if (ev.key === "Escape") setHelp(false);
});

window.addEventListener("resize", () => {
  resize();
  buildTheory(seed || nextSeed());
});

// --- Main loop ---

function frame() {
  const t = performance.now();
  const dt = clamp((t - lastT) / 1000, 0, 0.032);
  lastT = t;

  step(dt);
  draw();
  requestAnimationFrame(frame);
}

function boot() {
  tryLoad();
  updateAudioButton();
  resize();
  buildTheory(seed || nextSeed());
  lastT = performance.now();
  requestAnimationFrame(frame);
}

boot();

