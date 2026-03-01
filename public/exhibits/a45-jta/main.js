(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const TAU = Math.PI * 2;

  const canvas = $('#c');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  if (!ctx) return;

  const els = {
    clear: $('#btn-clear'),
    reseed: $('#btn-reseed'),
    pause: $('#btn-pause'),
    audio: $('#btn-audio'),
    threads: $('#threads'),
    speed: $('#speed'),
    fade: $('#fade'),
    stir: $('#stir'),
    threadsVal: $('#threadsVal'),
    speedVal: $('#speedVal'),
    fadeVal: $('#fadeVal'),
    stirVal: $('#stirVal'),
  };

  const STORE_KEY = 'a45-jta.pulse-field.v1';
  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t0: performance.now(),
    last: performance.now(),
    paused: false,
    seed: (Math.random() * 0xffffffff) >>> 0,
    threads: 1200,
    speed: 110,
    fade: 18,
    stir: 55,
    agents: [],
    pulses: [],
    pointer: { down: false, x: 0, y: 0, px: 0, py: 0, id: null },
    activity: 0,
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object') {
        if (Number.isFinite(obj.threads)) state.threads = clamp(obj.threads, 150, 3500);
        if (Number.isFinite(obj.speed)) state.speed = clamp(obj.speed, 10, 240);
        if (Number.isFinite(obj.fade)) state.fade = clamp(obj.fade, 2, 60);
        if (Number.isFinite(obj.stir)) state.stir = clamp(obj.stir, 0, 100);
      }
    } catch {
      // ignore
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(
        STORE_KEY,
        JSON.stringify({
          threads: state.threads,
          speed: state.speed,
          fade: state.fade,
          stir: state.stir,
        })
      );
    } catch {
      // ignore
    }
  }

  function syncUI() {
    els.threads.value = String(state.threads);
    els.speed.value = String(state.speed);
    els.fade.value = String(state.fade);
    els.stir.value = String(state.stir);

    els.threadsVal.textContent = String(state.threads);
    els.speedVal.textContent = String(state.speed);
    els.fadeVal.textContent = String(state.fade);
    els.stirVal.textContent = String(state.stir);
  }

  function setThreadCount(n) {
    const target = clamp(n | 0, 150, 3500);
    state.threads = target;
    const a = state.agents;
    if (a.length > target) {
      a.length = target;
    } else {
      const add = target - a.length;
      for (let i = 0; i < add; i++) a.push(makeAgent());
    }
  }

  function reseed() {
    state.seed = (Math.random() * 0xffffffff) >>> 0;
    state.pulses.length = 0;
    for (let i = 0; i < state.agents.length; i++) state.agents[i] = makeAgent();
    clearCanvas(true);
  }

  function clearCanvas(hard) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = hard ? '#05060a' : 'rgba(5,6,10,1)';
    ctx.fillRect(0, 0, state.w, state.h);
    ctx.restore();
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));

    state.dpr = dpr;
    state.w = w;
    state.h = h;
    canvas.width = w;
    canvas.height = h;
    clearCanvas(true);
  }

  function hash2i(x, y, seed) {
    let h = (seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263)) >>> 0;
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967295;
  }

  function valueNoise(x, y, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;

    const u = smoothstep(xf);
    const v = smoothstep(yf);

    const a = hash2i(xi, yi, seed);
    const b = hash2i(xi + 1, yi, seed);
    const c = hash2i(xi, yi + 1, seed);
    const d = hash2i(xi + 1, yi + 1, seed);

    const ab = lerp(a, b, u);
    const cd = lerp(c, d, u);
    return lerp(ab, cd, v);
  }

  function fbm(x, y, seed) {
    let amp = 0.55;
    let freq = 1;
    let sum = 0;
    let norm = 0;
    for (let i = 0; i < 4; i++) {
      sum += amp * valueNoise(x * freq, y * freq, (seed + i * 1013) >>> 0);
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / norm;
  }

  function baseFieldAngle(x, y, t) {
    const s = 0.00225;
    const tt = t * 0.00008;
    const n = fbm(x * s + tt * 13.0, y * s - tt * 7.0, state.seed);
    const m = fbm(x * s * 0.5 - tt * 5.0, y * s * 0.5 + tt * 9.0, (state.seed ^ 0x9e3779b9) >>> 0);
    const a = (n * 0.75 + m * 0.25) * TAU;
    return a;
  }

  function fieldVector(x, y, t) {
    const a = baseFieldAngle(x, y, t);
    let vx = Math.cos(a);
    let vy = Math.sin(a);

    let stirVx = 0;
    let stirVy = 0;
    const pulses = state.pulses;
    for (let i = 0; i < pulses.length; i++) {
      const p = pulses[i];
      const dx = x - p.x;
      const dy = y - p.y;
      const rr = p.r;
      const d2 = dx * dx + dy * dy;
      if (d2 > rr * rr) continue;
      const d = Math.sqrt(d2) + 1e-6;
      const fall = 1 - d / rr;
      const s = p.s * fall * fall;
      const nx = dx / d;
      const ny = dy / d;
      stirVx += (-ny) * s;
      stirVy += (nx) * s;
      stirVx += (-nx) * s * 0.18;
      stirVy += (-ny) * s * 0.18;
    }

    vx += stirVx;
    vy += stirVy;
    const mag = Math.hypot(vx, vy) || 1;
    return { vx: vx / mag, vy: vy / mag };
  }

  function makeAgent() {
    const x = Math.random() * state.w;
    const y = Math.random() * state.h;
    const hue = (hash2i((x * 0.1) | 0, (y * 0.1) | 0, state.seed) * 360) | 0;
    const w = 0.65 + Math.random() * 1.6;
    return { x, y, px: x, py: y, vx: 0, vy: 0, hue, w, life: 80 + Math.random() * 250 };
  }

  function addPulse(x, y, strength, radius) {
    const s = strength;
    const r = radius;
    state.pulses.push({ x, y, s, r, ttl: 1 });
    if (state.pulses.length > 24) state.pulses.shift();
  }

  function tickPulses(dt) {
    const pulses = state.pulses;
    for (let i = pulses.length - 1; i >= 0; i--) {
      pulses[i].ttl -= dt * 0.75;
      pulses[i].s *= 1 - dt * 1.25;
      if (pulses[i].ttl <= 0.02 || pulses[i].s <= 0.002) pulses.splice(i, 1);
    }
  }

  function step(dt, now) {
    const fadeAlpha = clamp(0.16 / state.fade, 0.0015, 0.09);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(5,6,10,${fadeAlpha})`;
    ctx.fillRect(0, 0, state.w, state.h);
    ctx.restore();

    tickPulses(dt);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const sp = state.speed * dt;
    const agents = state.agents;
    let activity = 0;
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      a.px = a.x;
      a.py = a.y;

      const v = fieldVector(a.x, a.y, now);
      a.vx = lerp(a.vx, v.vx, 0.28);
      a.vy = lerp(a.vy, v.vy, 0.28);

      const sx = a.vx * sp;
      const sy = a.vy * sp;
      a.x += sx;
      a.y += sy;
      activity += Math.abs(sx) + Math.abs(sy);

      a.life -= 1;
      const margin = 10 * state.dpr;
      if (a.life <= 0 || a.x < -margin || a.y < -margin || a.x > state.w + margin || a.y > state.h + margin) {
        agents[i] = makeAgent();
        continue;
      }

      const dx = a.x - a.px;
      const dy = a.y - a.py;
      const d = Math.hypot(dx, dy);
      if (d < 0.05) continue;

      const hue = (a.hue + (now * 0.004) + d * 6) % 360;
      const alpha = clamp(0.08 + d * 0.02, 0.06, 0.22);
      ctx.strokeStyle = `hsla(${hue.toFixed(1)}, 92%, 66%, ${alpha})`;
      ctx.lineWidth = a.w * state.dpr;

      ctx.beginPath();
      ctx.moveTo(a.px, a.py);
      ctx.lineTo(a.x, a.y);
      ctx.stroke();
    }
    ctx.restore();

    state.activity = lerp(state.activity, activity / Math.max(1, agents.length), 0.08);
  }

  function setPaused(p) {
    state.paused = p;
    els.pause.setAttribute('aria-pressed', p ? 'true' : 'false');
    els.pause.textContent = p ? 'Resume' : 'Pause';
    if (!p) {
      state.last = performance.now();
      requestAnimationFrame(loop);
    }
  }

  function loop(now) {
    if (state.paused) return;
    const dt = clamp((now - state.last) / 1000, 0, 0.033);
    state.last = now;
    step(dt, now);
    audioTick();
    requestAnimationFrame(loop);
  }

  function setLabel(el, v) {
    el.textContent = String(v);
  }

  function bindUI() {
    const onRange = (key, min, max, valEl, onAfter) => (e) => {
      const v = clamp(parseFloat(e.target.value), min, max);
      state[key] = v;
      setLabel(valEl, Math.round(v));
      if (onAfter) onAfter(v);
      savePrefs();
    };

    els.threads.addEventListener('input', onRange('threads', 150, 3500, els.threadsVal, (v) => setThreadCount(v)));
    els.speed.addEventListener('input', onRange('speed', 10, 240, els.speedVal));
    els.fade.addEventListener('input', onRange('fade', 2, 60, els.fadeVal));
    els.stir.addEventListener('input', onRange('stir', 0, 100, els.stirVal));

    els.clear.addEventListener('click', () => clearCanvas(true));
    els.reseed.addEventListener('click', () => reseed());
    els.pause.addEventListener('click', () => setPaused(!state.paused));
    els.audio.addEventListener('click', () => toggleAudio());
  }

  function pxFromEvent(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) * state.dpr,
      y: (ev.clientY - rect.top) * state.dpr,
    };
  }

  function bindPointer() {
    canvas.addEventListener('pointerdown', (ev) => {
      canvas.setPointerCapture(ev.pointerId);
      const p = pxFromEvent(ev);
      state.pointer.down = true;
      state.pointer.id = ev.pointerId;
      state.pointer.x = p.x;
      state.pointer.y = p.y;
      state.pointer.px = p.x;
      state.pointer.py = p.y;

      const strength = (state.stir / 100) * 1.35;
      addPulse(p.x, p.y, strength, (80 + state.stir * 2.3) * state.dpr);
      if (audioEnabled()) tryStartAudio();
    });

    canvas.addEventListener('pointermove', (ev) => {
      if (!state.pointer.down) return;
      const p = pxFromEvent(ev);
      const dx = p.x - state.pointer.x;
      const dy = p.y - state.pointer.y;
      state.pointer.px = state.pointer.x;
      state.pointer.py = state.pointer.y;
      state.pointer.x = p.x;
      state.pointer.y = p.y;

      const dist = Math.hypot(dx, dy);
      const strength = (state.stir / 100) * clamp(dist / (18 * state.dpr), 0.15, 1.25) * 1.55;
      addPulse(p.x, p.y, strength, (70 + state.stir * 2.0) * state.dpr);

      if (dist > 6 * state.dpr) {
        for (let i = 0; i < 6; i++) {
          const a = state.agents[(Math.random() * state.agents.length) | 0];
          a.x = p.x + (Math.random() - 0.5) * 30 * state.dpr;
          a.y = p.y + (Math.random() - 0.5) * 30 * state.dpr;
          a.life = 60 + Math.random() * 180;
        }
      }
    });

    const end = () => {
      state.pointer.down = false;
      state.pointer.id = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('lostpointercapture', end);
  }

  function bindKeys() {
    window.addEventListener('keydown', (ev) => {
      const k = ev.key.toLowerCase();
      if (k === ' ') {
        ev.preventDefault();
        setPaused(!state.paused);
        return;
      }
      if (k === 'c') {
        clearCanvas(true);
        return;
      }
      if (k === 'r') {
        reseed();
        return;
      }
      if (k === 'm') {
        toggleAudio();
        return;
      }
    });
  }

  // Audio
  let audio = null;

  function audioEnabled() {
    return els.audio.getAttribute('aria-pressed') === 'true';
  }

  function setAudioButton(on) {
    els.audio.setAttribute('aria-pressed', on ? 'true' : 'false');
    els.audio.textContent = on ? 'On' : 'Off';
  }

  function tryStartAudio() {
    if (audio && audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
    if (audio) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctxA = new Ctx();
      const master = ctxA.createGain();
      master.gain.value = 0.0;
      master.connect(ctxA.destination);

      const noiseBuf = ctxA.createBuffer(1, ctxA.sampleRate, ctxA.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let n = 0x12345678;
      for (let i = 0; i < data.length; i++) {
        n ^= n << 13;
        n ^= n >>> 17;
        n ^= n << 5;
        data[i] = ((n >>> 0) / 4294967295) * 2 - 1;
      }
      const noise = ctxA.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;

      const band = ctxA.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 220;
      band.Q.value = 2.2;

      const hiss = ctxA.createGain();
      hiss.gain.value = 0.18;

      noise.connect(band);
      band.connect(hiss);
      hiss.connect(master);
      noise.start();

      const osc = ctxA.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 66;
      const oscGain = ctxA.createGain();
      oscGain.gain.value = 0.0;
      osc.connect(oscGain);
      oscGain.connect(master);
      osc.start();

      audio = {
        ctx: ctxA,
        master,
        band,
        hiss,
        osc,
        oscGain,
        target: 0,
      };
    } catch {
      audio = null;
    }
  }

  function toggleAudio() {
    const on = !audioEnabled();
    setAudioButton(on);
    if (on) {
      tryStartAudio();
      if (audio && audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
    } else {
      if (audio) {
        audio.master.gain.setTargetAtTime(0.0, audio.ctx.currentTime, 0.03);
      }
    }
  }

  function audioTick() {
    if (!audioEnabled()) return;
    if (!audio) return;
    const ctxA = audio.ctx;
    if (!ctxA) return;

    const a = clamp(state.activity * 0.9 + state.pulses.length * 0.06, 0, 1);
    audio.target = lerp(audio.target, a, 0.08);

    const now = ctxA.currentTime;
    const level = 0.03 + audio.target * 0.11;
    audio.master.gain.setTargetAtTime(level, now, 0.06);

    const f = 180 + audio.target * 840;
    audio.band.frequency.setTargetAtTime(f, now, 0.08);

    const bass = 52 + audio.target * 56;
    audio.osc.frequency.setTargetAtTime(bass, now, 0.1);
    audio.oscGain.gain.setTargetAtTime(0.004 + audio.target * 0.03, now, 0.08);
  }

  // Init
  loadPrefs();
  resize();
  setThreadCount(state.threads);
  syncUI();
  bindUI();
  bindPointer();
  bindKeys();
  setAudioButton(false);
  clearCanvas(true);
  requestAnimationFrame((t) => {
    state.last = t;
    loop(t);
  });

  window.addEventListener('resize', () => {
    resize();
    for (let i = 0; i < state.agents.length; i++) {
      state.agents[i].x = Math.random() * state.w;
      state.agents[i].y = Math.random() * state.h;
      state.agents[i].px = state.agents[i].x;
      state.agents[i].py = state.agents[i].y;
    }
  });
})();
