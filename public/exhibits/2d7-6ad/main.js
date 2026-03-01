const $ = (sel) => document.querySelector(sel);

function clamp01(x) {
  return Math.min(1, Math.max(0, x));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return function rand() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function midpoint(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function pointsToSmoothPath(points) {
  const n = points.length;
  if (n < 2) return "";
  const m0 = midpoint(points[n - 1], points[0]);
  let d = `M ${m0.x.toFixed(2)} ${m0.y.toFixed(2)}`;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const q = points[(i + 1) % n];
    const m = midpoint(p, q);
    d += ` Q ${p.x.toFixed(2)} ${p.y.toFixed(2)} ${m.x.toFixed(2)} ${m.y.toFixed(2)}`;
  }
  d += " Z";
  return d;
}

function hslToHex(h, s, l) {
  const hh = ((h % 360) + 360) % 360;
  const ss = clamp01(s);
  const ll = clamp01(l);
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  let r = 0,
    g = 0,
    b = 0;
  if (hh < 60) [r, g, b] = [c, x, 0];
  else if (hh < 120) [r, g, b] = [x, c, 0];
  else if (hh < 180) [r, g, b] = [0, c, x];
  else if (hh < 240) [r, g, b] = [0, x, c];
  else if (hh < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const to255 = (v) => Math.round((v + m) * 255);
  const hex = (v) => to255(v).toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

const state = {
  t0: performance.now(),
  pointer: { x: 0.5, y: 0.45, down: false },
  motion: 0.65,
  detail: 0.55,
  seed: 0,
  rand: Math.random,
  running: true,
  energy: { low: 0, mid: 0, high: 0, all: 0 },
  audio: {
    enabled: false,
    ctx: null,
    analyser: null,
    data: null,
    master: null,
    osc: [],
    lfo: null,
    lfoGain: null,
  },
  blobs: [],
};

function setCssVar(name, value) {
  document.documentElement.style.setProperty(name, value);
}

function reseed() {
  const seed = (Math.random() * 2 ** 31) | 0;
  state.seed = seed;
  state.rand = mulberry32(seed);

  const baseH = lerp(8, 48, state.rand());
  const washA = hslToHex(baseH + 6, 0.88, 0.88);
  const washB = hslToHex(baseH + 188, 0.78, 0.90);
  const washC = hslToHex(baseH + 70, 0.90, 0.86);
  setCssVar("--washA", washA);
  setCssVar("--washB", washB);
  setCssVar("--washC", washC);

  const aFill = `rgba(255, 120, 136, ${lerp(0.18, 0.36, state.rand()).toFixed(2)})`;
  const bFill = `rgba(65, 160, 255, ${lerp(0.16, 0.30, state.rand()).toFixed(2)})`;
  const cFill = `rgba(124, 210, 155, ${lerp(0.14, 0.28, state.rand()).toFixed(2)})`;
  setCssVar("--aFill", aFill);
  setCssVar("--bFill", bFill);
  setCssVar("--cFill", cFill);

  const turb = $("#turb");
  if (turb) {
    turb.setAttribute("seed", String((seed >>> 0) % 9999));
    turb.setAttribute("baseFrequency", (0.35 + state.rand() * 0.9).toFixed(3));
  }

  state.blobs = [
    makeBlob({ id: "blobA", baseR: 210, n: 28, hue: baseH + 10 }),
    makeBlob({ id: "blobB", baseR: 160, n: 22, hue: baseH + 205 }),
    makeBlob({ id: "blobC", baseR: 120, n: 18, hue: baseH + 95 }),
    makeBlob({ id: "sheenA", baseR: 125, n: 16, hue: baseH + 40, sheen: true }),
    makeBlob({ id: "sheenB", baseR: 90, n: 14, hue: baseH + 260, sheen: true }),
  ];
}

function makeBlob(opts) {
  const r = state.rand;
  const harmonics = [
    2 + Math.floor(r() * 5),
    5 + Math.floor(r() * 7),
    9 + Math.floor(r() * 7),
  ];
  return {
    id: opts.id,
    baseR: opts.baseR,
    n: opts.n,
    phase: r() * Math.PI * 2,
    phase2: r() * Math.PI * 2,
    phase3: r() * Math.PI * 2,
    harmonics,
    speed: lerp(0.12, 0.38, r()),
    wobble: lerp(0.22, 0.62, r()),
    drift: { x: lerp(-22, 22, r()), y: lerp(-18, 18, r()) },
    sheen: !!opts.sheen,
  };
}

function computeEnergyFromAnalyser() {
  const a = state.audio;
  if (!a.enabled || !a.analyser || !a.data) return;

  a.analyser.getByteFrequencyData(a.data);
  const n = a.data.length;
  const band = (i0, i1) => {
    const start = Math.max(0, Math.min(n - 1, i0));
    const end = Math.max(start + 1, Math.min(n, i1));
    let sum = 0;
    for (let i = start; i < end; i++) sum += a.data[i];
    return sum / (end - start) / 255;
  };

  const low = band(2, Math.floor(n * 0.12));
  const mid = band(Math.floor(n * 0.12), Math.floor(n * 0.42));
  const high = band(Math.floor(n * 0.42), Math.floor(n * 0.9));
  const all = (low + mid + high) / 3;

  const smooth = (prev, next) => lerp(prev, next, 0.12);
  state.energy.low = smooth(state.energy.low, low);
  state.energy.mid = smooth(state.energy.mid, mid);
  state.energy.high = smooth(state.energy.high, high);
  state.energy.all = smooth(state.energy.all, all);
}

function computeEnergyFallback(t) {
  const x = state.pointer.x;
  const y = state.pointer.y;
  const breathe = 0.5 + 0.5 * Math.sin(t * 0.7);
  const sparkle = 0.5 + 0.5 * Math.sin(t * 1.7 + x * 4.2);
  const low = 0.22 + 0.22 * breathe;
  const mid = 0.18 + 0.22 * sparkle;
  const high = 0.12 + 0.18 * (0.5 + 0.5 * Math.sin(t * 2.1 + y * 5.1));
  state.energy.low = lerp(state.energy.low, low, 0.07);
  state.energy.mid = lerp(state.energy.mid, mid, 0.07);
  state.energy.high = lerp(state.energy.high, high, 0.07);
  state.energy.all = (state.energy.low + state.energy.mid + state.energy.high) / 3;
}

function updateBlobs(t) {
  const cx = 500;
  const cy = 350;
  const mx = lerp(-1, 1, state.pointer.x);
  const my = lerp(-1, 1, state.pointer.y);

  const e = state.energy;
  const intensity = 0.22 + state.motion * 0.88;
  const detail = 0.22 + state.detail * 0.88;

  for (const b of state.blobs) {
    const el = document.getElementById(b.id);
    if (!el) continue;

    const n = Math.max(10, Math.floor(b.n * (0.6 + detail * 0.8)));
    const speed = b.speed * (0.55 + intensity);
    const wobble = b.wobble * (0.4 + intensity);
    const baseR = b.baseR * (0.92 + 0.18 * Math.sin(t * 0.2 + b.phase2));

    const audioBoost = b.sheen ? e.high : e.all;
    const amp = (0.07 + 0.22 * wobble) * (1 + audioBoost * 1.25);

    const ox = b.drift.x + mx * (b.sheen ? 26 : 54);
    const oy = b.drift.y + my * (b.sheen ? 18 : 42);
    const orbit = 10 * Math.sin(t * 0.35 + b.phase3) * (b.sheen ? 0.6 : 1);

    const points = [];
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n;
      const h1 = b.harmonics[0];
      const h2 = b.harmonics[1];
      const h3 = b.harmonics[2];

      const s1 = Math.sin(a * h1 + t * speed + b.phase);
      const s2 = Math.sin(a * h2 - t * speed * 1.2 + b.phase2);
      const s3 = Math.sin(a * h3 + t * speed * 0.8 + b.phase3);
      const shaped = 0.56 * s1 + 0.32 * s2 + 0.12 * s3;

      const pinch = 1 - 0.18 * (b.sheen ? e.mid : e.low) * Math.cos(a * 2 - t * 0.8);
      const rr = baseR * pinch * (1 + amp * shaped);

      points.push({
        x: cx + ox + orbit * Math.cos(t * 0.3 + b.phase) + rr * Math.cos(a),
        y: cy + oy + orbit * Math.sin(t * 0.28 + b.phase2) + rr * Math.sin(a),
      });
    }

    el.setAttribute("d", pointsToSmoothPath(points));
  }
}

function setupPointer() {
  const stage = $(".stage");
  if (!stage) return;

  const update = (clientX, clientY) => {
    const rect = stage.getBoundingClientRect();
    const x = (clientX - rect.left) / Math.max(1, rect.width);
    const y = (clientY - rect.top) / Math.max(1, rect.height);
    state.pointer.x = clamp01(x);
    state.pointer.y = clamp01(y);
  };

  window.addEventListener(
    "pointermove",
    (e) => {
      update(e.clientX, e.clientY);
    },
    { passive: true }
  );

  window.addEventListener(
    "pointerdown",
    (e) => {
      state.pointer.down = true;
      update(e.clientX, e.clientY);
    },
    { passive: true }
  );

  window.addEventListener(
    "pointerup",
    () => {
      state.pointer.down = false;
    },
    { passive: true }
  );
}

function noteFromPointer() {
  const x = state.pointer.x;
  const midi = Math.round(lerp(46, 74, x));
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function setupAudioGraph() {
  const a = state.audio;
  if (a.ctx) return;

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  const ctx = new AudioCtx();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.85;

  const master = ctx.createGain();
  master.gain.value = 0.0;

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -22;
  comp.knee.value = 18;
  comp.ratio.value = 3.5;
  comp.attack.value = 0.012;
  comp.release.value = 0.18;

  master.connect(comp);
  comp.connect(analyser);
  analyser.connect(ctx.destination);

  const lfo = ctx.createOscillator();
  lfo.type = "sine";
  lfo.frequency.value = 0.22;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 8.0;
  lfo.connect(lfoGain);

  a.ctx = ctx;
  a.analyser = analyser;
  a.data = new Uint8Array(analyser.frequencyBinCount);
  a.master = master;
  a.lfo = lfo;
  a.lfoGain = lfoGain;
}

function setChordFrequencies(baseHz) {
  const a = state.audio;
  if (!a.ctx || a.osc.length === 0) return;
  const ctx = a.ctx;
  const now = ctx.currentTime;

  const ratios = [1, 5 / 4, 3 / 2, 2];
  for (let i = 0; i < a.osc.length; i++) {
    const target = baseHz * ratios[i % ratios.length];
    a.osc[i].frequency.setTargetAtTime(target, now, 0.025);
  }
}

function startOscillatorsIfNeeded() {
  const a = state.audio;
  if (!a.ctx) return;
  if (a.osc.length > 0) return;

  const ctx = a.ctx;
  const master = a.master;

  const makeVoice = (type, detune, gain) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.detune.value = detune;
    const g = ctx.createGain();
    g.gain.value = gain;
    o.connect(g);
    g.connect(master);
    a.lfoGain.connect(o.detune);
    return { o, g };
  };

  const v1 = makeVoice("sine", -6, 0.35);
  const v2 = makeVoice("triangle", +4, 0.16);
  const v3 = makeVoice("sine", +11, 0.28);
  const v4 = makeVoice("sine", -14, 0.10);

  a.osc = [v1.o, v2.o, v3.o, v4.o];
  a.lfo.start();
  for (const o of a.osc) o.start();

  setChordFrequencies(noteFromPointer());
}

async function enableAudio() {
  setupAudioGraph();
  const a = state.audio;
  if (!a.ctx) return false;

  if (a.ctx.state !== "running") {
    try {
      await a.ctx.resume();
    } catch {
      return false;
    }
  }

  startOscillatorsIfNeeded();
  a.enabled = true;

  const now = a.ctx.currentTime;
  a.master.gain.cancelScheduledValues(now);
  a.master.gain.setTargetAtTime(0.22, now, 0.06);
  return true;
}

function disableAudio() {
  const a = state.audio;
  a.enabled = false;
  if (!a.ctx || !a.master) return;
  const now = a.ctx.currentTime;
  a.master.gain.cancelScheduledValues(now);
  a.master.gain.setTargetAtTime(0.0, now, 0.06);
}

function setSoundUi(on) {
  const btn = $("#soundBtn");
  if (!btn) return;
  btn.setAttribute("aria-pressed", on ? "true" : "false");
  btn.textContent = on ? "Sound on" : "Start sound";
}

function setupUi() {
  const soundBtn = $("#soundBtn");
  const reseedBtn = $("#reseedBtn");
  const motion = $("#motion");
  const detail = $("#detail");

  if (motion) {
    motion.addEventListener(
      "input",
      () => {
        state.motion = Number(motion.value) / 100;
      },
      { passive: true }
    );
  }

  if (detail) {
    detail.addEventListener(
      "input",
      () => {
        state.detail = Number(detail.value) / 100;
      },
      { passive: true }
    );
  }

  if (reseedBtn) {
    reseedBtn.addEventListener("click", () => reseed());
  }

  if (soundBtn) {
    soundBtn.addEventListener("click", async () => {
      if (!state.audio.enabled) {
        const ok = await enableAudio();
        setSoundUi(ok);
      } else {
        disableAudio();
        setSoundUi(false);
      }
    });
  }

  window.addEventListener("keydown", async (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      if (!state.audio.enabled) {
        const ok = await enableAudio();
        setSoundUi(ok);
      } else {
        disableAudio();
        setSoundUi(false);
      }
    }
    if (e.key && e.key.toLowerCase() === "r") reseed();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) disableAudio();
    setSoundUi(state.audio.enabled);
  });
}

function tick(nowMs) {
  if (!state.running) return;
  const t = (nowMs - state.t0) / 1000;

  if (state.audio.enabled) {
    computeEnergyFromAnalyser();
    setChordFrequencies(noteFromPointer());
  } else {
    computeEnergyFallback(t);
  }

  updateBlobs(t);
  requestAnimationFrame(tick);
}

function boot() {
  reseed();
  setupPointer();
  setupUi();
  setSoundUi(false);
  requestAnimationFrame(tick);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}

