const $ = (sel) => document.querySelector(sel);

const canvas = $("#c");
const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
const bufCanvas = document.createElement("canvas");
const bufCtx = bufCanvas.getContext("2d", { alpha: false });

const ui = {
  helpBtn: $("#helpBtn"),
  help: $("#help"),
  k: $("#k"),
  kOut: $("#kOut"),
  temp: $("#temp"),
  tempOut: $("#tempOut"),
  speed: $("#speed"),
  speedOut: $("#speedOut"),
  sound: $("#sound"),
  clearBtn: $("#clearBtn"),
  shuffleBtn: $("#shuffleBtn"),
  pauseBtn: $("#pauseBtn"),
  stats: $("#stats"),
};

const SETTINGS_KEY = "2fj-rdg.settings.v1";

function clamp01(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return x;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hslToRgb(h, s, l) {
  // h in [0,360)
  h = ((h % 360) + 360) % 360;
  s = clamp01(s);
  l = clamp01(l);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = h / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r1 = 0,
    g1 = 0,
    b1 = 0;
  if (hp >= 0 && hp < 1) [r1, g1, b1] = [c, x, 0];
  else if (hp < 2) [r1, g1, b1] = [x, c, 0];
  else if (hp < 3) [r1, g1, b1] = [0, c, x];
  else if (hp < 4) [r1, g1, b1] = [0, x, c];
  else if (hp < 5) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  const m = l - c / 2;
  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255),
  ];
}

function makePalette(k) {
  const pal = new Array(k);
  const base = 200;
  for (let i = 0; i < k; i++) {
    const t = k <= 1 ? 0 : i / k;
    const hue = (base + t * 320) % 360;
    const sat = 0.75;
    const light = 0.52;
    pal[i] = hslToRgb(hue, sat, light);
  }
  return pal;
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || typeof s !== "object") return null;
    return s;
  } catch {
    return null;
  }
}

function saveSettings(s) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

const state = {
  w: 0,
  h: 0,
  k: 6,
  temp: 0.18,
  speed: 1,
  paused: false,
  palette: makePalette(6),
  grid: new Uint8Array(0),
  locked: new Uint8Array(0),
  cellVisual: 6,
  lastMetrics: { acceptRate: 0, entropy: 0, mismatch: 0 },
  paintValue: 0,
  soundWanted: false,
};

function applySettingsToUI() {
  ui.k.value = String(state.k);
  ui.temp.value = String(state.temp);
  ui.speed.value = String(state.speed);
  ui.pauseBtn.setAttribute("aria-pressed", state.paused ? "true" : "false");
  ui.pauseBtn.textContent = state.paused ? "Resume" : "Pause";
  ui.sound.checked = !!state.soundWanted;
}

function syncOutputs() {
  ui.kOut.textContent = String(state.k);
  ui.tempOut.textContent = state.temp.toFixed(2);
  ui.speedOut.textContent = state.speed.toFixed(2);
}

function pickPaintValue() {
  // Skew toward values that are visible in the palette.
  state.paintValue = Math.floor(Math.random() * state.k) | 0;
}

function computeLayout() {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.floor(rect.width));
  const height = Math.max(1, Math.floor(rect.height));
  const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);

  // Visual cell size in CSS pixels. Smaller screens get smaller cells.
  const minDim = Math.min(width, height);
  state.cellVisual = Math.max(4, Math.min(10, Math.round(minDim / 120)));

  const gw = Math.max(30, Math.min(280, Math.floor(width / state.cellVisual)));
  const gh = Math.max(30, Math.min(220, Math.floor(height / state.cellVisual)));

  return { width, height, dpr, gw, gh };
}

function draw() {
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;

  // Background
  ctx.fillStyle = "#070814";
  ctx.fillRect(0, 0, W, H);

  if (!state.w || !state.h || state.grid.length !== state.w * state.h) return;

  // ImageData sized to grid, then scaled to the visible canvas.
  if (bufCanvas.width !== state.w || bufCanvas.height !== state.h) {
    bufCanvas.width = state.w;
    bufCanvas.height = state.h;
  }
  const img = bufCtx.createImageData(state.w, state.h);
  const data = img.data;
  const pal = state.palette;
  const g = state.grid;
  const lock = state.locked;

  for (let i = 0; i < g.length; i++) {
    const v = g[i] % state.k;
    const c = pal[v] || [220, 220, 255];
    const t = lock[i] ? 0.28 : 0.0;
    const r = Math.round(lerp(c[0], 255, t));
    const gg = Math.round(lerp(c[1], 255, t));
    const b = Math.round(lerp(c[2], 255, t));
    const o = i * 4;
    data[o + 0] = r;
    data[o + 1] = gg;
    data[o + 2] = b;
    data[o + 3] = 255;
  }

  bufCtx.putImageData(img, 0, 0);
  ctx.drawImage(bufCanvas, 0, 0, W, H);

  // Draw subtle vignette
  const grd = ctx.createRadialGradient(W * 0.2, H * 0.2, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
  grd.addColorStop(0, "rgba(0,0,0,0)");
  grd.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, H);
}

function countLocked() {
  let n = 0;
  const a = state.locked;
  for (let i = 0; i < a.length; i++) if (a[i]) n++;
  return n;
}

function updateStats() {
  const m = state.lastMetrics || { acceptRate: 0, entropy: 0, mismatch: 0 };
  const lockedN = countLocked();
  const cellCount = state.w * state.h;
  const msg =
    `Grid ${state.w}x${state.h}. ` +
    `Locked ${lockedN}/${cellCount}. ` +
    `Entropy ${m.entropy.toFixed(2)}. ` +
    `Mismatch ${m.mismatch.toFixed(2)}. ` +
    `Accept ${m.acceptRate.toFixed(2)}. ` +
    `Brush ${state.paintValue + 1}/${state.k}.`;
  ui.stats.textContent = msg;
}

class AudioBed {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.filter = null;
    this.osc = [];
    this.gain = [];
    this.running = false;
  }

  async start() {
    if (this.running) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC({ latencyHint: "interactive" });
    await ctx.resume().catch(() => {});
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);
    this.master = master;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1200;
    filter.Q.value = 0.7;
    filter.connect(master);
    this.filter = filter;

    const ratios = [1, 5 / 4, 3 / 2, 2];
    for (let i = 0; i < ratios.length; i++) {
      const o = ctx.createOscillator();
      o.type = i === 0 ? "sine" : "triangle";
      const g = ctx.createGain();
      g.gain.value = 0.0;
      o.connect(g);
      g.connect(filter);
      o.start();
      this.osc.push(o);
      this.gain.push(g);
    }
    this.running = true;
  }

  setTarget({ entropy, mismatch, acceptRate }) {
    if (!this.running || !this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const e = clamp01(entropy);
    const mm = clamp01(mismatch);
    const ar = clamp01(acceptRate);

    const base = 90 + e * 260 + (1 - mm) * 40;
    const spread = 1 + mm * 0.03;
    const ratios = [1, 5 / 4, 3 / 2, 2];

    for (let i = 0; i < this.osc.length; i++) {
      const o = this.osc[i];
      const f = base * ratios[i] * spread;
      o.frequency.setTargetAtTime(f, now, 0.08);
    }

    const loud = 0.015 + ar * 0.06;
    const shimmer = 0.6 + e * 0.6;
    const targetMaster = state.soundWanted ? loud : 0.0001;
    this.master.gain.setTargetAtTime(targetMaster, now, 0.12);

    const cutoff = 500 + (1 - mm) * 2200 + e * 500;
    this.filter.frequency.setTargetAtTime(cutoff, now, 0.1);

    for (let i = 0; i < this.gain.length; i++) {
      const g = this.gain[i];
      const wt = (i === 0 ? 1 : 0.75 / (i + 0.2)) * shimmer;
      g.gain.setTargetAtTime(targetMaster * wt, now, 0.1);
    }
  }
}

const audio = new AudioBed();

let worker = null;
let workerOk = false;

class RNG {
  constructor(seed = 0x12345678) {
    this.s = seed >>> 0;
  }
  nextU32() {
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x >>> 0;
    return this.s;
  }
  next01() {
    return this.nextU32() / 0xffffffff;
  }
  nextInt(n) {
    return (this.nextU32() % n) | 0;
  }
}

const fallback = {
  on: false,
  rng: new RNG(((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0) || 1),
  interval: null,
  lastMetricsAt: 0,
};

function fIdx(x, y, w) {
  return y * w + x;
}

function fEnergyAt(x, y, v) {
  const w = state.w;
  const h = state.h;
  const g = state.grid;
  const xm = x === 0 ? w - 1 : x - 1;
  const xp = x === w - 1 ? 0 : x + 1;
  const ym = y === 0 ? h - 1 : y - 1;
  const yp = y === h - 1 ? 0 : y + 1;
  let e = 0;
  if (g[fIdx(xm, y, w)] !== v) e++;
  if (g[fIdx(xp, y, w)] !== v) e++;
  if (g[fIdx(x, ym, w)] !== v) e++;
  if (g[fIdx(x, yp, w)] !== v) e++;
  return e;
}

function fMismatchRate() {
  const w = state.w;
  const h = state.h;
  const g = state.grid;
  const n = g.length;
  if (!n) return 0;
  let mism = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = g[fIdx(x, y, w)];
      const r = g[fIdx(x === w - 1 ? 0 : x + 1, y, w)];
      const d = g[fIdx(x, y === h - 1 ? 0 : y + 1, w)];
      if (r !== v) mism++;
      if (d !== v) mism++;
    }
  }
  return mism / (2 * n);
}

function fEntropy() {
  const g = state.grid;
  const k = state.k;
  const n = g.length;
  if (!n || k <= 1) return 0;
  const counts = new Uint32Array(k);
  for (let i = 0; i < n; i++) counts[g[i] % k]++;
  let H = 0;
  for (let i = 0; i < k; i++) {
    const c = counts[i];
    if (!c) continue;
    const p = c / n;
    H -= p * Math.log(p);
  }
  const Hmax = Math.log(k);
  return Hmax > 0 ? H / Hmax : 0;
}

function fMapNearest(oldArr, oldW, oldH, newW, newH) {
  const out = new Uint8Array(newW * newH);
  for (let y = 0; y < newH; y++) {
    const oy = Math.min(oldH - 1, Math.floor((y / Math.max(1, newH - 1)) * (oldH - 1)));
    for (let x = 0; x < newW; x++) {
      const ox = Math.min(oldW - 1, Math.floor((x / Math.max(1, newW - 1)) * (oldW - 1)));
      out[fIdx(x, y, newW)] = oldArr[fIdx(ox, oy, oldW)];
    }
  }
  return out;
}

function fInit(w, h) {
  state.w = Math.max(1, w | 0);
  state.h = Math.max(1, h | 0);
  state.grid = new Uint8Array(state.w * state.h);
  state.locked = new Uint8Array(state.w * state.h);
  for (let i = 0; i < state.grid.length; i++) state.grid[i] = fallback.rng.nextInt(state.k);
  state.locked.fill(0);
  state.lastMetrics = { acceptRate: 0, entropy: 0, mismatch: 0 };
}

function fResize(newW, newH) {
  const oldW = state.w;
  const oldH = state.h;
  const oldG = state.grid;
  const oldL = state.locked;
  const w = Math.max(1, newW | 0);
  const h = Math.max(1, newH | 0);
  state.grid = fMapNearest(oldG, oldW, oldH, w, h);
  state.locked = fMapNearest(oldL, oldW, oldH, w, h);
  for (let i = 0; i < state.locked.length; i++) state.locked[i] = state.locked[i] ? 1 : 0;
  state.w = w;
  state.h = h;
}

function fShuffleUnlocked() {
  for (let i = 0; i < state.grid.length; i++) {
    if (state.locked[i]) continue;
    state.grid[i] = fallback.rng.nextInt(state.k);
  }
}

function fClear() {
  state.locked.fill(0);
  fShuffleUnlocked();
}

function fPaint(cells, value, lock) {
  const v = ((value | 0) % state.k + state.k) % state.k;
  const lv = lock ? 1 : 0;
  for (let i = 0; i < cells.length; i++) {
    const p = cells[i] | 0;
    if (p < 0 || p >= state.grid.length) continue;
    if (lv) {
      state.grid[p] = v;
      state.locked[p] = 1;
    } else {
      state.locked[p] = 0;
    }
  }
}

function fOpsPerTick() {
  const base = Math.max(1200, Math.min(18000, (state.grid.length * 0.65) | 0));
  const t = clamp01(state.speed / 3);
  return Math.max(200, Math.floor(base * t + base * 0.25));
}

function fStepOnce(ops) {
  if (state.paused || !state.grid.length) return { tries: 0, accepts: 0 };
  const tries = ops | 0;
  if (tries <= 0) return { tries: 0, accepts: 0 };
  const k = state.k;
  const invTemp = state.temp > 0 ? 1 / state.temp : Infinity;
  let accepts = 0;
  for (let t = 0; t < tries; t++) {
    const p = fallback.rng.nextInt(state.grid.length);
    if (state.locked[p]) continue;
    const x = p % state.w;
    const y = (p / state.w) | 0;
    const cur = state.grid[p];
    let prop = fallback.rng.nextInt(k);
    if (k > 1 && prop === cur) prop = (prop + 1 + fallback.rng.nextInt(k - 1)) % k;

    const e0 = fEnergyAt(x, y, cur);
    const e1 = fEnergyAt(x, y, prop);
    const d = e1 - e0;
    if (d <= 0) {
      state.grid[p] = prop;
      accepts++;
      continue;
    }
    if (!isFinite(invTemp)) continue;
    if (fallback.rng.next01() < Math.exp(-d * invTemp)) {
      state.grid[p] = prop;
      accepts++;
    }
  }
  return { tries, accepts };
}

function fMaybeUpdateMetrics(nowMs) {
  if (nowMs - fallback.lastMetricsAt < 350) return;
  fallback.lastMetricsAt = nowMs;
  state.lastMetrics = {
    acceptRate: state.lastMetrics.acceptRate,
    entropy: fEntropy(),
    mismatch: fMismatchRate(),
  };
}

function fTick() {
  const ops = fOpsPerTick();
  const { tries, accepts } = fStepOnce(ops);
  if (tries > 0) {
    const rate = accepts / tries;
    state.lastMetrics.acceptRate = state.lastMetrics.acceptRate * 0.88 + rate * 0.12;
  }
  fMaybeUpdateMetrics(Date.now());
  updateStats();
  audio.setTarget(state.lastMetrics);
}

function fallbackStart(w, h) {
  fallback.on = true;
  if (fallback.interval) clearInterval(fallback.interval);
  fallback.lastMetricsAt = 0;
  fallback.interval = setInterval(() => fTick(), 45);
}

function fallbackHandle(msg) {
  if (!fallback.on) return;
  switch (msg.type) {
    case "init":
      state.k = Math.max(2, msg.k | 0);
      state.temp = typeof msg.temp === "number" ? clamp01(msg.temp) : state.temp;
      state.speed = typeof msg.speed === "number" ? Math.max(0.05, Math.min(8, msg.speed)) : state.speed;
      state.paused = !!msg.paused;
      state.palette = makePalette(state.k);
      fInit(msg.w | 0, msg.h | 0);
      updateStats();
      break;
    case "resize":
      fResize(msg.w | 0, msg.h | 0);
      updateStats();
      break;
    case "params":
      if (typeof msg.k === "number") state.k = Math.max(2, msg.k | 0);
      if (typeof msg.temp === "number") state.temp = clamp01(msg.temp);
      if (typeof msg.speed === "number") state.speed = Math.max(0.05, Math.min(8, msg.speed));
      if (typeof msg.paused === "boolean") state.paused = msg.paused;
      for (let i = 0; i < state.grid.length; i++) state.grid[i] = state.grid[i] % state.k;
      state.palette = makePalette(state.k);
      updateStats();
      break;
    case "shuffle":
      fShuffleUnlocked();
      updateStats();
      break;
    case "clear":
      fClear();
      updateStats();
      break;
    case "paint":
      if (msg.cells && typeof msg.cells.length === "number") {
        fPaint(msg.cells, msg.value | 0, !!msg.lock);
      }
      break;
    case "poke":
      fMaybeUpdateMetrics(Date.now());
      updateStats();
      audio.setTarget(state.lastMetrics);
      break;
    default:
      break;
  }
}

function send(msg) {
  if (workerOk && worker) worker.postMessage(msg);
  else fallbackHandle(msg);
}

function initWorker(gw, gh) {
  try {
    worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    workerOk = true;
  } catch {
    worker = null;
    workerOk = false;
    fallbackStart(gw, gh);
    send({ type: "init", w: gw, h: gh, k: state.k, temp: state.temp, speed: state.speed, paused: state.paused });
    return false;
  }

  worker.onmessage = (ev) => {
    const msg = ev.data || {};
    if (msg.type !== "state") return;
    state.w = msg.w | 0;
    state.h = msg.h | 0;
    state.k = msg.k | 0;
    state.temp = typeof msg.temp === "number" ? msg.temp : state.temp;
    state.speed = typeof msg.speed === "number" ? msg.speed : state.speed;
    state.paused = !!msg.paused;
    state.palette = makePalette(state.k);

    // Rehydrate transferred buffers
    if (msg.grid) state.grid = new Uint8Array(msg.grid);
    if (msg.locked) state.locked = new Uint8Array(msg.locked);
    if (msg.metrics) state.lastMetrics = msg.metrics;

    updateStats();
    audio.setTarget(state.lastMetrics);
  };

  send({ type: "init", w: gw, h: gh, k: state.k, temp: state.temp, speed: state.speed, paused: state.paused });
  return true;
}

function setParamsFromUI() {
  state.k = Math.max(2, parseInt(ui.k.value, 10) || 6);
  state.temp = clamp01(parseFloat(ui.temp.value));
  state.speed = Math.max(0.05, Math.min(8, parseFloat(ui.speed.value) || 1));
  state.palette = makePalette(state.k);
  syncOutputs();
  saveSettings({ k: state.k, temp: state.temp, speed: state.speed, soundWanted: state.soundWanted });
  send({ type: "params", k: state.k, temp: state.temp, speed: state.speed, paused: state.paused });
}

function setPaused(p) {
  state.paused = !!p;
  ui.pauseBtn.setAttribute("aria-pressed", state.paused ? "true" : "false");
  ui.pauseBtn.textContent = state.paused ? "Resume" : "Pause";
  send({ type: "params", paused: state.paused });
}

function toggleHelp() {
  const isOpen = !ui.help.hasAttribute("hidden");
  if (isOpen) {
    ui.help.setAttribute("hidden", "");
    ui.helpBtn.setAttribute("aria-expanded", "false");
  } else {
    ui.help.removeAttribute("hidden");
    ui.helpBtn.setAttribute("aria-expanded", "true");
  }
}

function lineCells(ax, ay, bx, by) {
  // Bresenham in grid coordinates
  const cells = [];
  let x0 = ax | 0;
  let y0 = ay | 0;
  const x1 = bx | 0;
  const y1 = by | 0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  for (;;) {
    if (x0 >= 0 && x0 < state.w && y0 >= 0 && y0 < state.h) cells.push(y0 * state.w + x0);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
  return cells;
}

function pointerToCell(e) {
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width;
  const y = (e.clientY - rect.top) / rect.height;
  const gx = Math.floor(x * state.w);
  const gy = Math.floor(y * state.h);
  return { gx, gy };
}

let drawing = false;
let lastCell = null;
let eraseMode = false;

function onPointerDown(e) {
  canvas.setPointerCapture(e.pointerId);
  drawing = true;
  eraseMode = e.shiftKey || e.button === 2;
  pickPaintValue();
  lastCell = pointerToCell(e);
  paintFromTo(lastCell, lastCell);
  maybeStartAudio();
}

function onPointerMove(e) {
  if (!drawing) return;
  const cur = pointerToCell(e);
  if (!lastCell) lastCell = cur;
  paintFromTo(lastCell, cur);
  lastCell = cur;
}

function onPointerUp(e) {
  drawing = false;
  lastCell = null;
}

function paintFromTo(a, b) {
  if (!state.w || !state.h) return;
  const cells = lineCells(a.gx, a.gy, b.gx, b.gy);
  if (!cells.length) return;
  send({ type: "paint", cells, value: state.paintValue, lock: !eraseMode });
}

function maybeStartAudio() {
  if (!state.soundWanted) return;
  audio.start().then(() => {
    audio.setTarget(state.lastMetrics);
  });
}

function hookUI() {
  ui.helpBtn.addEventListener("click", () => toggleHelp());
  ui.k.addEventListener("input", () => {
    state.k = Math.max(2, parseInt(ui.k.value, 10) || 6);
    state.palette = makePalette(state.k);
    syncOutputs();
  });
  ui.k.addEventListener("change", () => setParamsFromUI());
  ui.temp.addEventListener("input", () => {
    state.temp = clamp01(parseFloat(ui.temp.value));
    syncOutputs();
  });
  ui.temp.addEventListener("change", () => setParamsFromUI());
  ui.speed.addEventListener("input", () => {
    state.speed = Math.max(0.05, Math.min(8, parseFloat(ui.speed.value) || 1));
    syncOutputs();
  });
  ui.speed.addEventListener("change", () => setParamsFromUI());

  ui.sound.addEventListener("change", () => {
    state.soundWanted = !!ui.sound.checked;
    saveSettings({ k: state.k, temp: state.temp, speed: state.speed, soundWanted: state.soundWanted });
    maybeStartAudio();
  });

  ui.clearBtn.addEventListener("click", () => {
    send({ type: "clear" });
    send({ type: "poke" });
    maybeStartAudio();
  });
  ui.shuffleBtn.addEventListener("click", () => {
    send({ type: "shuffle" });
    send({ type: "poke" });
    maybeStartAudio();
  });
  ui.pauseBtn.addEventListener("click", () => {
    setPaused(!state.paused);
    maybeStartAudio();
  });
}

function animationLoop() {
  draw();
  requestAnimationFrame(animationLoop);
}

function boot() {
  const s = loadSettings();
  if (s) {
    if (typeof s.k === "number") state.k = Math.max(2, s.k | 0);
    if (typeof s.temp === "number") state.temp = clamp01(s.temp);
    if (typeof s.speed === "number") state.speed = Math.max(0.05, Math.min(8, s.speed));
    state.soundWanted = !!s.soundWanted;
  }
  state.palette = makePalette(state.k);

  hookUI();
  applySettingsToUI();
  syncOutputs();

  // Prevent context menu so right click can act like erase.
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);

  const { gw, gh } = computeLayout();
  initWorker(gw, gh);
  pickPaintValue();
  updateStats();

  const ro = new ResizeObserver(() => {
    const { gw: nw, gh: nh } = computeLayout();
    send({ type: "resize", w: nw, h: nh });
  });
  ro.observe(canvas);

  requestAnimationFrame(animationLoop);
}

boot();

