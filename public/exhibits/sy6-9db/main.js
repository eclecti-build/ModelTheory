(() => {
  'use strict';

  const canvas = document.getElementById('c');
  const statusEl = document.getElementById('status');
  const btnSound = document.getElementById('toggleSound');
  const btnReset = document.getElementById('reset');

  const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  if (!ctx) {
    if (statusEl) statusEl.textContent = 'Canvas not available in this browser.';
    return;
  }

  const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t0: performance.now(),
    tick: 0,
    pausedHud: false,
    pointer: {
      x: 0,
      y: 0,
      px: 0,
      py: 0,
      down: false,
      fresh: false,
      speed: 0
    },
    particles: null,
    count: prefersReducedMotion ? 1400 : 3800,
    seed: Math.random() * 1000,
    energy: 0,
    sound: {
      enabled: true,
      muted: false,
      ready: false,
      ctx: null,
      out: null,
      amp: null,
      oscA: null,
      oscB: null,
      oscC: null,
      filt: null,
      delay: null,
      fb: null,
      wet: null,
      lfo: null,
      lfoGain: null
    }
  };

  function setStatus(msg) {
    if (!statusEl) return;
    statusEl.textContent = msg;
  }

  function size() {
    const rect = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.25);
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));

    state.w = w;
    state.h = h;
    state.dpr = dpr;

    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
  }

  function reseed() {
    state.seed = Math.random() * 1000;
    const n = state.count;
    const arr = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const j = i * 4;
      arr[j + 0] = Math.random() * state.w;
      arr[j + 1] = Math.random() * state.h;
      arr[j + 2] = 0;
      arr[j + 3] = 0;
    }
    state.particles = arr;
    ctx.clearRect(0, 0, state.w, state.h);
    setStatus('Ready. Drag to bend the field.');
  }

  function field(x, y, t) {
    const s = 0.0017;
    const nx = x * s;
    const ny = y * s;
    const a = Math.sin(nx * 1.7 + t * 0.42 + state.seed) + Math.cos(ny * 1.3 - t * 0.36);
    const b = Math.sin(ny * 1.9 + t * 0.48) - Math.cos(nx * 1.1 - t * 0.31 + state.seed * 0.7);
    const ang = (a * 1.6 + b * 1.2) * 1.4;
    const fx = Math.cos(ang);
    const fy = Math.sin(ang);
    return [fx, fy];
  }

  function pointerForce(x, y) {
    const p = state.pointer;
    if (!p.fresh) return [0, 0];
    const dx = x - p.x;
    const dy = y - p.y;
    const d2 = dx * dx + dy * dy + 80;
    const strength = (p.down ? 980 : 380) / d2;
    return [-dy * strength, dx * strength];
  }

  function colorFor(speed, t) {
    const s = clamp(speed, 0, 3.2) / 3.2;
    const hue = 190 + 90 * s + 30 * Math.sin(t * 0.2);
    const sat = 80;
    const lig = 62 - 18 * (1 - s);
    const a = 0.18 + 0.18 * s;
    return `hsla(${hue.toFixed(1)}, ${sat}%, ${lig}%, ${a.toFixed(3)})`;
  }

  function step(now) {
    const t = (now - state.t0) * 0.001;
    state.tick++;

    const fade = prefersReducedMotion ? 0.10 : 0.06;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(7, 8, 12, ${fade})`;
    ctx.fillRect(0, 0, state.w, state.h);

    const p = state.pointer;
    const dvx = p.x - p.px;
    const dvy = p.y - p.py;
    p.speed = Math.sqrt(dvx * dvx + dvy * dvy);
    p.px = p.x;
    p.py = p.y;

    const arr = state.particles;
    if (!arr) return;

    const n = state.count;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = 1;
    ctx.beginPath();

    let energy = state.energy * 0.96;
    const drift = prefersReducedMotion ? 0.35 : 0.55;
    const damp = prefersReducedMotion ? 0.86 : 0.90;

    for (let i = 0; i < n; i++) {
      const j = i * 4;
      const x = arr[j + 0];
      const y = arr[j + 1];
      let vx = arr[j + 2];
      let vy = arr[j + 3];

      const f = field(x, y, t);
      const g = pointerForce(x, y);

      vx = vx * damp + (f[0] * drift + g[0]) * 0.92;
      vy = vy * damp + (f[1] * drift + g[1]) * 0.92;

      const nx = x + vx * 1.55;
      const ny = y + vy * 1.55;

      arr[j + 0] = (nx + state.w) % state.w;
      arr[j + 1] = (ny + state.h) % state.h;
      arr[j + 2] = vx;
      arr[j + 3] = vy;

      const sp = Math.sqrt(vx * vx + vy * vy);
      energy += sp * 0.00008;

      if ((i & 7) === 0) {
        ctx.strokeStyle = colorFor(sp, t);
        ctx.stroke();
        ctx.beginPath();
      }

      ctx.moveTo(x, y);
      ctx.lineTo(nx, ny);
    }

    ctx.strokeStyle = colorFor(1.2 + p.speed * 0.015, t);
    ctx.stroke();

    state.energy = clamp(energy, 0, 1);
    if (state.tick % 18 === 0) {
      const hint = p.down ? 'Hold and draw. You are adding a twist.' : 'Drag lightly. Let it settle.';
      const audioHint = !state.sound.enabled
        ? 'Sound off.'
        : !state.sound.ready
          ? 'Tap to unlock sound.'
          : state.sound.muted
            ? 'Muted.'
            : 'Sound on.';
      setStatus(`${hint} ${audioHint}`);
    }

    if (state.sound.enabled && state.sound.ready) {
      updateSound(t);
    }

    p.fresh = p.fresh && p.down;
    requestAnimationFrame(step);
  }

  function safeResumeAudio(ac) {
    if (!ac) return Promise.resolve();
    if (ac.state === 'running') return Promise.resolve();
    return ac.resume().catch(() => {});
  }

  function initSound() {
    if (state.sound.ready) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      setStatus('Sound not supported here. Visual only.');
      state.sound.enabled = false;
      state.sound.ready = false;
      setSoundUI();
      return;
    }

    const ac = new AudioCtx({ latencyHint: 'interactive' });
    state.sound.ctx = ac;

    const out = ac.createGain();
    out.gain.value = 0.0;
    out.connect(ac.destination);

    const amp = ac.createGain();
    amp.gain.value = 0.0;

    const filt = ac.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 1200;
    filt.Q.value = 0.8;

    const delay = ac.createDelay(0.55);
    delay.delayTime.value = 0.18;
    const fb = ac.createGain();
    fb.gain.value = 0.32;
    const wet = ac.createGain();
    wet.gain.value = 0.22;

    delay.connect(fb);
    fb.connect(delay);

    const dry = ac.createGain();
    dry.gain.value = 0.82;

    amp.connect(filt);
    filt.connect(dry);
    filt.connect(delay);
    delay.connect(wet);
    dry.connect(out);
    wet.connect(out);

    const oscA = ac.createOscillator();
    oscA.type = 'sine';
    const oscB = ac.createOscillator();
    oscB.type = 'triangle';
    const oscC = ac.createOscillator();
    oscC.type = 'sawtooth';

    const gA = ac.createGain();
    const gB = ac.createGain();
    const gC = ac.createGain();
    gA.gain.value = 0.55;
    gB.gain.value = 0.35;
    gC.gain.value = 0.12;

    oscA.connect(gA).connect(amp);
    oscB.connect(gB).connect(amp);
    oscC.connect(gC).connect(amp);

    const lfo = ac.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.12;
    const lfoGain = ac.createGain();
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain).connect(filt.frequency);

    oscA.start();
    oscB.start();
    oscC.start();
    lfo.start();

    state.sound.out = out;
    state.sound.amp = amp;
    state.sound.oscA = oscA;
    state.sound.oscB = oscB;
    state.sound.oscC = oscC;
    state.sound.filt = filt;
    state.sound.delay = delay;
    state.sound.fb = fb;
    state.sound.wet = wet;
    state.sound.lfo = lfo;
    state.sound.lfoGain = lfoGain;
    state.sound.ready = true;
  }

  function setSoundUI() {
    if (!btnSound) return;
    if (!state.sound.enabled) {
      btnSound.textContent = 'Sound: off';
      return;
    }
    if (!state.sound.ready) {
      btnSound.textContent = 'Sound: locked';
      return;
    }
    btnSound.textContent = state.sound.muted ? 'Sound: muted' : 'Sound: on';
  }

  function toggleSound() {
    if (state.sound.enabled) {
      state.sound.enabled = false;
      setSoundUI();
      const ac = state.sound.ctx;
      const out = state.sound.out;
      const amp = state.sound.amp;
      if (ac && out && amp) {
        out.gain.cancelScheduledValues(ac.currentTime);
        amp.gain.cancelScheduledValues(ac.currentTime);
        amp.gain.setTargetAtTime(0.0, ac.currentTime, 0.03);
        out.gain.setTargetAtTime(0.0, ac.currentTime, 0.03);
      }
      setStatus('Sound off. Visual only until you turn it on.');
      return;
    }

    state.sound.enabled = true;
    state.sound.muted = false;
    initSound();
    if (!state.sound.ready) return;
    safeResumeAudio(state.sound.ctx).then(() => {
      setSoundUI();
      state.sound.out.gain.setTargetAtTime(0.9, state.sound.ctx.currentTime, 0.04);
      setStatus('Sound on. Drag to play it.');
    });
  }

  function toggleMute() {
    state.sound.enabled = true;
    initSound();
    if (!state.sound.ready) return;
    state.sound.muted = !state.sound.muted;
    setSoundUI();
    const out = state.sound.out;
    if (!out) return;
    const ac = state.sound.ctx;
    const v = state.sound.muted ? 0.0 : 0.9;
    out.gain.cancelScheduledValues(ac.currentTime);
    out.gain.setTargetAtTime(v, ac.currentTime, 0.03);
  }

  function updateSound(t) {
    const ac = state.sound.ctx;
    if (!ac) return;
    const p = state.pointer;
    const w = Math.max(1, state.w);
    const h = Math.max(1, state.h);

    const nx = clamp(p.x / w, 0, 1);
    const ny = clamp(p.y / h, 0, 1);
    const speed = clamp(p.speed, 0, 60);
    const e = clamp(state.energy + speed * 0.006, 0, 1);

    const base = 70 + (1 - ny) * 620;
    const det = (nx - 0.5) * 16;
    const wob = 0.8 + 0.25 * Math.sin(t * 0.6);

    state.sound.oscA.frequency.setTargetAtTime(base * wob, ac.currentTime, 0.02);
    state.sound.oscB.frequency.setTargetAtTime(base * 1.01 * wob, ac.currentTime, 0.02);
    state.sound.oscC.frequency.setTargetAtTime(base * 0.5, ac.currentTime, 0.02);

    state.sound.oscB.detune.setTargetAtTime(det, ac.currentTime, 0.04);
    state.sound.oscC.detune.setTargetAtTime(-det * 2.0, ac.currentTime, 0.04);

    const cutoff = 420 + e * 2200;
    state.sound.filt.frequency.setTargetAtTime(cutoff, ac.currentTime, 0.03);
    state.sound.filt.Q.setTargetAtTime(0.65 + e * 2.2, ac.currentTime, 0.06);

    const wet = 0.10 + e * 0.35;
    state.sound.wet.gain.setTargetAtTime(wet, ac.currentTime, 0.06);
    state.sound.fb.gain.setTargetAtTime(0.25 + e * 0.22, ac.currentTime, 0.08);
    state.sound.delay.delayTime.setTargetAtTime(0.12 + nx * 0.18, ac.currentTime, 0.06);

    const targetAmp = state.sound.muted ? 0.0 : (p.down ? 0.7 : 0.24) * (0.22 + e * 0.78);
    state.sound.amp.gain.setTargetAtTime(targetAmp, ac.currentTime, 0.04);
  }

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    state.pointer.x = clamp(x, 0, rect.width);
    state.pointer.y = clamp(y, 0, rect.height);
    if (state.pointer.down) state.pointer.fresh = true;
  }

  function onPointerDown(e) {
    canvas.setPointerCapture?.(e.pointerId);
    state.pointer.down = true;
    state.pointer.fresh = true;
    onPointerMove(e);

    if (state.sound.enabled) {
      initSound();
      safeResumeAudio(state.sound.ctx).then(() => {
        if (!state.sound.ready) return;
        setSoundUI();
        if (!state.sound.muted) state.sound.out.gain.setTargetAtTime(0.9, state.sound.ctx.currentTime, 0.04);
      });
    }
  }

  function onPointerUp(e) {
    canvas.releasePointerCapture?.(e.pointerId);
    state.pointer.down = false;
  }

  function onKey(e) {
    const k = (e.key || '').toLowerCase();
    if (k === 'r') {
      reseed();
    } else if (k === 'm') {
      toggleMute();
    } else if (k === 'h') {
      state.pausedHud = !state.pausedHud;
      const hud = document.querySelector('.hud');
      if (hud) hud.style.display = state.pausedHud ? 'none' : '';
    }
  }

  function wireUI() {
    canvas.addEventListener('pointermove', onPointerMove, { passive: true });
    canvas.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('keydown', onKey);

    if (btnReset) btnReset.addEventListener('click', reseed);
    if (btnSound) {
      btnSound.addEventListener('click', toggleSound);
    }

    setSoundUI();
  }

  function boot() {
    size();
    state.pointer.x = state.w * 0.5;
    state.pointer.y = state.h * 0.5;
    state.pointer.px = state.pointer.x;
    state.pointer.py = state.pointer.y;
    reseed();
    wireUI();

    setStatus('Ready. Drag to bend the field. Tap once to unlock sound.');
    window.addEventListener('resize', () => {
      const oldW = state.w;
      const oldH = state.h;
      size();
      if (oldW !== state.w || oldH !== state.h) reseed();
    });

    requestAnimationFrame(step);
  }

  boot();
})();
