(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);

  const canvas = $("#c");
  const statusEl = $("#status");
  const btnSound = $("#toggleSound");
  const btnPause = $("#togglePause");
  const btnReduce = $("#toggleReduce");
  const btnReset = $("#reset");

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const LS_PLACEMENTS = "xdg-t9l:placements:v1";
  const LS_VINES = "xdg-t9l:vines:v1";
  const LS_PREFS = "xdg-t9l:prefs:v1";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist2 = (ax, ay, bx, by) => {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  };
  const now = () => performance.now();

  const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  const prefersReducedMotion = () =>
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const safeJsonParse = (s, fallback) => {
    try {
      const v = JSON.parse(s);
      return v ?? fallback;
    } catch {
      return fallback;
    }
  };

  const save = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      // ignore
    }
  };

  const load = (k, fallback) => {
    try {
      const raw = localStorage.getItem(k);
      if (!raw) return fallback;
      return safeJsonParse(raw, fallback);
    } catch {
      return fallback;
    }
  };

  const clearAll = () => {
    try {
      localStorage.removeItem(LS_PLACEMENTS);
      localStorage.removeItem(LS_VINES);
      localStorage.removeItem(LS_PREFS);
    } catch {
      // ignore
    }
  };

  const fmt = (s) => {
    statusEl.textContent = s;
    if (s) {
      window.clearTimeout(fmt._t);
      fmt._t = window.setTimeout(() => {
        statusEl.textContent = "";
      }, 2400);
    }
  };

  const palette = {
    bg0: "#070a12",
    bg1: "#0b1020",
    ink: "rgba(255,255,255,0.92)",
    inkSoft: "rgba(255,255,255,0.70)",
    cache: "#5ce1b6",
    config: "#86a5ff",
    data: "#f1c86b",
    state: "#ff7ab6",
  };

  const placeDefs = [
    { id: "cache", name: "Cache", color: palette.cache },
    { id: "config", name: "Config", color: palette.config },
    { id: "data", name: "Data", color: palette.data },
    { id: "state", name: "State", color: palette.state },
  ];

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t: 0,
    dt: 0,
    paused: false,
    reduce: prefersReducedMotion(),
    dragging: null,
    pointer: { x: 0, y: 0, down: false, id: null },
    places: [],
    seeds: [],
    vines: [],
    configSlots: {},
    audio: {
      on: false,
      ctx: null,
      master: null,
      noise: null,
      noiseGain: null,
      wind: null,
    },
  };

  const loadPrefs = () => {
    const prefs = load(LS_PREFS, null);
    if (!prefs) return;
    if (typeof prefs.reduce === "boolean") state.reduce = prefs.reduce;
    if (typeof prefs.paused === "boolean") state.paused = prefs.paused;
    if (typeof prefs.sound === "boolean") state.audio.on = prefs.sound;
  };

  const savePrefs = () => {
    save(LS_PREFS, {
      reduce: state.reduce,
      paused: state.paused,
      sound: state.audio.on,
    });
  };

  const applyUi = () => {
    btnPause.setAttribute("aria-pressed", state.paused ? "true" : "false");
    btnPause.textContent = state.paused ? "Resume" : "Pause";

    btnReduce.setAttribute("aria-pressed", state.reduce ? "true" : "false");
    btnReduce.textContent = state.reduce ? "Motion reduced" : "Reduce motion";

    btnSound.setAttribute("aria-pressed", state.audio.on ? "true" : "false");
    btnSound.textContent = state.audio.on ? "Sound on" : "Sound off";
  };

  const computePlaces = () => {
    const pad = Math.min(state.w, state.h) * 0.06;
    const innerW = state.w - pad * 2;
    const innerH = state.h - pad * 2;
    const cx = pad + innerW * 0.5;
    const cy = pad + innerH * 0.56;
    const s = Math.min(innerW, innerH);
    const r = clamp(s * 0.18, 86, 190);
    const dx = clamp(innerW * 0.26, r * 1.4, r * 2.2);
    const dy = clamp(innerH * 0.22, r * 1.1, r * 1.9);

    const positions = [
      { x: cx - dx, y: cy - dy },
      { x: cx + dx, y: cy - dy },
      { x: cx - dx, y: cy + dy },
      { x: cx + dx, y: cy + dy },
    ];

    state.places = placeDefs.map((p, i) => ({
      ...p,
      x: positions[i].x,
      y: positions[i].y,
      r,
    }));
  };

  const rand = (a, b) => a + Math.random() * (b - a);

  const mkLabel = () => {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const a = alphabet[(Math.random() * alphabet.length) | 0];
    const b = alphabet[(Math.random() * alphabet.length) | 0];
    return a + b;
  };

  const respawnSeed = (seed, edgeOnly = true) => {
    const margin = 22;
    const side = (Math.random() * 4) | 0;
    const w = state.w;
    const h = state.h;
    let x = rand(margin, w - margin);
    let y = rand(margin, h - margin);
    if (edgeOnly) {
      if (side === 0) y = margin;
      if (side === 1) x = w - margin;
      if (side === 2) y = h - margin;
      if (side === 3) x = margin;
    }

    seed.x = x;
    seed.y = y;
    seed.vx = rand(-0.22, 0.22);
    seed.vy = rand(-0.22, 0.22);
    seed.home = null;
    seed.orbit = null;
    seed.cacheLife = 1;
    seed.alpha = 1;
    seed.size = rand(8, 12);
  };

  const initSeeds = () => {
    const n = 32;
    state.seeds = Array.from({ length: n }, (_, i) => {
      const seed = {
        id: `s${i}`,
        label: mkLabel(),
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: rand(8, 12),
        hue: rand(0, 360),
        home: null,
        orbit: null,
        cacheLife: 1,
        alpha: 1,
      };
      respawnSeed(seed, true);
      return seed;
    });
  };

  const placeAtPointer = (x, y) => {
    for (const p of state.places) {
      if (dist2(x, y, p.x, p.y) <= p.r * p.r) return p;
    }
    return null;
  };

  const seedAtPointer = (x, y) => {
    let best = null;
    let bestD = Infinity;
    for (const s of state.seeds) {
      const rr = (s.size + 7) * (s.size + 7);
      const d = dist2(x, y, s.x, s.y);
      if (d <= rr && d < bestD) {
        best = s;
        bestD = d;
      }
    }
    return best;
  };

  const configGrid = () => {
    const p = state.places.find((q) => q.id === "config");
    if (!p) return null;
    const cell = clamp(p.r * 0.26, 18, 34);
    const cols = Math.max(3, Math.floor((p.r * 1.6) / cell));
    const rows = Math.max(3, Math.floor((p.r * 1.4) / cell));
    return { p, cell, cols, rows };
  };

  const configSnap = (x, y) => {
    const g = configGrid();
    if (!g) return null;
    const { p, cell, cols, rows } = g;
    const left = p.x - (cols - 1) * (cell * 0.5);
    const top = p.y - (rows - 1) * (cell * 0.5);
    const cx = clamp(Math.round((x - left) / cell), 0, cols - 1);
    const cy = clamp(Math.round((y - top) / cell), 0, rows - 1);
    const sx = left + cx * cell;
    const sy = top + cy * cell;
    return { key: `${cx},${cy}`, x: sx, y: sy };
  };

  const loadPersistence = () => {
    state.configSlots = load(LS_PLACEMENTS, {});
    state.vines = load(LS_VINES, []);
  };

  const savePersistence = () => {
    save(LS_PLACEMENTS, state.configSlots);
    save(LS_VINES, state.vines);
  };

  const commitConfig = (seed, x, y) => {
    const snap = configSnap(x, y);
    if (!snap) return false;
    const takenBy = state.configSlots[snap.key];
    if (takenBy && takenBy !== seed.id) {
      fmt("That spot is taken.");
      return false;
    }
    for (const [k, v] of Object.entries(state.configSlots)) {
      if (v === seed.id && k !== snap.key) delete state.configSlots[k];
    }
    state.configSlots[snap.key] = seed.id;
    seed.x = snap.x;
    seed.y = snap.y;
    seed.vx = 0;
    seed.vy = 0;
    seed.home = "config";
    seed.orbit = null;
    seed.cacheLife = 1;
    seed.alpha = 1;
    savePersistence();
    fmt("Saved in Config.");
    playNote("config");
    return true;
  };

  const commitCache = (seed) => {
    seed.home = "cache";
    seed.orbit = null;
    seed.cacheLife = 1;
    fmt("Placed in Cache.");
    playNote("cache");
  };

  const commitState = (seed, x, y) => {
    const p = state.places.find((q) => q.id === "state");
    if (!p) return;
    const a = Math.atan2(y - p.y, x - p.x);
    const r = clamp(Math.hypot(x - p.x, y - p.y), p.r * 0.18, p.r * 0.92);
    seed.home = "state";
    seed.orbit = {
      a,
      r,
      w: rand(-0.8, 0.8) * 0.0009,
    };
    fmt("Placed in State.");
    playNote("state");
  };

  const addVine = (x, y, color) => {
    const n = 10 + ((Math.random() * 12) | 0);
    const segs = [];
    let px = x;
    let py = y;
    let a = rand(0, Math.PI * 2);
    for (let i = 0; i < n; i++) {
      a += rand(-0.8, 0.8);
      const len = rand(10, 22);
      const nx = px + Math.cos(a) * len;
      const ny = py + Math.sin(a) * len;
      segs.push([px, py, nx, ny]);
      px = nx;
      py = ny;
    }
    state.vines.push({
      t: Date.now(),
      color,
      segs,
    });
    if (state.vines.length > 160) state.vines.splice(0, state.vines.length - 160);
    savePersistence();
  };

  const commitData = (seed, x, y) => {
    seed.home = "data";
    seed.orbit = null;
    seed.vx *= 0.15;
    seed.vy *= 0.15;
    addVine(x, y, palette.data);
    fmt("Grew in Data.");
    playNote("data");
  };

  const enforceConfigSlots = () => {
    const g = configGrid();
    if (!g) return;
    const { p, cols, rows } = g;
    const left = p.x - (cols - 1) * (g.cell * 0.5);
    const top = p.y - (rows - 1) * (g.cell * 0.5);
    const valid = {};
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) valid[`${cx},${cy}`] = true;
    }
    for (const k of Object.keys(state.configSlots)) {
      if (!valid[k]) delete state.configSlots[k];
    }
    const byId = new Map(state.seeds.map((s) => [s.id, s]));
    for (const [k, id] of Object.entries(state.configSlots)) {
      const s = byId.get(id);
      if (!s) {
        delete state.configSlots[k];
        continue;
      }
      const [cx, cy] = k.split(",").map((n) => parseInt(n, 10));
      const sx = left + cx * g.cell;
      const sy = top + cy * g.cell;
      s.x = sx;
      s.y = sy;
      s.vx = 0;
      s.vy = 0;
      s.home = "config";
      s.orbit = null;
      s.alpha = 1;
      s.cacheLife = 1;
    }
  };

  const makeNoise = (audioCtx) => {
    const bufferSize = 2 * audioCtx.sampleRate;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 0.65;
    }
    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    return src;
  };

  const ensureAudio = async () => {
    if (state.audio.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      fmt("No audio support.");
      return false;
    }
    const audioCtx = new AC();
    const master = audioCtx.createGain();
    master.gain.value = 0.0;
    master.connect(audioCtx.destination);

    const noise = makeNoise(audioCtx);
    const noiseGain = audioCtx.createGain();
    noiseGain.gain.value = 0.05;

    const wind = audioCtx.createBiquadFilter();
    wind.type = "bandpass";
    wind.frequency.value = 260;
    wind.Q.value = 0.8;

    noise.connect(wind);
    wind.connect(noiseGain);
    noiseGain.connect(master);
    noise.start();

    state.audio.ctx = audioCtx;
    state.audio.master = master;
    state.audio.noise = noise;
    state.audio.noiseGain = noiseGain;
    state.audio.wind = wind;
    return true;
  };

  const setAudioOn = async (on) => {
    state.audio.on = on;
    applyUi();
    savePrefs();
    if (!on) {
      if (state.audio.master) state.audio.master.gain.value = 0.0;
      return;
    }
    const ok = await ensureAudio();
    if (!ok) {
      state.audio.on = false;
      applyUi();
      savePrefs();
      return;
    }
    try {
      if (state.audio.ctx.state === "suspended") await state.audio.ctx.resume();
    } catch {
      // ignore
    }
    if (state.audio.master) state.audio.master.gain.value = 0.16;
    fmt("Sound on.");
  };

  const playNote = (which) => {
    if (!state.audio.on || !state.audio.ctx || !state.audio.master) return;
    const audioCtx = state.audio.ctx;
    const base = {
      cache: 220,
      config: 330,
      data: 262,
      state: 392,
    }[which];
    if (!base) return;

    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    const f = audioCtx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = which === "cache" ? 900 : 1200;

    o.type = which === "data" ? "triangle" : "sine";
    o.frequency.value = base * (1 + rand(-0.012, 0.012));

    const t0 = audioCtx.currentTime;
    const a = which === "state" ? 0.06 : 0.05;
    g.gain.setValueAtTime(0.0, t0);
    g.gain.linearRampToValueAtTime(a, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0006, t0 + 0.18);

    o.connect(f);
    f.connect(g);
    g.connect(state.audio.master);
    o.start();
    o.stop(t0 + 0.22);
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    state.dpr = DPR();
    state.w = Math.max(320, rect.width);
    state.h = Math.max(320, rect.height);
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    computePlaces();
    enforceConfigSlots();
  };

  const stepSeeds = (dt) => {
    const speed = state.reduce ? 0.55 : 1.0;
    const k = dt * speed;
    for (const s of state.seeds) {
      if (state.dragging && state.dragging.seed === s) continue;

      if (s.home === "config") {
        s.vx = 0;
        s.vy = 0;
        continue;
      }

      if (s.home === "state" && s.orbit) {
        const p = state.places.find((q) => q.id === "state");
        if (p) {
          s.orbit.a += s.orbit.w * dt * (state.reduce ? 0.6 : 1);
          const wob = 1 + Math.sin(state.t * 0.001 + s.hue) * 0.02;
          s.x = p.x + Math.cos(s.orbit.a) * s.orbit.r * wob;
          s.y = p.y + Math.sin(s.orbit.a) * s.orbit.r * wob;
          continue;
        }
      }

      const drift = 0.00012 * dt;
      s.vx += rand(-drift, drift);
      s.vy += rand(-drift, drift);
      const maxV = state.reduce ? 0.14 : 0.22;
      s.vx = clamp(s.vx, -maxV, maxV);
      s.vy = clamp(s.vy, -maxV, maxV);

      s.x += s.vx * k;
      s.y += s.vy * k;

      const m = 16;
      if (s.x < m) s.x = m, (s.vx *= -0.9);
      if (s.x > state.w - m) s.x = state.w - m, (s.vx *= -0.9);
      if (s.y < m) s.y = m, (s.vy *= -0.9);
      if (s.y > state.h - m) s.y = state.h - m, (s.vy *= -0.9);

      if (s.home === "cache") {
        const fade = state.reduce ? 0.00012 : 0.0002;
        s.cacheLife -= fade * dt;
        s.alpha = clamp(s.cacheLife, 0, 1);
        if (s.cacheLife <= 0) {
          respawnSeed(s, true);
          s.label = mkLabel();
          s.hue = rand(0, 360);
          fmt("Cache forgot one.");
          playNote("cache");
        }
      } else {
        s.alpha = lerp(s.alpha, 1, 0.03);
      }
    }
  };

  const drawBg = () => {
    const g = ctx.createLinearGradient(0, 0, 0, state.h);
    g.addColorStop(0, palette.bg0);
    g.addColorStop(1, palette.bg1);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, state.w, state.h);

    ctx.globalAlpha = 1;
  };

  const drawPlaces = () => {
    ctx.save();
    for (const p of state.places) {
      const pulse = 1 + Math.sin(state.t * 0.001 + p.x * 0.01) * (state.reduce ? 0.004 : 0.01);
      const rr = p.r * pulse;

      ctx.beginPath();
      ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.02)";
      ctx.fill();

      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
      ctx.strokeStyle = p.color + "33";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = "12px ui-sans-serif, system-ui, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(p.name, p.x, p.y - rr - 16);
    }
    ctx.restore();
  };

  const drawConfigGrid = () => {
    const g = configGrid();
    if (!g) return;
    const { p, cell, cols, rows } = g;
    const left = p.x - (cols - 1) * (cell * 0.5);
    const top = p.y - (rows - 1) * (cell * 0.5);
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = "rgba(134,165,255,0.16)";
    ctx.lineWidth = 1;
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const x = left + cx * cell;
        const y = top + cy * cell;
        ctx.beginPath();
        ctx.arc(x, y, 3.4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  const drawVines = () => {
    if (!state.vines.length) return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const v of state.vines) {
      const age = (Date.now() - v.t) / 1000;
      const a = clamp(1.0 - age / 60, 0.12, 1.0);
      ctx.globalAlpha = a * 0.7;
      ctx.strokeStyle = v.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const seg of v.segs) {
        ctx.moveTo(seg[0], seg[1]);
        ctx.lineTo(seg[2], seg[3]);
      }
      ctx.stroke();
    }
    ctx.restore();
  };

  const drawSeeds = () => {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "11px ui-sans-serif, system-ui, Segoe UI, sans-serif";
    for (const s of state.seeds) {
      const glow = 0.5 + Math.sin(state.t * 0.002 + s.hue) * 0.2;
      const a = clamp(s.alpha, 0, 1);

      ctx.globalAlpha = a;
      const col = `hsla(${s.hue}, 75%, 65%, 0.95)`;

      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size + 5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${0.03 + glow * 0.03})`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();

      ctx.strokeStyle = "rgba(0,0,0,0.25)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.globalAlpha = a * 0.95;
      ctx.fillStyle = "rgba(10, 12, 18, 0.82)";
      ctx.fillText(s.label, s.x, s.y + 0.5);

      if (s.home === "config") {
        ctx.globalAlpha = 0.42;
        ctx.strokeStyle = "rgba(134,165,255,0.42)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size + 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  const drawDragHint = () => {
    if (!state.dragging) return;
    const p = placeAtPointer(state.pointer.x, state.pointer.y);
    if (!p) return;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = "rgba(12, 15, 26, 0.78)";
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 1;
    const text = `Drop in ${p.name}`;
    ctx.font = "12px ui-sans-serif, system-ui, Segoe UI, sans-serif";
    const pad = 10;
    const tw = ctx.measureText(text).width;
    const x = state.pointer.x;
    const y = state.pointer.y - 26;
    const w = tw + pad * 2;
    const h = 26;
    const rx = clamp(x - w / 2, 10, state.w - w - 10);
    const ry = clamp(y - h / 2, 10, state.h - h - 10);
    roundRect(ctx, rx, ry, w, h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.86)";
    ctx.fillText(text, rx + w / 2, ry + h / 2 + 0.5);
    ctx.restore();
  };

  const roundRect = (c, x, y, w, h, r) => {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  };

  const updateWind = () => {
    if (!state.audio.on || !state.audio.wind) return;
    const p = state.pointer;
    const nx = state.w ? p.x / state.w : 0.5;
    const ny = state.h ? p.y / state.h : 0.5;
    const f = 160 + nx * 520;
    const q = 0.6 + ny * 4;
    try {
      state.audio.wind.frequency.setTargetAtTime(f, state.audio.ctx.currentTime, 0.03);
      state.audio.wind.Q.setTargetAtTime(q, state.audio.ctx.currentTime, 0.03);
    } catch {
      // ignore
    }
  };

  const tick = (t) => {
    const dt = Math.min(48, t - state.t || 16);
    state.t = t;
    state.dt = dt;

    if (!state.paused) {
      stepSeeds(dt);
    }
    updateWind();

    drawBg();
    drawVines();
    drawPlaces();
    drawConfigGrid();
    drawSeeds();
    drawDragHint();

    if (!state.reduce || state.dragging || !state.paused) {
      requestAnimationFrame(tick);
    } else {
      window.setTimeout(() => requestAnimationFrame(tick), 120);
    }
  };

  const setPaused = (p) => {
    state.paused = p;
    applyUi();
    savePrefs();
    if (!state.paused) requestAnimationFrame(tick);
  };

  const setReduce = (r) => {
    state.reduce = r;
    applyUi();
    savePrefs();
    fmt(state.reduce ? "Motion reduced." : "Motion normal.");
    requestAnimationFrame(tick);
  };

  const dropSeed = (seed, x, y) => {
    const p = placeAtPointer(x, y);
    if (!p) {
      seed.home = null;
      seed.orbit = null;
      return;
    }
    if (p.id === "config") return commitConfig(seed, x, y);
    if (p.id === "cache") return commitCache(seed), true;
    if (p.id === "data") return commitData(seed, x, y), true;
    if (p.id === "state") return commitState(seed, x, y), true;
    return false;
  };

  const onPointerDown = (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    state.pointer.x = x;
    state.pointer.y = y;
    state.pointer.down = true;
    state.pointer.id = e.pointerId;

    const s = seedAtPointer(x, y);
    if (!s) return;

    if (s.home === "config") {
      for (const [k, v] of Object.entries(state.configSlots)) {
        if (v === s.id) delete state.configSlots[k];
      }
      savePersistence();
      fmt("Picked up from Config.");
    }

    state.dragging = {
      seed: s,
      ox: s.x - x,
      oy: s.y - y,
    };
    playNote("state");
    requestAnimationFrame(tick);
  };

  const onPointerMove = (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    state.pointer.x = x;
    state.pointer.y = y;
    if (!state.dragging) return;
    const s = state.dragging.seed;
    s.x = x + state.dragging.ox;
    s.y = y + state.dragging.oy;
    s.vx = 0;
    s.vy = 0;
    s.home = null;
    s.orbit = null;
  };

  const onPointerUp = (e) => {
    state.pointer.down = false;
    state.pointer.id = null;
    if (!state.dragging) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const seed = state.dragging.seed;
    state.dragging = null;
    dropSeed(seed, x, y);
  };

  const bind = () => {
    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });

    btnPause.addEventListener("click", () => setPaused(!state.paused));
    btnReduce.addEventListener("click", () => setReduce(!state.reduce));
    btnSound.addEventListener("click", async () => {
      await setAudioOn(!state.audio.on);
    });
    btnReset.addEventListener("click", () => {
      clearAll();
      state.configSlots = {};
      state.vines = [];
      initSeeds();
      computePlaces();
      applyUi();
      fmt("Reset.");
      requestAnimationFrame(tick);
    });

    window.addEventListener("resize", () => {
      resize();
      requestAnimationFrame(tick);
    });
  };

  const boot = async () => {
    loadPrefs();
    applyUi();
    loadPersistence();
    initSeeds();
    resize();
    bind();

    if (state.audio.on) {
      state.audio.on = false;
      applyUi();
      fmt("Click Sound to enable.");
    }

    enforceConfigSlots();
    requestAnimationFrame(tick);
    fmt("Drag a seed into a place.");
  };

  boot();
})();
