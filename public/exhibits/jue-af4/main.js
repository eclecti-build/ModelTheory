const canvas = document.getElementById('scene');
const hud = document.getElementById('hud');
const hudToggle = document.getElementById('hud-toggle');
const statusLeft = document.getElementById('status-left');
const statusRight = document.getElementById('status-right');

/** @type {CanvasRenderingContext2D} */
const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });

const STORAGE_KEY = 'jue-af4:v1';
const state = loadState();

let dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
let viewW = 1;
let viewH = 1;

let simW = 220;
let simH = 124;
const simCanvas = document.createElement('canvas');
const simCtx = simCanvas.getContext('2d', { alpha: false });

let worker = null;
let usingWorker = false;
let lastPixels = null;
let lastLuma = 0.0;
let pointerDown = false;
let lastPointer = { x: 0.5, y: 0.5 };

const rules = makeRuleSets();
let ruleIndex = 0;
let ruleName = '';

let audio = makeAudio();

applyHudVisibility(state.hudHidden);
applyAudioMute(state.muted);

statusLeft.textContent = 'loading';

hudToggle.addEventListener('click', () => toggleHud());
window.addEventListener('keydown', (e) => onKey(e), { passive: true });

canvas.addEventListener('pointerdown', (e) => {
  pointerDown = true;
  canvas.setPointerCapture(e.pointerId);
  ensureAudioStarted();
  onPointer(e);
  splatAt(lastPointer.x, lastPointer.y, 1.0);
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointerDown) return;
  onPointer(e);
  splatAt(lastPointer.x, lastPointer.y, 0.7);
});
canvas.addEventListener('pointerup', (e) => {
  pointerDown = false;
  onPointer(e);
});
canvas.addEventListener('pointercancel', () => {
  pointerDown = false;
});

window.addEventListener('resize', () => {
  dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  resize();
  resetSim(true);
});

resize();
start();

function start() {
  pickNextRule(true);
  resetSim(true);
  requestAnimationFrame(drawLoop);
}

function resize() {
  const r = canvas.getBoundingClientRect();
  viewW = Math.max(1, Math.floor(r.width));
  viewH = Math.max(1, Math.floor(r.height));
  canvas.width = Math.floor(viewW * dpr);
  canvas.height = Math.floor(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const targetCells = clamp(Math.floor((viewW * viewH) / 230), 120, 320);
  const aspect = viewW / Math.max(1, viewH);
  simW = clamp(Math.floor(Math.sqrt(targetCells * aspect) * 18), 140, 320);
  simH = clamp(Math.floor(simW / Math.max(0.2, aspect)), 90, 220);

  simCanvas.width = simW;
  simCanvas.height = simH;
}

function resetSim(allowWorker) {
  if (worker) {
    worker.terminate();
    worker = null;
  }
  usingWorker = false;
  lastPixels = null;
  statusLeft.textContent = 'reset';

  if (allowWorker) {
    tryStartWorker();
  }
  if (!usingWorker) {
    startMainThreadSim();
  }
}

function tryStartWorker() {
  try {
    worker = new Worker('./sim-worker.js', { type: 'module' });
  } catch {
    worker = null;
    return;
  }
  usingWorker = true;
  statusLeft.textContent = 'worker';

  worker.onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || typeof msg.type !== 'string') return;
    if (msg.type === 'frame') {
      lastPixels = msg.pixels;
      lastLuma = msg.luma;
      statusRight.textContent = `${ruleName}`;
      if (audio.started) audio.setEnergy(lastLuma);
    } else if (msg.type === 'info') {
      if (msg.name) statusRight.textContent = `${msg.name}`;
    }
  };
  worker.onerror = () => {
    usingWorker = false;
    statusLeft.textContent = 'fallback';
    startMainThreadSim();
  };
  worker.postMessage({
    type: 'init',
    w: simW,
    h: simH,
    seed: (Math.random() * 1e9) | 0,
    rule: rules[ruleIndex],
    prefersReducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false,
  });
}

// Fallback simulation, used only if worker fails.
let mainSim = null;
function startMainThreadSim() {
  mainSim = makeMainThreadSim(simW, simH, rules[ruleIndex]);
  statusLeft.textContent = 'main';
}

function drawLoop() {
  const w = viewW;
  const h = viewH;
  ctx.fillStyle = '#0b0b10';
  ctx.fillRect(0, 0, w, h);

  if (usingWorker && lastPixels) {
    drawPixels(lastPixels);
  } else if (mainSim) {
    const { pixels, luma } = mainSim.step(pointerDown ? lastPointer : null);
    lastLuma = luma;
    statusRight.textContent = `${ruleName}`;
    drawPixels(pixels);
    if (audio.started) audio.setEnergy(lastLuma);
  }

  requestAnimationFrame(drawLoop);
}

function drawPixels(pixels) {
  const img = new ImageData(pixels, simW, simH);
  simCtx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(simCanvas, 0, 0, viewW, viewH);
}

function splatAt(nx, ny, strength) {
  ensureAudioStarted();
  if (usingWorker && worker) {
    worker.postMessage({ type: 'splat', x: nx, y: ny, strength });
  } else if (mainSim) {
    mainSim.splat(nx, ny, strength);
  }
}

function onPointer(e) {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) / Math.max(1, r.width);
  const y = (e.clientY - r.top) / Math.max(1, r.height);
  lastPointer.x = clamp(x, 0, 1);
  lastPointer.y = clamp(y, 0, 1);
}

function onKey(e) {
  const k = (e.key || '').toLowerCase();
  if (k === 'h') {
    toggleHud();
    return;
  }
  if (k === 'm') {
    state.muted = !state.muted;
    applyAudioMute(state.muted);
    saveState();
    return;
  }
  if (k === 'p') {
    pickNextRule(false);
    if (usingWorker && worker) worker.postMessage({ type: 'rule', rule: rules[ruleIndex] });
    if (mainSim) mainSim.setRule(rules[ruleIndex]);
    return;
  }
  if (k === 'r') {
    resetSim(true);
    return;
  }
  if (k === ' ' || k === 'enter') {
    ensureAudioStarted();
  }
}

function pickNextRule(first) {
  if (!first) ruleIndex = (ruleIndex + 1) % rules.length;
  ruleName = rules[ruleIndex].name;
}

function toggleHud() {
  state.hudHidden = !state.hudHidden;
  applyHudVisibility(state.hudHidden);
  saveState();
}

function applyHudVisibility(hidden) {
  hud.classList.toggle('hidden', !!hidden);
  hudToggle.textContent = hidden ? '?' : 'H';
}

function ensureAudioStarted() {
  if (state.muted) return;
  if (!audio.started) {
    audio.start().catch(() => {
      statusLeft.textContent = 'audio blocked';
    });
  }
}

function applyAudioMute(muted) {
  if (muted) {
    audio.setMuted(true);
    statusLeft.textContent = 'muted';
  } else {
    audio.setMuted(false);
    statusLeft.textContent = usingWorker ? 'worker' : 'ready';
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const obj = raw ? JSON.parse(raw) : null;
    return {
      muted: !!obj?.muted,
      hudHidden: !!obj?.hudHidden,
    };
  } catch {
    return { muted: false, hudHidden: false };
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ muted: state.muted, hudHidden: state.hudHidden }));
  } catch {
    // ignore
  }
}

function clamp(x, a, b) {
  return Math.min(b, Math.max(a, x));
}

function makeRuleSets() {
  // Values are tuned for a small grid and fast update rate.
  return [
    { name: 'moss', du: 0.16, dv: 0.08, f: 0.035, k: 0.062, shade: 0.58 },
    { name: 'silt', du: 0.14, dv: 0.06, f: 0.030, k: 0.058, shade: 0.42 },
    { name: 'embers', du: 0.18, dv: 0.09, f: 0.042, k: 0.061, shade: 0.88 },
    { name: 'lace', du: 0.12, dv: 0.05, f: 0.022, k: 0.051, shade: 0.66 },
    { name: 'storm', du: 0.20, dv: 0.10, f: 0.048, k: 0.067, shade: 0.20 },
  ];
}

function makeMainThreadSim(w, h, rule) {
  const N = w * h;
  let U = new Float32Array(N);
  let V = new Float32Array(N);
  let Un = new Float32Array(N);
  let Vn = new Float32Array(N);
  let pixels = new Uint8ClampedArray(N * 4);
  let t = 0;
  let r = rule;

  reset();

  function reset() {
    U.fill(1);
    V.fill(0);
    seedCenter();
  }

  function setRule(rule2) {
    r = rule2;
  }

  function seedCenter() {
    const cx = (w / 2) | 0;
    const cy = (h / 2) | 0;
    for (let dy = -10; dy <= 10; dy++) {
      for (let dx = -10; dx <= 10; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
        const i = x + y * w;
        V[i] = 1;
        U[i] = 0;
      }
    }
  }

  function splat(nx, ny, strength) {
    const x0 = clamp(Math.floor(nx * w), 0, w - 1);
    const y0 = clamp(Math.floor(ny * h), 0, h - 1);
    const rad = 8;
    for (let y = -rad; y <= rad; y++) {
      for (let x = -rad; x <= rad; x++) {
        const xx = x0 + x;
        const yy = y0 + y;
        if (xx < 1 || yy < 1 || xx >= w - 1 || yy >= h - 1) continue;
        const d2 = x * x + y * y;
        if (d2 > rad * rad) continue;
        const i = xx + yy * w;
        const amt = strength * Math.exp(-d2 / (rad * rad));
        V[i] = clamp01(V[i] + 0.65 * amt);
        U[i] = clamp01(U[i] - 0.35 * amt);
      }
    }
  }

  function step(pointer) {
    if (pointer) {
      splat(pointer.x, pointer.y, 0.45);
    }

    // Two sim steps per render keeps it lively without heavy pixels.
    for (let s = 0; s < 2; s++) {
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = x + y * w;
          const u = U[i];
          const v = V[i];

          const lapU =
            U[i - 1] +
            U[i + 1] +
            U[i - w] +
            U[i + w] -
            4 * u +
            0.05 * (U[i - w - 1] + U[i - w + 1] + U[i + w - 1] + U[i + w + 1] - 4 * u);
          const lapV =
            V[i - 1] +
            V[i + 1] +
            V[i - w] +
            V[i + w] -
            4 * v +
            0.05 * (V[i - w - 1] + V[i - w + 1] + V[i + w - 1] + V[i + w + 1] - 4 * v);

          const uvv = u * v * v;
          let uu = u + (r.du * lapU - uvv + r.f * (1 - u));
          let vv = v + (r.dv * lapV + uvv - (r.k + r.f) * v);
          Un[i] = clamp01(uu);
          Vn[i] = clamp01(vv);
        }
      }
      const tmpU = U;
      U = Un;
      Un = tmpU;
      const tmpV = V;
      V = Vn;
      Vn = tmpV;
    }

    t += 1;
    const shade = r.shade;
    let lumaAcc = 0;
    const stride = 24;
    for (let i = 0; i < N; i++) {
      const u = U[i];
      const v = V[i];
      const a = clamp01((v - u + 1) * 0.5);
      const b = clamp01((v + u) * 0.5);
      const hue = fract(shade + 0.25 * a + 0.12 * Math.sin((t * 0.006 + b) * 6.283));
      const sat = 0.72 + 0.20 * a;
      const lig = 0.10 + 0.70 * smoothstep(0.15, 0.90, b);
      const rgb = hslToRgb(hue, sat, lig);
      const p = i * 4;
      pixels[p] = rgb[0];
      pixels[p + 1] = rgb[1];
      pixels[p + 2] = rgb[2];
      pixels[p + 3] = 255;
      if (i % stride === 0) lumaAcc += (rgb[0] + rgb[1] + rgb[2]) / (255 * 3);
    }

    const luma = lumaAcc / Math.ceil(N / stride);
    return { pixels, luma };
  }

  return {
    step,
    splat,
    reset,
    setRule,
  };
}

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function fract(x) {
  return x - Math.floor(x);
}

function smoothstep(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function hslToRgb(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h * 12) % 12;
    const col = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * col);
  };
  return [f(0), f(8), f(4)];
}

function makeAudio() {
  const api = {
    started: false,
    muted: false,
    start,
    setEnergy,
    setMuted,
  };

  /** @type {AudioContext | null} */
  let ac = null;
  /** @type {GainNode | null} */
  let master = null;
  /** @type {BiquadFilterNode | null} */
  let filter = null;
  /** @type {GainNode | null} */
  let noiseGain = null;
  /** @type {OscillatorNode | null} */
  let oscA = null;
  /** @type {OscillatorNode | null} */
  let oscB = null;

  let energy = 0;
  let targetEnergy = 0;
  let lastTick = 0;

  async function start() {
    if (api.started) return;
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain();
    master.gain.value = api.muted ? 0 : 0.18;
    master.connect(ac.destination);

    filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 650;
    filter.Q.value = 0.8;
    filter.connect(master);

    const noise = ac.createBufferSource();
    noise.buffer = makeNoiseBuffer(ac, 2.0);
    noise.loop = true;
    noiseGain = ac.createGain();
    noiseGain.gain.value = 0.0;
    noise.connect(noiseGain);
    noiseGain.connect(filter);

    oscA = ac.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.value = 74;
    const oscAG = ac.createGain();
    oscAG.gain.value = 0.05;
    oscA.connect(oscAG);
    oscAG.connect(filter);

    oscB = ac.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.value = 111;
    const oscBG = ac.createGain();
    oscBG.gain.value = 0.03;
    oscB.connect(oscBG);
    oscBG.connect(filter);

    noise.start();
    oscA.start();
    oscB.start();

    api.started = true;
    lastTick = ac.currentTime;
    tick();
    if (ac.state === 'suspended') await ac.resume();
  }

  function tick() {
    if (!ac || !filter || !noiseGain || !oscA || !oscB) return;
    const now = ac.currentTime;
    const dt = Math.min(0.05, Math.max(0.0, now - lastTick));
    lastTick = now;

    // A slow, soft follow.
    energy = energy + (targetEnergy - energy) * (1 - Math.exp(-dt * 2.8));

    const base = 220;
    const cut = base + 2400 * energy * energy;
    filter.frequency.setTargetAtTime(cut, now, 0.04);

    const n = 0.02 + 0.18 * energy;
    noiseGain.gain.setTargetAtTime(n, now, 0.05);

    const aHz = 62 + 120 * energy;
    const bHz = 93 + 260 * energy;
    oscA.frequency.setTargetAtTime(aHz, now, 0.08);
    oscB.frequency.setTargetAtTime(bHz, now, 0.08);

    requestAnimationFrame(tick);
  }

  function setEnergy(x) {
    targetEnergy = clamp01(x);
  }

  function setMuted(muted) {
    api.muted = !!muted;
    if (master) master.gain.setTargetAtTime(api.muted ? 0 : 0.18, ac?.currentTime ?? 0, 0.03);
  }

  return api;
}

function makeNoiseBuffer(ac, seconds) {
  const len = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  let x = 0;
  for (let i = 0; i < len; i++) {
    x = 0.985 * x + 0.015 * (Math.random() * 2 - 1);
    data[i] = x * 0.6;
  }
  return buf;
}

