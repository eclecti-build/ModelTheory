const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
const axiomInput = /** @type {HTMLInputElement} */ ($("#axiomInput"));
const newModelBtn = /** @type {HTMLButtonElement} */ ($("#newModelBtn"));
const pauseBtn = /** @type {HTMLButtonElement} */ ($("#pauseBtn"));
const stepBtn = /** @type {HTMLButtonElement} */ ($("#stepBtn"));
const clearBtn = /** @type {HTMLButtonElement} */ ($("#clearBtn"));
const exportBtn = /** @type {HTMLButtonElement} */ ($("#exportBtn"));
const helpBtn = /** @type {HTMLButtonElement} */ ($("#helpBtn"));
const helpDialog = /** @type {HTMLDialogElement} */ ($("#help"));

const speed = /** @type {HTMLInputElement} */ ($("#speed"));
const density = /** @type {HTMLInputElement} */ ($("#density"));
const wrap = /** @type {HTMLInputElement} */ ($("#wrap"));
const trail = /** @type {HTMLInputElement} */ ($("#trail"));
const sound = /** @type {HTMLInputElement} */ ($("#sound"));

const ruleText = $("#ruleText");
const stabilityText = $("#stabilityText");
const entropyText = $("#entropyText");
const hudLine = $("#hudLine");

/** @type {Worker | null} */
let worker = null;

/** @type {{w:number,h:number,cellW:number,cellH:number} | null} */
let grid = null;

/** @type {ImageData | null} */
let img = null;

/** @type {Uint8ClampedArray | null} */
let imgData = null;

/** @type {HTMLCanvasElement | null} */
let offscreen = null;
/** @type {CanvasRenderingContext2D | null} */
let offctx = null;

/** @type {{alive:[number,number,number], glow:[number,number,number], dead:[number,number,number]}} */
let palette = { alive: [180, 210, 255], glow: [255, 92, 212], dead: [6, 8, 18] };

let running = true;
let lastFrameAt = performance.now();
let fps = 0;
let lastStats = { alive: 0, changed: 0, p: 0, entropy: 0, steps: 0 };
let axiom = axiomInput.value.trim();

let audio = /** @type {ReturnType<typeof createAudio> | null} */ (null);

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function () {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
  };
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = arr[i];
    arr[i] = arr[j];
    arr[j] = t;
  }
  return arr;
}

function hslToRgb(h, s, l) {
  const C = (1 - Math.abs(2 * l - 1)) * s;
  const Hp = (h / 60) % 6;
  const X = C * (1 - Math.abs((Hp % 2) - 1));
  let r1 = 0,
    g1 = 0,
    b1 = 0;
  if (0 <= Hp && Hp < 1) [r1, g1, b1] = [C, X, 0];
  else if (1 <= Hp && Hp < 2) [r1, g1, b1] = [X, C, 0];
  else if (2 <= Hp && Hp < 3) [r1, g1, b1] = [0, C, X];
  else if (3 <= Hp && Hp < 4) [r1, g1, b1] = [0, X, C];
  else if (4 <= Hp && Hp < 5) [r1, g1, b1] = [X, 0, C];
  else [r1, g1, b1] = [C, 0, X];
  const m = l - C / 2;
  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255),
  ];
}

function deriveRuleAndPalette(sentence) {
  const seedFn = xmur3(sentence || " ");
  const seed0 = seedFn();
  const seed1 = seedFn();
  const rng = mulberry32(seed0 ^ seed1);

  const counts = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8], rng);
  const bCount = 2 + Math.floor(rng() * 3);
  const sCount = 2 + Math.floor(rng() * 4);

  const birth = counts.slice(0, bCount).sort((a, b) => a - b);
  const survival = shuffle(counts.slice(bCount), rng).slice(0, sCount).sort((a, b) => a - b);

  const hue = Math.floor(rng() * 360);
  const hue2 = (hue + 145 + Math.floor(rng() * 50)) % 360;
  const alive = hslToRgb(hue, 0.78, 0.70);
  const glow = hslToRgb(hue2, 0.88, 0.62);
  const dead = hslToRgb((hue + 210) % 360, 0.35, 0.06);

  return {
    seed: seed0 ^ (seed1 << 1),
    birth,
    survival,
    palette: { alive, glow, dead },
  };
}

function chooseGridSize() {
  const r = canvas.getBoundingClientRect();
  const targetCell = r.width < 520 ? 4.2 : 4.8;
  let w = Math.round(r.width / targetCell);
  let h = Math.round(r.height / targetCell);
  w = clamp(w, 160, 360);
  h = clamp(h, 110, 240);

  const aspect = r.width / Math.max(1, r.height);
  const want = w / Math.max(1, h);
  if (want > aspect) w = Math.round(h * aspect);
  else h = Math.round(w / aspect);

  w = clamp(w, 140, 380);
  h = clamp(h, 90, 260);
  return { w, h };
}

function resizeCanvas() {
  const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  const r = canvas.getBoundingClientRect();
  const cw = Math.max(1, Math.floor(r.width * dpr));
  const ch = Math.max(1, Math.floor(r.height * dpr));
  if (canvas.width !== cw) canvas.width = cw;
  if (canvas.height !== ch) canvas.height = ch;
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
}

function ensureWorker() {
  if (worker) worker.terminate();
  worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });

  worker.addEventListener("message", (ev) => {
    const msg = ev.data;
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "frame") {
      if (!grid) return;
      lastStats = msg.stats || lastStats;
      drawFrame(msg.grid);
      updateStatsUI();
      tickAudio();
    }

    if (msg.type === "ready") {
      // no-op
    }
  });
}

function initSimulation({ reseed = true } = {}) {
  resizeCanvas();
  ensureWorker();
  const { w, h } = chooseGridSize();
  grid = {
    w,
    h,
    cellW: w,
    cellH: h,
  };

  img = new ImageData(w, h);
  imgData = img.data;
  offscreen = document.createElement("canvas");
  offscreen.width = w;
  offscreen.height = h;
  offctx = offscreen.getContext("2d", { alpha: false, desynchronized: true });
  if (offctx) offctx.imageSmoothingEnabled = false;

  const derived = deriveRuleAndPalette(axiom);
  palette = derived.palette;
  ruleText.textContent = `B${derived.birth.join("")}/S${derived.survival.join("")}`;

  worker.postMessage({
    type: "init",
    w,
    h,
    seed: derived.seed,
    birth: derived.birth,
    survival: derived.survival,
    wrap: wrap.checked,
    trails: trail.checked,
  });

  worker.postMessage({
    type: "run",
    running,
    speed: Number(speed.value),
  });

  if (reseed) {
    worker.postMessage({
      type: "reseed",
      seed: derived.seed,
      density: Number(density.value),
    });
  }
}

function drawFrame(gridBytes) {
  if (!grid || !img || !imgData || !offscreen || !offctx) return;
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;

  const n = grid.w * grid.h;
  const alive = palette.alive;
  const glow = palette.glow;
  const dead = palette.dead;
  const trailsOn = trail.checked;

  for (let i = 0; i < n; i++) {
    const v = gridBytes[i] | 0;
    const o = i * 4;
    if (v <= 0) {
      imgData[o + 0] = dead[0];
      imgData[o + 1] = dead[1];
      imgData[o + 2] = dead[2];
      imgData[o + 3] = 255;
      continue;
    }
    const t = trailsOn ? v / 255 : 1;
    const a = 0.45 + 0.55 * t;
    imgData[o + 0] = Math.round(alive[0] * a + glow[0] * (1 - a));
    imgData[o + 1] = Math.round(alive[1] * a + glow[1] * (1 - a));
    imgData[o + 2] = Math.round(alive[2] * a + glow[2] * (1 - a));
    imgData[o + 3] = 255;
  }

  offctx.putImageData(img, 0, 0);
  ctx.drawImage(offscreen, 0, 0, canvas.width, canvas.height);
}

function updateStatsUI() {
  if (!grid) return;
  const n = grid.w * grid.h;
  const stability = 100 * (1 - (lastStats.changed || 0) / Math.max(1, n));
  stabilityText.textContent = `${clamp(stability, 0, 100).toFixed(0)}%`;
  entropyText.textContent = (lastStats.entropy || 0).toFixed(2);

  const now = performance.now();
  const dt = now - lastFrameAt;
  lastFrameAt = now;
  fps = fps * 0.85 + (1000 / Math.max(16, dt)) * 0.15;

  const alivePct = (100 * (lastStats.alive || 0)) / Math.max(1, n);
  hudLine.textContent =
    `grid ${grid.w}×${grid.h}\n` +
    `alive ${alivePct.toFixed(1)}%\n` +
    `fps ${fps.toFixed(0)}\n` +
    `steps ${lastStats.steps || 0}`;
}

function getCellFromEvent(ev) {
  if (!grid) return null;
  const r = canvas.getBoundingClientRect();
  const x = clamp((ev.clientX - r.left) / Math.max(1, r.width), 0, 0.999999);
  const y = clamp((ev.clientY - r.top) / Math.max(1, r.height), 0, 0.999999);
  const cx = Math.floor(x * grid.w);
  const cy = Math.floor(y * grid.h);
  return { cx, cy };
}

let painting = false;
let paintMode = "add";
let paintRadius = 2;

function paintAt(ev, kind) {
  if (!worker) return;
  const c = getCellFromEvent(ev);
  if (!c) return;
  const erase = ev.shiftKey || kind === "erase";
  const value = erase ? 0 : 255;
  const mode = erase ? "set" : "add";
  worker.postMessage({
    type: "paint",
    x: c.cx,
    y: c.cy,
    r: paintRadius,
    value,
    mode,
  });
}

canvas.addEventListener("pointerdown", (ev) => {
  canvas.setPointerCapture(ev.pointerId);
  painting = true;
  paintMode = ev.shiftKey ? "erase" : "add";
  paintAt(ev, paintMode);
  if (sound.checked) ensureAudioUnlocked();
});
canvas.addEventListener("pointermove", (ev) => {
  if (!painting) return;
  paintAt(ev, paintMode);
});
canvas.addEventListener("pointerup", (ev) => {
  painting = false;
  try {
    canvas.releasePointerCapture(ev.pointerId);
  } catch {
    // ignore
  }
});
canvas.addEventListener("pointercancel", () => {
  painting = false;
});

canvas.addEventListener("click", (ev) => {
  if (!worker) return;
  const c = getCellFromEvent(ev);
  if (!c) return;
  worker.postMessage({ type: "spark", x: c.cx, y: c.cy, strength: 1.0 });
});

newModelBtn.addEventListener("click", () => {
  if (!worker) return;
  const derived = deriveRuleAndPalette(axiom);
  palette = derived.palette;
  ruleText.textContent = `B${derived.birth.join("")}/S${derived.survival.join("")}`;
  worker.postMessage({
    type: "setRule",
    seed: derived.seed,
    birth: derived.birth,
    survival: derived.survival,
    wrap: wrap.checked,
    trails: trail.checked,
  });
  worker.postMessage({ type: "reseed", seed: derived.seed, density: Number(density.value) });
});

pauseBtn.addEventListener("click", () => {
  running = !running;
  pauseBtn.setAttribute("aria-pressed", running ? "false" : "true");
  pauseBtn.textContent = running ? "Pause" : "Resume";
  worker?.postMessage({ type: "run", running, speed: Number(speed.value) });
});

stepBtn.addEventListener("click", () => {
  if (!worker) return;
  worker.postMessage({ type: "step" });
});

clearBtn.addEventListener("click", () => {
  if (!worker) return;
  worker.postMessage({ type: "clear" });
});

exportBtn.addEventListener("click", () => {
  try {
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = "axiom-drift.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    // ignore
  }
});

helpBtn.addEventListener("click", () => {
  if (typeof helpDialog.showModal === "function") helpDialog.showModal();
  else helpDialog.setAttribute("open", "true");
});

axiomInput.addEventListener("input", () => {
  axiom = axiomInput.value.trim();
  const derived = deriveRuleAndPalette(axiom);
  palette = derived.palette;
  ruleText.textContent = `B${derived.birth.join("")}/S${derived.survival.join("")}`;
  worker?.postMessage({
    type: "setRule",
    seed: derived.seed,
    birth: derived.birth,
    survival: derived.survival,
    wrap: wrap.checked,
    trails: trail.checked,
  });
});

speed.addEventListener("input", () => {
  worker?.postMessage({ type: "run", running, speed: Number(speed.value) });
});
density.addEventListener("input", () => {
  // no-op until reseed
});
wrap.addEventListener("change", () => {
  worker?.postMessage({ type: "config", wrap: wrap.checked });
});
trail.addEventListener("change", () => {
  worker?.postMessage({ type: "config", trails: trail.checked });
});

window.addEventListener("resize", () => {
  initSimulation({ reseed: false });
});

function createAudio() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  const ctx = new AudioCtx();
  const master = ctx.createGain();
  master.gain.value = 0.00001;
  master.connect(ctx.destination);

  const osc = ctx.createOscillator();
  osc.type = "sine";
  const gain = ctx.createGain();
  gain.gain.value = 0.0;
  osc.connect(gain);
  gain.connect(master);
  osc.start();

  return { ctx, master, osc, gain, unlocked: false };
}

function ensureAudioUnlocked() {
  if (!sound.checked) return;
  if (!audio) audio = createAudio();
  if (!audio) return;
  if (audio.ctx.state === "suspended") {
    audio.ctx.resume().catch(() => {});
  }
  audio.unlocked = true;
}

function tickAudio() {
  if (!sound.checked) return;
  if (!audio) return;
  if (!audio.unlocked) return;
  if (audio.ctx.state !== "running") return;

  const p = clamp(lastStats.p || 0, 0, 1);
  const e = clamp(lastStats.entropy || 0, 0, 1);
  const f = 90 + 520 * e + 130 * Math.sin((performance.now() / 900) * (0.5 + p));
  const g = 0.0015 * (0.15 + 0.85 * p);

  audio.osc.frequency.setTargetAtTime(f, audio.ctx.currentTime, 0.02);
  audio.gain.gain.setTargetAtTime(g, audio.ctx.currentTime, 0.03);
  audio.master.gain.setTargetAtTime(0.25, audio.ctx.currentTime, 0.08);
}

sound.addEventListener("change", () => {
  if (sound.checked) {
    if (!audio) audio = createAudio();
  } else if (audio) {
    try {
      audio.gain.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.04);
    } catch {
      // ignore
    }
  }
});

initSimulation({ reseed: true });
