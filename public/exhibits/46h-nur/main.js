const canvas = document.getElementById("c");
const btnSound = document.getElementById("sound");
const btnReset = document.getElementById("reset");
const help = document.getElementById("help");
const elEnergy = document.getElementById("energy");
const elSeeds = document.getElementById("seeds");
const elEnergyBar = document.getElementById("energyBar");
const elEnergyBarWrap = elEnergyBar?.parentElement || null;

const DPR = Math.min(2, window.devicePixelRatio || 1);

let w = 0;
let h = 0;
let raf = 0;

const state = {
  pointer: { x: 0, y: 0, down: false, shift: false, justClicked: false },
  hasFocus: true,
  reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false,
};

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  w = Math.max(1, Math.floor(rect.width));
  h = Math.max(1, Math.floor(rect.height));
  canvas.width = Math.floor(w * DPR);
  canvas.height = Math.floor(h * DPR);
}

let worker = null;
let sim = null;
try {
  worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
} catch {
  worker = null;
}

let lastFrame = performance.now();
let lastTickSent = 0;
let frame = {
  points: new Float32Array(0),
  meta: { energy: 0, seedCount: 0, n: 0 },
};

if (worker) {
  worker.onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || msg.type !== "frame") return;
    frame = {
      points: new Float32Array(msg.points),
      meta: msg.meta,
    };
  };
} else {
  sim = makeSim();
}

function sendInit() {
  if (worker) {
    worker.postMessage({
      type: "init",
      w,
      h,
      dpr: DPR,
      reducedMotion: state.reducedMotion,
    });
  } else {
    sim?.init(w, h, state.reducedMotion);
  }
}

function sendResize() {
  if (worker) worker.postMessage({ type: "resize", w, h, dpr: DPR });
  else sim?.resize(w, h);
}

function sendPointer() {
  const p = state.pointer;
  if (worker) {
    worker.postMessage({
      type: "pointer",
      x: p.x,
      y: p.y,
      down: p.down,
      shift: p.shift,
      justClicked: p.justClicked,
    });
  } else {
    sim?.pointer(p.x, p.y, p.down, p.shift, p.justClicked);
  }
  p.justClicked = false;
}

function sendReset() {
  if (worker) worker.postMessage({ type: "reset" });
  else sim?.reset();
}

function sendTick(dt) {
  if (worker) worker.postMessage({ type: "tick", dt });
  else {
    const out = sim?.tick(dt);
    if (out) frame = out;
  }
}

// Drawing
const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

function draw(now) {
  raf = requestAnimationFrame(draw);
  if (!state.hasFocus) return;
  if (!ctx) return;

  const dt = clamp((now - lastFrame) / 1000, 0, 0.05);
  lastFrame = now;

  sendPointer();
  const tickDt = state.reducedMotion ? Math.min(dt, 1 / 30) : dt;
  const canTick = !state.reducedMotion || now - lastTickSent > 33;
  if (canTick) {
    lastTickSent = now;
    sendTick(tickDt);
  }

  const cw = canvas.width;
  const ch = canvas.height;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#0a0b10";
  ctx.fillRect(0, 0, cw, ch);

  ctx.save();
  ctx.scale(DPR, DPR);

  const pts = frame.points;
  const n = frame.meta.n || 0;
  const energy = frame.meta.energy || 0;
  const seedCount = frame.meta.seedCount || 0;

  const p100 = Math.round(clamp(energy, 0, 1) * 100);
  if (elEnergy) elEnergy.textContent = `${p100}%`;
  if (elSeeds) elSeeds.textContent = String(seedCount);
  if (elEnergyBar) elEnergyBar.style.width = `${p100}%`;
  if (elEnergyBarWrap) elEnergyBarWrap.setAttribute("aria-valuenow", String(p100));

  // Soft vignette
  const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
  g.addColorStop(0, "rgba(20, 22, 32, 0.0)");
  g.addColorStop(1, "rgba(0, 0, 0, 0.55)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Field strokes
  const a = clamp(0.18 + energy * 0.26, 0.14, 0.45);
  ctx.globalAlpha = 1;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const cold = `rgba(120, 210, 255, ${a})`;
  const coldGlow = `rgba(120, 210, 255, ${clamp(a * 0.22, 0.05, 0.14)})`;

  ctx.globalCompositeOperation = "lighter";
  ctx.lineWidth = 2.25;
  ctx.strokeStyle = coldGlow;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const off = i * 6;
    const x = pts[off + 0];
    const y = pts[off + 1];
    const px = pts[off + 2];
    const py = pts[off + 3];
    const t = pts[off + 4];
    const dx = x - px;
    const dy = y - py;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const seg = clamp(10 + t * 28, 10, 40);
    ctx.moveTo(x, y);
    ctx.lineTo(x - ux * seg, y - uy * seg);
  }
  ctx.stroke();

  ctx.globalCompositeOperation = "source-over";
  ctx.lineWidth = 1;
  ctx.strokeStyle = cold;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const off = i * 6;
    const x = pts[off + 0];
    const y = pts[off + 1];
    const px = pts[off + 2];
    const py = pts[off + 3];
    const t = pts[off + 4];
    const dx = x - px;
    const dy = y - py;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const seg = clamp(9 + t * 24, 9, 34);
    ctx.moveTo(x, y);
    ctx.lineTo(x - ux * seg, y - uy * seg);
  }
  ctx.stroke();

  // Seeds (warm dots)
  const seedA = clamp(0.24 + energy * 0.46, 0.18, 0.8);
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = `rgba(255, 214, 140, ${seedA})`;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const off = i * 6;
    if ((pts[off + 5] || 0) < 0.5) continue;
    const x = pts[off + 0];
    const y = pts[off + 1];
    ctx.moveTo(x + 2.2, y);
    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";

  // Pointer indicator
  if (state.pointer.down) {
    const p = state.pointer;
    const rr = clamp(22 + energy * 60, 22, 88);
    const col = p.shift ? [255, 214, 140] : [120, 210, 255];
    const edge = p.shift ? 0.2 : 0.26;
    const ring = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr);
    ring.addColorStop(0, `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${edge})`);
    ring.addColorStop(0.65, `rgba(${col[0]}, ${col[1]}, ${col[2]}, 0)`);
    ring.addColorStop(1, "rgba(120, 210, 255, 0)");
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(245, 246, 250, ${p.shift ? 0.14 : 0.18})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, rr * 0.36, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();

  audio?.update(energy, state.pointer.down ? 1 : 0, state.pointer.shift ? 1 : 0);
}

// Input
function clientToCanvas(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: clamp(e.clientX - rect.left, 0, rect.width),
    y: clamp(e.clientY - rect.top, 0, rect.height),
  };
}

canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  const p = clientToCanvas(e);
  state.pointer.x = p.x;
  state.pointer.y = p.y;
  state.pointer.down = true;
  state.pointer.shift = !!e.shiftKey;
  state.pointer.justClicked = true;
  maybeResumeAudio();
});

canvas.addEventListener("pointermove", (e) => {
  const p = clientToCanvas(e);
  state.pointer.x = p.x;
  state.pointer.y = p.y;
  state.pointer.shift = !!e.shiftKey;
});

canvas.addEventListener("pointerup", (e) => {
  state.pointer.down = false;
  state.pointer.shift = !!e.shiftKey;
});

canvas.addEventListener("pointercancel", () => {
  state.pointer.down = false;
});

window.addEventListener("keydown", (e) => {
  if (e.key === "h" || e.key === "H") {
    help.hidden = !help.hidden;
  } else if (e.key === "r" || e.key === "R") {
    sendReset();
  }
});

document.addEventListener("visibilitychange", () => {
  state.hasFocus = !document.hidden;
  if (state.hasFocus) lastFrame = performance.now();
});

window.addEventListener("resize", () => {
  resize();
  sendResize();
});

// Audio (optional, user initiated)
let audio = null;

function setSoundButton(on) {
  btnSound.setAttribute("aria-pressed", on ? "true" : "false");
  btnSound.textContent = on ? "Sound on" : "Sound off";
}

function makeAudio() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return null;
  const ctx = new AudioContext({ latencyHint: "interactive" });
  const master = ctx.createGain();
  master.gain.value = 0.0;
  master.connect(ctx.destination);

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 480;
  filter.Q.value = 0.9;
  filter.connect(master);

  const oscA = ctx.createOscillator();
  const oscB = ctx.createOscillator();
  const oscC = ctx.createOscillator();
  oscA.type = "sine";
  oscB.type = "triangle";
  oscC.type = "sine";

  const det = ctx.createGain();
  det.gain.value = 0.22;
  det.connect(filter);

  const gainA = ctx.createGain();
  const gainB = ctx.createGain();
  const gainC = ctx.createGain();
  gainA.gain.value = 0.22;
  gainB.gain.value = 0.16;
  gainC.gain.value = 0.14;
  oscA.connect(gainA).connect(det);
  oscB.connect(gainB).connect(det);
  oscC.connect(gainC).connect(det);

  const lfo = ctx.createOscillator();
  lfo.type = "sine";
  lfo.frequency.value = 0.08;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 70;
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);

  const base = 110;
  oscA.frequency.value = base;
  oscB.frequency.value = base * 1.5;
  oscC.frequency.value = base * 2;
  oscB.detune.value = 6;
  oscC.detune.value = -9;

  oscA.start();
  oscB.start();
  oscC.start();
  lfo.start();

  let on = false;

  function ramp(param, value, t = 0.06) {
    const now = ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, t);
  }

  return {
    ctx,
    setOn(next) {
      on = next;
      if (on) {
        ramp(master.gain, 0.65, 0.08);
      } else {
        ramp(master.gain, 0.0, 0.08);
      }
    },
    toggle() {
      this.setOn(!on);
      return on;
    },
    isOn() {
      return on;
    },
    update(energy, down, repel) {
      if (!on) return;
      const e = clamp(energy, 0, 1);
      const f = 260 + e * 1800 + down * 340 - repel * 220;
      ramp(filter.frequency, clamp(f, 140, 2600), 0.08);
      const g = 0.34 + e * 0.46;
      ramp(det.gain, g, 0.08);
      ramp(oscA.frequency, base + e * 18, 0.1);
      ramp(oscB.frequency, base * 1.5 + e * 29, 0.1);
      ramp(oscC.frequency, base * 2 + e * 41, 0.1);
    },
  };
}

async function maybeResumeAudio() {
  if (!audio) return;
  if (audio.ctx.state === "suspended") {
    try {
      await audio.ctx.resume();
    } catch {
      // ignore
    }
  }
}

btnSound.addEventListener("click", async () => {
  if (!audio) audio = makeAudio();
  if (!audio) return;
  await maybeResumeAudio();
  const on = audio.toggle();
  setSoundButton(on);
});

btnReset?.addEventListener("click", () => {
  sendReset();
});

// Init
resize();
sendInit();
setSoundButton(false);
raf = requestAnimationFrame(draw);

function makeSim() {
  let W = 1;
  let H = 1;
  const cfg = {
    count: 1100,
    drag: 0.985,
    speed: 0.9,
    curl: 0.65,
    pointerStrength: 1650,
    repelStrength: 2000,
    seedBoost: 1.65,
  };

  let points = null; // Float32Array per point [x,y,px,py,t,seed]
  let vel = null; // Float32Array per point [vx,vy]
  let seed = 0;
  const p = { x: 0, y: 0, down: false, shift: false };

  function hash(n) {
    n |= 0;
    n = (n ^ 61) ^ (n >>> 16);
    n = n + (n << 3);
    n = n ^ (n >>> 4);
    n = n * 0x27d4eb2d;
    n = n ^ (n >>> 15);
    return n >>> 0;
  }

  function rand01(i) {
    return (hash(i + seed * 1315423911) & 0xfffffff) / 0xfffffff;
  }

  function wrap(x, y) {
    if (x < 0) x += W;
    if (x >= W) x -= W;
    if (y < 0) y += H;
    if (y >= H) y -= H;
    return [x, y];
  }

  function field(x, y, t) {
    const nx = (x / W) * 2 - 1;
    const ny = (y / H) * 2 - 1;
    const a = Math.sin((nx * 1.7 + ny * 1.3) * 2.2 + t * 0.7);
    const b = Math.cos((nx * -1.1 + ny * 1.9) * 1.8 - t * 0.6);
    const ang = (a + b) * Math.PI * cfg.curl;
    return [Math.cos(ang), Math.sin(ang)];
  }

  function initPoints() {
    const n = cfg.count;
    points = new Float32Array(n * 6);
    vel = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const r0 = rand01(i * 2 + 1);
      const r1 = rand01(i * 2 + 2);
      const x = r0 * W;
      const y = r1 * H;
      const off = i * 6;
      points[off + 0] = x;
      points[off + 1] = y;
      points[off + 2] = x;
      points[off + 3] = y;
      points[off + 4] = rand01(i * 7 + 3);
      points[off + 5] = 0;

      const vo = i * 2;
      const a = rand01(i * 11 + 4) * Math.PI * 2;
      const s = 0.18 + rand01(i * 13 + 5) * 0.55;
      vel[vo + 0] = Math.cos(a) * s;
      vel[vo + 1] = Math.sin(a) * s;
    }
  }

  function addSeed(x, y) {
    if (!points) return;
    const n = cfg.count;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      const off = i * 6;
      const dx = points[off + 0] - x;
      const dy = points[off + 1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const off = best * 6;
    points[off + 0] = x;
    points[off + 1] = y;
    points[off + 2] = x;
    points[off + 3] = y;
    points[off + 4] = 1;
    points[off + 5] = 1;
    const vo = best * 2;
    vel[vo + 0] *= 0.2;
    vel[vo + 1] *= 0.2;
  }

  function tick(dt) {
    if (!points || !vel) return null;
    const n = cfg.count;
    const time = (performance.now() || 0) * 0.001;
    const damp = Math.pow(cfg.drag, dt * 60);

    let energy = 0;
    let seedCount = 0;

    const ps = p.shift ? cfg.repelStrength : cfg.pointerStrength;
    const sign = p.shift ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const off = i * 6;
      let x = points[off + 0];
      let y = points[off + 1];
      const tt = points[off + 4];
      const isSeed = points[off + 5] > 0.5;
      if (isSeed) seedCount++;

      points[off + 2] = x;
      points[off + 3] = y;

      const vo = i * 2;
      let vx = vel[vo + 0] * damp;
      let vy = vel[vo + 1] * damp;

      const f = field(x, y, time + tt * 4);
      vx += f[0] * cfg.speed * dt;
      vy += f[1] * cfg.speed * dt;

      if (p.down) {
        const dx = p.x - x;
        const dy = p.y - y;
        const r2 = dx * dx + dy * dy + 30;
        const inv = 1 / Math.sqrt(r2);
        const ux = dx * inv;
        const uy = dy * inv;
        const force = (ps / r2) * dt;
        vx += ux * force * sign;
        vy += uy * force * sign;
      }

      const boost = isSeed ? cfg.seedBoost : 1;
      x += vx * dt * 60 * boost;
      y += vy * dt * 60 * boost;

      const wrapped = wrap(x, y);
      x = wrapped[0];
      y = wrapped[1];

      vel[vo + 0] = vx;
      vel[vo + 1] = vy;
      points[off + 0] = x;
      points[off + 1] = y;

      energy += Math.min(1.8, Math.hypot(vx, vy));
    }

    energy = clamp(energy / (n * 0.95), 0, 1);
    return { points, meta: { energy, seedCount, n } };
  }

  return {
    init(w, h, reducedMotion) {
      W = Math.max(1, w | 0);
      H = Math.max(1, h | 0);
      cfg.count = reducedMotion ? 650 : 1100;
      seed++;
      initPoints();
    },
    resize(w, h) {
      W = Math.max(1, w | 0);
      H = Math.max(1, h | 0);
      if (!points) return;
      for (let i = 0; i < cfg.count; i++) {
        const off = i * 6;
        const wrapped = wrap(points[off + 0], points[off + 1]);
        points[off + 0] = wrapped[0];
        points[off + 1] = wrapped[1];
        points[off + 2] = wrapped[0];
        points[off + 3] = wrapped[1];
      }
    },
    pointer(x, y, down, shift, justClicked) {
      p.x = x || 0;
      p.y = y || 0;
      p.down = !!down;
      p.shift = !!shift;
      if (justClicked) addSeed(p.x, p.y);
    },
    reset() {
      seed++;
      initPoints();
    },
    tick,
  };
}
