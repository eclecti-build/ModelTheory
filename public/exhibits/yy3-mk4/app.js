/* Signal Pond
   Canvas-only. No external dependencies. */

const $ = (sel) => document.querySelector(sel);

const canvas = $("#c");
const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });

const pauseBtn = $("#pauseBtn");
const clearBtn = $("#clearBtn");
const paletteBtn = $("#paletteBtn");
const densityEl = $("#density");
const motionEl = $("#motion");
const statsEl = $("#stats");

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

const palettes = [
  { name: "Iris", ink: ["#86f7ff", "#c58bff", "#ff76c6", "#74ffb6"], bgGlow: ["rgba(80,200,255,0.10)", "rgba(200,120,255,0.08)"] },
  { name: "Aurora", ink: ["#90ffd7", "#7cc7ff", "#b8ff6a", "#ffb35c"], bgGlow: ["rgba(90,255,215,0.10)", "rgba(120,200,255,0.08)"] },
  { name: "Ember", ink: ["#ffd39a", "#ff6b6b", "#ffb703", "#b7f0ff"], bgGlow: ["rgba(255,140,60,0.10)", "rgba(255,80,120,0.07)"] },
  { name: "Deep", ink: ["#a6e1ff", "#8fffbd", "#ff9bf2", "#ffe066"], bgGlow: ["rgba(60,160,255,0.10)", "rgba(120,255,180,0.07)"] },
];

const storeKey = "yy3-mk4-signal-pond";
const loadState = () => {
  try {
    const raw = localStorage.getItem(storeKey);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};
const saveState = (s) => {
  try {
    localStorage.setItem(storeKey, JSON.stringify(s));
  } catch {
    // ignore
  }
};

let state = {
  paused: false,
  density: 1.05,
  motion: 1.15,
  palette: 0,
};

const loaded = loadState();
if (loaded && typeof loaded === "object") {
  state = {
    ...state,
    paused: !!loaded.paused,
    density: clamp(Number(loaded.density ?? state.density), 0.6, 1.8),
    motion: clamp(Number(loaded.motion ?? state.motion), 0.6, 2.2),
    palette: clamp(Number(loaded.palette ?? state.palette), 0, palettes.length - 1),
  };
}

densityEl.value = String(state.density);
motionEl.value = String(state.motion);

let dpr = 1;
let w = 1;
let h = 1;
let tPrev = performance.now();

const waves = [];

let particles = [];
let targetCount = 0;

const pointer = {
  down: false,
  x: 0,
  y: 0,
  px: 0,
  py: 0,
  vx: 0,
  vy: 0,
  moved: false,
};

function setCanvasSize() {
  const rect = canvas.getBoundingClientRect();
  dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  w = Math.max(1, Math.floor(rect.width * dpr));
  h = Math.max(1, Math.floor(rect.height * dpr));
  canvas.width = w;
  canvas.height = h;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(dpr, dpr);
}

function desiredParticleCount() {
  const rect = canvas.getBoundingClientRect();
  const area = rect.width * rect.height;
  const base = area / 3800;
  return Math.floor(base * state.density);
}

function rebuildParticles() {
  targetCount = desiredParticleCount();
  const rect = canvas.getBoundingClientRect();
  const count = clamp(targetCount, 220, 2600);
  particles = new Array(count).fill(0).map(() => {
    const x = Math.random() * rect.width;
    const y = Math.random() * rect.height;
    return {
      x,
      y,
      bx: x,
      by: y,
      vx: 0,
      vy: 0,
      hue: Math.random(),
      jitter: 0.85 + Math.random() * 0.7,
    };
  });
}

function setPalette(idx) {
  state.palette = ((idx % palettes.length) + palettes.length) % palettes.length;
  const p = palettes[state.palette];
  const root = document.documentElement;
  root.style.setProperty("--bg", "#071018");
  // subtle: update canvas background using inline style so it still works without the font CDN
  canvas.style.background =
    `radial-gradient(1200px 800px at 30% 35%, ${p.bgGlow[0]}, transparent 55%), ` +
    `radial-gradient(900px 700px at 70% 65%, ${p.bgGlow[1]}, transparent 60%), ` +
    `linear-gradient(180deg, rgba(255,255,255,0.04), rgba(255,255,255,0))`;
}

function dropStone(x, y, strength = 1) {
  const rect = canvas.getBoundingClientRect();
  const cx = clamp(x, 0, rect.width);
  const cy = clamp(y, 0, rect.height);
  const s = 180 * strength;
  waves.push({
    x: cx,
    y: cy,
    r: 0,
    speed: 280 + Math.random() * 110,
    width: 44 + Math.random() * 18,
    strength: s,
    born: performance.now(),
  });
  if (waves.length > 14) waves.splice(0, waves.length - 14);
}

function onPointer(e, type) {
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left);
  const y = (e.clientY - rect.top);

  pointer.px = pointer.x;
  pointer.py = pointer.y;
  pointer.x = x;
  pointer.y = y;

  if (type === "down") {
    pointer.down = true;
    pointer.moved = false;
    pointer.vx = 0;
    pointer.vy = 0;
    dropStone(x, y, 0.9);
  } else if (type === "move") {
    if (!pointer.down) return;
    const dx = pointer.x - pointer.px;
    const dy = pointer.y - pointer.py;
    pointer.vx = dx;
    pointer.vy = dy;
    if (Math.hypot(dx, dy) > 0.4) pointer.moved = true;
  } else if (type === "up") {
    pointer.down = false;
    if (pointer.moved) {
      const speed = Math.hypot(pointer.vx, pointer.vy);
      dropStone(pointer.x, pointer.y, clamp(speed / 18, 0.5, 1.6));
    }
  }
}

canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  onPointer(e, "down");
});
canvas.addEventListener("pointermove", (e) => onPointer(e, "move"));
canvas.addEventListener("pointerup", (e) => onPointer(e, "up"));
canvas.addEventListener("pointercancel", (e) => onPointer(e, "up"));

pauseBtn.addEventListener("click", () => {
  state.paused = !state.paused;
  pauseBtn.textContent = state.paused ? "Resume" : "Pause";
  saveState(state);
});

clearBtn.addEventListener("click", () => {
  waves.length = 0;
});

paletteBtn.addEventListener("click", () => {
  setPalette(state.palette + 1);
  paletteBtn.textContent = `Palette: ${palettes[state.palette].name}`;
  saveState(state);
});

densityEl.addEventListener("input", () => {
  state.density = clamp(Number(densityEl.value), 0.6, 1.8);
  saveState(state);
});
densityEl.addEventListener("change", () => rebuildParticles());

motionEl.addEventListener("input", () => {
  state.motion = clamp(Number(motionEl.value), 0.6, 2.2);
  saveState(state);
});

window.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    state.paused = !state.paused;
    pauseBtn.textContent = state.paused ? "Resume" : "Pause";
    saveState(state);
  }
  if (e.key.toLowerCase() === "c") waves.length = 0;
  if (e.key.toLowerCase() === "p") paletteBtn.click();
});

function tick(now) {
  requestAnimationFrame(tick);
  const dt = clamp((now - tPrev) / 1000, 0, 0.033);
  tPrev = now;

  const rect = canvas.getBoundingClientRect();

  // Smoothly keep particle count roughly aligned with density (without rebuilding too often).
  const want = desiredParticleCount();
  if (Math.abs(want - targetCount) > 120) {
    rebuildParticles();
    targetCount = want;
  }

  if (!state.paused) {
    // Update waves
    for (let i = waves.length - 1; i >= 0; i--) {
      const wave = waves[i];
      wave.r += wave.speed * dt * state.motion;
      const age = (now - wave.born) / 1000;
      if (age > 4.2 || wave.r > Math.max(rect.width, rect.height) * 1.4) {
        waves.splice(i, 1);
      }
    }

    const damp = Math.pow(0.0009, dt); // stable damping at variable dt
    const spring = 14.0 * state.motion;
    const stirRadius = 90;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      // Spring toward base
      const ax0 = (p.bx - p.x) * spring;
      const ay0 = (p.by - p.y) * spring;
      p.vx += ax0 * dt;
      p.vy += ay0 * dt;

      // Wave impulses
      for (let j = 0; j < waves.length; j++) {
        const wv = waves[j];
        const dx = p.x - wv.x;
        const dy = p.y - wv.y;
        const dist = Math.hypot(dx, dy) + 1e-5;
        const delta = dist - wv.r;
        const band = wv.width;
        if (Math.abs(delta) < band) {
          const t = 1 - Math.abs(delta) / band;
          const pulse = Math.sin(t * Math.PI) * (wv.strength / 1200);
          const dir = delta >= 0 ? 1 : -1;
          const fx = (dx / dist) * pulse * dir;
          const fy = (dy / dist) * pulse * dir;
          p.vx += fx * 420 * dt * p.jitter;
          p.vy += fy * 420 * dt * p.jitter;
        }
      }

      // Pointer stir
      if (pointer.down) {
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const dist = Math.hypot(dx, dy);
        if (dist < stirRadius) {
          const t = 1 - dist / stirRadius;
          p.vx += pointer.vx * 14 * t * dt;
          p.vy += pointer.vy * 14 * t * dt;
        }
      }

      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  render(rect, now);
}

function render(rect, now) {
  const p = palettes[state.palette];
  const colors = p.ink;

  ctx.clearRect(0, 0, rect.width, rect.height);

  // soft fog
  const fog = ctx.createRadialGradient(
    rect.width * 0.32,
    rect.height * 0.35,
    20,
    rect.width * 0.32,
    rect.height * 0.35,
    Math.max(rect.width, rect.height) * 0.8
  );
  fog.addColorStop(0, "rgba(255,255,255,0.05)");
  fog.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, rect.width, rect.height);

  // rings
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < waves.length; i++) {
    const wv = waves[i];
    const age = clamp((now - wv.born) / 3600, 0, 1);
    const a = 0.32 * (1 - age);
    ctx.strokeStyle = `rgba(160,220,255,${a.toFixed(4)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(wv.x, wv.y, wv.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // particles
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const time = now / 1000;
  for (let i = 0; i < particles.length; i++) {
    const pt = particles[i];
    const c = colors[(i + Math.floor(pt.hue * 1000)) % colors.length];
    const drift = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(time * 0.8 + pt.hue * 6.283));
    const alpha = 0.12 + 0.22 * drift;
    ctx.fillStyle = rgbaFromHex(c, alpha);
    const r = 1.05 + 1.35 * drift;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  statsEl.textContent = `${particles.length} points, ${waves.length} ripples, ${palettes[state.palette].name}`;
}

function rgbaFromHex(hex, a) {
  const h = hex.replace("#", "").trim();
  const full = h.length === 3 ? h.split("").map((ch) => ch + ch).join("") : h;
  const n = parseInt(full, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${a.toFixed(4)})`;
}

function init() {
  setCanvasSize();
  setPalette(state.palette);
  rebuildParticles();

  pauseBtn.textContent = state.paused ? "Resume" : "Pause";
  paletteBtn.textContent = `Palette: ${palettes[state.palette].name}`;

  // a calm starting ripple
  const rect = canvas.getBoundingClientRect();
  dropStone(rect.width * 0.5, rect.height * 0.52, 0.75);
  dropStone(rect.width * 0.32, rect.height * 0.36, 0.55);

  tPrev = performance.now();
  requestAnimationFrame(tick);
}

let resizeTimer = 0;
window.addEventListener("resize", () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    setCanvasSize();
    rebuildParticles();
  }, 120);
});

init();

