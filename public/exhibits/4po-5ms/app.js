/* eslint-disable no-restricted-globals */
(() => {
  "use strict";

  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const canvas = /** @type {HTMLCanvasElement} */ ($("c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", {
    alpha: false,
    desynchronized: true,
  }));

  const ui = {
    toggle: /** @type {HTMLButtonElement} */ ($("toggle")),
    clear: /** @type {HTMLButtonElement} */ ($("clear")),
    reseed: /** @type {HTMLButtonElement} */ ($("reseed")),
    speed: /** @type {HTMLInputElement} */ ($("speed")),
    density: /** @type {HTMLInputElement} */ ($("density")),
    palette: /** @type {HTMLSelectElement} */ ($("palette")),
    lowMotion: /** @type {HTMLInputElement} */ ($("lowMotion")),
    help: $("help"),
  };

  const PALETTES = {
    night: {
      bg: "#0b0e14",
      ink: ["#89b4ff", "#b4befe", "#94e2d5", "#f5c2e7", "#cba6f7"],
      fade: 0.08,
    },
    ember: {
      bg: "#0e0b0a",
      ink: ["#ffb86c", "#ff6b6b", "#ffd166", "#fca311", "#f48c06"],
      fade: 0.09,
    },
    sea: {
      bg: "#071319",
      ink: ["#76c7ff", "#2dd4bf", "#34d399", "#a7f3d0", "#60a5fa"],
      fade: 0.07,
    },
    paper: {
      bg: "#f3f1ea",
      ink: ["#111827", "#1f2937", "#0f766e", "#7c3aed", "#b45309"],
      fade: 0.05,
    },
  };

  const state = {
    running: true,
    pointerDown: false,
    pointerX: 0,
    pointerY: 0,
    pointerVX: 0,
    pointerVY: 0,
    lastPointerX: 0,
    lastPointerY: 0,
    width: 1,
    height: 1,
    dpr: 1,
    seed: 1,
    t: 0,
    lastTs: 0,
    paletteKey: "night",
  };

  const storeKey = "exhibit:4po-5ms:settings";
  function loadSettings() {
    try {
      const raw = localStorage.getItem(storeKey);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (typeof s.speed === "number") ui.speed.value = String(s.speed);
      if (typeof s.density === "number") ui.density.value = String(s.density);
      if (typeof s.palette === "string" && s.palette in PALETTES)
        ui.palette.value = s.palette;
      if (typeof s.lowMotion === "boolean") ui.lowMotion.checked = s.lowMotion;
    } catch {
      // ignore
    }
  }
  function saveSettings() {
    try {
      localStorage.setItem(
        storeKey,
        JSON.stringify({
          speed: Number(ui.speed.value),
          density: Number(ui.density.value),
          palette: ui.palette.value,
          lowMotion: ui.lowMotion.checked,
        })
      );
    } catch {
      // ignore
    }
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function hash2(x, y, seed) {
    // Cheap deterministic hash in [0,1)
    const s =
      Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function valueNoise(x, y, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;

    const a = hash2(xi, yi, seed);
    const b = hash2(xi + 1, yi, seed);
    const c = hash2(xi, yi + 1, seed);
    const d = hash2(xi + 1, yi + 1, seed);

    const u = smoothstep(xf);
    const v = smoothstep(yf);

    const ab = a + (b - a) * u;
    const cd = c + (d - c) * u;
    return ab + (cd - ab) * v;
  }

  function curl(x, y, seed, scale) {
    const e = 0.0018;
    const nx = x * scale;
    const ny = y * scale;

    const n1 = valueNoise(nx, ny + e, seed);
    const n2 = valueNoise(nx, ny - e, seed);
    const a = (n1 - n2) / (2 * e);

    const n3 = valueNoise(nx + e, ny, seed);
    const n4 = valueNoise(nx - e, ny, seed);
    const b = (n3 - n4) / (2 * e);

    // Perp gradient
    return { vx: a, vy: -b };
  }

  function pick(arr, r) {
    return arr[Math.floor(r * arr.length) % arr.length];
  }

  /** @type {{x:number,y:number,vx:number,vy:number,life:number,ttl:number,hue:string,th:number}[]} */
  let particles = [];

  function reseed() {
    state.seed = (Math.random() * 1e9) | 0;
    state.t = 0;
    particles = [];
    clear(true);
    ui.help.textContent = "New seed. Try a slow drag.";
  }

  function setPalette(key) {
    state.paletteKey = key in PALETTES ? key : "night";
    const p = PALETTES[state.paletteKey];
    document.documentElement.style.background = p.bg;
    document.body.style.background = p.bg;
    clear(true);
  }

  function clear(hard) {
    const p = PALETTES[state.paletteKey];
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = p.bg;
    ctx.globalAlpha = hard ? 1 : 0.35;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.25);
    state.dpr = dpr;
    state.width = Math.max(1, rect.width);
    state.height = Math.max(1, rect.height);
    canvas.width = Math.floor(state.width * dpr);
    canvas.height = Math.floor(state.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    clear(true);
  }

  function spawn(n, centerBias) {
    const p = PALETTES[state.paletteKey];
    const w = state.width;
    const h = state.height;

    for (let i = 0; i < n; i++) {
      const r = Math.random();
      const bias = centerBias ? 0.75 : 0.25;
      const nearPointer = state.pointerDown || r < bias;

      const x = nearPointer
        ? state.pointerX + (Math.random() - 0.5) * 26
        : Math.random() * w;
      const y = nearPointer
        ? state.pointerY + (Math.random() - 0.5) * 26
        : Math.random() * h;

      const hue = pick(p.ink, Math.random());
      const ttl = 120 + Math.random() * 160;
      const th = 0.75 + Math.random() * 1.75;
      particles.push({
        x: clamp(x, 0, w),
        y: clamp(y, 0, h),
        vx: 0,
        vy: 0,
        life: 0,
        ttl,
        hue,
        th,
      });
    }
  }

  function step(dt) {
    const p = PALETTES[state.paletteKey];
    const speed = Number(ui.speed.value) / 100;
    const density = Number(ui.density.value) / 100;
    const lowMotion = ui.lowMotion.checked;

    const targetCount = Math.floor(250 + density * 1600);
    if (particles.length < targetCount) {
      const burst = lowMotion ? 1 : 2;
      spawn(burst, false);
    } else if (particles.length > targetCount) {
      particles.length = targetCount;
    }

    // Fade with alpha to keep trails but avoid permanent burn-in
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = p.bg;
    ctx.globalAlpha = p.fade * (lowMotion ? 1.15 : 1);
    ctx.fillRect(0, 0, state.width, state.height);
    ctx.restore();

    const base = 120;
    const accel = 0.55 + speed * 2.3;
    const scale = 0.0023 + speed * 0.0052;
    const push = state.pointerDown ? 1 : 0;

    const maxStep = lowMotion ? 0.9 : 1.4;
    const time = state.t;

    ctx.save();
    ctx.globalCompositeOperation = state.paletteKey === "paper" ? "multiply" : "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      const px = a.x;
      const py = a.y;

      const c = curl(px + time * 24, py - time * 18, state.seed, scale);
      let vx = (c.vx * 0.9 + (hash2(i, state.seed, 13) - 0.5) * 0.15) * accel;
      let vy = (c.vy * 0.9 + (hash2(i, state.seed, 37) - 0.5) * 0.15) * accel;

      if (push) {
        const dx = px - state.pointerX;
        const dy = py - state.pointerY;
        const d2 = dx * dx + dy * dy;
        const fall = 1 / (1 + d2 * 0.012);
        vx += (state.pointerVY * 0.02 - dx * 0.035) * fall;
        vy += (-state.pointerVX * 0.02 - dy * 0.035) * fall;
      }

      const stepMul = clamp(dt * base, 0.2, maxStep);
      const nx = px + vx * stepMul;
      const ny = py + vy * stepMul;

      ctx.strokeStyle = a.hue;
      ctx.globalAlpha = lowMotion ? 0.45 : 0.55;
      ctx.lineWidth = a.th;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(nx, ny);
      ctx.stroke();

      a.x = nx;
      a.y = ny;
      a.life += 1;

      if (
        a.life > a.ttl ||
        nx < -12 ||
        ny < -12 ||
        nx > state.width + 12 ||
        ny > state.height + 12
      ) {
        a.x = state.pointerDown ? state.pointerX : Math.random() * state.width;
        a.y = state.pointerDown ? state.pointerY : Math.random() * state.height;
        a.life = 0;
        a.ttl = 110 + Math.random() * 200;
        a.th = 0.7 + Math.random() * 1.9;
        a.hue = pick(p.ink, Math.random());
      }
    }

    ctx.restore();
  }

  function frame(ts) {
    if (!state.lastTs) state.lastTs = ts;
    const rawDt = (ts - state.lastTs) / 1000;
    state.lastTs = ts;

    const lowMotion = ui.lowMotion.checked;
    const speed = Number(ui.speed.value) / 100;

    // "5ms" idea: as speed rises, we sneak toward micro-steps.
    // Low motion collapses toward fewer updates.
    const maxSub = lowMotion ? 1 : 3;
    const sub = clamp(Math.floor(1 + speed * maxSub), 1, maxSub);
    const dt = clamp(rawDt, 0, 0.05) / sub;

    if (state.running) {
      for (let i = 0; i < sub; i++) {
        state.t += dt;
        step(dt);
      }
    }

    requestAnimationFrame(frame);
  }

  function pointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (state.width / rect.width);
    const y = (e.clientY - rect.top) * (state.height / rect.height);
    return { x: clamp(x, 0, state.width), y: clamp(y, 0, state.height) };
  }

  function onPointerDown(e) {
    canvas.setPointerCapture(e.pointerId);
    state.pointerDown = true;
    const p = pointerPos(e);
    state.pointerX = p.x;
    state.pointerY = p.y;
    state.lastPointerX = p.x;
    state.lastPointerY = p.y;
    state.pointerVX = 0;
    state.pointerVY = 0;
    spawn(ui.lowMotion.checked ? 18 : 40, true);
    ui.help.textContent = "Hold, then drift. Let it tug back.";
  }

  function onPointerMove(e) {
    const p = pointerPos(e);
    const dx = p.x - state.lastPointerX;
    const dy = p.y - state.lastPointerY;
    state.pointerVX = dx;
    state.pointerVY = dy;
    state.pointerX = p.x;
    state.pointerY = p.y;
    state.lastPointerX = p.x;
    state.lastPointerY = p.y;
  }

  function onPointerUp(e) {
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    state.pointerDown = false;
    state.pointerVX = 0;
    state.pointerVY = 0;
    ui.help.textContent = "Tip: tap once to seed a small bloom.";
  }

  function applyPrefersReducedMotion() {
    const prefers = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!prefers) return;
    if (prefers.matches) ui.lowMotion.checked = true;
    prefers.addEventListener?.("change", (ev) => {
      ui.lowMotion.checked = ev.matches;
      saveSettings();
    });
  }

  function init() {
    loadSettings();
    applyPrefersReducedMotion();
    setPalette(ui.palette.value);
    resize();

    ui.toggle.addEventListener("click", () => {
      state.running = !state.running;
      ui.toggle.textContent = state.running ? "Pause" : "Play";
      ui.help.textContent = state.running ? "Back to it." : "Paused. Breathe.";
    });
    ui.clear.addEventListener("click", () => {
      clear(true);
      ui.help.textContent = "Cleared.";
    });
    ui.reseed.addEventListener("click", reseed);

    ui.speed.addEventListener("input", saveSettings);
    ui.density.addEventListener("input", saveSettings);
    ui.lowMotion.addEventListener("change", () => {
      saveSettings();
      ui.help.textContent = ui.lowMotion.checked
        ? "Low motion on. It will calm down."
        : "Low motion off. It will run hot.";
    });
    ui.palette.addEventListener("change", () => {
      setPalette(ui.palette.value);
      saveSettings();
      ui.help.textContent = "Palette switched.";
    });

    window.addEventListener("resize", resize, { passive: true });
    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerup", onPointerUp, { passive: true });
    canvas.addEventListener("pointercancel", onPointerUp, { passive: true });
    canvas.addEventListener("pointerleave", () => {
      state.pointerDown = false;
    });

    // Starting bed
    spawn(700, false);
    requestAnimationFrame(frame);
  }

  init();
})();
