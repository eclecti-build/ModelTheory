const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d", { alpha: false });

const soundBtn = document.getElementById("sound");
const clearBtn = document.getElementById("clear");
const statusEl = document.getElementById("status");

const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

const state = {
  dpr: 1,
  w: 0,
  h: 0,
  t: 0,
  paused: false,
  pointer: { x: 0.5, y: 0.5, down: false, moved: false, id: null },
  seeds: [],
  lastPlantAt: 0,
  hue: 200,
};

const palette = [
  { hue: 205, sat: 78, lit: 64 },
  { hue: 115, sat: 70, lit: 62 },
  { hue: 38, sat: 88, lit: 64 },
];

function clamp01(x) {
  return Math.min(1, Math.max(0, x));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function hash2i(x, y) {
  let n = (x | 0) * 374761393 + (y | 0) * 668265263;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const a = hash2i(xi, yi);
  const b = hash2i(xi + 1, yi);
  const c = hash2i(xi, yi + 1);
  const d = hash2i(xi + 1, yi + 1);

  const u = smoothstep(clamp01(xf));
  const v = smoothstep(clamp01(yf));
  const ab = lerp(a, b, u);
  const cd = lerp(c, d, u);
  return lerp(ab, cd, v);
}

function fbm(x, y) {
  let f = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    f += amp * (valueNoise(x * freq, y * freq) * 2 - 1);
    amp *= 0.5;
    freq *= 2;
  }
  return f;
}

function flowAngle(x, y, t) {
  const s = 0.0018;
  const px = (state.pointer.x - 0.5) * 0.9;
  const py = (state.pointer.y - 0.5) * 0.9;
  const bend = Math.atan2(py, px);

  const n1 = fbm(x * s + 20.0, y * s - 10.0 + t * 0.00012);
  const n2 = fbm(x * s - 12.0, y * s + 5.0 - t * 0.0001);
  const a = (n1 * 1.35 + n2 * 0.9) * Math.PI;

  const dist = Math.hypot(x - state.pointer.x * state.w, y - state.pointer.y * state.h);
  const pull = Math.exp(-dist / Math.max(120, Math.min(state.w, state.h) * 0.22));
  return a * (1 - 0.45 * pull) + bend * (0.45 * pull);
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  state.dpr = dpr;
  state.w = Math.max(1, Math.floor(rect.width));
  state.h = Math.max(1, Math.floor(rect.height));
  canvas.width = Math.floor(state.w * dpr);
  canvas.height = Math.floor(state.h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  paintBackground(1);
  setStatus(prefersReducedMotion ? "Reduced motion is on. It will be calmer." : "Ready.");
}

function paintBackground(alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "#070a12";
  ctx.fillRect(0, 0, state.w, state.h);
  ctx.restore();
}

function hsl({ hue, sat, lit }, a = 1) {
  return `hsla(${hue} ${sat}% ${lit}% / ${a})`;
}

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
}

function plantSeed(x, y, strength = 1) {
  const p = palette[(Math.random() * palette.length) | 0];
  const id = crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;

  const seed = {
    id,
    x,
    y,
    vx: 0,
    vy: -1,
    age: 0,
    life: lerp(260, 620, Math.random()) * (prefersReducedMotion ? 0.7 : 1),
    width: lerp(0.9, 2.6, Math.random()) * lerp(0.6, 1.2, strength),
    jitter: lerp(0.08, 0.32, Math.random()) * (prefersReducedMotion ? 0.55 : 1),
    curl: lerp(0.2, 1.0, Math.random()) * 0.9,
    glow: lerp(0.05, 0.18, Math.random()),
    col: p,
    last: { x, y },
    spark: Math.random() < 0.35,
  };

  state.seeds.push(seed);
  state.lastPlantAt = performance.now();

  if (audio.enabled) audio.pluck(p.hue, clamp01(0.65 + strength * 0.25));
}

function clearAll() {
  state.seeds.length = 0;
  paintBackground(1);
  setStatus("Cleared.");
}

function stepSeed(seed, dt) {
  seed.age += dt;
  const done = seed.age > seed.life;
  if (done) return false;

  const speed = lerp(18, 55, 1 - Math.pow(seed.age / seed.life, 1.8)) * (prefersReducedMotion ? 0.6 : 1);
  const a = flowAngle(seed.x, seed.y, state.t);

  const curl = seed.curl * (0.35 + 0.65 * Math.sin((seed.age * 0.0024) + seed.x * 0.01));
  const ax = Math.cos(a + curl) * speed;
  const ay = Math.sin(a + curl) * speed - 16;

  seed.vx = lerp(seed.vx, ax, 0.12);
  seed.vy = lerp(seed.vy, ay, 0.12);

  const j = seed.jitter * (0.4 + 0.6 * valueNoise(seed.x * 0.03, seed.y * 0.03));
  seed.x += (seed.vx * dt) / 1000 + (Math.random() - 0.5) * j;
  seed.y += (seed.vy * dt) / 1000 + (Math.random() - 0.5) * j;

  const margin = 16;
  if (
    seed.x < -margin ||
    seed.x > state.w + margin ||
    seed.y < -margin ||
    seed.y > state.h + margin
  ) {
    return false;
  }

  const progress = seed.age / seed.life;
  const aLine = lerp(0.22, 0.9, Math.pow(1 - progress, 0.5));
  const w = lerp(seed.width, 0.35, smoothstep(progress));

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (seed.spark && progress < 0.22 && !prefersReducedMotion) {
    ctx.strokeStyle = hsl(seed.col, 0.14);
    ctx.lineWidth = w * 3.2;
    ctx.beginPath();
    ctx.moveTo(seed.last.x, seed.last.y);
    ctx.lineTo(seed.x, seed.y);
    ctx.stroke();
  }

  ctx.strokeStyle = hsl(seed.col, aLine);
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(seed.last.x, seed.last.y);
  ctx.lineTo(seed.x, seed.y);
  ctx.stroke();

  ctx.strokeStyle = hsl(seed.col, seed.glow);
  ctx.lineWidth = w * 4.5;
  ctx.beginPath();
  ctx.moveTo(seed.last.x, seed.last.y);
  ctx.lineTo(seed.x, seed.y);
  ctx.stroke();

  ctx.restore();

  seed.last.x = seed.x;
  seed.last.y = seed.y;
  return true;
}

function tick(now) {
  if (!state._last) state._last = now;
  const dt = Math.min(40, now - state._last);
  state._last = now;
  state.t = now;

  if (!state.paused) {
    const fade = prefersReducedMotion ? 0.08 : 0.05;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.fillStyle = "#070a12";
    ctx.fillRect(0, 0, state.w, state.h);
    ctx.restore();

    const keep = [];
    for (const s of state.seeds) {
      if (stepSeed(s, dt)) keep.push(s);
    }
    state.seeds = keep;

    if (!prefersReducedMotion) {
      const since = now - state.lastPlantAt;
      const busy = state.seeds.length > 120;
      if (!busy && since > 850 && Math.random() < 0.03) {
        const x = state.w * (0.15 + 0.7 * valueNoise(now * 0.00027, 3.1));
        const y = state.h * (0.5 + 0.35 * valueNoise(now * 0.00019, 8.4));
        plantSeed(x, y, 0.45);
      }
    }
  }

  requestAnimationFrame(tick);
}

function setPointerFromEvent(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const x = (clientX - rect.left) / Math.max(1, rect.width);
  const y = (clientY - rect.top) / Math.max(1, rect.height);
  state.pointer.x = clamp01(x);
  state.pointer.y = clamp01(y);
  state.pointer.moved = true;
}

canvas.addEventListener(
  "pointerdown",
  (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    state.pointer.down = true;
    state.pointer.id = e.pointerId;
    setPointerFromEvent(e.clientX, e.clientY);
    plantSeed(state.pointer.x * state.w, state.pointer.y * state.h, 1.05);
    setStatus("Planted.");
  },
  { passive: true },
);

canvas.addEventListener(
  "pointermove",
  (e) => {
    setPointerFromEvent(e.clientX, e.clientY);
  },
  { passive: true },
);

canvas.addEventListener(
  "pointerup",
  () => {
    state.pointer.down = false;
    state.pointer.id = null;
  },
  { passive: true },
);

window.addEventListener(
  "keydown",
  (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      state.paused = !state.paused;
      setStatus(state.paused ? "Paused." : "Unpaused.");
    }
    if (e.key === "r" || e.key === "R") {
      clearAll();
    }
  },
  { passive: false },
);

clearBtn.addEventListener("click", () => clearAll());

const audio = (() => {
  let ctxA = null;
  let master = null;
  let filter = null;
  let enabled = false;

  function ensure() {
    if (ctxA) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctxA = new AC();
      master = ctxA.createGain();
      master.gain.value = 0.5;
      filter = ctxA.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 1400;
      filter.Q.value = 0.75;
      filter.connect(master);
      master.connect(ctxA.destination);
      return true;
    } catch {
      return false;
    }
  }

  function noteFromHue(hue) {
    const scale = [0, 3, 5, 7, 10];
    const root = 220;
    const idx = Math.floor(((hue % 360) / 360) * scale.length);
    const semis = scale[Math.max(0, Math.min(scale.length - 1, idx))];
    return root * Math.pow(2, semis / 12);
  }

  function pluck(hue, vel = 0.8) {
    if (!enabled) return;
    if (!ensure()) return;
    if (ctxA.state === "suspended") ctxA.resume().catch(() => {});

    const t0 = ctxA.currentTime;
    const osc = ctxA.createOscillator();
    const gain = ctxA.createGain();
    const pan = ctxA.createStereoPanner?.() || null;

    osc.type = "triangle";
    const f0 = noteFromHue(hue);
    osc.frequency.setValueAtTime(f0 * (0.98 + Math.random() * 0.04), t0);
    osc.frequency.exponentialRampToValueAtTime(f0 * 1.33, t0 + 0.03);

    const a = 0.005;
    const d = 0.18 + Math.random() * 0.09;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.16 * vel, t0 + a);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);

    if (pan) {
      pan.pan.setValueAtTime((Math.random() - 0.5) * 0.8, t0);
      osc.connect(gain);
      gain.connect(pan);
      pan.connect(filter);
    } else {
      osc.connect(gain);
      gain.connect(filter);
    }

    osc.start(t0);
    osc.stop(t0 + a + d + 0.02);
  }

  function setEnabled(v) {
    enabled = v;
  }

  return {
    get enabled() {
      return enabled;
    },
    ensure,
    setEnabled,
    pluck,
  };
})();

function toggleSound() {
  if (audio.enabled) {
    audio.setEnabled(false);
    soundBtn.textContent = "Start sound";
    setStatus("Sound off.");
    return;
  }

  const ok = audio.ensure();
  if (!ok) {
    soundBtn.textContent = "Sound unavailable";
    setStatus("No audio support here.");
    return;
  }
  audio.setEnabled(true);
  soundBtn.textContent = "Sound on";
  setStatus("Sound on. Plant a few.");
  audio.pluck(205, 0.9);
}

soundBtn.addEventListener("click", () => toggleSound());

function boot() {
  resize();
  window.addEventListener("resize", () => resize(), { passive: true });

  const warm = Math.min(6, prefersReducedMotion ? 3 : 5);
  for (let i = 0; i < warm; i++) {
    const x = state.w * (0.28 + 0.44 * Math.random());
    const y = state.h * (0.55 + 0.26 * Math.random());
    plantSeed(x, y, 0.65);
  }

  requestAnimationFrame(tick);
}

boot();
