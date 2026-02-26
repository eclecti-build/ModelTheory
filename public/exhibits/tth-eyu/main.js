(() => {
  "use strict";

  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const canvas = /** @type {HTMLCanvasElement} */ ($("c"));
  const hud = $("hud");
  const audioBtn = /** @type {HTMLButtonElement} */ ($("audioBtn"));
  const muteBtn = /** @type {HTMLButtonElement} */ ($("muteBtn"));
  const resetBtn = /** @type {HTMLButtonElement} */ ($("resetBtn"));
  const modeSel = /** @type {HTMLSelectElement} */ ($("modeSel"));
  const seedEl = $("seed");

  const ctxMaybe = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctxMaybe) {
    document.body.innerHTML =
      '<div style="padding:16px;color:#e9e9f2;background:#060612;font-family:system-ui">Canvas is not available in this browser.</div>';
    return;
  }
  /** @type {CanvasRenderingContext2D} */
  const ctx = ctxMaybe;
  ctx.imageSmoothingEnabled = false;

  const GRID_W = 224;
  const GRID_H = 224;
  const N = GRID_W * GRID_H;

  const prefersReducedMotion =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const STORAGE = {
    seed: "tth-eyu-seed",
    mode: "tth-eyu-mode",
    uiHidden: "tth-eyu-ui-hidden",
    muted: "tth-eyu-muted",
  };

  const MODES = [
    { key: "hush", name: "Hush", F: 0.022, k: 0.051, Du: 1.0, Dv: 0.5, hue0: 0.62, hueSpan: -0.38 },
    { key: "heat", name: "Heat", F: 0.036, k: 0.065, Du: 1.0, Dv: 0.5, hue0: 0.06, hueSpan: 0.18 },
    { key: "thread", name: "Thread", F: 0.014, k: 0.047, Du: 1.0, Dv: 0.48, hue0: 0.82, hueSpan: -0.26 },
    { key: "echo", name: "Echo", F: 0.03, k: 0.058, Du: 1.0, Dv: 0.52, hue0: 0.42, hueSpan: 0.24 },
  ];

  const xL = new Int16Array(GRID_W);
  const xR = new Int16Array(GRID_W);
  const yU = new Int16Array(GRID_H);
  const yD = new Int16Array(GRID_H);
  for (let x = 0; x < GRID_W; x++) {
    xL[x] = (x - 1 + GRID_W) % GRID_W;
    xR[x] = (x + 1) % GRID_W;
  }
  for (let y = 0; y < GRID_H; y++) {
    yU[y] = (y - 1 + GRID_H) % GRID_H;
    yD[y] = (y + 1) % GRID_H;
  }

  let u = new Float32Array(N);
  let v = new Float32Array(N);
  let u2 = new Float32Array(N);
  let v2 = new Float32Array(N);

  const off = document.createElement("canvas");
  off.width = GRID_W;
  off.height = GRID_H;
  const offCtxMaybe = off.getContext("2d", { alpha: false, willReadFrequently: false });
  if (!offCtxMaybe) {
    document.body.innerHTML =
      '<div style="padding:16px;color:#e9e9f2;background:#060612;font-family:system-ui">Canvas is not available in this browser.</div>';
    return;
  }
  /** @type {CanvasRenderingContext2D} */
  const offCtx = offCtxMaybe;
  const img = offCtx.createImageData(GRID_W, GRID_H);
  const pixels = img.data;

  const PALETTE_SIZE = 512;
  /** @type {Uint8ClampedArray} */
  let palette = new Uint8ClampedArray(PALETTE_SIZE * 3);

  /** @type {number} */
  let dpr = 1;
  let cw = 0;
  let ch = 0;

  let modeIndex = 0;
  let seed = "";
  let uiHidden = false;

  /** Pointer state */
  const pointer = {
    down: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    speed: 0,
    lastX: 0,
    lastY: 0,
    lastT: 0,
    heat: 0,
  };

  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

  function hslToRgb(h, s, l) {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const r = hue2rgb(p, q, h + 1 / 3);
    const g = hue2rgb(p, q, h);
    const b = hue2rgb(p, q, h - 1 / 3);
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }

  function buildPalette() {
    const m = MODES[modeIndex];
    for (let i = 0; i < PALETTE_SIZE; i++) {
      const t = i / (PALETTE_SIZE - 1);
      const tt = Math.pow(t, 0.9);
      let h = m.hue0 + m.hueSpan * tt;
      h = ((h % 1) + 1) % 1;
      const s = 0.72;
      const l = 0.06 + 0.68 * Math.pow(t, 1.15);
      const [r, g, b] = hslToRgb(h, s, l);
      const j = i * 3;
      palette[j + 0] = r;
      palette[j + 1] = g;
      palette[j + 2] = b;
    }
  }

  function hashStringToU32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seedU32) {
    let t = seedU32 >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = t;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randomSeedString() {
    const a = Math.floor(Math.random() * 1e9).toString(36);
    const b = Date.now().toString(36);
    return `${b}-${a}`;
  }

  function setSeed(nextSeed, persist) {
    seed = String(nextSeed || "").trim();
    if (!seed) seed = randomSeedString();
    seedEl.textContent = seed;
    if (persist) {
      try {
        localStorage.setItem(STORAGE.seed, seed);
      } catch {
        // ignore
      }
    }
    initField();
  }

  function setMode(idx, persist) {
    modeIndex = ((idx % MODES.length) + MODES.length) % MODES.length;
    modeSel.value = String(modeIndex);
    buildPalette();
    if (persist) {
      try {
        localStorage.setItem(STORAGE.mode, String(modeIndex));
      } catch {
        // ignore
      }
    }
  }

  function setUiHidden(hidden, persist) {
    uiHidden = !!hidden;
    hud.style.display = uiHidden ? "none" : "block";
    if (persist) {
      try {
        localStorage.setItem(STORAGE.uiHidden, uiHidden ? "1" : "0");
      } catch {
        // ignore
      }
    }
  }

  function initField() {
    const rng = mulberry32(hashStringToU32(seed));
    for (let i = 0; i < N; i++) {
      u[i] = 1;
      v[i] = 0;
    }

    const blobs = 10 + Math.floor(rng() * 8);
    for (let b = 0; b < blobs; b++) {
      const cx = Math.floor(rng() * GRID_W);
      const cy = Math.floor(rng() * GRID_H);
      const rad = 6 + Math.floor(rng() * 18);
      const strength = 0.35 + 0.65 * rng();
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (dx * dx + dy * dy > rad * rad) continue;
          const x = (cx + dx + GRID_W) % GRID_W;
          const y = (cy + dy + GRID_H) % GRID_H;
          const idx = y * GRID_W + x;
          const t = 1 - (dx * dx + dy * dy) / (rad * rad);
          v[idx] = Math.min(1, v[idx] + strength * t);
          u[idx] = Math.max(0, u[idx] - 0.6 * strength * t);
        }
      }
    }
  }

  function paintAt(px, py, amount, radius) {
    if (!cw || !ch) return;
    const gx = Math.floor((px / cw) * GRID_W);
    const gy = Math.floor((py / ch) * GRID_H);
    const r = Math.max(2, radius | 0);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const dd = dx * dx + dy * dy;
        if (dd > r * r) continue;
        const falloff = 1 - dd / (r * r);
        const x = (gx + dx + GRID_W) % GRID_W;
        const y = (gy + dy + GRID_H) % GRID_H;
        const idx = y * GRID_W + x;
        const a = amount * falloff;
        v[idx] = clamp01(v[idx] + a);
        u[idx] = clamp01(u[idx] - 0.55 * a);
      }
    }
  }

  function step(iterations) {
    const m = MODES[modeIndex];
    const Du = m.Du;
    const Dv = m.Dv;

    const baseF = m.F;
    const baseK = m.k;
    const dt = 1.0;

    const heatF = 0.006 * pointer.heat;
    const heatK = -0.004 * pointer.heat;

    for (let it = 0; it < iterations; it++) {
      const F = baseF + heatF;
      const k = baseK + heatK;

      for (let y = 0; y < GRID_H; y++) {
        const y0 = y * GRID_W;
        const yN = yU[y] * GRID_W;
        const yS = yD[y] * GRID_W;
        for (let x = 0; x < GRID_W; x++) {
          const idx = y0 + x;
          const xl = xL[x];
          const xr = xR[x];

          const idxW = y0 + xl;
          const idxE = y0 + xr;
          const idxN = yN + x;
          const idxS = yS + x;
          const idxNW = yN + xl;
          const idxNE = yN + xr;
          const idxSW = yS + xl;
          const idxSE = yS + xr;

          const uC = u[idx];
          const vC = v[idx];

          const lapU =
            -uC +
            0.2 * (u[idxN] + u[idxS] + u[idxE] + u[idxW]) +
            0.05 * (u[idxNE] + u[idxNW] + u[idxSE] + u[idxSW]);
          const lapV =
            -vC +
            0.2 * (v[idxN] + v[idxS] + v[idxE] + v[idxW]) +
            0.05 * (v[idxNE] + v[idxNW] + v[idxSE] + v[idxSW]);

          const uvv = uC * vC * vC;
          let uNxt = uC + (Du * lapU - uvv + F * (1 - uC)) * dt;
          let vNxt = vC + (Dv * lapV + uvv - (F + k) * vC) * dt;

          u2[idx] = clamp01(uNxt);
          v2[idx] = clamp01(vNxt);
        }
      }

      const tmpU = u;
      u = u2;
      u2 = tmpU;
      const tmpV = v;
      v = v2;
      v2 = tmpV;
    }
  }

  function render() {
    let p = 0;
    for (let i = 0; i < N; i++) {
      const vv = v[i];
      const uu = u[i];

      const w =
        0.65 * vv +
        0.25 * Math.max(0, vv - uu) +
        0.12 * Math.sin(uu * 8 + vv * 11);
      const t = clamp01(w);
      const pi = (t * (PALETTE_SIZE - 1)) | 0;
      const j = pi * 3;

      pixels[p + 0] = palette[j + 0];
      pixels[p + 1] = palette[j + 1];
      pixels[p + 2] = palette[j + 2];
      pixels[p + 3] = 255;
      p += 4;
    }

    if (!cw || !ch) return;
    offCtx.putImageData(img, 0, 0);
    ctx.drawImage(off, 0, 0, cw, ch);
  }

  function resizeIfNeeded() {
    const nextDpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const nextCw = Math.max(1, Math.floor(rect.width));
    const nextCh = Math.max(1, Math.floor(rect.height));

    if (nextDpr === dpr && nextCw === cw && nextCh === ch) return;
    dpr = nextDpr;
    cw = nextCw;
    ch = nextCh;
    canvas.width = Math.max(1, Math.floor(cw * dpr));
    canvas.height = Math.max(1, Math.floor(ch * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  function sampleActivity() {
    let sum = 0;
    let count = 0;
    const stride = 5;
    for (let y = 0; y < GRID_H; y += stride) {
      const row = y * GRID_W;
      for (let x = 0; x < GRID_W; x += stride) {
        sum += v[row + x];
        count++;
      }
    }
    return sum / Math.max(1, count);
  }

  /** Audio */
  const audio = {
    started: false,
    muted: false,
    ctx: /** @type {AudioContext | null} */ (null),
    master: /** @type {GainNode | null} */ (null),
    filter: /** @type {BiquadFilterNode | null} */ (null),
    oscs: /** @type {OscillatorNode[]} */ ([]),
    gains: /** @type {GainNode[]} */ ([]),
    lastRoot: 110,
  };

  function setMuted(muted, persist) {
    audio.muted = !!muted;
    muteBtn.textContent = audio.muted ? "Unmute" : "Mute";
    muteBtn.setAttribute("aria-pressed", audio.muted ? "true" : "false");
    if (persist) {
      try {
        localStorage.setItem(STORAGE.muted, audio.muted ? "1" : "0");
      } catch {
        // ignore
      }
    }
  }

  function createAudio() {
    if (audio.started) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      audioBtn.textContent = "Audio not supported";
      audioBtn.disabled = true;
      return;
    }

    const ac = new AC({ latencyHint: "interactive" });
    audio.ctx = ac;
    const master = ac.createGain();
    master.gain.value = 0;
    master.connect(ac.destination);
    audio.master = master;

    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1200;
    filter.Q.value = 0.8;
    filter.connect(master);
    audio.filter = filter;

    const ratios = [1, 6 / 5, 3 / 2, 5 / 3, 2];
    for (let i = 0; i < ratios.length; i++) {
      const osc = ac.createOscillator();
      osc.type = i === 0 ? "sine" : "triangle";
      const g = ac.createGain();
      g.gain.value = 0;
      osc.connect(g);
      g.connect(filter);
      osc.start();
      audio.oscs.push(osc);
      audio.gains.push(g);
    }

    audio.started = true;
    audioBtn.textContent = "Audio running";
    audioBtn.disabled = true;

    if (ac.state === "suspended") {
      ac.resume().catch(() => {
        // ignore
      });
    }
  }

  function updateAudio(activity, speed) {
    if (!audio.started || !audio.ctx || !audio.master || !audio.filter) return;
    const ac = audio.ctx;
    const now = ac.currentTime;

    const m = MODES[modeIndex];
    const lift = clamp01(pointer.heat);

    const scale = [0, 2, 3, 7, 10];
    const octave = 2 + Math.floor(modeIndex / 2);
    const stepIdx = Math.min(scale.length - 1, Math.floor(activity * (scale.length - 0.0001)));
    const semi = scale[stepIdx] + 12 * octave;
    const base = 55 * Math.pow(2, semi / 12);
    const root = base * (0.95 + 0.18 * lift);

    const sm = 0.06;
    audio.lastRoot = audio.lastRoot + (root - audio.lastRoot) * sm;
    const rootSmoothed = audio.lastRoot;

    const ratios = [1, 6 / 5, 3 / 2, 5 / 3, 2];
    for (let i = 0; i < audio.oscs.length; i++) {
      const f = rootSmoothed * ratios[i] * (1 + 0.004 * Math.sin((now + i) * (1.1 + 0.2 * modeIndex)));
      audio.oscs[i].frequency.setTargetAtTime(f, now, 0.03);
    }

    const energy = clamp01(0.15 + 1.7 * activity) * clamp01(0.25 + speed / 1300);
    const masterTarget = audio.muted ? 0 : 0.07 * energy;
    audio.master.gain.setTargetAtTime(masterTarget, now, 0.06);

    const cutoff =
      420 +
      2400 * clamp01(activity * 1.25) +
      1400 * clamp01(pointer.heat) +
      400 * Math.abs(m.hueSpan);
    audio.filter.frequency.setTargetAtTime(cutoff, now, 0.08);

    for (let i = 0; i < audio.gains.length; i++) {
      const w = 0.7 / (1 + i * 0.55);
      const target = audio.muted ? 0 : 0.12 * energy * w;
      audio.gains[i].gain.setTargetAtTime(target, now, 0.08);
    }
  }

  function setPointerHeatFromSpeed() {
    const target = clamp01(pointer.speed / 1300);
    pointer.heat = pointer.heat + (target - pointer.heat) * 0.08;
  }

  function onPointerDown(e) {
    pointer.down = true;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.lastX = pointer.x;
    pointer.lastY = pointer.y;
    pointer.lastT = performance.now();
    pointer.vx = 0;
    pointer.vy = 0;
    pointer.speed = 0;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    paintAt(pointer.x, pointer.y, 0.9, 10);
  }

  function onPointerMove(e) {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    const t = performance.now();
    const dt = Math.max(0.001, (t - pointer.lastT) / 1000);
    const dx = pointer.x - pointer.lastX;
    const dy = pointer.y - pointer.lastY;
    pointer.vx = dx / dt;
    pointer.vy = dy / dt;
    pointer.speed = Math.hypot(pointer.vx, pointer.vy);
    pointer.lastX = pointer.x;
    pointer.lastY = pointer.y;
    pointer.lastT = t;
    if (pointer.down) {
      const a = 0.35 + 0.75 * clamp01(pointer.speed / 1200);
      const r = 6 + 10 * clamp01(pointer.speed / 1200);
      paintAt(pointer.x, pointer.y, a, r);
    }
  }

  function onPointerUp() {
    pointer.down = false;
  }

  function handleKeys(e) {
    if (e.repeat) return;
    const k = String(e.key || "").toLowerCase();
    if (k === "m") {
      setMuted(!audio.muted, true);
      return;
    }
    if (k === "r") {
      initField();
      return;
    }
    if (k === "n") {
      setSeed(randomSeedString(), true);
      return;
    }
    if (k === "h") {
      setUiHidden(!uiHidden, true);
      return;
    }
    if (k >= "1" && k <= "4") {
      const idx = Number(k) - 1;
      setMode(idx, true);
      return;
    }
  }

  function tick() {
    resizeIfNeeded();

    setPointerHeatFromSpeed();

    const iterations = prefersReducedMotion ? 1 : 3;
    if (pointer.down) {
      paintAt(pointer.x, pointer.y, 0.05 + 0.18 * pointer.heat, 7 + 7 * pointer.heat);
    }
    step(iterations);
    render();

    const activity = sampleActivity();
    updateAudio(activity, pointer.speed);

    requestAnimationFrame(tick);
  }

  function initUiAndState() {
    modeSel.innerHTML = "";
    for (let i = 0; i < MODES.length; i++) {
      const opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = `${i + 1}. ${MODES[i].name}`;
      modeSel.appendChild(opt);
    }

    const urlSeed = new URLSearchParams(location.search).get("s");
    const storedSeed = (() => {
      try {
        return localStorage.getItem(STORAGE.seed);
      } catch {
        return null;
      }
    })();

    const storedMode = (() => {
      try {
        return localStorage.getItem(STORAGE.mode);
      } catch {
        return null;
      }
    })();

    const storedUiHidden = (() => {
      try {
        return localStorage.getItem(STORAGE.uiHidden);
      } catch {
        return null;
      }
    })();

    const storedMuted = (() => {
      try {
        return localStorage.getItem(STORAGE.muted);
      } catch {
        return null;
      }
    })();

    setMode(storedMode ? Number(storedMode) : 0, false);
    setSeed(urlSeed || storedSeed || randomSeedString(), !urlSeed);
    setUiHidden(storedUiHidden === "1", false);
    setMuted(storedMuted === "1", false);

    audioBtn.addEventListener("click", () => {
      createAudio();
      if (audio.ctx && audio.ctx.state === "suspended") {
        audio.ctx.resume().catch(() => {
          // ignore
        });
      }
    });

    muteBtn.addEventListener("click", () => setMuted(!audio.muted, true));
    resetBtn.addEventListener("click", () => initField());

    modeSel.addEventListener("change", () => {
      setMode(Number(modeSel.value), true);
    });

    window.addEventListener("keydown", handleKeys);

    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerup", onPointerUp, { passive: true });
    canvas.addEventListener("pointercancel", onPointerUp, { passive: true });
    canvas.addEventListener("pointerleave", onPointerUp, { passive: true });

    document.addEventListener("visibilitychange", () => {
      if (!audio.started || !audio.master || !audio.ctx) return;
      const now = audio.ctx.currentTime;
      if (document.hidden) {
        audio.master.gain.setTargetAtTime(0, now, 0.06);
      }
    });
  }

  buildPalette();
  initUiAndState();
  requestAnimationFrame(tick);
})();
