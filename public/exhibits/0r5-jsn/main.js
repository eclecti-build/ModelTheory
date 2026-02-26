(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: true });

  const soundBtn = $("#soundBtn");
  const resetBtn = $("#resetBtn");
  const densityEl = $("#density");

  const state = {
    w: 1,
    h: 1,
    dpr: 1,
    t0: performance.now(),
    particles: [],
    seeds: [],
    pointer: {
      x: 0,
      y: 0,
      px: 0,
      py: 0,
      v: 0,
      active: false,
      down: false,
    },
    energy: 0,
    density: 55,
    reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")
      ?.matches,
    audio: {
      on: false,
      started: false,
      ctx: null,
      master: null,
      oscA: null,
      oscB: null,
      filt: null,
    },
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hash2i(ix, iy) {
    let x = (ix | 0) * 374761393 + (iy | 0) * 668265263;
    x = (x ^ (x >>> 13)) * 1274126177;
    x = x ^ (x >>> 16);
    return (x >>> 0) / 4294967296;
  }

  function noise2(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const u = smoothstep(fx);
    const v = smoothstep(fy);

    const a = hash2i(ix, iy);
    const b = hash2i(ix + 1, iy);
    const c = hash2i(ix, iy + 1);
    const d = hash2i(ix + 1, iy + 1);

    const ab = lerp(a, b, u);
    const cd = lerp(c, d, u);
    return lerp(ab, cd, v) * 2 - 1;
  }

  function curlField(x, y, t) {
    const s = 0.0019;
    const tt = t * 0.00014;
    const eps = 0.65;
    const nx = x * s + 13.7;
    const ny = y * s - 9.2;
    const e = 0.65;

    const n1 = noise2(nx + eps + tt, ny);
    const n2 = noise2(nx - eps + tt, ny);
    const n3 = noise2(nx + tt, ny + eps);
    const n4 = noise2(nx + tt, ny - eps);

    const dndx = (n1 - n2) / (2 * eps);
    const dndy = (n3 - n4) / (2 * eps);

    return { x: dndy * e, y: -dndx * e };
  }

  function updateSeeds() {
    for (let i = state.seeds.length - 1; i >= 0; i--) {
      const s = state.seeds[i];
      s.life -= 1;
      s.strength *= 0.987;
      if (s.life <= 0 || s.strength < 0.02) state.seeds.splice(i, 1);
    }
  }

  function seedField(x, y) {
    let vx = 0;
    let vy = 0;

    for (let i = state.seeds.length - 1; i >= 0; i--) {
      const s = state.seeds[i];

      const dx = x - s.x;
      const dy = y - s.y;
      const r2 = dx * dx + dy * dy;
      if (r2 > s.r2) continue;

      const inv = 1 / Math.sqrt(r2 + 1e-6);
      const w = s.strength * Math.exp(-r2 / s.r2);

      const tx = -dy * inv;
      const ty = dx * inv;
      const rx = -dx * inv;
      const ry = -dy * inv;

      vx += (tx * 1.35 + rx * 0.25) * w;
      vy += (ty * 1.35 + ry * 0.25) * w;
    }

    return { x: vx, y: vy };
  }

  function fieldAt(x, y, t) {
    const a = curlField(x, y, t);
    const b = seedField(x, y);
    return { x: a.x + b.x, y: a.y + b.y };
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);

    state.w = Math.max(1, Math.floor(rect.width));
    state.h = Math.max(1, Math.floor(rect.height));
    state.dpr = dpr;

    canvas.width = Math.floor(state.w * dpr);
    canvas.height = Math.floor(state.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    resetCanvas();
    rebuildParticles();
  }

  function targetParticleCount() {
    const area = state.w * state.h;
    const base = clamp(Math.floor(area / 320), 450, 6500);
    const dens = clamp(state.density / 100, 0, 1);
    const mult = lerp(0.22, 1.35, dens);
    const rm = state.reducedMotion ? 0.55 : 1;
    return clamp(Math.floor(base * mult * rm), 220, 9000);
  }

  function rebuildParticles() {
    const want = targetParticleCount();
    const have = state.particles.length;

    if (have === want) return;
    if (have > want) {
      state.particles.length = want;
      return;
    }

    for (let i = have; i < want; i++) {
      state.particles.push(makeParticle(i));
    }
  }

  function makeParticle(i) {
    return {
      x: Math.random() * state.w,
      y: Math.random() * state.h,
      vx: (Math.random() - 0.5) * 0.2,
      vy: (Math.random() - 0.5) * 0.2,
      hue: (i * 0.47 + Math.random() * 80) % 360,
      bias: Math.random() * 0.7 + 0.65,
    };
  }

  function resetCanvas() {
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#050510";
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function resetAll() {
    state.seeds = [];
    state.energy = 0;
    state.pointer.v = 0;
    resetCanvas();
    for (let i = 0; i < state.particles.length; i++) {
      state.particles[i] = makeParticle(i);
    }
  }

  function addSeed(x, y, strength) {
    const r = lerp(110, 260, clamp(strength / 2.2, 0, 1));
    state.seeds.push({
      x,
      y,
      strength: clamp(strength, 0.25, 2.2),
      life: 150 + Math.floor(Math.random() * 80),
      r2: r * r,
    });
    if (state.seeds.length > 28) state.seeds.splice(0, state.seeds.length - 28);
  }

  function pointerToLocal(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function onPointerDown(e) {
    state.pointer.down = true;
    state.pointer.active = true;
    const p = pointerToLocal(e);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.px = p.x;
    state.pointer.py = p.y;
    addSeed(p.x, p.y, 1.8);
  }

  function onPointerMove(e) {
    const p = pointerToLocal(e);
    if (!state.pointer.active) {
      state.pointer.active = true;
      state.pointer.x = p.x;
      state.pointer.y = p.y;
      state.pointer.px = p.x;
      state.pointer.py = p.y;
      return;
    }
    const dx = p.x - state.pointer.x;
    const dy = p.y - state.pointer.y;
    const dist = Math.hypot(dx, dy);

    state.pointer.px = state.pointer.x;
    state.pointer.py = state.pointer.y;
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.active = true;

    const v = clamp(dist / 18, 0, 6);
    state.pointer.v = lerp(state.pointer.v, v, 0.35);

    const stride = state.pointer.down ? 8 : 16;
    if (dist >= stride) {
      const s = clamp(v * (state.pointer.down ? 0.75 : 0.45), 0.25, 2.1);
      addSeed(p.x, p.y, s);
    }
  }

  function onPointerUp() {
    state.pointer.down = false;
  }

  function onPointerLeave() {
    state.pointer.active = false;
    state.pointer.down = false;
  }

  function loadPrefs() {
    try {
      const d = localStorage.getItem("sg_density");
      if (d != null && d !== "") state.density = clamp(parseInt(d, 10), 0, 100);
    } catch {
      // ignore
    }

    densityEl.value = String(state.density);
  }

  function saveDensity() {
    try {
      localStorage.setItem("sg_density", String(state.density));
    } catch {
      // ignore
    }
  }

  function updateSoundButton() {
    soundBtn.setAttribute("aria-pressed", state.audio.on ? "true" : "false");
    soundBtn.textContent = state.audio.on ? "Sound: on" : "Sound: off";
  }

  function initAudioIfNeeded() {
    if (state.audio.started) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    const actx = new AC();
    const master = actx.createGain();
    master.gain.value = 0.00001;
    master.connect(actx.destination);

    const filt = actx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 680;
    filt.Q.value = 0.9;
    filt.connect(master);

    const oscA = actx.createOscillator();
    oscA.type = "sine";
    oscA.frequency.value = 110;
    oscA.connect(filt);

    const oscB = actx.createOscillator();
    oscB.type = "triangle";
    oscB.frequency.value = 220;
    oscB.detune.value = -6;
    oscB.connect(filt);

    oscA.start();
    oscB.start();

    state.audio.ctx = actx;
    state.audio.master = master;
    state.audio.oscA = oscA;
    state.audio.oscB = oscB;
    state.audio.filt = filt;
    state.audio.started = true;
  }

  function setSound(on) {
    state.audio.on = on;
    updateSoundButton();
    if (on) initAudioIfNeeded();
  }

  function tick(now) {
    const t = now - state.t0;

    updateSeeds();

    const fade = state.reducedMotion ? 0.12 : lerp(0.06, 0.095, state.density / 100);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = fade;
    ctx.fillStyle = "#050510";
    ctx.fillRect(0, 0, state.w, state.h);

    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.9;

    let e = state.energy;
    const pv = state.pointer.v;
    e = lerp(e, pv, 0.07);
    state.energy = e;

    const n = state.particles.length;
    const stepScale = state.reducedMotion ? 0.62 : 1;

    for (let i = 0; i < n; i++) {
      const p = state.particles[i];
      const ox = p.x;
      const oy = p.y;

      const f = fieldAt(p.x, p.y, t);
      p.vx = p.vx * 0.86 + f.x * (0.92 * p.bias);
      p.vy = p.vy * 0.86 + f.y * (0.92 * p.bias);

      const sp = Math.hypot(p.vx, p.vy);
      const lim = 3.2 + p.bias * 1.6;
      if (sp > lim) {
        const k = lim / sp;
        p.vx *= k;
        p.vy *= k;
      }

      p.x += p.vx * stepScale;
      p.y += p.vy * stepScale;

      if (p.x < 0) p.x += state.w;
      if (p.x >= state.w) p.x -= state.w;
      if (p.y < 0) p.y += state.h;
      if (p.y >= state.h) p.y -= state.h;

      const speed = Math.hypot(p.x - ox, p.y - oy);
      if (speed < 0.08) continue;

      const a = clamp(0.18 + speed * 0.08, 0.18, 0.85);
      const l = clamp(56 + speed * 9, 56, 76);
      ctx.strokeStyle = `hsla(${(p.hue + t * 0.01) % 360}, 90%, ${l}%, ${a})`;
      ctx.lineWidth = clamp(0.7 + speed * 0.25, 0.7, 2.2);

      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }

    if (state.audio.on && state.audio.started) {
      const actx = state.audio.ctx;
      const master = state.audio.master;
      const filt = state.audio.filt;
      const oscA = state.audio.oscA;
      const oscB = state.audio.oscB;

      const target = clamp(0.00001 + e * 0.016, 0.00001, 0.04);
      master.gain.setTargetAtTime(target, actx.currentTime, 0.06);

      const base = 86 + e * 120;
      const spread = 0.62 + clamp(e / 6, 0, 1) * 0.9;
      oscA.frequency.setTargetAtTime(base, actx.currentTime, 0.06);
      oscB.frequency.setTargetAtTime(base * (1.995 + spread * 0.03), actx.currentTime, 0.06);
      filt.frequency.setTargetAtTime(420 + e * 980, actx.currentTime, 0.06);
    }

    requestAnimationFrame(tick);
  }

  function wire() {
    window.addEventListener("resize", resize, { passive: true });

    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture?.(e.pointerId);
      onPointerDown(e);
    });
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerup", onPointerUp, { passive: true });
    canvas.addEventListener("pointercancel", onPointerUp, { passive: true });
    canvas.addEventListener("pointerleave", onPointerLeave, { passive: true });

    densityEl.addEventListener(
      "input",
      () => {
        state.density = clamp(parseInt(densityEl.value, 10) || 0, 0, 100);
        saveDensity();
        rebuildParticles();
      },
      { passive: true },
    );

    resetBtn.addEventListener("click", resetAll);
    soundBtn.addEventListener("click", () => setSound(!state.audio.on));

    window.addEventListener("keydown", (e) => {
      if (e.key === "r" || e.key === "R") resetAll();
    });

    window.addEventListener(
      "visibilitychange",
      () => {
        if (!document.hidden) state.t0 = performance.now() - (performance.now() - state.t0);
      },
      { passive: true },
    );
  }

  function boot() {
    loadPrefs();
    updateSoundButton();
    wire();
    resize();
    requestAnimationFrame(tick);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
