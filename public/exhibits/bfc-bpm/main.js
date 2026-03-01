/* BFC BPM: logistic-map beat clock. */

(() => {
  const el = {
    canvas: document.getElementById('c'),
    toggle: document.getElementById('toggle'),
    seed: document.getElementById('seed'),
    bpm: document.getElementById('bpm'),
    bpmValue: document.getElementById('bpmValue'),
    r: document.getElementById('r'),
    rValue: document.getElementById('rValue'),
    chaos: document.getElementById('chaos'),
    chaosValue: document.getElementById('chaosValue'),
    vol: document.getElementById('vol'),
    volValue: document.getElementById('volValue'),
    status: document.getElementById('status'),
  };

  /** @returns {number} */
  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = t;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  const cryptoObj = /** @type {Crypto|undefined} */ (globalThis.crypto);

  const state = {
    started: false,
    running: false,
    seed: (cryptoObj && cryptoObj.getRandomValues)
      ? cryptoObj.getRandomValues(new Uint32Array(1))[0] >>> 0
      : hashSeed(String(Math.random())),
    rng: null,
    x: 0.4123,
    r: 3.9,
    bpm: 120,
    chaos: 0.6,
    vol: 0.8,
    step: 0,
    scheduledUntil: 0,
    pulses: [],
    trail: [],
    phaseTrail: [],
  };

  state.rng = mulberry32(state.seed);
  state.x = 0.05 + 0.9 * state.rng();

  function setStatus(msg) {
    el.status.textContent = msg || '';
  }

  function fmt(n, digits = 2) {
    return Number(n).toFixed(digits);
  }

  function setButton() {
    el.toggle.textContent = state.running ? 'Pause' : 'Play';
  }

  function setUIValues() {
    el.bpmValue.textContent = String(state.bpm);
    el.rValue.textContent = fmt(state.r, 3);
    el.chaosValue.textContent = fmt(state.chaos, 2);
    el.volValue.textContent = fmt(state.vol, 2);
  }

  el.bpm.addEventListener('input', () => {
    state.bpm = Number(el.bpm.value);
    setUIValues();
  });
  el.r.addEventListener('input', () => {
    state.r = Number(el.r.value);
    setUIValues();
  });
  el.chaos.addEventListener('input', () => {
    state.chaos = Number(el.chaos.value);
    setUIValues();
  });
  el.vol.addEventListener('input', () => {
    state.vol = Number(el.vol.value);
    setUIValues();
    if (audio.master) audio.master.gain.value = state.vol * 0.9;
  });

  el.seed.addEventListener('click', () => reseed());

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      toggle();
    }
    if (e.code === 'KeyR') reseed();
  });

  function reseed() {
    const s = (cryptoObj && cryptoObj.getRandomValues)
      ? cryptoObj.getRandomValues(new Uint32Array(1))[0] >>> 0
      : hashSeed(String(Math.random()));
    state.seed = s;
    state.rng = mulberry32(state.seed);
    state.x = 0.05 + 0.9 * state.rng();
    state.step = 0;
    state.trail.length = 0;
    state.phaseTrail.length = 0;
    setStatus('New seed.');
    window.setTimeout(() => setStatus(''), 700);
  }

  const audio = {
    ctx: null,
    master: null,
    comp: null,
    noise: null,
  };

  function mkNoiseBuffer(ctx, seconds = 1.0) {
    const n = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * 0.6;
    return buf;
  }

  function ensureAudio() {
    if (audio.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) {
      setStatus('Audio is not available here. Visual mode only.');
      return false;
    }

    audio.ctx = new AC({ latencyHint: 'interactive' });
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = state.vol * 0.9;

    audio.comp = audio.ctx.createDynamicsCompressor();
    audio.comp.threshold.value = -18;
    audio.comp.knee.value = 18;
    audio.comp.ratio.value = 5;
    audio.comp.attack.value = 0.003;
    audio.comp.release.value = 0.14;

    audio.noise = mkNoiseBuffer(audio.ctx, 1.0);

    audio.master.connect(audio.comp);
    audio.comp.connect(audio.ctx.destination);
    return true;
  }

  function envGain(ctx, t0, a, d, peak) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
    return g;
  }

  function kick(t, v) {
    const ctx = audio.ctx;
    const o = ctx.createOscillator();
    const g = envGain(ctx, t, 0.003, 0.19, 0.55 * v);
    o.type = 'sine';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.14);
    o.connect(g);
    g.connect(audio.master);
    o.start(t);
    o.stop(t + 0.22);
  }

  function hat(t, v) {
    const ctx = audio.ctx;
    const s = ctx.createBufferSource();
    s.buffer = audio.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7000;
    hp.Q.value = 0.8;
    const g = envGain(ctx, t, 0.0015, 0.035, 0.28 * v);
    s.connect(hp);
    hp.connect(g);
    g.connect(audio.master);
    s.start(t);
    s.stop(t + 0.06);
  }

  function snare(t, v) {
    const ctx = audio.ctx;
    const s = ctx.createBufferSource();
    s.buffer = audio.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1900;
    bp.Q.value = 0.9;
    const g = envGain(ctx, t, 0.002, 0.11, 0.32 * v);
    s.connect(bp);
    bp.connect(g);
    g.connect(audio.master);
    s.start(t);
    s.stop(t + 0.16);

    const o = ctx.createOscillator();
    const og = envGain(ctx, t, 0.0015, 0.075, 0.15 * v);
    o.type = 'triangle';
    o.frequency.setValueAtTime(210, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.07);
    o.connect(og);
    og.connect(audio.master);
    o.start(t);
    o.stop(t + 0.10);
  }

  function blip(t, v, pitch) {
    const ctx = audio.ctx;
    const o = ctx.createOscillator();
    const g = envGain(ctx, t, 0.002, 0.09, 0.18 * v);
    o.type = 'triangle';
    o.frequency.setValueAtTime(pitch, t);
    o.connect(g);
    g.connect(audio.master);
    o.start(t);
    o.stop(t + 0.11);
  }

  function logisticStep(x, r) {
    const y = r * x * (1 - x);
    return Math.min(0.999999, Math.max(0.000001, y));
  }

  function triggerAt(t, xNow, xNext) {
    const chaos = state.chaos;
    const step16 = state.step % 16;
    const vBase = 0.55 + 0.45 * Math.abs(xNext - xNow);
    const v = clamp01(vBase + (state.rng() - 0.5) * 0.18 * chaos);

    const k = (xNext < (0.14 + 0.05 * chaos)) || (step16 === 0 && xNext < 0.46);
    const s = (step16 === 4 || step16 === 12) ? (xNext < 0.75) : (Math.abs(xNext - 0.5) < (0.018 + 0.02 * chaos));
    const h = (step16 % 2 === 0) ? (xNext > (0.62 - 0.20 * chaos)) : (xNext > (0.85 - 0.10 * chaos));
    const b = (xNext > (0.72 - 0.22 * chaos)) && (Math.abs(xNext - xNow) > (0.06 - 0.03 * chaos));

    if (audio.ctx) {
      if (k) kick(t, 0.95 * v);
      if (s) snare(t, 0.85 * v);
      if (h) hat(t, 0.65 * v);
      if (b) {
        const pitch = 220 + 880 * xNext;
        blip(t, 0.8 * v, pitch);
      }
    }

    const pulse = {
      t: performance.now(),
      k, s, h, b,
      x: xNext,
      step: state.step,
    };
    state.pulses.push(pulse);
    if (state.pulses.length > 60) state.pulses.shift();
  }

  const sched = {
    timer: 0,
    lookAhead: 0.14,
    tickMs: 25,
  };

  function schedule() {
    if (!state.running) return;
    const ctx = audio.ctx;
    if (!ctx) return;

    const now = ctx.currentTime;
    const secondsPerBeat = 60 / Math.max(1, state.bpm);
    const secondsPerStep = secondsPerBeat / 4;
    const target = now + sched.lookAhead;

    if (state.scheduledUntil < now) state.scheduledUntil = now;
    while (state.scheduledUntil < target) {
      const xNow = state.x;
      const xNext = logisticStep(state.x, state.r);
      state.x = xNext;

      triggerAt(state.scheduledUntil, xNow, xNext);

      pushTrail(xNow, xNext);
      state.step += 1;
      state.scheduledUntil += secondsPerStep;
    }
  }

  function pushTrail(xNow, xNext) {
    state.trail.push({ x: xNext, step: state.step, t: performance.now() });
    if (state.trail.length > 420) state.trail.shift();
    state.phaseTrail.push({ x: xNow, y: xNext, t: performance.now() });
    if (state.phaseTrail.length > 540) state.phaseTrail.shift();
  }

  async function startAudioIfNeeded() {
    const ok = ensureAudio();
    if (!ok) return false;
    try {
      if (audio.ctx.state === 'suspended') await audio.ctx.resume();
    } catch (_) {
      /* ignore */
    }
    return true;
  }

  async function toggle() {
    if (!state.started) state.started = true;

    if (!state.running) {
      const ok = await startAudioIfNeeded();
      state.running = ok ? true : false;
      setButton();
      if (state.running) {
        setStatus('');
        const ctx = audio.ctx;
        state.scheduledUntil = ctx.currentTime;
        window.clearInterval(sched.timer);
        sched.timer = window.setInterval(schedule, sched.tickMs);
      }
      return;
    }

    state.running = false;
    setButton();
    window.clearInterval(sched.timer);
    sched.timer = 0;
  }

  el.toggle.addEventListener('click', () => toggle());

  setUIValues();
  setButton();

  // Canvas rendering
  const ctx2d = el.canvas.getContext('2d', { alpha: false, desynchronized: true });
  if (!ctx2d) {
    setStatus('Canvas is not available here. Audio may still work.');
    return;
  }
  const view = { w: 1, h: 1, dpr: 1 };
  function resize() {
    const dpr = Math.max(1, Math.min(2.25, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(el.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(el.canvas.clientHeight * dpr));
    view.w = w; view.h = h; view.dpr = dpr;
    el.canvas.width = w;
    el.canvas.height = h;
    ctx2d.setTransform(1, 0, 0, 1, 0, 0);
    ctx2d.imageSmoothingEnabled = true;
  }
  window.addEventListener('resize', resize, { passive: true });
  resize();

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function draw(nowMs) {
    const w = view.w;
    const h = view.h;
    const t = nowMs * 0.001;

    // Background
    ctx2d.fillStyle = '#070912';
    ctx2d.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.45;
    const baseR = Math.min(w, h) * 0.22;

    // Phase ring
    const bpm = Math.max(1, state.bpm);
    const spb = 60 / bpm;
    const phase = (t / spb) % 1;
    const ringA = baseR * (1.10 + 0.04 * Math.sin(t * 0.7));
    const ringB = baseR * (1.26 + 0.04 * Math.cos(t * 0.9));

    ctx2d.lineWidth = Math.max(1, Math.floor(1.5 * view.dpr));
    ctx2d.strokeStyle = 'rgba(233,236,255,.10)';
    ctx2d.beginPath();
    ctx2d.arc(cx, cy, ringB, 0, Math.PI * 2);
    ctx2d.stroke();

    ctx2d.strokeStyle = 'rgba(145,183,255,.22)';
    ctx2d.beginPath();
    ctx2d.arc(cx, cy, ringA, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * phase);
    ctx2d.stroke();

    // Pulses
    const pulseNow = nowMs;
    const maxAge = 900;
    for (let i = state.pulses.length - 1; i >= 0; i--) {
      const p = state.pulses[i];
      const age = pulseNow - p.t;
      if (age > maxAge) continue;
      const k = 1 - age / maxAge;
      const rr = ringB + (1 - k) * baseR * 0.55;

      const hue = p.k ? 210 : p.s ? 45 : p.h ? 300 : 200;
      const a = 0.20 + 0.40 * k;
      ctx2d.strokeStyle = `hsla(${hue}, 95%, 70%, ${a})`;
      ctx2d.lineWidth = (1 + 2.2 * k) * view.dpr;
      ctx2d.beginPath();
      ctx2d.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx2d.stroke();
    }

    // Logistic trail (x over time)
    const left = w * 0.08;
    const right = w * 0.92;
    const top = h * 0.08;
    const mid = h * 0.66;

    ctx2d.strokeStyle = 'rgba(233,236,255,.10)';
    ctx2d.lineWidth = 1 * view.dpr;
    ctx2d.beginPath();
    ctx2d.moveTo(left, mid);
    ctx2d.lineTo(right, mid);
    ctx2d.stroke();

    const n = state.trail.length;
    if (n > 2) {
      ctx2d.lineWidth = 1.3 * view.dpr;
      ctx2d.beginPath();
      for (let i = 0; i < n; i++) {
        const tt = i / (n - 1);
        const px = lerp(left, right, tt);
        const py = lerp(mid + (h * 0.16), mid - (h * 0.16), state.trail[i].x);
        if (i === 0) ctx2d.moveTo(px, py);
        else ctx2d.lineTo(px, py);
      }
      ctx2d.strokeStyle = 'rgba(145,183,255,.35)';
      ctx2d.stroke();

      for (let i = Math.max(0, n - 120); i < n; i++) {
        const tt = i / (n - 1);
        const px = lerp(left, right, tt);
        const py = lerp(mid + (h * 0.16), mid - (h * 0.16), state.trail[i].x);
        const a = (i - (n - 120)) / 120;
        ctx2d.fillStyle = `rgba(255,211,122, ${0.02 + 0.10 * a})`;
        ctx2d.fillRect(px - 1 * view.dpr, py - 1 * view.dpr, 2 * view.dpr, 2 * view.dpr);
      }
    }

    // Phase portrait (x_n vs x_{n+1})
    const boxW = Math.min(w * 0.36, 520 * view.dpr);
    const boxH = boxW;
    const bx = w * 0.08;
    const by = top;

    ctx2d.fillStyle = 'rgba(7,9,18,.35)';
    ctx2d.strokeStyle = 'rgba(233,236,255,.12)';
    ctx2d.lineWidth = 1 * view.dpr;
    roundRect(ctx2d, bx, by, boxW, boxH, 14 * view.dpr, true, true);

    ctx2d.save();
    ctx2d.beginPath();
    roundRect(ctx2d, bx, by, boxW, boxH, 14 * view.dpr, false, false);
    ctx2d.clip();

    const m = state.phaseTrail.length;
    for (let i = 0; i < m; i++) {
      const p = state.phaseTrail[i];
      const tt = i / Math.max(1, m - 1);
      const px = bx + p.x * boxW;
      const py = by + (1 - p.y) * boxH;
      const a = 0.03 + 0.22 * Math.pow(tt, 1.7);
      ctx2d.fillStyle = `rgba(145,183,255, ${a})`;
      ctx2d.fillRect(px, py, 1.2 * view.dpr, 1.2 * view.dpr);
    }

    ctx2d.restore();

    // Labels
    ctx2d.fillStyle = 'rgba(233,236,255,.70)';
    ctx2d.font = `${12 * view.dpr}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
    ctx2d.textBaseline = 'top';
    ctx2d.fillText(`seed ${state.seed.toString(16).padStart(8, '0')}`, bx + 12 * view.dpr, by + 10 * view.dpr);
    ctx2d.fillText(`r ${state.r.toFixed(3)}  x ${state.x.toFixed(4)}`, bx + 12 * view.dpr, by + 28 * view.dpr);

    const rightBoxW = Math.min(w * 0.40, 620 * view.dpr);
    const rx = w - rightBoxW - w * 0.08;
    const ry = top;
    const rh = boxH;
    ctx2d.fillStyle = 'rgba(7,9,18,.26)';
    ctx2d.strokeStyle = 'rgba(233,236,255,.10)';
    roundRect(ctx2d, rx, ry, rightBoxW, rh, 14 * view.dpr, true, true);

    ctx2d.fillStyle = 'rgba(233,236,255,.70)';
    ctx2d.fillText(`bpm ${state.bpm}  chaos ${state.chaos.toFixed(2)}`, rx + 12 * view.dpr, ry + 10 * view.dpr);

    // Small barcode of recent triggers
    const barY = ry + 44 * view.dpr;
    const barH = rh - 62 * view.dpr;
    const pad = 14 * view.dpr;
    const barX0 = rx + pad;
    const barX1 = rx + rightBoxW - pad;
    const barW = barX1 - barX0;
    const cols = 48;
    const colW = barW / cols;
    const rows = [
      { key: 'k', hue: 210 },
      { key: 's', hue: 45 },
      { key: 'h', hue: 300 },
      { key: 'b', hue: 170 },
    ];
    const rowH = barH / rows.length;

    const pp = state.pulses.slice(-cols);
    for (let rI = 0; rI < rows.length; rI++) {
      const y0 = barY + rI * rowH;
      ctx2d.fillStyle = 'rgba(233,236,255,.06)';
      ctx2d.fillRect(barX0, y0, barW, Math.max(1, rowH - 2 * view.dpr));
      for (let cI = 0; cI < cols; cI++) {
        const p = pp[cI];
        if (!p) continue;
        const on = p[rows[rI].key];
        if (!on) continue;
        const x0 = barX0 + cI * colW;
        const a = 0.25 + 0.55 * clamp01(0.3 + 0.9 * p.x);
        ctx2d.fillStyle = `hsla(${rows[rI].hue}, 92%, 70%, ${a})`;
        ctx2d.fillRect(x0, y0, Math.max(1, colW - 1 * view.dpr), Math.max(1, rowH - 2 * view.dpr));
      }
    }

    requestAnimationFrame(draw);
  }

  function roundRect(g, x, y, w, h, r, fill, stroke) {
    const rr = Math.max(1, Math.min(r, Math.min(w, h) / 2));
    g.beginPath();
    g.moveTo(x + rr, y);
    g.arcTo(x + w, y, x + w, y + h, rr);
    g.arcTo(x + w, y + h, x, y + h, rr);
    g.arcTo(x, y + h, x, y, rr);
    g.arcTo(x, y, x + w, y, rr);
    g.closePath();
    if (fill) g.fill();
    if (stroke) g.stroke();
  }

  requestAnimationFrame(draw);
})();
