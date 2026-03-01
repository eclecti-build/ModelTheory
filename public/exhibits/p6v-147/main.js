const $ = (sel) => document.querySelector(sel);

const canvas = $("#c");
const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

const elReflexive = $("#reflexive");
const elSymmetric = $("#symmetric");
const elTransitive = $("#transitive");
const elNodes = $("#nodes");
const elDensity = $("#density");
const elRandomize = $("#randomize");
const elClear = $("#clear");
const elPause = $("#pause");
const elSound = $("#sound");
const elMeterBar = $("#meterBar");
const elStrainText = $("#strainText");

const STORAGE_KEY = "p6v-147:state";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function now() {
  return performance.now();
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || typeof s !== "object") return null;
    return s;
  } catch {
    return null;
  }
}

function saveState(s) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

function seedRng(seed) {
  let a = seed | 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let W = 1;
let H = 1;
let DPR = 1;

function resize() {
  DPR = clamp(window.devicePixelRatio || 1, 1, 2);
  const rect = canvas.getBoundingClientRect();
  W = Math.max(1, Math.floor(rect.width));
  H = Math.max(1, Math.floor(rect.height));
  canvas.width = Math.floor(W * DPR);
  canvas.height = Math.floor(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}

window.addEventListener("resize", resize, { passive: true });

const worker = new Worker("./worker.js", { type: "module" });
let computedPairs = new Uint16Array();
let computedStrain = 0;
let computedBaseCount = 0;
let computedFullCount = 0;
let recomputeTicket = 0;

worker.onmessage = (ev) => {
  const msg = ev.data;
  if (!msg?.ok) return;
  computedPairs = new Uint16Array(msg.pairsBuffer);
  computedStrain = msg.strain || 0;
  computedBaseCount = msg.baseCount || 0;
  computedFullCount = msg.fullCount || 0;
  updateMeter();
};

function updateMeter() {
  const p = clamp(computedStrain, 0, 1);
  elMeterBar.style.width = `${(p * 100).toFixed(1)}%`;
  elStrainText.textContent = `${Math.round(p * 100)}%`;
  const hue = lerp(170, 330, p);
  elMeterBar.style.filter = `hue-rotate(${(hue - 170).toFixed(1)}deg)`;
}

let audio = null;
let soundEnabled = false;

function initAudio() {
  if (audio) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  const ac = new AudioCtx();

  const osc = ac.createOscillator();
  osc.type = "triangle";
  const filt = ac.createBiquadFilter();
  filt.type = "lowpass";
  filt.frequency.value = 900;
  filt.Q.value = 0.6;

  const gain = ac.createGain();
  gain.gain.value = 0;

  osc.connect(filt).connect(gain).connect(ac.destination);
  osc.start();

  audio = { ac, osc, filt, gain };
}

function setSound(on) {
  soundEnabled = !!on;
  elSound.setAttribute("aria-pressed", soundEnabled ? "true" : "false");
  elSound.textContent = soundEnabled ? "sound on" : "sound off";
  if (soundEnabled) initAudio();
  if (audio?.ac?.state === "suspended") {
    audio.ac.resume().catch(() => {});
  }
}

function nToRadius(n) {
  const m = Math.min(W, H);
  return clamp(m / (18 + n * 0.6), 9, 18);
}

let paused = false;
function setPaused(p) {
  paused = !!p;
  elPause.textContent = paused ? "play" : "pause";
}

let nodes = [];
let n = 18;
let baseAdj = new Uint8Array(n * n);
let rng = seedRng((Date.now() ^ 0xa0b1c2d3) >>> 0);

function makeNodes(count) {
  n = count;
  nodes = Array.from({ length: n }, (_, i) => ({
    id: i,
    x: (0.15 + 0.7 * rng()) * W,
    y: (0.15 + 0.7 * rng()) * H,
    vx: (rng() - 0.5) * 30,
    vy: (rng() - 0.5) * 30,
  }));
  baseAdj = new Uint8Array(n * n);
  computedPairs = new Uint16Array();
  recompute();
}

function randomizeEdges(density) {
  baseAdj.fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      if (rng() < density) baseAdj[i * n + j] = 1;
    }
  }
  recompute();
}

function clearEdges() {
  baseAdj.fill(0);
  recompute();
}

function toggleEdge(i, j) {
  const idx = i * n + j;
  baseAdj[idx] = baseAdj[idx] ? 0 : 1;
  recompute();
}

function recompute() {
  const ticket = ++recomputeTicket;
  const baseCopy = baseAdj.buffer.slice(0);
  const opts = {
    reflexive: !!elReflexive.checked,
    symmetric: !!elSymmetric.checked,
    transitive: !!elTransitive.checked,
  };
  worker.postMessage({ n, baseBuffer: baseCopy, opts, ticket }, [baseCopy]);
}

function applyUiToState() {
  const state = {
    reflexive: !!elReflexive.checked,
    symmetric: !!elSymmetric.checked,
    transitive: !!elTransitive.checked,
    nodes: Number(elNodes.value),
    density: Number(elDensity.value),
    paused,
    soundEnabled,
  };
  saveState(state);
}

function applyStateToUi(state) {
  elReflexive.checked = !!state?.reflexive;
  elSymmetric.checked = !!state?.symmetric;
  elTransitive.checked = !!state?.transitive;
  if (typeof state?.nodes === "number") elNodes.value = String(clamp(state.nodes, 6, 36));
  if (typeof state?.density === "number") elDensity.value = String(clamp(state.density, 0, 0.5));
  setPaused(!!state?.paused);
  setSound(!!state?.soundEnabled);
}

function setSeedFromUi() {
  const density = Number(elDensity.value);
  randomizeEdges(density);
}

function eventToPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (W / rect.width),
    y: (e.clientY - rect.top) * (H / rect.height),
  };
}

function hitNode(p) {
  const r = nToRadius(n) * 1.25;
  let best = -1;
  let bd = r * r;
  for (let i = 0; i < n; i++) {
    const dx = nodes[i].x - p.x;
    const dy = nodes[i].y - p.y;
    const d2 = dx * dx + dy * dy;
    if (d2 <= bd) {
      bd = d2;
      best = i;
    }
  }
  return best;
}

let pointer = { x: 0, y: 0, active: false };
let drag = { from: -1, downX: 0, downY: 0, downT: 0, id: null };

canvas.addEventListener(
  "pointerdown",
  (e) => {
    pointer.active = true;
    pointer.id = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    const p = eventToPoint(e);
    pointer.x = p.x;
    pointer.y = p.y;

    initAudio();
    if (audio?.ac?.state === "suspended") audio.ac.resume().catch(() => {});

    const i = hitNode(p);
    drag.from = i;
    drag.downX = p.x;
    drag.downY = p.y;
    drag.downT = now();
    drag.id = e.pointerId;
  },
  { passive: true },
);

canvas.addEventListener(
  "pointermove",
  (e) => {
    if (!pointer.active) return;
    const p = eventToPoint(e);
    pointer.x = p.x;
    pointer.y = p.y;
  },
  { passive: true },
);

canvas.addEventListener(
  "pointerup",
  (e) => {
    const p = eventToPoint(e);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.active = false;

    if (drag.from >= 0) {
      const i = drag.from;
      const j = hitNode(p);
      const dx = p.x - drag.downX;
      const dy = p.y - drag.downY;
      const moved = Math.hypot(dx, dy);
      if (j >= 0 && j !== i && moved > nToRadius(n) * 0.35) {
        toggleEdge(i, j);
      } else {
        const k = nodes[i];
        k.vx += (rng() - 0.5) * 220 + dx * 6;
        k.vy += (rng() - 0.5) * 220 + dy * 6;
      }
    }

    drag.from = -1;
    drag.id = null;
    applyUiToState();
  },
  { passive: true },
);

function drawArrow(x1, y1, x2, y2, w, alpha, isBase) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const d = Math.hypot(dx, dy);
  if (d < 1e-3) return;

  const ux = dx / d;
  const uy = dy / d;
  const head = clamp(8 + w * 0.7, 8, 14);
  const inset = head + w * 0.6;

  const sx = x1 + ux * inset;
  const sy = y1 + uy * inset;
  const ex = x2 - ux * inset;
  const ey = y2 - uy * inset;

  ctx.globalAlpha = alpha;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(ex, ey);
  ctx.stroke();

  const hx = x2 - ux * inset;
  const hy = y2 - uy * inset;
  const px = -uy;
  const py = ux;
  const a = head * 0.65;

  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(hx - ux * head + px * a, hy - uy * head + py * a);
  ctx.lineTo(hx - ux * head - px * a, hy - uy * head - py * a);
  ctx.closePath();
  ctx.fillStyle = isBase ? "rgba(230,240,255,0.95)" : "rgba(180,210,255,0.65)";
  ctx.fill();
}

function drawLoop(x, y, r, alpha, isBase) {
  ctx.globalAlpha = alpha;
  ctx.lineWidth = clamp(r * 0.14, 1.2, 2.2);
  ctx.beginPath();
  const rr = r * 0.92;
  ctx.arc(x + r * 0.55, y - r * 0.55, rr, 0.2 * Math.PI, 1.85 * Math.PI);
  ctx.stroke();
  ctx.fillStyle = isBase ? "rgba(230,240,255,0.95)" : "rgba(180,210,255,0.65)";
  ctx.beginPath();
  ctx.arc(x + r * 1.32, y - r * 1.14, clamp(r * 0.18, 2, 5), 0, Math.PI * 2);
  ctx.fill();
}

function stepPhysics(dt) {
  const r = nToRadius(n);
  const cx = W * 0.52;
  const cy = H * 0.55;
  const repel = 5200 / Math.max(1, n);
  const centerPull = 0.4;
  const damp = Math.pow(0.0015, dt);

  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    let fx = (cx - a.x) * centerPull;
    let fy = (cy - a.y) * centerPull;
    for (let j = i + 1; j < n; j++) {
      const b = nodes[j];
      let dx = a.x - b.x;
      let dy = a.y - b.y;
      let d2 = dx * dx + dy * dy + 40;
      let f = repel / d2;
      fx += dx * f;
      fy += dy * f;
      b.vx -= dx * f * dt;
      b.vy -= dy * f * dt;
    }
    a.vx += fx * dt;
    a.vy += fy * dt;
  }

  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    a.vx *= damp;
    a.vy *= damp;
    a.x += a.vx * dt;
    a.y += a.vy * dt;

    const pad = r * 1.2;
    if (a.x < pad) {
      a.x = pad;
      a.vx *= -0.6;
    }
    if (a.x > W - pad) {
      a.x = W - pad;
      a.vx *= -0.6;
    }
    if (a.y < pad) {
      a.y = pad;
      a.vy *= -0.6;
    }
    if (a.y > H - pad) {
      a.y = H - pad;
      a.vy *= -0.6;
    }
  }
}

function draw() {
  const t = now() * 0.001;
  const r = nToRadius(n);

  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#070a12");
  g.addColorStop(1, "#060816");
  ctx.fillStyle = g;
  ctx.globalAlpha = 1;
  ctx.fillRect(0, 0, W, H);

  const halo = ctx.createRadialGradient(W * 0.6, H * 0.42, 0, W * 0.6, H * 0.42, Math.max(W, H) * 0.8);
  halo.addColorStop(0, "rgba(134,164,255,0.10)");
  halo.addColorStop(0.5, "rgba(108,241,215,0.04)");
  halo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const inferredStroke = "rgba(136, 175, 255, 0.18)";
  const baseStroke = "rgba(230, 240, 255, 0.34)";

  for (let k = 0; k < computedPairs.length; k += 2) {
    const i = computedPairs[k];
    const j = computedPairs[k + 1];
    const isBase = !!baseAdj[i * n + j];
    ctx.strokeStyle = isBase ? baseStroke : inferredStroke;
    if (i === j) {
      drawLoop(nodes[i].x, nodes[i].y, r, isBase ? 0.55 : 0.22, isBase);
    } else {
      drawArrow(nodes[i].x, nodes[i].y, nodes[j].x, nodes[j].y, isBase ? 1.8 : 1.2, isBase ? 0.7 : 0.22, isBase);
    }
  }

  if (drag.from >= 0) {
    const i = drag.from;
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 1.2;
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(nodes[i].x, nodes[i].y);
    ctx.lineTo(pointer.x, pointer.y);
    ctx.stroke();
  }

  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 0.7);
    const rr = r * (1 + 0.04 * pulse * (computedStrain * 2));
    ctx.globalAlpha = 1;

    const ng = ctx.createRadialGradient(a.x - rr * 0.25, a.y - rr * 0.25, 0, a.x, a.y, rr * 1.4);
    ng.addColorStop(0, "rgba(240,246,255,0.95)");
    ng.addColorStop(0.45, "rgba(140,168,255,0.62)");
    ng.addColorStop(1, "rgba(120,80,200,0.18)");
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.arc(a.x, a.y, rr, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(0,0,0,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(a.x, a.y, rr, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(10, 12, 18, 0.85)";
    ctx.font = `${Math.max(11, Math.round(rr * 0.9))}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i), a.x, a.y + 0.2);
  }

  ctx.restore();
}

let lastT = now();
function frame() {
  const t = now();
  const dt = clamp((t - lastT) / 1000, 0, 0.033);
  lastT = t;

  if (!paused) stepPhysics(dt);
  draw();

  if (audio && soundEnabled) {
    const speed =
      nodes.reduce((acc, a) => acc + Math.hypot(a.vx, a.vy), 0) / Math.max(1, nodes.length * 160);
    const s = clamp(computedStrain, 0, 1);
    const f = 110 + 680 * s + 40 * speed;
    audio.osc.frequency.setTargetAtTime(f, audio.ac.currentTime, 0.05);
    audio.filt.frequency.setTargetAtTime(550 + 1500 * (0.2 + 0.8 * (1 - s)), audio.ac.currentTime, 0.06);
    const g = 0.055 * (0.25 + 0.75 * speed) * (0.35 + 0.65 * s);
    audio.gain.gain.setTargetAtTime(g, audio.ac.currentTime, 0.08);
  } else if (audio) {
    audio.gain.gain.setTargetAtTime(0, audio.ac.currentTime, 0.12);
  }

  requestAnimationFrame(frame);
}

function wireUi() {
  const onAxiomChange = () => {
    recompute();
    applyUiToState();
  };
  elReflexive.addEventListener("change", onAxiomChange);
  elSymmetric.addEventListener("change", onAxiomChange);
  elTransitive.addEventListener("change", onAxiomChange);

  elNodes.addEventListener("input", () => {
    const next = Number(elNodes.value);
    makeNodes(next);
    setSeedFromUi();
    applyUiToState();
  });

  elDensity.addEventListener("input", () => {
    setSeedFromUi();
    applyUiToState();
  });

  elRandomize.addEventListener("click", () => {
    rng = seedRng(((Date.now() ^ (Math.random() * 1e9)) >>> 0) + (computedFullCount << 1));
    makeNodes(Number(elNodes.value));
    setSeedFromUi();
    applyUiToState();
  });

  elClear.addEventListener("click", () => {
    clearEdges();
    applyUiToState();
  });

  elPause.addEventListener("click", () => {
    setPaused(!paused);
    applyUiToState();
  });

  elSound.addEventListener("click", () => {
    setSound(!soundEnabled);
    applyUiToState();
  });

  window.addEventListener("keydown", (e) => {
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "BUTTON" || tag === "TEXTAREA") return;
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      setPaused(!paused);
      applyUiToState();
    } else if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      elRandomize.click();
    } else if (e.key === "c" || e.key === "C") {
      e.preventDefault();
      elClear.click();
    } else if (e.key === "s" || e.key === "S") {
      e.preventDefault();
      elSound.click();
    }
  });
}

function boot() {
  resize();
  const saved = loadState();
  applyStateToUi(saved);
  makeNodes(Number(elNodes.value));
  if (saved && typeof saved?.density === "number") {
    randomizeEdges(Number(elDensity.value));
  } else {
    randomizeEdges(Number(elDensity.value));
  }
  wireUi();
  updateMeter();
  requestAnimationFrame(frame);
}

boot();

