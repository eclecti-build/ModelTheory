(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const canvas = $('#c');
  const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });

  const hud = $('#hud');
  const gate = $('#gate');
  const btnAudio = $('#btn-audio');
  const btnSilent = $('#btn-silent');
  const sAudio = $('#s-audio');
  const sNodes = $('#s-nodes');
  const sFps = $('#s-fps');

  const DPR_CAP = 2.0;
  let dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1);
  let W = 0;
  let H = 0;

  function resize() {
    dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1);
    W = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    H = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    canvas.width = W;
    canvas.height = H;
  }
  window.addEventListener('resize', resize, { passive: true });

  const TAU = Math.PI * 2;

  function clamp(x, a, b) {
    return x < a ? a : (x > b ? b : x);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function rand(seed) {
    let s = seed >>> 0;
    return () => {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17; s >>>= 0;
      s ^= s << 5; s >>>= 0;
      return (s >>> 0) / 4294967296;
    };
  }

  function nowMs() {
    return performance.now();
  }

  function vlen(x, y) {
    return Math.hypot(x, y);
  }

  function norm(x, y) {
    const m = Math.hypot(x, y) || 1;
    return [x / m, y / m];
  }

  // Audio
  let audioEnabled = false;
  let muted = false;
  let ac = null;
  let master = null;
  let limiter = null;

  const scale = [0, 2, 3, 5, 7, 10]; // minor-ish hexatonic
  const baseMidi = 45; // A2-ish

  function midiToHz(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function setAudioPill() {
    if (!audioEnabled) sAudio.textContent = 'sound off';
    else if (muted) sAudio.textContent = 'muted';
    else sAudio.textContent = 'sound on';
  }

  async function enableAudio() {
    if (audioEnabled) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) {
      gate.setAttribute('hidden', '');
      audioEnabled = false;
      setAudioPill();
      return;
    }

    ac = new AudioContext();
    master = ac.createGain();
    master.gain.value = 0.55;

    limiter = ac.createDynamicsCompressor();
    limiter.threshold.value = -16;
    limiter.knee.value = 16;
    limiter.ratio.value = 10;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.12;

    const hp = ac.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 38;
    hp.Q.value = 0.6;

    master.connect(limiter);
    limiter.connect(hp);
    hp.connect(ac.destination);

    await ac.resume().catch(() => {});
    audioEnabled = (ac.state === 'running');
    setAudioPill();
  }

  function beep({ x, y, energy, shade }) {
    if (!audioEnabled || muted || !ac || ac.state !== 'running') return;

    const t0 = ac.currentTime;
    const gain = ac.createGain();
    const pan = (ac.createStereoPanner ? ac.createStereoPanner() : null);

    const nx = W > 0 ? clamp(x / W, 0, 1) : 0.5;
    const p = (nx - 0.5) * 0.95;
    if (pan) pan.pan.value = p;

    const sIdx = Math.floor(clamp(shade, 0, 1) * (scale.length - 1));
    const octave = Math.floor(energy * 2.2);
    const midi = baseMidi + scale[sIdx] + 12 * clamp(octave, 0, 3);
    const f0 = midiToHz(midi);

    const o1 = ac.createOscillator();
    const o2 = ac.createOscillator();
    o1.type = 'triangle';
    o2.type = 'sine';
    o1.frequency.value = f0;
    o2.frequency.value = f0 * 2.01;

    const filt = ac.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = lerp(450, 2600, clamp(energy, 0, 1));
    filt.Q.value = 0.7 + energy * 2.0;

    const a = 0.008 + energy * 0.012;
    const d = 0.10 + energy * 0.18;
    const peak = 0.06 + energy * 0.11;

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + a);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);

    o1.connect(filt);
    o2.connect(filt);
    filt.connect(gain);
    if (pan) gain.connect(pan), pan.connect(master);
    else gain.connect(master);

    o1.start(t0);
    o2.start(t0);
    const stopAt = t0 + a + d + 0.02;
    o1.stop(stopAt);
    o2.stop(stopAt);
  }

  // Simulation
  const MAX_N = 110;
  const N = 78;
  const nodes = [];
  const edges = [];

  function pickKNeighbors(i, k) {
    const a = nodes[i];
    const dists = [];
    for (let j = 0; j < nodes.length; j++) {
      if (j === i) continue;
      const b = nodes[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      dists.push([dx * dx + dy * dy, j]);
    }
    dists.sort((p, q) => p[0] - q[0]);
    return dists.slice(0, k).map((x) => x[1]);
  }

  function buildEdges() {
    edges.length = 0;
    const seen = new Set();
    const k = 4;
    for (let i = 0; i < nodes.length; i++) {
      const ns = pickKNeighbors(i, k);
      for (const j of ns) {
        const a = Math.min(i, j);
        const b = Math.max(i, j);
        const key = `${a},${b}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const na = nodes[a], nb = nodes[b];
        const dx = nb.x - na.x, dy = nb.y - na.y;
        const rest = Math.hypot(dx, dy);
        edges.push({ a, b, rest });
      }
    }
  }

  function reset(seed) {
    const r = rand(seed);
    nodes.length = 0;
    const pad = 0.08;
    for (let i = 0; i < N; i++) {
      const x = (pad + (1 - 2 * pad) * r()) * W;
      const y = (pad + (1 - 2 * pad) * r()) * H;
      const ang = r() * TAU;
      const sp = 0.2 + r() * 0.8;
      nodes.push({
        x,
        y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        s: r() * 2 - 1,   // "state" in [-1, 1]
        ds: 0,
        hue: r() * 360,
        pulse: 0,
        trig: 0,
      });
    }
    buildEdges();
    sNodes.textContent = `${nodes.length} nodes`;
  }

  function ensureSeed() {
    const key = 'z2v-r9f:seed';
    const v = localStorage.getItem(key);
    if (v) return parseInt(v, 10) || 0;
    const s = (Math.random() * 1e9) | 0;
    localStorage.setItem(key, String(s));
    return s;
  }

  let seed = ensureSeed();
  let tLast = nowMs();
  let fpsSm = 60;

  // Input
  const pointer = {
    down: false,
    right: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    px: 0,
    py: 0,
    speed: 0,
  };

  function pxToSim(x) { return x * dpr; }

  function setPointerFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const x = clamp(e.clientX - rect.left, 0, rect.width);
    const y = clamp(e.clientY - rect.top, 0, rect.height);
    pointer.x = pxToSim(x);
    pointer.y = pxToSim(y);
  }

  function onPointerDown(e) {
    e.preventDefault();
    setPointerFromEvent(e);
    pointer.down = true;
    pointer.right = (e.button === 2);
    pointer.px = pointer.x;
    pointer.py = pointer.y;
    pointer.vx = 0;
    pointer.vy = 0;
    pointer.speed = 0;
    if (!gate.hasAttribute('hidden')) return;
    canvas.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e) {
    setPointerFromEvent(e);
    const dx = pointer.x - pointer.px;
    const dy = pointer.y - pointer.py;
    pointer.vx = dx;
    pointer.vy = dy;
    pointer.speed = Math.hypot(dx, dy);
    pointer.px = pointer.x;
    pointer.py = pointer.y;
  }

  function onPointerUp(e) {
    e.preventDefault();
    pointer.down = false;
    canvas.releasePointerCapture?.(e.pointerId);
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove, { passive: true });
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);

  function applyPaint(dt) {
    if (!pointer.down) return;
    const r = 52 * dpr;
    const r2 = r * r;
    const sign = pointer.right ? -1 : 1;
    const strength = clamp(pointer.speed / (18 * dpr), 0.12, 1.0);
    const push = sign * strength * 2.7;
    for (const n of nodes) {
      const dx = n.x - pointer.x;
      const dy = n.y - pointer.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      const t = 1 - d2 / r2;
      n.ds += push * t * dt;
      n.pulse = Math.min(1, n.pulse + 0.8 * t);
    }
  }

  // Step
  function step(dt) {
    const damp = 0.985;
    const edgeK = 0.0035;
    const repK = 55 * dpr;
    const repR = 52 * dpr;
    const repR2 = repR * repR;

    applyPaint(dt);

    // Springs
    for (const e of edges) {
      const a = nodes[e.a];
      const b = nodes[e.b];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const diff = dist - e.rest;
      const f = diff * edgeK;
      const nx = dx / dist;
      const ny = dy / dist;
      a.vx += nx * f;
      a.vy += ny * f;
      b.vx -= nx * f;
      b.vy -= ny * f;

      // State coupling along edges.
      const ds = (b.s - a.s);
      a.ds += ds * 0.060 * dt;
      b.ds -= ds * 0.060 * dt;
    }

    // Repulsion (cheap)
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > repR2 || d2 < 0.0001) continue;
        const t = 1 - d2 / repR2;
        const [nx, ny] = norm(dx, dy);
        const f = (repK * t * t) / (Math.sqrt(d2) + 3);
        a.vx -= nx * f;
        a.vy -= ny * f;
        b.vx += nx * f;
        b.vy += ny * f;
      }
    }

    // Integrate
    for (const n of nodes) {
      n.vx *= damp;
      n.vy *= damp;
      n.x += n.vx * dt;
      n.y += n.vy * dt;

      // Walls
      const m = 16 * dpr;
      if (n.x < m) n.x = m, n.vx = Math.abs(n.vx) * 0.65;
      if (n.x > W - m) n.x = W - m, n.vx = -Math.abs(n.vx) * 0.65;
      if (n.y < m) n.y = m, n.vy = Math.abs(n.vy) * 0.65;
      if (n.y > H - m) n.y = H - m, n.vy = -Math.abs(n.vy) * 0.65;

      // State dynamics
      n.ds *= 0.92;
      n.s += n.ds * 0.65;
      n.s = clamp(n.s, -1, 1);
      n.pulse *= 0.93;

      // Trigger sound on crossings.
      const thr = 0.62;
      const s = n.s;
      const crossed = (n.trig < thr && s >= thr) || (n.trig > -thr && s <= -thr);
      n.trig = s;
      if (crossed) {
        const energy = clamp(Math.abs(n.ds) * 0.6 + vlen(n.vx, n.vy) * 0.002, 0.05, 1);
        const shade = clamp((s + 1) * 0.5, 0, 1);
        beep({ x: n.x, y: n.y, energy, shade });
        n.pulse = 1;
      }
    }
  }

  // Render
  function draw(t) {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, 'rgba(6, 7, 14, 0.85)');
    bg.addColorStop(1, 'rgba(6, 7, 14, 0.55)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Soft bloom
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.33;
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = i === 0 ? 'rgba(130,180,255,0.08)' : 'rgba(225,120,255,0.06)';
      ctx.beginPath();
      const r = Math.min(W, H) * (0.22 + i * 0.07);
      ctx.arc(W * (0.22 + i * 0.46), H * (0.27 + i * 0.43), r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // Edges
    ctx.lineWidth = Math.max(1, 1.1 * dpr);
    for (const e of edges) {
      const a = nodes[e.a];
      const b = nodes[e.b];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;
      const w = clamp(1 - (dist / (e.rest * 2.0)), 0, 1);
      const m = (a.s + b.s) * 0.5;
      const c = m > 0 ? [182, 247, 255] : [227, 168, 255];
      const alpha = 0.08 + 0.22 * w;
      ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Nodes
    for (const n of nodes) {
      const m = (n.s + 1) * 0.5;
      const r = (3.2 + 6.8 * Math.abs(n.s)) * dpr;
      const glow = 8 * dpr + 18 * dpr * n.pulse;
      const hue = (n.hue + 60 * m) % 360;

      // glow
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `hsla(${hue}, 85%, 70%, ${0.10 + 0.16 * n.pulse})`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r + glow, 0, TAU);
      ctx.fill();
      ctx.restore();

      // core
      ctx.fillStyle = `hsla(${hue}, 80%, ${lerp(55, 76, m)}%, ${0.62 + 0.28 * Math.abs(n.s)})`;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, TAU);
      ctx.fill();
    }

    // Pointer hint
    if (pointer.down) {
      const sign = pointer.right ? -1 : 1;
      const c = sign > 0 ? 'rgba(182,247,255,0.35)' : 'rgba(227,168,255,0.35)';
      ctx.strokeStyle = c;
      ctx.lineWidth = Math.max(1, 1.2 * dpr);
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, 44 * dpr, 0, TAU);
      ctx.stroke();
    }

    // Vignette
    const vg = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.15, W * 0.5, H * 0.5, Math.max(W, H) * 0.65);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  // Loop
  let uiHidden = false;
  function tick() {
    const t = nowMs();
    const dtRaw = (t - tLast) / 16.6667;
    tLast = t;
    const dt = clamp(dtRaw, 0.25, 2.25);
    step(dt);
    draw(t);

    fpsSm = lerp(fpsSm, clamp(1000 / Math.max(1, (dtRaw * 16.6667)), 1, 240), 0.06);
    sFps.textContent = `${Math.round(fpsSm)} fps`;

    requestAnimationFrame(tick);
  }

  // UI + keys
  function reshuffle() {
    seed = (seed + 1337) | 0;
    localStorage.setItem('z2v-r9f:seed', String(seed));
    reset(seed);
  }

  window.addEventListener('keydown', (e) => {
    const k = (e.key || '').toLowerCase();
    if (k === 'r') reshuffle();
    if (k === 'm') {
      muted = !muted;
      setAudioPill();
    }
    if (k === 'h') {
      uiHidden = !uiHidden;
      hud.classList.toggle('hidden', uiHidden);
    }
  });

  btnAudio.addEventListener('click', async () => {
    await enableAudio();
    gate.setAttribute('hidden', '');
  });

  btnSilent.addEventListener('click', () => {
    gate.setAttribute('hidden', '');
  });

  // Start
  resize();
  reset(seed);
  setAudioPill();
  requestAnimationFrame(tick);
})();
