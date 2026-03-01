import { createEngine } from "./engine.js";

const canvasMain = document.getElementById("c");
const stage = document.getElementById("stage");
const statusEl = document.getElementById("status");
const btnSound = document.getElementById("sound");
const btnReset = document.getElementById("reset");
const btnHelp = document.getElementById("help");
const helpPanel = document.getElementById("helpPanel");
const hud = document.getElementById("hud");

const state = {
  dpr: Math.min(2, Math.max(1, window.devicePixelRatio || 1)),
  w: 1,
  h: 1,
  useWorker: false,
  ready: false,
  energy: 0,
  heatMean: 0,
};

let worker = null;
let offscreen = null;
let canvasWorker = null;
let engine = null;
let ctx = null;
let running = true;
let last = performance.now();
let metricTick = 0;

const pointers = new Map();

function setStatus(text) {
  statusEl.textContent = text;
}

function prefersReducedMotion() {
  return (
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function sizeFromStage() {
  const r = stage.getBoundingClientRect();
  const w = Math.max(1, Math.floor(r.width));
  const h = Math.max(1, Math.floor(r.height));
  return { w, h };
}

function resizeCanvas() {
  const { w, h } = sizeFromStage();
  state.w = w;
  state.h = h;
  state.dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));

  if (state.useWorker && worker) {
    worker.postMessage({ type: "resize", width: w, height: h, dpr: state.dpr });
    return;
  }

  if (!ctx) return;
  canvasMain.width = Math.max(1, Math.floor(w * state.dpr));
  canvasMain.height = Math.max(1, Math.floor(h * state.dpr));
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  if (engine) engine.resize({ width: w, height: h, dpr: state.dpr });
}

function setHelp(open) {
  helpPanel.style.display = open ? "block" : "none";
  btnHelp.setAttribute("aria-expanded", open ? "true" : "false");
  try {
    localStorage.setItem("2ds-mgu-help", open ? "1" : "0");
  } catch {
    // ignore
  }
}

function initHelp() {
  let open = true;
  try {
    const v = localStorage.getItem("2ds-mgu-help");
    if (v === "0") open = false;
  } catch {
    // ignore
  }
  setHelp(open);
  btnHelp.addEventListener("click", () => setHelp(helpPanel.style.display === "none"));
}

function normalizePointerEvent(e) {
  const r = stage.getBoundingClientRect();
  const x = e.clientX - r.left;
  const y = e.clientY - r.top;
  const pressure =
    typeof e.pressure === "number" && e.pressure > 0 ? e.pressure : e.buttons ? 0.65 : 0;
  return { x, y, pressure };
}

function sendPointer(kind, e) {
  const id = String(e.pointerId ?? "0");
  const { x, y, pressure } = normalizePointerEvent(e);
  const down = kind === "down" || (kind === "move" && (e.buttons & 1) === 1);
  pointers.set(id, { x, y, down, pressure });

  const msg = { type: "pointer", id, kind, x, y, down, pressure };

  if (state.useWorker && worker) {
    worker.postMessage(msg);
  } else if (engine) {
    engine.pointer(msg);
  }
}

function installPointerHandlers() {
  stage.addEventListener(
    "pointerdown",
    (e) => {
      if (e.pointerType === "touch" && e.isPrimary === false) return;
      stage.setPointerCapture(e.pointerId);
      sendPointer("down", e);
      e.preventDefault();
    },
    { passive: false }
  );

  stage.addEventListener(
    "pointermove",
    (e) => {
      sendPointer("move", e);
    },
    { passive: true }
  );

  stage.addEventListener(
    "pointerup",
    (e) => {
      sendPointer("up", e);
    },
    { passive: true }
  );

  stage.addEventListener(
    "pointercancel",
    (e) => {
      sendPointer("cancel", e);
    },
    { passive: true }
  );
}

function tryWorker() {
  if (!("Worker" in window)) return false;
  if (!canvasMain.transferControlToOffscreen) return false;
  try {
    worker = new Worker("./worker.js", { type: "module" });
  } catch {
    return false;
  }

  canvasWorker = document.createElement("canvas");
  canvasWorker.className = "canvasLayer";
  canvasWorker.id = "cw";
  canvasWorker.setAttribute("aria-hidden", "true");
  stage.insertBefore(canvasWorker, hud);

  let off;
  try {
    off = canvasWorker.transferControlToOffscreen();
  } catch {
    canvasWorker.remove();
    canvasWorker = null;
    worker.terminate();
    worker = null;
    return false;
  }
  offscreen = off;

  canvasMain.style.display = "none";
  const { w, h } = sizeFromStage();
  state.useWorker = true;

  worker.onmessage = (ev) => {
    const msg = ev.data || {};
    if (msg.type === "ready") {
      state.ready = true;
      setStatus("Ready. Drag to draw.");
      return;
    }
    if (msg.type === "metrics") {
      state.energy = msg.energy || 0;
      state.heatMean = msg.heatMean || 0;
      return;
    }
  };

  worker.onerror = () => {
    setStatus("Worker failed. Falling back.");
    stopWorker();
    startMainThread();
  };

  worker.postMessage(
    {
      type: "init",
      canvas: offscreen,
      width: w,
      height: h,
      dpr: state.dpr,
      particleCount: prefersReducedMotion() ? 1600 : 2800,
      gridScale: 9,
      seed: 1337,
    },
    [offscreen]
  );

  setStatus("Starting worker.");
  return true;
}

function stopWorker() {
  state.useWorker = false;
  state.ready = false;
  if (worker) {
    try {
      worker.postMessage({ type: "pause" });
      worker.terminate();
    } catch {
      // ignore
    }
  }
  worker = null;
  offscreen = null;
  if (canvasWorker) {
    try {
      canvasWorker.remove();
    } catch {
      // ignore
    }
  }
  canvasWorker = null;
  canvasMain.style.display = "block";
}

function startMainThread() {
  ctx = canvasMain.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) {
    setStatus("Canvas 2D context not available.");
    return;
  }

  const { w, h } = sizeFromStage();
  state.w = w;
  state.h = h;
  canvasMain.width = Math.max(1, Math.floor(w * state.dpr));
  canvasMain.height = Math.max(1, Math.floor(h * state.dpr));
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

  engine = createEngine({
    width: w,
    height: h,
    dpr: state.dpr,
    particleCount: prefersReducedMotion() ? 1600 : 2800,
    gridScale: 9,
    seed: 1337,
  });

  ctx.fillStyle = "#07070a";
  ctx.fillRect(0, 0, w, h);

  setStatus("Ready. Drag to draw.");
  state.ready = true;
  last = performance.now();
  requestAnimationFrame(loopMain);
}

function loopMain() {
  if (!running || !engine || !ctx) return;
  const t = performance.now();
  const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000));
  last = t;

  const s = engine.step(dt);

  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "rgba(7, 7, 10, 0.08)";
  ctx.fillRect(0, 0, state.w, state.h);
  ctx.globalCompositeOperation = "lighter";

  const n = s.particleCount;
  for (let i = 0; i < n; i++) {
    const x = s.px[i];
    const y = s.py[i];
    const sp = Math.hypot(s.vx[i], s.vy[i]);
    const a = Math.min(0.9, 0.14 + sp * 0.18);
    const lw = 0.8 + sp * 0.6;
    ctx.strokeStyle = `hsla(${s.hue[i]}, 90%, 66%, ${a})`;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - s.vx[i] * 1.8, y - s.vy[i] * 1.8);
    ctx.stroke();
  }

  state.energy = s.energy;
  state.heatMean = s.heatMean;

  requestAnimationFrame(loopMain);
}

function reset() {
  if (state.useWorker && worker) {
    worker.postMessage({ type: "reset" });
    return;
  }
  if (engine && ctx) {
    engine.reset();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#07070a";
    ctx.fillRect(0, 0, state.w, state.h);
  }
}

btnReset.addEventListener("click", reset);

function formatMetrics() {
  const e = state.energy;
  const h = state.heatMean;
  if (!state.ready) return "";
  return `Energy ${e.toFixed(2)}  Field ${h.toFixed(2)}`;
}

function loopStatus() {
  metricTick++;
  if (metricTick % 14 === 0) setStatus(formatMetrics() || "Ready. Drag to draw.");
  requestAnimationFrame(loopStatus);
}

window.addEventListener("resize", () => resizeCanvas(), { passive: true });
document.addEventListener("visibilitychange", () => {
  const visible = document.visibilityState === "visible";
  running = visible;
  if (state.useWorker && worker) worker.postMessage({ type: visible ? "resume" : "pause" });
  if (visible && !state.useWorker && engine && ctx) {
    last = performance.now();
    requestAnimationFrame(loopMain);
  }
});

installPointerHandlers();
initHelp();

if (!tryWorker()) startMainThread();
resizeCanvas();
requestAnimationFrame(loopStatus);

// Sound
let audio = null;
let soundOn = false;

function setSoundButton() {
  btnSound.textContent = `Sound: ${soundOn ? "on" : "off"}`;
  btnSound.setAttribute("aria-pressed", soundOn ? "true" : "false");
}

function makeAudio() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  const ac = new AudioCtx();

  const gain = ac.createGain();
  gain.gain.value = 0.0;
  gain.connect(ac.destination);

  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 600;
  filter.Q.value = 0.7;
  filter.connect(gain);

  const o1 = ac.createOscillator();
  o1.type = "sine";
  o1.frequency.value = 110;
  o1.connect(filter);
  o1.start();

  const o2 = ac.createOscillator();
  o2.type = "triangle";
  o2.frequency.value = 220;
  o2.detune.value = -7;
  o2.connect(filter);
  o2.start();

  return { ac, gain, filter, o1, o2 };
}

function updateAudio() {
  if (!audio || !soundOn) return;
  const e = clamp(state.energy, 0, 2.5);
  const h = clamp(state.heatMean, 0, 3.0);
  const targetGain = clamp(0.02 + e * 0.03 + h * 0.01, 0, 0.14);
  const targetCutoff = 260 + e * 900 + h * 140;
  const targetPitch = 88 + e * 70;

  const t = audio.ac.currentTime;
  audio.gain.gain.setTargetAtTime(targetGain, t, 0.08);
  audio.filter.frequency.setTargetAtTime(targetCutoff, t, 0.09);
  audio.o1.frequency.setTargetAtTime(targetPitch, t, 0.08);
  audio.o2.frequency.setTargetAtTime(targetPitch * 2, t, 0.08);

  requestAnimationFrame(updateAudio);
}

function toggleSound() {
  if (!soundOn) {
    if (!audio) audio = makeAudio();
    if (!audio) {
      setStatus("Web Audio not available.");
      return;
    }
    audio.ac.resume().catch(() => {});
    soundOn = true;
    setSoundButton();
    try {
      localStorage.setItem("2ds-mgu-sound", "1");
    } catch {
      // ignore
    }
    requestAnimationFrame(updateAudio);
    return;
  }

  soundOn = false;
  setSoundButton();
  try {
    localStorage.setItem("2ds-mgu-sound", "0");
  } catch {
    // ignore
  }
  if (audio) {
    const t = audio.ac.currentTime;
    audio.gain.gain.setTargetAtTime(0, t, 0.06);
  }
}

function initSoundPref() {
  try {
    const v = localStorage.getItem("2ds-mgu-sound");
    if (v === "1") {
      setStatus("Sound is ready. Click Sound to start.");
    }
  } catch {
    // ignore
  }
  setSoundButton();
}

btnSound.addEventListener("click", toggleSound);
initSoundPref();

function clamp(x, a, b) {
  return Math.min(b, Math.max(a, x));
}

