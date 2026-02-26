(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const statusEl = document.getElementById("status");
  const soundBtn = document.getElementById("sound");
  const resetBtn = document.getElementById("reset");
  if (!(canvas instanceof HTMLCanvasElement)) return;

  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  if (!ctx) return;

  const prefersReducedMotion =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  // Deterministic-ish PRNG for repeatable texture, not security.
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const seedFromTime = (() => {
    const now = new Date();
    const s =
      now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
    return s ^ (now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds());
  })();

  const rand = mulberry32(seedFromTime);

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t: 0,
    paused: false,
    pointer: {
      x: 0.5,
      y: 0.5,
      vx: 0,
      vy: 0,
      down: false,
      active: false,
    },
    particles: [],
    maxParticles: prefersReducedMotion ? 700 : 2200,
  };

  function resize() {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    state.w = w;
    state.h = h;
    state.dpr = dpr;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function fieldAngle(x, y, t) {
    // A smooth, cheap "flow field" built from sin/cos layers.
    // Coordinates are normalized around the center.
    const nx = (x - state.w * 0.5) / Math.max(1, state.w);
    const ny = (y - state.h * 0.5) / Math.max(1, state.h);

    const px = state.pointer.x * 2 - 1;
    const py = state.pointer.y * 2 - 1;
    const pull = 0.9 / (0.2 + (nx - px) * (nx - px) + (ny - py) * (ny - py));

    const a =
      Math.sin((nx * 7.3 + ny * 2.9) + t * 0.55) +
      Math.cos((nx * -3.7 + ny * 6.1) - t * 0.42) +
      Math.sin((nx * 11.0 - ny * 9.2) + t * 0.18);

    const b =
      Math.cos((nx * 5.4 - ny * 4.8) + t * 0.33) -
      Math.sin((nx * 8.2 + ny * 3.4) - t * 0.29);

    const ang = Math.atan2(b + pull * (ny - py) * 0.25, a + pull * (nx - px) * 0.25);
    return ang;
  }

  function seedParticles(x, y, count, strength = 1) {
    const w = state.w;
    const h = state.h;
    for (let i = 0; i < count; i++) {
      if (state.particles.length >= state.maxParticles) break;
      const r = Math.sqrt(rand()) * (18 + 55 * rand());
      const th = rand() * Math.PI * 2;
      const px = clamp(x + Math.cos(th) * r, 0, w);
      const py = clamp(y + Math.sin(th) * r, 0, h);

      const hue = (205 + 65 * Math.sin(state.t * 0.25 + rand() * 6.0) + 40 * rand()) % 360;
      const sat = 68 + 22 * rand();
      const lit = 55 + 12 * rand();
      const alpha = 0.05 + 0.12 * rand();
      const width = (0.6 + 1.9 * rand()) * (prefersReducedMotion ? 0.9 : 1);

      state.particles.push({
        x: px,
        y: py,
        px,
        py,
        vx: (rand() - 0.5) * 0.6 * strength,
        vy: (rand() - 0.5) * 0.6 * strength,
        life: 240 + Math.floor(560 * rand()),
        width,
        hue,
        sat,
        lit,
        alpha,
      });
    }
  }

  function clearToSoftNight() {
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(7, 8, 20, 1)";
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function reset() {
    state.particles.length = 0;
    state.t = 0;
    clearToSoftNight();
    seedParticles(state.w * 0.5, state.h * 0.55, Math.floor(state.maxParticles * 0.24), 0.7);
  }

  function fadeFrame() {
    ctx.globalCompositeOperation = "source-over";
    const a = prefersReducedMotion ? 0.16 : 0.09;
    ctx.fillStyle = `rgba(7, 8, 20, ${a})`;
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function step(dt) {
    const speed = prefersReducedMotion ? 0.75 : 1;
    state.t += dt * 0.001 * speed;

    const w = state.w;
    const h = state.h;
    const p = state.pointer;

    const drag = 0.985;
    const push = p.down ? 1.25 : 1.0;
    const swirl = 0.75 + 0.85 * (p.active ? 1 : 0);

    ctx.globalCompositeOperation = "lighter";

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const q = state.particles[i];
      q.px = q.x;
      q.py = q.y;

      const ang = fieldAngle(q.x, q.y, state.t);
      const ax = Math.cos(ang) * swirl;
      const ay = Math.sin(ang) * swirl;

      const dx = (p.x * w - q.x) / Math.max(1, w);
      const dy = (p.y * h - q.y) / Math.max(1, h);
      const attract = p.active ? 0.65 / (0.04 + dx * dx + dy * dy) : 0;

      q.vx = (q.vx + ax * 0.085 * push + dx * attract * 0.02) * drag;
      q.vy = (q.vy + ay * 0.085 * push + dy * attract * 0.02) * drag;

      q.x += q.vx;
      q.y += q.vy;

      // Soft wrap.
      if (q.x < -20) q.x = w + 20;
      if (q.x > w + 20) q.x = -20;
      if (q.y < -20) q.y = h + 20;
      if (q.y > h + 20) q.y = -20;

      q.life--;
      if (q.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }

      const k = clamp(q.life / 220, 0, 1);
      const a = q.alpha * (0.2 + 0.8 * k);
      ctx.strokeStyle = `hsla(${q.hue}, ${q.sat}%, ${q.lit}%, ${a})`;
      ctx.lineWidth = q.width;

      ctx.beginPath();
      ctx.moveTo(q.px, q.py);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }

    // Keep the field alive.
    if (state.particles.length < state.maxParticles * 0.55) {
      const base = prefersReducedMotion ? 8 : 14;
      seedParticles(w * (0.2 + 0.6 * rand()), h * (0.2 + 0.6 * rand()), base, 0.6);
    }
  }

  // Audio layer (optional)
  const audio = {
    ctx: null,
    master: null,
    wet: null,
    dry: null,
    filter: null,
    lfo: null,
    lfoGain: null,
    osc: [],
    noise: null,
    noiseGain: null,
    enabled: false,
    muted: false,
  };

  function hasAudioSupport() {
    return (
      typeof window.AudioContext === "function" ||
      typeof window.webkitAudioContext === "function"
    );
  }

  function makeNoiseBuffer(ac, seconds) {
    const len = Math.max(1, Math.floor(ac.sampleRate * seconds));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    let s = 0;
    for (let i = 0; i < len; i++) {
      s = 0.98 * s + (Math.random() * 2 - 1) * 0.06;
      data[i] = s;
    }
    return buf;
  }

  async function enableAudio() {
    if (audio.enabled) return true;
    if (!hasAudioSupport()) {
      setStatus("Audio: unavailable");
      return false;
    }

    const AC = window.AudioContext || window.webkitAudioContext;
    const ac = new AC({ latencyHint: "interactive" });

    const master = ac.createGain();
    master.gain.value = 0.0;

    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -26;
    comp.knee.value = 18;
    comp.ratio.value = 4.5;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;

    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1200;
    filter.Q.value = 0.7;

    const dry = ac.createGain();
    dry.gain.value = 0.78;
    const wet = ac.createGain();
    wet.gain.value = 0.38;

    const delay = ac.createDelay(1.0);
    delay.delayTime.value = 0.18;
    const fb = ac.createGain();
    fb.gain.value = 0.28;

    delay.connect(fb);
    fb.connect(delay);

    filter.connect(dry);
    filter.connect(delay);
    delay.connect(wet);

    dry.connect(comp);
    wet.connect(comp);
    comp.connect(master);
    master.connect(ac.destination);

    // Slow LFO for slight motion.
    const lfo = ac.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.07;
    const lfoGain = ac.createGain();
    lfoGain.gain.value = 38;
    lfo.connect(lfoGain);
    lfo.start();

    // Harmonic cluster, tuned from pointer position.
    const base = 110;
    const semis = [0, 7, 12, 16];
    const oscs = [];
    for (let i = 0; i < semis.length; i++) {
      const o = ac.createOscillator();
      o.type = i === 0 ? "sine" : i === 1 ? "triangle" : "sine";
      const g = ac.createGain();
      g.gain.value = 0;
      o.frequency.value = base * Math.pow(2, semis[i] / 12);
      lfoGain.connect(o.detune);
      o.connect(g);
      g.connect(filter);
      o.start();
      oscs.push({ o, g, semi: semis[i] });
    }

    // Gentle noise for texture.
    const noiseSrc = ac.createBufferSource();
    noiseSrc.buffer = makeNoiseBuffer(ac, 2.0);
    noiseSrc.loop = true;
    const noiseGain = ac.createGain();
    noiseGain.gain.value = 0.0;
    noiseSrc.connect(noiseGain);
    noiseGain.connect(filter);
    noiseSrc.start();

    audio.ctx = ac;
    audio.master = master;
    audio.filter = filter;
    audio.dry = dry;
    audio.wet = wet;
    audio.lfo = lfo;
    audio.lfoGain = lfoGain;
    audio.osc = oscs;
    audio.noise = noiseSrc;
    audio.noiseGain = noiseGain;
    audio.enabled = true;

    try {
      await ac.resume();
    } catch {
      // ignore
    }

    // Fade in.
    const now = ac.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(0.0, now);
    master.gain.linearRampToValueAtTime(0.18, now + 0.35);

    setStatus("Audio: on");
    soundBtn.textContent = "Sound on";
    return true;
  }

  function setMuted(m) {
    audio.muted = m;
    if (!audio.enabled || !audio.master || !audio.ctx) {
      setStatus(m ? "Audio: muted" : "Audio: off");
      return;
    }
    const now = audio.ctx.currentTime;
    const target = m ? 0.0 : 0.18;
    audio.master.gain.cancelScheduledValues(now);
    audio.master.gain.setTargetAtTime(target, now, 0.04);
    setStatus(m ? "Audio: muted" : "Audio: on");
    soundBtn.textContent = m ? "Unmute" : "Sound on";
  }

  function updateAudio() {
    if (!audio.enabled || !audio.ctx || !audio.filter) return;
    const ac = audio.ctx;
    const now = ac.currentTime;
    const x = state.pointer.x;
    const y = state.pointer.y;
    const down = state.pointer.down;

    const bright = 220 + 2400 * Math.pow(x, 1.2);
    audio.filter.frequency.setTargetAtTime(bright, now, 0.03);
    audio.filter.Q.setTargetAtTime(0.6 + 1.2 * (1 - y), now, 0.03);

    const chordShift = lerp(-9, 9, x);
    for (const v of audio.osc) {
      v.o.detune.setTargetAtTime(chordShift * 10, now, 0.05);
    }

    const baseGain = down ? 0.085 : 0.04;
    const spread = 0.75 + 0.5 * Math.abs(state.pointer.vx) + 0.5 * Math.abs(state.pointer.vy);

    for (let i = 0; i < audio.osc.length; i++) {
      const w = i === 0 ? 1.0 : i === 1 ? 0.55 : i === 2 ? 0.34 : 0.22;
      const g = baseGain * w * clamp(spread, 0.7, 1.9);
      audio.osc[i].g.gain.setTargetAtTime(g, now, 0.04);
    }

    if (audio.noiseGain) {
      const ng = down ? 0.012 : 0.006;
      audio.noiseGain.gain.setTargetAtTime(ng, now, 0.05);
    }
  }

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    const x = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const y = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    const vx = x - state.pointer.x;
    const vy = y - state.pointer.y;
    state.pointer.vx = lerp(state.pointer.vx, vx, 0.55);
    state.pointer.vy = lerp(state.pointer.vy, vy, 0.55);
    state.pointer.x = x;
    state.pointer.y = y;
    state.pointer.active = true;

    const cx = x * state.w;
    const cy = y * state.h;
    if (state.pointer.down) {
      seedParticles(cx, cy, prefersReducedMotion ? 8 : 16, 1.15);
    } else if (Math.hypot(vx, vy) > 0.006) {
      seedParticles(cx, cy, prefersReducedMotion ? 2 : 3, 0.7);
    }
  }

  function onPointerDown(e) {
    state.pointer.down = true;
    onPointerMove(e);
    const cx = state.pointer.x * state.w;
    const cy = state.pointer.y * state.h;
    seedParticles(cx, cy, prefersReducedMotion ? 60 : 110, 1.35);
    enableAudio();
  }

  function onPointerUp() {
    state.pointer.down = false;
  }

  function onKeyDown(e) {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      state.paused = !state.paused;
      return;
    }
    if (e.key === "m" || e.key === "M") {
      setMuted(!audio.muted);
      return;
    }
    if (e.key === "r" || e.key === "R") {
      reset();
      return;
    }
  }

  function attachEvents() {
    window.addEventListener("resize", () => {
      resize();
      reset();
    });

    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });

    window.addEventListener("keydown", onKeyDown);

    if (soundBtn) {
      soundBtn.addEventListener("click", async () => {
        if (!audio.enabled) {
          await enableAudio();
          return;
        }
        setMuted(!audio.muted);
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener("click", () => reset());
    }
  }

  let last = performance.now();
  function frame(now) {
    const dt = clamp(now - last, 0, 40);
    last = now;

    if (!state.paused) {
      fadeFrame();
      step(dt);
      updateAudio();
    }
    requestAnimationFrame(frame);
  }

  resize();
  clearToSoftNight();
  seedParticles(state.w * 0.5, state.h * 0.55, Math.floor(state.maxParticles * 0.28), 0.75);
  attachEvents();

  setStatus(hasAudioSupport() ? "Audio: off" : "Audio: unavailable");
  requestAnimationFrame(frame);
})();
