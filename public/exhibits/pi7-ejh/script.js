"use strict";

const $ = (sel) => document.querySelector(sel);

const canvas = $("#c");
const ctx = canvas.getContext("2d", { alpha: false });

const ui = {
  reset: $("#reset"),
  sound: $("#sound"),
  seeds: $("#seeds"),
  fade: $("#fade"),
};

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (t) => t * t * (3 - 2 * t);

function hash2i(ix, iy, seed) {
  let x = (ix | 0) * 374761393 + (iy | 0) * 668265263 + (seed | 0) * 1442695041;
  x = (x ^ (x >>> 13)) * 1274126177;
  x = x ^ (x >>> 16);
  return (x >>> 0) / 4294967296;
}

function valueNoise2D(x, y, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = x0 + 1;
  const y1 = y0 + 1;
  const tx = smoothstep(x - x0);
  const ty = smoothstep(y - y0);

  const a = hash2i(x0, y0, seed);
  const b = hash2i(x1, y0, seed);
  const c = hash2i(x0, y1, seed);
  const d = hash2i(x1, y1, seed);

  const ab = lerp(a, b, tx);
  const cd = lerp(c, d, tx);
  return lerp(ab, cd, ty);
}

function fbm2D(x, y, seed) {
  let sum = 0;
  let amp = 0.58;
  let freq = 1;
  for (let i = 0; i < 5; i++) {
    sum += amp * (valueNoise2D(x * freq, y * freq, seed + i * 101) * 2 - 1);
    freq *= 2.02;
    amp *= 0.52;
  }
  return sum;
}

const state = {
  dpr: Math.max(1, Math.min(2, window.devicePixelRatio || 1)),
  w: 0,
  h: 0,
  t: 0,
  seed: (Date.now() ^ ((Math.random() * 1e9) | 0)) | 0,
  pointer: { x: 0, y: 0, down: false, vx: 0, vy: 0, lastX: 0, lastY: 0 },
  agents: [],
  config: {
    spawn: 0.35,
    fade: 0.22,
  },
  audio: {
    enabled: false,
    ctx: null,
    master: null,
  },
};

function resize() {
  const rect = canvas.getBoundingClientRect();
  state.w = Math.max(1, Math.floor(rect.width));
  state.h = Math.max(1, Math.floor(rect.height));
  canvas.width = Math.floor(state.w * state.dpr);
  canvas.height = Math.floor(state.h * state.dpr);
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  paintBackdrop();
}

function paintBackdrop() {
  ctx.fillStyle = "#0b0f14";
  ctx.fillRect(0, 0, state.w, state.h);
}

function rand01() {
  state.seed = (state.seed * 1664525 + 1013904223) | 0;
  return ((state.seed >>> 0) / 4294967296);
}

function pickScale(deg) {
  const scale = [0, 2, 3, 5, 7, 10];
  return scale[deg % scale.length];
}

function noteFromXY(x, y) {
  const nx = clamp01(x / Math.max(1, state.w));
  const ny = clamp01(y / Math.max(1, state.h));
  const deg = Math.floor(nx * 12);
  const oct = 2 + Math.floor((1 - ny) * 3);
  const base = 36 + oct * 12;
  return base + pickScale(deg);
}

function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function ensureAudio() {
  if (state.audio.ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const ac = new AC();
  const master = ac.createGain();
  master.gain.value = 0.55;
  master.connect(ac.destination);
  state.audio.ctx = ac;
  state.audio.master = master;
}

function ping(x, y, strength) {
  if (!state.audio.enabled) return;
  ensureAudio();
  const ac = state.audio.ctx;
  const master = state.audio.master;
  if (!ac || !master) return;

  const now = ac.currentTime;
  const midi = noteFromXY(x, y);
  const hz = midiToHz(midi);

  const osc = ac.createOscillator();
  const gain = ac.createGain();
  const filt = ac.createBiquadFilter();

  osc.type = "triangle";
  osc.frequency.setValueAtTime(hz, now);

  filt.type = "lowpass";
  const ny = clamp01(y / Math.max(1, state.h));
  const cutoff = lerp(800, 4200, 1 - ny);
  filt.frequency.setValueAtTime(cutoff, now);
  filt.Q.setValueAtTime(0.8, now);

  const a = 0.006;
  const d = 0.18 + (1 - clamp01(strength)) * 0.08;
  const peak = 0.16 + clamp01(strength) * 0.22;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(peak, now + a);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + a + d);

  osc.connect(filt);
  filt.connect(gain);
  gain.connect(master);

  osc.start(now);
  osc.stop(now + a + d + 0.02);
}

function makeAgent(x, y, hue, speed, width, life) {
  return {
    x,
    y,
    px: x,
    py: y,
    hue,
    speed,
    width,
    life,
    age: 0,
    phase: rand01() * 1000,
  };
}

function spawnBurst(x, y, intensity) {
  const n = Math.floor(lerp(3, 16, clamp01(intensity)));
  for (let i = 0; i < n; i++) {
    const a = rand01() * Math.PI * 2;
    const r = Math.pow(rand01(), 0.35) * lerp(8, 42, clamp01(intensity));
    const sx = x + Math.cos(a) * r;
    const sy = y + Math.sin(a) * r;
    const hue = (state.t * 18 + rand01() * 90) % 360;
    const speed = lerp(0.75, 2.9, rand01());
    const width = lerp(0.7, 2.2, Math.pow(rand01(), 0.55));
    const life = lerp(70, 220, rand01());
    state.agents.push(makeAgent(sx, sy, hue, speed, width, life));
  }
  ping(x, y, intensity);
}

function clearAndReseed() {
  state.seed = (Date.now() ^ ((Math.random() * 1e9) | 0)) | 0;
  state.agents.length = 0;
  paintBackdrop();
}

function fadePass() {
  const a = clamp01(state.config.fade);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = `rgba(11, 15, 20, ${a})`;
  ctx.fillRect(0, 0, state.w, state.h);
}

function stepAgent(agent) {
  agent.age += 1;
  if (agent.age > agent.life) return false;

  const sx = agent.x / Math.max(1, state.w);
  const sy = agent.y / Math.max(1, state.h);
  const flowScale = 2.15;
  const timeWarp = state.t * 0.08;
  const n = fbm2D(sx * flowScale + timeWarp, sy * flowScale - timeWarp, state.seed) + 0.3 * fbm2D(sx * 5.2, sy * 5.2, state.seed ^ 0x9e3779b9);
  const ang = n * Math.PI * 2.4 + agent.phase;
  const vx = Math.cos(ang);
  const vy = Math.sin(ang);

  agent.px = agent.x;
  agent.py = agent.y;
  agent.x += vx * agent.speed;
  agent.y += vy * agent.speed;

  const margin = 40;
  if (
    agent.x < -margin ||
    agent.x > state.w + margin ||
    agent.y < -margin ||
    agent.y > state.h + margin
  ) {
    return false;
  }

  const vigor = 1 - agent.age / agent.life;
  const w = agent.width * (0.55 + 0.95 * vigor);
  ctx.lineWidth = w;
  ctx.lineCap = "round";

  const light = 56 + 18 * Math.sin((state.t * 0.02 + agent.phase) * 0.8);
  const alpha = 0.12 + 0.22 * vigor;
  ctx.strokeStyle = `hsla(${agent.hue}, 90%, ${light}%, ${alpha})`;

  ctx.beginPath();
  ctx.moveTo(agent.px, agent.py);
  ctx.lineTo(agent.x, agent.y);
  ctx.stroke();

  const branchChance = 0.004 + 0.012 * clamp01(state.config.spawn);
  if (rand01() < branchChance * vigor) {
    const child = makeAgent(
      agent.x,
      agent.y,
      (agent.hue + lerp(-24, 24, rand01()) + 360) % 360,
      agent.speed * lerp(0.85, 1.08, rand01()),
      agent.width * lerp(0.7, 1.05, rand01()),
      agent.life * lerp(0.5, 0.85, rand01())
    );
    child.phase = agent.phase + lerp(-1.2, 1.2, rand01());
    state.agents.push(child);
    ping(agent.x, agent.y, vigor * 0.7);
  }

  return true;
}

function tick() {
  state.t += 1;

  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    for (let i = 0; i < 2; i++) {
      fadePass();
      for (let j = state.agents.length - 1; j >= 0; j--) {
        if (!stepAgent(state.agents[j])) state.agents.splice(j, 1);
      }
    }
    requestAnimationFrame(tick);
    return;
  }

  fadePass();

  const p = state.pointer;
  const speed = Math.hypot(p.vx, p.vy);
  const intensity = clamp01(speed / 18);
  if (p.down) {
    const base = clamp01(state.config.spawn);
    const n = Math.floor(lerp(2, 22, base) * (0.55 + 0.75 * intensity));
    for (let i = 0; i < n; i++) {
      const jx = (rand01() - 0.5) * lerp(5, 18, intensity);
      const jy = (rand01() - 0.5) * lerp(5, 18, intensity);
      const hue = (state.t * 14 + intensity * 60 + rand01() * 70) % 360;
      const a = makeAgent(
        p.x + jx,
        p.y + jy,
        hue,
        lerp(0.8, 3.4, 0.3 + intensity * 0.7) * (0.85 + rand01() * 0.3),
        lerp(0.8, 2.7, Math.pow(rand01(), 0.4)),
        lerp(65, 210, rand01())
      );
      state.agents.push(a);
    }
    if (rand01() < 0.1) ping(p.x, p.y, intensity);
  } else if (state.agents.length < 180 && rand01() < 0.07) {
    const x = rand01() * state.w;
    const y = rand01() * state.h;
    const hue = (state.t * 10 + rand01() * 160) % 360;
    state.agents.push(makeAgent(x, y, hue, lerp(0.6, 1.8, rand01()), lerp(0.6, 1.6, rand01()), lerp(80, 180, rand01())));
  }

  for (let i = state.agents.length - 1; i >= 0; i--) {
    if (!stepAgent(state.agents[i])) state.agents.splice(i, 1);
  }

  requestAnimationFrame(tick);
}

function updatePointer(e) {
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const p = state.pointer;
  p.vx = x - p.lastX;
  p.vy = y - p.lastY;
  p.lastX = x;
  p.lastY = y;
  p.x = x;
  p.y = y;
}

function setupInput() {
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    updatePointer(e);
    state.pointer.down = true;
    spawnBurst(state.pointer.x, state.pointer.y, 0.65);
  });
  canvas.addEventListener("pointermove", (e) => {
    updatePointer(e);
    if (state.pointer.down && rand01() < 0.22) {
      const sp = clamp01(Math.hypot(state.pointer.vx, state.pointer.vy) / 22);
      spawnBurst(state.pointer.x, state.pointer.y, sp);
    }
  });
  canvas.addEventListener("pointerup", () => {
    state.pointer.down = false;
  });
  canvas.addEventListener("pointercancel", () => {
    state.pointer.down = false;
  });
}

function setupUI() {
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem("pi7_ejh_settings") || "null");
    } catch {
      return null;
    }
  })();

  if (saved && typeof saved === "object") {
    if (typeof saved.seeds === "number") ui.seeds.value = String(saved.seeds);
    if (typeof saved.fade === "number") ui.fade.value = String(saved.fade);
    if (typeof saved.sound === "boolean") {
      state.audio.enabled = saved.sound;
      ui.sound.setAttribute("aria-pressed", saved.sound ? "true" : "false");
      ui.sound.textContent = saved.sound ? "Sound on" : "Enable sound";
    }
  }

  const sync = () => {
    state.config.spawn = clamp01(parseInt(ui.seeds.value, 10) / 100);
    state.config.fade = clamp01(parseInt(ui.fade.value, 10) / 100);
    try {
      localStorage.setItem(
        "pi7_ejh_settings",
        JSON.stringify({
          seeds: parseInt(ui.seeds.value, 10),
          fade: parseInt(ui.fade.value, 10),
          sound: state.audio.enabled,
        })
      );
    } catch {
      // ignore storage failures
    }
  };

  ui.seeds.addEventListener("input", sync);
  ui.fade.addEventListener("input", sync);

  ui.reset.addEventListener("click", () => {
    clearAndReseed();
    spawnBurst(state.w * 0.5, state.h * 0.52, 0.8);
  });

  ui.sound.addEventListener("click", async () => {
    state.audio.enabled = !state.audio.enabled;
    ui.sound.setAttribute("aria-pressed", state.audio.enabled ? "true" : "false");
    ui.sound.textContent = state.audio.enabled ? "Sound on" : "Enable sound";

    if (state.audio.enabled) {
      ensureAudio();
      if (state.audio.ctx && state.audio.ctx.state === "suspended") {
        try {
          await state.audio.ctx.resume();
        } catch {
          // ignore
        }
      }
      ping(state.pointer.x || state.w * 0.5, state.pointer.y || state.h * 0.55, 0.9);
    }
    sync();
  });

  sync();
}

function boot() {
  resize();
  setupInput();
  setupUI();
  spawnBurst(state.w * 0.5, state.h * 0.55, 0.9);
  requestAnimationFrame(tick);
}

window.addEventListener("resize", resize, { passive: true });
boot();
