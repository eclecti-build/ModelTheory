(() => {
  "use strict";

  const canvas = document.getElementById("c");
  const uiReadout = document.getElementById("readout");
  const soundBtn = document.getElementById("soundBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  if (!(canvas instanceof HTMLCanvasElement) || !uiReadout || !soundBtn || !pauseBtn) return;

  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const PREFERS_REDUCED_MOTION =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const STORAGE_KEY = "yaw-kav:v1";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (t) => t * t * (3 - 2 * t);

  function hash32(x) {
    x |= 0;
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b);
    x ^= x >>> 16;
    return x >>> 0;
  }

  function rand2(ix, iy, seed) {
    const h = hash32(Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 144));
    return h / 4294967296;
  }

  function valueNoise(x, y, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;

    const u = smoothstep(xf);
    const v = smoothstep(yf);

    const a = rand2(xi, yi, seed);
    const b = rand2(xi + 1, yi, seed);
    const c = rand2(xi, yi + 1, seed);
    const d = rand2(xi + 1, yi + 1, seed);

    const ab = lerp(a, b, u);
    const cd = lerp(c, d, u);
    return lerp(ab, cd, v);
  }

  function curlField(x, y, t, yaw, depth, seed) {
    const scale = 1.35 + depth * 6.0;
    const px = x * scale + t * 0.09;
    const py = y * scale - t * 0.07;

    const e = 0.015;
    const n1 = valueNoise(px + e, py, seed);
    const n2 = valueNoise(px - e, py, seed);
    const n3 = valueNoise(px, py + e, seed);
    const n4 = valueNoise(px, py - e, seed);

    const dx = (n1 - n2) / (2 * e);
    const dy = (n3 - n4) / (2 * e);

    let vx = dy;
    let vy = -dx;

    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const rx = vx * cy - vy * sy;
    const ry = vx * sy + vy * cy;

    const strength = 0.75 + depth * 1.55;
    return [rx * strength, ry * strength];
  }

  function encodeState(s) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch {
      // ignore
    }
  }

  function decodeState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      return parsed;
    } catch {
      return null;
    }
  }

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.gain = null;
      this.filter = null;
      this.oscA = null;
      this.oscB = null;
      this.enabled = false;
      this.failed = false;
      this.lastError = "";
    }

    async enable() {
      if (this.failed) return false;
      if (this.enabled) return true;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) throw new Error("AudioContext not available");
        const ctx = new AC();
        await ctx.resume();

        const gain = ctx.createGain();
        gain.gain.value = 0.0001;

        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 700;
        filter.Q.value = 0.9;

        const oscA = ctx.createOscillator();
        oscA.type = "sawtooth";
        oscA.frequency.value = 110;

        const oscB = ctx.createOscillator();
        oscB.type = "triangle";
        oscB.frequency.value = 220;

        oscA.connect(filter);
        oscB.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        oscA.start();
        oscB.start();

        this.ctx = ctx;
        this.gain = gain;
        this.filter = filter;
        this.oscA = oscA;
        this.oscB = oscB;
        this.enabled = true;

        return true;
      } catch (e) {
        this.failed = true;
        this.lastError = e instanceof Error ? e.message : String(e);
        return false;
      }
    }

    disable() {
      this.enabled = false;
      try {
        if (this.gain && this.ctx) {
          const now = this.ctx.currentTime;
          this.gain.gain.cancelScheduledValues(now);
          this.gain.gain.setTargetAtTime(0.0001, now, 0.02);
        }
      } catch {
        // ignore
      }
    }

    update({ energy, yaw, depth }) {
      if (!this.enabled || !this.ctx || !this.gain || !this.filter || !this.oscA || !this.oscB) return;

      const now = this.ctx.currentTime;
      const y = yaw;
      const d = depth;

      const base = 55 + 90 * d;
      const wob = 25 * Math.sin(y * 0.7) + 12 * Math.cos(y * 1.3);
      const aFreq = clamp(base + wob, 35, 220);
      const bFreq = clamp(aFreq * (1.98 + 0.1 * Math.sin(y * 0.33)), 60, 520);

      const cutoff = clamp(350 + 2200 * d + 1400 * energy, 120, 5200);
      const level = clamp(0.012 + 0.065 * d + 0.09 * energy, 0.0, 0.16);

      this.oscA.frequency.setTargetAtTime(aFreq, now, 0.03);
      this.oscB.frequency.setTargetAtTime(bFreq, now, 0.03);
      this.filter.frequency.setTargetAtTime(cutoff, now, 0.04);
      this.gain.gain.setTargetAtTime(level, now, 0.05);
    }
  }

  const audio = new AudioEngine();

  const saved = decodeState() || {};

  let yaw = Number.isFinite(saved.yaw) ? saved.yaw : 0;
  let yawTarget = Number.isFinite(saved.yawTarget) ? saved.yawTarget : yaw;
  let depth = Number.isFinite(saved.depth) ? clamp(saved.depth, 0, 1) : 0.35;
  let paused = !!saved.paused;
  let wantSound = !!saved.wantSound;

  let seed = (Math.random() * 1e9) | 0;
  if (Number.isFinite(saved.seed)) seed = saved.seed | 0;

  let w = 1;
  let h = 1;
  let dpr = 1;

  const pointer = {
    x: 0.5,
    y: 0.5,
    down: false,
    lastX: 0,
    lastY: 0,
    active: false,
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener("resize", resize, { passive: true });
  resize();

  function makeParticles(count) {
    const arr = new Array(count);
    for (let i = 0; i < count; i++) {
      arr[i] = {
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.01,
        vy: (Math.random() - 0.5) * 0.01,
        age: Math.random() * 1000,
      };
    }
    return arr;
  }

  const particleCount = PREFERS_REDUCED_MOTION ? 2600 : 7200;
  let particles = makeParticles(particleCount);

  function resetAll() {
    yaw = 0;
    yawTarget = 0;
    depth = 0.35;
    seed = (Math.random() * 1e9) | 0;
    particles = makeParticles(particleCount);
  }

  function setPaused(next) {
    paused = !!next;
    pauseBtn.textContent = paused ? "Resume" : "Pause";
  }

  setPaused(paused);

  function setSoundUi() {
    soundBtn.textContent = wantSound ? "Sound: on" : "Sound: off";
  }

  setSoundUi();

  function canvasToNorm(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    return [clamp(nx, 0, 1), clamp(ny, 0, 1)];
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointer.down = true;
    pointer.active = true;
    pointer.lastX = e.clientX;
    pointer.lastY = e.clientY;
    const [nx, ny] = canvasToNorm(e.clientX, e.clientY);
    pointer.x = nx;
    pointer.y = ny;
  });

  canvas.addEventListener("pointermove", (e) => {
    const [nx, ny] = canvasToNorm(e.clientX, e.clientY);
    pointer.x = nx;
    pointer.y = ny;
    pointer.active = true;

    if (!pointer.down) return;
    const dx = e.clientX - pointer.lastX;
    const dy = e.clientY - pointer.lastY;
    pointer.lastX = e.clientX;
    pointer.lastY = e.clientY;

    yawTarget += dx * 0.008;
    depth = clamp(depth + dy * -0.0015, 0, 1);
  });

  const pointerUp = () => {
    pointer.down = false;
  };

  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", pointerUp);
  canvas.addEventListener("pointerleave", () => {
    pointer.active = false;
    pointer.down = false;
  });

  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const dy = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 220);
      depth = clamp(depth + dy * 0.0012, 0, 1);
    },
    { passive: false }
  );

  function togglePause() {
    setPaused(!paused);
  }

  pauseBtn.addEventListener("click", togglePause);

  async function toggleSound() {
    wantSound = !wantSound;
    setSoundUi();
    if (wantSound) {
      const ok = await audio.enable();
      if (!ok) {
        wantSound = false;
        setSoundUi();
      }
    } else {
      audio.disable();
    }
  }

  soundBtn.addEventListener("click", () => {
    void toggleSound();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      void toggleSound();
      return;
    }
    if (e.key === "r" || e.key === "R") {
      resetAll();
      return;
    }
    if (e.key === "p" || e.key === "P") {
      togglePause();
      return;
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) setPaused(true);
  });

  function drawFade(alpha) {
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(7, 8, 12, ${alpha})`;
    ctx.fillRect(0, 0, w, h);
  }

  let lastT = performance.now();
  let tAccum = 0;

  function frame(now) {
    const dt = clamp((now - lastT) / 1000, 0.001, 0.05);
    lastT = now;
    tAccum += dt;

    const yawFollow = 1 - Math.pow(0.0005, dt);
    yaw = lerp(yaw, yawTarget, yawFollow);

    const mx = pointer.active ? pointer.x : 0.5;
    const my = pointer.active ? pointer.y : 0.5;
    const r = 0.07 + 0.22 * depth;
    const r2 = r * r;

    if (!paused) {
      const fade = PREFERS_REDUCED_MOTION ? 0.22 : 0.12;
      drawFade(fade);

      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const baseA = `rgba(120, 190, 255, ${PREFERS_REDUCED_MOTION ? 0.25 : 0.18})`;
      const baseB = `rgba(255, 150, 220, ${PREFERS_REDUCED_MOTION ? 0.18 : 0.14})`;

      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = 1;

      let energySum = 0;
      let insidePath = new Path2D();
      let outsidePath = new Path2D();

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const ox = p.x;
        const oy = p.y;

        const dxm = ox - mx;
        const dym = oy - my;
        const d2 = dxm * dxm + dym * dym;
        const inside = d2 < r2;

        const [fx, fy] = curlField(ox, oy, tAccum, yaw, depth, seed);

        let ax = fx;
        let ay = fy;

        if (inside) {
          const d = Math.sqrt(d2) + 1e-4;
          const k = clamp((r - d) / r, 0, 1);
          const inv = 1 / d;
          const sink = (0.25 + 1.05 * depth) * k;
          const spin = (0.6 + 1.6 * depth) * k;

          const nx = dxm * inv;
          const ny = dym * inv;
          const tx = -ny;
          const ty = nx;

          const sx = -nx * sink;
          const sy2 = -ny * sink;
          const vx = tx * spin;
          const vy = ty * spin;

          ax = lerp(ax, sx + vx, k);
          ay = lerp(ay, sy2 + vy, k);
        }

        const drag = inside ? 0.86 : 0.9;
        p.vx = p.vx * drag + ax * (0.12 + 0.05 * depth);
        p.vy = p.vy * drag + ay * (0.12 + 0.05 * depth);

        const speed = Math.hypot(p.vx, p.vy);
        energySum += speed;

        const step = dt * (0.42 + 0.72 * depth);
        p.x = ox + p.vx * step;
        p.y = oy + p.vy * step;

        if (p.x < 0) p.x += 1;
        else if (p.x > 1) p.x -= 1;
        if (p.y < 0) p.y += 1;
        else if (p.y > 1) p.y -= 1;

        const x0 = ox * w;
        const y0 = oy * h;
        const x1 = p.x * w;
        const y1 = p.y * h;

        if (inside) {
          insidePath.moveTo(x0, y0);
          insidePath.lineTo(x1, y1);
        } else {
          outsidePath.moveTo(x0, y0);
          outsidePath.lineTo(x1, y1);
        }
      }

      ctx.strokeStyle = baseA;
      ctx.stroke(outsidePath);

      ctx.strokeStyle = baseB;
      ctx.stroke(insidePath);

      const avgEnergy = energySum / particles.length;
      if (wantSound) audio.update({ energy: clamp(avgEnergy * 18, 0, 1.2), yaw, depth });
    } else {
      drawFade(0.02);
    }

    const yawDeg = ((((yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) * 180) / Math.PI;
    const depthPct = Math.round(depth * 100);
    const cavPct = Math.round((0.07 + 0.22 * depth) * 100);

    let extra = "";
    if (audio.failed) extra = `Sound unavailable: ${audio.lastError}`;
    else if (wantSound && !audio.enabled) extra = "Sound is waiting for a click or key press.";

    uiReadout.textContent =
      `Yaw: ${yawDeg.toFixed(1)}°\n` +
      `Depth: ${depthPct}%\n` +
      `Kav radius: ${cavPct}% of min dimension\n` +
      `Particles: ${particles.length}\n` +
      `${paused ? "Paused" : "Running"}\n` +
      (extra ? `\n${extra}` : "");

    encodeState({ yaw, yawTarget, depth, paused, wantSound, seed });
    requestAnimationFrame(frame);
  }

  drawFade(1);
  requestAnimationFrame(frame);
})();
