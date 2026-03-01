const $ = (sel) => document.querySelector(sel);

const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

if (!ctx) {
  document.body.innerHTML =
    '<div style="padding:16px;font:14px system-ui;color:white;background:#070a10">Canvas is not available.</div>';
  throw new Error("2D canvas not available");
}

const controls = {
  feed: /** @type {HTMLInputElement} */ ($("#feed")),
  kill: /** @type {HTMLInputElement} */ ($("#kill")),
  diff: /** @type {HTMLInputElement} */ ($("#diff")),
  brush: /** @type {HTMLInputElement} */ ($("#brush")),
  rate: /** @type {HTMLInputElement} */ ($("#rate")),
  scale: /** @type {HTMLInputElement} */ ($("#scale")),
};

const vals = {
  feedVal: $("#feedVal"),
  killVal: $("#killVal"),
  diffVal: $("#diffVal"),
  brushVal: $("#brushVal"),
  rateVal: $("#rateVal"),
  scaleVal: $("#scaleVal"),
};

const btnRun = /** @type {HTMLButtonElement} */ ($("#toggleRun"));
const btnReset = /** @type {HTMLButtonElement} */ ($("#reset"));
const btnAudio = /** @type {HTMLButtonElement} */ ($("#toggleAudio"));

const storeKey = "ew8-yku:field-notes:v1";

/** @type {{feed:number,kill:number,diff:number,brush:number,rate:number,scale:number,audio:boolean}} */
const state = {
  feed: 0.036,
  kill: 0.062,
  diff: 1.0,
  brush: 18,
  rate: 6,
  scale: 2,
  audio: false,
};

try {
  const raw = localStorage.getItem(storeKey);
  if (raw) Object.assign(state, JSON.parse(raw));
} catch {
  // ignore
}

function persist() {
  try {
    localStorage.setItem(storeKey, JSON.stringify(state));
  } catch {
    // ignore
  }
}

function fmt(x, digits = 3) {
  if (typeof x !== "number" || !Number.isFinite(x)) return "";
  return x.toFixed(digits);
}

function bindControl(name, digits = 3) {
  const el = controls[name];
  const valEl = vals[`${name}Val`];

  if (name === "brush" || name === "rate" || name === "scale") {
    el.value = String(state[name] | 0);
    if (valEl) valEl.textContent = String(state[name] | 0);
  } else {
    el.value = String(state[name]);
    if (valEl) valEl.textContent = fmt(state[name], digits);
  }

  el.addEventListener("input", () => {
    if (name === "brush" || name === "rate" || name === "scale") {
      state[name] = Number.parseInt(el.value, 10) || 0;
      if (valEl) valEl.textContent = String(state[name] | 0);
    } else {
      state[name] = Number.parseFloat(el.value);
      if (valEl) valEl.textContent = fmt(state[name], digits);
    }
    persist();
    syncParams();
    if (name === "scale") requestResize();
  });
}

bindControl("feed", 3);
bindControl("kill", 3);
bindControl("diff", 2);
bindControl("brush", 0);
bindControl("rate", 0);
bindControl("scale", 0);

let running = true;
btnRun.addEventListener("click", () => {
  running = !running;
  btnRun.textContent = running ? "Pause" : "Run";
  if (running) requestAnimationFrame(loop);
});

btnReset.addEventListener("click", () => {
  worker.postMessage({ type: "reset" });
});

// Camera for pan and zoom.
const cam = {
  cx: 0,
  cy: 0,
  zoom: 1,
};

function clampZoom(z) {
  return Math.max(0.6, Math.min(4.0, z));
}

canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const delta = Math.sign(e.deltaY);
    const factor = delta > 0 ? 0.92 : 1.08;
    cam.zoom = clampZoom(cam.zoom * factor);
  },
  { passive: false },
);

let pointerDown = false;
let panMode = false;
let lastX = 0;
let lastY = 0;

function canvasPointToSim(x, y) {
  // Convert CSS pixel point into simulation pixel coordinates.
  const rect = canvas.getBoundingClientRect();
  const px = (x - rect.left) / rect.width;
  const py = (y - rect.top) / rect.height;

  const sx = (px - 0.5) / cam.zoom + 0.5 + cam.cx;
  const sy = (py - 0.5) / cam.zoom + 0.5 + cam.cy;

  return { sx, sy };
}

function seedFromEvent(clientX, clientY) {
  if (panMode) return;
  const { sx, sy } = canvasPointToSim(clientX, clientY);
  const x = Math.floor(sx * sim.w);
  const y = Math.floor(sy * sim.h);
  const r = Math.max(1, Math.floor(state.brush));
  worker.postMessage({ type: "seed", x, y, r });
}

canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointerDown = true;
  lastX = e.clientX;
  lastY = e.clientY;
  panMode = e.shiftKey;
  seedFromEvent(e.clientX, e.clientY);
});

canvas.addEventListener("pointermove", (e) => {
  if (!pointerDown) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;

  if (panMode) {
    // Pan is in normalized sim-space.
    const rect = canvas.getBoundingClientRect();
    cam.cx -= (dx / rect.width) * (1 / cam.zoom);
    cam.cy -= (dy / rect.height) * (1 / cam.zoom);
    cam.cx = Math.max(-0.5, Math.min(0.5, cam.cx));
    cam.cy = Math.max(-0.5, Math.min(0.5, cam.cy));
    return;
  }

  seedFromEvent(e.clientX, e.clientY);
});

canvas.addEventListener("pointerup", () => {
  pointerDown = false;
});

canvas.addEventListener("pointercancel", () => {
  pointerDown = false;
});

// Two-finger pan on touch.
let touchPan = null;
canvas.addEventListener(
  "touchstart",
  (e) => {
    if (e.touches.length === 2) {
      const a = e.touches[0];
      const b = e.touches[1];
      touchPan = {
        x: (a.clientX + b.clientX) * 0.5,
        y: (a.clientY + b.clientY) * 0.5,
      };
    }
  },
  { passive: true },
);

canvas.addEventListener(
  "touchmove",
  (e) => {
    if (!touchPan || e.touches.length !== 2) return;
    const a = e.touches[0];
    const b = e.touches[1];
    const x = (a.clientX + b.clientX) * 0.5;
    const y = (a.clientY + b.clientY) * 0.5;
    const dx = x - touchPan.x;
    const dy = y - touchPan.y;
    touchPan.x = x;
    touchPan.y = y;

    const rect = canvas.getBoundingClientRect();
    cam.cx -= (dx / rect.width) * (1 / cam.zoom);
    cam.cy -= (dy / rect.height) * (1 / cam.zoom);
    cam.cx = Math.max(-0.5, Math.min(0.5, cam.cx));
    cam.cy = Math.max(-0.5, Math.min(0.5, cam.cy));
  },
  { passive: true },
);

canvas.addEventListener(
  "touchend",
  () => {
    touchPan = null;
  },
  { passive: true },
);

// Worker + rendering.
const worker = new Worker("./sim-worker.js", { type: "module" });

const sim = {
  w: 0,
  h: 0,
  pending: false,
  lastActivity: 0,
  imageData: null,
};

const offscreen = document.createElement("canvas");
const offCtx = offscreen.getContext("2d", { alpha: false, desynchronized: true });

function syncParams() {
  worker.postMessage({
    type: "params",
    params: {
      feed: state.feed,
      kill: state.kill,
      diff: state.diff,
      brush: state.brush | 0,
      rate: state.rate | 0,
    },
  });
}

let resizeQueued = false;
function requestResize() {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => {
    resizeQueued = false;
    resizeCanvasAndSim();
  });
}

function chooseSimResolution() {
  const rect = canvas.getBoundingClientRect();
  const minSide = Math.min(rect.width, rect.height);
  const base = Math.max(220, Math.min(560, Math.floor(minSide / (state.scale || 2))));
  const aspect = rect.width / Math.max(1, rect.height);

  let w = Math.floor(base * aspect);
  let h = base;
  if (aspect < 1) {
    w = base;
    h = Math.floor(base / aspect);
  }

  w = Math.max(160, Math.min(900, w));
  h = Math.max(160, Math.min(900, h));

  // Keep divisible by 2 for cleaner scaling.
  w &= ~1;
  h &= ~1;
  return { w, h };
}

function resizeCanvasAndSim() {
  const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  const rect = canvas.getBoundingClientRect();
  const cw = Math.max(1, Math.floor(rect.width * dpr));
  const ch = Math.max(1, Math.floor(rect.height * dpr));

  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }

  const { w, h } = chooseSimResolution();
  sim.w = w;
  sim.h = h;
  sim.imageData = new ImageData(w, h);
  offscreen.width = w;
  offscreen.height = h;

  worker.postMessage({
    type: "init",
    w,
    h,
    params: {
      feed: state.feed,
      kill: state.kill,
      diff: state.diff,
      brush: state.brush | 0,
      rate: state.rate | 0,
    },
  });
}

window.addEventListener("resize", requestResize, { passive: true });
requestResize();

// Audio.
let audioCtx = null;
let osc = null;
let gain = null;
let filter = null;
let audioPrimed = false;

function updateAudioUI() {
  btnAudio.textContent = state.audio ? "Audio on" : "Audio off";
}

function setAudioEnabled(on) {
  state.audio = !!on;
  persist();
  updateAudioUI();

  if (!state.audio) {
    if (audioCtx && audioCtx.state !== "closed") {
      if (gain) gain.gain.setTargetAtTime(0.0, audioCtx.currentTime, 0.02);
    }
    return;
  }
}

updateAudioUI();
setAudioEnabled(state.audio);

async function primeAudio() {
  if (audioPrimed) return;
  audioPrimed = true;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    osc = audioCtx.createOscillator();
    filter = audioCtx.createBiquadFilter();
    gain = audioCtx.createGain();

    osc.type = "sine";
    osc.frequency.value = 78;
    filter.type = "lowpass";
    filter.frequency.value = 420;
    filter.Q.value = 0.8;
    gain.gain.value = 0.0;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start();
  } catch {
    state.audio = false;
    updateAudioUI();
  }
}

btnAudio.addEventListener("click", async () => {
  if (!state.audio) await primeAudio();
  setAudioEnabled(!state.audio);
});

canvas.addEventListener(
  "pointerdown",
  async () => {
    if (state.audio) await primeAudio();
    if (audioCtx && audioCtx.state === "suspended") {
      try {
        await audioCtx.resume();
      } catch {
        // ignore
      }
    }
  },
  { passive: true },
);

function driveAudio(activity) {
  if (!state.audio || !audioCtx || !osc || !gain || !filter) return;
  const t = audioCtx.currentTime;
  const a = Math.max(0, Math.min(1, activity * 1.8));
  const amp = 0.02 + 0.10 * a * a;
  const f = 90 + 260 * a;
  const cutoff = 260 + 1400 * a;
  gain.gain.setTargetAtTime(amp, t, 0.04);
  osc.frequency.setTargetAtTime(f, t, 0.06);
  filter.frequency.setTargetAtTime(cutoff, t, 0.06);
}

worker.onmessage = (ev) => {
  const msg = ev.data;
  if (!msg || typeof msg !== "object") return;

  if (msg.type === "frame") {
    sim.pending = false;
    sim.lastActivity = msg.activity || 0;
    if (sim.imageData && msg.buf) {
      sim.imageData.data.set(new Uint8ClampedArray(msg.buf));
    }
    return;
  }
};

function draw() {
  if (!sim.imageData) return;

  ctx.save();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;

  const sw = sim.w;
  const sh = sim.h;
  const scale = Math.min(canvas.width / sw, canvas.height / sh) * cam.zoom;
  const dw = sw * scale;
  const dh = sh * scale;
  const dx = (canvas.width - dw) * 0.5 - cam.cx * dw;
  const dy = (canvas.height - dh) * 0.5 - cam.cy * dh;

  if (offCtx) {
    offCtx.putImageData(sim.imageData, 0, 0);
    ctx.drawImage(offscreen, dx, dy, dw, dh);
  }

  // Subtle vignette
  const g = ctx.createRadialGradient(
    canvas.width * 0.5,
    canvas.height * 0.5,
    Math.min(canvas.width, canvas.height) * 0.15,
    canvas.width * 0.5,
    canvas.height * 0.5,
    Math.min(canvas.width, canvas.height) * 0.7,
  );
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.restore();
}

let lastTick = 0;
function loop(ts) {
  if (!running) return;

  const dt = ts - lastTick;
  lastTick = ts;

  // Request worker frame at a controlled pace.
  if (!sim.pending) {
    sim.pending = true;
    worker.postMessage({ type: "tick", dt });
  }

  draw();
  driveAudio(sim.lastActivity);
  requestAnimationFrame(loop);
}

// Kick off once we have a canvas size.
requestAnimationFrame(() => {
  syncParams();
  requestAnimationFrame(loop);
});
