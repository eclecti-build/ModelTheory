(() => {
  "use strict";

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const fade = (t) => t * t * (3 - 2 * t);

  /** @returns {number} in [0, 1) */
  function hash2(xi, yi, seed) {
    let h = (seed ^ Math.imul(xi, 374761393) ^ Math.imul(yi, 668265263)) >>> 0;
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return (h >>> 0) / 4294967296;
  }

  /** @returns {number} in [0, 1) */
  function vnoise2(x, y, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = fade(xf);
    const v = fade(yf);

    const a = hash2(xi, yi, seed);
    const b = hash2(xi + 1, yi, seed);
    const c = hash2(xi, yi + 1, seed);
    const d = hash2(xi + 1, yi + 1, seed);

    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  const el = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const canvas = /** @type {HTMLCanvasElement} */ (el("c"));
  const uiMeta = el("meta");
  const hint = el("hint");
  const btnSound = /** @type {HTMLButtonElement} */ (el("sound"));
  const btnReset = /** @type {HTMLButtonElement} */ (el("reset"));
  const btnNewSeed = /** @type {HTMLButtonElement} */ (el("newSeed"));
  const btnHelp = /** @type {HTMLButtonElement} */ (el("help"));
  const panel = el("panel");

  const reduceMotionMql = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  let reduceMotion = !!reduceMotionMql?.matches;

  const LS_SEED = "fiy-up7:seed";
  const LS_MUTED = "fiy-up7:muted";
  const LS_HELP = "fiy-up7:help";

  const storedSeed = Number.parseInt(localStorage.getItem(LS_SEED) || "", 10);
  let seed = Number.isFinite(storedSeed) ? storedSeed : ((Math.random() * 1e9) | 0);
  if (!Number.isFinite(storedSeed)) localStorage.setItem(LS_SEED, String(seed));

  let muted = (localStorage.getItem(LS_MUTED) || "1") !== "0";
  let showHelp = (localStorage.getItem(LS_HELP) || "0") === "1";

  panel.hidden = !showHelp;
  btnHelp.setAttribute("aria-expanded", showHelp ? "true" : "false");

  if (reduceMotion) {
    hint.textContent = "Drag to bend the flow. Motion is reduced until you interact.";
  }

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  let dpr = 1;
  let w = 1;
  let h = 1;

  /** @type {HTMLCanvasElement} */
  let front = document.createElement("canvas");
  /** @type {HTMLCanvasElement} */
  let back = document.createElement("canvas");
  /** @type {CanvasRenderingContext2D} */
  let fctx = front.getContext("2d", { alpha: false });
  /** @type {CanvasRenderingContext2D} */
  let bctx = back.getContext("2d", { alpha: false });

  let rng = mulberry32(seed);
  let palette = /** @type {string[]} */ ([]);

  const pointer = {
    x: 0,
    y: 0,
    dx: 0,
    dy: 0,
    down: false,
    active: false,
    pressure: 0,
  };

  let grid = {
    cell: 24,
    gw: 2,
    gh: 2,
    vx: new Float32Array(4),
    vy: new Float32Array(4),
  };

  /** particle arrays (device pixel coordinates) */
  let pCount = 0;
  let px = new Float32Array(0);
  let py = new Float32Array(0);
  let pvx = new Float32Array(0);
  let pvy = new Float32Array(0);
  let pHue = new Uint16Array(0);
  let pLife = new Uint16Array(0);

  let energySm = 0;
  let lastT = performance.now();
  let tMs = 0;
  let started = false;
  let userInteracted = false;

  class AudioEngine {
    constructor() {
      /** @type {AudioContext | null} */
      this.ac = null;
      /** @type {GainNode | null} */
      this.master = null;
      /** @type {BiquadFilterNode | null} */
      this.filt = null;
      /** @type {OscillatorNode | null} */
      this.o1 = null;
      /** @type {OscillatorNode | null} */
      this.o2 = null;
      this.on = false;
    }

    async start() {
      if (this.ac) {
        if (this.ac.state !== "running") await this.ac.resume().catch(() => {});
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ac = new AC();

      const master = this.ac.createGain();
      master.gain.value = muted ? 0 : 0.022;
      master.connect(this.ac.destination);
      this.master = master;

      const filt = this.ac.createBiquadFilter();
      filt.type = "lowpass";
      filt.frequency.value = 700;
      filt.Q.value = 0.85;
      filt.connect(master);
      this.filt = filt;

      const o1 = this.ac.createOscillator();
      o1.type = "sine";
      o1.frequency.value = 160;
      o1.connect(filt);
      o1.start();
      this.o1 = o1;

      const o2 = this.ac.createOscillator();
      o2.type = "triangle";
      o2.frequency.value = 160 * 1.005;
      o2.connect(filt);
      o2.start();
      this.o2 = o2;

      this.on = true;
    }

    setMuted(m) {
      muted = m;
      localStorage.setItem(LS_MUTED, muted ? "1" : "0");
      if (this.master) this.master.gain.value = muted ? 0 : 0.022;
    }

    update(energy, press) {
      if (!this.ac || !this.filt || !this.o1 || !this.o2) return;
      const e = clamp(energy / (2.4 * dpr), 0, 1);
      const p = clamp(press, 0, 1);
      const base = 110 + 220 * e + 90 * p;
      const cut = 420 + 1600 * e + 900 * p;

      const now = this.ac.currentTime;
      this.o1.frequency.setTargetAtTime(base, now, 0.03);
      this.o2.frequency.setTargetAtTime(base * 1.005, now, 0.03);
      this.filt.frequency.setTargetAtTime(cut, now, 0.04);
    }
  }

  const audio = new AudioEngine();

  function makePalette() {
    rng = mulberry32(seed ^ 0x9e3779b9);
    const base = rng() * 360;
    const drift = 30 + rng() * 90;
    palette = new Array(64);
    for (let i = 0; i < palette.length; i++) {
      const t = i / (palette.length - 1);
      const hue = (base + drift * (t - 0.5) * 2 + 360) % 360;
      const sat = 78 + 10 * Math.sin(t * TAU);
      const lit = 58 + 10 * Math.cos(t * TAU * 0.5);
      palette[i] = `hsla(${hue.toFixed(1)}, ${sat.toFixed(1)}%, ${lit.toFixed(
        1
      )}%, 0.40)`;
    }
  }

  if (!fctx || !bctx) return;

  function clearBuffers() {
    fctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    fctx.fillStyle = "#05060a";
    bctx.fillStyle = "#05060a";
    fctx.fillRect(0, 0, w, h);
    bctx.fillRect(0, 0, w, h);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const nextDpr = clamp(window.devicePixelRatio || 1, 1, 2.25);
    const nextW = Math.max(1, Math.floor(rect.width * nextDpr));
    const nextH = Math.max(1, Math.floor(rect.height * nextDpr));

    if (nextW === w && nextH === h && nextDpr === dpr) return;

    dpr = nextDpr;
    w = nextW;
    h = nextH;

    canvas.width = w;
    canvas.height = h;

    front.width = w;
    front.height = h;
    back.width = w;
    back.height = h;

    grid.cell = Math.max(18 * dpr, 22);
    grid.gw = Math.ceil(w / grid.cell) + 2;
    grid.gh = Math.ceil(h / grid.cell) + 2;
    grid.vx = new Float32Array(grid.gw * grid.gh);
    grid.vy = new Float32Array(grid.gw * grid.gh);

    const cssArea = rect.width * rect.height;
    const target = clamp(Math.floor(cssArea / 5200), 700, 2400);
    pCount = target;
    px = new Float32Array(pCount);
    py = new Float32Array(pCount);
    pvx = new Float32Array(pCount);
    pvy = new Float32Array(pCount);
    pHue = new Uint16Array(pCount);
    pLife = new Uint16Array(pCount);

    resetParticles(false);
    clearBuffers();
    drawOnce();
  }

  function resetParticles(jitter) {
    rng = mulberry32(seed);
    const band = 64;
    for (let i = 0; i < pCount; i++) {
      px[i] = rng() * w;
      py[i] = rng() * h;
      pvx[i] = (rng() - 0.5) * (jitter ? 2.0 : 0.1) * dpr;
      pvy[i] = (rng() - 0.5) * (jitter ? 2.0 : 0.1) * dpr;
      pHue[i] = (rng() * band) | 0;
      pLife[i] = (rng() * 1000) | 0;
    }
    energySm = 0;
    makePalette();
  }

  function sampleGrid(x, y) {
    const gx = x / grid.cell;
    const gy = y / grid.cell;
    const i = Math.floor(gx);
    const j = Math.floor(gy);
    const tx = gx - i;
    const ty = gy - j;
    const u = fade(tx);
    const v = fade(ty);
    const idx = (jj, ii) => jj * grid.gw + ii;

    const i0 = clamp(i, 0, grid.gw - 1);
    const j0 = clamp(j, 0, grid.gh - 1);
    const i1 = clamp(i + 1, 0, grid.gw - 1);
    const j1 = clamp(j + 1, 0, grid.gh - 1);

    const a = idx(j0, i0);
    const b = idx(j0, i1);
    const c = idx(j1, i0);
    const d = idx(j1, i1);

    const vx0 = lerp(grid.vx[a], grid.vx[b], u);
    const vy0 = lerp(grid.vy[a], grid.vy[b], u);
    const vx1 = lerp(grid.vx[c], grid.vx[d], u);
    const vy1 = lerp(grid.vy[c], grid.vy[d], u);

    return { vx: lerp(vx0, vx1, v), vy: lerp(vy0, vy1, v) };
  }

  function updateGrid(timeMs) {
    const s = 0.0062 / dpr;
    const t = timeMs * 0.0001;
    const seedA = seed ^ 0x243f6a88;
    const seedB = seed ^ 0x13198a2e;
    const seedC = seed ^ 0x9e3779b9;

    let k = 0;
    for (let j = 0; j < grid.gh; j++) {
      for (let i = 0; i < grid.gw; i++) {
        const x = i * grid.cell;
        const y = j * grid.cell;
        const n1 = vnoise2(x * s + t * 1.8, y * s - t * 1.2, seedA);
        const n2 = vnoise2(x * s - t * 1.1 + 19.3, y * s + t * 1.6 - 7.1, seedB);
        const ang = TAU * (n1 * 0.85 + n2 * 0.15);
        const mag = 0.26 + 0.74 * vnoise2(x * s + 101.7, y * s - 55.2, seedC);
        grid.vx[k] = Math.cos(ang) * mag;
        grid.vy[k] = Math.sin(ang) * mag;
        k++;
      }
    }
  }

  function drawVignette() {
    const g = ctx.createRadialGradient(w * 0.5, h * 0.48, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.62);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(0.72, "rgba(0,0,0,0.06)");
    g.addColorStop(1, "rgba(0,0,0,0.34)");
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function drawOnce() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#05060a";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(front, 0, 0);
    drawVignette();
  }

  function step(nowMs) {
    const dt = clamp((nowMs - lastT) / 1000, 0.001, 0.05);
    lastT = nowMs;
    tMs = nowMs;

    const speedScale = dt * 60;
    updateGrid(nowMs);

    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.globalCompositeOperation = "source-over";
    bctx.globalAlpha = 1;
    bctx.fillStyle = "#05060a";
    bctx.fillRect(0, 0, w, h);

    const rot = 0.0012 * Math.sin(nowMs * 0.00023);
    const sc = 1.0032;
    bctx.save();
    bctx.globalAlpha = 0.95;
    bctx.translate(w * 0.5, h * 0.5);
    bctx.rotate(rot);
    bctx.scale(sc, sc);
    bctx.translate(-w * 0.5, -h * 0.5);
    bctx.drawImage(front, 0, 0);
    bctx.restore();

    bctx.fillStyle = "rgba(5,6,10,0.08)";
    bctx.fillRect(0, 0, w, h);

    bctx.globalCompositeOperation = "lighter";
    bctx.lineCap = "round";
    bctx.lineJoin = "round";

    let sumSpeed = 0;
    const swirlBase = pointer.down ? 2600 : 1200;
    const attractBase = pointer.down ? 0.00125 : 0.00055;

    const ink = pointer.down ? 1 : 0.35;
    if (pointer.active) {
      bctx.globalAlpha = 0.18;
      bctx.fillStyle = "rgba(140,180,255,0.35)";
      bctx.beginPath();
      bctx.arc(pointer.x, pointer.y, (18 + 30 * pointer.pressure) * dpr, 0, TAU);
      bctx.fill();
    }

    for (let i = 0; i < pCount; i++) {
      const x0 = px[i];
      const y0 = py[i];

      const g = sampleGrid(x0, y0);
      let ax = g.vx * (2.2 * dpr);
      let ay = g.vy * (2.2 * dpr);

      if (pointer.active) {
        const dx = pointer.x - x0;
        const dy = pointer.y - y0;
        const r2 = dx * dx + dy * dy + (1200 * dpr) * (1200 * dpr);
        const swirl = (swirlBase * dpr) / r2;
        ax += -dy * swirl;
        ay += dx * swirl;
        ax += dx * (attractBase * dpr);
        ay += dy * (attractBase * dpr);
      }

      pvx[i] = pvx[i] * 0.88 + ax * 0.18 * speedScale;
      pvy[i] = pvy[i] * 0.88 + ay * 0.18 * speedScale;

      let x1 = x0 + pvx[i] * (1.1 * speedScale);
      let y1 = y0 + pvy[i] * (1.1 * speedScale);

      if (x1 < 0) x1 += w;
      else if (x1 >= w) x1 -= w;
      if (y1 < 0) y1 += h;
      else if (y1 >= h) y1 -= h;

      px[i] = x1;
      py[i] = y1;

      const sp = Math.hypot(pvx[i], pvy[i]);
      sumSpeed += sp;

      const age = (pLife[i] + 1) & 2047;
      pLife[i] = age;
      if ((age & 255) === 0) {
        pHue[i] = (pHue[i] + 1 + ((rng() * 3) | 0)) & 63;
      }

      const alpha = clamp(0.10 + (sp / (3.6 * dpr)) * 0.22, 0.08, 0.34) * ink;
      bctx.globalAlpha = alpha;
      bctx.strokeStyle = palette[pHue[i]];
      bctx.lineWidth = clamp(0.7 * dpr + (sp / (3.4 * dpr)) * 0.9 * dpr, 0.7, 2.1 * dpr);
      bctx.beginPath();
      bctx.moveTo(x0, y0);
      bctx.lineTo(x1, y1);
      bctx.stroke();
    }

    energySm = energySm * 0.92 + (sumSpeed / pCount) * 0.08;

    const tmp = front;
    front = back;
    back = tmp;
    const tmpc = fctx;
    fctx = bctx;
    bctx = tmpc;

    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.drawImage(front, 0, 0);
    drawVignette();

    audio.update(energySm, pointer.pressure);
  }

  function updateMeta() {
    const s = String(seed).padStart(9, "0");
    uiMeta.textContent = `seed ${s} · ${pCount} traces`;
  }

  function setSoundButton() {
    const on = audio.on && !muted;
    btnSound.textContent = on ? "Sound: on" : "Sound: off";
    btnSound.setAttribute("aria-pressed", on ? "true" : "false");
  }

  function setHelp(open) {
    showHelp = !!open;
    panel.hidden = !showHelp;
    btnHelp.setAttribute("aria-expanded", showHelp ? "true" : "false");
    localStorage.setItem(LS_HELP, showHelp ? "1" : "0");
  }

  async function toggleSound() {
    userInteracted = true;
    await audio.start();
    audio.setMuted(!muted);
    setSoundButton();
  }

  async function ensureAudioReady() {
    userInteracted = true;
    await audio.start();
    setSoundButton();
  }

  function newSeed() {
    seed = ((Math.random() * 1e9) | 0) ^ ((performance.now() * 1000) | 0);
    localStorage.setItem(LS_SEED, String(seed));
    resetParticles(true);
    clearBuffers();
    updateMeta();
    drawOnce();
  }

  function reset() {
    resetParticles(true);
    clearBuffers();
    drawOnce();
  }

  function onPointer(e) {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * dpr;
    const y = (e.clientY - r.top) * dpr;
    pointer.dx = x - pointer.x;
    pointer.dy = y - pointer.y;
    pointer.x = x;
    pointer.y = y;
    pointer.active = true;
    pointer.pressure = clamp(typeof e.pressure === "number" ? e.pressure : 0.25, 0, 1);
  }

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      userInteracted = true;
      pointer.down = true;
      onPointer(e);
      canvas.setPointerCapture?.(e.pointerId);
      if (reduceMotion && !started) started = true;
      ensureAudioReady().catch(() => {});
    },
    { passive: true }
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      onPointer(e);
      if (reduceMotion && !started) started = true;
    },
    { passive: true }
  );
  canvas.addEventListener(
    "pointerup",
    (e) => {
      pointer.down = false;
      onPointer(e);
    },
    { passive: true }
  );
  canvas.addEventListener(
    "pointerleave",
    () => {
      pointer.down = false;
      pointer.active = false;
      pointer.pressure = 0;
    },
    { passive: true }
  );

  btnSound.addEventListener("click", () => {
    toggleSound().catch(() => {});
  });
  btnReset.addEventListener("click", () => {
    userInteracted = true;
    started = true;
    reset();
  });
  btnNewSeed.addEventListener("click", () => {
    userInteracted = true;
    started = true;
    newSeed();
  });
  btnHelp.addEventListener("click", () => {
    setHelp(!showHelp);
  });

  window.addEventListener(
    "resize",
    () => {
      resize();
      updateMeta();
    },
    { passive: true }
  );

  reduceMotionMql?.addEventListener?.("change", (e) => {
    reduceMotion = !!e.matches;
    if (reduceMotion) {
      hint.textContent = "Drag to bend the flow. Motion is reduced until you interact.";
      started = userInteracted;
    } else {
      hint.textContent = "Drag to bend the flow. Click Sound to wake it.";
      started = true;
    }
  });

  function loop(now) {
    resize();
    if (!started) {
      drawOnce();
      updateMeta();
      setSoundButton();
      requestAnimationFrame(loop);
      return;
    }
    step(now);
    updateMeta();
    setSoundButton();
    requestAnimationFrame(loop);
  }

  function init() {
    makePalette();
    updateMeta();
    setSoundButton();
    setHelp(showHelp);
    resize();
    clearBuffers();
    drawOnce();
    lastT = performance.now();
    started = !reduceMotion;
    requestAnimationFrame(loop);
  }

  init();
})();

