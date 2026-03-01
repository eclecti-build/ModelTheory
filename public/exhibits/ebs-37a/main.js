const canvas = document.getElementById("view");
const statusEl = document.getElementById("status");
const readoutEl = document.getElementById("readout");
const btn = document.getElementById("btn");
const helpEl = document.getElementById("help");

const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
const buffer = document.createElement("canvas");
const bctx = buffer.getContext("2d", { alpha: false });

let worker = null;
let simW = 240;
let simH = 240;

let lastFrameAt = performance.now();
let lastPointerAt = performance.now();
let pointer = { x: 0.5, y: 0.5, down: false, speed: 0 };
let lastPointerPos = { x: 0.5, y: 0.5 };

let helpHidden = false;
let fallback = { active: false, t0: performance.now() };

let audio = {
  enabled: false,
  ctx: null,
  master: null,
  oscA: null,
  oscB: null,
  lfo: null,
  lfoGain: null,
  filter: null,
};

let stats = {
  meanV: 0,
  varV: 0,
  F: 0,
  K: 0,
  Du: 0,
  Dv: 0,
};

function clamp01(x) {
  if (x < 0) return 0;
  if (x > 1) return 1;
  return x;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function setStatus(text) {
  statusEl.textContent = text;
}

function setHelpHidden(hidden) {
  helpHidden = hidden;
  helpEl.hidden = hidden;
}

function resize() {
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));
  canvas.width = w;
  canvas.height = h;
  if (!ctx) return;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
}

function chooseSimResolution() {
  const rect = canvas.getBoundingClientRect();
  const minSide = Math.min(rect.width, rect.height);
  const target = Math.round(Math.max(180, Math.min(420, minSide * 0.55)));

  const snap = 12;
  const s = Math.max(144, Math.min(480, Math.round(target / snap) * snap));
  simW = s;
  simH = s;
}

function startWorker() {
  fallback.active = false;
  if (worker) worker.terminate();
  try {
    worker = new Worker("./sim-worker.js", { type: "classic" });
  } catch {
    worker = null;
    fallback.active = true;
    fallback.t0 = performance.now();
    setStatus("no worker");
    return;
  }

  buffer.width = simW;
  buffer.height = simH;

  worker.onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || msg.type !== "frame") return;

    stats = msg.stats || stats;
    const px = msg.px;
    const w = msg.w;
    const h = msg.h;

    if (!px || !w || !h) return;

    if (buffer.width !== w || buffer.height !== h) {
      buffer.width = w;
      buffer.height = h;
    }

    const img = new ImageData(px, w, h);
    bctx.putImageData(img, 0, 0);

    draw();
    updateAudio();
    updateReadout();
  };

  const seed = Math.random();
  worker.postMessage({
    type: "init",
    w: simW,
    h: simH,
    stepsPerFrame: 10,
    frameEveryMs: 33,
    seed,
    params: { dt: 1.0 },
  });

  setStatus("listening");
}

function drawFallback(dt) {
  const w = canvas.width;
  const h = canvas.height;
  const t = (performance.now() - fallback.t0) / 1000;

  const cx = pointer.x * w;
  const cy = pointer.y * h;
  const a = clamp01(pointer.speed * 1.2);

  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(w, h) * (0.6 + 0.4 * a));
  g.addColorStop(0, `rgba(170, 140, 255, ${0.22 + 0.25 * a})`);
  g.addColorStop(0.45, `rgba(70, 90, 255, ${0.08 + 0.12 * a})`);
  g.addColorStop(1, "rgba(7, 8, 18, 1)");

  ctx.fillStyle = "#070812";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = `rgba(120, 200, 255, ${0.05 + 0.05 * Math.sin(t * 0.7)})`;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";

  pointer.speed = lerp(pointer.speed, 0, 1 - Math.pow(0.001, dt));
  readoutEl.textContent = "seed 0.000 · drift 0.000";
}

function draw() {
  const w = canvas.width;
  const h = canvas.height;
  if (!w || !h) return;

  const now = performance.now();
  const dt = Math.max(0.0001, Math.min(0.1, (now - lastFrameAt) / 1000));
  lastFrameAt = now;

  if (!ctx) return;
  if (fallback.active || !bctx) {
    drawFallback(dt);
    return;
  }

  const rect = { w, h };
  const s = Math.max(rect.w, rect.h);
  const bx = buffer.width;
  const by = buffer.height;
  if (!bx || !by) return;

  ctx.save();
  ctx.fillStyle = "#070812";
  ctx.fillRect(0, 0, w, h);

  const scale = s / Math.min(bx, by);
  const dw = bx * scale;
  const dh = by * scale;
  const dx = (w - dw) * 0.5;
  const dy = (h - dh) * 0.5;

  ctx.globalAlpha = 0.96;
  ctx.drawImage(buffer, dx, dy, dw, dh);
  ctx.globalAlpha = 1;

  const t = clamp01(stats.varV * 8);
  ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = `rgba(150, 120, 255, ${0.06 + 0.12 * t})`;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = "source-over";

  const glow = clamp01(0.15 + 0.85 * stats.meanV);
  ctx.globalAlpha = 0.08 + 0.08 * glow;
  ctx.strokeStyle = "rgba(232, 224, 255, 0.8)";
  ctx.lineWidth = Math.max(1, Math.floor(Math.min(w, h) * 0.002));
  ctx.beginPath();
  const r = Math.min(w, h) * (0.12 + 0.18 * clamp01(pointer.speed * 1.2));
  ctx.arc(pointer.x * w, pointer.y * h, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  const motion = clamp01(pointer.speed * 1.3);
  if (worker) {
    const mood = clamp01(0.12 + 0.88 * motion);
    worker.postMessage({ type: "mood", t: mood });
  }

  if (pointer.down) {
    const strength = clamp01(0.18 + 0.62 * motion);
    const radius = 0.015 + 0.065 * (0.25 + motion);
    worker?.postMessage({
      type: "inject",
      x: pointer.x,
      y: pointer.y,
      strength,
      radius,
    });
  } else {
    const strength = clamp01(0.03 + 0.18 * motion);
    const radius = 0.012 + 0.045 * (0.2 + motion);
    worker?.postMessage({
      type: "inject",
      x: pointer.x,
      y: pointer.y,
      strength,
      radius,
    });
  }

  pointer.speed = lerp(pointer.speed, 0, 1 - Math.pow(0.001, dt));
  ctx.restore();
}

function updateReadout() {
  const seed = stats.meanV;
  const drift = Math.sqrt(stats.varV);
  readoutEl.textContent = `seed ${seed.toFixed(3)} · drift ${drift.toFixed(3)}`;
}

function ensureAudio() {
  if (audio.ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;

  const a = new AC({ latencyHint: "interactive" });
  const master = a.createGain();
  master.gain.value = 0.0;
  master.connect(a.destination);

  const filter = a.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 800;
  filter.Q.value = 0.8;
  filter.connect(master);

  const oscA = a.createOscillator();
  oscA.type = "sine";
  oscA.frequency.value = 140;

  const oscB = a.createOscillator();
  oscB.type = "triangle";
  oscB.frequency.value = 220;

  const gainA = a.createGain();
  const gainB = a.createGain();
  gainA.gain.value = 0.12;
  gainB.gain.value = 0.07;

  oscA.connect(gainA).connect(filter);
  oscB.connect(gainB).connect(filter);

  const lfo = a.createOscillator();
  lfo.type = "sine";
  lfo.frequency.value = 0.12;
  const lfoGain = a.createGain();
  lfoGain.gain.value = 30;
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);

  oscA.start();
  oscB.start();
  lfo.start();

  audio.ctx = a;
  audio.master = master;
  audio.oscA = oscA;
  audio.oscB = oscB;
  audio.filter = filter;
  audio.lfo = lfo;
  audio.lfoGain = lfoGain;

  return true;
}

function setAudioEnabled(enabled) {
  if (!enabled) {
    audio.enabled = false;
    btn.textContent = "Enable sound";
    setStatus("quiet");
    if (audio.master && audio.ctx) {
      audio.master.gain.cancelScheduledValues(audio.ctx.currentTime);
      audio.master.gain.setTargetAtTime(0.0, audio.ctx.currentTime, 0.06);
    }
    return;
  }

  if (!ensureAudio()) {
    btn.textContent = "Sound not available";
    btn.disabled = true;
    return;
  }

  const a = audio.ctx;
  a.resume?.();

  audio.enabled = true;
  btn.textContent = "Mute";
  setStatus("awake");

  audio.master.gain.cancelScheduledValues(a.currentTime);
  audio.master.gain.setTargetAtTime(0.28, a.currentTime, 0.08);
}

function updateAudio() {
  if (!audio.enabled || !audio.ctx) return;

  const a = audio.ctx;
  const t = a.currentTime;

  const motion = clamp01(pointer.speed * 1.4);
  const energy = clamp01(stats.meanV * 1.8);
  const texture = clamp01(Math.sqrt(stats.varV) * 6);

  const base = 90 + 220 * energy;
  const spread = 40 + 220 * texture;
  const bend = 12 + 90 * motion;

  const fA = base + spread * 0.18 + bend;
  const fB = base * 1.5 + spread * 0.12 - bend * 0.5;
  audio.oscA.frequency.setTargetAtTime(fA, t, 0.06);
  audio.oscB.frequency.setTargetAtTime(fB, t, 0.06);

  const cutoff = 420 + 2400 * clamp01(0.15 + 0.65 * texture + 0.35 * motion);
  audio.filter.frequency.setTargetAtTime(cutoff, t, 0.08);
  audio.filter.Q.setTargetAtTime(0.7 + 3.2 * texture, t, 0.08);

  const depth = 18 + 70 * motion;
  audio.lfoGain.gain.setTargetAtTime(depth, t, 0.12);
  audio.lfo.frequency.setTargetAtTime(0.08 + 0.22 * energy, t, 0.12);
}

function onPointerMove(ev) {
  const rect = canvas.getBoundingClientRect();
  const x = clamp01((ev.clientX - rect.left) / rect.width);
  const y = clamp01((ev.clientY - rect.top) / rect.height);

  const now = performance.now();
  const dt = Math.max(0.001, (now - lastPointerAt) / 1000);
  lastPointerAt = now;

  const dx = x - lastPointerPos.x;
  const dy = y - lastPointerPos.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const spd = dist / dt;

  pointer.x = x;
  pointer.y = y;
  pointer.speed = Math.max(pointer.speed, Math.min(1.5, spd * 0.55));
  lastPointerPos.x = x;
  lastPointerPos.y = y;
}

function onPointerDown() {
  pointer.down = true;
}

function onPointerUp() {
  pointer.down = false;
}

function installInput() {
  canvas.addEventListener("pointermove", onPointerMove, { passive: true });
  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture?.(ev.pointerId);
    onPointerDown();
    onPointerMove(ev);
  });
  window.addEventListener("pointerup", onPointerUp, { passive: true });

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "r" || ev.key === "R") {
      worker?.postMessage({ type: "reset", seed: Math.random() });
      setStatus(audio.enabled ? "awake" : "quiet");
    }
    if (ev.key === "h" || ev.key === "H") {
      setHelpHidden(!helpHidden);
    }
    if (ev.key === "m" || ev.key === "M") {
      setAudioEnabled(!audio.enabled);
    }
  });

  btn.addEventListener("click", () => setAudioEnabled(!audio.enabled));
}

function boot() {
  setHelpHidden(false);
  resize();
  chooseSimResolution();
  if (!ctx || !bctx) {
    fallback.active = true;
    fallback.t0 = performance.now();
    setStatus("no canvas");
    btn.textContent = "Sound not available";
    btn.disabled = true;
  } else {
    startWorker();
  }
  installInput();

  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    draw();
  };
  raf = requestAnimationFrame(loop);

  window.addEventListener(
    "resize",
    () => {
      resize();
    },
    { passive: true },
  );

  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) worker?.postMessage({ type: "pause" });
      else worker?.postMessage({ type: "resume" });
    },
    { passive: true },
  );
}

boot();
