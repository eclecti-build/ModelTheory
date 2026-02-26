(() => {
  'use strict';

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

  const canvas = /** @type {HTMLCanvasElement} */ ($('#c'));
  const hud = $('#hud');
  const kernelSel = /** @type {HTMLSelectElement} */ ($('#kernel'));
  const voicesRange = /** @type {HTMLInputElement} */ ($('#voices'));
  const tempoRange = /** @type {HTMLInputElement} */ ($('#tempo'));
  const muteBtn = /** @type {HTMLButtonElement} */ ($('#mute'));

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  if (!ctx) throw new Error('2D canvas not supported');

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;

  function nowMs() {
    return performance.now();
  }

  function fmtPct(x) {
    return `${Math.round(x * 100)}%`;
  }

  function angleWrap(a) {
    a %= TAU;
    return a < 0 ? a + TAU : a;
  }

  function angleDist(a, b) {
    const d = Math.abs(angleWrap(a) - angleWrap(b));
    return Math.min(d, TAU - d);
  }

  function hash32(x) {
    x |= 0;
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b);
    x ^= x >>> 16;
    return x >>> 0;
  }

  function makeRng(seed) {
    let s = seed >>> 0;
    return {
      nextU32() {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return (t ^ (t >>> 14)) >>> 0;
      },
      next01() {
        return (this.nextU32() >>> 8) / 0x01000000;
      },
    };
  }

  const storageKey = 'mt:5al-qd7:state';
  const defaults = {
    kernel: 'gaussian',
    voices: 240,
    tempo: 38,
    muted: false,
    focusAngle: 0.0,
    focusWidth: 0.62,
    seed: 0,
  };

  /** @type {typeof defaults} */
  let state = { ...defaults };
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) state = { ...state, ...JSON.parse(raw) };
  } catch {
    // ignore
  }

  if (!state.seed) {
    const b = new Uint32Array(1);
    crypto.getRandomValues(b);
    state.seed = b[0] >>> 0;
  }

  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // ignore
    }
  }

  kernelSel.value = state.kernel;
  voicesRange.value = String(state.voices);
  tempoRange.value = String(state.tempo);
  muteBtn.setAttribute('aria-pressed', state.muted ? 'true' : 'false');

  let dpr = 1;
  let w = 0;
  let h = 0;

  function resize() {
    dpr = clamp(Math.floor(window.devicePixelRatio || 1), 1, 3);
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize, { passive: true });
  resize();

  /** @type {{a:number,f:number,p:number,j:number}[]} */
  let agents = [];
  let rng = makeRng(state.seed);

  function rebuildAgents(n) {
    rng = makeRng(state.seed);
    agents = [];
    const base = 0.45 + 0.08 * rng.next01();
    for (let i = 0; i < n; i++) {
      const t = (i + rng.next01() * 0.25) / n;
      const a = t * TAU;
      const f = base + 0.65 * rng.next01() + 0.2 * Math.sin(a * 3.0 + rng.next01() * 2);
      const p = TAU * rng.next01();
      const j = (rng.next01() * 2 - 1) * 0.06;
      agents.push({ a, f, p, j });
    }
  }

  rebuildAgents(state.voices);

  const focus = {
    angle: Number(state.focusAngle) || 0.0,
    width: clamp(Number(state.focusWidth) || 0.62, 0.08, Math.PI),
    dragging: false,
  };

  const history = {
    buf: new Float32Array(240),
    i: 0,
    push(v) {
      this.buf[this.i] = v;
      this.i = (this.i + 1) % this.buf.length;
    },
    at(k) {
      const j = (this.i + k) % this.buf.length;
      return this.buf[j];
    },
  };

  const audio = {
    started: false,
    muted: !!state.muted,
    ctx: /** @type {AudioContext | null} */ (null),
    master: /** @type {GainNode | null} */ (null),
    a: /** @type {OscillatorNode | null} */ (null),
    aGain: /** @type {GainNode | null} */ (null),
    b: /** @type {OscillatorNode | null} */ (null),
    bGain: /** @type {GainNode | null} */ (null),
    lfo: /** @type {OscillatorNode | null} */ (null),
    lfoGain: /** @type {GainNode | null} */ (null),
    filter: /** @type {BiquadFilterNode | null} */ (null),
  };

  function audioStart() {
    if (audio.started) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const actx = new AC();
    actx.resume?.();
    const master = actx.createGain();
    master.gain.value = audio.muted ? 0 : 0.22;
    master.connect(actx.destination);

    const filter = actx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 950;
    filter.Q.value = 0.9;
    filter.connect(master);

    const a = actx.createOscillator();
    a.type = 'sine';
    a.frequency.value = 110;
    const aGain = actx.createGain();
    aGain.gain.value = 0.55;
    a.connect(aGain);
    aGain.connect(filter);

    const b = actx.createOscillator();
    b.type = 'triangle';
    b.frequency.value = 165;
    const bGain = actx.createGain();
    bGain.gain.value = 0.0;
    b.connect(bGain);
    bGain.connect(filter);

    const lfo = actx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.17;
    const lfoGain = actx.createGain();
    lfoGain.gain.value = 14;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    a.start();
    b.start();
    lfo.start();

    audio.started = true;
    audio.ctx = actx;
    audio.master = master;
    audio.a = a;
    audio.aGain = aGain;
    audio.b = b;
    audio.bGain = bGain;
    audio.lfo = lfo;
    audio.lfoGain = lfoGain;
    audio.filter = filter;
  }

  function audioSetMuted(m) {
    audio.muted = m;
    state.muted = m;
    muteBtn.setAttribute('aria-pressed', m ? 'true' : 'false');
    persist();
    if (audio.master && audio.ctx) {
      const t = audio.ctx.currentTime;
      audio.master.gain.setTargetAtTime(m ? 0 : 0.22, t, 0.03);
    }
  }

  function audioUpdate(limit, certainty, speed) {
    if (
      !audio.started ||
      !audio.ctx ||
      !audio.a ||
      !audio.aGain ||
      !audio.b ||
      !audio.bGain ||
      !audio.filter ||
      !audio.lfo
    )
      return;
    const t = audio.ctx.currentTime;
    const base = 86 + 90 * (1 - Math.abs(limit - 0.5) * 2);
    const bump = limit >= 0.5 ? 1 : -1;
    const fA = base * (bump > 0 ? 1.5 : 1.0);
    const fB = base * (bump > 0 ? 2.0 : 1.3333333333);

    audio.a.frequency.setTargetAtTime(fA, t, 0.03);
    audio.b.frequency.setTargetAtTime(fB, t, 0.03);

    const wet = clamp(lerp(0.03, 0.26, certainty), 0, 0.35);
    audio.aGain.gain.setTargetAtTime(lerp(0.40, 0.62, 1 - wet), t, 0.06);
    audio.bGain.gain.setTargetAtTime(lerp(0.0, 0.22, wet), t, 0.06);
    audio.filter.frequency.setTargetAtTime(lerp(520, 1850, certainty), t, 0.07);
    audio.lfo.frequency.setTargetAtTime(lerp(0.11, 0.55, speed), t, 0.12);
    if (audio.lfoGain) audio.lfoGain.gain.setTargetAtTime(lerp(6, 28, wet), t, 0.07);
  }

  function reseed() {
    const b = new Uint32Array(1);
    crypto.getRandomValues(b);
    state.seed = b[0] >>> 0;
    persist();
    rebuildAgents(state.voices);
  }

  function resetFocus() {
    focus.angle = 0;
    focus.width = 0.62;
    state.focusAngle = focus.angle;
    state.focusWidth = focus.width;
    persist();
  }

  let paused = false;

  function setFromPointer(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const dx = x - cx;
    const dy = y - cy;
    const a = Math.atan2(dy, dx);
    focus.angle = angleWrap(a);
    const r = Math.hypot(dx, dy) / Math.max(1, Math.min(cx, cy));
    const pinch = clamp(r, 0, 1);
    focus.width = clamp(lerp(0.1, Math.PI * 0.9, 1 - pinch), 0.08, Math.PI);
    state.focusAngle = focus.angle;
    state.focusWidth = focus.width;
    persist();
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    focus.dragging = true;
    setFromPointer(e.clientX, e.clientY);
    audioStart();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!focus.dragging) return;
    setFromPointer(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointerup', () => {
    focus.dragging = false;
  });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const k = Math.sign(e.deltaY);
      focus.width = clamp(focus.width * (k > 0 ? 1.08 : 0.92), 0.08, Math.PI);
      state.focusWidth = focus.width;
      persist();
    },
    { passive: false },
  );

  document.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      paused = !paused;
      return;
    }
    if (e.key === 'r' || e.key === 'R') {
      reseed();
      return;
    }
    if (e.key === '0') {
      resetFocus();
      return;
    }
  });

  kernelSel.addEventListener('change', () => {
    state.kernel = kernelSel.value;
    persist();
  });

  voicesRange.addEventListener('input', () => {
    const v = clamp(Number(voicesRange.value) || 240, 40, 720);
    state.voices = v;
    persist();
    rebuildAgents(v);
  });

  tempoRange.addEventListener('input', () => {
    state.tempo = clamp(Number(tempoRange.value) || 38, 0, 100);
    persist();
  });

  muteBtn.addEventListener('click', () => {
    audioStart();
    audioSetMuted(!audio.muted);
  });

  function weightFor(i, a) {
    const kernel = state.kernel;
    if (kernel === 'uniform') return 1;

    const d = angleDist(a, focus.angle);
    const sigma = focus.width;
    if (kernel === 'gaussian') {
      const x = d / Math.max(1e-6, sigma);
      return Math.exp(-0.5 * x * x);
    }

    // spiky: a deterministic subset with a tunable density from width
    const density = clamp(0.08 + 0.82 * (sigma / Math.PI), 0.06, 0.9);
    const salt = hash32(((focus.angle * 10000) | 0) ^ state.seed);
    const u = hash32((i + 1) * 2654435761 ^ salt);
    const r = (u >>> 8) / 0x01000000;
    if (r > density) return 0;
    const wobble = 0.25 + 0.75 * Math.abs(Math.sin((a + focus.angle) * 3 + (salt % 97) * 0.03));
    return wobble;
  }

  function draw(t, limit, certainty) {
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const minDim = Math.min(w, h);
    const R = minDim * 0.34;

    // background haze
    ctx.save();
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, minDim * 0.62);
    const cA = `rgba(126, 242, 255, ${0.08 + 0.08 * certainty})`;
    const cB = `rgba(255, 126, 234, ${0.06 + 0.08 * (1 - certainty)})`;
    g.addColorStop(0, cA);
    g.addColorStop(0.55, cB);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // ring guide
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.strokeStyle = 'rgba(170, 170, 220, 0.10)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // focus arc
    ctx.save();
    const arcW = clamp(focus.width, 0.08, Math.PI);
    ctx.beginPath();
    ctx.arc(cx, cy, R, focus.angle - arcW, focus.angle + arcW);
    ctx.strokeStyle = `rgba(126, 242, 255, ${0.22 + 0.15 * certainty})`;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    // agents
    for (let i = 0; i < agents.length; i++) {
      const ag = agents[i];
      const a = ag.a + ag.j;
      const px = cx + Math.cos(a) * R;
      const py = cy + Math.sin(a) * R;

      const phase = ag.p + t * ag.f;
      const bit = Math.sin(phase) > 0 ? 1 : 0;
      const wgt = weightFor(i, a);
      const glow = 0.10 + 0.90 * clamp(wgt, 0, 1);
      const alpha = (0.10 + 0.55 * glow) * (bit ? 1 : 0.85);

      const col = bit ? `rgba(126, 242, 255, ${alpha})` : `rgba(255, 126, 234, ${alpha})`;
      ctx.beginPath();
      ctx.fillStyle = col;
      ctx.arc(px, py, 1.2 + 2.2 * glow, 0, TAU);
      ctx.fill();
    }

    // limit orb
    ctx.save();
    const orbR = minDim * 0.14;
    const mix = clamp(limit, 0, 1);
    const hot = { r: 126, g: 242, b: 255 };
    const cold = { r: 255, g: 126, b: 234 };
    const r = Math.round(lerp(cold.r, hot.r, mix));
    const g2 = Math.round(lerp(cold.g, hot.g, mix));
    const b2 = Math.round(lerp(cold.b, hot.b, mix));
    const orb = ctx.createRadialGradient(cx - orbR * 0.25, cy - orbR * 0.28, orbR * 0.1, cx, cy, orbR);
    orb.addColorStop(0, `rgba(${r}, ${g2}, ${b2}, ${0.95})`);
    orb.addColorStop(0.55, `rgba(${r}, ${g2}, ${b2}, ${0.20 + 0.25 * certainty})`);
    orb.addColorStop(1, 'rgba(10, 10, 22, 0.0)');
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(cx, cy, orbR, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = `rgba(${r}, ${g2}, ${b2}, ${0.18 + 0.32 * certainty})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, orbR, 0, TAU);
    ctx.stroke();
    ctx.restore();

    // history ribbon
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    for (let k = 0; k < history.buf.length; k++) {
      const v = history.at(k);
      const ang = (k / history.buf.length) * TAU;
      const rr = orbR * (1.06 + 0.17 * (v - 0.5));
      const x = Math.cos(ang) * rr;
      const y = Math.sin(ang) * rr;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = `rgba(244, 244, 250, ${0.14 + 0.22 * certainty})`;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // center text
    ctx.save();
    ctx.fillStyle = `rgba(244, 244, 250, ${0.62 + 0.2 * certainty})`;
    ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`limit: ${fmtPct(limit)}`, cx, cy - 8);
    ctx.fillStyle = 'rgba(244, 244, 250, 0.48)';
    ctx.fillText(`certainty: ${fmtPct(certainty)}`, cx, cy + 10);
    ctx.restore();
  }

  let lastMs = nowMs();
  let simT = 0;

  function frame() {
    const ms = nowMs();
    const dt = clamp((ms - lastMs) / 1000, 0, 0.05);
    lastMs = ms;

    const speed = (state.tempo / 100) ** 1.7; // 0..1, skewed
    if (!paused) simT += dt * lerp(0.02, 1.35, speed);

    // compute limit
    let sumW = 0;
    let sum = 0;
    let alive = 0;
    for (let i = 0; i < agents.length; i++) {
      const ag = agents[i];
      const a = ag.a + ag.j;
      const wgt = weightFor(i, a);
      if (wgt <= 0) continue;
      const phase = ag.p + simT * ag.f;
      const bit = Math.sin(phase) > 0 ? 1 : 0;
      sumW += wgt;
      sum += wgt * bit;
      alive++;
    }
    const limit = sumW > 0 ? sum / sumW : 0.5;
    const certainty = clamp(Math.abs(limit - 0.5) * 2, 0, 1);
    history.push(limit);

    audioUpdate(limit, certainty, speed);
    draw(simT, limit, certainty);

    const widthDeg = (focus.width * 180) / Math.PI;
    const kernelName =
      state.kernel === 'gaussian' ? 'focus' : state.kernel === 'uniform' ? 'cofinite' : 'spiky';
    const sound = audio.started ? (audio.muted ? 'muted' : 'on') : 'off';
    hud.textContent = `kernel: ${kernelName} | voices: ${agents.length} | width: ${widthDeg.toFixed(
      1,
    )} deg | active: ${alive} | sound: ${sound}${paused ? ' | paused' : ''}`;

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
