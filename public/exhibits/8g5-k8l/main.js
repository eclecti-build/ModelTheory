const $ = (sel) => document.querySelector(sel);

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function now() {
  return performance.now();
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function fnv1a32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function randomSeedPhrase(rng) {
  const a = ["paper", "stone", "quiet", "mint", "iron", "cloud", "thread", "glass", "ember", "river"];
  const b = ["crane", "garden", "mirror", "chord", "ladder", "pocket", "orbit", "harbor", "map", "hush"];
  const c = ["at dusk", "in loops", "with patience", "in rain", "by candle", "with salt", "in a box", "at noon"];
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  return `${pick(a)} ${pick(b)} ${pick(c)}`;
}

function fitTransform(bounds, w, h, pad) {
  const bw = Math.max(1e-6, bounds.maxX - bounds.minX);
  const bh = Math.max(1e-6, bounds.maxY - bounds.minY);
  const sx = (w - pad * 2) / bw;
  const sy = (h - pad * 2) / bh;
  const s = Math.min(sx, sy);
  const cx = (bounds.minX + bounds.maxX) * 0.5;
  const cy = (bounds.minY + bounds.maxY) * 0.5;
  return {
    s,
    tx: w * 0.5 - cx * s,
    ty: h * 0.52 - cy * s,
  };
}

function niceMs(ms) {
  if (!Number.isFinite(ms)) return "";
  if (ms < 1) return "<1ms";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

const el = {
  canvas: $("#c"),
  hint: $("#hint"),
  seed: $("#seed"),
  det: $("#det"),
  noise: $("#noise"),
  refl: $("#refl"),
  depth: $("#depth"),
  speed: $("#speed"),
  grow: $("#grow"),
  shuffle: $("#shuffle"),
  save: $("#save"),
  pause: $("#pause"),
  sound: $("#sound"),
};

const state = {
  dpr: 1,
  w: 0,
  h: 0,
  paused: false,
  windX: 0,
  windY: 0,
  windTargetX: 0,
  windTargetY: 0,
  lastPointerAt: 0,
  segments: null,
  segCount: 0,
  palette: ["#5ddcff", "#be78ff", "#ffd36e", "#b8ffb8"],
  bounds: null,
  fit: { s: 1, tx: 0, ty: 0 },
  tGrow: 0,
  computeMs: 0,
  seed: "",
  audio: {
    ctx: null,
    gain: null,
    osc: null,
    lfo: null,
    lfoGain: null,
    enabled: false,
  },
  worker: null,
  workerOk: false,
  inflight: 0,
};

function setHint(text) {
  el.hint.textContent = text;
}

function saveLocalSeed(seed) {
  try {
    localStorage.setItem("8g5-k8l.seed", seed);
    localStorage.setItem("8g5-k8l.det", el.det.checked ? "1" : "0");
    localStorage.setItem("8g5-k8l.noise", el.noise.checked ? "1" : "0");
    localStorage.setItem("8g5-k8l.refl", el.refl.checked ? "1" : "0");
    localStorage.setItem("8g5-k8l.depth", String(el.depth.value));
    localStorage.setItem("8g5-k8l.speed", String(el.speed.value));
  } catch {
    // ignore
  }
}

function loadLocalSeed() {
  try {
    const seed = localStorage.getItem("8g5-k8l.seed");
    const det = localStorage.getItem("8g5-k8l.det");
    const noise = localStorage.getItem("8g5-k8l.noise");
    const refl = localStorage.getItem("8g5-k8l.refl");
    const depth = localStorage.getItem("8g5-k8l.depth");
    const speed = localStorage.getItem("8g5-k8l.speed");

    if (seed) el.seed.value = seed;
    if (det != null) el.det.checked = det === "1";
    if (noise != null) el.noise.checked = noise === "1";
    if (refl != null) el.refl.checked = refl === "1";
    if (depth) el.depth.value = depth;
    if (speed) el.speed.value = speed;
  } catch {
    // ignore
  }
}

function createWorker() {
  try {
    const w = new Worker("./worker.js", { type: "module" });
    state.workerOk = true;
    state.worker = w;
    w.onmessage = (ev) => {
      const msg = ev.data || {};
      if (msg.type !== "segments") return;
      state.inflight = Math.max(0, state.inflight - 1);
      state.computeMs = msg.computeMs || 0;
      state.palette = Array.isArray(msg.palette) ? msg.palette : state.palette;
      state.bounds = msg.bounds || state.bounds;
      state.segCount = msg.count || 0;
      state.segments = msg.segments ? new Float32Array(msg.segments) : null;
      state.fit = state.bounds ? fitTransform(state.bounds, state.w, state.h, 30 * state.dpr) : state.fit;
      state.tGrow = 0;
      const mode = [
        el.det.checked ? "det" : "free",
        el.noise.checked ? "noise" : "clean",
        el.refl.checked ? "reflect" : "plain",
      ].join(", ");
      setHint(`Segments: ${state.segCount.toLocaleString()}. Compute: ${niceMs(state.computeMs)}. Mode: ${mode}.`);
    };
    w.onerror = () => {
      state.workerOk = false;
    };
  } catch {
    state.workerOk = false;
    state.worker = null;
  }
}

function fallbackCompute(seed, depth, det, noise, refl, maxSegments) {
  const h = fnv1a32(seed);
  const rng = mulberry32(h);
  const palettes = [
    ["#5ddcff", "#be78ff", "#ffd36e", "#b8ffb8"],
    ["#a6ffcb", "#86a8ff", "#ff7a9a", "#ffe7a6"],
    ["#8ef9ff", "#ffb3f7", "#c8ff8a", "#ffffff"],
    ["#76b6ff", "#f8d46b", "#f47aa3", "#b9ffde"],
  ];
  state.palette = palettes[Math.floor(rng() * palettes.length)];

  const baseRules = ["F[+F]F[-F]F", "F[+F]F", "F[-F]F", "F[+F][-F]F", "F[+F]F[+F]F"];
  const variants = ["F[+F]F[-F]F", "F[+F]F[-F]", "F[+F]F", "F[-F]F", "F[+F][-F]F", "F[+F]F[+F]F"];
  const ruleA = det ? baseRules[0] : baseRules[Math.floor(rng() * baseRules.length)];

  const expandF = (stepIndex) => {
    if (det) return ruleA;
    const ruleB = noise ? variants : baseRules;
    let out = ruleB[Math.floor(rng() * ruleB.length)];
    if (refl && rng() < 0.33) out = out.replaceAll("+", "_").replaceAll("-", "+").replaceAll("_", "-");
    if (noise && rng() < 0.12) out = out.replaceAll("F", "FF");
    if (noise && rng() < 0.10) out = out.replaceAll("]", "]F");
    if (noise && stepIndex > 2 && rng() < 0.08) out = "F" + out;
    return out;
  };

  let s = "F";
  const softCap = 240000;
  for (let i = 0; i < depth; i++) {
    let next = "";
    for (let j = 0; j < s.length; j++) {
      const ch = s[j];
      if (ch === "F") next += expandF(i);
      else next += ch;
      if (next.length > softCap) break;
    }
    s = next;
    if (s.length > softCap) break;
  }

  const angleBase = (18 + Math.floor(rng() * 24)) * (Math.PI / 180);
  const angle = clamp(angleBase + (noise ? (rng() - 0.5) * 0.18 : 0), 0.16, 0.9);
  const wobble = noise ? 0.15 + rng() * 0.18 : 0.0;
  const drift = refl ? (rng() - 0.5) * 0.06 : 0.0;

  const seg = new Float32Array(maxSegments * 4);
  let count = 0;
  let x = 0;
  let y = 0;
  let dir = -Math.PI / 2;
  const stack = [];
  let minX = x;
  let maxX = x;
  let minY = y;
  let maxY = y;

  const rng2 = mulberry32(h ^ 0x9e3779b9);
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "F") {
      const w = wobble ? (rng2() - 0.5) * wobble : 0;
      const a = dir + w + drift;
      const nx = x + Math.cos(a);
      const ny = y + Math.sin(a);
      const k = count * 4;
      seg[k] = x;
      seg[k + 1] = y;
      seg[k + 2] = nx;
      seg[k + 3] = ny;
      count++;
      x = nx;
      y = ny;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      if (count >= maxSegments) break;
    } else if (ch === "+") dir += angle;
    else if (ch === "-") dir -= angle;
    else if (ch === "[") stack.push([x, y, dir]);
    else if (ch === "]") {
      const st = stack.pop();
      if (st) {
        x = st[0];
        y = st[1];
        dir = st[2];
      }
    }
  }

  state.bounds = { minX, maxX, minY, maxY };
  state.segCount = count;
  state.segments = seg.slice(0, count * 4);
  state.fit = fitTransform(state.bounds, state.w, state.h, 30 * state.dpr);
  state.tGrow = 0;
}

function requestRender() {
  const seed = (el.seed.value || "").trim() || "paper crane";
  state.seed = seed;
  const depth = clamp(Number(el.depth.value || 6), 2, 10);
  const det = Boolean(el.det.checked);
  const noise = Boolean(el.noise.checked);
  const refl = Boolean(el.refl.checked);
  const maxSegments = clamp(20000 + depth * depth * 1800, 9000, 90000);

  const t0 = now();
  if (state.workerOk && state.worker) {
    state.inflight++;
    state.worker.postMessage({ type: "render", seed, depth, det, noise, refl, maxSegments });
    const mode = [
      det ? "det" : "free",
      noise ? "noise" : "clean",
      refl ? "reflect" : "plain",
    ].join(", ");
    setHint(`Growing. Mode: ${mode}.`);
  } else {
    fallbackCompute(seed, depth, det, noise, refl, maxSegments);
    state.computeMs = now() - t0;
    setHint(`Segments: ${state.segCount.toLocaleString()}. Compute: ${niceMs(state.computeMs)}. Worker: off.`);
  }
}

function resize() {
  const rect = el.canvas.getBoundingClientRect();
  const dpr = Math.min(2.25, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));
  state.dpr = dpr;
  if (w === state.w && h === state.h) return;
  state.w = w;
  state.h = h;
  el.canvas.width = w;
  el.canvas.height = h;
  if (state.bounds) state.fit = fitTransform(state.bounds, w, h, 30 * dpr);
}

function colorWithAlpha(hex, a) {
  const h = hex.replace("#", "").trim();
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

function startAudioIfNeeded() {
  if (!state.audio.enabled) return;
  if (state.audio.ctx) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  try {
    const ctx = new Ctx();
    const gain = ctx.createGain();
    gain.gain.value = 0.0;
    gain.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 220;

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.15;

    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 12;

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    osc.connect(gain);

    osc.start();
    lfo.start();

    state.audio.ctx = ctx;
    state.audio.gain = gain;
    state.audio.osc = osc;
    state.audio.lfo = lfo;
    state.audio.lfoGain = lfoGain;

    gain.gain.setTargetAtTime(0.03, ctx.currentTime, 0.08);
  } catch {
    // ignore
  }
}

function stopAudio() {
  const a = state.audio;
  if (!a.ctx) return;
  try {
    a.gain?.gain.setTargetAtTime(0, a.ctx.currentTime, 0.05);
    setTimeout(() => {
      try {
        a.osc?.stop();
        a.lfo?.stop();
        a.ctx?.close();
      } catch {
        // ignore
      }
      a.ctx = null;
      a.gain = null;
      a.osc = null;
      a.lfo = null;
      a.lfoGain = null;
    }, 220);
  } catch {
    // ignore
  }
}

function updateAudio(t) {
  const a = state.audio;
  if (!a.enabled || !a.ctx || !a.osc) return;
  const segs = clamp(state.segCount / 45000, 0, 1);
  const wind = Math.hypot(state.windX, state.windY);
  const base = 170 + segs * 180;
  const wob = Math.sin(t * 0.0007) * (6 + wind * 14);
  a.osc.frequency.setTargetAtTime(base + wob, a.ctx.currentTime, 0.06);
  a.gain.gain.setTargetAtTime(0.018 + segs * 0.02 + wind * 0.012, a.ctx.currentTime, 0.08);
}

function draw(t) {
  if (!state.paused) requestAnimationFrame(draw);
  resize();

  const ctx = el.canvas.getContext("2d");
  if (!ctx) return;

  const speed = clamp(Number(el.speed.value || 60), 0, 100) / 100;
  const calm = 0.03 + (1 - speed) * 0.12;
  state.windX += (state.windTargetX - state.windX) * calm;
  state.windY += (state.windTargetY - state.windY) * calm;
  state.windTargetX *= 0.985;
  state.windTargetY *= 0.985;

  ctx.clearRect(0, 0, state.w, state.h);

  const fade = 0.08 + (1 - speed) * 0.12;
  ctx.fillStyle = `rgba(11, 15, 20, ${fade})`;
  ctx.fillRect(0, 0, state.w, state.h);

  const seg = state.segments;
  const count = state.segCount;
  if (!seg || !count) {
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = `${Math.round(13 * state.dpr)}px Inter, system-ui, sans-serif`;
    ctx.fillText("Press Grow.", 18 * state.dpr, 32 * state.dpr);
    updateAudio(t);
    return;
  }

  const growTarget = clamp(speed * 1.6 + 0.15, 0.12, 2.1);
  state.tGrow = clamp(state.tGrow + growTarget * 0.016, 0, 1);
  const shown = Math.max(64, Math.floor(count * state.tGrow));

  const { s, tx, ty } = state.fit;
  const windX = state.windX * state.w * 0.0008;
  const windY = state.windY * state.h * 0.0008;

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const core = state.palette[0] || "#5ddcff";
  const bloom = state.palette[1] || "#be78ff";
  const fruit = state.palette[2] || "#ffd36e";
  const frost = state.palette[3] || "#b8ffb8";
  const shades = [core, bloom, fruit, frost];

  const thin = Math.max(0.8, 1.2 * state.dpr);
  const thick = Math.max(1.0, 1.9 * state.dpr);

  const passes = 2;
  for (let pass = 0; pass < passes; pass++) {
    const alpha = pass === 0 ? 0.26 : 0.10;
    const width = pass === 0 ? thick : thin;
    ctx.lineWidth = width;
    ctx.globalCompositeOperation = pass === 0 ? "lighter" : "source-over";

    for (let i = 0; i < shown; i++) {
      const k = i * 4;
      const x1 = seg[k] * s + tx + windX;
      const y1 = seg[k + 1] * s + ty + windY;
      const x2 = seg[k + 2] * s + tx + windX;
      const y2 = seg[k + 3] * s + ty + windY;

      const tcol = i / Math.max(1, shown - 1);
      const idx = Math.min(shades.length - 1, Math.floor(tcol * shades.length));
      const c = shades[idx];

      ctx.strokeStyle = colorWithAlpha(c, alpha);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }

  ctx.globalCompositeOperation = "source-over";
  updateAudio(t);
}

function setPaused(p) {
  state.paused = p;
  el.pause.textContent = p ? "Resume" : "Pause";
  if (!p) requestAnimationFrame(draw);
}

function wire() {
  loadLocalSeed();

  if (!el.seed.value) {
    const rng = mulberry32((Date.now() ^ 0x9e3779b9) >>> 0);
    el.seed.value = randomSeedPhrase(rng);
  }

  createWorker();
  requestRender();

  el.grow.addEventListener("click", () => {
    startAudioIfNeeded();
    requestRender();
  });

  el.shuffle.addEventListener("click", () => {
    const rng = mulberry32((Date.now() ^ fnv1a32(el.seed.value)) >>> 0);
    el.seed.value = randomSeedPhrase(rng);
    startAudioIfNeeded();
    requestRender();
  });

  el.save.addEventListener("click", () => {
    saveLocalSeed((el.seed.value || "").trim());
    setHint("Remembered on this device.");
  });

  const rerender = () => requestRender();
  el.det.addEventListener("change", rerender);
  el.noise.addEventListener("change", rerender);
  el.refl.addEventListener("change", rerender);
  el.depth.addEventListener("input", () => {
    setHint("Depth changes on Grow.");
  });
  el.depth.addEventListener("change", rerender);

  el.speed.addEventListener("input", () => {
    // visual only
  });

  el.pause.addEventListener("click", () => setPaused(!state.paused));

  el.sound.addEventListener("change", () => {
    state.audio.enabled = Boolean(el.sound.checked);
    if (!state.audio.enabled) stopAudio();
    else setHint("Sound is ready. It starts after your first click.");
  });

  const nudge = (dx, dy) => {
    state.windTargetX += dx;
    state.windTargetY += dy;
  };

  el.canvas.addEventListener("pointerdown", (ev) => {
    startAudioIfNeeded();
    el.canvas.setPointerCapture?.(ev.pointerId);
    state.lastPointerAt = now();
  });

  el.canvas.addEventListener("pointermove", (ev) => {
    const dt = Math.max(12, now() - state.lastPointerAt);
    state.lastPointerAt = now();
    const scale = 0.9 * (clamp(Number(el.speed.value || 60), 0, 100) / 100 + 0.2);
    nudge((ev.movementX / dt) * 140 * scale, (ev.movementY / dt) * 90 * scale);
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) {
      startAudioIfNeeded();
      requestRender();
    }
    if (ev.key === " ") {
      ev.preventDefault();
      setPaused(!state.paused);
    }
  });

  window.addEventListener("resize", () => resize(), { passive: true });
  requestAnimationFrame(draw);
}

wire();
