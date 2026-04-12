(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const $ = (id) => document.getElementById(id);
  const elSeed = $("seed");
  const elCount = $("count");
  const toast = $("toast");
  const btnNew = $("newSeed");
  const btnReset = $("reset");
  const btnSound = $("sound");
  const btnLowPower = $("lowPower");
  const btnCopySeed = $("copySeed");

  const LS_KEY = "a7n-rpo:signal-garden:v1";

  /** @type {{seed:string,sound:boolean,lowPower:boolean}} */
  let settings = { seed: "", sound: false, lowPower: false };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function nowMs() {
    return performance.now();
  }

  function showToast(msg) {
    toast.textContent = msg;
    toast.dataset.show = "true";
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => {
      toast.dataset.show = "false";
    }, 1400);
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") settings = { ...settings, ...parsed };
    } catch {
      // ignore
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }

  function parseSeedFromHash() {
    const h = (location.hash || "").replace(/^#/, "").trim();
    if (!h) return "";
    const m = h.match(/seed=([a-z0-9_-]{4,32})/i);
    if (m) return m[1];
    if (/^[a-z0-9_-]{4,32}$/i.test(h)) return h;
    return "";
  }

  function setHashSeed(seed) {
    const next = `seed=${seed}`;
    if (location.hash.replace(/^#/, "") === next) return;
    history.replaceState(null, "", `#${next}`);
  }

  function randomSeed() {
    const alphabet = "23456789abcdefghjkmnpqrstuvwxyz";
    let s = "";
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i++) s += alphabet[bytes[i] % alphabet.length];
    return s;
  }

  function hash32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function makeRng(seedStr) {
    let x = hash32(seedStr) || 1;
    return () => {
      // xorshift32
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      x >>>= 0;
      return x / 4294967296;
    };
  }

  function smoothstep(t) {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function valueNoise2D(x, y, seed) {
    // Fast, cheap noise. Good enough for a flow field.
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;

    const r = (a, b) => {
      const n = (a * 374761393 + b * 668265263 + seed * 1442695041) >>> 0;
      let t = n;
      t ^= t >>> 13;
      t = Math.imul(t, 1274126177);
      t ^= t >>> 16;
      return (t >>> 0) / 4294967296;
    };

    const v00 = r(xi, yi);
    const v10 = r(xi + 1, yi);
    const v01 = r(xi, yi + 1);
    const v11 = r(xi + 1, yi + 1);

    const u = smoothstep(xf);
    const v = smoothstep(yf);
    const a = lerp(v00, v10, u);
    const b = lerp(v01, v11, u);
    return lerp(a, b, v);
  }

  function flowAt(x, y, t, seedNum) {
    const s = 0.0026;
    const nx = x * s + Math.cos(t * 0.00023) * 0.9;
    const ny = y * s + Math.sin(t * 0.00019) * 0.9;
    const n = valueNoise2D(nx * 6.0, ny * 6.0, seedNum);
    const ang = n * Math.PI * 2;
    return { x: Math.cos(ang), y: Math.sin(ang) };
  }

  class AudioBells {
    constructor() {
      /** @type {AudioContext | null} */
      this.ctx = null;
      this.master = null;
    }

    ensure() {
      if (this.ctx) return true;
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        const g = this.ctx.createGain();
        g.gain.value = 0.12;
        g.connect(this.ctx.destination);
        this.master = g;
        return true;
      } catch {
        return false;
      }
    }

    async resume() {
      if (!this.ctx) return;
      if (this.ctx.state === "suspended") {
        try {
          await this.ctx.resume();
        } catch {
          // ignore
        }
      }
    }

    ping(freq, durationMs, colorBias) {
      if (!this.ctx || !this.master) return;
      const t0 = this.ctx.currentTime;
      const dur = durationMs / 1000;

      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const g = this.ctx.createGain();

      const detune = (colorBias - 0.5) * 14;
      o1.type = "sine";
      o2.type = "triangle";
      o1.frequency.value = freq;
      o2.frequency.value = freq * 2;
      o2.detune.value = detune;

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.7, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      const f = this.ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.setValueAtTime(1800 + colorBias * 1400, t0);
      f.Q.value = 0.8;

      o1.connect(f);
      o2.connect(f);
      f.connect(g);
      g.connect(this.master);

      o1.start(t0);
      o2.start(t0);
      o1.stop(t0 + dur + 0.02);
      o2.stop(t0 + dur + 0.02);
    }
  }

  class Plant {
    constructor(x, y, hue, rng, settings) {
      this.x0 = x;
      this.y0 = y;
      this.hue = hue;
      this.rng = rng;
      this.points = [{ x, y, w: 1 }];
      this.maxPoints = settings.lowPower ? 70 : 130;
      this.step = settings.lowPower ? 3.2 : 2.6;
      this.wiggle = 0.65 + rng() * 0.55;
      this.life = 0;
      this.dead = false;
      this.energy = 0.7 + rng() * 0.6;
    }

    update(t, seedNum, wind) {
      if (this.dead) return;

      const iters = settings.lowPower ? 1 : 2;
      for (let k = 0; k < iters; k++) {
        const last = this.points[this.points.length - 1];
        const f = flowAt(last.x, last.y, t + this.life * 16, seedNum);
        const jx = (this.rng() - 0.5) * this.wiggle;
        const jy = (this.rng() - 0.5) * this.wiggle;

        const dx = f.x * 0.85 + wind.x * 0.75 + jx;
        const dy = f.y * 0.85 + wind.y * 0.75 + jy;
        const inv = 1 / Math.max(1e-6, Math.hypot(dx, dy));

        const nx = last.x + dx * inv * this.step * this.energy;
        const ny = last.y + dy * inv * this.step * this.energy;

        const age = this.points.length / this.maxPoints;
        const w = lerp(2.4, 0.55, smoothstep(age));
        this.points.push({ x: nx, y: ny, w });

        this.life++;
        if (this.points.length >= this.maxPoints) {
          this.dead = true;
          break;
        }
      }
    }

    draw(ctx, t) {
      const pts = this.points;
      if (pts.length < 2) return;

      const glow = 0.28 + Math.sin((t + this.hue) * 0.0012) * 0.06;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      const core = `hsla(${this.hue}, 88%, 70%, ${0.72})`;
      const halo = `hsla(${this.hue}, 90%, 62%, ${glow})`;

      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);

      ctx.strokeStyle = halo;
      ctx.lineWidth = pts[0].w * 3.2;
      ctx.stroke();

      ctx.strokeStyle = core;
      ctx.lineWidth = pts[0].w * 1.5;
      ctx.stroke();

      // Leaves
      const leafEvery = settings.lowPower ? 18 : 12;
      ctx.fillStyle = `hsla(${(this.hue + 16) % 360}, 90%, 70%, 0.36)`;
      for (let i = leafEvery; i < pts.length; i += leafEvery) {
        const a = pts[i - 1];
        const b = pts[i];
        const vx = b.x - a.x;
        const vy = b.y - a.y;
        const inv = 1 / Math.max(1e-6, Math.hypot(vx, vy));
        const px = -vy * inv;
        const py = vx * inv;
        const s = 2.5 + (i / pts.length) * 5.5;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x + px * s, b.y + py * s);
        ctx.lineTo(b.x - px * s * 0.75, b.y - py * s * 0.75);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  const audio = new AudioBells();

  let w = 0;
  let h = 0;
  let dpr = 1;
  let seedNum = 1;
  let rng = makeRng("seed");
  /** @type {Plant[]} */
  let plants = [];

  let paused = false;
  let wind = { x: 0, y: 0 };
  let windTarget = { x: 0, y: 0 };
  let lastTypeAt = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    const targetDpr = settings.lowPower ? 1 : Math.min(2, window.devicePixelRatio || 1);
    dpr = targetDpr;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function clear() {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#07080d";
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  function setSeed(seedStr) {
    settings.seed = seedStr;
    seedNum = hash32(seedStr);
    rng = makeRng(seedStr);
    plants = [];
    wind = { x: 0, y: 0 };
    windTarget = { x: 0, y: 0 };
    lastTypeAt = 0;
    elSeed.textContent = seedStr;
    setHashSeed(seedStr);
    saveSettings();
    clear();
    showToast("New seed.");
  }

  function setSound(on) {
    settings.sound = on;
    btnSound.textContent = `Sound: ${on ? "on" : "off"}`;
    saveSettings();
  }

  function setLowPower(on) {
    settings.lowPower = on;
    btnLowPower.textContent = `Low power: ${on ? "on" : "off"}`;
    saveSettings();
    resize();
  }

  function plantAt(x, y) {
    const limit = settings.lowPower ? 90 : 170;
    if (plants.length >= limit) plants.shift();
    const hue = Math.floor(rng() * 360);
    const p = new Plant(x, y, hue, rng, settings);
    plants.push(p);
    elCount.textContent = String(plants.length);

    if (settings.sound && audio.ensure()) {
      audio.resume();
      const base = 160 + hue * 2.2;
      const freq = clamp(base, 140, 980);
      audio.ping(freq, settings.lowPower ? 160 : 220, hue / 360);
    }
  }

  let planting = false;
  let lastPlantAt = 0;
  let lastPointer = { x: 0, y: 0 };

  function pointerPos(evt) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clamp(evt.clientX - rect.left, 0, rect.width),
      y: clamp(evt.clientY - rect.top, 0, rect.height),
    };
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    planting = true;
    const p = pointerPos(e);
    lastPointer = p;
    plantAt(p.x, p.y);
    lastPlantAt = nowMs();
  });

  canvas.addEventListener("pointermove", (e) => {
    const p = pointerPos(e);
    lastPointer = p;
    if (!planting) return;
    const t = nowMs();
    const every = settings.lowPower ? 42 : 26;
    if (t - lastPlantAt < every) return;
    lastPlantAt = t;
    plantAt(p.x, p.y);
  });

  canvas.addEventListener("pointerup", () => {
    planting = false;
  });
  canvas.addEventListener("pointercancel", () => {
    planting = false;
  });
  canvas.addEventListener("pointerleave", () => {
    planting = false;
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      paused = !paused;
      showToast(paused ? "Paused." : "Running.");
      return;
    }
    if (e.key && e.key.length === 1) {
      const c = e.key.toLowerCase().charCodeAt(0);
      const a = (c % 26) / 26;
      const ang = a * Math.PI * 2;
      const mag = 0.28 + (c % 7) * 0.02;
      windTarget.x = Math.cos(ang) * mag;
      windTarget.y = Math.sin(ang) * mag;
      lastTypeAt = nowMs();
    }
  });

  btnNew.addEventListener("click", () => {
    setSeed(randomSeed());
  });
  btnReset.addEventListener("click", () => {
    plants = [];
    elCount.textContent = "0";
    clear();
    showToast("Cleared.");
  });
  btnSound.addEventListener("click", async () => {
    const next = !settings.sound;
    setSound(next);
    if (next) {
      const ok = audio.ensure();
      if (!ok) {
        setSound(false);
        showToast("Sound not available.");
        return;
      }
      await audio.resume();
      showToast("Sound on.");
    } else {
      showToast("Sound off.");
    }
  });
  btnLowPower.addEventListener("click", () => {
    setLowPower(!settings.lowPower);
    showToast(settings.lowPower ? "Low power on." : "Low power off.");
  });
  btnCopySeed.addEventListener("click", async () => {
    const s = settings.seed || "";
    if (!s) return;
    try {
      await navigator.clipboard.writeText(s);
      showToast("Seed copied.");
    } catch {
      showToast("Copy failed.");
    }
  });

  function drawBackground(t) {
    const fade = settings.lowPower ? 0.11 : 0.065;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(7, 8, 13, ${fade})`;
    ctx.fillRect(0, 0, w, h);

    const g = ctx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.1,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.72,
    );
    g.addColorStop(0, "rgba(40, 50, 90, 0.08)");
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle scan shimmer
    const s = (Math.sin(t * 0.0007) + 1) * 0.5;
    ctx.fillStyle = `rgba(255,255,255,${0.012 + s * 0.01})`;
    ctx.fillRect(0, h * (0.15 + s * 0.7), w, 1);
  }

  function tick(t) {
    if (!paused) {
      const dt = 0.08;
      wind.x = lerp(wind.x, windTarget.x, dt);
      wind.y = lerp(wind.y, windTarget.y, dt);

      if (nowMs() - lastTypeAt > 1800) {
        windTarget.x *= 0.92;
        windTarget.y *= 0.92;
      }

      drawBackground(t);
      ctx.globalCompositeOperation = "lighter";
      for (const p of plants) {
        p.update(t, seedNum, wind);
        p.draw(ctx, t);
      }

      if (!settings.lowPower) {
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "rgba(255,255,255,0.04)";
        ctx.beginPath();
        ctx.arc(lastPointer.x, lastPointer.y, planting ? 9 : 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    requestAnimationFrame(tick);
  }

  function boot() {
    loadSettings();
    setSound(!!settings.sound);
    setLowPower(!!settings.lowPower);

    const hashSeed = parseSeedFromHash();
    const seedStr = hashSeed || settings.seed || randomSeed();
    settings.seed = seedStr;
    elSeed.textContent = seedStr;
    setHashSeed(seedStr);
    seedNum = hash32(seedStr);
    rng = makeRng(seedStr);

    resize();
    clear();
    elCount.textContent = "0";

    window.addEventListener("resize", resize, { passive: true });
    requestAnimationFrame(tick);

    showToast("Ready.");
  }

  boot();
})();
