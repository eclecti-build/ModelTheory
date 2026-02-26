(function () {
  'use strict';

  const canvas = document.getElementById('tidal');
  const ctx = canvas.getContext('2d');
  const hint = document.getElementById('hint');

  let W, H, dpr;
  let particles = [];
  let disturbances = [];
  let time = 0;
  let hintDismissed = false;

  const PARTICLE_COUNT_BASE = 3000;
  const LAYER_COUNT = 5;
  const TIDE_SPEED = 0.0003;
  const DRIFT_SPEED = 0.00015;
  const RETURN_FORCE = 0.008;
  const DAMPING = 0.96;
  const DISTURBANCE_RADIUS = 120;
  const DISTURBANCE_FORCE = 2.5;
  const DISTURBANCE_DECAY = 0.97;

  const palette = [
    { r: 40, g: 80, b: 140 },
    { r: 60, g: 110, b: 160 },
    { r: 80, g: 140, b: 180 },
    { r: 100, g: 160, b: 200 },
    { r: 140, g: 190, b: 220 },
  ];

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

  function createParticles() {
    particles = [];
    const count = Math.min(PARTICLE_COUNT_BASE, Math.floor((W * H) / 200));

    for (let i = 0; i < count; i++) {
      const layer = Math.floor(Math.random() * LAYER_COUNT);
      const homeX = Math.random() * W;
      const homeY = Math.random() * H;
      const col = palette[layer];

      particles.push({
        x: homeX,
        y: homeY,
        homeX: homeX,
        homeY: homeY,
        vx: 0,
        vy: 0,
        layer: layer,
        size: 1 + layer * 0.4 + Math.random() * 0.6,
        alpha: 0.15 + layer * 0.12 + Math.random() * 0.08,
        phaseX: Math.random() * Math.PI * 2,
        phaseY: Math.random() * Math.PI * 2,
        freqX: 0.3 + Math.random() * 0.4,
        freqY: 0.2 + Math.random() * 0.3,
        ampX: 15 + layer * 8 + Math.random() * 10,
        ampY: 10 + layer * 6 + Math.random() * 8,
        r: col.r,
        g: col.g,
        b: col.b,
      });
    }
  }

  function addDisturbance(x, y) {
    disturbances.push({
      x: x,
      y: y,
      strength: DISTURBANCE_FORCE,
      radius: DISTURBANCE_RADIUS,
      age: 0,
    });

    if (!hintDismissed) {
      hintDismissed = true;
      hint.classList.add('hidden');
    }
  }

  function updateDisturbances() {
    for (let i = disturbances.length - 1; i >= 0; i--) {
      const d = disturbances[i];
      d.strength *= DISTURBANCE_DECAY;
      d.radius += 0.8;
      d.age++;
      if (d.strength < 0.01) {
        disturbances.splice(i, 1);
      }
    }
  }

  function applyDisturbances(p) {
    for (let i = 0; i < disturbances.length; i++) {
      const d = disturbances[i];
      const dx = p.x - d.x;
      const dy = p.y - d.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < d.radius && dist > 1) {
        const layerMult = 0.5 + (p.layer / LAYER_COUNT) * 1.0;
        const falloff = 1 - dist / d.radius;
        const ringFalloff = Math.sin(falloff * Math.PI);
        const force = d.strength * ringFalloff * layerMult;

        p.vx += (dx / dist) * force;
        p.vy += (dy / dist) * force;
      }
    }
  }

  function update() {
    time++;
    const t = time * TIDE_SPEED;
    const driftT = time * DRIFT_SPEED;

    updateDisturbances();

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      const layerPhase = p.layer * 0.7;
      const tidalX = Math.sin(t * p.freqX + p.phaseX + layerPhase) * p.ampX;
      const tidalY = Math.cos(t * p.freqY + p.phaseY + layerPhase * 0.6) * p.ampY;

      const driftX = Math.sin(driftT + p.phaseX * 0.3) * 20 * (1 + p.layer * 0.3);
      const driftY = Math.cos(driftT * 0.7 + p.phaseY * 0.3) * 12 * (1 + p.layer * 0.2);

      const targetX = p.homeX + tidalX + driftX;
      const targetY = p.homeY + tidalY + driftY;

      applyDisturbances(p);

      p.vx += (targetX - p.x) * RETURN_FORCE;
      p.vy += (targetY - p.y) * RETURN_FORCE;

      p.vx *= DAMPING;
      p.vy *= DAMPING;

      p.x += p.vx;
      p.y += p.vy;

      if (p.x < -50) p.x = W + 50;
      if (p.x > W + 50) p.x = -50;
      if (p.y < -50) p.y = H + 50;
      if (p.y > H + 50) p.y = -50;
    }
  }

  function draw() {
    ctx.fillStyle = 'rgba(10, 12, 20, 0.15)';
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      const alphaBoost = Math.min(speed * 0.04, 0.3);
      const sizeBoost = Math.min(speed * 0.08, 1.5);
      const drawAlpha = Math.min(p.alpha + alphaBoost, 0.9);
      const drawSize = p.size + sizeBoost;

      ctx.globalAlpha = drawAlpha;
      ctx.fillStyle = 'rgb(' + p.r + ',' + p.g + ',' + p.b + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, drawSize, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
  }

  function drawRipples() {
    for (let i = 0; i < disturbances.length; i++) {
      const d = disturbances[i];
      if (d.age < 3) continue;

      const rippleAlpha = d.strength * 0.15;
      if (rippleAlpha < 0.005) continue;

      ctx.strokeStyle = 'rgba(140, 190, 230, ' + rippleAlpha + ')';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius * 0.6, 0, Math.PI * 2);
      ctx.stroke();

      if (d.strength > 0.3) {
        ctx.strokeStyle = 'rgba(100, 160, 210, ' + rippleAlpha * 0.5 + ')';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.radius * 0.85, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawCaustics() {
    const t = time * 0.001;
    ctx.globalAlpha = 0.02;

    for (let i = 0; i < 6; i++) {
      const cx = W * 0.5 + Math.sin(t + i * 1.1) * W * 0.3;
      const cy = H * 0.5 + Math.cos(t * 0.8 + i * 0.9) * H * 0.25;
      const radius = 80 + Math.sin(t * 0.5 + i) * 30;

      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      grad.addColorStop(0, 'rgba(100, 170, 220, 0.3)');
      grad.addColorStop(1, 'rgba(100, 170, 220, 0)');

      ctx.fillStyle = grad;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    }

    ctx.globalAlpha = 1;
  }

  function loop() {
    update();
    draw();
    drawCaustics();
    drawRipples();
    requestAnimationFrame(loop);
  }

  function handlePointer(e) {
    const rect = canvas.getBoundingClientRect();
    let touches;

    if (e.touches) {
      touches = e.touches;
    } else {
      touches = [{ clientX: e.clientX, clientY: e.clientY }];
    }

    for (let i = 0; i < touches.length; i++) {
      const x = touches[i].clientX - rect.left;
      const y = touches[i].clientY - rect.top;
      addDisturbance(x, y);
    }
  }

  canvas.addEventListener('mousedown', function (e) {
    handlePointer(e);
    const onMove = function (ev) { handlePointer(ev); };
    const onUp = function () {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  });

  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    handlePointer(e);
  }, { passive: false });

  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    handlePointer(e);
  }, { passive: false });

  window.addEventListener('resize', function () {
    resize();
    createParticles();
  });

  // Slowly clear to full black initially to create a fade-in effect
  function initialDraw() {
    ctx.fillStyle = '#0a0c14';
    ctx.fillRect(0, 0, W, H);
  }

  resize();
  createParticles();
  initialDraw();
  loop();
})();
