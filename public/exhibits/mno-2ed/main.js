(() => {
  "use strict";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function hash32(x) {
    x |= 0;
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b);
    x ^= x >>> 16;
    return x >>> 0;
  }

  function stringToSeed(s) {
    s = (s || "").trim();
    if (!s) return hash32(0x31415927);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return hash32(h);
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hslToRgb(h, s, l) {
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const hp = h / 60;
    const x = c * (1 - Math.abs((hp % 2) - 1));
    let r = 0, g = 0, b = 0;
    if (hp >= 0 && hp < 1) [r, g, b] = [c, x, 0];
    else if (hp < 2) [r, g, b] = [x, c, 0];
    else if (hp < 3) [r, g, b] = [0, c, x];
    else if (hp < 4) [r, g, b] = [0, x, c];
    else if (hp < 5) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    const m = l - c / 2;
    return [
      Math.round((r + m) * 255),
      Math.round((g + m) * 255),
      Math.round((b + m) * 255),
    ];
  }

  function rgba(r, g, b, a = 1) {
    return `rgba(${r},${g},${b},${a})`;
  }

  const $ = (id) => document.getElementById(id);
  const canvas = $("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  const ui = {
    seed: $("seed"),
    reseed: $("reseed"),
    pause: $("pause"),
    clear: $("clear"),
    sound: $("sound"),
    status: $("status"),
    marks: $("marks"),
    density: $("density"),
  };

  const state = {
    dpr: 1,
    w: 0,
    h: 0,
    running: true,

    seedText: "",
    seed: 0,
    palette: {
      a: [142, 162, 255],
      b: [121, 242, 255],
    },

    cellSize: 34,
    cols: 0,
    rows: 0,
    field: null, // Float32Array cos,sin per cell
    fieldReady: false,
    worker: null,

    N: 6000,
    x: null,
    y: null,
    px: null,
    py: null,
    vx: null,
    vy: null,

    marks: [],
    maxMarks: 14,

    audio: null,
  };

  function setStatus(t) {
    ui.status.textContent = t;
  }

  function updateMeta() {
    ui.marks.textContent = `${state.marks.length} marks`;
    ui.density.textContent = `${state.N.toLocaleString()} lines`;
  }

  function pickSeedText(rng) {
    const a = ["ash", "kite", "coil", "paper", "quiet", "salt", "needle", "wheat", "glass", "pebble"];
    const b = ["turn", "sleep", "tide", "echo", "drift", "fold", "hum", "orbit", "grain", "loop"];
    const c = ["today", "Sunday", "later", "now", "once", "again", "near", "elsewhere"];
    return `${a[(rng() * a.length) | 0]} ${b[(rng() * b.length) | 0]} ${c[(rng() * c.length) | 0]}`;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 3);
    state.dpr = dpr;
    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(state.w * dpr);
    canvas.height = Math.floor(state.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    requestField();
  }

  function initParticles(seed) {
    const rng = mulberry32(seed ^ 0x1b873593);
    state.x = new Float32Array(state.N);
    state.y = new Float32Array(state.N);
    state.px = new Float32Array(state.N);
    state.py = new Float32Array(state.N);
    state.vx = new Float32Array(state.N);
    state.vy = new Float32Array(state.N);

    for (let i = 0; i < state.N; i++) {
      const x = rng() * state.w;
      const y = rng() * state.h;
      state.x[i] = x;
      state.y[i] = y;
      state.px[i] = x;
      state.py[i] = y;
      const a = rng() * Math.PI * 2;
      const s = 0.2 + rng() * 0.6;
      state.vx[i] = Math.cos(a) * s;
      state.vy[i] = Math.sin(a) * s;
    }
  }

  function setPalette(seed) {
    const h0 = (seed % 360 + 360) % 360;
    const h1 = (h0 + 110 + (seed % 37)) % 360;
    const a = hslToRgb(h0, 0.82, 0.62);
    const b = hslToRgb(h1, 0.85, 0.60);
    state.palette.a = a;
    state.palette.b = b;
  }

  function applySeedText(text, reason) {
    state.seedText = (text || "").trim().slice(0, 48);
    state.seed = stringToSeed(state.seedText);
    setPalette(state.seed);
    initParticles(state.seed);
    requestField();
    localStorage.setItem("mno-2ed-seed", state.seedText);
    setStatus(reason || "Ready");
  }

  function requestField() {
    if (!state.worker) return;
    const cs = state.cellSize;
    const cols = Math.max(3, Math.ceil(state.w / cs) + 2);
    const rows = Math.max(3, Math.ceil(state.h / cs) + 2);
    state.cols = cols;
    state.rows = rows;
    state.fieldReady = false;
    setStatus("Thinking");
    state.worker.postMessage({ type: "field", cols, rows, seed: state.seed });
  }

  function startWorker() {
    try {
      state.worker = new Worker("./worker.js");
    } catch {
      state.worker = null;
      setStatus("Worker failed");
      return;
    }
    state.worker.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || msg.type !== "field") return;
      if (msg.cols !== state.cols || msg.rows !== state.rows) return;
      const arr = new Float32Array(msg.buffer);
      state.field = arr;
      state.fieldReady = true;
      setStatus("Ready");
    };
    state.worker.onerror = () => {
      setStatus("Worker error");
      state.fieldReady = false;
    };
  }

  function sampleField(x, y) {
    const cs = state.cellSize;
    const gx = x / cs;
    const gy = y / cs;
    let i0 = gx | 0;
    let j0 = gy | 0;
    const tx = gx - i0;
    const ty = gy - j0;
    i0 = clamp(i0, 0, state.cols - 2);
    j0 = clamp(j0, 0, state.rows - 2);
    const i1 = i0 + 1;
    const j1 = j0 + 1;

    const idx00 = (j0 * state.cols + i0) * 2;
    const idx10 = (j0 * state.cols + i1) * 2;
    const idx01 = (j1 * state.cols + i0) * 2;
    const idx11 = (j1 * state.cols + i1) * 2;

    const f = state.field;

    const c00x = f[idx00], c00y = f[idx00 + 1];
    const c10x = f[idx10], c10y = f[idx10 + 1];
    const c01x = f[idx01], c01y = f[idx01 + 1];
    const c11x = f[idx11], c11y = f[idx11 + 1];

    const ax = lerp(c00x, c10x, tx);
    const ay = lerp(c00y, c10y, tx);
    const bx = lerp(c01x, c11x, tx);
    const by = lerp(c01y, c11y, tx);
    let vx = lerp(ax, bx, ty);
    let vy = lerp(ay, by, ty);

    for (let k = 0; k < state.marks.length; k++) {
      const m = state.marks[k];
      const dx = x - m.x;
      const dy = y - m.y;
      const r2 = dx * dx + dy * dy;
      if (r2 > 170000) continue;
      const inv = 1 / (r2 + 900);
      const s = m.sign * 2200 * inv;
      vx += (-dy) * s;
      vy += (dx) * s;
    }

    const n = Math.hypot(vx, vy) || 1;
    return { x: vx / n, y: vy / n };
  }

  function drawMarks() {
    if (!state.marks.length) return;
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.lineWidth = 1.25;
    ctx.font = "600 12px ui-sans-serif, system-ui, Segoe UI, Roboto, Arial";
    ctx.textBaseline = "middle";
    for (const m of state.marks) {
      const col = m.sign > 0 ? state.palette.b : state.palette.a;
      ctx.strokeStyle = rgba(col[0], col[1], col[2], 0.7);
      ctx.fillStyle = rgba(col[0], col[1], col[2], 0.16);
      ctx.beginPath();
      ctx.arc(m.x, m.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = rgba(col[0], col[1], col[2], 0.85);
      ctx.fillText(m.sign > 0 ? "+" : "−", m.x - 3.5, m.y + 0.5);
    }
    ctx.restore();
  }

  function fade() {
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(7,8,18,0.075)";
    ctx.fillRect(0, 0, state.w, state.h);
    ctx.restore();
  }

  function step() {
    if (!state.running) return;
    requestAnimationFrame(step);
    if (!state.fieldReady) return;

    fade();

    const a = state.palette.a;
    const b = state.palette.b;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(${a[0]},${a[1]},${a[2]},0.16)`;
    ctx.beginPath();

    const x = state.x, y = state.y, px = state.px, py = state.py, vx = state.vx, vy = state.vy;
    const w = state.w, h = state.h;
    const drag = 0.86;
    const kick = 0.92;
    const maxSp = 3.2;

    let energy = 0;
    const energyN = 240;

    for (let i = 0; i < state.N; i++) {
      const xi = x[i];
      const yi = y[i];
      px[i] = xi;
      py[i] = yi;

      const f = sampleField(xi, yi);
      let vxi = vx[i] * drag + f.x * kick;
      let vyi = vy[i] * drag + f.y * kick;
      const sp = Math.hypot(vxi, vyi);
      if (sp > maxSp) {
        const s = maxSp / sp;
        vxi *= s;
        vyi *= s;
      }
      let nx = xi + vxi;
      let ny = yi + vyi;
      if (nx < 0) nx += w;
      else if (nx >= w) nx -= w;
      if (ny < 0) ny += h;
      else if (ny >= h) ny -= h;

      x[i] = nx;
      y[i] = ny;
      vx[i] = vxi;
      vy[i] = vyi;

      ctx.moveTo(px[i], py[i]);
      ctx.lineTo(nx, ny);

      if (i < energyN) energy += vxi * vxi + vyi * vyi;
    }

    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(${b[0]},${b[1]},${b[2]},0.09)`;
    ctx.beginPath();
    for (let i = 0; i < state.N; i += 3) {
      ctx.moveTo(px[i], py[i]);
      ctx.lineTo(x[i], y[i]);
    }
    ctx.stroke();
    ctx.restore();

    drawMarks();
    updateAudio(energy / energyN);
  }

  function clearAll() {
    state.marks.length = 0;
    updateMeta();
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#070812";
    ctx.fillRect(0, 0, state.w, state.h);
    ctx.restore();
  }

  function togglePause() {
    state.running = !state.running;
    ui.pause.setAttribute("aria-pressed", state.running ? "false" : "true");
    ui.pause.textContent = state.running ? "Pause" : "Resume";
    setStatus(state.running ? "Ready" : "Paused");
    if (state.running) requestAnimationFrame(step);
  }

  function onCanvasPointerDown(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const sign = ev.shiftKey ? -1 : 1;
    if (state.marks.length >= state.maxMarks) state.marks.shift();
    state.marks.push({ x, y, sign });
    updateMeta();
  }

  class SimpleDrone {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.on = false;
      this.smooth = 0;
      this.osc = [];
    }

    ensure() {
      if (this.ctx) return true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();

      const master = this.ctx.createGain();
      master.gain.value = 0.0001;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 900;
      filter.Q.value = 0.7;
      master.connect(filter);
      filter.connect(this.ctx.destination);
      this.master = master;
      this.filter = filter;
      return true;
    }

    async resume() {
      if (!this.ensure()) return;
      if (this.ctx.state === "suspended") await this.ctx.resume();
    }

    setOn(on) {
      this.on = on;
      if (!on) {
        if (this.master) this.master.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
        return;
      }
      void this.resume();
    }

    setSeed(seed) {
      if (!this.ensure()) return;
      const rng = mulberry32(seed ^ 0x9e3779b9);
      const scale = [0, 2, 3, 5, 7, 10];
      const root = 110 * Math.pow(2, ((seed % 24) - 12) / 12);
      const notes = new Array(3).fill(0).map(() => root * Math.pow(2, scale[(rng() * scale.length) | 0] / 12));

      while (this.osc.length) {
        try { this.osc.pop().stop(); } catch {}
      }
      if (this.lfo) {
        try { this.lfo.stop(); } catch {}
        this.lfo = null;
      }

      const types = ["sine", "triangle", "triangle"];
      for (let i = 0; i < notes.length; i++) {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = types[i];
        o.frequency.value = notes[i];
        o.detune.value = (rng() - 0.5) * 14;
        g.gain.value = 0.0;
        o.connect(g);
        g.connect(this.master);
        o.start();
        this.osc.push(o);
        this[`g${i}`] = g;
      }

      const lfo = this.ctx.createOscillator();
      const lfoG = this.ctx.createGain();
      lfo.type = "sine";
      lfo.frequency.value = 0.07 + rng() * 0.08;
      lfoG.gain.value = 420;
      lfo.connect(lfoG);
      lfoG.connect(this.filter.frequency);
      lfo.start();
      this.lfo = lfo;
    }

    update(energy01) {
      if (!this.ctx || !this.master) return;
      const t = this.ctx.currentTime;
      const target = clamp(Math.sqrt(energy01) * 0.22, 0.0, 0.22);
      this.smooth = this.smooth * 0.92 + target * 0.08;

      if (!this.on) return;
      const g = Math.max(0.0001, this.smooth);
      this.master.gain.setTargetAtTime(g, t, 0.04);

      if (this.g0) this.g0.gain.setTargetAtTime(0.28, t, 0.08);
      if (this.g1) this.g1.gain.setTargetAtTime(0.18, t, 0.08);
      if (this.g2) this.g2.gain.setTargetAtTime(0.14, t, 0.08);
    }
  }

  function ensureAudio() {
    if (!state.audio) state.audio = new SimpleDrone();
    return state.audio.ensure();
  }

  function updateAudio(energy) {
    if (!state.audio) return;
    state.audio.update(energy);
  }

  async function toggleSound() {
    if (!ensureAudio()) {
      setStatus("No audio");
      return;
    }
    const next = !(state.audio && state.audio.on);
    state.audio.setOn(next);
    if (next) {
      await state.audio.resume();
      state.audio.setSeed(state.seed);
    }
    ui.sound.setAttribute("aria-pressed", next ? "true" : "false");
    ui.sound.textContent = next ? "Sound on" : "Sound off";
  }

  function wireUI() {
    ui.reseed.addEventListener("click", () => {
      const rng = mulberry32(hash32(state.seed + 1));
      const txt = pickSeedText(rng);
      ui.seed.value = txt;
      applySeedText(txt, "Shuffled");
    });

    ui.seed.addEventListener("keydown", (ev) => {
      if (ev.key !== "Enter") return;
      ev.preventDefault();
      applySeedText(ui.seed.value, "Set");
      ui.seed.blur();
    });

    ui.pause.addEventListener("click", () => togglePause());
    ui.clear.addEventListener("click", () => {
      clearAll();
      setStatus("Cleared");
    });
    ui.sound.addEventListener("click", () => void toggleSound());

    canvas.addEventListener("pointerdown", onCanvasPointerDown);
    window.addEventListener("resize", () => resize(), { passive: true });
    window.addEventListener("keydown", (ev) => {
      if (ev.key === " " || ev.code === "Space") {
        ev.preventDefault();
        togglePause();
      }
      if (ev.key === "Escape") {
        clearAll();
        setStatus("Cleared");
      }
    });
  }

  function init() {
    startWorker();
    resize();

    const stored = localStorage.getItem("mno-2ed-seed");
    const initial = stored && stored.trim() ? stored.trim() : pickSeedText(mulberry32(0x12345678));
    ui.seed.value = initial;

    applySeedText(initial, "Ready");
    updateMeta();
    wireUI();

    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#070812";
    ctx.fillRect(0, 0, state.w, state.h);
    ctx.restore();

    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      state.running = false;
      ui.pause.setAttribute("aria-pressed", "true");
      ui.pause.textContent = "Resume";
      setStatus("Paused");
      return;
    }
    requestAnimationFrame(step);
  }

  init();
})();
