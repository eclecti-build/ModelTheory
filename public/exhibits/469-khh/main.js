(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const modeNameEl = document.getElementById("modeName");
  const audioStateEl = document.getElementById("audioState");
  const muteBtn = document.getElementById("muteBtn");
  const hintEl = document.getElementById("hint");

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  const MODES = [
    { name: "Haze", speed: 0.85, hueA: 205, hueB: 335, audioRatios: [1, 3 / 2, 2] },
    { name: "Knot", speed: 1.1, hueA: 155, hueB: 265, audioRatios: [1, 5 / 4, 3 / 2] },
    { name: "Harp", speed: 0.75, hueA: 40, hueB: 210, audioRatios: [1, 4 / 3, 2] },
  ];

  const state = {
    t0: performance.now(),
    w: 0,
    h: 0,
    dpr: 1,
    frame: 0,
    mode: 0,
    running: true,
    muted: false,
    pointer: { x: 0, y: 0, dx: 0, dy: 0, down: false, speed: 0 },
    particles: [],
    seed: (Math.random() * 1e9) | 0,
  };

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function fract(x) {
    return x - Math.floor(x);
  }

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function hash2(ix, iy, seed) {
    const x = ix * 127.1 + iy * 311.7 + seed * 0.00001;
    return fract(Math.sin(x) * 43758.5453123);
  }

  function noise2(x, y, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const u = smoothstep(fx);
    const v = smoothstep(fy);

    const a = hash2(ix, iy, seed);
    const b = hash2(ix + 1, iy, seed);
    const c = hash2(ix, iy + 1, seed);
    const d = hash2(ix + 1, iy + 1, seed);

    return mix(mix(a, b, u), mix(c, d, u), v);
  }

  function curlAngle(x, y, t, seed) {
    const s = 0.00155;
    const nx = x * s;
    const ny = y * s;
    const tt = t * 0.00012;
    const e = 0.8;

    const n1 = noise2(nx + 11.7, ny + tt, seed);
    const n2 = noise2(nx - 11.7, ny + tt, seed);
    const n3 = noise2(nx + tt, ny + 19.3, seed);
    const n4 = noise2(nx + tt, ny - 19.3, seed);

    const dx = (n1 - n2) / (2 * e);
    const dy = (n3 - n4) / (2 * e);

    const vx = dy;
    const vy = -dx;

    return Math.atan2(vy, vx);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));

    state.dpr = dpr;
    state.w = w;
    state.h = h;
    canvas.width = w;
    canvas.height = h;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#070a10";
    ctx.fillRect(0, 0, w, h);
  }

  function seededRand() {
    state.seed ^= state.seed << 13;
    state.seed ^= state.seed >>> 17;
    state.seed ^= state.seed << 5;
    return (state.seed >>> 0) / 4294967296;
  }

  function resetParticles() {
    const count = prefersReducedMotion ? 1200 : 4200;
    const p = new Array(count);
    for (let i = 0; i < count; i++) {
      const x = seededRand() * state.w;
      const y = seededRand() * state.h;
      p[i] = {
        x,
        y,
        px: x,
        py: y,
        vx: 0,
        vy: 0,
        hue: seededRand(),
        age: seededRand() * 1000,
      };
    }
    state.particles = p;
  }

  function paletteColor(h, a = 0.9) {
    const m = MODES[state.mode];
    const hue = mix(m.hueA, m.hueB, h);
    return `hsla(${hue.toFixed(1)} 88% 62% / ${a.toFixed(3)})`;
  }

  function showHint(text, ms = 1200) {
    hintEl.textContent = text;
    hintEl.classList.add("show");
    window.clearTimeout(showHint._t);
    showHint._t = window.setTimeout(() => hintEl.classList.remove("show"), ms);
  }

  const audio = {
    ctx: null,
    master: null,
    toneGain: null,
    filter: null,
    osc: [],
    noise: null,
    started: false,
  };

  function pickBaseFreq(xNorm) {
    const steps = [0, 3, 5, 7, 10];
    const idx = Math.max(0, Math.min(steps.length - 1, Math.floor(xNorm * steps.length)));
    const oct = xNorm < 0.33 ? 0 : xNorm < 0.66 ? 1 : 2;
    const semi = steps[idx] + oct * 12;
    return 55 * Math.pow(2, semi / 12);
  }

  function initAudio() {
    if (audio.started) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      showHint("Audio not supported here.");
      return;
    }

    audio.ctx = new AudioCtx();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.0;
    audio.master.connect(audio.ctx.destination);

    const toneGain = audio.ctx.createGain();
    toneGain.gain.value = 0.0;

    const filter = audio.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    filter.Q.value = 0.8;

    toneGain.connect(filter);
    filter.connect(audio.master);

    const ratios = MODES[state.mode].audioRatios;
    audio.osc = ratios.map((r) => {
      const o = audio.ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = 110 * r;
      const g = audio.ctx.createGain();
      g.gain.value = 0.0;
      o.connect(g);
      g.connect(toneGain);
      o.start();
      return { o, g, r };
    });

    const noiseBuf = audio.ctx.createBuffer(1, audio.ctx.sampleRate * 2, audio.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.25;
    const ns = audio.ctx.createBufferSource();
    ns.buffer = noiseBuf;
    ns.loop = true;
    const ng = audio.ctx.createGain();
    ng.gain.value = 0.0;
    ns.connect(ng);
    ng.connect(toneGain);
    ns.start();

    audio.toneGain = toneGain;
    audio.filter = filter;
    audio.noise = { s: ns, g: ng };
    audio.started = true;

    setMuted(state.muted, true);
    updateAudioUI();
  }

  function updateAudioUI() {
    audioStateEl.textContent = audio.started ? (state.muted ? "muted" : "on") : "off";
    muteBtn.textContent = state.muted ? "Unmute" : "Mute";
    muteBtn.setAttribute("aria-pressed", state.muted ? "true" : "false");
  }

  function setMuted(m, silent) {
    state.muted = !!m;
    if (audio.started && audio.master) {
      const now = audio.ctx.currentTime;
      audio.master.gain.cancelScheduledValues(now);
      audio.master.gain.setTargetAtTime(state.muted ? 0.0 : 1.0, now, 0.02);
    }
    updateAudioUI();
    if (!silent) showHint(state.muted ? "Muted." : "Unmuted.");
    try {
      localStorage.setItem("469-khh-muted", state.muted ? "1" : "0");
    } catch {}
  }

  function loadPrefs() {
    try {
      const m = localStorage.getItem("469-khh-muted");
      if (m === "1") state.muted = true;
    } catch {}
  }

  function setMode(next) {
    state.mode = (next + MODES.length) % MODES.length;
    modeNameEl.textContent = MODES[state.mode].name;
    if (audio.started && audio.ctx) {
      const ratios = MODES[state.mode].audioRatios;
      for (let i = 0; i < audio.osc.length; i++) audio.osc[i].r = ratios[i % ratios.length];
    }
    showHint(`Mode: ${MODES[state.mode].name}`);
  }

  function resetAll() {
    state.seed = ((Math.random() * 1e9) | 0) ^ state.seed;
    resetParticles();
    ctx.fillStyle = "#070a10";
    ctx.fillRect(0, 0, state.w, state.h);
    showHint("Reset.");
  }

  function updatePointerFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * state.dpr;
    const y = (e.clientY - rect.top) * state.dpr;
    state.pointer.dx = x - state.pointer.x;
    state.pointer.dy = y - state.pointer.y;
    state.pointer.x = x;
    state.pointer.y = y;
    const s = Math.hypot(state.pointer.dx, state.pointer.dy);
    state.pointer.speed = s;
  }

  function onPointerDown(e) {
    canvas.setPointerCapture?.(e.pointerId);
    updatePointerFromEvent(e);
    state.pointer.down = true;
    initAudio();
    if (audio.started && audio.ctx?.state === "suspended") audio.ctx.resume?.();
    updateAudioUI();
  }

  function onPointerMove(e) {
    updatePointerFromEvent(e);
  }

  function onPointerUp(e) {
    updatePointerFromEvent(e);
    state.pointer.down = false;
  }

  function onKeyDown(e) {
    const k = (e.key || "").toLowerCase();
    if (k === "k") resetAll();
    if (k === "h") setMode(state.mode + 1);
    if (k === "m") setMuted(!state.muted);
  }

  function drawVignette() {
    const w = state.w;
    const h = state.h;
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.1, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.42)");
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function tick(now) {
    if (!state.running) return;
    state.frame++;

    const t = now - state.t0;
    const w = state.w;
    const h = state.h;
    const m = MODES[state.mode];
    const p = state.particles;
    const ptr = state.pointer;

    const fade = prefersReducedMotion ? 0.18 : 0.07;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(7, 10, 16, ${fade})`;
    ctx.fillRect(0, 0, w, h);

    const speedBase = m.speed * (prefersReducedMotion ? 0.75 : 1.0);
    const ptrXn = w ? ptr.x / w : 0.5;
    const ptrYn = h ? ptr.y / h : 0.5;

    const ptrPower = ptr.down ? 1 : 0;
    const ptrGain = ptrPower * (0.002 + 0.006 * clamp01(ptr.speed / 40));

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.globalCompositeOperation = "lighter";

    const strokeEvery = prefersReducedMotion ? 2 : 1;
    for (let i = 0; i < p.length; i += strokeEvery) {
      const q = p[i];
      q.age += 1;
      q.px = q.x;
      q.py = q.y;

      const ang = curlAngle(q.x, q.y, t, state.seed);
      let vx = Math.cos(ang);
      let vy = Math.sin(ang);

      if (ptrPower) {
        const dx = ptr.x - q.x;
        const dy = ptr.y - q.y;
        const d2 = dx * dx + dy * dy + 1400;
        const inv = 1 / d2;
        const pull = ptrGain * 220000 * inv;
        const swirl = ptrGain * 160000 * inv;
        vx += dx * pull + -dy * swirl;
        vy += dy * pull + dx * swirl;
      }

      const damp = 0.92;
      q.vx = q.vx * damp + vx * 0.9;
      q.vy = q.vy * damp + vy * 0.9;

      q.x += q.vx * speedBase * 1.7;
      q.y += q.vy * speedBase * 1.7;

      if (q.x < 0) q.x += w;
      if (q.x >= w) q.x -= w;
      if (q.y < 0) q.y += h;
      if (q.y >= h) q.y -= h;

      const vmag = Math.hypot(q.vx, q.vy);
      const a = 0.18 + 0.55 * clamp01(vmag / 4);
      const lw = (0.7 + 1.1 * clamp01(vmag / 5)) * state.dpr;
      ctx.lineWidth = lw;
      ctx.strokeStyle = paletteColor(q.hue, a);
      ctx.beginPath();
      ctx.moveTo(q.px, q.py);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();

      if (q.age > 1600 + (q.hue * 1400) | 0) {
        q.age = 0;
        q.x = seededRand() * w;
        q.y = seededRand() * h;
        q.px = q.x;
        q.py = q.y;
        q.vx = 0;
        q.vy = 0;
        q.hue = seededRand();
      }
    }

    drawVignette();

    if (audio.started && audio.ctx && audio.toneGain && audio.filter) {
      const nowt = audio.ctx.currentTime;
      const base = pickBaseFreq(ptrXn);
      const yWarp = 0.2 + 0.8 * (1 - ptrYn);
      const cutoff = 220 + Math.pow(yWarp, 2.2) * 3400;
      audio.filter.frequency.setTargetAtTime(cutoff, nowt, 0.03);

      const targetGate = state.pointer.down ? 1 : 0;
      const speedNorm = clamp01(state.pointer.speed / (prefersReducedMotion ? 30 : 70));
      const toneLevel = targetGate * (0.035 + 0.11 * speedNorm);
      const noiseLevel = targetGate * (0.01 + 0.06 * speedNorm);

      audio.toneGain.gain.setTargetAtTime(toneLevel, nowt, 0.05);
      if (audio.noise) audio.noise.g.gain.setTargetAtTime(noiseLevel, nowt, 0.06);

      const ratios = MODES[state.mode].audioRatios;
      for (let i = 0; i < audio.osc.length; i++) {
        const rr = ratios[i % ratios.length];
        const wob = 1 + 0.004 * Math.sin((t * 0.0015) + i * 1.7);
        const f = base * rr * wob;
        audio.osc[i].o.frequency.setTargetAtTime(f, nowt, 0.03);
        const g = 0.34 / audio.osc.length;
        audio.osc[i].g.gain.setTargetAtTime(g, nowt, 0.08);
      }
    }

    requestAnimationFrame(tick);
  }

  function wireUI() {
    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerup", onPointerUp, { passive: true });
    canvas.addEventListener("pointercancel", onPointerUp, { passive: true });
    window.addEventListener("keydown", onKeyDown);

    muteBtn.addEventListener("click", () => {
      initAudio();
      if (audio.started && audio.ctx?.state === "suspended") audio.ctx.resume?.();
      setMuted(!state.muted);
    });

    window.addEventListener("resize", () => {
      resize();
    });
  }

  function boot() {
    loadPrefs();
    resize();
    resetParticles();
    setMode(0);
    wireUI();
    updateAudioUI();

    if (!prefersReducedMotion) showHint("Click or tap to start sound.", 1400);
    requestAnimationFrame(tick);
  }

  boot();
})();

