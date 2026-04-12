(() => {
  "use strict";

  /** @type {HTMLCanvasElement | null} */
  const canvas = document.getElementById("c");
  if (!canvas) return;

  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) return;

  const btnMode = /** @type {HTMLButtonElement | null} */ (document.getElementById("btnMode"));
  const btnClear = /** @type {HTMLButtonElement | null} */ (document.getElementById("btnClear"));
  const btnShuffle = /** @type {HTMLButtonElement | null} */ (document.getElementById("btnShuffle"));
  const chkLowPower = /** @type {HTMLInputElement | null} */ (document.getElementById("chkLowPower"));
  const chkTrails = /** @type {HTMLInputElement | null} */ (document.getElementById("chkTrails"));

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const now = () => performance.now();

  const lsKey = "b15-cb6:latticeGarden:v1";
  const loadPrefs = () => {
    try {
      const raw = localStorage.getItem(lsKey);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };
  const savePrefs = (prefs) => {
    try {
      localStorage.setItem(lsKey, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  };

  const palettes = [
    { bg: ["#070a12", "#0c1426"], line: "#bfe3ff", dot: "#ffffff", seed: ["#b7ffea", "#ffd5a8"] },
    { bg: ["#070812", "#1b1033"], line: "#e5d7ff", dot: "#ffffff", seed: ["#ffb4e6", "#a6ffde"] },
    { bg: ["#050c11", "#092037"], line: "#b8fffc", dot: "#e9feff", seed: ["#9cf0ff", "#ffeaa6"] },
    { bg: ["#0c0b08", "#1c1a12"], line: "#ffe7be", dot: "#fff7ec", seed: ["#ffd0a0", "#c2ffd9"] },
  ];

  const prefs = loadPrefs() || { lowPower: false, trails: false, palette: 0, mode: "plant" };
  prefs.palette = clamp(prefs.palette | 0, 0, palettes.length - 1);
  if (prefs.mode !== "plant" && prefs.mode !== "tug") prefs.mode = "plant";

  if (chkLowPower) chkLowPower.checked = !!prefs.lowPower;
  if (chkTrails) chkTrails.checked = !!prefs.trails;

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    paused: false,
    lowPower: !!prefs.lowPower,
    trails: !!prefs.trails,
    palette: prefs.palette,
    mode: prefs.mode,
    t0: now(),
    grid: {
      cols: 0,
      rows: 0,
      step: 0,
      bx: /** @type {Float32Array} */ (new Float32Array(0)),
      by: /** @type {Float32Array} */ (new Float32Array(0)),
      dx: /** @type {Float32Array} */ (new Float32Array(0)),
      dy: /** @type {Float32Array} */ (new Float32Array(0)),
    },
    pointer: {
      x: 0,
      y: 0,
      down: false,
      moved: false,
      id: /** @type {number | null} */ (null),
      tDown: 0,
      xDown: 0,
      yDown: 0,
    },
    wind: { ax: 0.9, ay: 1.2, bx: -1.3, by: 0.8 },
  };

  /**
   * @typedef {Object} Seed
   * @property {number} x
   * @property {number} y
   * @property {number} vx
   * @property {number} vy
   * @property {number} strength
   * @property {number} radius
   * @property {number} phase
   * @property {number} huePick
   */

  /** @type {Seed[]} */
  const seeds = [];

  const palette = () => palettes[state.palette];

  const applyPaletteToPage = () => {
    const p = palette();
    document.documentElement.style.background = `radial-gradient(1300px 900px at 20% 15%, ${p.bg[1]}, ${p.bg[0]})`;
  };
  applyPaletteToPage();

  const setMode = (mode) => {
    state.mode = mode;
    if (btnMode) {
      btnMode.textContent = mode === "plant" ? "Mode: Plant" : "Mode: Tug";
      btnMode.setAttribute("aria-pressed", mode === "tug" ? "true" : "false");
    }
    prefs.mode = mode;
    savePrefs(prefs);
  };
  setMode(state.mode);

  const shufflePalette = () => {
    state.palette = (state.palette + 1) % palettes.length;
    prefs.palette = state.palette;
    savePrefs(prefs);
    applyPaletteToPage();
  };

  const clearSeeds = () => {
    seeds.length = 0;
  };

  const addSeed = (x, y) => {
    const maxSeeds = state.lowPower ? 10 : 16;
    if (seeds.length >= maxSeeds) seeds.shift();
    const p = palette();
    const huePick = Math.random() < 0.55 ? 0 : 1;
    seeds.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 28,
      vy: (Math.random() - 0.5) * 28,
      strength: lerp(0.65, 1.25, Math.random()),
      radius: lerp(Math.min(state.w, state.h) * 0.08, Math.min(state.w, state.h) * 0.17, Math.random()),
      phase: Math.random() * Math.PI * 2,
      huePick,
      color: p.seed[huePick],
    });
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    state.dpr = dpr;
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));

    canvas.width = Math.floor(state.w * dpr);
    canvas.height = Math.floor(state.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const minDim = Math.min(state.w, state.h);
    const step = state.lowPower ? clamp(Math.floor(minDim / 26), 22, 34) : clamp(Math.floor(minDim / 38), 16, 26);
    const cols = Math.max(8, Math.floor(state.w / step) + 2);
    const rows = Math.max(8, Math.floor(state.h / step) + 2);
    const n = cols * rows;

    const bx = new Float32Array(n);
    const by = new Float32Array(n);
    const dx = new Float32Array(n);
    const dy = new Float32Array(n);

    const x0 = (state.w - (cols - 1) * step) * 0.5;
    const y0 = (state.h - (rows - 1) * step) * 0.5;
    let i = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const jitter = (r % 2) * (step * 0.5);
        bx[i] = x0 + c * step + jitter;
        by[i] = y0 + r * step * 0.92;
        i++;
      }
    }

    state.grid = { cols, rows, step, bx, by, dx, dy };
  };

  resize();
  window.addEventListener("resize", resize, { passive: true });

  const pointerPos = (ev) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clamp(ev.clientX - rect.left, 0, rect.width),
      y: clamp(ev.clientY - rect.top, 0, rect.height),
    };
  };

  const nearestSeedIndex = (x, y, maxDist) => {
    let best = -1;
    let bestD2 = maxDist * maxDist;
    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      const dx = s.x - x;
      const dy = s.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  };

  const setLowPower = (v) => {
    state.lowPower = !!v;
    prefs.lowPower = state.lowPower;
    savePrefs(prefs);
    resize();
  };

  const setTrails = (v) => {
    state.trails = !!v;
    prefs.trails = state.trails;
    savePrefs(prefs);
  };

  if (chkLowPower) chkLowPower.addEventListener("change", () => setLowPower(chkLowPower.checked));
  if (chkTrails) chkTrails.addEventListener("change", () => setTrails(chkTrails.checked));

  if (btnMode) btnMode.addEventListener("click", () => setMode(state.mode === "plant" ? "tug" : "plant"));
  if (btnClear) btnClear.addEventListener("click", clearSeeds);
  if (btnShuffle) btnShuffle.addEventListener("click", shufflePalette);

  const cancelDrag = () => {
    state.pointer.down = false;
    state.pointer.moved = false;
    state.pointer.id = null;
  };

  canvas.addEventListener(
    "pointerdown",
    (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      const p = pointerPos(ev);
      state.pointer.down = true;
      state.pointer.moved = false;
      state.pointer.id = ev.pointerId;
      state.pointer.tDown = now();
      state.pointer.xDown = p.x;
      state.pointer.yDown = p.y;
      state.pointer.x = p.x;
      state.pointer.y = p.y;
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointermove",
    (ev) => {
      const p = pointerPos(ev);
      state.pointer.x = p.x;
      state.pointer.y = p.y;
      if (!state.pointer.down) return;
      const dx = p.x - state.pointer.xDown;
      const dy = p.y - state.pointer.yDown;
      if (dx * dx + dy * dy > 9) state.pointer.moved = true;

      if (state.mode === "plant") {
        state.wind.ax = lerp(state.wind.ax, clamp(dx / 140, -2.2, 2.2), 0.25);
        state.wind.by = lerp(state.wind.by, clamp(dy / 140, -2.2, 2.2), 0.25);
      }
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointerup",
    (ev) => {
      const p = pointerPos(ev);
      const held = now() - state.pointer.tDown;
      const moved = state.pointer.moved;
      const isTap = !moved && held < 360;
      if (state.mode === "plant" && isTap) addSeed(p.x, p.y);
      cancelDrag();
      try {
        canvas.releasePointerCapture(ev.pointerId);
      } catch {
        // ignore
      }
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointercancel",
    () => {
      cancelDrag();
    },
    { passive: true }
  );

  window.addEventListener("keydown", (ev) => {
    const k = ev.key.toLowerCase();
    if (k === " ") {
      ev.preventDefault();
      state.paused = !state.paused;
      return;
    }
    if (k === "m") {
      setMode(state.mode === "plant" ? "tug" : "plant");
      return;
    }
    if (k === "c") {
      clearSeeds();
      return;
    }
    if (k === "escape") {
      cancelDrag();
      return;
    }
    if (k === "s") {
      shufflePalette();
      return;
    }
  });

  const drawVignette = () => {
    const g = ctx.createRadialGradient(state.w * 0.5, state.h * 0.5, Math.min(state.w, state.h) * 0.1, state.w * 0.5, state.h * 0.5, Math.min(state.w, state.h) * 0.85);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.42)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, state.w, state.h);
  };

  const stepSim = (t) => {
    const g = state.grid;
    const p = palette();

    const time = (t - state.t0) * 0.001;
    const w0 = 1.2 + 0.3 * Math.sin(time * 0.4);
    const w1 = 0.9 + 0.25 * Math.sin(time * 0.27 + 1.2);

    const ax = state.wind.ax;
    const ay = state.wind.ay;
    const bx = state.wind.bx;
    const by = state.wind.by;

    const pointer = state.pointer;
    const tugging = pointer.down && state.mode === "tug";
    const px = pointer.x;
    const py = pointer.y;

    // Seed motion: tiny springy wobble
    const drag = state.lowPower ? 0.88 : 0.9;
    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      const wob = 12 + 10 * Math.sin(time * 0.5 + s.phase);
      s.vx += Math.cos(time * 1.6 + s.phase) * 0.7;
      s.vy += Math.sin(time * 1.45 + s.phase) * 0.7;
      s.vx *= drag;
      s.vy *= drag;
      s.x = clamp(s.x + (s.vx * 0.016), 0, state.w);
      s.y = clamp(s.y + (s.vy * 0.016), 0, state.h);

      if (tugging) {
        const dx = px - s.x;
        const dy = py - s.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < (wob + 55) * (wob + 55)) {
          s.vx += dx * 0.035;
          s.vy += dy * 0.035;
        }
      }
    }

    // Lattice displacement field
    const n = g.bx.length;
    const step = g.step;
    const k = 2 * Math.PI;
    const baseAmp = state.lowPower ? step * 0.22 : step * 0.28;

    const maxInfluenceSeeds = state.lowPower ? 10 : 16;
    const sCount = Math.min(seeds.length, maxInfluenceSeeds);

    for (let i = 0; i < n; i++) {
      const x = g.bx[i];
      const y = g.by[i];

      const nx = x / Math.max(1, state.w);
      const ny = y / Math.max(1, state.h);

      const wv0 = Math.sin((nx * ax + ny * ay) * k * 1.25 + time * w0);
      const wv1 = Math.sin((nx * bx + ny * by) * k * 1.6 - time * w1);
      const wv2 = Math.cos((nx * (ay - bx) + ny * (ax + by)) * k * 0.95 + time * 0.7);

      let ox = (wv0 * 0.62 + wv2 * 0.38) * baseAmp;
      let oy = (wv1 * 0.62 - wv2 * 0.38) * baseAmp;

      for (let si = 0; si < sCount; si++) {
        const s = seeds[si];
        const dx = x - s.x;
        const dy = y - s.y;
        const d2 = dx * dx + dy * dy;
        const r2 = s.radius * s.radius;
        const infl = Math.exp(-d2 / (r2 + 1e-6)) * s.strength;
        const rot = 0.85 + 0.35 * Math.sin(time * 0.9 + s.phase);
        // Swirl: push perpendicular to the seed vector
        ox += (-dy * infl * 0.012) * rot;
        oy += (dx * infl * 0.012) * rot;
      }

      if (tugging) {
        const dxp = x - px;
        const dyp = y - py;
        const d2p = dxp * dxp + dyp * dyp;
        const r = Math.max(90, step * 5);
        const inflP = Math.exp(-d2p / (r * r)) * 1.1;
        ox += (-dyp * inflP * 0.01);
        oy += (dxp * inflP * 0.01);
      }

      g.dx[i] = ox;
      g.dy[i] = oy;
    }

    // Clear / trails
    if (!state.trails) {
      ctx.clearRect(0, 0, state.w, state.h);
    } else {
      ctx.fillStyle = "rgba(0,0,0,0.10)";
      ctx.fillRect(0, 0, state.w, state.h);
    }

    // Lines
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = p.line;
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.22;

    const cols = g.cols;
    const rows = g.rows;
    ctx.beginPath();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const x = g.bx[i] + g.dx[i];
        const y = g.by[i] + g.dy[i];

        if (c + 1 < cols) {
          const j = i + 1;
          ctx.moveTo(x, y);
          ctx.lineTo(g.bx[j] + g.dx[j], g.by[j] + g.dy[j]);
        }
        if (r + 1 < rows) {
          const j = i + cols;
          ctx.moveTo(x, y);
          ctx.lineTo(g.bx[j] + g.dx[j], g.by[j] + g.dy[j]);
        }
      }
    }
    ctx.stroke();

    // Dots
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = p.dot;
    ctx.beginPath();
    const dotR = state.lowPower ? 1.1 : 0.95;
    for (let i = 0; i < n; i++) {
      const x = g.bx[i] + g.dx[i];
      const y = g.by[i] + g.dy[i];
      ctx.moveTo(x + dotR, y);
      ctx.arc(x, y, dotR, 0, Math.PI * 2);
    }
    ctx.fill();

    // Seeds
    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      const rr = clamp(s.radius * 0.12, 8, 22);
      const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rr * 2.4);
      const col = palette().seed[s.huePick];
      glow.addColorStop(0, `${col}cc`);
      glow.addColorStop(0.3, `${col}55`);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalAlpha = 1;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(s.x, s.y, rr * 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.9;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(s.x, s.y, rr * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    drawVignette();

    // Soft cursor hint when tugging
    if (tugging) {
      ctx.globalAlpha = 0.18;
      ctx.strokeStyle = "rgba(255,255,255,0.8)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px, py, 36, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  };

  let lastFrame = 0;
  const loop = (t) => {
    requestAnimationFrame(loop);
    if (state.paused) return;

    const fpsLimit = state.lowPower ? 30 : 60;
    const minDt = 1000 / fpsLimit;
    if (t - lastFrame < minDt) return;
    lastFrame = t;

    stepSim(t);
  };
  requestAnimationFrame(loop);

  // Seed a couple points for first-time visitors
  if (!loadPrefs() || seeds.length === 0) {
    addSeed(state.w * 0.34, state.h * 0.44);
    addSeed(state.w * 0.64, state.h * 0.55);
  }

  // Keep UI in sync with runtime changes
  setInterval(() => {
    if (btnMode) btnMode.textContent = state.mode === "plant" ? "Mode: Plant" : "Mode: Tug";
  }, 1500);
})();
