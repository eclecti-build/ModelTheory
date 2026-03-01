(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const metaEl = document.getElementById("meta");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp01(x) {
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function hash2(i, j, seed) {
    let x = (i | 0) * 374761393 + (j | 0) * 668265263 + (seed | 0) * 2147483647;
    x = (x ^ (x >>> 13)) * 1274126177;
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
  }

  function valueNoise2(x, y, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const u = smoothstep(fx);
    const v = smoothstep(fy);

    const a = hash2(ix, iy, seed);
    const b = hash2(ix + 1, iy, seed);
    const c = hash2(ix, iy + 1, seed);
    const d = hash2(ix + 1, iy + 1, seed);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }

  function fbm2(x, y, seed) {
    let amp = 0.55;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    for (let o = 0; o < 5; o++) {
      sum += amp * valueNoise2(x * freq, y * freq, seed + o * 1013);
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / norm;
  }

  const state = {
    w: 0,
    h: 0,
    seed: 0,
    paused: false,
    t: 0,
    mouse: { x: 0, y: 0, active: false, vx: 0, vy: 0 },
    particles: [],
    palette: {
      bg: "#05070a",
      ink: "rgba(210, 234, 255, 0.75)",
      accent: "rgba(255, 214, 140, 0.62)",
      ghost: "rgba(133, 255, 218, 0.35)",
    },
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.w * DPR);
    canvas.height = Math.floor(state.h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = state.palette.bg;
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function reseed(nextSeed) {
    state.seed = (nextSeed >>> 0) || ((Math.random() * 2 ** 32) >>> 0);
    const rng = mulberry32(state.seed);

    const hueA = Math.floor(rng() * 360);
    const hueB = (hueA + 40 + Math.floor(rng() * 80)) % 360;
    const hueC = (hueA + 160 + Math.floor(rng() * 80)) % 360;

    state.palette = {
      bg: `hsl(${hueA} 30% 4%)`,
      ink: `hsla(${hueB} 85% 84% / 0.72)`,
      accent: `hsla(${hueC} 90% 72% / 0.60)`,
      ghost: `hsla(${(hueB + 150) % 360} 90% 70% / 0.30)`,
    };

    state.t = 0;
    state.particles = [];

    const count = Math.floor(1800 + rng() * 2200);
    for (let i = 0; i < count; i++) {
      state.particles.push({
        x: rng() * state.w,
        y: rng() * state.h,
        px: 0,
        py: 0,
        life: rng(),
        speed: 0.55 + rng() * 1.25,
        lane: rng(),
      });
    }

    ctx.fillStyle = state.palette.bg;
    ctx.fillRect(0, 0, state.w, state.h);
    updateMeta();
  }

  function updateMeta() {
    if (!metaEl) return;
    metaEl.textContent = `Seed ${state.seed.toString(16).padStart(8, "0")}`;
  }

  function fieldAngle(x, y, t) {
    const s = state.seed | 0;
    const scale = 0.0025;
    const drift = 0.00035;
    const nx = x * scale + t * drift;
    const ny = y * scale - t * drift * 0.7;
    const n = fbm2(nx, ny, s);
    const base = n * Math.PI * 2;

    if (state.mouse.active) {
      const dx = x - state.mouse.x;
      const dy = y - state.mouse.y;
      const r2 = dx * dx + dy * dy;
      const r = Math.sqrt(r2) + 1e-3;
      const pull = 220 / (r + 18);
      const swirl = (state.mouse.vx * dy - state.mouse.vy * dx) * 0.0009;
      const bend = clamp01(pull / 8) * (0.8 + 0.2 * Math.sin(t * 0.008));
      const toward = Math.atan2(-dy, -dx);
      return lerp(base + swirl, toward, bend);
    }

    return base;
  }

  function step(dtMs) {
    state.t += dtMs;
    const t = state.t;

    ctx.fillStyle = `rgba(0, 0, 0, 0.06)`;
    ctx.fillRect(0, 0, state.w, state.h);

    ctx.lineWidth = 1;
    ctx.lineCap = "round";

    for (const p of state.particles) {
      p.px = p.x;
      p.py = p.y;

      const a = fieldAngle(p.x, p.y, t + p.lane * 1000);
      const vx = Math.cos(a);
      const vy = Math.sin(a);
      p.x += vx * p.speed;
      p.y += vy * p.speed;

      p.life -= 0.0012 * (0.65 + p.speed * 0.35);

      let wrapped = false;
      if (p.x < -10) {
        p.x = state.w + 10;
        wrapped = true;
      } else if (p.x > state.w + 10) {
        p.x = -10;
        wrapped = true;
      }
      if (p.y < -10) {
        p.y = state.h + 10;
        wrapped = true;
      } else if (p.y > state.h + 10) {
        p.y = -10;
        wrapped = true;
      }

      if (p.life <= 0 || wrapped) {
        const rng = mulberry32(((state.seed + (p.lane * 1e9) | 0) + (t | 0)) >>> 0);
        p.x = rng() * state.w;
        p.y = rng() * state.h;
        p.life = 0.6 + 0.4 * rng();
        p.speed = 0.55 + rng() * 1.25;
        p.lane = rng();
        continue;
      }

      const k = clamp01(p.life * 1.6);
      ctx.strokeStyle = p.speed > 1.25 ? state.palette.accent : p.speed > 0.85 ? state.palette.ink : state.palette.ghost;
      ctx.globalAlpha = 0.18 + 0.42 * k;
      ctx.beginPath();
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(34, Math.max(0, now - last));
    last = now;
    if (!state.paused) step(dt);
    requestAnimationFrame(frame);
  }

  function clear() {
    ctx.fillStyle = state.palette.bg;
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    state.mouse.vx = x - state.mouse.x;
    state.mouse.vy = y - state.mouse.y;
    state.mouse.x = x;
    state.mouse.y = y;
    state.mouse.active = true;
  }

  function onPointerLeave() {
    state.mouse.active = false;
    state.mouse.vx = 0;
    state.mouse.vy = 0;
  }

  function onKeyDown(e) {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      state.paused = !state.paused;
      return;
    }
    const k = (e.key || "").toLowerCase();
    if (k === "r") reseed(((Math.random() * 2 ** 32) >>> 0) ^ (performance.now() | 0));
    if (k === "c") clear();
  }

  window.addEventListener("resize", resize, { passive: true });
  canvas.addEventListener("pointermove", onPointerMove, { passive: true });
  canvas.addEventListener("pointerdown", onPointerMove, { passive: true });
  canvas.addEventListener("pointerleave", onPointerLeave, { passive: true });
  window.addEventListener("keydown", onKeyDown);

  resize();
  reseed(((Date.now() ^ (performance.now() | 0)) >>> 0) + ((Math.random() * 2 ** 32) >>> 0));
  requestAnimationFrame(frame);
})();
