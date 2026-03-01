const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

const els = {
  canvas: /** @type {HTMLCanvasElement} */ ($("#c")),
  stats: $("#stats"),
  hint: $("#hint"),
  overlay: $("#overlay"),
  startAudio: /** @type {HTMLButtonElement} */ ($("#startAudio")),
  newWorld: /** @type {HTMLButtonElement} */ ($("#newWorld")),
  reflexive: /** @type {HTMLInputElement} */ ($("#reflexive")),
  symmetric: /** @type {HTMLInputElement} */ ($("#symmetric")),
  antisymmetric: /** @type {HTMLInputElement} */ ($("#antisymmetric")),
  transitive: /** @type {HTMLInputElement} */ ($("#transitive")),
  total: /** @type {HTMLInputElement} */ ($("#total")),
  functional: /** @type {HTMLInputElement} */ ($("#functional")),
  showArrows: /** @type {HTMLInputElement} */ ($("#showArrows")),
  showLoops: /** @type {HTMLInputElement} */ ($("#showLoops")),
  freeze: /** @type {HTMLInputElement} */ ($("#freeze")),
};

const STORAGE_KEY = "6i4-d92:axiom-loom:v1";

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash32(x) {
  let z = x >>> 0;
  z ^= z >>> 16;
  z = Math.imul(z, 0x7feb352d);
  z ^= z >>> 15;
  z = Math.imul(z, 0x846ca68b);
  z ^= z >>> 16;
  return z >>> 0;
}

function readConfig() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== "object") return null;
    return obj;
  } catch {
    return null;
  }
}

function writeConfig(cfg) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

function uiToConfig(seedOverride) {
  return {
    n: 24,
    seed: typeof seedOverride === "number" ? seedOverride : state.seed,
    axioms: {
      reflexive: !!els.reflexive.checked,
      symmetric: !!els.symmetric.checked,
      antisymmetric: !!els.antisymmetric.checked,
      transitive: !!els.transitive.checked,
      total: !!els.total.checked,
      functional: !!els.functional.checked,
    },
    view: {
      showArrows: !!els.showArrows.checked,
      showLoops: !!els.showLoops.checked,
      freeze: !!els.freeze.checked,
    },
  };
}

function applyConfigToUi(cfg) {
  els.reflexive.checked = !!cfg?.axioms?.reflexive;
  els.symmetric.checked = !!cfg?.axioms?.symmetric;
  els.antisymmetric.checked = !!cfg?.axioms?.antisymmetric;
  els.transitive.checked = !!cfg?.axioms?.transitive;
  els.total.checked = !!cfg?.axioms?.total;
  els.functional.checked = !!cfg?.axioms?.functional;
  els.showArrows.checked = cfg?.view?.showArrows !== false;
  els.showLoops.checked = !!cfg?.view?.showLoops;
  els.freeze.checked = !!cfg?.view?.freeze;
}

function formatPct(x) {
  return `${Math.round(x * 100)}%`;
}

function setStats(s) {
  const rows = [
    ["kind", s.kind || "relation"],
    ["size", `${s.n}`],
    ["density", formatPct(s.density ?? 0)],
    ["loops", `${s.loops ?? 0}`],
    ["mutual", `${s.mutualPairs ?? 0}`],
    ["components", `${s.components ?? 0}`],
    ["seed", `${s.seed >>> 0}`],
  ];

  els.stats.innerHTML = rows
    .map(
      ([k, v]) =>
        `<div class="statRow"><div class="k">${k}</div><div class="v">${v}</div></div>`,
    )
    .join("");
}

function pickHint(axioms) {
  const a = axioms;
  if (a.symmetric && a.antisymmetric) {
    return "Symmetric and antisymmetric fight. You will mostly get loops and nothing else.";
  }
  if (a.transitive && a.total && a.antisymmetric) {
    return "This is trying to be an order. Watch edges settle into a direction.";
  }
  if (a.symmetric && a.transitive && a.reflexive) {
    return "This is trying to be an equivalence relation. Nodes cluster into classes.";
  }
  if (a.functional && a.symmetric) {
    return "A symmetric function acts like a swap or a fixed point.";
  }
  if (a.functional && a.transitive) {
    return "A transitive function tends to collapse into idempotent behavior.";
  }
  return "Tip: Change one axiom at a time and watch which features refuse to move.";
}

class SoftSynth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = true;
    this.nextAt = 0;
    this.lastChord = [0, 0, 0];
  }

  async toggle() {
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return { ok: false, reason: "no-audio" };
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.0;
      this.master.connect(this.ctx.destination);
      this.muted = true;
    }
    if (this.ctx.state === "suspended") {
      try {
        await this.ctx.resume();
      } catch {
        // ignore
      }
    }
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0.0 : 0.12;
    return { ok: true, muted: this.muted };
  }

  now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  playChord(freqs, t0, dur) {
    if (!this.ctx || !this.master || this.muted) return;
    const t = Math.max(t0, this.ctx.currentTime + 0.01);
    const end = t + dur;

    for (let i = 0; i < freqs.length; i++) {
      const f = freqs[i];
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = i === 1 ? "triangle" : "sine";
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22 / freqs.length, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(end + 0.02);
    }
  }

  tickFromStats(stats) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    if (t < this.nextAt) return;

    const density = clamp01(stats?.density ?? 0);
    const components = Math.max(1, stats?.components ?? 1);
    const mutual = Math.max(0, stats?.mutualPairs ?? 0);

    const base = 140 + 320 * (1 - density);
    const lift = 1 + Math.min(0.9, (components - 1) / 8);
    const grit = 1 + Math.min(0.6, mutual / 60);

    const scale = [0, 3, 5, 7, 10];
    const pick = (k) => scale[k % scale.length];
    const semi = (st) => Math.pow(2, st / 12);

    const a = base * semi(pick(Math.floor(10 * density)));
    const b = base * semi(pick(components + 1)) * grit;
    const c = base * semi(pick(components + 3)) * lift;
    this.playChord([a, b, c], t, 0.24 + 0.18 * (1 - density));

    this.nextAt = t + (0.33 + 0.38 * density);
  }
}

const synth = new SoftSynth();

const state = {
  seed: (Math.random() * 2 ** 32) >>> 0,
  n: 24,
  matrix: null,
  stats: { kind: "relation", n: 24, density: 0, loops: 0, mutualPairs: 0, components: 1, seed: 0 },
  phases: [],
  worker: null,
  lastMessageAt: 0,
  wantGenerate: false,
};

function initWorker() {
  const w = new Worker("./worker.js");
  w.onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "world") {
      const buf = msg.matrix;
      const n = msg.n;
      if (buf && typeof n === "number") {
        state.n = n;
        state.matrix = new Uint8Array(buf);
        state.stats = msg.stats || state.stats;
        setStats(state.stats);
        els.hint.textContent = pickHint(uiToConfig().axioms);
        seedPhases(state.seed);
      }
    }
  };
  state.worker = w;
}

function seedPhases(seed) {
  const n = state.n;
  state.phases = new Array(n);
  for (let i = 0; i < n; i++) {
    const h = hash32(seed ^ (i * 0x9e3779b1));
    state.phases[i] = (h / 2 ** 32) * Math.PI * 2;
  }
}

function requestGenerate(newSeed) {
  const cfg = uiToConfig(typeof newSeed === "number" ? newSeed : undefined);
  state.seed = cfg.seed >>> 0;
  writeConfig({ ...cfg, seed: state.seed });
  if (!state.worker) initWorker();
  state.worker.postMessage({ type: "generate", config: cfg });
}

function wireUi() {
  const onChange = () => requestGenerate();
  [
    els.reflexive,
    els.symmetric,
    els.antisymmetric,
    els.transitive,
    els.total,
    els.functional,
  ].forEach((el) => el.addEventListener("change", onChange));
  [els.showArrows, els.showLoops].forEach((el) => el.addEventListener("change", () => writeConfig(uiToConfig())));

  els.newWorld.addEventListener("click", () => {
    const seed = (Math.random() * 2 ** 32) >>> 0;
    requestGenerate(seed);
  });

  els.startAudio.addEventListener("click", async () => {
    const res = await synth.toggle();
    if (!res.ok) {
      els.startAudio.textContent = "No audio";
      return;
    }
    const muted = !!res.muted;
    els.startAudio.textContent = muted ? "Start sound" : "Sound on";
    if (!muted) els.overlay.classList.add("hidden");
  });
}

function setupCanvas() {
  const c = els.canvas;
  const ctx = c.getContext("2d", { alpha: false });
  if (!ctx) return null;

  const resize = () => {
    const r = c.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const w = Math.max(2, Math.floor(r.width * dpr));
    const h = Math.max(2, Math.floor(r.height * dpr));
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    return { w, h, dpr };
  };

  const ro = new ResizeObserver(() => resize());
  ro.observe(c);
  window.addEventListener("resize", () => resize(), { passive: true });

  return { ctx, resize };
}

function drawLoop(ctx, x, y, r, a, stroke) {
  ctx.globalAlpha = a;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(1, r * 0.16);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function render(get, t) {
  const { ctx, resize } = get;
  const { w, h } = resize();

  const freeze = !!els.freeze.checked;
  const time = freeze ? 0 : t * 0.001;

  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, "#060814");
  g.addColorStop(0.45, "#05060a");
  g.addColorStop(1, "#060b10");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const matrix = state.matrix;
  const n = state.n;
  if (!matrix || n <= 0) {
    ctx.fillStyle = "rgba(245,247,255,0.6)";
    ctx.font = `${Math.floor(Math.min(w, h) * 0.04)}px system-ui`;
    ctx.fillText("Building a world...", Math.floor(w * 0.06), Math.floor(h * 0.12));
    return;
  }

  const cx = w * 0.5;
  const cy = h * 0.5;
  const R = Math.min(w, h) * 0.34;
  const dotR = Math.max(2.6, Math.min(w, h) * 0.009);

  const showArrows = !!els.showArrows.checked;
  const showLoops = !!els.showLoops.checked;

  const positions = new Array(n);
  for (let i = 0; i < n; i++) {
    const ph = (state.phases[i] || 0) + time * 0.25;
    const wob = 0.72 + 0.22 * Math.sin(time * 0.9 + (state.phases[i] || 0));
    const ang = (i / n) * Math.PI * 2 + 0.1 * Math.sin(ph * 0.7);
    const rr = R * wob;
    positions[i] = [cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr];
  }

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const edgeAlphaBase = 0.03 + 0.17 * clamp01(state.stats?.density ?? 0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const v = matrix[i * n + j];
      if (!v) continue;
      const rev = matrix[j * n + i] ? 1 : 0;
      const [x1, y1] = positions[i];
      const [x2, y2] = positions[j];

      const only = rev ? 0 : 1;
      const a = edgeAlphaBase * (only ? 1.35 : 0.85);
      ctx.globalAlpha = a;
      ctx.strokeStyle = only ? "rgba(139,247,209,1)" : "rgba(154,184,255,1)";
      ctx.lineWidth = only ? 1.35 : 1.1;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      if (showArrows && only) {
        const tt = (time * 0.55 + (i * 0.07 + j * 0.11)) % 1;
        const px = x1 + (x2 - x1) * tt;
        const py = y1 + (y2 - y1) * tt;
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = "rgba(139,247,209,1)";
        ctx.beginPath();
        ctx.arc(px, py, dotR * 0.58, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  for (let i = 0; i < n; i++) {
    const [x, y] = positions[i];
    const deg = degreeOut(matrix, n, i);
    const heat = clamp01(deg / Math.max(1, n - 1));

    const glow = ctx.createRadialGradient(x, y, 0, x, y, dotR * (7 + 14 * heat));
    glow.addColorStop(0, `rgba(139,247,209,${0.22 + 0.18 * heat})`);
    glow.addColorStop(0.4, `rgba(154,184,255,${0.1 + 0.16 * (1 - heat)})`);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - dotR * 18, y - dotR * 18, dotR * 36, dotR * 36);

    ctx.fillStyle = "rgba(245,247,255,0.88)";
    ctx.beginPath();
    ctx.arc(x, y, dotR * (0.95 + heat * 0.7), 0, Math.PI * 2);
    ctx.fill();

    if (showLoops && matrix[i * n + i]) {
      drawLoop(ctx, x, y, dotR * (2.0 + 1.1 * heat), 0.24, "rgba(255,106,140,1)");
    }
  }

  ctx.globalAlpha = 0.72;
  ctx.fillStyle = "rgba(245,247,255,0.58)";
  ctx.font = `${Math.floor(Math.min(w, h) * 0.022)}px system-ui`;
  ctx.fillText(`R on ${n} points`, Math.floor(w * 0.03), Math.floor(h * 0.06));
  ctx.globalAlpha = 1;

  synth.tickFromStats(state.stats);
}

function degreeOut(matrix, n, i) {
  let d = 0;
  const base = i * n;
  for (let j = 0; j < n; j++) d += matrix[base + j] ? 1 : 0;
  return d;
}

function start() {
  const saved = readConfig();
  if (saved) {
    state.seed = (saved.seed ?? state.seed) >>> 0;
    applyConfigToUi(saved);
  }

  wireUi();
  const get = setupCanvas();
  if (!get) return;

  requestGenerate(state.seed);
  const loop = (t) => {
    render(get, t);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

start();
