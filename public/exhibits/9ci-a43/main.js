const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
const startBtn = /** @type {HTMLButtonElement} */ ($("#start"));
const energyEl = /** @type {HTMLInputElement} */ ($("#energy"));
const grainEl = /** @type {HTMLInputElement} */ ($("#grain"));
const trailsEl = /** @type {HTMLInputElement} */ ($("#trails"));
const muteEl = /** @type {HTMLInputElement} */ ($("#mute"));
const statusEl = /** @type {HTMLDivElement} */ ($("#status"));

/** @typedef {{x:number,y:number,down:boolean,quiet:boolean}} Pointer */

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function now() {
  return performance.now();
}

function supportsAudio() {
  return !!(window.AudioContext || window.webkitAudioContext);
}

function loadPrefs() {
  try {
    const raw = localStorage.getItem("mt-9ci-a43");
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function savePrefs(p) {
  try {
    localStorage.setItem("mt-9ci-a43", JSON.stringify(p));
  } catch {
    // ignore
  }
}

class AudioEngine {
  constructor() {
    /** @type {AudioContext|null} */
    this.ctx = null;
    /** @type {GainNode|null} */
    this.master = null;
    /** @type {BiquadFilterNode|null} */
    this.filter = null;
    /** @type {OscillatorNode|null} */
    this.oscA = null;
    /** @type {OscillatorNode|null} */
    this.oscB = null;
    /** @type {GainNode|null} */
    this.droneGain = null;
    this.muted = false;
    this.started = false;
    this.lastClickAt = 0;
  }

  async start() {
    if (this.started) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    this.ctx = new AC();
    await this.ctx.resume();

    this.master = this.ctx.createGain();
    this.master.gain.value = 0.65;

    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = 900;
    this.filter.Q.value = 0.6;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.0;

    this.oscA = this.ctx.createOscillator();
    this.oscB = this.ctx.createOscillator();
    this.oscA.type = "sine";
    this.oscB.type = "triangle";
    this.oscA.frequency.value = 110;
    this.oscB.frequency.value = 165;

    this.oscA.connect(this.droneGain);
    this.oscB.connect(this.droneGain);
    this.droneGain.connect(this.filter);
    this.filter.connect(this.master);
    this.master.connect(this.ctx.destination);

    this.oscA.start();
    this.oscB.start();

    this.started = true;
    this.setMuted(this.muted);
  }

  setMuted(m) {
    this.muted = !!m;
    if (!this.master) return;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.65, this.master.context.currentTime, 0.03);
  }

  /**
   * @param {{activity:number, energy:number, grain:number, pointer:Pointer}} s
   */
  update(s) {
    if (!this.started || !this.ctx || !this.filter || !this.droneGain || !this.oscA || !this.oscB) return;
    const t = this.ctx.currentTime;
    const a = clamp01(s.activity);
    const e = clamp01(s.energy);
    const g = clamp01(s.grain);

    const base = lerp(80, 170, e);
    const spread = lerp(0.9, 2.1, g);
    const px = clamp01(s.pointer.x);
    const py = clamp01(s.pointer.y);

    const fA = base * (1 + 0.25 * (px - 0.5)) * (1 + 0.55 * a);
    const fB = base * spread * (1 + 0.25 * (0.5 - py)) * (1 + 0.35 * a);
    this.oscA.frequency.setTargetAtTime(fA, t, 0.05);
    this.oscB.frequency.setTargetAtTime(fB, t, 0.05);

    const cutoff = lerp(420, 4800, Math.pow(a, 0.75) * (0.35 + 0.65 * e));
    this.filter.frequency.setTargetAtTime(cutoff, t, 0.06);

    const targetDrone = this.muted ? 0 : lerp(0.001, 0.11, Math.pow(a, 0.8) * (0.2 + 0.8 * e));
    this.droneGain.gain.setTargetAtTime(targetDrone, t, 0.08);

    if (s.pointer.down && !s.pointer.quiet) {
      this.maybeClick(lerp(0.18, 0.6, e) * (0.15 + 0.85 * a), g);
    }
  }

  maybeClick(amount, grain) {
    if (!this.started || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    if (t - this.lastClickAt < lerp(0.06, 0.14, 1 - grain)) return;
    this.lastClickAt = t;

    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "square";

    const f = 260 + 880 * Math.random();
    o.frequency.value = f;
    g.gain.value = 0.0;

    o.connect(g);
    g.connect(this.master);

    const a = Math.max(0.0001, Math.min(0.25, amount));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(a, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);

    o.start(t);
    o.stop(t + 0.07);
  }
}

class FieldWorker {
  constructor(n) {
    this.n = n;
    this.worker = null;
    this.positions = new Float32Array(n * 2);
    this.activity = 0;
    this.ready = false;
    this._lastMessageAt = 0;
  }

  start() {
    if (!("Worker" in window)) return false;
    try {
      this.worker = new Worker("./worker.js");
    } catch {
      return false;
    }
    this.worker.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || msg.type !== "state") return;
      if (msg.positions instanceof ArrayBuffer) {
        this.positions = new Float32Array(msg.positions);
      }
      if (typeof msg.activity === "number") this.activity = msg.activity;
      this.ready = true;
      this._lastMessageAt = now();
    };
    this.worker.postMessage({ type: "init", n: this.n, seed: (Math.random() * 1e9) | 0 });
    return true;
  }

  resize(w, h, dpr) {
    if (!this.worker) return;
    this.worker.postMessage({ type: "resize", w, h, dpr });
  }

  updateParams(params) {
    if (!this.worker) return;
    this.worker.postMessage({ type: "params", ...params });
  }

  alive() {
    if (!this.worker) return false;
    return now() - this._lastMessageAt < 1200;
  }
}

class FieldLocal {
  constructor(n) {
    this.n = n;
    this.positions = new Float32Array(n * 2);
    this.vel = new Float32Array(n * 2);
    this.activity = 0;
    this.w = 1;
    this.h = 1;
    this.dpr = 1;
    this.seed = (Math.random() * 1e9) | 0;
    this.energy = 0.55;
    this.grain = 0.45;
    this.pointer = { x: 0.5, y: 0.5, down: false, quiet: false };
    this._init();
  }

  _rand() {
    this.seed = (1664525 * this.seed + 1013904223) >>> 0;
    return this.seed / 2 ** 32;
  }

  _init() {
    for (let i = 0; i < this.n; i++) {
      const a = this._rand() * Math.PI * 2;
      const r = 0.18 + 0.32 * Math.pow(this._rand(), 0.7);
      const x = 0.5 + Math.cos(a) * r;
      const y = 0.5 + Math.sin(a) * r;
      this.positions[i * 2 + 0] = x;
      this.positions[i * 2 + 1] = y;
      this.vel[i * 2 + 0] = (this._rand() - 0.5) * 0.002;
      this.vel[i * 2 + 1] = (this._rand() - 0.5) * 0.002;
    }
  }

  resize(w, h, dpr) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
  }

  updateParams({ energy, grain, pointer }) {
    this.energy = energy;
    this.grain = grain;
    this.pointer = pointer;
  }

  step(dt) {
    const e = clamp01(this.energy);
    const g = clamp01(this.grain);
    const px = this.pointer.x;
    const py = this.pointer.y;
    const down = this.pointer.down;
    const quiet = this.pointer.quiet;

    const pull = lerp(0.6, 2.8, e);
    const noise = lerp(0.2, 1.6, g);
    const drag = lerp(0.982, 0.93, e);

    let act = 0;
    for (let i = 0; i < this.n; i++) {
      const ix = i * 2 + 0;
      const iy = i * 2 + 1;

      let x = this.positions[ix];
      let y = this.positions[iy];
      let vx = this.vel[ix];
      let vy = this.vel[iy];

      const cx = 0.5 - x;
      const cy = 0.5 - y;
      vx += cx * 0.00035 * pull * dt;
      vy += cy * 0.00035 * pull * dt;

      if (down) {
        const dx = px - x;
        const dy = py - y;
        const d2 = dx * dx + dy * dy + 1e-5;
        const inv = 1 / d2;
        const s = (quiet ? -1 : 1) * 0.0009 * pull * dt;
        vx += dx * inv * s;
        vy += dy * inv * s;
      }

      vx += (this._rand() - 0.5) * 0.0005 * noise * dt;
      vy += (this._rand() - 0.5) * 0.0005 * noise * dt;

      vx *= drag;
      vy *= drag;

      x += vx * dt * 60;
      y += vy * dt * 60;

      if (x < 0) {
        x = 0;
        vx *= -0.7;
      } else if (x > 1) {
        x = 1;
        vx *= -0.7;
      }
      if (y < 0) {
        y = 0;
        vy *= -0.7;
      } else if (y > 1) {
        y = 1;
        vy *= -0.7;
      }

      this.positions[ix] = x;
      this.positions[iy] = y;
      this.vel[ix] = vx;
      this.vel[iy] = vy;

      act += Math.min(1, Math.hypot(vx, vy) * 260);
    }

    this.activity = act / this.n;
  }
}

function setStatus(s) {
  statusEl.textContent = s || "";
}

function fitCanvas() {
  const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return { w, h, dpr };
}

function pointerFromEvent(ev) {
  const rect = canvas.getBoundingClientRect();
  const x = (ev.clientX - rect.left) / rect.width;
  const y = (ev.clientY - rect.top) / rect.height;
  return { x: clamp01(x), y: clamp01(y) };
}

const prefs = loadPrefs() || {};
if (typeof prefs.energy === "number") energyEl.value = String(Math.round(clamp01(prefs.energy) * 100));
if (typeof prefs.grain === "number") grainEl.value = String(Math.round(clamp01(prefs.grain) * 100));
if (typeof prefs.trails === "boolean") trailsEl.checked = prefs.trails;
if (typeof prefs.mute === "boolean") muteEl.checked = prefs.mute;

/** @type {Pointer} */
const pointer = { x: 0.5, y: 0.5, down: false, quiet: false };
let pointerPrev = { x: pointer.x, y: pointer.y };

const n = 360;
const fw = new FieldWorker(n);
const useWorker = fw.start();
const fl = useWorker ? null : new FieldLocal(n);

const audio = new AudioEngine();
audio.muted = muteEl.checked;

let running = false;
let last = now();

function readUi() {
  const energy = clamp01(Number(energyEl.value) / 100);
  const grain = clamp01(Number(grainEl.value) / 100);
  const trails = !!trailsEl.checked;
  const muted = !!muteEl.checked;
  audio.setMuted(muted);
  savePrefs({ energy, grain, trails, mute: muted });
  return { energy, grain, trails, muted };
}

function pushParams(extra = {}) {
  const { energy, grain } = readUi();
  const params = { energy, grain, pointer: { ...pointer }, ...extra };
  if (useWorker) fw.updateParams(params);
  else fl?.updateParams(params);
}

function draw(positions, activity, trails) {
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  if (!trails) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#070814";
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = "rgba(7, 8, 20, 0.18)";
    ctx.fillRect(0, 0, w, h);
  }

  const a = clamp01(activity);
  const glow = lerp(0.08, 0.26, Math.pow(a, 0.75));
  const r = lerp(1.0, 2.8, Math.pow(a, 0.8));

  const mx = pointer.x * w;
  const my = pointer.y * h;
  const down = pointer.down;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineWidth = 1;
  ctx.strokeStyle = `rgba(110, 150, 255, ${glow})`;
  ctx.fillStyle = `rgba(210, 230, 255, ${lerp(0.18, 0.42, a)})`;

  for (let i = 0; i < positions.length; i += 2) {
    const x = positions[i + 0] * w;
    const y = positions[i + 1] * h;

    const dx = x - mx;
    const dy = y - my;
    const d = Math.hypot(dx, dy);
    const hot = down ? Math.exp(-d * d / (w * w * 0.004)) : 0;
    const rr = r + 2.2 * hot;

    ctx.beginPath();
    ctx.arc(x, y, rr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = lerp(0.22, 0.55, a);
  ctx.beginPath();
  ctx.arc(mx, my, down ? lerp(10, 46, a) : lerp(8, 22, a), 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function tick() {
  const t = now();
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;

  const { energy, grain, trails } = readUi();

  if (!useWorker && fl) {
    fl.updateParams({ energy, grain, pointer: { ...pointer } });
    fl.step(dt * 60);
  }

  const positions = useWorker ? fw.positions : fl.positions;
  const activity = useWorker ? fw.activity : fl.activity;
  draw(positions, activity, trails);

  audio.update({ activity, energy, grain, pointer: { ...pointer } });

  if (running) requestAnimationFrame(tick);
}

function setRunning(on) {
  running = on;
  if (running) {
    last = now();
    requestAnimationFrame(tick);
  }
}

function updateStartUi() {
  startBtn.textContent = audio.started ? "Running" : "Start";
  startBtn.disabled = audio.started;
}

function installEvents() {
  const onResize = () => {
    const { w, h, dpr } = fitCanvas();
    if (useWorker) fw.resize(w, h, dpr);
    else fl?.resize(w, h, dpr);
  };
  window.addEventListener("resize", onResize, { passive: true });
  onResize();

  const updatePointer = (ev) => {
    const p = pointerFromEvent(ev);
    pointerPrev = { x: pointer.x, y: pointer.y };
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.quiet = !!ev.shiftKey;
    pushParams();
  };

  canvas.addEventListener(
    "pointerdown",
    (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      pointer.down = true;
      updatePointer(ev);
      setStatus(pointer.quiet ? "Quiet hole." : "Stirring.");
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointermove",
    (ev) => {
      updatePointer(ev);
    },
    { passive: true }
  );

  const up = () => {
    pointer.down = false;
    pointer.quiet = false;
    pushParams();
    setStatus("");
  };
  canvas.addEventListener("pointerup", up, { passive: true });
  canvas.addEventListener("pointercancel", up, { passive: true });
  canvas.addEventListener("pointerleave", () => {
    pointer.down = false;
    pushParams();
  });

  startBtn.addEventListener("click", async () => {
    if (!supportsAudio()) {
      setStatus("Audio not available in this browser.");
      return;
    }
    await audio.start();
    updateStartUi();
    setStatus("Sound on.");
    setTimeout(() => setStatus(""), 1200);
  });

  energyEl.addEventListener("input", () => pushParams());
  grainEl.addEventListener("input", () => pushParams());
  trailsEl.addEventListener("change", () => pushParams());
  muteEl.addEventListener("change", () => {
    pushParams();
    setStatus(muteEl.checked ? "Muted." : "Unmuted.");
    setTimeout(() => setStatus(""), 900);
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.key.toLowerCase() === "m") {
      muteEl.checked = !muteEl.checked;
      pushParams();
      setStatus(muteEl.checked ? "Muted." : "Unmuted.");
      setTimeout(() => setStatus(""), 900);
    }
  });
}

function main() {
  fitCanvas();
  installEvents();
  pushParams({ pointer });

  const { w, h, dpr } = fitCanvas();
  if (useWorker) fw.resize(w, h, dpr);
  else fl?.resize(w, h, dpr);

  updateStartUi();
  setRunning(true);

  if (!useWorker) setStatus("Worker not available. Running locally.");
  else setStatus("");

  window.setInterval(() => {
    if (useWorker && !fw.alive()) {
      setStatus("Worker stopped. Visuals may freeze.");
    }
  }, 900);
}

main();
