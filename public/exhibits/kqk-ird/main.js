/* Threadfield: canvas + optional audio, fully client-side */

(() => {
  const canvas = document.getElementById("c");
  const soundBtn = document.getElementById("soundBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const resetBtn = document.getElementById("resetBtn");
  const statusText = document.getElementById("statusText");

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const DPR_MAX = 2.25;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const hypot2 = (dx, dy) => dx * dx + dy * dy;

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t: 0,
    frame: 0,
    paused: false,
    running: true,
    zoom: 1,
    pointer: {
      x: 0.5,
      y: 0.5,
      px: 0.5,
      py: 0.5,
      down: false,
      moved: false,
      lastDownAt: 0,
    },
    points: /** @type {Array<Point>} */ ([]),
    neighbors: /** @type {Array<number[]>} */ ([]),
    audio: null,
  };

  /**
   * @typedef {{
   *  x:number, y:number,
   *  vx:number, vy:number,
   *  phase:number,
   *  hue:number,
   *  pluck:number,
   *  mass:number
   * }} Point
   */

  function setStatus(msg) {
    statusText.textContent = msg;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.w = Math.max(1, rect.width);
    state.h = Math.max(1, rect.height);
    state.dpr = Math.min(DPR_MAX, Math.max(1, window.devicePixelRatio || 1));

    const pw = Math.floor(state.w * state.dpr);
    const ph = Math.floor(state.h * state.dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }

    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  }

  function seededRand(seed) {
    // small LCG for stable reset
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function makePoints(seed = (Date.now() & 0xfffffff) >>> 0) {
    const rand = seededRand(seed);
    const area = state.w * state.h;
    const target = clamp(Math.floor(Math.sqrt(area) * 0.65), 46, 110);
    const pts = [];

    for (let i = 0; i < target; i++) {
      const x = rand();
      const y = rand();
      const a = rand() * Math.PI * 2;
      const s = lerp(0.02, 0.12, rand());
      pts.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        phase: rand() * 1000,
        hue: (rand() * 360) % 360,
        pluck: 0,
        mass: lerp(0.65, 1.35, rand()),
      });
    }

    state.points = pts;
    state.neighbors = pts.map(() => []);
    state.frame = 0;
  }

  function field(x, y, t) {
    // smooth pseudo-field from trig blends
    const z = 0.7 / state.zoom;
    const a = Math.sin((x * 2.1 + t * 0.16) * z) + Math.cos((y * 1.7 - t * 0.12) * z);
    const b = Math.cos((x * 1.3 - t * 0.09) * z) - Math.sin((y * 2.4 + t * 0.14) * z);
    const c = Math.sin((x + y + t * 0.08) * 1.6 * z);
    const ang = (a * 1.2 + b * 1.1 + c * 0.9) * Math.PI;
    const mag = 0.12 + 0.08 * Math.sin((a + b) * 1.3);
    return { ax: Math.cos(ang) * mag, ay: Math.sin(ang) * mag };
  }

  function recomputeNeighbors() {
    const pts = state.points;
    const k = 3;
    const n = pts.length;
    const out = Array.from({ length: n }, () => []);

    for (let i = 0; i < n; i++) {
      const pi = pts[i];
      /** @type {Array<{j:number,d:number}>} */
      const best = [];
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const pj = pts[j];
        const dx = (pi.x - pj.x) * state.w;
        const dy = (pi.y - pj.y) * state.h;
        const d = dx * dx + dy * dy;
        if (best.length < k) {
          best.push({ j, d });
          if (best.length === k) best.sort((u, v) => u.d - v.d);
        } else if (d < best[best.length - 1].d) {
          best[best.length - 1] = { j, d };
          best.sort((u, v) => u.d - v.d);
        }
      }
      out[i] = best.map((b) => b.j);
    }

    state.neighbors = out;
  }

  function pluckAt(nx, ny, strength = 1) {
    const pts = state.points;
    let best = -1;
    let bd = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const dx = (p.x - nx) * state.w;
      const dy = (p.y - ny) * state.h;
      const d = dx * dx + dy * dy;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (best >= 0) {
      pts[best].pluck = clamp(pts[best].pluck + strength, 0, 1.6);
      if (state.audio) state.audio.pluck(best, pts[best].pluck);
    }
  }

  function update(dt) {
    const pts = state.points;
    const p = state.pointer;

    const ux = p.x;
    const uy = p.y;
    const pull = p.down ? 0.9 : 0.55;

    for (let i = 0; i < pts.length; i++) {
      const q = pts[i];
      const fx = q.x * 2 - 1;
      const fy = q.y * 2 - 1;

      const f = field(fx + ux * 0.7, fy + uy * 0.7, state.t + q.phase);
      const dxp = (q.x - ux);
      const dyp = (q.y - uy);
      const dp2 = dxp * dxp + dyp * dyp;
      const swirl = 0.12 / (0.06 + dp2);

      const ax = f.ax + (-dyp) * swirl * pull;
      const ay = f.ay + (dxp) * swirl * pull;

      q.vx = q.vx * 0.985 + (ax * dt) / q.mass;
      q.vy = q.vy * 0.985 + (ay * dt) / q.mass;

      q.x += q.vx * dt;
      q.y += q.vy * dt;

      // soft bounds with wrap and slight energy loss
      if (q.x < -0.05) q.x += 1.1;
      if (q.x > 1.05) q.x -= 1.1;
      if (q.y < -0.05) q.y += 1.1;
      if (q.y > 1.05) q.y -= 1.1;

      q.pluck *= Math.pow(0.001, dt / 3.2);
    }

    if ((state.frame % 10) === 0) recomputeNeighbors();

    if (state.audio) state.audio.update(pts, ux, uy);
  }

  function draw() {
    const w = state.w;
    const h = state.h;
    const pts = state.points;
    const nbs = state.neighbors;

    // translucent clear for trails
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(7, 8, 12, 0.18)";
    ctx.fillRect(0, 0, w, h);

    const p = state.pointer;
    const px = p.x * w;
    const py = p.y * h;

    // glow around pointer
    const g = ctx.createRadialGradient(px, py, 0, px, py, Math.min(w, h) * 0.35);
    g.addColorStop(0, "rgba(120,160,255,0.14)");
    g.addColorStop(1, "rgba(120,160,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const ax = a.x * w;
      const ay = a.y * h;
      const list = nbs[i] || [];

      for (let k = 0; k < list.length; k++) {
        const j = list[k];
        const b = pts[j];
        const bx = b.x * w;
        const by = b.y * h;

        const dx = ax - bx;
        const dy = ay - by;
        const d = Math.sqrt(dx * dx + dy * dy);
        const dn = d / Math.min(w, h);

        const midx = (ax + bx) * 0.5;
        const midy = (ay + by) * 0.5;
        const bend = (0.28 + 0.9 * a.pluck) * (0.5 - dn);
        const cx = midx + (-dy) * bend;
        const cy = midy + (dx) * bend;

        const hue = (a.hue + b.hue) * 0.5 + 40 * Math.sin(state.t * 0.12 + dn * 7);
        const alpha = clamp(0.22 + 0.65 * (1 - dn) + 0.3 * a.pluck, 0, 0.95);
        const width = clamp(0.7 + 2.1 * (1 - dn) + 2.2 * a.pluck, 0.6, 4.6);

        ctx.strokeStyle = `hsla(${hue}, 80%, 62%, ${alpha})`;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.quadraticCurveTo(cx, cy, bx, by);
        ctx.stroke();
      }
    }

    // nodes
    ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < pts.length; i++) {
      const q = pts[i];
      const x = q.x * w;
      const y = q.y * h;
      const r = 1.1 + 2.1 * q.pluck;
      const a = clamp(0.35 + 0.45 * q.pluck, 0, 0.9);
      ctx.fillStyle = `hsla(${q.hue}, 80%, 70%, ${a})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = "source-over";
  }

  class AudioEngine {
    constructor() {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();

      this.master = this.ctx.createGain();
      this.master.gain.value = 0.0001;

      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = "lowpass";
      this.filter.frequency.value = 1400;
      this.filter.Q.value = 0.7;

      this.comp = this.ctx.createDynamicsCompressor();
      this.comp.threshold.value = -22;
      this.comp.knee.value = 24;
      this.comp.ratio.value = 7;
      this.comp.attack.value = 0.006;
      this.comp.release.value = 0.14;

      this.filter.connect(this.comp);
      this.comp.connect(this.master);
      this.master.connect(this.ctx.destination);

      this.enabled = false;
      this.voices = [];
      this.voiceCount = 12;
      this.scale = [0, 2, 3, 5, 7, 10]; // minor-ish
      this.baseHz = 92.5;
      this._tmp = { f: 0, g: 0 };

      for (let i = 0; i < this.voiceCount; i++) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        gain.gain.value = 0.00001;
        osc.type = i % 3 === 0 ? "triangle" : "sine";
        osc.frequency.value = 120 + i * 10;
        osc.connect(gain);
        gain.connect(this.filter);
        osc.start();
        this.voices.push({ osc, gain, lastF: osc.frequency.value, lastG: 0 });
      }
    }

    async ensureRunning() {
      if (this.ctx.state !== "running") {
        try {
          await this.ctx.resume();
        } catch {
          // ignore
        }
      }
    }

    setEnabled(on) {
      this.enabled = on;
      const now = this.ctx.currentTime;
      const target = on ? 0.55 : 0.0001;
      this.master.gain.setTargetAtTime(target, now, 0.04);
      this.filter.frequency.setTargetAtTime(on ? 1600 : 900, now, 0.06);
    }

    quantize(freq) {
      // map frequency to nearest scale step in an octave ladder
      const a = Math.log2(freq / this.baseHz);
      const oct = Math.floor(a);
      const within = (a - oct) * 12;
      let best = this.scale[0];
      let bd = Infinity;
      for (const s of this.scale) {
        const d = Math.abs(within - s);
        if (d < bd) {
          bd = d;
          best = s;
        }
      }
      const semi = oct * 12 + best;
      return this.baseHz * Math.pow(2, semi / 12);
    }

    pluck(pointIndex, amount) {
      // adds a short accent to the mapped voice
      const i = pointIndex % this.voiceCount;
      const v = this.voices[i];
      const now = this.ctx.currentTime;
      const bump = clamp(0.06 + 0.16 * amount, 0.04, 0.22);
      v.gain.gain.cancelScheduledValues(now);
      v.gain.gain.setTargetAtTime(clamp(v.lastG + bump, 0, 0.35), now, 0.01);
      v.gain.gain.setTargetAtTime(0.00001, now + 0.06, 0.14);
    }

    update(points, ux, uy) {
      if (!this.enabled) return;
      const now = this.ctx.currentTime;

      // pointer influences brightness and cutoff
      const center = hypot2(ux - 0.5, uy - 0.5);
      const cutoff = lerp(900, 2400, clamp(1 - center * 2.2, 0, 1));
      this.filter.frequency.setTargetAtTime(cutoff, now, 0.05);

      const stride = Math.max(1, Math.floor(points.length / this.voiceCount));
      for (let i = 0; i < this.voiceCount; i++) {
        const p = points[(i * stride) % points.length];

        const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
        const fy = 1 - p.y;
        const raw = 70 + 520 * fy + 240 * speed;
        const f = this.quantize(raw);

        const dx = p.x - ux;
        const dy = p.y - uy;
        const d2 = dx * dx + dy * dy;
        const near = 1 / (1 + d2 * 18);
        const g = clamp(0.02 + 0.12 * near + 0.16 * p.pluck, 0.00001, 0.26);

        const v = this.voices[i];
        v.lastF = f;
        v.lastG = g;
        v.osc.frequency.setTargetAtTime(f, now, 0.03);
        v.gain.gain.setTargetAtTime(g, now, 0.05);
      }
    }
  }

  function tick(ts) {
    if (!state.running) return;
    if (!state._last) state._last = ts;
    const rawDt = (ts - state._last) / 1000;
    state._last = ts;

    const dt = clamp(rawDt, 0.001, 0.05);
    if (!state.paused) {
      state.t += dt;
      update(dt * 60);
    }
    draw();
    state.frame++;
    requestAnimationFrame(tick);
  }

  function togglePause() {
    state.paused = !state.paused;
    pauseBtn.textContent = state.paused ? "Resume" : "Pause";
    setStatus(state.paused ? "Paused." : "Running.");
  }

  function resetAll() {
    makePoints();
    ctx.fillStyle = "rgb(7, 8, 12)";
    ctx.fillRect(0, 0, state.w, state.h);
    setStatus("Reset.");
  }

  function supportsAudio() {
    return !!(window.AudioContext || window.webkitAudioContext);
  }

  async function toggleSound() {
    if (!supportsAudio()) {
      soundBtn.disabled = true;
      setStatus("Audio is not available here.");
      return;
    }

    if (!state.audio) state.audio = new AudioEngine();
    await state.audio.ensureRunning();

    state.audio.enabled = !state.audio.enabled;
    state.audio.setEnabled(state.audio.enabled);

    soundBtn.textContent = state.audio.enabled ? "Mute sound" : "Start sound";
    setStatus(state.audio.enabled ? "Sound on." : "Sound off.");
  }

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    state.pointer.px = state.pointer.x;
    state.pointer.py = state.pointer.y;
    state.pointer.x = clamp(x, 0, 1);
    state.pointer.y = clamp(y, 0, 1);
    state.pointer.moved = true;
  }

  function onPointerDown(e) {
    state.pointer.down = true;
    state.pointer.lastDownAt = performance.now();
    onPointerMove(e);
    pluckAt(state.pointer.x, state.pointer.y, 1.1);
  }

  function onPointerUp() {
    state.pointer.down = false;
  }

  function onWheel(e) {
    // zoom is gentle, and bounded
    const s = Math.exp(-e.deltaY * 0.0012);
    state.zoom = clamp(state.zoom * s, 0.55, 2.2);
    setStatus(`Zoom ${state.zoom.toFixed(2)}.`);
    e.preventDefault();
  }

  function init() {
    resize();
    makePoints();
    ctx.fillStyle = "rgb(7, 8, 12)";
    ctx.fillRect(0, 0, state.w, state.h);

    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      state.paused = true;
      pauseBtn.textContent = "Resume";
      setStatus("Paused to respect reduced motion.");
    }

    window.addEventListener("resize", () => {
      resize();
      setStatus("Resized.");
    });

    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    canvas.addEventListener("pointercancel", onPointerUp, { passive: true });
    canvas.addEventListener("wheel", onWheel, { passive: false });

    soundBtn.addEventListener("click", () => {
      toggleSound();
    });
    pauseBtn.addEventListener("click", togglePause);
    resetBtn.addEventListener("click", resetAll);

    if (!supportsAudio()) {
      soundBtn.disabled = true;
      soundBtn.textContent = "Sound unavailable";
      setStatus("Audio is not available here. Visuals still work.");
    }

    requestAnimationFrame(tick);
  }

  init();
})();

