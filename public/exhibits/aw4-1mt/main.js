const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });

if (!ctx) {
  const msg = document.createElement("div");
  msg.style.padding = "16px";
  msg.textContent = "Canvas is not available in this browser.";
  document.body.appendChild(msg);
  throw new Error("2D canvas unavailable");
}

const STORAGE_KEY = "aw4-1mt:axiom-field:v1";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function nowMs() {
  return performance.now();
}

function safeParse(json, fallback) {
  try {
    return JSON.parse(json);
  } catch {
    return fallback;
  }
}

function hsl(h, s, l, a) {
  return `hsla(${h.toFixed(1)}, ${s.toFixed(1)}%, ${l.toFixed(1)}%, ${a.toFixed(3)})`;
}

const ui = {
  toggles: /** @type {Record<string, HTMLButtonElement>} */ (Object.create(null)),
  count: /** @type {HTMLInputElement} */ ($("#count")),
  countValue: /** @type {HTMLDivElement} */ ($("#countValue")),
  trail: /** @type {HTMLInputElement} */ ($("#trail")),
  trailValue: /** @type {HTMLDivElement} */ ($("#trailValue")),
  sound: /** @type {HTMLButtonElement} */ ($("#sound")),
  mode: /** @type {HTMLSpanElement} */ ($("#mode")),
  reset: /** @type {HTMLButtonElement} */ ($("#reset")),
};

for (const btn of $$(".toggle[data-toggle]")) {
  ui.toggles[btn.dataset.toggle || ""] = /** @type {HTMLButtonElement} */ (btn);
}

/** @typedef {{x:number, y:number, px:number, py:number, vx:number, vy:number, hue:number}} Agent */

const defaults = {
  forces: {
    cohesion: true,
    separation: true,
    alignment: false,
    curl: true,
    noise: true,
  },
  count: 520,
  trail: 14,
  pointerMode: "pull", // "pull" | "push"
  paused: false,
  soundOn: false,
};

const stored = safeParse(localStorage.getItem(STORAGE_KEY) || "null", null);
const settings = {
  forces: { ...defaults.forces, ...(stored?.forces || {}) },
  count: clamp(Number(stored?.count ?? defaults.count) || defaults.count, 80, 1400),
  trail: clamp(Number(stored?.trail ?? defaults.trail) || defaults.trail, 2, 30),
  pointerMode:
    stored?.pointerMode === "push" || stored?.pointerMode === "pull"
      ? stored.pointerMode
      : defaults.pointerMode,
  paused: Boolean(stored?.paused ?? defaults.paused),
  soundOn: Boolean(stored?.soundOn ?? defaults.soundOn),
};

let saveQueued = false;
function queueSave() {
  if (saveQueued) return;
  saveQueued = true;
  requestAnimationFrame(() => {
    saveQueued = false;
    const payload = {
      forces: settings.forces,
      count: settings.count,
      trail: settings.trail,
      pointerMode: settings.pointerMode,
      paused: settings.paused,
      soundOn: settings.soundOn,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  });
}

const sim = {
  w: 0,
  h: 0,
  dpr: 1,
  agents: /** @type {Agent[]} */ ([]),
  grid: /** @type {Map<string, number[]>} */ (new Map()),
  cellSize: 72,
  pointer: {
    x: 0,
    y: 0,
    down: false,
  },
  energy: 0,
  t: 0,
  last: nowMs(),
};

function resize() {
  const rect = canvas.getBoundingClientRect();
  const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
  sim.dpr = dpr;
  sim.w = Math.max(1, Math.floor(rect.width));
  sim.h = Math.max(1, Math.floor(rect.height));

  canvas.width = Math.floor(sim.w * dpr);
  canvas.height = Math.floor(sim.h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function rand(seed) {
  seed ^= seed << 13;
  seed ^= seed >> 17;
  seed ^= seed << 5;
  return ((seed >>> 0) % 1_000_000) / 1_000_000;
}

function makeAgents(n) {
  const arr = [];
  const base = Math.floor(nowMs()) ^ (n * 2654435761);
  for (let i = 0; i < n; i++) {
    const r1 = rand(base + i * 11 + 17);
    const r2 = rand(base + i * 11 + 29);
    const r3 = rand(base + i * 11 + 41);
    const r4 = rand(base + i * 11 + 53);
    const x = r1 * sim.w;
    const y = r2 * sim.h;
    const a = r3 * Math.PI * 2;
    const s = 30 + r4 * 90;
    arr.push({
      x,
      y,
      px: x,
      py: y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      hue: (r2 * 360 + r4 * 90) % 360,
    });
  }
  return arr;
}

function setAgentCount(nextCount) {
  const n = Math.floor(clamp(nextCount, 80, 1400));
  settings.count = n;
  if (sim.agents.length === n) return;

  if (sim.agents.length < n) {
    const add = makeAgents(n - sim.agents.length);
    sim.agents.push(...add);
  } else {
    sim.agents.length = n;
  }
}

function reshuffle() {
  const base = Math.floor(nowMs()) ^ 0x9e3779b9;
  for (let i = 0; i < sim.agents.length; i++) {
    const a = sim.agents[i];
    const r1 = rand(base + i * 7 + 1);
    const r2 = rand(base + i * 7 + 2);
    const r3 = rand(base + i * 7 + 3);
    a.x = r1 * sim.w;
    a.y = r2 * sim.h;
    a.px = a.x;
    a.py = a.y;
    const ang = r3 * Math.PI * 2;
    const sp = 20 + r1 * 110;
    a.vx = Math.cos(ang) * sp;
    a.vy = Math.sin(ang) * sp;
  }
}

function gridKey(cx, cy) {
  return `${cx},${cy}`;
}

function buildGrid() {
  sim.grid.clear();
  const cs = sim.cellSize;
  for (let i = 0; i < sim.agents.length; i++) {
    const a = sim.agents[i];
    const cx = Math.floor(a.x / cs);
    const cy = Math.floor(a.y / cs);
    const key = gridKey(cx, cy);
    const bucket = sim.grid.get(key);
    if (bucket) bucket.push(i);
    else sim.grid.set(key, [i]);
  }
}

function forNeighbors(ax, ay, fn) {
  const cs = sim.cellSize;
  const cx = Math.floor(ax / cs);
  const cy = Math.floor(ay / cs);
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const bucket = sim.grid.get(gridKey(cx + ox, cy + oy));
      if (!bucket) continue;
      for (let j = 0; j < bucket.length; j++) fn(bucket[j]);
    }
  }
}

function trailFadeAlpha() {
  const t = clamp(settings.trail, 2, 30);
  const a = lerp(0.28, 0.035, (t - 2) / 28);
  return clamp(a, 0.03, 0.3);
}

function pointerSign() {
  return settings.pointerMode === "pull" ? 1 : -1;
}

function formatPointerLabel() {
  return settings.pointerMode === "pull" ? "Pull" : "Push";
}

function updateUI() {
  for (const [k, btn] of Object.entries(ui.toggles)) {
    const on = Boolean(settings.forces[k]);
    btn.classList.toggle("on", on);
  }

  ui.count.value = String(settings.count);
  ui.countValue.textContent = String(settings.count);

  ui.trail.value = String(settings.trail);
  ui.trailValue.textContent = String(settings.trail);

  ui.mode.textContent = formatPointerLabel();
  ui.sound.textContent = settings.soundOn ? "Sound on" : "Sound off";
  ui.sound.classList.toggle("on", settings.soundOn);
  ui.sound.classList.toggle("warn", settings.pointerMode === "push");
}

function resetAll() {
  settings.forces = { ...defaults.forces };
  settings.count = defaults.count;
  settings.trail = defaults.trail;
  settings.pointerMode = defaults.pointerMode;
  settings.paused = defaults.paused;
  settings.soundOn = false;
  setAgentCount(settings.count);
  reshuffle();
  audio.stop();
  updateUI();
  queueSave();
}

const audio = (() => {
  /** @type {AudioContext | null} */
  let ac = null;
  /** @type {GainNode | null} */
  let master = null;
  /** @type {BiquadFilterNode | null} */
  let filter = null;
  /** @type {OscillatorNode[] | null} */
  let oscs = null;
  /** @type {GainNode[] | null} */
  let oscGains = null;
  let energySmoothed = 0;
  let started = false;

  function ensure() {
    if (ac) return true;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return false;
    ac = new Ctor();
    master = ac.createGain();
    master.gain.value = 0.0;
    filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    filter.Q.value = 0.85;
    filter.connect(master);
    master.connect(ac.destination);

    oscs = [];
    oscGains = [];
    const freqs = [110, 165, 220, 330];
    for (let i = 0; i < freqs.length; i++) {
      const o = ac.createOscillator();
      o.type = "sine";
      o.frequency.value = freqs[i];
      const g = ac.createGain();
      g.gain.value = 0.0;
      o.connect(g);
      g.connect(filter);
      oscs.push(o);
      oscGains.push(g);
    }
    return true;
  }

  function start() {
    if (started) return;
    if (!ensure() || !ac || !oscs) return;
    for (const o of oscs) o.start();
    started = true;
  }

  function stop() {
    settings.soundOn = false;
    if (master) master.gain.value = 0.0;
    updateUI();
    queueSave();
  }

  async function toggle() {
    if (!ensure() || !ac) {
      stop();
      return;
    }
    start();
    if (ac.state === "suspended") {
      try {
        await ac.resume();
      } catch {
        stop();
        return;
      }
    }
    settings.soundOn = !settings.soundOn;
    updateUI();
    queueSave();
  }

  function update(dt, energy) {
    if (!settings.soundOn || !ac || !master || !filter || !oscs || !oscGains) return;
    const k = 1 - Math.pow(0.001, dt);
    energySmoothed = lerp(energySmoothed, energy, k);
    const e = clamp(energySmoothed, 0, 1);

    const targetGain = 0.028 + e * 0.055;
    master.gain.value = lerp(master.gain.value, targetGain, k);

    const f = 520 + e * 2500;
    filter.frequency.value = lerp(filter.frequency.value, f, k);

    const det = (settings.pointerMode === "pull" ? 1 : -1) * (10 + e * 28);
    for (let i = 0; i < oscs.length; i++) {
      oscs[i].detune.value = lerp(oscs[i].detune.value, det * (i + 1), k);
      const g = (0.015 + e * 0.03) / (i + 1.7);
      oscGains[i].gain.value = lerp(oscGains[i].gain.value, g, k);
    }
  }

  return { toggle, update, stop };
})();

function step(dt) {
  const w = sim.w;
  const h = sim.h;
  const n = sim.agents.length;
  if (n === 0) return;

  buildGrid();

  const neighR = 78;
  const neighR2 = neighR * neighR;
  const sepR = 24;
  const sepR2 = sepR * sepR;

  const cohK = settings.forces.cohesion ? 0.55 : 0.0;
  const sepK = settings.forces.separation ? 1.25 : 0.0;
  const aliK = settings.forces.alignment ? 0.42 : 0.0;
  const curlK = settings.forces.curl ? 0.25 : 0.0;
  const noiK = settings.forces.noise ? 0.75 : 0.0;

  const px = sim.pointer.x;
  const py = sim.pointer.y;
  const pOn = sim.pointer.down;
  const pSign = pointerSign();
  const pR = 180;
  const pR2 = pR * pR;
  const pK = 2000 * pSign;

  let energyAccum = 0;

  for (let i = 0; i < n; i++) {
    const a = sim.agents[i];
    a.px = a.x;
    a.py = a.y;

    let cx = 0;
    let cy = 0;
    let avx = 0;
    let avy = 0;
    let count = 0;
    let fx = 0;
    let fy = 0;

    forNeighbors(a.x, a.y, (j) => {
      if (j === i) return;
      const b = sim.agents[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > neighR2) return;
      const d = Math.sqrt(d2) + 1e-6;

      count++;
      cx += b.x;
      cy += b.y;
      avx += b.vx;
      avy += b.vy;

      if (sepK > 0 && d2 < sepR2) {
        const m = (sepR - d) / sepR;
        fx -= (dx / d) * m * sepK;
        fy -= (dy / d) * m * sepK;
      }
    });

    if (count > 0) {
      const inv = 1 / count;
      cx *= inv;
      cy *= inv;
      avx *= inv;
      avy *= inv;

      if (cohK > 0) {
        fx += (cx - a.x) * (cohK * 0.004);
        fy += (cy - a.y) * (cohK * 0.004);
      }

      if (aliK > 0) {
        fx += (avx - a.vx) * (aliK * 0.012);
        fy += (avy - a.vy) * (aliK * 0.012);
      }
    }

    if (curlK > 0) {
      const dx = w * 0.5 - a.x;
      const dy = h * 0.5 - a.y;
      const d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
      const nx = dx / d;
      const ny = dy / d;
      fx += -ny * curlK * 0.65;
      fy += nx * curlK * 0.65;
    }

    if (noiK > 0) {
      const t = sim.t;
      const q =
        Math.sin((a.x * 0.007 + t * 0.0009) * 2.1) +
        Math.cos((a.y * 0.006 - t * 0.0011) * 1.7);
      fx += Math.sin(q * 2.4 + a.hue) * noiK * 0.22;
      fy += Math.cos(q * 2.1 + a.hue) * noiK * 0.22;
    }

    if (pOn) {
      const dx = px - a.x;
      const dy = py - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < pR2) {
        const m = pK / (d2 + 180);
        fx += dx * m * 0.001;
        fy += dy * m * 0.001;
      }
    }

    const damp = 1 - clamp(dt * 0.55, 0, 0.32);
    a.vx = (a.vx + fx * 90 * dt) * damp;
    a.vy = (a.vy + fy * 90 * dt) * damp;

    const sp = Math.sqrt(a.vx * a.vx + a.vy * a.vy);
    const maxSp = 260;
    if (sp > maxSp) {
      const k = maxSp / sp;
      a.vx *= k;
      a.vy *= k;
    }

    a.x += a.vx * dt;
    a.y += a.vy * dt;

    if (a.x < 0) a.x += w;
    else if (a.x >= w) a.x -= w;
    if (a.y < 0) a.y += h;
    else if (a.y >= h) a.y -= h;

    energyAccum += sp;
  }

  const avgSpeed = energyAccum / n;
  sim.energy = clamp(avgSpeed / 180, 0, 1);
}

function draw() {
  const w = sim.w;
  const h = sim.h;
  if (w <= 0 || h <= 0) return;

  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = `rgba(6, 6, 20, ${trailFadeAlpha().toFixed(4)})`;
  ctx.fillRect(0, 0, w, h);

  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const t = sim.t * 0.001;
  const lw = 1;
  ctx.lineWidth = lw;

  for (let i = 0; i < sim.agents.length; i++) {
    const a = sim.agents[i];

    const dx = a.x - a.px;
    const dy = a.y - a.py;
    if (dx * dx + dy * dy < 0.02) continue;

    const sp = Math.sqrt(a.vx * a.vx + a.vy * a.vy);
    const hue = (a.hue + sp * 0.08 + t * 18) % 360;
    const lum = 56 + Math.tanh(sp / 140) * 14;
    const alpha = 0.18 + sim.energy * 0.22;
    ctx.strokeStyle = hsl(hue, 92, lum, alpha);

    ctx.beginPath();
    ctx.moveTo(a.px, a.py);
    ctx.lineTo(a.x, a.y);
    ctx.stroke();
  }

  if (sim.pointer.down) {
    ctx.globalCompositeOperation = "source-over";
    const sign = pointerSign();
    const hue = sign > 0 ? 190 : 340;
    ctx.strokeStyle = hsl(hue, 90, 70, 0.35);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(sim.pointer.x, sim.pointer.y, 18, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function tick() {
  const t = nowMs();
  const dt = clamp((t - sim.last) / 1000, 0, 0.033);
  sim.last = t;
  sim.t = t;

  if (!settings.paused) step(dt);
  draw();
  audio.update(dt, sim.energy);
  requestAnimationFrame(tick);
}

function initCanvas() {
  resize();
  ctx.fillStyle = "rgb(6, 6, 20)";
  ctx.fillRect(0, 0, sim.w, sim.h);
}

function canvasToLocal(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: clamp(e.clientX - r.left, 0, r.width),
    y: clamp(e.clientY - r.top, 0, r.height),
  };
}

function attachInput() {
  const opts = { passive: true };
  window.addEventListener("resize", () => {
    resize();
  });

  let downX = 0;
  let downY = 0;
  let downT = 0;
  let moved = false;

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      canvas.setPointerCapture(e.pointerId);
      const p = canvasToLocal(e);
      sim.pointer.x = p.x;
      sim.pointer.y = p.y;
      sim.pointer.down = true;
      downX = p.x;
      downY = p.y;
      downT = nowMs();
      moved = false;
    },
    opts
  );

  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!sim.pointer.down) return;
      const p = canvasToLocal(e);
      sim.pointer.x = p.x;
      sim.pointer.y = p.y;
      const dx = p.x - downX;
      const dy = p.y - downY;
      if (!moved && dx * dx + dy * dy > 9 * 9) moved = true;
    },
    opts
  );

  const end = (e) => {
    try {
      if (e.pointerId != null) canvas.releasePointerCapture(e.pointerId);
    } catch {}
    if (sim.pointer.down) {
      const elapsed = nowMs() - downT;
      if (!moved && elapsed < 360) {
        settings.pointerMode = settings.pointerMode === "pull" ? "push" : "pull";
        updateUI();
        queueSave();
      }
    }
    sim.pointer.down = false;
  };

  canvas.addEventListener("pointerup", end, opts);
  canvas.addEventListener("pointercancel", end, opts);
  canvas.addEventListener("pointerleave", end, opts);

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (k === "r") {
      reshuffle();
      return;
    }
    if (e.key === " ") {
      e.preventDefault();
      settings.paused = !settings.paused;
      queueSave();
      return;
    }
  });
}

function attachUI() {
  for (const [k, btn] of Object.entries(ui.toggles)) {
    btn.addEventListener("click", () => {
      settings.forces[k] = !settings.forces[k];
      updateUI();
      queueSave();
    });
  }

  ui.count.addEventListener("input", () => {
    setAgentCount(Number(ui.count.value));
    ui.countValue.textContent = String(sim.agents.length);
    settings.count = sim.agents.length;
    queueSave();
  });

  ui.trail.addEventListener("input", () => {
    settings.trail = clamp(Number(ui.trail.value) || defaults.trail, 2, 30);
    ui.trailValue.textContent = String(settings.trail);
    queueSave();
  });

  ui.sound.addEventListener("click", async () => {
    await audio.toggle();
  });

  ui.reset.addEventListener("click", () => {
    resetAll();
  });
}

function boot() {
  initCanvas();
  setAgentCount(settings.count);
  updateUI();
  attachUI();
  attachInput();

  if (settings.soundOn) {
    // Keep it off until the user interacts, but preserve preference.
    settings.soundOn = false;
    queueSave();
    updateUI();
  }

  tick();
}

boot();
