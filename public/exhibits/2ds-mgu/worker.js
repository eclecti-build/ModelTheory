import { createEngine } from "./engine.js";

/** @type {OffscreenCanvas|null} */
let canvas = null;
/** @type {CanvasRenderingContext2D|null} */
let ctx = null;

let engine = null;
let running = false;
let last = 0;
let rafTimer = 0;
let metricTimer = 0;

let W = 0;
let H = 0;
let DPR = 1;

function now() {
  return performance.now();
}

function clearTimers() {
  if (rafTimer) clearTimeout(rafTimer);
  rafTimer = 0;
  if (metricTimer) clearTimeout(metricTimer);
  metricTimer = 0;
}

function scheduleLoop() {
  rafTimer = setTimeout(loop, 16);
}

function setTransform() {
  if (!ctx) return;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
}

function setSize(width, height, dpr) {
  W = Math.max(1, width | 0);
  H = Math.max(1, height | 0);
  DPR = Math.max(1, dpr || 1);

  if (canvas) {
    canvas.width = Math.max(1, Math.floor(W * DPR));
    canvas.height = Math.max(1, Math.floor(H * DPR));
  }
  setTransform();

  if (engine) engine.resize({ width: W, height: H, dpr: DPR });
}

function draw(state) {
  if (!ctx) return;

  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "rgba(7, 7, 10, 0.08)";
  ctx.fillRect(0, 0, W, H);

  ctx.globalCompositeOperation = "lighter";
  const n = state.particleCount;
  const px = state.px;
  const py = state.py;
  const vx = state.vx;
  const vy = state.vy;
  const hue = state.hue;

  for (let i = 0; i < n; i++) {
    const x = px[i];
    const y = py[i];
    const sp = Math.hypot(vx[i], vy[i]);
    const a = Math.min(0.9, 0.14 + sp * 0.18);
    const lw = 0.8 + sp * 0.6;
    ctx.strokeStyle = `hsla(${hue[i]}, 90%, 66%, ${a})`;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - vx[i] * 1.8, y - vy[i] * 1.8);
    ctx.stroke();
  }
}

function postMetrics(state) {
  self.postMessage({
    type: "metrics",
    energy: state.energy,
    heatMean: state.heatMean,
    w: W,
    h: H,
    dpr: DPR,
  });
}

function loop() {
  if (!running || !engine) return;

  const t = now();
  const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000));
  last = t;

  const state = engine.step(dt);
  draw(state);

  if (!metricTimer) {
    metricTimer = setTimeout(() => {
      metricTimer = 0;
      try {
        postMetrics(state);
      } catch {
        // ignore
      }
    }, 120);
  }

  scheduleLoop();
}

self.onmessage = (ev) => {
  const msg = ev.data || {};
  if (msg.type === "init") {
    canvas = msg.canvas || null;
    if (!canvas) return;
    ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
    if (!ctx) return;

    engine = createEngine({
      width: msg.width,
      height: msg.height,
      dpr: msg.dpr,
      particleCount: msg.particleCount ?? 2800,
      gridScale: msg.gridScale ?? 9,
      seed: msg.seed ?? 1337,
    });

    setSize(msg.width, msg.height, msg.dpr);

    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#07070a";
    ctx.fillRect(0, 0, W, H);

    running = true;
    last = now();
    clearTimers();
    scheduleLoop();

    self.postMessage({ type: "ready" });
    return;
  }

  if (msg.type === "resize") {
    setSize(msg.width, msg.height, msg.dpr);
    return;
  }

  if (msg.type === "pointer" && engine) {
    engine.pointer(msg);
    return;
  }

  if (msg.type === "reset" && engine) {
    engine.reset();
    if (ctx) {
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#07070a";
      ctx.fillRect(0, 0, W, H);
    }
    return;
  }

  if (msg.type === "pause") {
    running = false;
    clearTimers();
    return;
  }

  if (msg.type === "resume") {
    if (!engine) return;
    if (running) return;
    running = true;
    last = now();
    clearTimers();
    scheduleLoop();
  }
};

