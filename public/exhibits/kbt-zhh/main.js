(() => {
  'use strict';

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

  const canvas = /** @type {HTMLCanvasElement} */ ($('#c'));
  const toggleAudioBtn = /** @type {HTMLButtonElement} */ ($('#toggleAudio'));
  const newSeedBtn = /** @type {HTMLButtonElement} */ ($('#newSeed'));
  const clearBtn = /** @type {HTMLButtonElement} */ ($('#clear'));
  const saveBtn = /** @type {HTMLButtonElement} */ ($('#save'));
  const statusEl = /** @type {HTMLSpanElement} */ ($('#status'));
  const helpBtn = /** @type {HTMLButtonElement} */ ($('#help'));
  const helpDialog = /** @type {HTMLDialogElement} */ ($('#helpDialog'));

  /** @param {string} msg */
  function setStatus(msg) {
    statusEl.textContent = msg;
    if (!msg) return;
    window.clearTimeout(setStatus._t);
    setStatus._t = window.setTimeout(() => (statusEl.textContent = ''), 2200);
  }
  setStatus._t = 0;

  function clamp01(x) {
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function now() {
    return performance.now();
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seedFromString(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function newSeedString() {
    const a = Math.floor(Math.random() * 1e9).toString(36);
    const b = Math.floor(Math.random() * 1e9).toString(36);
    return `${a}-${b}`;
  }

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s = clamp01(s);
    l = clamp01(l);
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const hp = h / 60;
    const x = c * (1 - Math.abs((hp % 2) - 1));
    let r = 0,
      g = 0,
      b = 0;
    if (hp >= 0 && hp < 1) [r, g, b] = [c, x, 0];
    else if (hp >= 1 && hp < 2) [r, g, b] = [x, c, 0];
    else if (hp >= 2 && hp < 3) [r, g, b] = [0, c, x];
    else if (hp >= 3 && hp < 4) [r, g, b] = [0, x, c];
    else if (hp >= 4 && hp < 5) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    const m = l - c / 2;
    return [r + m, g + m, b + m];
  }

  class AudioEngine {
    constructor() {
      /** @type {AudioContext | null} */
      this.ctx = null;
      this.enabled = false;
      this.master = null;
      this._warm = false;
    }

    async ensure() {
      if (this.ctx) return;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) throw new Error('Audio is not supported in this browser.');
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
    }

    async setEnabled(on) {
      await this.ensure();
      if (!this.ctx || !this.master) return;
      this.enabled = !!on;
      if (this.enabled) {
        await this.ctx.resume();
        if (!this._warm) {
          this._warm = true;
          this.ping(0.08, 0.2, 0.05);
        }
      }
    }

    /**
     * @param {number} hue 0..1
     * @param {number} intensity 0..1
     * @param {number} tilt -1..1
     */
    ping(hue, intensity, tilt) {
      if (!this.enabled || !this.ctx || !this.master) return;
      const t0 = this.ctx.currentTime;
      const dur = lerp(0.05, 0.22, clamp01(intensity));

      const base = 110 + hue * 660;
      const detune = tilt * 16;
      const freq = base * (1 + (Math.random() - 0.5) * 0.012);

      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      osc.detune.setValueAtTime(detune, t0);

      const osc2 = this.ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2.01, t0);
      osc2.detune.setValueAtTime(detune * 0.7, t0);

      const g = this.ctx.createGain();
      const a = 0.003;
      const r = dur * 1.35;
      const peak = lerp(0.02, 0.15, clamp01(intensity));
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + a + r);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(lerp(800, 5200, hue), t0);
      filter.Q.setValueAtTime(lerp(0.6, 2.2, clamp01(intensity)), t0);

      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(g);
      g.connect(this.master);

      osc.start(t0);
      osc2.start(t0);
      osc.stop(t0 + a + r + 0.02);
      osc2.stop(t0 + a + r + 0.02);
    }
  }

  class Field {
    /**
     * @param {number} w
     * @param {number} h
     * @param {number} cell
     */
    constructor(w, h, cell) {
      this.cell = cell;
      this.resize(w, h);
    }

    resize(w, h) {
      this.w = Math.max(8, Math.floor(w / this.cell));
      this.h = Math.max(8, Math.floor(h / this.cell));
      this.n = this.w * this.h;
      this.a = new Float32Array(this.n);
      this.b = new Float32Array(this.n);
    }

    /** @param {number} x @param {number} y */
    idx(x, y) {
      x = x < 0 ? 0 : x >= this.w ? this.w - 1 : x;
      y = y < 0 ? 0 : y >= this.h ? this.h - 1 : y;
      return y * this.w + x;
    }

    /**
     * @param {number} px
     * @param {number} py
     * @param {number} strength
     */
    splat(px, py, strength) {
      const cx = px / this.cell;
      const cy = py / this.cell;
      const r = 3.2;
      const r2 = r * r;
      const x0 = Math.floor(cx - r);
      const x1 = Math.ceil(cx + r);
      const y0 = Math.floor(cy - r);
      const y1 = Math.ceil(cy + r);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const dx = x - cx;
          const dy = y - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 > r2) continue;
          const k = Math.exp(-d2 / (r2 * 0.55));
          const i = this.idx(x, y);
          this.a[i] += strength * k;
        }
      }
    }

    step(dt) {
      const w = this.w;
      const h = this.h;
      const a = this.a;
      const b = this.b;

      const diff = 0.22;
      const decay = Math.pow(0.65, dt);
      const k = diff * clamp01(dt);

      for (let y = 0; y < h; y++) {
        const y0 = y === 0 ? 0 : y - 1;
        const y1 = y === h - 1 ? h - 1 : y + 1;
        for (let x = 0; x < w; x++) {
          const x0 = x === 0 ? 0 : x - 1;
          const x1 = x === w - 1 ? w - 1 : x + 1;

          const i = y * w + x;
          const c = a[i];
          const n =
            (a[y0 * w + x] +
              a[y1 * w + x] +
              a[y * w + x0] +
              a[y * w + x1] +
              a[y0 * w + x0] +
              a[y0 * w + x1] +
              a[y1 * w + x0] +
              a[y1 * w + x1]) /
            8;

          const v = c + (n - c) * k;
          b[i] = v * decay;
        }
      }

      this.a = b;
      this.b = a;
    }

    /**
     * @param {number} px
     * @param {number} py
     */
    sample(px, py) {
      const x = px / this.cell;
      const y = py / this.cell;
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const fx = x - x0;
      const fy = y - y0;

      const i00 = this.idx(x0, y0);
      const i10 = this.idx(x0 + 1, y0);
      const i01 = this.idx(x0, y0 + 1);
      const i11 = this.idx(x0 + 1, y0 + 1);

      const a00 = this.a[i00];
      const a10 = this.a[i10];
      const a01 = this.a[i01];
      const a11 = this.a[i11];

      const ax0 = lerp(a00, a10, fx);
      const ax1 = lerp(a01, a11, fx);
      return lerp(ax0, ax1, fy);
    }

    /**
     * @param {number} px
     * @param {number} py
     */
    gradient(px, py) {
      const e = this.cell * 1.05;
      const x1 = this.sample(px + e, py);
      const x0 = this.sample(px - e, py);
      const y1 = this.sample(px, py + e);
      const y0 = this.sample(px, py - e);
      return [(x1 - x0) / (2 * e), (y1 - y0) / (2 * e)];
    }

    clear() {
      this.a.fill(0);
      this.b.fill(0);
    }
  }

  class Particles {
    /**
     * @param {number} max
     * @param {() => number} rand
     */
    constructor(max, rand) {
      this.max = max;
      this.rand = rand;
      /** @type {{x:number,y:number,vx:number,vy:number,life:number,hue:number,wt:number}[]} */
      this.p = [];
    }

    /**
     * @param {number} x
     * @param {number} y
     * @param {number} hue01
     * @param {number} amount
     */
    emit(x, y, hue01, amount) {
      const n = Math.floor(amount);
      for (let i = 0; i < n; i++) {
        if (this.p.length >= this.max) this.p.shift();
        const a = this.rand() * Math.PI * 2;
        const s = 12 + this.rand() * 28;
        this.p.push({
          x,
          y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          life: 1,
          hue: hue01,
          wt: 0.65 + this.rand() * 1.2,
        });
      }
    }

    /**
     * @param {Field} field
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} dt
     * @param {number} w
     * @param {number} h
     * @param {number} t
     */
    step(field, ctx, dt, w, h, t) {
      const ps = this.p;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = ps.length - 1; i >= 0; i--) {
        const q = ps[i];
        const ox = q.x;
        const oy = q.y;

        const e = field.sample(q.x, q.y);
        const [gx, gy] = field.gradient(q.x, q.y);
        const curlx = -gy;
        const curly = gx;

        const drift = 26 + e * 140;
        const spin = 18 + Math.sin(t * 0.001 + q.hue * 9) * 10;
        q.vx += (curlx * drift + gx * spin) * dt;
        q.vy += (curly * drift + gy * spin) * dt;

        const damp = Math.pow(0.08, dt);
        q.vx *= damp;
        q.vy *= damp;

        q.x += q.vx * dt;
        q.y += q.vy * dt;

        const edge = 28;
        if (q.x < -edge || q.x > w + edge || q.y < -edge || q.y > h + edge) {
          q.life -= dt * 1.6;
        } else {
          q.life -= dt * lerp(0.10, 0.45, clamp01(0.25 + e));
        }

        if (q.life <= 0) {
          ps.splice(i, 1);
          continue;
        }

        const hue = (q.hue * 360 + e * 120 + t * 0.01) % 360;
        const [r, g, b] = hslToRgb(hue, 0.85, 0.62);
        const a = clamp01(0.18 + e * 0.45) * q.life;
        ctx.strokeStyle = `rgba(${Math.floor(r * 255)}, ${Math.floor(g * 255)}, ${Math.floor(
          b * 255
        )}, ${a.toFixed(4)})`;
        ctx.lineWidth = q.wt;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    clear() {
      this.p.length = 0;
    }
  }

  function fitCanvas(c) {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const rect = c.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    c.width = Math.max(1, Math.floor(w * dpr));
    c.height = Math.max(1, Math.floor(h * dpr));
    return { w, h, dpr };
  }

  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { alpha: true }));
  if (!ctx) {
    document.body.textContent = 'Canvas is not supported in this browser.';
    return;
  }

  let seedStr = localStorage.getItem('kbt-zhh-seed') || newSeedString();
  localStorage.setItem('kbt-zhh-seed', seedStr);
  let rand = mulberry32(seedFromString(seedStr));

  let view = fitCanvas(canvas);
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

  let cell = Math.max(9, Math.min(16, Math.floor(Math.min(view.w, view.h) / 60)));
  let field = new Field(view.w, view.h, cell);
  let particles = new Particles(Math.floor(1600 + Math.min(view.w, view.h) * 2.2), rand);
  let audio = new AudioEngine();

  function resetSeed() {
    seedStr = newSeedString();
    localStorage.setItem('kbt-zhh-seed', seedStr);
    rand = mulberry32(seedFromString(seedStr));
    particles.rand = rand;
    setStatus(`Seed: ${seedStr}`);
  }

  function clearAll() {
    field.clear();
    particles.clear();
    ctx.save();
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(6, 7, 12, 1)';
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.restore();
    setStatus('Cleared.');
  }

  function addPulse(x, y, strength, hue01, tilt) {
    const s = Math.max(0.15, Math.min(1.4, strength));
    field.splat(x, y, s * 1.55);
    particles.emit(x, y, hue01, 18 + s * 26);
    audio.ping(hue01, clamp01(0.12 + s * 0.55), tilt);
  }

  function saveImage() {
    const name = `kbt-zhh-${seedStr}.png`;
    const toBlob = canvas.toBlob
      ? (cb) => canvas.toBlob(cb, 'image/png')
      : null;

    const download = (blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setStatus('Saved image.');
    };

    if (toBlob) {
      toBlob((blob) => {
        if (!blob) {
          setStatus('Could not save, try a screenshot.');
          return;
        }
        download(blob);
      });
      return;
    }

    try {
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setStatus('Saved image.');
    } catch {
      setStatus('Could not save, try a screenshot.');
    }
  }

  function onResize() {
    view = fitCanvas(canvas);
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    cell = Math.max(9, Math.min(16, Math.floor(Math.min(view.w, view.h) / 60)));
    field = new Field(view.w, view.h, cell);
    particles = new Particles(Math.floor(1600 + Math.min(view.w, view.h) * 2.2), rand);
    clearAll();
  }

  const ro = new ResizeObserver(() => onResize());
  ro.observe(document.body);

  let pointerDown = false;
  let lastPaintAt = 0;

  function eventPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (view.w / rect.width),
      y: (e.clientY - rect.top) * (view.h / rect.height),
    };
  }

  canvas.addEventListener('pointerdown', async (e) => {
    pointerDown = true;
    canvas.setPointerCapture(e.pointerId);
    const p = eventPos(e);
    const hue01 = rand();
    const tilt = (p.x / Math.max(1, view.w) - 0.5) * 2;
    addPulse(p.x, p.y, 1.1, hue01, tilt);
    lastPaintAt = now();
    setStatus('');
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointerDown) return;
    const t = now();
    if (t - lastPaintAt < 22) return;
    lastPaintAt = t;
    const p = eventPos(e);
    const hue01 = rand();
    const tilt = (p.y / Math.max(1, view.h) - 0.5) * -2;
    addPulse(p.x, p.y, 0.75, hue01, tilt);
  });

  canvas.addEventListener('pointerup', (e) => {
    pointerDown = false;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {}
  });
  canvas.addEventListener('pointercancel', () => {
    pointerDown = false;
  });

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const k = e.key;
    if (k === 'c' || k === 'C') {
      clearAll();
      return;
    }
    if (k === 's' || k === 'S') {
      saveImage();
      return;
    }
    if (k === 'h' || k === 'H') {
      try {
        helpDialog.showModal();
      } catch {
        setStatus('Help is not available here.');
      }
      return;
    }

    if (k.length === 1) {
      const midx = view.w * 0.5 + (rand() - 0.5) * view.w * 0.18;
      const midy = view.h * 0.52 + (rand() - 0.5) * view.h * 0.16;
      const code = k.charCodeAt(0);
      const hue01 = ((code * 0.017) % 1 + rand() * 0.12) % 1;
      const strength = 0.55 + ((code % 11) / 11) * 0.85;
      const tilt = (code % 17) / 17 - 0.5;
      addPulse(midx, midy, strength, hue01, tilt);
    }
  });

  toggleAudioBtn.addEventListener('click', async () => {
    try {
      const next = !audio.enabled;
      await audio.setEnabled(next);
      toggleAudioBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
      toggleAudioBtn.textContent = next ? 'Audio: on' : 'Audio: off';
      setStatus(next ? 'Audio on.' : 'Audio off.');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Audio failed.');
    }
  });

  newSeedBtn.addEventListener('click', () => {
    resetSeed();
  });

  clearBtn.addEventListener('click', () => {
    clearAll();
  });

  saveBtn.addEventListener('click', () => {
    saveImage();
  });

  helpBtn.addEventListener('click', () => {
    try {
      helpDialog.showModal();
    } catch {
      setStatus('Help is not available here.');
    }
  });

  // Start with a clean frame.
  clearAll();

  let lastT = now();
  function frame(t) {
    const dt = Math.min(0.05, Math.max(0.001, (t - lastT) / 1000));
    lastT = t;

    field.step(dt);

    // Fade the previous frame for trails.
    ctx.save();
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(6, 7, 12, ${Math.min(0.22, 0.06 + dt * 1.6)})`;
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.restore();

    particles.step(field, ctx, dt, view.w, view.h, t);

    requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      setStatus('');
    }
  });

  requestAnimationFrame(frame);
})();

