const el = (id) => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element: ${id}`);
  return node;
};

const canvas = el("view");
const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
if (!ctx) throw new Error("2D canvas not available");

const simCanvas = document.createElement("canvas");
const simCtx = simCanvas.getContext("2d", { alpha: false });
if (!simCtx) throw new Error("2D canvas not available (sim)");

const ui = {
  mood: el("mood"),
  palette: el("palette"),
  flow: el("flow"),
  soft: el("soft"),
  btnHelp: el("btnHelp"),
  help: el("help"),
  btnSound: el("btnSound"),
  panel: el("panel"),
};

let worker = null;
try {
  worker = new Worker("./worker.js", { type: "module" });
} catch (err) {
  worker = { postMessage() {}, addEventListener() {} };
  ui.help.hidden = false;
  ui.btnHelp.setAttribute("aria-expanded", "true");
  ui.help.innerHTML =
    "<p>This browser cannot run the simulation worker. You can still view the canvas, but it will stay still.</p>";
}
let simW = 0;
let simH = 0;
let paused = false;
let soft = true;
let lastFrame = null; // { w, h, buffer }
let lastMean = 0;

let paintDown = false;
let paintStrength = 1;
let lastPaintAt = 0;

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function computeSimSize(viewW, viewH) {
  const aspect = viewW / Math.max(1, viewH);
  const base = clamp(Math.round(Math.sqrt(viewW * viewH) / 3.1), 190, 320);
  let h = base;
  let w = Math.round(base * aspect);

  w = clamp(w, 220, 440);
  h = clamp(h, 180, 320);

  const maxCells = 110_000;
  const cells = w * h;
  if (cells > maxCells) {
    const s = Math.sqrt(maxCells / cells);
    w = Math.max(180, Math.round(w * s));
    h = Math.max(160, Math.round(h * s));
  }
  return { w, h };
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  const vw = Math.max(1, rect.width);
  const vh = Math.max(1, rect.height);
  const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  canvas.width = Math.round(vw * dpr);
  canvas.height = Math.round(vh * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const next = computeSimSize(vw, vh);
  if (next.w !== simW || next.h !== simH) {
    simW = next.w;
    simH = next.h;
    simCanvas.width = simW;
    simCanvas.height = simH;
    worker.postMessage({ type: "resize", w: simW, h: simH });
  }
}

let resizeQueued = false;
function queueResize() {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => {
    resizeQueued = false;
    resize();
  });
}

window.addEventListener("resize", queueResize, { passive: true });
queueResize();

function setMood(value) {
  worker.postMessage({ type: "mood", value });
}

function setPalette(value) {
  worker.postMessage({ type: "palette", value });
}

function setFlow(value) {
  worker.postMessage({ type: "flow", value });
}

function setPaused(value) {
  paused = value;
  worker.postMessage({ type: "paused", value: paused });
}

function resetField() {
  worker.postMessage({ type: "reset" });
}

ui.mood.addEventListener("change", () => setMood(ui.mood.value));
ui.palette.addEventListener("change", () => setPalette(ui.palette.value));
ui.flow.addEventListener("input", () => setFlow(parseFloat(ui.flow.value)));

ui.soft.addEventListener("change", () => {
  soft = !!ui.soft.checked;
});

ui.btnHelp.addEventListener("click", () => {
  const open = ui.help.hidden;
  ui.help.hidden = !open;
  ui.btnHelp.setAttribute("aria-expanded", String(open));
});

function moodFromNumber(n) {
  if (n === 1) return "quiet";
  if (n === 2) return "tide";
  if (n === 3) return "spark";
  if (n === 4) return "veil";
  return null;
}

window.addEventListener("keydown", (e) => {
  if (e.key === " " || e.code === "Space") {
    e.preventDefault();
    setPaused(!paused);
    return;
  }
  if (e.key === "r" || e.key === "R") {
    resetField();
    return;
  }
  const d = Number(e.key);
  if (Number.isFinite(d)) {
    const m = moodFromNumber(d);
    if (m) {
      ui.mood.value = m;
      setMood(m);
    }
  }
});

function clientToSim(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const u = (clientX - rect.left) / Math.max(1, rect.width);
  const v = (clientY - rect.top) / Math.max(1, rect.height);
  const x = clamp(Math.floor(u * simW), 0, simW - 1);
  const y = clamp(Math.floor(v * simH), 0, simH - 1);
  return { x, y };
}

function paintAt(clientX, clientY, strength) {
  if (!simW || !simH) return;
  const now = performance.now();
  if (now - lastPaintAt < 8) return;
  lastPaintAt = now;

  const { x, y } = clientToSim(clientX, clientY);
  const r = clamp(Math.round(Math.min(simW, simH) * 0.045), 6, 26);
  worker.postMessage({ type: "paint", x, y, r, strength });
}

canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  paintDown = true;
  paintStrength = e.shiftKey ? 2.2 : 1.0;
  paintAt(e.clientX, e.clientY, paintStrength);
});

canvas.addEventListener("pointermove", (e) => {
  if (!paintDown) return;
  paintAt(e.clientX, e.clientY, paintStrength);
});

canvas.addEventListener("pointerup", () => {
  paintDown = false;
});
canvas.addEventListener("pointercancel", () => {
  paintDown = false;
});

const audioState = {
  on: false,
  ctx: null,
  gain: null,
  osc: null,
  noise: null,
  filter: null,
};

function stopSound() {
  audioState.on = false;
  ui.btnSound.setAttribute("aria-pressed", "false");

  try {
    if (audioState.noise) audioState.noise.stop();
  } catch {}
  try {
    if (audioState.osc) audioState.osc.stop();
  } catch {}

  audioState.noise = null;
  audioState.osc = null;
  audioState.gain = null;
  audioState.filter = null;

  const c = audioState.ctx;
  audioState.ctx = null;
  if (c && typeof c.close === "function") c.close();
}

function startSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (audioState.ctx) return;

  const c = new AC();

  const gain = c.createGain();
  gain.gain.value = 0.0001;

  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 700;
  filter.Q.value = 0.85;

  const osc = c.createOscillator();
  osc.type = "sine";
  osc.frequency.value = 120;

  const noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const ch = noiseBuf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * 0.35;
  const noise = c.createBufferSource();
  noise.buffer = noiseBuf;
  noise.loop = true;

  osc.connect(filter);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(c.destination);

  osc.start();
  noise.start();

  audioState.ctx = c;
  audioState.gain = gain;
  audioState.filter = filter;
  audioState.osc = osc;
  audioState.noise = noise;
  audioState.on = true;
  ui.btnSound.setAttribute("aria-pressed", "true");
}

function updateSound(meanV) {
  if (!audioState.on || !audioState.ctx || !audioState.gain || !audioState.filter || !audioState.osc)
    return;

  const c = audioState.ctx;
  const t = c.currentTime;
  const x = clamp(meanV, 0, 1);
  const gainTarget = 0.002 + x * x * 0.06;
  const cutoff = 480 + x * 2200;
  const pitch = 70 + x * 190;

  audioState.gain.gain.setTargetAtTime(gainTarget, t, 0.06);
  audioState.filter.frequency.setTargetAtTime(cutoff, t, 0.08);
  audioState.osc.frequency.setTargetAtTime(pitch, t, 0.07);
}

ui.btnSound.addEventListener("click", async () => {
  if (audioState.on) {
    stopSound();
    return;
  }
  startSound();
  if (audioState.ctx && audioState.ctx.state === "suspended") {
    try {
      await audioState.ctx.resume();
    } catch {}
  }
});

worker.addEventListener("message", (e) => {
  const msg = e.data;
  if (!msg || typeof msg !== "object") return;
  if (msg.type === "frame") {
    lastFrame = { w: msg.w, h: msg.h, buffer: msg.buffer };
    lastMean = msg.meanV || 0;
    updateSound(lastMean);
  }
});

function drawVignette(vw, vh) {
  const g = ctx.createRadialGradient(vw * 0.55, vh * 0.55, 0, vw * 0.55, vh * 0.55, Math.max(vw, vh));
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.36)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, vw, vh);
}

function loop() {
  requestAnimationFrame(loop);
  const rect = canvas.getBoundingClientRect();
  const vw = Math.max(1, rect.width);
  const vh = Math.max(1, rect.height);

  ctx.imageSmoothingEnabled = soft;
  ctx.clearRect(0, 0, vw, vh);

  if (lastFrame && lastFrame.w && lastFrame.h && lastFrame.buffer) {
    const pix = new Uint8ClampedArray(lastFrame.buffer);
    const img = new ImageData(pix, lastFrame.w, lastFrame.h);
    simCtx.putImageData(img, 0, 0);
    ctx.drawImage(simCanvas, 0, 0, vw, vh);
  } else {
    ctx.fillStyle = "#07070a";
    ctx.fillRect(0, 0, vw, vh);
  }

  drawVignette(vw, vh);
}

setMood(ui.mood.value);
setPalette(ui.palette.value);
setFlow(parseFloat(ui.flow.value));
setPaused(false);

loop();
