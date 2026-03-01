(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const elAudioBtn = document.getElementById("audioBtn");
  const elResetBtn = document.getElementById("resetBtn");
  const elSnapBtn = document.getElementById("snapBtn");
  const elDensity = document.getElementById("density");
  const elTrails = document.getElementById("trails");
  const elPalette = document.getElementById("palette");
  const elLog = document.getElementById("log");

  const prefersReducedMotion =
    typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  const SETTINGS_KEY = "sfl-6nb.settings";
  const settings = loadSettings();

  elDensity.value = String(settings.density);
  elTrails.value = String(settings.trails);
  elPalette.value = settings.palette;
  setAudioLabel(settings.audioEnabled);

  let w = 0;
  let h = 0;
  let dpr = 1;
  let lastT = performance.now();

  const pointer = {
    active: false,
    x: 0.5,
    y: 0.5,
    vx: 0,
    vy: 0,
    lastX: 0.5,
    lastY: 0.5,
  };

  const pulses = [];
  let sampleId = 0;
  const logLines = [];

  const state = {
    particles: [],
    targetCount: 0,
  };

  const BIN_COUNT = 18;
  const segBins = Array.from({ length: BIN_COUNT }, () => []);

  const audio = {
    ctx: null,
    master: null,
    enabled: Boolean(settings.audioEnabled),
    ready: false,
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return defaults();
      const parsed = JSON.parse(raw);
      return {
        density: clampInt(parsed.density ?? 70, 0, 100),
        trails: clampInt(parsed.trails ?? 78, 0, 100),
        palette: String(parsed.palette ?? "aurora"),
        audioEnabled: Boolean(parsed.audioEnabled ?? false),
      };
    } catch {
      return defaults();
    }
  }

  function defaults() {
    return { density: 70, trails: 78, palette: "aurora", audioEnabled: false };
  }

  function saveSettings() {
    const toSave = {
      density: clampInt(Number(elDensity.value), 0, 100),
      trails: clampInt(Number(elTrails.value), 0, 100),
      palette: String(elPalette.value),
      audioEnabled: Boolean(audio.enabled),
    };
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(toSave));
    } catch {
      // ignore
    }
  }

  function clampInt(n, lo, hi) {
    n = Number.isFinite(n) ? n : lo;
    return Math.max(lo, Math.min(hi, Math.round(n)));
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    reset(true);
  }

  function reset(keepPulses = false) {
    state.particles.length = 0;
    if (!keepPulses) pulses.length = 0;
    sampleId = 0;
    logLines.length = 0;
    elLog.textContent = "";
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#070910";
    ctx.fillRect(0, 0, w, h);
    pushLog("cleared");
  }

  function pushLog(msg) {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    logLines.push(`[${hh}:${mm}:${ss}] ${msg}`);
    while (logLines.length > 8) logLines.shift();
    elLog.textContent = logLines.join("\n");
  }

  function setAudioLabel(on) {
    elAudioBtn.textContent = on ? "Audio: on" : "Audio: off";
    elAudioBtn.setAttribute("aria-pressed", on ? "true" : "false");
  }

  function ensureAudio() {
    if (!audio.enabled) return false;
    if (audio.ctx && audio.ctx.state !== "closed") return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const a = new AC({ latencyHint: "interactive" });
    const master = a.createGain();
    master.gain.value = 0.0;
    master.connect(a.destination);
    audio.ctx = a;
    audio.master = master;
    audio.ready = true;
    fadeMaster(0.18, 0.15);
    pushLog("audio ready");
    return true;
  }

  function fadeMaster(target, seconds) {
    if (!audio.ctx || !audio.master) return;
    const t = audio.ctx.currentTime;
    audio.master.gain.cancelScheduledValues(t);
    audio.master.gain.setValueAtTime(audio.master.gain.value, t);
    audio.master.gain.linearRampToValueAtTime(target, t + Math.max(0.01, seconds));
  }

  function setAudioEnabled(on) {
    audio.enabled = Boolean(on);
    setAudioLabel(audio.enabled);
    saveSettings();
    if (audio.enabled) {
      ensureAudio();
      if (audio.ctx && audio.ctx.state === "suspended") audio.ctx.resume().catch(() => {});
      fadeMaster(0.18, 0.12);
    } else {
      fadeMaster(0.0, 0.08);
      pushLog("audio off");
    }
  }

  function playPulseSound(px, py, strength01) {
    if (!audio.enabled) return;
    if (!ensureAudio()) return;
    const a = audio.ctx;
    if (!a || !audio.master) return;

    const t0 = a.currentTime + 0.01;
    const dur = 0.9 + 0.6 * strength01;
    const base = 90 + 220 * px + 40 * (hash11(sampleId) - 0.5);
    const chord = pickChord(sampleId);

    const filter = a.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 650 + 1600 * strength01;
    filter.Q.value = 0.7 + 1.8 * (1 - strength01);

    const pan = a.createStereoPanner ? a.createStereoPanner() : null;
    if (pan) pan.pan.value = clamp(-1, 1, (px - 0.5) * 1.6);

    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.09 + 0.14 * strength01, t0 + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    const out = pan ? chain(filter, pan, g, audio.master) : chain(filter, g, audio.master);

    for (let i = 0; i < chord.length; i++) {
      const osc = a.createOscillator();
      const oGain = a.createGain();
      osc.type = i === 0 ? "sine" : i === 1 ? "triangle" : "sine";
      const detune = (i - 1) * (6 + 8 * (hash11(sampleId + i * 17) - 0.5));
      osc.frequency.value = base * chord[i];
      osc.detune.value = detune;
      oGain.gain.value = 0.9 / (1 + i * 0.8);
      osc.connect(oGain);
      oGain.connect(out.input);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    }

    if (a.state === "suspended") a.resume().catch(() => {});
    void py;
  }

  function chain(...nodes) {
    for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
    return { input: nodes[0], output: nodes[nodes.length - 1] };
  }

  function clamp(lo, hi, x) {
    return Math.max(lo, Math.min(hi, x));
  }

  function pickChord(seed) {
    const chords = [
      [1, 5 / 4, 3 / 2],
      [1, 6 / 5, 3 / 2],
      [1, 4 / 3, 5 / 3],
      [1, 9 / 8, 3 / 2],
      [1, 5 / 4, 15 / 8],
    ];
    return chords[Math.floor(hash11(seed) * chords.length)] || chords[0];
  }

  function hash11(n) {
    const x = Math.sin(n * 127.1 + n * n * 0.001) * 43758.5453123;
    return x - Math.floor(x);
  }

  function hash21(ix, iy) {
    const n = ix * 374761393 + iy * 668265263;
    const x = Math.sin(n * 0.000001) * 43758.5453123;
    return x - Math.floor(x);
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function noise2(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const a = hash21(ix, iy);
    const b = hash21(ix + 1, iy);
    const c = hash21(ix, iy + 1);
    const d = hash21(ix + 1, iy + 1);
    const ux = smoothstep(fx);
    const uy = smoothstep(fy);
    const ab = a + (b - a) * ux;
    const cd = c + (d - c) * ux;
    return ab + (cd - ab) * uy;
  }

  function fieldAt(x, y, t) {
    const s = 0.0024;
    const n1 = noise2(x * s + t * 0.02, y * s - t * 0.017);
    const n2 = noise2(x * s * 1.9 - t * 0.011, y * s * 1.9 + t * 0.021);
    const a = (n1 * 0.7 + n2 * 0.3) * Math.PI * 2;
    let vx = Math.cos(a);
    let vy = Math.sin(a);

    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      const age = t - p.t0;
      if (age > p.life) {
        pulses.splice(i, 1);
        continue;
      }
      const dx = x - p.x;
      const dy = y - p.y;
      const r2 = dx * dx + dy * dy + 1;
      const r = Math.sqrt(r2);
      const ring = Math.sin((r * 0.018 - age * 3.2) * 2 * Math.PI);
      const fall = Math.exp(-r * 0.008) * (1 - age / p.life);
      const k = p.strength * fall * ring;
      vx += (-dy / r) * k;
      vy += (dx / r) * k;
    }

    const steer = 0.55;
    const sx = (pointer.x * w - x) * 0.0015;
    const sy = (pointer.y * h - y) * 0.0015;
    vx = vx * (1 - steer) + sx * steer;
    vy = vy * (1 - steer) + sy * steer;

    const m = Math.hypot(vx, vy) || 1;
    return { vx: vx / m, vy: vy / m, n: n1 };
  }

  function binIndex(n, speed) {
    const u = clamp(0, 0.999999, n * 0.7 + clamp(0, 1, speed) * 0.3);
    return Math.floor(u * BIN_COUNT);
  }

  function binColor(mode, bin) {
    const u = BIN_COUNT <= 1 ? 0.5 : bin / (BIN_COUNT - 1);
    const k = 0.35 + 0.65 * u;
    if (mode === "ember") {
      const r = 240 * k;
      const g = 70 + 90 * u;
      const b = 30 + 40 * (1 - u);
      return `rgba(${r | 0},${g | 0},${b | 0},0.84)`;
    }
    if (mode === "ink") {
      const v = 70 + 185 * k;
      return `rgba(${v | 0},${v | 0},${(v + 35) | 0},0.55)`;
    }
    const r = 60 + 150 * k;
    const g = 120 + 110 * (1 - Math.abs(0.55 - u) * 2);
    const b = 150 + 90 * u;
    return `rgba(${r | 0},${g | 0},${b | 0},0.68)`;
  }

  function spawnParticle() {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const a = Math.random() * Math.PI * 2;
    const v = 0.2 + 0.9 * Math.random();
    return {
      x,
      y,
      px: x,
      py: y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      age: 0,
      ttl: 600 + Math.floor(Math.random() * 900),
    };
  }

  function syncParticleCount() {
    const density01 = clamp(0, 1, Number(elDensity.value) / 100);
    const area = w * h;
    const base = Math.round(area / 9200);
    const rm = prefersReducedMotion ? 0.42 : 1;
    const count = Math.max(220, Math.round(base * (0.35 + 1.55 * density01) * rm));
    state.targetCount = count;
    while (state.particles.length < state.targetCount) state.particles.push(spawnParticle());
    while (state.particles.length > state.targetCount) state.particles.pop();
  }

  function addPulse(x, y, magnitude) {
    const t = performance.now() / 1000;
    const strength = clamp(0.25, 1.25, magnitude);
    pulses.push({
      x,
      y,
      t0: t,
      strength,
      life: 1.6 + 1.2 * strength,
    });
    sampleId += 1;

    const phrase = pickPhrase(sampleId);
    pushLog(`sample ${String(sampleId).padStart(3, "0")}: ${phrase}`);
    playPulseSound(x / Math.max(1, w), y / Math.max(1, h), clamp(0, 1, strength / 1.25));
  }

  function pickPhrase(seed) {
    const phrases = [
      "field accepts a small lie",
      "a ripple keeps its own time",
      "edges remember, center forgets",
      "pressure turns into a curve",
      "noise pretending to be a rule",
      "the drift is not random",
      "a note lands, then dissolves",
      "signal folds into weather",
      "pattern appears, then declines",
      "trace gets brighter when ignored",
      "a decision is just a gradient",
      "the map is soft today",
    ];
    return phrases[Math.floor(hash11(seed * 31 + 7) * phrases.length)] || phrases[0];
  }

  function frame(now) {
    const t = now / 1000;
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    const trails01 = clamp(0, 1, Number(elTrails.value) / 100);
    const fade = 0.045 + (1 - trails01) * 0.24;

    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(7,9,16,${fade})`;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 1;

    const mode = String(elPalette.value);
    const speedScale = prefersReducedMotion ? 26 : 42;

    for (let b = 0; b < segBins.length; b++) segBins[b].length = 0;

    for (let i = 0; i < state.particles.length; i++) {
      const p = state.particles[i];
      p.age += 1;
      if (p.age > p.ttl) {
        state.particles[i] = spawnParticle();
        continue;
      }

      p.px = p.x;
      p.py = p.y;
      const f = fieldAt(p.x, p.y, t);
      const ax = f.vx * 0.85;
      const ay = f.vy * 0.85;
      p.vx = p.vx * 0.86 + ax * 0.36;
      p.vy = p.vy * 0.86 + ay * 0.36;

      const sp = Math.hypot(p.vx, p.vy);
      const step = speedScale * (0.28 + 0.72 * sp) * dt;
      p.x += p.vx * step;
      p.y += p.vy * step;

      if (p.x < 0) p.x += w;
      if (p.x >= w) p.x -= w;
      if (p.y < 0) p.y += h;
      if (p.y >= h) p.y -= h;

      const bin = binIndex(f.n, sp);
      const segs = segBins[bin];
      segs.push(p.px, p.py, p.x, p.y);
    }

    for (let b = 0; b < segBins.length; b++) {
      const segs = segBins[b];
      if (segs.length === 0) continue;
      ctx.strokeStyle = binColor(mode, b);
      ctx.beginPath();
      for (let j = 0; j < segs.length; j += 4) {
        ctx.moveTo(segs[j], segs[j + 1]);
        ctx.lineTo(segs[j + 2], segs[j + 3]);
      }
      ctx.stroke();
    }

    requestAnimationFrame(frame);
  }

  function onPointerDown(e) {
    pointer.active = true;
    const p = toLocal(e);
    pointer.lastX = pointer.x;
    pointer.lastY = pointer.y;
    pointer.x = p.x / Math.max(1, w);
    pointer.y = p.y / Math.max(1, h);
    addPulse(p.x, p.y, 0.85);
    if (audio.enabled && audio.ctx && audio.ctx.state === "suspended") audio.ctx.resume().catch(() => {});
    canvas.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e) {
    const p = toLocal(e);
    const nx = p.x / Math.max(1, w);
    const ny = p.y / Math.max(1, h);
    pointer.vx = nx - pointer.x;
    pointer.vy = ny - pointer.y;
    pointer.x = nx;
    pointer.y = ny;
    if (pointer.active && (Math.abs(pointer.vx) + Math.abs(pointer.vy) > 0.01)) {
      const mag = clamp(0.2, 1.1, Math.hypot(pointer.vx, pointer.vy) * 8.5);
      if (hash11((sampleId + 1) * 13) < 0.22) addPulse(p.x, p.y, 0.55 * mag);
    }
  }

  function onPointerUp(e) {
    pointer.active = false;
    canvas.releasePointerCapture?.(e.pointerId);
  }

  function toLocal(e) {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * (w / Math.max(1, r.width));
    const y = (e.clientY - r.top) * (h / Math.max(1, r.height));
    return { x: clamp(0, w, x), y: clamp(0, h, y) };
  }

  async function saveStill() {
    try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "signal-field-log.png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      pushLog("saved still");
    } catch {
      pushLog("save failed");
    }
  }

  function wireUI() {
    elAudioBtn.addEventListener("click", () => setAudioEnabled(!audio.enabled));
    elResetBtn.addEventListener("click", () => reset(false));
    elSnapBtn.addEventListener("click", () => saveStill());

    elDensity.addEventListener("input", () => {
      syncParticleCount();
      saveSettings();
    });
    elTrails.addEventListener("input", () => saveSettings());
    elPalette.addEventListener("change", () => saveSettings());

    window.addEventListener("keydown", (e) => {
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        const x = Math.random() * w;
        const y = Math.random() * h;
        addPulse(x, y, 0.75);
      }
      if (e.key === "m" || e.key === "M") setAudioEnabled(!audio.enabled);
    });
  }

  function start() {
    resize();
    syncParticleCount();
    wireUI();
    pushLog("touch or click to add a pulse");
    if (audio.enabled) ensureAudio();
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", () => resize(), { passive: true });
  canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
  canvas.addEventListener("pointermove", onPointerMove, { passive: true });
  canvas.addEventListener("pointerup", onPointerUp, { passive: true });
  canvas.addEventListener("pointercancel", onPointerUp, { passive: true });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  start();
})();
