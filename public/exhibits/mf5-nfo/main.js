(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const state = {
    dpr: 1,
    w: 0,
    h: 0,
    t0: performance.now(),
    pointerDown: false,
    last: null,
    ink: [],
    seeds: [],
    field: new Float32Array(0),
    fieldW: 0,
    fieldH: 0,
    audio: null,
    awake: false,
    reducedMotion:
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    state.dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    state.w = Math.max(1, Math.floor(width * state.dpr));
    state.h = Math.max(1, Math.floor(height * state.dpr));
    canvas.width = state.w;
    canvas.height = state.h;

    const targetCells = 180;
    const aspect = state.w / state.h;
    const fw = Math.floor(targetCells * Math.sqrt(aspect));
    const fh = Math.floor(targetCells / Math.sqrt(aspect));
    state.fieldW = clamp(fw, 120, 260);
    state.fieldH = clamp(fh, 120, 260);
    state.field = new Float32Array(state.fieldW * state.fieldH);
  }

  function reset() {
    state.ink.length = 0;
    state.seeds.length = 0;
    state.field.fill(0);
  }

  function toField(x, y) {
    const fx = clamp(Math.floor((x / state.w) * state.fieldW), 0, state.fieldW - 1);
    const fy = clamp(Math.floor((y / state.h) * state.fieldH), 0, state.fieldH - 1);
    return { fx, fy };
  }

  function addSeed(x, y, strength) {
    const { fx, fy } = toField(x, y);
    state.seeds.push({
      x,
      y,
      fx,
      fy,
      s: strength,
      phase: Math.random() * Math.PI * 2,
      hue: 200 + Math.random() * 120,
    });
  }

  function ensureAudio() {
    if (state.audio) return state.audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;

    const ac = new AC();
    const master = ac.createGain();
    master.gain.value = 0.0;
    master.connect(ac.destination);

    const noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    {
      const d = noiseBuf.getChannelData(0);
      let x = 0;
      for (let i = 0; i < d.length; i++) {
        x = (x + (Math.random() * 2 - 1) * 0.08) * 0.985;
        d[i] = x;
      }
    }

    const noise = () => {
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      return src;
    };

    const limiter = ac.createDynamicsCompressor();
    limiter.threshold.value = -18;
    limiter.knee.value = 18;
    limiter.ratio.value = 10;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.12;
    limiter.connect(master);

    const bus = ac.createGain();
    bus.gain.value = 0.9;
    bus.connect(limiter);

    state.audio = {
      ac,
      master,
      bus,
      noise,
      voices: [],
      wake() {
        const t = ac.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setTargetAtTime(0.75, t, 0.04);
      },
      sleep() {
        const t = ac.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setTargetAtTime(0.0, t, 0.08);
      },
      ping(freq, bright = 0.2) {
        const t = ac.currentTime;
        const osc = ac.createOscillator();
        const g = ac.createGain();
        const f = ac.createBiquadFilter();
        const n = noise();
        const ng = ac.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);

        f.type = "bandpass";
        f.frequency.setValueAtTime(freq * 1.6, t);
        f.Q.setValueAtTime(8 + bright * 14, t);

        g.gain.setValueAtTime(0.00001, t);
        g.gain.exponentialRampToValueAtTime(0.12 + bright * 0.12, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.00001, t + 0.32 + bright * 0.12);

        ng.gain.setValueAtTime(0.00001, t);
        ng.gain.exponentialRampToValueAtTime(0.04 * bright, t + 0.01);
        ng.gain.exponentialRampToValueAtTime(0.00001, t + 0.22);

        osc.connect(g);
        n.connect(f);
        f.connect(ng);
        const mix = ac.createGain();
        mix.gain.value = 1.0;
        g.connect(mix);
        ng.connect(mix);
        mix.connect(state.audio.bus);

        osc.start(t);
        n.start(t);
        osc.stop(t + 0.6);
        n.stop(t + 0.6);
      },
    };

    return state.audio;
  }

  function scaleFreq(x) {
    const base = 55;
    const steps = [0, 2, 3, 5, 7, 10];
    const span = 6;
    const u = clamp(x / state.w, 0, 1);
    const o = Math.floor(u * span);
    const s = steps[Math.floor(u * steps.length) % steps.length];
    const cents = (u * 1200) % 200;
    const f = base * Math.pow(2, o) * Math.pow(2, s / 12) * Math.pow(2, cents / 1200);
    return f;
  }

  function onPointerDown(e) {
    state.pointerDown = true;
    const p = getPos(e);
    state.last = p;
    state.ink.push({ x: p.x, y: p.y, t: performance.now() });

    const a = ensureAudio();
    if (a) {
      if (a.ac.state === "suspended") a.ac.resume().catch(() => {});
      a.wake();
      state.awake = true;
      a.ping(scaleFreq(p.x), 0.22);
    }
    addSeed(p.x, p.y, 1.0);
  }

  function onPointerMove(e) {
    if (!state.pointerDown) return;
    const p = getPos(e);
    if (!state.last) state.last = p;
    const dx = p.x - state.last.x;
    const dy = p.y - state.last.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1.5 * state.dpr) return;

    state.ink.push({ x: p.x, y: p.y, t: performance.now() });

    const stride = 10 * state.dpr;
    const n = Math.max(1, Math.floor(dist / stride));
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      const x = state.last.x + dx * u;
      const y = state.last.y + dy * u;
      addSeed(x, y, 0.6);
    }

    const a = state.audio;
    if (a && state.awake && Math.random() < 0.12) {
      a.ping(scaleFreq(p.x), 0.12 + clamp(dist / (80 * state.dpr), 0, 0.25));
    }

    state.last = p;
  }

  function onPointerUp() {
    state.pointerDown = false;
    state.last = null;
  }

  function getPos(e) {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * state.dpr;
    const y = (e.clientY - r.top) * state.dpr;
    return { x, y };
  }

  function stepField(dt) {
    const fw = state.fieldW;
    const fh = state.fieldH;
    const f = state.field;

    for (let i = 0; i < state.seeds.length; i++) {
      const s = state.seeds[i];
      s.phase += dt * (0.7 + (i % 7) * 0.03);
      const pulse = 0.5 + 0.5 * Math.sin(s.phase);
      const amt = (0.008 + 0.006 * pulse) * s.s;
      const idx = s.fy * fw + s.fx;
      f[idx] = clamp(f[idx] + amt, -1.5, 1.5);
    }

    const blur = 0.18;
    const decay = 0.994;
    for (let y = 1; y < fh - 1; y++) {
      let row = y * fw;
      for (let x = 1; x < fw - 1; x++) {
        const i = row + x;
        const v = f[i];
        const n =
          (f[i - 1] + f[i + 1] + f[i - fw] + f[i + fw]) * 0.25;
        f[i] = (v * (1 - blur) + n * blur) * decay;
      }
    }
  }

  function draw(t) {
    const now = t;
    const dt = Math.min(0.05, (now - state.t0) / 1000);
    state.t0 = now;

    if (!state.reducedMotion) stepField(dt);

    ctx.fillStyle = "#07080c";
    ctx.fillRect(0, 0, state.w, state.h);

    const fw = state.fieldW;
    const fh = state.fieldH;
    const cellW = state.w / fw;
    const cellH = state.h / fh;

    ctx.globalCompositeOperation = "lighter";
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const v = state.field[y * fw + x];
        if (Math.abs(v) < 0.02) continue;
        const a = clamp(Math.abs(v) * 0.9, 0, 0.7);
        const hue = v > 0 ? 206 : 320;
        ctx.fillStyle = `hsla(${hue}, 82%, 62%, ${a})`;
        ctx.fillRect(x * cellW, y * cellH, cellW + 1, cellH + 1);
      }
    }
    ctx.globalCompositeOperation = "source-over";

    const tail = 900;
    const tCut = performance.now() - tail;
    let start = 0;
    for (let i = state.ink.length - 1; i >= 0; i--) {
      if (state.ink[i].t < tCut) {
        start = i;
        break;
      }
    }

    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    let moved = false;
    for (let i = start; i < state.ink.length; i++) {
      const p = state.ink[i];
      if (!moved) {
        ctx.moveTo(p.x, p.y);
        moved = true;
      } else {
        ctx.lineTo(p.x, p.y);
      }
    }
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 2.2 * state.dpr;
    ctx.stroke();

    if (state.audio && state.awake && !state.pointerDown) {
      const a = state.audio;
      if (a.ac && a.ac.state === "running" && Math.random() < 0.0035) {
        const s = state.seeds[(Math.random() * state.seeds.length) | 0];
        if (s) a.ping(scaleFreq(s.x), 0.08);
      }
    }

    requestAnimationFrame(draw);
  }

  function onKeyDown(e) {
    if (e.key === "r" || e.key === "R") {
      reset();
      const a = state.audio;
      if (a && state.awake) a.ping(110, 0.12);
    }
  }

  function boot() {
    resize();
    reset();

    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", resize);

    requestAnimationFrame(draw);
  }

  boot();
})();

