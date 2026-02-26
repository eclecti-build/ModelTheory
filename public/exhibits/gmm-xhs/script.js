(() => {
  "use strict";

  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("c");
  const ui = document.getElementById("ui");
  const stat = document.getElementById("stat");

  const btnReset = document.getElementById("btnReset");
  const btnRandom = document.getElementById("btnRandom");
  const btnSound = document.getElementById("btnSound");

  const ctlCount = document.getElementById("ctlCount");
  const ctlFlow = document.getElementById("ctlFlow");
  const ctlFade = document.getElementById("ctlFade");
  const ctlInk = document.getElementById("ctlInk");
  const ctlPal = document.getElementById("ctlPal");

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) return;

  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, x) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };

  const STORAGE_KEY = "gmm-xhs:v1";

  function pickDpr() {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    return dpr;
  }

  let W = 0;
  let H = 0;
  let DPR = 1;

  function resize() {
    DPR = pickDpr();
    W = Math.max(1, Math.floor(window.innerWidth));
    H = Math.max(1, Math.floor(window.innerHeight));
    canvas.width = Math.max(1, Math.floor(W * DPR));
    canvas.height = Math.max(1, Math.floor(H * DPR));
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }

  // Tiny RNG that is stable across sessions.
  function xmur3(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      h ^= h >>> 16;
      return h >>> 0;
    };
  }

  function sfc32(a, b, c, d) {
    return function () {
      a >>>= 0;
      b >>>= 0;
      c >>>= 0;
      d >>>= 0;
      let t = (a + b) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      d = (d + 1) | 0;
      t = (t + d) | 0;
      c = (c + t) | 0;
      return (t >>> 0) / 4294967296;
    };
  }

  function newSeedString() {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  function makeRng(seedStr) {
    const seed = xmur3(seedStr);
    return sfc32(seed(), seed(), seed(), seed());
  }

  /** @type {{seed: string, count: number, flow: number, fade: number, ink: number, pal: number, uiHidden: boolean}} */
  let saved = {
    seed: newSeedString(),
    count: 6200,
    flow: 62,
    fade: 18,
    ink: 56,
    pal: 42,
    uiHidden: false,
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        saved = { ...saved, ...parsed };
      }
    }
  } catch {
    // ignore
  }

  let rng = makeRng(saved.seed);

  const settings = {
    get count() {
      return saved.count;
    },
    set count(v) {
      saved.count = Math.max(800, Math.min(12000, Math.floor(v)));
      persist();
    },
    get flow() {
      return saved.flow;
    },
    set flow(v) {
      saved.flow = Math.max(0, Math.min(100, v));
      persist();
    },
    get fade() {
      return saved.fade;
    },
    set fade(v) {
      saved.fade = Math.max(0, Math.min(100, v));
      persist();
    },
    get ink() {
      return saved.ink;
    },
    set ink(v) {
      saved.ink = Math.max(0, Math.min(100, v));
      persist();
    },
    get pal() {
      return saved.pal;
    },
    set pal(v) {
      saved.pal = Math.max(0, Math.min(100, v));
      persist();
    },
    get uiHidden() {
      return !!saved.uiHidden;
    },
    set uiHidden(v) {
      saved.uiHidden = !!v;
      persist();
    },
  };

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // ignore
    }
  }

  // Noise sheet for a subtle grain layer.
  const noise = document.createElement("canvas");
  const nctx = noise.getContext("2d", { alpha: true });
  noise.width = 256;
  noise.height = 256;
  let noisePattern = null;

  function regenNoise() {
    if (!nctx) return;
    const img = nctx.createImageData(noise.width, noise.height);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.floor(rng() * 255);
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = Math.floor(18 + rng() * 24);
    }
    nctx.putImageData(img, 0, 0);
    noisePattern = ctx.createPattern(noise, "repeat");
  }

  // Field is a decaying memory vector grid.
  const field = {
    cols: 0,
    rows: 0,
    cell: 0,
    vx: new Float32Array(0),
    vy: new Float32Array(0),
  };

  function fieldIndex(ix, iy) {
    return iy * field.cols + ix;
  }

  function resetField() {
    const cell = Math.max(10, Math.min(22, Math.floor(Math.min(W, H) / 48)));
    const cols = Math.max(24, Math.floor(W / cell));
    const rows = Math.max(24, Math.floor(H / cell));
    field.cols = cols;
    field.rows = rows;
    field.cell = cell;
    field.vx = new Float32Array(cols * rows);
    field.vy = new Float32Array(cols * rows);
  }

  function decayField(dt) {
    const k = Math.exp(-dt * 0.9);
    const vx = field.vx;
    const vy = field.vy;
    for (let i = 0; i < vx.length; i++) {
      vx[i] *= k;
      vy[i] *= k;
    }
  }

  function injectSwirl(x, y, strength) {
    const r = field.cell * 3.2;
    const r2 = r * r;
    const c0 = Math.floor(x / field.cell);
    const r0 = Math.floor(y / field.cell);
    const rad = Math.ceil(r / field.cell);

    for (let oy = -rad; oy <= rad; oy++) {
      const iy = r0 + oy;
      if (iy < 0 || iy >= field.rows) continue;
      for (let ox = -rad; ox <= rad; ox++) {
        const ix = c0 + ox;
        if (ix < 0 || ix >= field.cols) continue;
        const cx = (ix + 0.5) * field.cell;
        const cy = (iy + 0.5) * field.cell;
        const dx = cx - x;
        const dy = cy - y;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2 || d2 < 1e-6) continue;
        const t = 1 - d2 / r2;
        const fall = t * t;
        const inv = 1 / Math.sqrt(d2);
        const px = dx * inv;
        const py = dy * inv;
        const add = strength * fall;
        const i = fieldIndex(ix, iy);
        field.vx[i] += -py * add;
        field.vy[i] += px * add;
      }
    }
  }

  // A base flow that is always present, tied to the seed.
  const base = {
    k1: 0.0015 + rng() * 0.0025,
    k2: 0.0012 + rng() * 0.0028,
    k3: 0.001 + rng() * 0.0018,
    a: 0.8 + rng() * 1.4,
    b: 0.6 + rng() * 1.2,
    c: 0.7 + rng() * 1.4,
    phase1: rng() * Math.PI * 2,
    phase2: rng() * Math.PI * 2,
    phase3: rng() * Math.PI * 2,
  };

  function baseAngle(x, y, t) {
    const s1 = Math.sin(x * base.k1 + t * base.a + base.phase1);
    const c1 = Math.cos(y * base.k2 - t * base.b + base.phase2);
    const s2 = Math.sin((x + y) * base.k3 + t * base.c + base.phase3);
    return s1 * 1.35 + c1 * 1.05 + s2 * 0.85;
  }

  function sampleField(x, y, t) {
    // Bilinear sample of memory grid.
    const gx = x / field.cell;
    const gy = y / field.cell;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = gx - ix;
    const fy = gy - iy;

    const ix0 = Math.max(0, Math.min(field.cols - 1, ix));
    const iy0 = Math.max(0, Math.min(field.rows - 1, iy));
    const ix1 = Math.max(0, Math.min(field.cols - 1, ix + 1));
    const iy1 = Math.max(0, Math.min(field.rows - 1, iy + 1));

    const i00 = fieldIndex(ix0, iy0);
    const i10 = fieldIndex(ix1, iy0);
    const i01 = fieldIndex(ix0, iy1);
    const i11 = fieldIndex(ix1, iy1);

    const vx0 = lerp(field.vx[i00], field.vx[i10], fx);
    const vy0 = lerp(field.vy[i00], field.vy[i10], fx);
    const vx1 = lerp(field.vx[i01], field.vx[i11], fx);
    const vy1 = lerp(field.vy[i01], field.vy[i11], fx);

    let vx = lerp(vx0, vx1, fy);
    let vy = lerp(vy0, vy1, fy);

    // Add a gentle base curl-like flow.
    const ang = baseAngle(x, y, t);
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    vx += ca * 0.55 + Math.sin(y * 0.003 + t * 0.7) * 0.15;
    vy += sa * 0.55 + Math.cos(x * 0.003 - t * 0.6) * 0.15;

    return { vx, vy };
  }

  function palette(u) {
    // u in [0, 1], returns {r,g,b}
    const p = (settings.pal || 0) / 100;
    const t = (u + p * 0.65) % 1;
    const a = 0.52 + 0.18 * Math.sin(6.283 * (t + 0.03));
    const b = 0.56 + 0.18 * Math.sin(6.283 * (t + 0.37));
    const c = 0.6 + 0.18 * Math.sin(6.283 * (t + 0.71));
    const r = Math.floor(255 * clamp01(a));
    const g = Math.floor(255 * clamp01(b));
    const bl = Math.floor(255 * clamp01(c));
    return { r, g, b: bl };
  }

  class Grain {
    constructor() {
      this.x = rng() * W;
      this.y = rng() * H;
      this.vx = 0;
      this.vy = 0;
      this.h = rng();
      this.l = 0.15 + rng() * 0.85;
      this.px = this.x;
      this.py = this.y;
    }
    reseed(x, y) {
      this.x = x + (rng() - 0.5) * 12;
      this.y = y + (rng() - 0.5) * 12;
      this.vx = (rng() - 0.5) * 1.2;
      this.vy = (rng() - 0.5) * 1.2;
      this.h = rng();
      this.l = 0.35 + rng() * 0.65;
      this.px = this.x;
      this.py = this.y;
    }
  }

  /** @type {Grain[]} */
  let grains = [];

  function rebuildGrains() {
    const n = settings.count;
    grains = new Array(n);
    for (let i = 0; i < n; i++) grains[i] = new Grain();
  }

  function clearCanvas(hard) {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = hard ? "#070711" : "rgba(7, 7, 17, 0.92)";
    ctx.fillRect(0, 0, W, H);
  }

  function resetAll(hard = true) {
    rng = makeRng(saved.seed);
    base.k1 = 0.0015 + rng() * 0.0025;
    base.k2 = 0.0012 + rng() * 0.0028;
    base.k3 = 0.001 + rng() * 0.0018;
    base.a = 0.8 + rng() * 1.4;
    base.b = 0.6 + rng() * 1.2;
    base.c = 0.7 + rng() * 1.4;
    base.phase1 = rng() * Math.PI * 2;
    base.phase2 = rng() * Math.PI * 2;
    base.phase3 = rng() * Math.PI * 2;

    regenNoise();
    resetField();
    rebuildGrains();
    clearCanvas(hard);
  }

  function syncUi() {
    ctlCount.value = String(settings.count);
    ctlFlow.value = String(settings.flow);
    ctlFade.value = String(settings.fade);
    ctlInk.value = String(settings.ink);
    ctlPal.value = String(settings.pal);
    ui.classList.toggle("hidden", settings.uiHidden);
  }

  // Controls
  function readRange(el) {
    return Number(el.value || 0);
  }

  ctlCount.addEventListener("input", () => {
    settings.count = readRange(ctlCount);
    rebuildGrains();
  });
  ctlFlow.addEventListener("input", () => (settings.flow = readRange(ctlFlow)));
  ctlFade.addEventListener("input", () => (settings.fade = readRange(ctlFade)));
  ctlInk.addEventListener("input", () => (settings.ink = readRange(ctlInk)));
  ctlPal.addEventListener("input", () => (settings.pal = readRange(ctlPal)));

  btnReset.addEventListener("click", () => resetAll(true));
  btnRandom.addEventListener("click", () => {
    saved.seed = newSeedString();
    persist();
    resetAll(true);
    setStatus("New seed.");
  });

  // Pointer input
  const pointer = {
    down: false,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    vx: 0,
    vy: 0,
    energy: 0,
    last: performance.now(),
  };

  function setStatus(msg) {
    stat.textContent = msg;
  }

  function clampToCanvas(x, y) {
    return {
      x: Math.max(0, Math.min(W, x)),
      y: Math.max(0, Math.min(H, y)),
    };
  }

  function burstAt(x, y) {
    const c = Math.min(500, Math.max(140, Math.floor(settings.count * 0.06)));
    for (let i = 0; i < c; i++) {
      const g = grains[Math.floor(rng() * grains.length)];
      g.reseed(x, y);
    }
  }

  function onPointer(e) {
    const p = clampToCanvas(e.clientX, e.clientY);
    const now = performance.now();
    const dt = Math.max(0.001, (now - pointer.last) / 1000);
    pointer.vx = (p.x - pointer.x) / dt;
    pointer.vy = (p.y - pointer.y) / dt;
    pointer.px = pointer.x;
    pointer.py = pointer.y;
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.last = now;
    const sp = Math.hypot(pointer.vx, pointer.vy);
    pointer.energy = lerp(pointer.energy, Math.min(1, sp / 1800), 0.15);
    if (pointer.down) {
      const strength = lerp(0.4, 5.0, pointer.energy) * (field.cell / 16);
      injectSwirl(pointer.x, pointer.y, strength);
      burstAt(pointer.x, pointer.y);
    }
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointer.down = true;
    onPointer(e);
    burstAt(pointer.x, pointer.y);
    maybeStartAudio();
  });

  canvas.addEventListener("pointermove", onPointer);
  canvas.addEventListener("pointerup", () => {
    pointer.down = false;
  });
  canvas.addEventListener("pointercancel", () => {
    pointer.down = false;
  });

  // Keyboard
  let paused = false;
  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      paused = !paused;
      setStatus(paused ? "Paused." : "Running.");
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "h") {
      settings.uiHidden = !settings.uiHidden;
      syncUi();
    } else if (k === "r") {
      resetAll(true);
      setStatus("Reset.");
    } else if (k === "n") {
      saved.seed = newSeedString();
      persist();
      resetAll(true);
      setStatus("New seed.");
    } else if (k === "s") {
      toggleSound();
    }
  });

  // Audio (optional, starts only after gesture).
  /** @type {AudioContext | null} */
  let audioCtx = null;
  let soundEnabled = false;
  let nodes = null;

  function audioSupported() {
    return typeof window.AudioContext !== "undefined" || typeof window.webkitAudioContext !== "undefined";
  }

  function createAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ac = new AC();

    const master = ac.createGain();
    master.gain.value = 0;

    const filt = ac.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 1200;
    filt.Q.value = 0.9;

    const g1 = ac.createGain();
    const g2 = ac.createGain();
    const g3 = ac.createGain();
    g1.gain.value = 0.18;
    g2.gain.value = 0.12;
    g3.gain.value = 0.08;

    const o1 = ac.createOscillator();
    const o2 = ac.createOscillator();
    const o3 = ac.createOscillator();
    o1.type = "sine";
    o2.type = "triangle";
    o3.type = "sine";
    o1.frequency.value = 110;
    o2.frequency.value = 220;
    o3.frequency.value = 330;
    o2.detune.value = -7;
    o3.detune.value = 9;

    o1.connect(g1);
    o2.connect(g2);
    o3.connect(g3);
    g1.connect(filt);
    g2.connect(filt);
    g3.connect(filt);
    filt.connect(master);
    master.connect(ac.destination);

    o1.start();
    o2.start();
    o3.start();

    return { ac, master, filt, o1, o2, o3 };
  }

  function maybeStartAudio() {
    if (!audioSupported()) return;
    if (audioCtx) return;
    nodes = createAudio();
    if (!nodes) return;
    audioCtx = nodes.ac;
  }

  function toggleSound() {
    if (!audioSupported()) {
      setStatus("Sound is not supported here.");
      return;
    }
    maybeStartAudio();
    soundEnabled = !soundEnabled;
    btnSound.textContent = `Sound: ${soundEnabled ? "on" : "off"}`;
    btnSound.classList.toggle("ghost", !soundEnabled);
    setStatus(soundEnabled ? "Sound on." : "Sound off.");
    if (nodes && audioCtx) {
      const now = audioCtx.currentTime;
      nodes.master.gain.cancelScheduledValues(now);
      nodes.master.gain.setTargetAtTime(soundEnabled ? 0.08 : 0.0, now, 0.05);
    }
  }

  btnSound.addEventListener("click", toggleSound);
  if (!audioSupported()) {
    btnSound.textContent = "Sound: unavailable";
    btnSound.disabled = true;
  }

  // Main loop
  let t0 = performance.now();
  let t = 0;
  let fpsAcc = 0;
  let fpsN = 0;
  let fpsLast = performance.now();
  let noiseOffset = { x: 0, y: 0 };

  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0.001, (now - t0) / 1000));
    t0 = now;
    if (paused) return;

    t += dt;
    decayField(dt);

    // Fade layer
    const fadeU = settings.fade / 100;
    const fadeA = lerp(0.015, 0.22, smoothstep(0, 1, fadeU));
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = fadeA;
    ctx.fillStyle = "#070711";
    ctx.fillRect(0, 0, W, H);

    // Grain overlay
    ctx.globalAlpha = 0.09;
    noiseOffset.x = (noiseOffset.x + dt * 23) % noise.width;
    noiseOffset.y = (noiseOffset.y + dt * 17) % noise.height;
    if (noisePattern) {
      ctx.save();
      ctx.translate(-noiseOffset.x, -noiseOffset.y);
      ctx.fillStyle = noisePattern;
      ctx.fillRect(0, 0, W + noise.width, H + noise.height);
      ctx.restore();
    } else {
      ctx.drawImage(
        noise,
        -noiseOffset.x,
        -noiseOffset.y,
        W + noise.width,
        H + noise.height
      );
    }

    // Draw grains
    const flowU = settings.flow / 100;
    const inkU = settings.ink / 100;
    const speedScale = lerp(0.25, 2.15, smoothstep(0, 1, flowU));
    const inertia = lerp(0.78, 0.92, 1 - flowU);
    const lineAlpha = lerp(0.03, 0.24, smoothstep(0, 1, inkU));

    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 1.05;

    let avgSpeed = 0;
    const stepN = flowU > 0.55 ? 2 : 1;

    for (let s = 0; s < stepN; s++) {
      for (let i = 0; i < grains.length; i++) {
        const g = grains[i];
        g.px = g.x;
        g.py = g.y;

        const f = sampleField(g.x, g.y, t);
        g.vx = g.vx * inertia + f.vx * speedScale * 0.62;
        g.vy = g.vy * inertia + f.vy * speedScale * 0.62;

        g.x += g.vx * dt * 60;
        g.y += g.vy * dt * 60;

        if (g.x < 0) g.x += W;
        else if (g.x > W) g.x -= W;
        if (g.y < 0) g.y += H;
        else if (g.y > H) g.y -= H;

        const sp = Math.hypot(g.vx, g.vy);
        avgSpeed += sp;

        const u = (g.h + t * 0.02) % 1;
        const col = palette(u);
        const a = lineAlpha * lerp(0.35, 1, g.l);
        ctx.strokeStyle = `rgba(${col.r}, ${col.g}, ${col.b}, ${a})`;

        ctx.beginPath();
        ctx.moveTo(g.px, g.py);
        ctx.lineTo(g.x, g.y);
        ctx.stroke();
      }
    }

    avgSpeed /= Math.max(1, grains.length * stepN);

    // Audio modulation
    if (soundEnabled && nodes && audioCtx) {
      const u = clamp01(avgSpeed / 3.8);
      const n = audioCtx.currentTime;
      nodes.filt.frequency.setTargetAtTime(lerp(450, 2200, u), n, 0.06);
      nodes.master.gain.setTargetAtTime(lerp(0.015, 0.12, u), n, 0.08);
      nodes.o1.frequency.setTargetAtTime(lerp(70, 160, u), n, 0.08);
      nodes.o2.frequency.setTargetAtTime(lerp(140, 320, u), n, 0.08);
      nodes.o3.frequency.setTargetAtTime(lerp(210, 520, u), n, 0.08);
    }

    // FPS status (lightweight, updates twice a second)
    const fpsDt = now - fpsLast;
    fpsLast = now;
    fpsAcc += 1000 / Math.max(1, fpsDt);
    fpsN++;
    if (now - fpsLastPrint > 500) {
      const fps = Math.round(fpsAcc / Math.max(1, fpsN));
      fpsAcc = 0;
      fpsN = 0;
      const hint = pointer.down ? "stirring" : "idle";
      stat.textContent = `${grains.length} grains, ${fps} fps, ${hint}.`;
      fpsLastPrint = now;
    }
  }

  let fpsLastPrint = performance.now();

  function start() {
    resize();
    resetAll(true);
    syncUi();
    setStatus("Ready.");
    requestAnimationFrame(tick);
  }

  window.addEventListener("resize", () => {
    const wasW = W;
    const wasH = H;
    resize();
    if (Math.abs(W - wasW) + Math.abs(H - wasH) > 0) {
      resetField();
      clearCanvas(false);
    }
  });

  // Initial UI state
  btnSound.textContent = `Sound: ${soundEnabled ? "on" : "off"}`;
  btnSound.classList.toggle("ghost", !soundEnabled);

  start();
})();
