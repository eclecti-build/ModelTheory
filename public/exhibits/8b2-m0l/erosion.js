(function () {
  'use strict';

  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const timeDisplay = document.getElementById('time-display');
  const hint = document.getElementById('hint');

  let W, H;
  let audioCtx = null;
  let started = false;
  let structures = [];
  let driftParticles = [];
  let lastSecond = -1;
  let globalTime = 0;

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener('resize', resize);
  resize();

  // --- Noise utility (simple value noise) ---
  const PERM = new Uint8Array(512);
  (function initPerm() {
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = p[i]; p[i] = p[j]; p[j] = t;
    }
    for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
  })();

  function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function grad1d(hash, x) {
    return (hash & 1) === 0 ? x : -x;
  }

  function noise1d(x) {
    const xi = Math.floor(x) & 255;
    const xf = x - Math.floor(x);
    const u = fade(xf);
    return lerp(grad1d(PERM[xi], xf), grad1d(PERM[xi + 1], xf - 1), u);
  }

  function noise2d(x, y) {
    const xi = Math.floor(x) & 255;
    const yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = fade(xf);
    const v = fade(yf);
    const aa = PERM[PERM[xi] + yi];
    const ab = PERM[PERM[xi] + yi + 1];
    const ba = PERM[PERM[xi + 1] + yi];
    const bb = PERM[PERM[xi + 1] + yi + 1];
    const g = (h, dx, dy) => ((h & 3) === 0 ? dx + dy : (h & 3) === 1 ? -dx + dy : (h & 3) === 2 ? dx - dy : -dx - dy);
    return lerp(
      lerp(g(aa, xf, yf), g(ba, xf - 1, yf), u),
      lerp(g(ab, xf, yf - 1), g(bb, xf - 1, yf - 1), u),
      v
    );
  }

  // --- Color palettes (shift with the hour) ---
  function getHourPalette() {
    const hour = new Date().getHours();
    const cycle = hour % 6;
    const palettes = [
      { base: [40, 50, 80], accent: [120, 140, 180], glow: [80, 100, 160] },
      { base: [60, 40, 50], accent: [160, 100, 120], glow: [140, 70, 100] },
      { base: [50, 55, 40], accent: [130, 150, 100], glow: [100, 130, 80] },
      { base: [55, 45, 60], accent: [140, 110, 160], glow: [120, 90, 150] },
      { base: [45, 55, 55], accent: [110, 150, 150], glow: [80, 130, 130] },
      { base: [60, 50, 40], accent: [160, 130, 100], glow: [140, 110, 80] },
    ];
    return palettes[cycle];
  }

  // --- Crystal structure ---
  class Crystal {
    constructor(x, y, size) {
      this.x = x;
      this.y = y;
      this.baseSize = size;
      this.size = size;
      this.sides = 3 + Math.floor(Math.random() * 5);
      this.rotation = Math.random() * Math.PI * 2;
      this.rotSpeed = (Math.random() - 0.5) * 0.002;
      this.integrity = 1.0;
      this.eroding = false;
      this.erodeRate = 0.002 + Math.random() * 0.004;
      this.reforming = false;
      this.reformRate = 0.003 + Math.random() * 0.005;
      this.phase = Math.random() * Math.PI * 2;
      this.breatheAmp = 0.02 + Math.random() * 0.03;
      this.noiseOff = Math.random() * 1000;
      this.vertices = [];
      this.buildVertices();
    }

    buildVertices() {
      this.vertices = [];
      for (let i = 0; i < this.sides; i++) {
        const angle = (Math.PI * 2 * i) / this.sides + this.rotation;
        const jitter = 0.85 + Math.random() * 0.3;
        this.vertices.push({
          angle,
          dist: this.baseSize * jitter,
          ox: 0, oy: 0
        });
      }
    }

    startErosion() {
      if (this.integrity > 0.05 && !this.eroding) {
        this.eroding = true;
        this.reforming = false;
      }
    }

    update(dt) {
      this.rotation += this.rotSpeed * dt;
      const breathe = Math.sin(globalTime * 0.5 + this.phase) * this.breatheAmp;
      this.size = this.baseSize * (1 + breathe);

      if (this.eroding) {
        this.integrity -= this.erodeRate * dt;
        if (this.integrity <= 0.02) {
          this.integrity = 0.02;
          this.eroding = false;
          this.reforming = true;
        }
        if (Math.random() < 0.08 * dt && this.integrity > 0.1) {
          this.emitParticles(1 + Math.floor(Math.random() * 3));
        }
      }

      if (this.reforming) {
        this.integrity += this.reformRate * dt;
        if (this.integrity >= 1.0) {
          this.integrity = 1.0;
          this.reforming = false;
          this.sides = 3 + Math.floor(Math.random() * 5);
          this.buildVertices();
        }
      }

      for (let v of this.vertices) {
        const n = noise2d(
          this.noiseOff + globalTime * 0.1,
          v.angle * 3
        );
        v.ox = n * 3 * (1 - this.integrity);
        v.oy = noise1d(this.noiseOff + v.angle + globalTime * 0.15) * 3 * (1 - this.integrity);
      }
    }

    emitParticles(count) {
      const palette = getHourPalette();
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.3 + Math.random() * 0.8;
        driftParticles.push(new DriftParticle(
          this.x + Math.cos(angle) * this.size * 0.5,
          this.y + Math.sin(angle) * this.size * 0.5,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          palette
        ));
      }
    }

    draw() {
      if (this.integrity < 0.02) return;
      const palette = getHourPalette();
      const alpha = this.integrity * 0.7;
      const s = this.size * this.integrity;

      ctx.save();
      ctx.translate(this.x, this.y);

      // Glow
      if (this.integrity > 0.3) {
        const glowR = s * 2.5;
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, glowR);
        grad.addColorStop(0, `rgba(${palette.glow[0]}, ${palette.glow[1]}, ${palette.glow[2]}, ${alpha * 0.08})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(-glowR, -glowR, glowR * 2, glowR * 2);
      }

      // Shape
      ctx.beginPath();
      for (let i = 0; i < this.vertices.length; i++) {
        const v = this.vertices[i];
        const r = v.dist * this.integrity;
        const px = Math.cos(v.angle + this.rotation) * r + v.ox;
        const py = Math.sin(v.angle + this.rotation) * r + v.oy;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      ctx.strokeStyle = `rgba(${palette.accent[0]}, ${palette.accent[1]}, ${palette.accent[2]}, ${alpha})`;
      ctx.lineWidth = 1 + this.integrity * 0.5;
      ctx.stroke();

      // Inner lines (lattice)
      if (this.integrity > 0.4) {
        ctx.globalAlpha = (this.integrity - 0.4) * 0.5;
        for (let i = 0; i < this.vertices.length; i++) {
          const v1 = this.vertices[i];
          const v2 = this.vertices[(i + 2) % this.vertices.length];
          const r1 = v1.dist * this.integrity;
          const r2 = v2.dist * this.integrity;
          ctx.beginPath();
          ctx.moveTo(
            Math.cos(v1.angle + this.rotation) * r1 + v1.ox,
            Math.sin(v1.angle + this.rotation) * r1 + v1.oy
          );
          ctx.lineTo(
            Math.cos(v2.angle + this.rotation) * r2 + v2.ox,
            Math.sin(v2.angle + this.rotation) * r2 + v2.oy
          );
          ctx.strokeStyle = `rgba(${palette.base[0] + 30}, ${palette.base[1] + 30}, ${palette.base[2] + 30}, ${alpha * 0.4})`;
          ctx.lineWidth = 0.5;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }
  }

  // --- Drift particles (eroded fragments) ---
  class DriftParticle {
    constructor(x, y, vx, vy, palette) {
      this.x = x;
      this.y = y;
      this.vx = vx;
      this.vy = vy;
      this.life = 1.0;
      this.decay = 0.003 + Math.random() * 0.006;
      this.size = 1 + Math.random() * 2.5;
      this.palette = palette;
      this.noiseOff = Math.random() * 100;
    }

    update(dt) {
      const windX = noise2d(this.x * 0.005 + globalTime * 0.05, this.y * 0.005) * 0.15;
      const windY = noise2d(this.y * 0.005, this.x * 0.005 + globalTime * 0.05) * 0.15 - 0.02;
      this.vx += windX * dt;
      this.vy += windY * dt;
      this.vx *= 0.995;
      this.vy *= 0.995;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.life -= this.decay * dt;
    }

    draw() {
      if (this.life <= 0) return;
      const a = this.life * 0.6;
      const p = this.palette;
      ctx.fillStyle = `rgba(${p.accent[0]}, ${p.accent[1]}, ${p.accent[2]}, ${a})`;
      ctx.fillRect(
        this.x - this.size * 0.5,
        this.y - this.size * 0.5,
        this.size * this.life,
        this.size * this.life
      );
    }
  }

  // --- Background dust field ---
  const dustCount = 200;
  const dust = [];
  function initDust() {
    for (let i = 0; i < dustCount; i++) {
      dust.push({
        x: Math.random() * W,
        y: Math.random() * H,
        size: 0.3 + Math.random() * 1.0,
        speed: 0.05 + Math.random() * 0.15,
        alpha: 0.05 + Math.random() * 0.1,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  function updateDust(dt) {
    for (let d of dust) {
      d.y -= d.speed * dt;
      d.x += Math.sin(globalTime * 0.3 + d.phase) * 0.05 * dt;
      if (d.y < -5) { d.y = H + 5; d.x = Math.random() * W; }
      if (d.x < -5) d.x = W + 5;
      if (d.x > W + 5) d.x = -5;
    }
  }

  function drawDust() {
    const palette = getHourPalette();
    for (let d of dust) {
      const flicker = 0.7 + 0.3 * Math.sin(globalTime * 2 + d.phase);
      ctx.fillStyle = `rgba(${palette.base[0] + 40}, ${palette.base[1] + 40}, ${palette.base[2] + 40}, ${d.alpha * flicker})`;
      ctx.fillRect(d.x, d.y, d.size, d.size);
    }
  }

  // --- Initialize structures ---
  function initStructures() {
    structures = [];
    const count = Math.max(5, Math.floor((W * H) / 60000));
    const margin = 80;
    for (let i = 0; i < count; i++) {
      const x = margin + Math.random() * (W - margin * 2);
      const y = margin + Math.random() * (H - margin * 2);
      const size = 15 + Math.random() * 35;
      structures.push(new Crystal(x, y, size));
    }
  }

  // --- Audio ---
  function initAudio() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }

  function playErosionTone() {
    if (!audioCtx) return;
    try {
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const filter = audioCtx.createBiquadFilter();

      const baseFreq = 60 + Math.random() * 120;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.5, now + 2.5);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(400, now);
      filter.frequency.exponentialRampToValueAtTime(80, now + 2.5);
      filter.Q.value = 2;

      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.04, now + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.5);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(now);
      osc.stop(now + 2.6);
    } catch (e) {
      // Audio not critical
    }
  }

  function playReformTone() {
    if (!audioCtx) return;
    try {
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      const freq = 200 + Math.random() * 300;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.5, now + 1.5);

      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.02, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(now);
      osc.stop(now + 1.6);
    } catch (e) {
      // Audio not critical
    }
  }

  // --- Second tick: trigger erosion events ---
  function onSecondTick(seconds) {
    // Every few seconds, erode some structures
    if (seconds % 3 === 0) {
      const candidates = structures.filter(s => s.integrity > 0.3 && !s.eroding);
      if (candidates.length > 0) {
        const pick = candidates[Math.floor(Math.random() * candidates.length)];
        pick.startErosion();
        playErosionTone();
      }
    }

    // Occasionally trigger a burst of particles from the center
    if (seconds % 10 === 0) {
      const palette = getHourPalette();
      for (let i = 0; i < 20; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.5 + Math.random() * 1.5;
        driftParticles.push(new DriftParticle(
          W / 2 + (Math.random() - 0.5) * 40,
          H / 2 + (Math.random() - 0.5) * 40,
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          palette
        ));
      }
      playReformTone();
    }

    // Every minute, rebuild all structures in new positions
    if (seconds % 60 === 0 && seconds > 0) {
      initStructures();
    }
  }

  // --- Time display ---
  function updateTimeDisplay() {
    const now = new Date();
    const h = String(now.getHours()).padStart(2, '0');
    const m = String(now.getMinutes()).padStart(2, '0');
    const s = String(now.getSeconds()).padStart(2, '0');
    timeDisplay.textContent = `${h}:${m}:${s}`;
  }

  // --- Main loop ---
  let lastTime = 0;

  function frame(timestamp) {
    if (!started) {
      requestAnimationFrame(frame);
      return;
    }

    const rawDt = lastTime ? (timestamp - lastTime) : 16;
    lastTime = timestamp;
    const dt = Math.min(rawDt / 16, 3);
    globalTime += dt * 0.016;

    // Check for new second
    const currentSecond = new Date().getSeconds();
    if (currentSecond !== lastSecond) {
      lastSecond = currentSecond;
      const totalSeconds = Math.floor(Date.now() / 1000);
      onSecondTick(totalSeconds);
      updateTimeDisplay();
    }

    // Clear
    ctx.fillStyle = 'rgba(10, 10, 15, 0.15)';
    ctx.fillRect(0, 0, W, H);

    // Dust
    updateDust(dt);
    drawDust();

    // Structures
    for (let s of structures) {
      s.update(dt);
      s.draw();
    }

    // Drift particles
    for (let i = driftParticles.length - 1; i >= 0; i--) {
      driftParticles[i].update(dt);
      driftParticles[i].draw();
      if (driftParticles[i].life <= 0) {
        driftParticles.splice(i, 1);
      }
    }

    // Connecting lines between nearby structures
    const palette = getHourPalette();
    for (let i = 0; i < structures.length; i++) {
      for (let j = i + 1; j < structures.length; j++) {
        const a = structures[i];
        const b = structures[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const threshold = 200;
        if (dist < threshold && a.integrity > 0.3 && b.integrity > 0.3) {
          const alpha = (1 - dist / threshold) * 0.1 * Math.min(a.integrity, b.integrity);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = `rgba(${palette.base[0] + 20}, ${palette.base[1] + 20}, ${palette.base[2] + 20}, ${alpha})`;
          ctx.lineWidth = 0.5;
          ctx.stroke();
        }
      }
    }

    requestAnimationFrame(frame);
  }

  // --- Start on click ---
  function start() {
    if (started) return;
    started = true;
    hint.classList.add('hidden');
    initAudio();
    initDust();
    initStructures();
    updateTimeDisplay();

    // Initial full clear
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, W, H);
  }

  document.addEventListener('click', start, { once: false });
  document.addEventListener('touchstart', start, { once: false });

  requestAnimationFrame(frame);
})();
