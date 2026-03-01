const $ = (sel) => document.querySelector(sel);

const canvas = $("#c");
const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });

const btnPause = $("#btnPause");
const btnSound = $("#btnSound");
const btnHelp = $("#btnHelp");
const btnCloseHelp = $("#btnCloseHelp");
const btnReset = $("#btnReset");
const help = $("#help");
const hintEl = $("#hint");

const nameInput = $("#name");
const densityInput = $("#density");
const heatInput = $("#heat");
const memoryInput = $("#memory");

const STORAGE_KEY = "mt_5pq_puv_v1";

function clamp(x, a, b) {
  return x < a ? a : x > b ? b : x;
}

function now() {
  return performance.now();
}

function loadSettings() {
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

function saveSettings(s) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

function seedFromText(text) {
  // Deterministic, simple 32-bit hash.
  let h = 2166136261;
  const str = String(text || "");
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function chooseDefaults() {
  return {
    name: "a small theory",
    density: 0.62,
    heat: 0.46,
    memory: 0.68,
    paused: false,
    sound: false,
    radius: 0.35,
  };
}

const defaults = chooseDefaults();
const settings = { ...defaults, ...(loadSettings() || {}) };

nameInput.value = settings.name;
densityInput.value = String(clamp(settings.density ?? defaults.density, 0, 1));
heatInput.value = String(clamp(settings.heat ?? defaults.heat, 0, 1));
memoryInput.value = String(clamp(settings.memory ?? defaults.memory, 0, 1));

btnPause.setAttribute("aria-pressed", settings.paused ? "true" : "false");
btnSound.setAttribute("aria-pressed", settings.sound ? "true" : "false");

let w2 = 1;
let h2 = 1;
let dpr = 1;

let pointer = {
  x: 0,
  y: 0,
  down: false,
  active: false,
};

let worker = null;
let inited = false;
let nParticles = 1600;
let framePos = null; // Float32Array
let frameCol = null; // Float32Array
let frameMotion = 0;

let paused = !!settings.paused;
let radius = clamp(settings.radius ?? defaults.radius, 0.08, 1.2);

function computeParticleCount(density01) {
  const area = Math.max(1, canvas.clientWidth * canvas.clientHeight);
  const base = Math.sqrt(area) * 10.5;
  const shaped = base * (0.25 + 1.1 * density01);
  return Math.round(clamp(shaped, 700, 5200));
}

function setCanvasSize() {
  const rect = canvas.getBoundingClientRect();
  dpr = Math.max(1, Math.min(2.25, window.devicePixelRatio || 1));
  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width === w && canvas.height === h) return;
  canvas.width = w;
  canvas.height = h;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(dpr, dpr);
  w2 = rect.width / 2;
  h2 = rect.height / 2;
  if (worker) worker.postMessage({ type: "resize", w: w2, h: h2 });
}

function worldFromClient(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  const x = clientX - r.left - r.width / 2;
  const y = clientY - r.top - r.height / 2;
  return { x, y };
}

function startWorker(forceReinit = false) {
  if (!worker) {
    worker = new Worker("./worker.js", { type: "module" });
    worker.onmessage = (e) => {
      const msg = e.data || {};
      if (msg.type === "inited") {
        inited = true;
        return;
      }
      if (msg.type === "frame") {
        framePos = new Float32Array(msg.posBuffer);
        frameCol = new Float32Array(msg.colBuffer);
        frameMotion = msg.motion || 0;
      }
    };
  }

  if (!inited || forceReinit) {
    inited = false;
    const density01 = parseFloat(densityInput.value);
    nParticles = computeParticleCount(density01);
    const seed = seedFromText(nameInput.value);
    worker.postMessage({ type: "init", n: nParticles, seed, w: w2, h: h2 });
  }
}

let densityReinitTimer = 0;
function queueDensityReinit() {
  if (densityReinitTimer) window.clearTimeout(densityReinitTimer);
  densityReinitTimer = window.setTimeout(() => {
    densityReinitTimer = 0;
    startWorker(true);
  }, 120);
}

function pushFullParams(extra = {}) {
  if (!worker) return;
  const p = {
    type: "params",
    density: parseFloat(densityInput.value),
    heat: parseFloat(heatInput.value),
    memory: parseFloat(memoryInput.value),
    radius,
    paused,
    pointerX: pointer.x,
    pointerY: pointer.y,
    pointerDown: pointer.down,
    name: nameInput.value,
    ...extra,
  };
  worker.postMessage(p);
}

function pushLiveParams(extra = {}) {
  if (!worker) return;
  worker.postMessage({
    type: "params",
    radius,
    paused,
    pointerX: pointer.x,
    pointerY: pointer.y,
    pointerDown: pointer.down,
    ...extra,
  });
}

function setHelp(open) {
  if (open) {
    help.hidden = false;
    btnHelp.setAttribute("aria-expanded", "true");
  } else {
    help.hidden = true;
    btnHelp.setAttribute("aria-expanded", "false");
  }
}

btnHelp.addEventListener("click", () => setHelp(help.hidden));
btnCloseHelp.addEventListener("click", () => setHelp(false));
help.addEventListener("click", (e) => {
  if (e.target === help) setHelp(false);
});

btnPause.addEventListener("click", () => {
  paused = !paused;
  btnPause.setAttribute("aria-pressed", paused ? "true" : "false");
  settings.paused = paused;
  saveSettings(settings);
  pushLiveParams();
});

btnReset.addEventListener("click", () => {
  const d = chooseDefaults();
  nameInput.value = d.name;
  densityInput.value = String(d.density);
  heatInput.value = String(d.heat);
  memoryInput.value = String(d.memory);
  radius = d.radius;
  paused = false;
  btnPause.setAttribute("aria-pressed", "false");
  settings.name = d.name;
  settings.density = d.density;
  settings.heat = d.heat;
  settings.memory = d.memory;
  settings.radius = d.radius;
  settings.paused = false;
  saveSettings(settings);
  startWorker(true);
  pushFullParams();
});

function onInputsChanged() {
  settings.name = nameInput.value;
  settings.density = parseFloat(densityInput.value);
  settings.heat = parseFloat(heatInput.value);
  settings.memory = parseFloat(memoryInput.value);
  settings.radius = radius;
  saveSettings(settings);
  pushFullParams();
}

nameInput.addEventListener("input", () => {
  onInputsChanged();
  // Subtle reinit after larger changes, keeps it feeling responsive.
  startWorker(false);
});

densityInput.addEventListener("input", () => {
  onInputsChanged();
  queueDensityReinit();
});
heatInput.addEventListener("input", onInputsChanged);
memoryInput.addEventListener("input", onInputsChanged);

canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointer.down = true;
  pointer.active = true;
  const p = worldFromClient(e.clientX, e.clientY);
  pointer.x = p.x;
  pointer.y = p.y;
  pushLiveParams();
});

canvas.addEventListener("pointermove", (e) => {
  if (!pointer.active) return;
  const p = worldFromClient(e.clientX, e.clientY);
  pointer.x = p.x;
  pointer.y = p.y;
  pushLiveParams();
});

canvas.addEventListener("pointerup", () => {
  pointer.down = false;
  pointer.active = false;
  pushLiveParams();
});

canvas.addEventListener("pointercancel", () => {
  pointer.down = false;
  pointer.active = false;
  pushLiveParams();
});

canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const delta = Math.sign(e.deltaY);
    radius = clamp(radius + delta * 0.05, 0.08, 1.2);
    settings.radius = radius;
    saveSettings(settings);
    pushLiveParams();
  },
  { passive: false }
);

let audio = null;
let userActivated = false;
let pendingSound = !!settings.sound;

function markActivated() {
  if (userActivated) return;
  userActivated = true;
  if (pendingSound) setSound(true);
}

window.addEventListener("pointerdown", markActivated, { once: true, capture: true });
window.addEventListener("keydown", markActivated, { once: true, capture: true });

function createAudio() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ac = new AudioCtx();

  const master = ac.createGain();
  master.gain.value = 0.0;
  master.connect(ac.destination);

  const osc = ac.createOscillator();
  osc.type = "sine";
  osc.frequency.value = 54;
  const oscGain = ac.createGain();
  oscGain.gain.value = 0.12;
  osc.connect(oscGain);

  const noiseBuf = ac.createBuffer(1, Math.max(1, ac.sampleRate * 2), ac.sampleRate);
  const data = noiseBuf.getChannelData(0);
  let n = 0x12345678;
  for (let i = 0; i < data.length; i++) {
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    const r = (n >>> 0) / 4294967296;
    data[i] = (r * 2 - 1) * 0.35;
  }
  const noise = ac.createBufferSource();
  noise.buffer = noiseBuf;
  noise.loop = true;

  const bp = ac.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 280;
  bp.Q.value = 0.9;

  const hp = ac.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 40;

  const noiseGain = ac.createGain();
  noiseGain.gain.value = 0.05;

  noise.connect(bp);
  bp.connect(noiseGain);
  noiseGain.connect(hp);

  const mix = ac.createGain();
  mix.gain.value = 0.95;
  oscGain.connect(mix);
  hp.connect(mix);
  mix.connect(master);

  osc.start();
  noise.start();

  return {
    ac,
    master,
    bp,
    osc,
    mix,
    target: 0,
    smooth: 0,
  };
}

function setSound(on) {
  settings.sound = !!on;
  btnSound.setAttribute("aria-pressed", on ? "true" : "false");
  saveSettings(settings);

  if (!on) {
    if (audio) {
      audio.target = 0;
    }
    pendingSound = false;
    if (hintEl) hintEl.textContent = "Drag to stir. Scroll to zoom the pull.";
    return;
  }

  pendingSound = false;
  if (!userActivated && hintEl) {
    hintEl.textContent = "Sound is armed. Click or tap once to start it.";
  }

  try {
    if (!audio) audio = createAudio();
    if (audio.ac.state === "suspended") audio.ac.resume();
    audio.target = 1;
  } catch {
    settings.sound = false;
    btnSound.setAttribute("aria-pressed", "false");
    saveSettings(settings);
  }
}

btnSound.addEventListener("click", () => {
  userActivated = true;
  setSound(!(settings.sound || false));
});

if (pendingSound && hintEl) {
  hintEl.textContent = "Sound is armed. Click or tap once to start it.";
}

function draw() {
  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Fade with a slightly colored veil.
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "rgba(7, 7, 12, 0.13)";
  ctx.fillRect(0, 0, cw, ch);

  if (framePos && frameCol) {
    ctx.translate(cw / 2, ch / 2);
    ctx.globalCompositeOperation = "lighter";

    const motion = clamp(frameMotion * 7.5, 0, 1);
    const dot = 0.9 + 1.6 * motion;
    const alpha = 0.18 + 0.24 * motion;
    const n = Math.min(nParticles, Math.floor(framePos.length / 2));

    // Points
    for (let i = 0; i < n; i++) {
      const x = framePos[i * 2];
      const y = framePos[i * 2 + 1];
      const r = frameCol[i * 3];
      const g = frameCol[i * 3 + 1];
      const b = frameCol[i * 3 + 2];
      ctx.fillStyle = `rgba(${Math.floor(r * 255)}, ${Math.floor(g * 255)}, ${Math.floor(
        b * 255
      )}, ${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, dot, 0, Math.PI * 2);
      ctx.fill();
    }

    // A thin halo around pointer
    if (pointer.active) {
      ctx.globalCompositeOperation = "screen";
      ctx.strokeStyle = "rgba(174, 179, 255, 0.22)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      const rr = Math.min(cw, ch) * radius;
      ctx.arc(pointer.x, pointer.y, rr, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  ctx.restore();
}

let lastT = now();
function loop() {
  setCanvasSize();
  startWorker(false);
  pushLiveParams();

  const t = now();
  const dt = Math.min(0.05, Math.max(0.001, (t - lastT) / 1000));
  lastT = t;

  if (worker) worker.postMessage({ type: "step", dt });
  draw();
  updateAudio();

  requestAnimationFrame(loop);
}

function updateAudio() {
  if (!audio) return;

  const heat = parseFloat(heatInput.value);
  const memory = parseFloat(memoryInput.value);
  const density = parseFloat(densityInput.value);

  const motion = clamp(frameMotion * (6.5 + 6 * heat), 0, 1);
  const target = (settings.sound ? 1 : 0) * (0.05 + 0.28 * motion);

  audio.smooth = audio.smooth * 0.92 + target * 0.08;
  const g = audio.smooth * audio.target;

  const ac = audio.ac;
  const t = ac.currentTime;
  audio.master.gain.setTargetAtTime(g, t, 0.04);

  const base = 140 + 220 * density;
  const wobble = 80 + 260 * (1 - memory);
  audio.bp.frequency.setTargetAtTime(base + wobble * motion, t, 0.05);

  const f0 = 42 + 38 * memory;
  audio.osc.frequency.setTargetAtTime(f0 + 40 * motion, t, 0.06);
}

function boot() {
  setCanvasSize();
  startWorker(true);
  pushFullParams();
  requestAnimationFrame(loop);
}

boot();

