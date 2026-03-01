(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
  const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));

  const newBtn = /** @type {HTMLButtonElement} */ ($("#newBtn"));
  const pauseBtn = /** @type {HTMLButtonElement} */ ($("#pauseBtn"));
  const soundBtn = /** @type {HTMLButtonElement} */ ($("#soundBtn"));
  const densityEl = /** @type {HTMLInputElement} */ ($("#density"));
  const windEl = /** @type {HTMLInputElement} */ ($("#wind"));
  const fadeEl = /** @type {HTMLInputElement} */ ($("#fade"));
  const toastEl = /** @type {HTMLDivElement} */ ($("#toast"));

  const SETTINGS_KEY = "nwg-1ka:settings:v1";

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * (3 - 2 * t);
  const fract = (x) => x - Math.floor(x);
  const now = () => performance.now();

  function toast(msg, ms = 1400) {
    toastEl.textContent = msg;
    toastEl.classList.add("toast--show");
    window.clearTimeout(toast._t);
    toast._t = window.setTimeout(() => toastEl.classList.remove("toast--show"), ms);
  }
  toast._t = 0;

  class RNG {
    constructor(seed) {
      this._x = (seed >>> 0) || 0x12345678;
    }
    next() {
      let x = this._x;
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      this._x = x >>> 0;
      return (this._x >>> 0) / 4294967296;
    }
    range(a, b) {
      return a + (b - a) * this.next();
    }
    int(a, b) {
      return (a + Math.floor(this.next() * (b - a + 1))) | 0;
    }
  }

  function readSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return null;
      const v = JSON.parse(raw);
      if (!v || typeof v !== "object") return null;
      return v;
    } catch {
      return null;
    }
  }

  function writeSettings(v) {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(v));
    } catch {
      // ignore
    }
  }

  function fitCanvas() {
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
    }
  }

  function background() {
    ctx.fillStyle = "#070a12";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function seededHash(ix, iy, iz, seed) {
    const x = (ix | 0) * 374761393;
    const y = (iy | 0) * 668265263;
    const z = (iz | 0) * 2147483647;
    let h = (x ^ y ^ z ^ seed) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
  }

  function valueNoise(x, y, t, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(t);
    const xf = x - xi;
    const yf = y - yi;
    const zf = t - zi;

    const u = smooth(xf);
    const v = smooth(yf);
    const w = smooth(zf);

    const n000 = seededHash(xi, yi, zi, seed);
    const n100 = seededHash(xi + 1, yi, zi, seed);
    const n010 = seededHash(xi, yi + 1, zi, seed);
    const n110 = seededHash(xi + 1, yi + 1, zi, seed);

    const n001 = seededHash(xi, yi, zi + 1, seed);
    const n101 = seededHash(xi + 1, yi, zi + 1, seed);
    const n011 = seededHash(xi, yi + 1, zi + 1, seed);
    const n111 = seededHash(xi + 1, yi + 1, zi + 1, seed);

    const x00 = lerp(n000, n100, u);
    const x10 = lerp(n010, n110, u);
    const x01 = lerp(n001, n101, u);
    const x11 = lerp(n011, n111, u);

    const y0 = lerp(x00, x10, v);
    const y1 = lerp(x01, x11, v);
    return lerp(y0, y1, w);
  }

  function fbm(x, y, t, seed) {
    let sum = 0;
    let amp = 0.55;
    let freq = 1;
    for (let i = 0; i < 4; i++) {
      sum += amp * valueNoise(x * freq, y * freq, t * 0.9, seed + i * 1013);
      freq *= 2.0;
      amp *= 0.5;
    }
    return sum;
  }

  function curlField(x, y, t, seed) {
    const e = 0.0022;
    const p1 = fbm(x, y + e, t, seed);
    const p2 = fbm(x, y - e, t, seed);
    const p3 = fbm(x + e, y, t, seed);
    const p4 = fbm(x - e, y, t, seed);
    const dPdy = (p1 - p2) / (2 * e);
    const dPdx = (p3 - p4) / (2 * e);
    return { vx: dPdy, vy: -dPdx };
  }

  function hsla(h, s, l, a) {
    h = ((h % 360) + 360) % 360;
    return `hsla(${h} ${s}% ${l}% / ${a})`;
  }

  function pickPalette(rng) {
    const base = rng.range(190, 260);
    const drift = rng.range(-25, 25);
    return {
      a: base,
      b: base + 65 + drift,
      c: base + 140 + drift * 0.3,
      d: base + 215,
    };
  }

  /** @typedef {{x:number,y:number,vx:number,vy:number,h:number,w:number,life:number}} Thread */

  let W = 1;
  let H = 1;
  let running = true;
  let seed = 1337;
  let rng = new RNG(seed);
  let palette = pickPalette(rng);
  /** @type {Thread[]} */
  let threads = [];
  let targetCount = 900;
  let wind = 70;
  let fade = 34;
  let time0 = now();
  let lastT = now();
  let pointer = { x: 0, y: 0, down: false, moved: false, lastAdd: 0 };

  function loadDefaults() {
    const saved = readSettings();
    if (saved) {
      targetCount = clamp(Number(saved.density ?? targetCount) | 0, 50, 3000);
      wind = clamp(Number(saved.wind ?? wind) | 0, 0, 150);
      fade = clamp(Number(saved.fade ?? fade) | 0, 0, 100);
    }
    densityEl.value = String(targetCount);
    windEl.value = String(wind);
    fadeEl.value = String(fade);
  }

  function saveDefaults() {
    writeSettings({ density: targetCount, wind, fade });
  }

  function reset(kind = "new") {
    seed = (Math.floor(Math.random() * 1e9) ^ (seed * 2654435761)) >>> 0;
    rng = new RNG(seed);
    palette = pickPalette(rng);
    threads = [];
    ensureThreads(true);
    background();
    if (kind === "new") toast("New field.");
  }

  function spawnThread(x, y, burst = false) {
    const huePick = (() => {
      const r = rng.next();
      if (r < 0.32) return palette.a;
      if (r < 0.64) return palette.b;
      if (r < 0.86) return palette.c;
      return palette.d;
    })();
    const h = huePick + rng.range(-14, 14);
    const w = burst ? rng.range(0.9, 1.6) : rng.range(0.7, 1.3);
    return {
      x,
      y,
      vx: rng.range(-0.1, 0.1),
      vy: rng.range(-0.1, 0.1),
      h,
      w,
      life: rng.range(0.2, 1.0),
    };
  }

  function ensureThreads(force = false) {
    const want = clamp(targetCount | 0, 50, 3000);
    if (force) threads.length = 0;
    if (threads.length > want) threads.length = want;
    while (threads.length < want) {
      threads.push(spawnThread(rng.range(0, W), rng.range(0, H), false));
    }
  }

  function bloom(x, y, strength = 1) {
    const n = clamp(Math.floor(18 * strength + rng.range(0, 10)), 8, 60);
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(0, 26) * Math.sqrt(rng.next());
      threads.push(spawnThread(x + Math.cos(a) * r, y + Math.sin(a) * r, true));
    }
    if (threads.length > targetCount * 1.4) threads.length = Math.floor(targetCount * 1.2);
  }

  function step(dt) {
    const t = (now() - time0) * 0.00006;

    const fadeAlpha = lerp(0.0, 0.14, clamp(fade / 100, 0, 1));
    if (fadeAlpha > 0) {
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = `rgba(7,10,18,${fadeAlpha})`;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.globalCompositeOperation = "lighter";

    const windK = wind / 100;
    const damp = 0.86;
    const speed = 0.92;

    let activity = 0;

    ctx.beginPath();
    for (let i = 0; i < threads.length; i++) {
      const p = threads[i];
      const px = p.x;
      const py = p.y;

      const nx = (px / Math.max(1, W)) * 2.4;
      const ny = (py / Math.max(1, H)) * 2.4;
      const f = curlField(nx + 0.13, ny - 0.07, t, seed);

      p.vx = p.vx * damp + f.vx * windK * 0.65;
      p.vy = p.vy * damp + f.vy * windK * 0.65;

      const vx = p.vx * speed;
      const vy = p.vy * speed;

      p.x += vx;
      p.y += vy;

      if (p.x < -10) p.x = W + 10;
      if (p.x > W + 10) p.x = -10;
      if (p.y < -10) p.y = H + 10;
      if (p.y > H + 10) p.y = -10;

      const vmag = Math.hypot(vx, vy);
      activity += vmag;

      if (!Number.isFinite(p.x + p.y)) {
        threads[i] = spawnThread(rng.range(0, W), rng.range(0, H), false);
        continue;
      }

      ctx.moveTo(px, py);
      ctx.lineTo(p.x, p.y);

      p.life -= 0.00035 * dt;
      if (p.life <= 0) {
        threads[i] = spawnThread(rng.range(0, W), rng.range(0, H), false);
      }
    }

    const avg = threads.length ? activity / threads.length : 0;
    const a = clamp(avg * 1.8, 0.02, 0.38);
    const hue = palette.a + (Math.sin(t * 6.2) * 8 + Math.cos(t * 4.1) * 5);
    ctx.strokeStyle = hsla(hue, 82, 65, a);
    ctx.lineWidth = 1.0;
    ctx.stroke();

    audio && audio.setActivity(avg);
  }

  function tick() {
    if (!running) return;
    const t = now();
    const dt = clamp(t - lastT, 0, 40);
    lastT = t;

    ensureThreads(false);
    step(dt);
    requestAnimationFrame(tick);
  }

  function setPause(paused) {
    running = !paused;
    pauseBtn.setAttribute("aria-pressed", paused ? "true" : "false");
    pauseBtn.textContent = paused ? "Resume" : "Pause";
    if (!paused) {
      lastT = now();
      requestAnimationFrame(tick);
    }
  }

  function syncSize() {
    fitCanvas();
    W = canvas.width;
    H = canvas.height;
  }

  function onPointerDown(ev) {
    const r = canvas.getBoundingClientRect();
    pointer.down = true;
    pointer.moved = false;
    pointer.x = ((ev.clientX - r.left) / r.width) * W;
    pointer.y = ((ev.clientY - r.top) / r.height) * H;
    pointer.lastAdd = now();
    bloom(pointer.x, pointer.y, 1.2);
    if (audio && audio.enabled) audio.nudge(1);
  }

  function onPointerMove(ev) {
    if (!pointer.down) return;
    const r = canvas.getBoundingClientRect();
    const x = ((ev.clientX - r.left) / r.width) * W;
    const y = ((ev.clientY - r.top) / r.height) * H;
    const d = Math.hypot(x - pointer.x, y - pointer.y);
    pointer.moved = pointer.moved || d > 4;
    pointer.x = x;
    pointer.y = y;

    const t = now();
    if (t - pointer.lastAdd > 50) {
      const k = clamp(d / 18, 0.5, 2.2);
      bloom(x, y, k);
      pointer.lastAdd = t;
      if (audio && audio.enabled) audio.nudge(k * 0.35);
    }
  }

  function onPointerUp() {
    pointer.down = false;
  }

  function onDoubleClick(ev) {
    ev.preventDefault();
    threads = [];
    ensureThreads(true);
    background();
    toast("Cleared.");
    if (audio && audio.enabled) audio.nudge(0.6);
  }

  densityEl.addEventListener("input", () => {
    targetCount = clamp(Number(densityEl.value) | 0, 50, 3000);
    saveDefaults();
  });
  windEl.addEventListener("input", () => {
    wind = clamp(Number(windEl.value) | 0, 0, 150);
    saveDefaults();
  });
  fadeEl.addEventListener("input", () => {
    fade = clamp(Number(fadeEl.value) | 0, 0, 100);
    saveDefaults();
  });

  newBtn.addEventListener("click", () => reset("new"));
  pauseBtn.addEventListener("click", () => setPause(running));

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    onPointerDown(ev);
  });
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("dblclick", onDoubleClick);

  window.addEventListener("resize", () => {
    const prev = { w: W, h: H };
    syncSize();
    if (prev.w && prev.h && (prev.w !== W || prev.h !== H)) {
      background();
    }
  });

  class AudioGarden {
    constructor() {
      this.enabled = false;
      this._activity = 0;
      this._boost = 0;

      /** @type {AudioContext | null} */
      this.ctx = null;
      this.master = null;
      this.lpf = null;
      this.oscA = null;
      this.oscB = null;
      this.noise = null;
      this.noiseGain = null;
    }

    async enable() {
      if (this.enabled) return true;
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) throw new Error("no-audio");
        this.ctx = new Ctx();

        const master = this.ctx.createGain();
        master.gain.value = 0.0;
        master.connect(this.ctx.destination);

        const lpf = this.ctx.createBiquadFilter();
        lpf.type = "lowpass";
        lpf.frequency.value = 900;
        lpf.Q.value = 0.9;
        lpf.connect(master);

        const oscA = this.ctx.createOscillator();
        oscA.type = "sine";
        oscA.frequency.value = 58;
        const gA = this.ctx.createGain();
        gA.gain.value = 0.05;
        oscA.connect(gA).connect(lpf);

        const oscB = this.ctx.createOscillator();
        oscB.type = "triangle";
        oscB.frequency.value = 87;
        const gB = this.ctx.createGain();
        gB.gain.value = 0.028;
        oscB.connect(gB).connect(lpf);

        const noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < data.length; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.02 * white) / 1.02;
          data[i] = last * 0.8;
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = noiseBuf;
        noise.loop = true;
        const noiseGain = this.ctx.createGain();
        noiseGain.gain.value = 0.0;
        noise.connect(noiseGain).connect(lpf);

        oscA.start();
        oscB.start();
        noise.start();

        this.master = master;
        this.lpf = lpf;
        this.oscA = oscA;
        this.oscB = oscB;
        this.noise = noise;
        this.noiseGain = noiseGain;

        this.enabled = true;
        this._update();
        return true;
      } catch {
        this.enabled = false;
        this.ctx = null;
        toast("Sound is not available here.");
        return false;
      }
    }

    disable() {
      if (!this.enabled) return;
      this.enabled = false;
      try {
        if (this.master) this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
      } catch {
        // ignore
      }
      const ctx = this.ctx;
      this.ctx = null;
      setTimeout(() => {
        try {
          if (ctx) ctx.close();
        } catch {
          // ignore
        }
      }, 80);
    }

    setActivity(v) {
      this._activity = v;
    }

    nudge(k) {
      this._boost = clamp(this._boost + k, 0, 1.2);
    }

    _update() {
      if (!this.enabled || !this.ctx) return;
      const t = (now() - time0) * 0.001;
      const act = clamp(this._activity * 3.2, 0, 1);
      this._boost *= 0.92;
      const b = clamp(this._boost, 0, 1);

      const base = 52 + 18 * Math.sin(t * 0.11);
      const wob = 1 + 0.015 * Math.sin(t * 0.8) + 0.011 * Math.cos(t * 0.62);
      try {
        this.oscA.frequency.setTargetAtTime(base * wob, this.ctx.currentTime, 0.05);
        this.oscB.frequency.setTargetAtTime((base * 1.48 + 6) * (1 + 0.02 * b), this.ctx.currentTime, 0.05);

        const gain = clamp(0.05 + act * 0.25 + b * 0.35, 0, 0.32);
        this.master.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.08);
        this.lpf.frequency.setTargetAtTime(520 + act * 1400 + b * 900, this.ctx.currentTime, 0.12);
        this.noiseGain.gain.setTargetAtTime(0.015 + act * 0.03 + b * 0.05, this.ctx.currentTime, 0.1);
      } catch {
        // ignore
      }

      requestAnimationFrame(() => this._update());
    }
  }

  /** @type {AudioGarden | null} */
  let audio = null;

  async function toggleSound() {
    if (!audio) audio = new AudioGarden();
    const pressed = soundBtn.getAttribute("aria-pressed") === "true";
    if (!pressed) {
      const ok = await audio.enable();
      if (ok) {
        soundBtn.setAttribute("aria-pressed", "true");
        toast("Sound on.");
      } else {
        soundBtn.setAttribute("aria-pressed", "false");
      }
    } else {
      audio.disable();
      soundBtn.setAttribute("aria-pressed", "false");
      toast("Sound off.");
    }
  }

  soundBtn.addEventListener("click", () => {
    toggleSound();
  });

  (function init() {
    loadDefaults();
    syncSize();
    background();
    reset("silent");
    requestAnimationFrame(tick);
    toast("Drag to draw wind.");
  })();
})();
