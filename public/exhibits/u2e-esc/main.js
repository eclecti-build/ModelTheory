(() => {
  "use strict";

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);

  function fnv1a32(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function rand() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function mix32(x) {
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b);
    x ^= x >>> 16;
    return x >>> 0;
  }

  function makeNoise2(seedInt) {
    const s = seedInt >>> 0;
    const h2 = (ix, iy) => {
      let x = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + s) >>> 0;
      x = mix32(x);
      return x / 4294967296;
    };

    return function noise2(x, y) {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      const a = h2(ix, iy);
      const b = h2(ix + 1, iy);
      const c = h2(ix, iy + 1);
      const d = h2(ix + 1, iy + 1);
      const ux = smooth(fx);
      const uy = smooth(fy);
      return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
    };
  }

  function prettySeed(seedInt) {
    return (seedInt >>> 0).toString(36).padStart(7, "0");
  }

  function loadState() {
    try {
      const raw = localStorage.getItem("u2e-esc:state");
      if (!raw) return null;
      const st = JSON.parse(raw);
      if (!st || typeof st !== "object") return null;
      return st;
    } catch {
      return null;
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem("u2e-esc:state", JSON.stringify(state));
    } catch {
      // ignore
    }
  }

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) return;

  const modeChip = document.getElementById("modeChip");
  const seedChip = document.getElementById("seedChip");
  const helpBtn = document.getElementById("helpBtn");
  const resetBtn = document.getElementById("resetBtn");
  const quietBtn = document.getElementById("quietBtn");
  const help = document.getElementById("help");

  const MODES = [
    { id: "field", name: "Field" },
    { id: "grid", name: "Grid" },
    { id: "glass", name: "Glass" },
  ];

  const pointer = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    down: false,
    shift: false,
    active: false,
  };

  let dpr = 1;
  let W = 1;
  let H = 1;
  let paused = false;

  const state0 = loadState();
  let seedInt =
    state0 && typeof state0.seedInt === "number" ? (state0.seedInt >>> 0) : (Date.now() >>> 0);
  let modeIndex =
    state0 && typeof state0.modeIndex === "number"
      ? clamp(state0.modeIndex | 0, 0, MODES.length - 1)
      : 0;
  let quiet = state0 && !!state0.quiet;

  let rand = mulberry32(seedInt);
  let noise2 = makeNoise2(seedInt);

  const gates = [];
  const particles = [];

  function applySize() {
    dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    W = Math.max(1, Math.floor(window.innerWidth));
    H = Math.max(1, Math.floor(window.innerHeight));
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function syncHud() {
    const m = MODES[modeIndex];
    modeChip.textContent = "mode: " + m.name;
    seedChip.textContent = "seed: " + prettySeed(seedInt);
    quietBtn.setAttribute("aria-pressed", quiet ? "true" : "false");
  }

  function reseed(nextSeedInt) {
    seedInt = (nextSeedInt >>> 0) || 1;
    rand = mulberry32(seedInt);
    noise2 = makeNoise2(seedInt);
    gates.length = 0;
    initParticles(true);
    syncHud();
    saveState({ seedInt, modeIndex, quiet });
  }

  function initParticles(force) {
    const target = quiet ? 900 : 1800;
    if (!force && particles.length === target) return;
    particles.length = 0;
    for (let i = 0; i < target; i++) {
      particles.push({
        x: rand() * W,
        y: rand() * H,
        vx: (rand() - 0.5) * 0.2,
        vy: (rand() - 0.5) * 0.2,
        hue: rand() * 360,
        life: rand() * 1,
        hop: 0,
      });
    }
  }

  function addGate(x, y) {
    const m = MODES[modeIndex].id;
    const base = quiet ? 0.8 : 1;
    const g = {
      x,
      y,
      r: lerp(26, 70, rand()) * base,
      s: (rand() < 0.5 ? -1 : 1) * lerp(0.9, 1.8, rand()) * base,
      t: 0,
      kind: m === "grid" ? "portal" : rand() < 0.6 ? "pull" : "push",
    };
    gates.push(g);
    if (gates.length > 16) gates.shift();
  }

  function eraseNear(x, y) {
    for (let i = gates.length - 1; i >= 0; i--) {
      const g = gates[i];
      const dx = g.x - x;
      const dy = g.y - y;
      if (dx * dx + dy * dy < (g.r * 0.9) * (g.r * 0.9)) {
        gates.splice(i, 1);
        break;
      }
    }
  }

  function wrap(p) {
    if (p.x < 0) p.x += W;
    if (p.x >= W) p.x -= W;
    if (p.y < 0) p.y += H;
    if (p.y >= H) p.y -= H;
  }

  function flow(x, y, t, modeId) {
    const nx = x / 260;
    const ny = y / 260;
    const n0 = noise2(nx + 0.06 * Math.cos(t * 0.12), ny + 0.06 * Math.sin(t * 0.1));
    const n1 = noise2(nx * 0.45 + 9.2, ny * 0.45 - 3.7);

    let a = TAU * (n0 * 0.9 + n1 * 0.25);
    if (modeId === "grid") a = Math.round((a / TAU) * 8) * (TAU / 8);
    if (modeId === "glass") a += Math.sin(t * 0.2 + n0 * TAU) * 0.6;

    return { x: Math.cos(a), y: Math.sin(a), a };
  }

  function influence(p, modeId) {
    let fx = 0;
    let fy = 0;

    if (pointer.active) {
      const dx = pointer.x - p.x;
      const dy = pointer.y - p.y;
      const d2 = dx * dx + dy * dy + 120;
      const pull = pointer.down ? 680 : 260;
      const k = pull / d2;
      fx += dx * k;
      fy += dy * k;
    }

    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      const dx = g.x - p.x;
      const dy = g.y - p.y;
      const d2 = dx * dx + dy * dy + 60;
      const d = Math.sqrt(d2);

      if (modeId === "grid" && g.kind === "portal") {
        if (p.hop <= 0 && d < g.r * 0.8) {
          const mx = W - g.x;
          const my = H - g.y;
          p.x = lerp(p.x, mx + dx * 0.2, 0.85);
          p.y = lerp(p.y, my + dy * 0.2, 0.85);
          p.vx *= -0.2;
          p.vy *= -0.2;
          p.hop = 18 + (rand() * 16) | 0;
        }
      } else {
        const sign = g.kind === "push" ? -1 : 1;
        const k = (sign * g.s * 520) / (d2 + 40);
        fx += dx * k;
        fy += dy * k;
        if (d < g.r) {
          const wob = (g.r - d) / g.r;
          p.hue = (p.hue + wob * 0.9) % 360;
        }
      }
    }

    return { x: fx, y: fy };
  }

  function drawGates(t, modeId) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      g.t += 0.016;
      const pulse = 0.5 + 0.5 * Math.sin(t * 1.2 + i * 1.7);
      const rr = g.r * (0.9 + pulse * 0.18);

      const hue = (210 + i * 34 + g.s * 18 + t * 12) % 360;
      ctx.strokeStyle = `hsla(${hue}, 90%, 70%, ${quiet ? 0.2 : 0.28})`;
      ctx.lineWidth = modeId === "grid" ? 1.2 : 1.0;

      ctx.beginPath();
      ctx.arc(g.x, g.y, rr, 0, TAU);
      ctx.stroke();

      if (modeId === "glass") {
        ctx.strokeStyle = `hsla(${(hue + 40) % 360}, 90%, 65%, 0.12)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(g.x, g.y, rr * 0.55, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawParticles(t, modeId) {
    const alpha = quiet ? 0.05 : 0.035;
    ctx.save();
    ctx.globalCompositeOperation = modeId === "grid" ? "source-over" : "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const sp = Math.hypot(p.vx, p.vy);
      const hue = (p.hue + sp * 110 + (modeId === "grid" ? 40 : 0)) % 360;
      const lw = modeId === "grid" ? 1.0 : 1.2;
      ctx.strokeStyle = `hsla(${hue}, 85%, 70%, ${alpha})`;
      ctx.lineWidth = lw;

      const x0 = p.x;
      const y0 = p.y;
      const x1 = p.x - p.vx * (modeId === "glass" ? 18 : 10);
      const y1 = p.y - p.vy * (modeId === "glass" ? 18 : 10);

      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function step(dt, t) {
    const modeId = MODES[modeIndex].id;
    const base = quiet ? 0.78 : 1;
    const speed = (modeId === "grid" ? 0.95 : 1.15) * base;
    const damp = modeId === "glass" ? 0.925 : 0.91;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.hop > 0) p.hop--;

      const f = flow(p.x, p.y, t, modeId);
      const inf = influence(p, modeId);

      const ax = f.x * 0.65 + inf.x * 0.0013;
      const ay = f.y * 0.65 + inf.y * 0.0013;

      p.vx = (p.vx * damp + ax * dt * 60) * speed;
      p.vy = (p.vy * damp + ay * dt * 60) * speed;

      const maxV = quiet ? 1.6 : 2.3;
      const v = Math.hypot(p.vx, p.vy);
      if (v > maxV) {
        const s = maxV / v;
        p.vx *= s;
        p.vy *= s;
      }

      p.x += p.vx * dt * 60;
      p.y += p.vy * dt * 60;
      wrap(p);

      p.life += dt * 0.08;
      if (p.life > 1) p.life -= 1;
      p.hue = (p.hue + dt * 14 + (f.a * 0.02)) % 360;
    }
  }

  let last = performance.now();
  let t0 = performance.now();

  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    const t = (now - t0) / 1000;

    const fade = quiet ? 0.12 : 0.06;
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(7, 8, 12, ${fade})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    const modeId = MODES[modeIndex].id;

    if (!paused) step(dt, t);
    drawGates(t, modeId);
    drawParticles(t, modeId);

    requestAnimationFrame(frame);
  }

  function nextMode() {
    modeIndex = (modeIndex + 1) % MODES.length;
    gates.length = 0;
    initParticles(true);
    syncHud();
    saveState({ seedInt, modeIndex, quiet });
  }

  function toggleQuiet() {
    quiet = !quiet;
    initParticles(true);
    syncHud();
    saveState({ seedInt, modeIndex, quiet });
  }

  function toggleHelp() {
    const open = helpBtn.getAttribute("aria-expanded") === "true";
    helpBtn.setAttribute("aria-expanded", open ? "false" : "true");
    if (open) help.hidden = true;
    else help.hidden = false;
  }

  function reset() {
    reseed((Date.now() ^ ((Math.random() * 1e9) | 0)) >>> 0);
  }

  function setPointerFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    const px = (e.clientX - r.left) * (W / r.width);
    const py = (e.clientY - r.top) * (H / r.height);
    const nx = clamp(px, 0, W);
    const ny = clamp(py, 0, H);
    pointer.vx = nx - pointer.x;
    pointer.vy = ny - pointer.y;
    pointer.x = nx;
    pointer.y = ny;
    pointer.active = true;
  }

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      setPointerFromEvent(e);
      pointer.down = true;
      pointer.shift = !!e.shiftKey;
      canvas.setPointerCapture(e.pointerId);
      if (pointer.shift) eraseNear(pointer.x, pointer.y);
      else addGate(pointer.x, pointer.y);
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointermove",
    (e) => {
      setPointerFromEvent(e);
      pointer.shift = !!e.shiftKey;
      if (pointer.down && pointer.shift) eraseNear(pointer.x, pointer.y);
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointerup",
    () => {
      pointer.down = false;
    },
    { passive: true }
  );

  canvas.addEventListener("pointercancel", () => {
    pointer.down = false;
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      nextMode();
      return;
    }
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      paused = !paused;
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "r") {
      e.preventDefault();
      reset();
      return;
    }
    if (k === "q") {
      e.preventDefault();
      toggleQuiet();
    }
  });

  window.addEventListener(
    "blur",
    () => {
      pointer.down = false;
    },
    { passive: true }
  );

  window.addEventListener(
    "resize",
    () => {
      applySize();
      initParticles(true);
    },
    { passive: true }
  );

  helpBtn?.addEventListener("click", toggleHelp);
  resetBtn?.addEventListener("click", reset);
  quietBtn?.addEventListener("click", toggleQuiet);

  applySize();
  initParticles(true);
  syncHud();

  ctx.fillStyle = "rgb(7, 8, 12)";
  ctx.fillRect(0, 0, W, H);

  requestAnimationFrame(frame);

  // Keep the seed stable if the page reloads quickly.
  saveState({ seedInt, modeIndex, quiet });
})();
