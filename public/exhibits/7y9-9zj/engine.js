(function () {
  'use strict';

  const canvas = document.getElementById('ocean');
  const ctx = canvas.getContext('2d');
  const hint = document.getElementById('hint');

  let W, H, dpr;
  let particles = [];
  let attractors = [];
  let time = 0;
  let hasInteracted = false;

  const PARTICLE_COUNT = 2400;
  const TRAIL_ALPHA = 0.04;
  const ATTRACTOR_DECAY = 0.997;
  const ATTRACTOR_MIN_STRENGTH = 0.05;
  const BASE_FLOW_SPEED = 0.3;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Simplex-like noise via sine stacking
  function flowField(x, y, t) {
    const scale = 0.003;
    const s1 = Math.sin(x * scale * 1.2 + t * 0.15) * Math.cos(y * scale * 0.8 + t * 0.12);
    const s2 = Math.sin((x + y) * scale * 0.7 - t * 0.08) * 0.6;
    const s3 = Math.cos(x * scale * 0.4 - y * scale * 1.1 + t * 0.2) * 0.4;
    const angle = (s1 + s2 + s3) * Math.PI * 2;
    return angle;
  }

  function createParticle() {
    return {
      x: Math.random() * W,
      y: Math.random() * H,
      px: 0,
      py: 0,
      vx: 0,
      vy: 0,
      life: Math.random() * 300 + 200,
      maxLife: 0,
      age: 0,
      hueOffset: Math.random() * 40 - 20,
      size: Math.random() * 1.2 + 0.4,
    };
  }

  function initParticle(p) {
    p.x = Math.random() * W;
    p.y = Math.random() * H;
    p.px = p.x;
    p.py = p.y;
    p.vx = 0;
    p.vy = 0;
    p.life = Math.random() * 300 + 200;
    p.maxLife = p.life;
    p.age = 0;
  }

  function init() {
    resize();
    particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = createParticle();
      initParticle(p);
      p.age = Math.random() * p.life;
      particles.push(p);
    }
    ctx.fillStyle = '#020810';
    ctx.fillRect(0, 0, W, H);
  }

  function addAttractor(x, y) {
    const strength = 1.0 + Math.random() * 0.5;
    const sign = Math.random() < 0.3 ? -1 : 1; // 30% chance of repulsor
    attractors.push({
      x: x,
      y: y,
      strength: strength * sign,
      originalStrength: strength * sign,
      radius: 80 + Math.random() * 120,
      birth: time,
    });

    // Ripple effect: briefly boost nearby particles
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 200) {
        const push = (1 - dist / 200) * 2;
        p.vx += (dx / dist) * push * sign;
        p.vy += (dy / dist) * push * sign;
      }
    }
  }

  function update() {
    time += 0.016;

    // Decay and cull attractors
    for (let i = attractors.length - 1; i >= 0; i--) {
      attractors[i].strength *= ATTRACTOR_DECAY;
      if (Math.abs(attractors[i].strength) < ATTRACTOR_MIN_STRENGTH) {
        attractors.splice(i, 1);
      }
    }

    // Tidal phase: a slow oscillation that shifts the global flow
    const tidalPhase = Math.sin(time * 0.05) * 0.5;
    const tidalDrift = Math.cos(time * 0.03) * 0.15;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.px = p.x;
      p.py = p.y;

      // Base flow field
      const angle = flowField(p.x, p.y, time + tidalPhase);
      let fx = Math.cos(angle) * BASE_FLOW_SPEED;
      let fy = Math.sin(angle) * BASE_FLOW_SPEED;

      // Tidal drift
      fx += tidalDrift;
      fy += Math.sin(time * 0.04 + p.x * 0.001) * 0.05;

      // Attractor influence
      for (let j = 0; j < attractors.length; j++) {
        const a = attractors[j];
        const dx = a.x - p.x;
        const dy = a.y - p.y;
        const distSq = dx * dx + dy * dy;
        const dist = Math.sqrt(distSq);
        const r = a.radius;

        if (dist < r && dist > 1) {
          const falloff = 1 - dist / r;
          const force = falloff * falloff * a.strength * 0.8;

          // Spiral: mix radial pull with tangential swirl
          const radialX = dx / dist;
          const radialY = dy / dist;
          const tangentX = -radialY;
          const tangentY = radialX;

          fx += (radialX * 0.4 + tangentX * 0.6) * force;
          fy += (radialY * 0.4 + tangentY * 0.6) * force;
        }
      }

      p.vx = p.vx * 0.92 + fx * 0.08;
      p.vy = p.vy * 0.92 + fy * 0.08;
      p.x += p.vx;
      p.y += p.vy;
      p.age++;

      if (p.age > p.life || p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20) {
        initParticle(p);
      }
    }
  }

  function draw() {
    // Fade layer for trails
    ctx.fillStyle = 'rgba(2, 8, 16, ' + TRAIL_ALPHA + ')';
    ctx.fillRect(0, 0, W, H);

    // Draw attractor glows
    for (let j = 0; j < attractors.length; j++) {
      const a = attractors[j];
      const opacity = Math.min(Math.abs(a.strength) / Math.abs(a.originalStrength), 1) * 0.15;
      if (opacity < 0.01) continue;

      const isRepulsor = a.strength < 0;
      const glowHue = isRepulsor ? 350 : 200;
      const grad = ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, a.radius * 0.6);
      grad.addColorStop(0, 'hsla(' + glowHue + ', 60%, 50%, ' + opacity + ')');
      grad.addColorStop(1, 'hsla(' + glowHue + ', 60%, 30%, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(a.x - a.radius, a.y - a.radius, a.radius * 2, a.radius * 2);
    }

    // Draw particles as short line segments (motion trails)
    ctx.lineCap = 'round';

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const lifeRatio = p.age / p.life;
      const fadeCurve = lifeRatio < 0.1
        ? lifeRatio / 0.1
        : lifeRatio > 0.85
          ? (1 - lifeRatio) / 0.15
          : 1;

      const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      const speedNorm = Math.min(speed / 2, 1);

      // Color: deep ocean blues shifting to phosphorescent cyan/green at high speed
      const baseHue = 210 + p.hueOffset;
      const hue = baseHue + speedNorm * 60;
      const sat = 50 + speedNorm * 30;
      const light = 25 + speedNorm * 40 + fadeCurve * 10;
      const alpha = fadeCurve * (0.3 + speedNorm * 0.5);

      if (alpha < 0.01) continue;

      const lineWidth = p.size * (0.5 + speedNorm * 1.5);

      ctx.beginPath();
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = 'hsla(' + hue + ', ' + sat + '%, ' + light + '%, ' + alpha + ')';
      ctx.lineWidth = lineWidth;
      ctx.stroke();

      // Bright dot at head for phosphorescence effect
      if (speedNorm > 0.3 && fadeCurve > 0.3) {
        const dotAlpha = (speedNorm - 0.3) * fadeCurve * 0.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, lineWidth * 0.6, 0, Math.PI * 2);
        ctx.fillStyle = 'hsla(' + (hue + 20) + ', 80%, 70%, ' + dotAlpha + ')';
        ctx.fill();
      }
    }
  }

  function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
  }

  // Interaction
  function handleInteraction(x, y) {
    if (!hasInteracted) {
      hasInteracted = true;
      hint.classList.add('hidden');
    }
    addAttractor(x, y);
  }

  canvas.addEventListener('pointerdown', function (e) {
    handleInteraction(e.clientX, e.clientY);
  });

  canvas.addEventListener('pointermove', function (e) {
    if (e.buttons > 0) {
      // Only add attractors at intervals while dragging
      if (Math.random() < 0.3) {
        addAttractor(e.clientX, e.clientY);
      }
    }
  });

  // Touch support
  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    for (let i = 0; i < e.touches.length; i++) {
      handleInteraction(e.touches[i].clientX, e.touches[i].clientY);
    }
  }, { passive: false });

  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    for (let i = 0; i < e.touches.length; i++) {
      if (Math.random() < 0.3) {
        addAttractor(e.touches[i].clientX, e.touches[i].clientY);
      }
    }
  }, { passive: false });

  window.addEventListener('resize', function () {
    const oldW = W;
    const oldH = H;
    resize();
    // Remap particle positions to new dimensions
    const scaleX = W / oldW;
    const scaleY = H / oldH;
    for (let i = 0; i < particles.length; i++) {
      particles[i].x *= scaleX;
      particles[i].y *= scaleY;
      particles[i].px *= scaleX;
      particles[i].py *= scaleY;
    }
    ctx.fillStyle = '#020810';
    ctx.fillRect(0, 0, W, H);
  });

  // Auto-dismiss hint after 6 seconds
  setTimeout(function () {
    if (!hasInteracted) {
      hint.classList.add('hidden');
    }
  }, 6000);

  init();
  loop();
})();
