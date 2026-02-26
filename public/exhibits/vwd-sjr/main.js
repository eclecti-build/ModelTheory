(function () {
  'use strict';

  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const hint = document.getElementById('hint');

  let W, H, dpr;
  let particles = [];
  let attractors = [];
  let wavePhase = 0;
  let time = 0;
  let hasInteracted = false;

  const PARTICLE_COUNT = 2800;
  const ATTRACTOR_LIFESPAN = 12000;
  const WAVE_SPEED = 0.0004;
  const WAVE_AMPLITUDE_BASE = 0.6;
  const WAVE_CYCLE = 18000;
  const DAMPING = 0.985;
  const CRYSTALLIZE_RADIUS = 80;
  const CRYSTALLIZE_FORCE = 0.012;

  // Color palettes: deep ocean, phosphorescence, warm sand
  const COLORS = {
    ocean: [
      { r: 20, g: 60, b: 120 },
      { r: 30, g: 80, b: 150 },
      { r: 15, g: 50, b: 100 },
    ],
    phosphor: [
      { r: 80, g: 220, b: 180 },
      { r: 60, g: 200, b: 160 },
      { r: 100, g: 240, b: 200 },
    ],
    sand: [
      { r: 200, g: 170, b: 120 },
      { r: 180, g: 150, b: 100 },
      { r: 220, g: 190, b: 140 },
    ],
  };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function pickColor() {
    const roll = Math.random();
    let palette;
    if (roll < 0.5) palette = COLORS.ocean;
    else if (roll < 0.78) palette = COLORS.phosphor;
    else palette = COLORS.sand;
    return palette[Math.floor(Math.random() * palette.length)];
  }

  function createParticle(x, y) {
    const color = pickColor();
    return {
      x: x !== undefined ? x : Math.random() * W,
      y: y !== undefined ? y : Math.random() * H,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      baseSize: 1 + Math.random() * 1.8,
      size: 1,
      color: color,
      alpha: 0.1 + Math.random() * 0.4,
      baseAlpha: 0.1 + Math.random() * 0.4,
      phase: Math.random() * Math.PI * 2,
      settled: false,
      settleTimer: 0,
    };
  }

  function init() {
    resize();
    particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particles.push(createParticle());
    }
  }

  function addAttractor(x, y) {
    attractors.push({
      x: x,
      y: y,
      born: time,
      strength: 0.8 + Math.random() * 0.4,
      radius: CRYSTALLIZE_RADIUS + Math.random() * 40,
      decay: 0,
    });
  }

  function getWaveForce(x, y, t) {
    const cyclePos = (t % WAVE_CYCLE) / WAVE_CYCLE;

    // Waves build, crest, and recede
    let envelope;
    if (cyclePos < 0.3) {
      // Building
      envelope = cyclePos / 0.3;
    } else if (cyclePos < 0.45) {
      // Cresting
      envelope = 1.0;
    } else if (cyclePos < 0.7) {
      // Receding
      envelope = 1.0 - (cyclePos - 0.45) / 0.25;
    } else {
      // Calm
      envelope = 0;
    }

    envelope = Math.pow(envelope, 1.5);

    const waveX = Math.sin(y * 0.008 + t * WAVE_SPEED) * WAVE_AMPLITUDE_BASE * envelope;
    const waveY = Math.cos(x * 0.006 + t * WAVE_SPEED * 0.7) * WAVE_AMPLITUDE_BASE * 0.3 * envelope;

    // Lateral sweep component
    const sweep = Math.sin(t * WAVE_SPEED * 0.5) * 0.4 * envelope;

    return {
      fx: waveX + sweep,
      fy: waveY,
      envelope: envelope,
    };
  }

  function update(dt) {
    time += dt;
    wavePhase += dt;

    // Remove expired attractors
    attractors = attractors.filter(a => {
      const age = time - a.born;
      a.decay = Math.min(1, age / ATTRACTOR_LIFESPAN);
      return age < ATTRACTOR_LIFESPAN;
    });

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      // Wave force
      const wave = getWaveForce(p.x, p.y, time);

      p.vx += wave.fx * 0.015;
      p.vy += wave.fy * 0.015;

      // Attractor forces (crystallization)
      let attracted = false;
      for (let j = 0; j < attractors.length; j++) {
        const a = attractors[j];
        const dx = a.x - p.x;
        const dy = a.y - p.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const effectiveRadius = a.radius * (1 + a.decay * 0.5);

        if (dist < effectiveRadius && dist > 2) {
          const strength = a.strength * (1 - a.decay) * CRYSTALLIZE_FORCE;

          // Orbital component: particles don't just collapse to the center,
          // they form structures
          const angle = Math.atan2(dy, dx);
          const orbitalOffset = Math.sin(dist * 0.08 + p.phase) * 0.5;

          const targetAngle = angle + orbitalOffset;
          const pull = strength * (1 - dist / effectiveRadius);

          p.vx += Math.cos(targetAngle) * pull;
          p.vy += Math.sin(targetAngle) * pull;

          attracted = true;

          // Settled particles glow brighter
          if (dist < effectiveRadius * 0.6) {
            p.settleTimer = Math.min(p.settleTimer + dt * 0.001, 1);
          }
        }
      }

      if (!attracted) {
        p.settleTimer = Math.max(p.settleTimer - dt * 0.0005, 0);
      }

      // Gentle ambient drift
      p.vx += Math.sin(time * 0.0001 + p.y * 0.003) * 0.002;
      p.vy += Math.cos(time * 0.00012 + p.x * 0.003) * 0.001;

      // Damping
      p.vx *= DAMPING;
      p.vy *= DAMPING;

      // Update position
      p.x += p.vx;
      p.y += p.vy;

      // Wrap around edges with a soft margin
      const margin = 20;
      if (p.x < -margin) p.x = W + margin;
      if (p.x > W + margin) p.x = -margin;
      if (p.y < -margin) p.y = H + margin;
      if (p.y > H + margin) p.y = -margin;

      // Size and alpha respond to state
      const breathe = 0.15 * Math.sin(time * 0.001 + p.phase);
      p.size = p.baseSize * (1 + breathe + p.settleTimer * 0.8);
      p.alpha = p.baseAlpha + p.settleTimer * 0.35 + wave.envelope * 0.08;
    }
  }

  function draw() {
    // Fade trail
    ctx.fillStyle = 'rgba(4, 8, 18, 0.12)';
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const { r, g, b } = p.color;

      // Glow for settled particles
      if (p.settleTimer > 0.3) {
        const glowAlpha = (p.settleTimer - 0.3) * 0.15;
        const glowSize = p.size * 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, glowSize, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${glowAlpha})`;
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${p.alpha})`;
      ctx.fill();
    }

    // Draw faint connections between nearby settled particles
    drawConnections();

    // Subtle wave visualization at bottom
    drawWaveHorizon();
  }

  function drawConnections() {
    const maxDist = 35;
    const maxDistSq = maxDist * maxDist;

    ctx.lineWidth = 0.4;

    // Use spatial bucketing for performance
    const cellSize = maxDist;
    const cols = Math.ceil(W / cellSize);
    const grid = new Map();

    // Only consider settled particles
    const settled = [];
    for (let i = 0; i < particles.length; i++) {
      if (particles[i].settleTimer > 0.4) {
        settled.push(i);
        const cx = Math.floor(particles[i].x / cellSize);
        const cy = Math.floor(particles[i].y / cellSize);
        const key = cx + cy * cols;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(i);
      }
    }

    if (settled.length < 2) return;

    for (let si = 0; si < settled.length; si++) {
      const i = settled[si];
      const p = particles[i];
      const cx = Math.floor(p.x / cellSize);
      const cy = Math.floor(p.y / cellSize);

      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const key = (cx + dx) + (cy + dy) * cols;
          const cell = grid.get(key);
          if (!cell) continue;

          for (let k = 0; k < cell.length; k++) {
            const j = cell[k];
            if (j <= i) continue;

            const q = particles[j];
            const ddx = q.x - p.x;
            const ddy = q.y - p.y;
            const distSq = ddx * ddx + ddy * ddy;

            if (distSq < maxDistSq) {
              const dist = Math.sqrt(distSq);
              const alpha = (1 - dist / maxDist) * 0.12 *
                Math.min(p.settleTimer, q.settleTimer);

              const r = Math.round((p.color.r + q.color.r) / 2);
              const g = Math.round((p.color.g + q.color.g) / 2);
              const b = Math.round((p.color.b + q.color.b) / 2);

              ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(q.x, q.y);
              ctx.stroke();
            }
          }
        }
      }
    }
  }

  function drawWaveHorizon() {
    const cyclePos = (time % WAVE_CYCLE) / WAVE_CYCLE;
    let envelope;
    if (cyclePos < 0.3) envelope = cyclePos / 0.3;
    else if (cyclePos < 0.45) envelope = 1.0;
    else if (cyclePos < 0.7) envelope = 1.0 - (cyclePos - 0.45) / 0.25;
    else envelope = 0;

    if (envelope < 0.01) return;

    const horizonY = H * 0.85;
    const grad = ctx.createLinearGradient(0, horizonY - 30, 0, horizonY + 30);
    grad.addColorStop(0, `rgba(30, 80, 140, 0)`);
    grad.addColorStop(0.5, `rgba(40, 100, 160, ${envelope * 0.04})`);
    grad.addColorStop(1, `rgba(30, 80, 140, 0)`);

    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, horizonY - 30);
    for (let x = 0; x <= W; x += 4) {
      const waveY = Math.sin(x * 0.01 + time * WAVE_SPEED * 2) * 8 * envelope +
        Math.sin(x * 0.025 + time * WAVE_SPEED * 3) * 3 * envelope;
      ctx.lineTo(x, horizonY + waveY);
    }
    ctx.lineTo(W, horizonY + 30);
    ctx.lineTo(0, horizonY + 30);
    ctx.closePath();
    ctx.fill();
  }

  // Input handling
  function handleInput(x, y) {
    if (!hasInteracted) {
      hasInteracted = true;
      hint.classList.add('hidden');
    }
    addAttractor(x, y);
  }

  canvas.addEventListener('pointerdown', function (e) {
    handleInput(e.clientX, e.clientY);
  });

  canvas.addEventListener('pointermove', function (e) {
    if (e.buttons > 0 || e.pressure > 0) {
      // Throttle: only add attractors every ~80px of movement
      const last = attractors[attractors.length - 1];
      if (last) {
        const dx = e.clientX - last.x;
        const dy = e.clientY - last.y;
        if (dx * dx + dy * dy > 80 * 80) {
          handleInput(e.clientX, e.clientY);
        }
      } else {
        handleInput(e.clientX, e.clientY);
      }
    }
  });

  // Touch support
  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    const t = e.touches[0];
    handleInput(t.clientX, t.clientY);
  }, { passive: false });

  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    const t = e.touches[0];
    const last = attractors[attractors.length - 1];
    if (last) {
      const dx = t.clientX - last.x;
      const dy = t.clientY - last.y;
      if (dx * dx + dy * dy > 60 * 60) {
        handleInput(t.clientX, t.clientY);
      }
    }
  }, { passive: false });

  window.addEventListener('resize', resize);

  // Animation loop
  let lastTime = 0;

  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min(timestamp - lastTime, 50);
    lastTime = timestamp;

    update(dt);
    draw();

    requestAnimationFrame(loop);
  }

  // Clear canvas fully once on start
  function start() {
    ctx.fillStyle = '#040812';
    ctx.fillRect(0, 0, W, H);
    requestAnimationFrame(loop);
  }

  init();
  start();
})();
