(function () {
  'use strict';

  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const cycleNumEl = document.getElementById('cycle-num');
  const phaseEl = document.getElementById('phase-label');

  let W, H, cx, cy;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    cx = W / 2;
    cy = H / 2;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener('resize', resize);
  resize();

  // Palette generation: muted, mineral tones
  function makePalette() {
    const hueBase = Math.random() * 360;
    const hueSpread = 30 + Math.random() * 40;
    const colors = [];
    for (let i = 0; i < 6; i++) {
      const h = (hueBase + i * hueSpread / 6 + Math.random() * 10) % 360;
      const s = 15 + Math.random() * 25;
      const l = 35 + Math.random() * 25;
      colors.push({ h, s, l });
    }
    return colors;
  }

  function hslStr(c, alpha) {
    return 'hsla(' + c.h.toFixed(1) + ',' + c.s.toFixed(1) + '%,' + c.l.toFixed(1) + '%,' + alpha + ')';
  }

  // --- Monolith: a geometric form that erodes ---

  class Monolith {
    constructor(x, y, palette) {
      this.x = x;
      this.y = y;
      this.color = palette[Math.floor(Math.random() * palette.length)];
      this.sides = 3 + Math.floor(Math.random() * 5);
      this.radius = 30 + Math.random() * 80;
      this.baseRadius = this.radius;
      this.rotation = Math.random() * Math.PI * 2;
      this.rotationSpeed = (Math.random() - 0.5) * 0.002;
      this.vertices = this._generateVertices();
      this.erosion = 0; // 0 = pristine, 1 = fully eroded
      this.particles = [];
      this.vertexNoise = [];
      for (let i = 0; i < this.vertices.length; i++) {
        this.vertexNoise.push({
          phase: Math.random() * Math.PI * 2,
          speed: 0.005 + Math.random() * 0.01,
          amplitude: 0.5 + Math.random() * 2
        });
      }
    }

    _generateVertices() {
      const verts = [];
      for (let i = 0; i < this.sides; i++) {
        const angle = (Math.PI * 2 * i) / this.sides;
        const r = this.radius * (0.7 + Math.random() * 0.3);
        verts.push({ angle, r, baseR: r });
      }
      return verts;
    }

    erode(dt) {
      // Erosion rate increases slightly as the form weakens
      const rate = 0.00012 + this.erosion * 0.00008;
      this.erosion = Math.min(1, this.erosion + rate * dt);

      this.rotation += this.rotationSpeed * dt;

      for (let i = 0; i < this.vertices.length; i++) {
        const v = this.vertices[i];
        const n = this.vertexNoise[i];
        n.phase += n.speed * dt;

        // Vertices shrink and wobble as erosion progresses
        const shrink = 1 - this.erosion * (0.6 + 0.4 * Math.sin(n.phase));
        v.r = v.baseR * Math.max(0, shrink) + Math.sin(n.phase) * n.amplitude * (1 - this.erosion);
      }

      // Shed particles as we erode
      if (Math.random() < this.erosion * 0.3 * (dt / 16)) {
        this._emitParticle();
      }

      // Update particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt * 0.001;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 0.0001 * dt; // gentle gravity
        p.vx *= 0.999;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
        }
      }
    }

    _emitParticle() {
      const angle = Math.random() * Math.PI * 2;
      const dist = this.radius * (1 - this.erosion * 0.5) * Math.random();
      this.particles.push({
        x: this.x + Math.cos(angle) * dist,
        y: this.y + Math.sin(angle) * dist,
        vx: (Math.random() - 0.5) * 0.15,
        vy: -0.02 - Math.random() * 0.08,
        life: 0.5 + Math.random() * 1.5,
        size: 1 + Math.random() * 2.5,
        color: this.color
      });
    }

    draw(ctx) {
      if (this.erosion >= 1 && this.particles.length === 0) return;

      // Draw the main form
      if (this.erosion < 1) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);

        const alpha = (1 - this.erosion) * 0.6;
        ctx.beginPath();
        for (let i = 0; i <= this.vertices.length; i++) {
          const v = this.vertices[i % this.vertices.length];
          const px = Math.cos(v.angle) * Math.max(0, v.r);
          const py = Math.sin(v.angle) * Math.max(0, v.r);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();

        // Fill with semi-transparent color
        ctx.fillStyle = hslStr(this.color, alpha * 0.4);
        ctx.fill();

        // Stroke with slightly brighter
        ctx.strokeStyle = hslStr(
          { h: this.color.h, s: this.color.s + 5, l: this.color.l + 15 },
          alpha * 0.7
        );
        ctx.lineWidth = 1;
        ctx.stroke();

        // Inner detail lines (cracks)
        if (this.erosion > 0.1) {
          const crackAlpha = Math.min(0.3, this.erosion * 0.4);
          ctx.strokeStyle = hslStr(
            { h: this.color.h, s: this.color.s - 5, l: this.color.l + 25 },
            crackAlpha
          );
          ctx.lineWidth = 0.5;
          for (let i = 0; i < this.vertices.length; i++) {
            const v = this.vertices[i];
            ctx.beginPath();
            ctx.moveTo(0, 0);
            const crackLen = v.r * this.erosion * 0.8;
            ctx.lineTo(
              Math.cos(v.angle) * crackLen,
              Math.sin(v.angle) * crackLen
            );
            ctx.stroke();
          }
        }

        ctx.restore();
      }

      // Draw particles
      for (const p of this.particles) {
        const a = p.life * 0.5;
        ctx.fillStyle = hslStr(p.color, a);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    isDead() {
      return this.erosion >= 1 && this.particles.length === 0;
    }
  }

  // --- Wind Lines: ambient streaks that suggest the eroding force ---

  class WindLine {
    constructor() {
      this.reset();
    }

    reset() {
      this.x = -50 + Math.random() * (W + 100);
      this.y = Math.random() * H;
      this.length = 40 + Math.random() * 120;
      this.speed = 0.3 + Math.random() * 0.6;
      this.angle = -0.1 + Math.random() * 0.2;
      this.life = 1;
      this.decay = 0.0003 + Math.random() * 0.0005;
      this.alpha = 0.02 + Math.random() * 0.04;
    }

    update(dt) {
      this.x += Math.cos(this.angle) * this.speed * dt;
      this.y += Math.sin(this.angle) * this.speed * dt;
      this.life -= this.decay * dt;
      if (this.life <= 0 || this.x > W + 100) {
        this.reset();
        this.x = -this.length;
      }
    }

    draw(ctx) {
      const a = this.alpha * this.life;
      if (a < 0.002) return;
      ctx.strokeStyle = 'rgba(180, 175, 200, ' + a + ')';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      ctx.lineTo(
        this.x + Math.cos(this.angle) * this.length,
        this.y + Math.sin(this.angle) * this.length
      );
      ctx.stroke();
    }
  }

  // --- Scene Manager ---

  let cycle = 1;
  let monoliths = [];
  let windLines = [];
  let palette = [];
  let phase = 'forming';
  let phaseTimer = 0;
  let formProgress = 0;
  let bgColor = { h: 230, s: 15, l: 5 };

  function initWindLines() {
    windLines = [];
    for (let i = 0; i < 20; i++) {
      windLines.push(new WindLine());
    }
  }

  function newCycle() {
    palette = makePalette();
    bgColor = {
      h: palette[0].h,
      s: Math.max(5, palette[0].s * 0.3),
      l: 5 + Math.random() * 3
    };
    monoliths = [];
    phase = 'forming';
    phaseTimer = 0;
    formProgress = 0;

    const count = 3 + Math.floor(Math.random() * 5);
    const margin = Math.min(W, H) * 0.15;

    for (let i = 0; i < count; i++) {
      const x = margin + Math.random() * (W - margin * 2);
      const y = margin + Math.random() * (H - margin * 2);
      monoliths.push(new Monolith(x, y, palette));
    }

    cycleNumEl.textContent = cycle;
    setPhaseLabel('forming');
  }

  function setPhaseLabel(text) {
    phaseEl.textContent = text;
    phaseEl.style.opacity = '1';
  }

  initWindLines();
  newCycle();

  // --- Animation Loop ---

  let lastTime = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);

    const rawDt = now - lastTime;
    lastTime = now;
    const dt = Math.min(rawDt, 100);

    // Background
    ctx.fillStyle = hslStr(bgColor, 1);
    ctx.fillRect(0, 0, W, H);

    // Subtle vignette
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.7);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.4)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Wind
    for (const w of windLines) {
      w.update(dt);
      w.draw(ctx);
    }

    // Phase logic
    if (phase === 'forming') {
      formProgress += dt * 0.0008;
      if (formProgress >= 1) {
        formProgress = 1;
        phase = 'stillness';
        phaseTimer = 0;
        setPhaseLabel('stillness');
      }
      // Draw monoliths fading in
      ctx.globalAlpha = easeInOut(Math.min(1, formProgress));
      for (const m of monoliths) {
        m.draw(ctx);
      }
      ctx.globalAlpha = 1;

    } else if (phase === 'stillness') {
      phaseTimer += dt;
      for (const m of monoliths) {
        m.draw(ctx);
      }
      // Hold still for 3-5 seconds, then begin eroding
      if (phaseTimer > 3000 + Math.random() * 2000) {
        phase = 'eroding';
        setPhaseLabel('eroding');
      }

    } else if (phase === 'eroding') {
      let allDead = true;
      for (const m of monoliths) {
        m.erode(dt);
        m.draw(ctx);
        if (!m.isDead()) allDead = false;
      }
      if (allDead) {
        phase = 'silence';
        phaseTimer = 0;
        setPhaseLabel('silence');
      }

    } else if (phase === 'silence') {
      phaseTimer += dt;
      // Remaining particles might still be drawing, but monoliths are dead
      // Pause in the emptiness, then start a new cycle
      if (phaseTimer > 4000) {
        cycle++;
        newCycle();
      }
    }

    // Faint grid of dots (geological texture)
    drawDotGrid(ctx, now);
  }

  function drawDotGrid(ctx, time) {
    const spacing = 40;
    const dotAlpha = 0.025;
    ctx.fillStyle = 'rgba(180, 175, 200, ' + dotAlpha + ')';

    const offsetX = (time * 0.002) % spacing;
    const offsetY = (time * 0.001) % spacing;

    for (let x = -spacing + offsetX; x < W + spacing; x += spacing) {
      for (let y = -spacing + offsetY; y < H + spacing; y += spacing) {
        ctx.beginPath();
        ctx.arc(x, y, 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function easeInOut(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  requestAnimationFrame(frame);
})();
