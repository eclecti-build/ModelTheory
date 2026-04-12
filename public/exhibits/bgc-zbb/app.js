(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
  const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
  const soundBtn = /** @type {HTMLButtonElement} */ ($("#soundBtn"));
  const resetBtn = /** @type {HTMLButtonElement} */ ($("#resetBtn"));
  const seedBtn = /** @type {HTMLButtonElement} */ ($("#seedBtn"));
  const statusEl = $("#status");
  const hintEl = $("#hint");

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: false });

  const trail = document.createElement("canvas");
  /** @type {CanvasRenderingContext2D} */
  const tctx = trail.getContext("2d", { alpha: true });

  const stars = document.createElement("canvas");
  /** @type {CanvasRenderingContext2D} */
  const sctx = stars.getContext("2d", { alpha: true });

  const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2i(x, y) {
    let h = x * 374761393 + y * 668265263;
    h = (h ^ (h >>> 13)) * 1274126177;
    return (h ^ (h >>> 16)) >>> 0;
  }

  function smoothstep(t) {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  }

  function valueNoise2D(x, y, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;

    const a = (hash2i(xi + seed, yi + seed) & 1023) / 1023;
    const b = (hash2i(xi + 1 + seed, yi + seed) & 1023) / 1023;
    const c = (hash2i(xi + seed, yi + 1 + seed) & 1023) / 1023;
    const d = (hash2i(xi + 1 + seed, yi + 1 + seed) & 1023) / 1023;

    const u = smoothstep(xf);
    const v = smoothstep(yf);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }

  function fbm(x, y, seed) {
    let f = 0;
    let a = 0.5;
    let s = 0;
    for (let i = 0; i < 4; i++) {
      f += a * valueNoise2D(x, y, seed + i * 19);
      s += a;
      a *= 0.5;
      x *= 2.02;
      y *= 2.02;
    }
    return f / s;
  }

  function field(x, y, time, seed) {
    const k = 0.0022;
    const nx = x * k;
    const ny = y * k;

    const w = fbm(nx + 1.3, ny - 2.1, seed);
    const w2 = fbm(nx - 2.7, ny + 0.6, seed + 71);
    const ang =
      Math.sin((nx + time * 0.18) * 2.6 + w * 5.2) * 1.6 +
      Math.cos((ny - time * 0.15) * 2.2 + w2 * 4.6) * 1.2 +
      (w - 0.5) * 2.8;

    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const mag = 0.9 + (w2 - 0.5) * 0.55;
    return { dx: dx * mag, dy: dy * mag, w, w2 };
  }

  class Synth {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.enabled = false;
      this.lastNoteAt = 0;
    }

    ensure() {
      if (this.ctx) return true;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.42;
      this.master.connect(this.ctx.destination);
      return true;
    }

    setEnabled(on) {
      this.enabled = on;
      if (!on) return;
      if (!this.ensure()) return;
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    }

    tickWake() {
      if (!this.enabled) return;
      if (!this.ensure()) return;
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    }

    pluck(freq, pan = 0, bright = 0.5) {
      if (!this.enabled || !this.ctx || !this.master) return;
      const now = this.ctx.currentTime;
      if (now - this.lastNoteAt < 0.03) return;
      this.lastNoteAt = now;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filt = this.ctx.createBiquadFilter();
      const p = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;

      osc.type = bright > 0.6 ? "triangle" : "sine";
      osc.frequency.value = freq;

      filt.type = "lowpass";
      filt.frequency.value = 900 + bright * 2200;
      filt.Q.value = 0.55 + bright * 0.6;

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

      if (p) {
        p.pan.value = clamp(pan, -1, 1);
        osc.connect(filt);
        filt.connect(gain);
        gain.connect(p);
        p.connect(this.master);
      } else {
        osc.connect(filt);
        filt.connect(gain);
        gain.connect(this.master);
      }

      osc.start(now);
      osc.stop(now + 0.6);
    }
  }

  class Stem {
    constructor(x, y, rng, tint, ageBias = 0) {
      this.x = x;
      this.y = y;
      const a = (rng() * 2 - 1) * Math.PI;
      const sp = 0.4 + rng() * 1.2;
      this.vx = Math.cos(a) * sp;
      this.vy = Math.sin(a) * sp;
      this.hue = tint;
      this.width = 0.55 + rng() * 1.65;
      this.life = 210 + Math.floor(rng() * 380) + ageBias;
      this.energy = 0.7 + rng() * 0.7;
      this.lastX = x;
      this.lastY = y;
      this.step = 0;
    }

    update(dt, time, seed, bounds) {
      const f = field(this.x, this.y, time, seed);
      const drift = 22.0 * dt * this.energy;
      this.vx += f.dx * drift;
      this.vy += f.dy * drift;

      const damp = Math.pow(0.12, dt);
      this.vx *= damp;
      this.vy *= damp;

      const sp = Math.hypot(this.vx, this.vy);
      const cap = 1800 * dt;
      if (sp > cap && sp > 0) {
        const s = cap / sp;
        this.vx *= s;
        this.vy *= s;
      }

      this.x += this.vx;
      this.y += this.vy;

      const pad = 30;
      if (this.x < -pad || this.x > bounds.w + pad || this.y < -pad || this.y > bounds.h + pad) {
        this.life = 0;
      }

      this.life -= 1;
      this.step += 1;

      const dist = Math.hypot(this.x - this.lastX, this.y - this.lastY);
      const emit = dist > 1.6;
      return { emit, f, dist };
    }

    draw(trailCtx, intensity, f) {
      const dx = this.x - this.lastX;
      const dy = this.y - this.lastY;
      const d = Math.hypot(dx, dy);
      if (d < 0.001) return;

      const w = this.width * (0.85 + intensity * 0.9);
      const a = clamp(0.06 + intensity * 0.12, 0.03, 0.22);
      const hue = (this.hue + (f.w - 0.5) * 30 + (f.w2 - 0.5) * 26) % 360;

      const mx = (this.lastX + this.x) * 0.5;
      const my = (this.lastY + this.y) * 0.5;
      const bend = (f.w2 - 0.5) * 24;
      const nx = -dy / d;
      const ny = dx / d;
      const cx = mx + nx * bend;
      const cy = my + ny * bend;

      trailCtx.strokeStyle = `hsla(${hue}, 92%, ${50 + intensity * 12}%, ${a})`;
      trailCtx.lineWidth = w;
      trailCtx.lineCap = "round";
      trailCtx.lineJoin = "round";

      trailCtx.beginPath();
      trailCtx.moveTo(this.lastX, this.lastY);
      trailCtx.quadraticCurveTo(cx, cy, this.x, this.y);
      trailCtx.stroke();

      trailCtx.strokeStyle = `hsla(${hue}, 95%, 72%, ${a * 0.33})`;
      trailCtx.lineWidth = w * 2.6;
      trailCtx.beginPath();
      trailCtx.moveTo(this.lastX, this.lastY);
      trailCtx.quadraticCurveTo(cx, cy, this.x, this.y);
      trailCtx.stroke();

      this.lastX = this.x;
      this.lastY = this.y;
    }
  }

  class Firefly {
    constructor(rng, w, h) {
      this.x = rng() * w;
      this.y = rng() * h;
      this.vx = (rng() * 2 - 1) * 22;
      this.vy = (rng() * 2 - 1) * 22;
      this.r = 0.7 + rng() * 1.9;
      this.p = rng() * Math.PI * 2;
      this.c = 0.6 + rng() * 0.4;
    }

    update(dt, rng, w, h) {
      this.p += dt * (0.6 + this.c * 1.2);
      const wob = 0.22 + this.c * 0.35;
      this.vx += Math.cos(this.p * 1.7) * wob * 42 * dt;
      this.vy += Math.sin(this.p * 1.4) * wob * 42 * dt;
      this.vx *= Math.pow(0.2, dt);
      this.vy *= Math.pow(0.2, dt);
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      const pad = 40;
      if (this.x < -pad) this.x = w + pad;
      if (this.x > w + pad) this.x = -pad;
      if (this.y < -pad) this.y = h + pad;
      if (this.y > h + pad) this.y = -pad;

      if (rng() < dt * 0.02) this.r = 0.7 + rng() * 2.1;
    }

    draw(ctx, time) {
      const a = 0.22 + 0.22 * Math.sin(time * 2.2 + this.p);
      ctx.fillStyle = `rgba(210, 245, 255, ${a})`;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const synth = new Synth();

  const state = {
    seed: 0,
    rng: () => 0,
    w: 0,
    h: 0,
    time: 0,
    stems: /** @type {Stem[]} */ ([]),
    fireflies: /** @type {Firefly[]} */ ([]),
    pointer: {
      x: 0,
      y: 0,
      down: false,
      moved: false,
      lastSpawn: 0,
      intensity: 0,
      hintShown: false,
    },
  };

  function setCanvasSize() {
    const dpr = DPR();
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));

    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    trail.width = canvas.width;
    trail.height = canvas.height;
    stars.width = canvas.width;
    stars.height = canvas.height;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    state.w = w;
    state.h = h;
  }

  function clearTrails() {
    tctx.clearRect(0, 0, state.w, state.h);
  }

  function paintStars() {
    sctx.clearRect(0, 0, state.w, state.h);
    const rng = state.rng;
    const w = state.w;
    const h = state.h;

    const n = Math.floor((w * h) / 32000);
    for (let i = 0; i < n; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 0.3 + Math.pow(rng(), 2.1) * 1.5;
      const a = 0.08 + Math.pow(rng(), 2.2) * 0.35;
      const cool = 200 + rng() * 80;
      sctx.fillStyle = `hsla(${cool}, 80%, 85%, ${a})`;
      sctx.beginPath();
      sctx.arc(x, y, r, 0, Math.PI * 2);
      sctx.fill();
    }

    const haze = sctx.createRadialGradient(w * 0.7, h * 0.1, 20, w * 0.55, h * 0.4, w * 0.9);
    haze.addColorStop(0, "rgba(120, 160, 255, 0.08)");
    haze.addColorStop(0.55, "rgba(90, 120, 220, 0.03)");
    haze.addColorStop(1, "rgba(0, 0, 0, 0)");
    sctx.fillStyle = haze;
    sctx.fillRect(0, 0, w, h);
  }

  function reseed(newSeed) {
    state.seed = newSeed >>> 0;
    state.rng = mulberry32(state.seed);
    state.stems = [];
    state.fireflies = [];
    clearTrails();
    paintStars();

    const rng = state.rng;
    const k = clamp(Math.floor((state.w * state.h) / 90000), 10, 28);
    for (let i = 0; i < k; i++) state.fireflies.push(new Firefly(rng, state.w, state.h));

    statusEl.textContent = "";
  }

  function resetGarden() {
    state.stems = [];
    clearTrails();
    statusEl.textContent = "";
  }

  function spawnBurst(x, y, intensity) {
    const rng = state.rng;
    const count = clamp(Math.floor(2 + intensity * 8 + rng() * 3), 2, 18);
    const baseHue = 265 + (rng() * 2 - 1) * 55;
    for (let i = 0; i < count; i++) {
      const hue = baseHue + (rng() * 2 - 1) * 35;
      const s = new Stem(x, y, rng, hue, Math.floor(intensity * 60));
      state.stems.push(s);
    }

    if (synth.enabled && synth.ctx) {
      const pan = clamp((x / state.w) * 2 - 1, -1, 1);
      const bright = clamp(0.25 + intensity * 0.7, 0, 1);
      const note = 220 * Math.pow(2, (rng() * 20 - 10) / 12);
      synth.pluck(note, pan, bright);
      if (rng() < 0.2) synth.pluck(note * 1.5, -pan * 0.7, bright * 0.9);
    }
  }

  function fadeTrails(dt) {
    const a = clamp(0.035 * dt, 0.006, 0.06);
    tctx.globalCompositeOperation = "source-over";
    tctx.fillStyle = `rgba(6, 6, 17, ${a})`;
    tctx.fillRect(0, 0, state.w, state.h);
  }

  function drawFrame(dt) {
    state.time += dt;
    const time = state.time;

    fadeTrails(dt);

    const bounds = { w: state.w, h: state.h };
    const alive = [];
    for (let i = 0; i < state.stems.length; i++) {
      const s = state.stems[i];
      const r = s.update(dt, time, state.seed, bounds);
      if (r.emit) s.draw(tctx, state.pointer.intensity, r.f);
      if (s.life > 0) alive.push(s);
    }
    state.stems = alive;

    const w = state.w;
    const h = state.h;

    ctx.fillStyle = "#060611";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(stars, 0, 0, w, h);
    ctx.drawImage(trail, 0, 0, w, h);

    const rng = state.rng;
    for (let i = 0; i < state.fireflies.length; i++) {
      const f = state.fireflies[i];
      f.update(dt, rng, w, h);
      f.draw(ctx, time);
    }

    if (state.pointer.down) {
      const p = state.pointer;
      const ring = 6 + p.intensity * 28;
      const a = 0.18 + p.intensity * 0.18;
      ctx.strokeStyle = `rgba(220, 240, 255, ${a})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, ring, 0, Math.PI * 2);
      ctx.stroke();
    }

    const p = state.pointer;
    if (p.down) {
      p.intensity = clamp(p.intensity + dt * 0.8, 0, 1);
      const want = 0.02 + p.intensity * 0.06;
      if (time - p.lastSpawn > want) {
        p.lastSpawn = time;
        spawnBurst(p.x, p.y, p.intensity);
      }
    } else {
      p.intensity = clamp(p.intensity - dt * 0.9, 0, 1);
    }

    const stemCount = state.stems.length;
    const soundState = synth.enabled ? (synth.ctx && synth.ctx.state === "running" ? "on" : "armed") : "off";
    statusEl.textContent = `Seed ${state.seed.toString(16).slice(0, 6)} · Growth ${stemCount} · Sound ${soundState}`;
  }

  function pointerPos(e) {
    const r = canvas.getBoundingClientRect();
    const x = clamp(e.clientX - r.left, 0, r.width);
    const y = clamp(e.clientY - r.top, 0, r.height);
    state.pointer.x = x;
    state.pointer.y = y;
  }

  function showHint() {
    if (state.pointer.hintShown) return;
    state.pointer.hintShown = true;
    hintEl.classList.add("is-on");
    window.setTimeout(() => hintEl.classList.remove("is-on"), 3400);
  }

  function bindInput() {
    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      pointerPos(e);
      state.pointer.down = true;
      state.pointer.moved = false;
      state.pointer.lastSpawn = state.time - 999;
      synth.tickWake();
      showHint();
    });

    canvas.addEventListener("pointermove", (e) => {
      pointerPos(e);
      if (state.pointer.down) state.pointer.moved = true;
    });

    canvas.addEventListener("pointerup", (e) => {
      pointerPos(e);
      canvas.releasePointerCapture(e.pointerId);
      if (state.pointer.down) {
        const bump = state.pointer.moved ? 0.55 : 0.25;
        spawnBurst(state.pointer.x, state.pointer.y, clamp(state.pointer.intensity + bump, 0, 1));
      }
      state.pointer.down = false;
      state.pointer.moved = false;
    });

    canvas.addEventListener("pointercancel", () => {
      state.pointer.down = false;
      state.pointer.moved = false;
    });
  }

  function bindUI() {
    soundBtn.addEventListener("click", () => {
      const next = !synth.enabled;
      synth.setEnabled(next);
      soundBtn.textContent = `Sound: ${next ? "on" : "off"}`;
      if (next) showHint();
    });

    resetBtn.addEventListener("click", () => {
      resetGarden();
      showHint();
    });

    seedBtn.addEventListener("click", () => {
      const nextSeed = (Math.random() * 2 ** 32) >>> 0;
      reseed(nextSeed);
      showHint();
    });
  }

  let last = performance.now();
  function loop(now) {
    const dt = clamp((now - last) / 1000, 0.001, 0.05);
    last = now;
    drawFrame(dt);
    requestAnimationFrame(loop);
  }

  function init() {
    setCanvasSize();
    const initSeed = (hash2i(Date.now() & 65535, (performance.now() * 1000) | 0) ^ 0xb9c7f2d1) >>> 0;
    reseed(initSeed);
    bindInput();
    bindUI();
    window.addEventListener("resize", () => {
      setCanvasSize();
      paintStars();
    });
    requestAnimationFrame(loop);
  }

  init();
})();
