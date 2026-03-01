const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

const hud = document.getElementById("hud");
const meterBar = document.getElementById("meterBar");
const sr = document.getElementById("sr");

const prefersReducedMotion =
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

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

function sfc32(a, b, c, d) {
  return function () {
    a >>>= 0;
    b >>>= 0;
    c >>>= 0;
    d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}

function makeRng(seedStr) {
  const seed = xmur3(seedStr);
  return sfc32(seed(), seed(), seed(), seed());
}

const STORAGE_KEY = "svh-853:v1";
const defaultState = {
  seed: "",
  toneOn: false,
  density: prefersReducedMotion ? 0.6 : 1.0,
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...defaultState };
    const parsed = JSON.parse(raw);
    return {
      ...defaultState,
      ...parsed,
      density: typeof parsed?.density === "number" ? clamp(parsed.density, 0.25, 1.25) : defaultState.density,
      toneOn: !!parsed?.toneOn,
      seed: typeof parsed?.seed === "string" ? parsed.seed : "",
    };
  } catch {
    return { ...defaultState };
  }
}

function saveState(next) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

let state = loadState();
if (!state.seed) state.seed = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
saveState(state);

let rng = makeRng(state.seed);
let W = 1;
let H = 1;
let DPR = 1;

let paused = false;
let t0 = performance.now();
let last = t0;
let frame = 0;

const pointer = {
  x: 0,
  y: 0,
  tx: 0,
  ty: 0,
  down: false,
  active: false,
};

function resize() {
  const rect = canvas.getBoundingClientRect();
  DPR = clamp(window.devicePixelRatio || 1, 1, 2);
  W = Math.max(1, Math.floor(rect.width));
  H = Math.max(1, Math.floor(rect.height));
  canvas.width = Math.floor(W * DPR);
  canvas.height = Math.floor(H * DPR);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}

window.addEventListener("resize", resize, { passive: true });

function setPointerFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  pointer.tx = clamp(e.clientX - rect.left, 0, rect.width);
  pointer.ty = clamp(e.clientY - rect.top, 0, rect.height);
  pointer.active = true;
}

canvas.addEventListener(
  "pointerdown",
  (e) => {
    canvas.setPointerCapture?.(e.pointerId);
    pointer.down = true;
    setPointerFromEvent(e);
  },
  { passive: true }
);

canvas.addEventListener(
  "pointermove",
  (e) => {
    setPointerFromEvent(e);
  },
  { passive: true }
);

canvas.addEventListener(
  "pointerup",
  () => {
    pointer.down = false;
  },
  { passive: true }
);

canvas.addEventListener(
  "pointerleave",
  () => {
    pointer.down = false;
    pointer.active = false;
  },
  { passive: true }
);

window.addEventListener(
  "keydown",
  (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      togglePause();
    } else if (e.key.toLowerCase() === "r") {
      reset();
    } else if (e.key.toLowerCase() === "t") {
      toggleTone();
    }
  },
  { passive: false }
);

function announce(msg) {
  sr.textContent = msg;
}

const particles = [];
let targetCount = 0;

function particleCountForArea() {
  const area = W * H;
  const base = area / 900;
  const scaled = base * state.density * (prefersReducedMotion ? 0.7 : 1.0);
  return Math.floor(clamp(scaled, 450, 2600));
}

function randRange(a, b) {
  return a + (b - a) * rng();
}

function resetParticles(full) {
  targetCount = particleCountForArea();
  if (full) particles.length = 0;
  while (particles.length < targetCount) {
    const x = randRange(0, W);
    const y = randRange(0, H);
    particles.push({
      x,
      y,
      px: x,
      py: y,
      vx: randRange(-0.35, 0.35),
      vy: randRange(-0.35, 0.35),
      hue: randRange(190, 330),
      a: randRange(0.04, 0.14),
      w: randRange(0.6, 1.25),
      life: Math.floor(randRange(160, 480)),
      age: 0,
    });
  }
  while (particles.length > targetCount) particles.pop();
}

function hash2(x, y) {
  const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function flow(x, y, time) {
  const nx = (x - W * 0.5) / Math.max(1, Math.min(W, H));
  const ny = (y - H * 0.5) / Math.max(1, Math.min(W, H));

  const px = (pointer.x - W * 0.5) / Math.max(1, Math.min(W, H));
  const py = (pointer.y - H * 0.5) / Math.max(1, Math.min(W, H));
  const pull = pointer.down ? 1.0 : 0.22;

  const d = Math.hypot(nx - px, ny - py);
  const attract = pull * Math.exp(-d * 2.2);

  const s1 = Math.sin((nx * 2.2 + time * 0.00021) * 2.8);
  const s2 = Math.cos((ny * 2.6 - time * 0.00019) * 2.6);
  const s3 = Math.sin((nx * 1.8 + ny * 1.7) * 2.2 + time * 0.00013);
  const s4 = Math.cos((nx * 3.1 - ny * 2.4) * 1.9 - time * 0.00017);

  const base = s1 + s2 + 0.7 * s3 + 0.6 * s4;
  const jitter = (hash2(nx * 120 + time * 0.00005, ny * 120 - time * 0.00006) - 0.5) * 0.55;
  const angle = base * 1.15 + jitter;

  const rot = Math.atan2(ny - py, nx - px) + Math.PI * 0.5;
  const a = lerp(angle, rot, attract);

  return {
    ax: Math.cos(a),
    ay: Math.sin(a),
    strength: 0.55 + 0.65 * (0.5 + 0.5 * Math.sin(time * 0.00018)),
    attract,
  };
}

function softClear(dt) {
  const fade = clamp(0.10 + dt * 0.00065, 0.05, 0.22);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = `rgba(7,8,12,${fade})`;
  ctx.fillRect(0, 0, W, H);
}

function vignette() {
  const g = ctx.createRadialGradient(W * 0.5, H * 0.55, Math.min(W, H) * 0.12, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

let speedMeter = 0;

function step(now) {
  requestAnimationFrame(step);
  if (!ctx) return;

  const dt = clamp(now - last, 0, 45);
  last = now;
  frame++;

  pointer.x = lerp(pointer.x, pointer.tx, 0.12);
  pointer.y = lerp(pointer.y, pointer.ty, 0.12);

  if (frame % 20 === 0) resetParticles(false);

  if (paused) {
    meterBar.style.width = `${Math.floor(speedMeter * 100)}%`;
    return;
  }

  softClear(dt);

  const time = now - t0;
  let speedSum = 0;

  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    p.px = p.x;
    p.py = p.y;

    const f = flow(p.x, p.y, time);
    const accel = (prefersReducedMotion ? 0.40 : 0.55) * f.strength;
    p.vx = p.vx * 0.92 + f.ax * accel;
    p.vy = p.vy * 0.92 + f.ay * accel;

    const maxV = pointer.down ? 3.1 : 2.2;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > maxV) {
      const s = maxV / sp;
      p.vx *= s;
      p.vy *= s;
    }

    p.x += p.vx;
    p.y += p.vy;

    if (p.x < -10) p.x = W + 10;
    if (p.x > W + 10) p.x = -10;
    if (p.y < -10) p.y = H + 10;
    if (p.y > H + 10) p.y = -10;

    p.age++;
    if (p.age > p.life) {
      p.x = randRange(0, W);
      p.y = randRange(0, H);
      p.px = p.x;
      p.py = p.y;
      p.vx = randRange(-0.4, 0.4);
      p.vy = randRange(-0.4, 0.4);
      p.hue = randRange(190, 330);
      p.a = randRange(0.04, 0.14);
      p.w = randRange(0.6, 1.25);
      p.life = Math.floor(randRange(160, 480));
      p.age = 0;
    }

    speedSum += sp;

    const a = clamp(p.a + sp * 0.03, 0.03, 0.22);
    ctx.strokeStyle = `hsla(${p.hue}, 88%, 70%, ${a})`;
    ctx.lineWidth = p.w;
    ctx.beginPath();
    ctx.moveTo(p.px, p.py);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  vignette();

  const avgSpeed = speedSum / Math.max(1, particles.length);
  speedMeter = lerp(speedMeter, clamp(avgSpeed / 2.4, 0, 1), 0.12);
  meterBar.style.width = `${Math.floor(speedMeter * 100)}%`;

  audio?.update(speedMeter, pointer.down ? 1 : 0);
}

function button(action) {
  return hud.querySelector(`[data-action="${action}"]`);
}

function setButtonPressed(action, pressed) {
  const b = button(action);
  if (!b) return;
  b.setAttribute("aria-pressed", pressed ? "true" : "false");
}

function togglePause() {
  paused = !paused;
  const b = button("togglePause");
  if (b) b.textContent = paused ? "Play" : "Pause";
  setButtonPressed("togglePause", paused);
  announce(paused ? "Paused" : "Playing");
}

function reset() {
  state.seed = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  saveState(state);
  rng = makeRng(state.seed);
  resetParticles(true);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "rgb(7,8,12)";
  ctx.fillRect(0, 0, W, H);
  announce("Reset");
}

let audio = null;

function makeAudio() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  const ac = new AudioCtx();
  const master = ac.createGain();
  master.gain.value = 0.0;

  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 620;
  filter.Q.value = 0.7;

  const out = ac.createGain();
  out.gain.value = 0.85;

  filter.connect(out);
  out.connect(master);
  master.connect(ac.destination);

  const base = 110 * (1 + Math.floor(rng() * 3));
  const freqs = [base, base * 5 / 4, base * 3 / 2, base * 2];
  const oscs = [];

  function addVoice(type, freq, detuneCents) {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detuneCents;
    g.gain.value = 0.0;
    o.connect(g);
    g.connect(filter);
    o.start();
    oscs.push({ o, g });
  }

  addVoice("sine", freqs[0], -8);
  addVoice("triangle", freqs[1], 6);
  addVoice("sine", freqs[2], 3);
  addVoice("triangle", freqs[3], -3);

  const lfo = ac.createOscillator();
  lfo.type = "sine";
  lfo.frequency.value = 0.12;
  const lfoGain = ac.createGain();
  lfoGain.gain.value = 110;
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);
  lfo.start();

  function fadeTo(v, ms) {
    const t = ac.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(v, t, Math.max(0.012, ms / 1000 / 4));
  }

  function setVoices(level) {
    const t = ac.currentTime;
    for (const v of oscs) {
      v.g.gain.cancelScheduledValues(t);
      v.g.gain.setTargetAtTime(level * 0.15, t, 0.06);
    }
  }

  function update(meter, down) {
    if (ac.state !== "running") return;
    const t = ac.currentTime;
    const cut = 380 + meter * 1300 + down * 800;
    filter.frequency.setTargetAtTime(cut, t, 0.05);
    filter.Q.setTargetAtTime(0.65 + meter * 0.85, t, 0.05);
    setVoices(0.9 + meter * 0.55);
  }

  function on() {
    if (ac.state === "suspended") ac.resume();
    fadeTo(0.18, 240);
    setVoices(1.0);
  }

  function off() {
    fadeTo(0.0, 240);
  }

  function destroy() {
    try {
      off();
      for (const v of oscs) v.o.stop();
      lfo.stop();
      ac.close();
    } catch {
      // ignore
    }
  }

  return { on, off, update, destroy, ac };
}

function toggleTone() {
  state.toneOn = !state.toneOn;
  saveState(state);

  const b = button("toggleTone");
  if (b) b.textContent = state.toneOn ? "Tone: On" : "Tone: Off";
  setButtonPressed("toggleTone", state.toneOn);

  if (state.toneOn) {
    if (!audio) audio = makeAudio();
    if (!audio) {
      state.toneOn = false;
      saveState(state);
      if (b) b.textContent = "Tone: Off";
      setButtonPressed("toggleTone", false);
      announce("Audio not available");
      return;
    }
    audio.on();
    announce("Tone on");
  } else {
    audio?.off();
    announce("Tone off");
  }
}

hud.addEventListener(
  "click",
  (e) => {
    const target = e.target;
    if (!(target instanceof HTMLElement)) return;
    const action = target.getAttribute("data-action");
    if (!action) return;
    e.preventDefault();
    if (action === "togglePause") togglePause();
    if (action === "reset") reset();
    if (action === "toggleTone") toggleTone();
  },
  { passive: false }
);

function init() {
  resize();
  pointer.x = W * 0.5;
  pointer.y = H * 0.5;
  pointer.tx = pointer.x;
  pointer.ty = pointer.y;
  resetParticles(true);
  ctx.fillStyle = "rgb(7,8,12)";
  ctx.fillRect(0, 0, W, H);

  const toneBtn = button("toggleTone");
  if (toneBtn) toneBtn.textContent = state.toneOn ? "Tone: On" : "Tone: Off";
  setButtonPressed("toggleTone", state.toneOn);

  if (state.toneOn) {
    state.toneOn = false;
    saveState(state);
    if (toneBtn) toneBtn.textContent = "Tone: Off";
    setButtonPressed("toggleTone", false);
  }

  announce("Ready");
  requestAnimationFrame(step);
}

init();
