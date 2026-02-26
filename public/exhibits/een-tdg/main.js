(() => {
  'use strict';

  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById('c');
  /** @type {HTMLDivElement} */
  const statusEl = document.getElementById('status');
  /** @type {HTMLButtonElement} */
  const helpBtn = document.getElementById('helpBtn');
  /** @type {HTMLDivElement} */
  const helpEl = document.getElementById('help');

  const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  if (!ctx) return;

  const KEY_SEED = 'een-tdg:seed';

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function rand() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function newSeed() {
    if (globalThis.crypto?.getRandomValues) {
      const u = new Uint32Array(1);
      globalThis.crypto.getRandomValues(u);
      return u[0] >>> 0;
    }
    return (Math.random() * 2 ** 32) >>> 0;
  }

  function loadSeed() {
    const raw = localStorage.getItem(KEY_SEED);
    const parsed = raw ? Number(raw) : NaN;
    return Number.isFinite(parsed) ? (parsed >>> 0) : newSeed();
  }

  function saveSeed(seed) {
    try {
      localStorage.setItem(KEY_SEED, String(seed >>> 0));
    } catch {
      // ignore
    }
  }

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.enabled = false;
      this.failed = false;
      this.lastAt = 0;
    }

    async ensure() {
      if (!this.enabled || this.failed) return;
      if (this.ctx) {
        if (this.ctx.state !== 'running') {
          try {
            await this.ctx.resume();
          } catch {
            // ignore
          }
        }
        return;
      }

      try {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AC) throw new Error('No AudioContext');
        this.ctx = new AC();

        const master = this.ctx.createGain();
        master.gain.value = 0.0;

        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -24;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.01;
        comp.release.value = 0.18;

        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1400;
        lp.Q.value = 0.6;

        master.connect(lp);
        lp.connect(comp);
        comp.connect(this.ctx.destination);

        this.master = master;

        const now = this.ctx.currentTime;
        master.gain.setValueAtTime(0.0, now);
        master.gain.linearRampToValueAtTime(0.22, now + 0.12);
      } catch {
        this.failed = true;
        this.ctx = null;
        this.master = null;
      }
    }

    setEnabled(on) {
      this.enabled = !!on;
    }

    /**
     * @param {number} hz
     * @param {number} vel 0..1
     * @param {number} tone 0..1
     */
    pluck(hz, vel, tone) {
      if (!this.enabled || this.failed || !this.ctx || !this.master) return;

      const nowMs = performance.now();
      if (nowMs - this.lastAt < 60) return;
      this.lastAt = nowMs;

      const t0 = this.ctx.currentTime;
      const dur = lerp(0.10, 0.42, clamp(vel, 0, 1));
      const end = t0 + dur + 0.06;

      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const f = this.ctx.createBiquadFilter();

      o.type = 'triangle';
      o.frequency.setValueAtTime(hz, t0);
      o.detune.setValueAtTime((tone - 0.5) * 18, t0);

      f.type = 'bandpass';
      f.frequency.setValueAtTime(lerp(260, 1300, tone), t0);
      f.Q.setValueAtTime(lerp(0.9, 7.0, tone), t0);

      const a = clamp(vel, 0.04, 1) * 0.22;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(a, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, end);

      o.connect(f);
      f.connect(g);
      g.connect(this.master);

      o.start(t0);
      o.stop(end + 0.02);

      o.onended = () => {
        try {
          o.disconnect();
          f.disconnect();
          g.disconnect();
        } catch {
          // ignore
        }
      };
    }
  }

  const audio = new AudioEngine();

  const pointer = {
    x: 0,
    y: 0,
    dx: 0,
    dy: 0,
    down: false,
    lastX: 0,
    lastY: 0,
    lastT: 0,
  };

  /** @type {{x:number,y:number,s:number,life:number}[]} */
  let impulses = [];

  let W = 1;
  let H = 1;
  let DPR = 1;
  let seed = loadSeed();
  saveSeed(seed);

  let rand = mulberry32(seed);
  let t0 = performance.now();
  let running = true;
  let soundOn = false;

  const particles = {
    n: 1400,
    x: new Float32Array(1),
    y: new Float32Array(1),
    vx: new Float32Array(1),
    vy: new Float32Array(1),
    px: new Float32Array(1),
    py: new Float32Array(1),
  };

  function initParticles() {
    rand = mulberry32(seed);

    const n = particles.n;
    particles.x = new Float32Array(n);
    particles.y = new Float32Array(n);
    particles.vx = new Float32Array(n);
    particles.vy = new Float32Array(n);
    particles.px = new Float32Array(n);
    particles.py = new Float32Array(n);

    for (let i = 0; i < n; i++) {
      const x = rand() * W;
      const y = rand() * H;
      particles.x[i] = x;
      particles.y[i] = y;
      particles.px[i] = x;
      particles.py[i] = y;
      particles.vx[i] = (rand() - 0.5) * 0.2;
      particles.vy[i] = (rand() - 0.5) * 0.2;
    }

    impulses = [];
  }

  function resize() {
    DPR = clamp(globalThis.devicePixelRatio || 1, 1, 2);

    const rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.floor(rect.width * DPR));
    H = Math.max(1, Math.floor(rect.height * DPR));

    canvas.width = W;
    canvas.height = H;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    initParticles();
    paintClear(1);
  }

  function paintClear(a) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.fillStyle = '#070714';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  function fieldAngle(x, y, t) {
    const s1 = (seed % 1000) * 0.001;
    const s2 = ((seed >>> 10) % 1000) * 0.001;
    const s3 = ((seed >>> 20) % 1000) * 0.001;

    const cx = W * 0.5;
    const cy = H * 0.5;
    const m = Math.min(W, H) || 1;
    const nx = (x - cx) / m;
    const ny = (y - cy) / m;

    const f1 = 7.3 + s1 * 2.0;
    const f2 = 9.1 + s2 * 2.0;
    const f3 = 4.2 + s3 * 2.0;

    const a =
      Math.sin(nx * f1 + t * 0.9 + s1 * 8.0) +
      Math.cos(ny * f2 - t * 1.1 + s2 * 8.0) +
      Math.sin((nx + ny) * f3 + t * 0.4 + s3 * 8.0);

    const twist = Math.atan2(ny, nx);
    return a * 1.1 + twist * 0.45;
  }

  function addImpulse(x, y, strength) {
    impulses.push({ x, y, s: strength, life: 1 });
    if (impulses.length > 10) impulses.shift();
  }

  function step(dt) {
    const n = particles.n;
    const t = (performance.now() - t0) * 0.001;

    // fade
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = clamp(0.065 + dt * 0.18, 0.02, 0.14);
    ctx.fillStyle = '#070714';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    // impulse decay
    for (let i = 0; i < impulses.length; i++) {
      impulses[i].life *= 0.92;
    }
    impulses = impulses.filter((im) => im.life > 0.06);

    const hue = (t * 22 + (seed % 360)) % 360;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1;
    ctx.lineWidth = Math.max(0.75 * DPR, 1);
    ctx.strokeStyle = `hsla(${hue.toFixed(1)}, 78%, 68%, 0.09)`;

    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = particles.x[i];
      const y = particles.y[i];
      const px = particles.px[i];
      const py = particles.py[i];

      const a = fieldAngle(x, y, t);
      let ax = Math.cos(a) * 0.22;
      let ay = Math.sin(a) * 0.22;

      for (let k = 0; k < impulses.length; k++) {
        const im = impulses[k];
        const dx = x - im.x;
        const dy = y - im.y;
        const d2 = dx * dx + dy * dy + 90 * DPR;
        const w = (im.s * im.life) / d2;
        ax += dx * w * 18;
        ay += dy * w * 18;
      }

      const vx = particles.vx[i] * 0.985 + ax;
      const vy = particles.vy[i] * 0.985 + ay;

      let nx = x + vx;
      let ny = y + vy;

      if (nx < 0) nx += W;
      if (nx >= W) nx -= W;
      if (ny < 0) ny += H;
      if (ny >= H) ny -= H;

      particles.px[i] = x;
      particles.py[i] = y;
      particles.x[i] = nx;
      particles.y[i] = ny;
      particles.vx[i] = vx;
      particles.vy[i] = vy;

      ctx.moveTo(px, py);
      ctx.lineTo(nx, ny);
    }
    ctx.stroke();

    // sparks at impulses
    if (impulses.length) {
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < impulses.length; i++) {
        const im = impulses[i];
        const r = (22 + 90 * im.life) * DPR;
        const g = ctx.createRadialGradient(im.x, im.y, 0, im.x, im.y, r);
        g.addColorStop(0, `hsla(${(hue + 35) % 360}, 90%, 70%, ${0.22 * im.life})`);
        g.addColorStop(1, `hsla(${(hue + 35) % 360}, 90%, 70%, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(im.x, im.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function updateStatus(extra = '') {
    const sound = audio.failed ? 'sound: unavailable' : soundOn ? 'sound: on' : 'sound: off';
    const base = `seed ${seed >>> 0} · ${sound}`;
    statusEl.textContent = extra ? `${base} · ${extra}` : base;
  }

  function toggleHelp(on) {
    const next = typeof on === 'boolean' ? on : helpEl.hidden;
    helpEl.hidden = !next;
    helpBtn.setAttribute('aria-expanded', String(next));
  }

  function reseed() {
    seed = newSeed();
    saveSeed(seed);
    initParticles();
    paintClear(1);
    updateStatus('new seed');
  }

  function noteFromXY(x, y) {
    const xr = clamp(x / W, 0, 1);
    const yr = clamp(y / H, 0, 1);

    // a simple “ladder” of ratios, not quite equal temperament
    const ratios = [1, 9 / 8, 5 / 4, 4 / 3, 3 / 2, 5 / 3, 15 / 8, 2];
    const idx = Math.floor(xr * ratios.length) % ratios.length;

    const base = 92 + (seed % 48);
    const hz = base * ratios[idx] * (yr < 0.35 ? 0.5 : yr > 0.78 ? 2 : 1);
    return { hz, vel: clamp(Math.hypot(pointer.dx, pointer.dy) * 0.003, 0, 1), tone: yr };
  }

  async function spark(atX, atY, strength, withSound) {
    addImpulse(atX, atY, strength);
    if (!withSound) return;
    await audio.ensure();
    const { hz, vel, tone } = noteFromXY(atX, atY);
    audio.pluck(hz, vel, tone);
  }

  function toCanvasXY(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * DPR;
    const y = (e.clientY - rect.top) * DPR;
    return { x: clamp(x, 0, W), y: clamp(y, 0, H) };
  }

  function onPointerDown(e) {
    pointer.down = true;
    pointer.lastT = performance.now();
    const p = toCanvasXY(e);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.lastX = p.x;
    pointer.lastY = p.y;
    spark(p.x, p.y, 900, soundOn).catch(() => {});
    updateStatus(soundOn ? 'audio armed' : 'click and press S for sound');
  }

  function onPointerMove(e) {
    const now = performance.now();
    const p = toCanvasXY(e);
    pointer.dx = p.x - pointer.lastX;
    pointer.dy = p.y - pointer.lastY;
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.lastX = p.x;
    pointer.lastY = p.y;

    if (!pointer.down) return;

    const dt = Math.max(1, now - pointer.lastT);
    pointer.lastT = now;
    const v = Math.hypot(pointer.dx, pointer.dy) / dt;
    const strength = clamp(320 + v * 9000, 240, 1500);

    addImpulse(p.x, p.y, strength);
    if (soundOn) {
      if (v > 0.04) {
        spark(p.x, p.y, strength * 0.7, true).catch(() => {});
      }
    }
  }

  function onPointerUp() {
    pointer.down = false;
  }

  function onKeyDown(e) {
    const k = e.key.toLowerCase();
    if (k === 'r') reseed();
    if (k === 'h') toggleHelp();
    if (k === 's') {
      soundOn = !soundOn;
      audio.setEnabled(soundOn);
      if (soundOn) audio.ensure().catch(() => {});
      updateStatus(soundOn ? 'sound on' : 'sound off');
    }
    if (k === ' ') {
      running = !running;
      updateStatus(running ? 'running' : 'paused');
    }
  }

  helpBtn.addEventListener('click', () => toggleHelp());
  window.addEventListener('keydown', onKeyDown, { passive: true });
  canvas.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });
  window.addEventListener('pointercancel', onPointerUp, { passive: true });

  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  resize();

  let last = performance.now();
  function frame() {
    const now = performance.now();
    const dt = clamp((now - last) / 16.6667, 0.25, 2.0);
    last = now;
    if (running) step(dt);
    requestAnimationFrame(frame);
  }

  updateStatus('click to begin');
  requestAnimationFrame(frame);
})();
