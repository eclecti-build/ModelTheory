(function () {
  'use strict';

  const canvas = document.getElementById('crystal');
  const ctx = canvas.getContext('2d');
  const countEl = document.getElementById('count');
  const hintEl = document.getElementById('hint');

  let W, H, cx, cy;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let mouse = { x: -9999, y: -9999, active: false };
  let erosionCount = 0;
  let hasInteracted = false;
  let frameCount = 0;

  const PARTICLE_COUNT = 2400;
  const EROSION_RADIUS = 120;
  const REFORM_SPEED = 0.008;
  const EROSION_STRENGTH = 0.06;
  const DRIFT_SPEED = 0.0003;

  const particles = [];
  const eroded = [];

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = W / 2;
    cy = H / 2;
  }

  // Build a crystalline lattice structure
  function buildCrystal() {
    particles.length = 0;
    eroded.length = 0;

    const scale = Math.min(W, H) * 0.35;
    const layers = 8;
    const pointsPerLayer = Math.floor(PARTICLE_COUNT / layers);

    for (let layer = 0; layer < layers; layer++) {
      const t = layer / (layers - 1);
      const layerRadius = scale * (1 - Math.abs(t - 0.5) * 1.6);
      const yOffset = (t - 0.5) * scale * 1.2;
      const sides = 6;
      const ringsInLayer = Math.floor(pointsPerLayer / (sides * 3));

      for (let ring = 0; ring < ringsInLayer; ring++) {
        const ringT = ring / ringsInLayer;
        const r = layerRadius * ringT;
        const pointsInRing = Math.max(1, Math.floor(sides * (1 + ring * 2)));

        for (let p = 0; p < pointsInRing; p++) {
          const angle = (p / pointsInRing) * Math.PI * 2;
          const jitter = (Math.random() - 0.5) * 3;
          const jitterY = (Math.random() - 0.5) * 3;

          const homeX = cx + Math.cos(angle) * r + jitter;
          const homeY = cy + yOffset + Math.sin(angle) * r * 0.6 + jitterY;

          const depth = 0.4 + 0.6 * (1 - Math.abs(t - 0.5) * 2);
          const warmth = Math.random();

          let red, green, blue;
          if (warmth < 0.3) {
            red = 160 + Math.random() * 40;
            green = 140 + Math.random() * 30;
            blue = 110 + Math.random() * 20;
          } else if (warmth < 0.7) {
            red = 180 + Math.random() * 30;
            green = 160 + Math.random() * 25;
            blue = 130 + Math.random() * 20;
          } else {
            red = 140 + Math.random() * 30;
            green = 130 + Math.random() * 30;
            blue = 120 + Math.random() * 30;
          }

          particles.push({
            homeX: homeX,
            homeY: homeY,
            x: homeX,
            y: homeY,
            vx: 0,
            vy: 0,
            size: (0.8 + Math.random() * 1.5) * depth,
            alpha: (0.3 + Math.random() * 0.5) * depth,
            baseAlpha: (0.3 + Math.random() * 0.5) * depth,
            r: Math.floor(red),
            g: Math.floor(green),
            b: Math.floor(blue),
            eroded: false,
            erosionVx: 0,
            erosionVy: 0,
            phase: Math.random() * Math.PI * 2,
            depth: depth,
            breathSpeed: 0.5 + Math.random() * 1.5,
          });
        }
      }
    }
  }

  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
    mouse.active = true;

    if (!hasInteracted) {
      hasInteracted = true;
      hintEl.classList.add('hidden');
    }
  }

  function onMouseLeave() {
    mouse.active = false;
  }

  function onTouchMove(e) {
    e.preventDefault();
    const touch = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    mouse.x = touch.clientX - rect.left;
    mouse.y = touch.clientY - rect.top;
    mouse.active = true;

    if (!hasInteracted) {
      hasInteracted = true;
      hintEl.classList.add('hidden');
    }
  }

  function onTouchEnd() {
    mouse.active = false;
  }

  function update() {
    frameCount++;
    const time = frameCount * DRIFT_SPEED;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      if (mouse.active) {
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < EROSION_RADIUS) {
          const force = (1 - dist / EROSION_RADIUS) * EROSION_STRENGTH;
          const angle = Math.atan2(dy, dx);

          // Scatter outward with some tangential drift
          const tangent = angle + (Math.random() - 0.5) * 1.2;
          p.vx += Math.cos(tangent) * force * 3;
          p.vy += Math.sin(tangent) * force * 3;

          p.alpha = Math.max(0.02, p.alpha - force * 0.3);

          if (!p.eroded && force > 0.02) {
            p.eroded = true;
            erosionCount++;
            countEl.textContent = erosionCount.toLocaleString();
          }
        }
      }

      // Gentle breathing motion for non-eroded particles
      if (!p.eroded) {
        const breath = Math.sin(time * p.breathSpeed + p.phase) * 0.3;
        p.x = p.homeX + breath * p.depth;
        p.y = p.homeY + Math.cos(time * p.breathSpeed * 0.7 + p.phase) * 0.2 * p.depth;
        p.alpha = p.baseAlpha;
      } else {
        // Apply velocity (erosion drift)
        p.x += p.vx;
        p.y += p.vy;

        // Friction
        p.vx *= 0.97;
        p.vy *= 0.97;

        // Gravity-like pull back toward home when mouse is not near
        const dhx = p.homeX - p.x;
        const dhy = p.homeY - p.y;
        const homeDist = Math.sqrt(dhx * dhx + dhy * dhy);

        if (!mouse.active || homeDist > EROSION_RADIUS * 2) {
          const reformForce = REFORM_SPEED;
          p.vx += dhx * reformForce;
          p.vy += dhy * reformForce;
          p.alpha += (p.baseAlpha - p.alpha) * 0.01;

          if (homeDist < 2 && Math.abs(p.vx) < 0.1 && Math.abs(p.vy) < 0.1) {
            p.eroded = false;
            p.x = p.homeX;
            p.y = p.homeY;
            p.vx = 0;
            p.vy = 0;
            p.alpha = p.baseAlpha;
          }
        }
      }
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Draw faint connecting lines between nearby particles (crystal lattice)
    if (frameCount % 3 === 0) {
      drawConnections();
    }

    // Draw particles
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.alpha < 0.01) continue;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${p.r},${p.g},${p.b},${p.alpha})`;
      ctx.fill();
    }

    // Glow around mouse
    if (mouse.active) {
      const gradient = ctx.createRadialGradient(
        mouse.x, mouse.y, 0,
        mouse.x, mouse.y, EROSION_RADIUS
      );
      gradient.addColorStop(0, 'rgba(200, 170, 130, 0.04)');
      gradient.addColorStop(0.5, 'rgba(200, 170, 130, 0.015)');
      gradient.addColorStop(1, 'rgba(200, 170, 130, 0)');
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, EROSION_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = gradient;
      ctx.fill();
    }
  }

  let connectionCanvas, connectionCtx;
  let connectionDirty = true;

  function drawConnections() {
    if (!connectionCanvas) {
      connectionCanvas = document.createElement('canvas');
      connectionCtx = connectionCanvas.getContext('2d');
    }
    connectionCanvas.width = canvas.width;
    connectionCanvas.height = canvas.height;
    connectionCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    connectionCtx.clearRect(0, 0, W, H);

    // Use spatial bucketing for performance
    const cellSize = 40;
    const cols = Math.ceil(W / cellSize);
    const rows = Math.ceil(H / cellSize);
    const grid = new Array(cols * rows);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.alpha < 0.05) continue;
      const col = Math.floor(p.x / cellSize);
      const row = Math.floor(p.y / cellSize);
      if (col < 0 || col >= cols || row < 0 || row >= rows) continue;
      const idx = row * cols + col;
      if (!grid[idx]) grid[idx] = [];
      grid[idx].push(i);
    }

    const maxDist = 28;
    const maxDistSq = maxDist * maxDist;

    connectionCtx.lineWidth = 0.3;

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const idx = row * cols + col;
        const cell = grid[idx];
        if (!cell) continue;

        for (let dc = 0; dc <= 1; dc++) {
          for (let dr = (dc === 0 ? 1 : -1); dr <= 1; dr++) {
            const nc = col + dc;
            const nr = row + dr;
            if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
            const nIdx = nr * cols + nc;
            const neighborCell = grid[nIdx];
            if (!neighborCell) continue;

            for (let a = 0; a < cell.length; a++) {
              const pi = particles[cell[a]];
              for (let b = 0; b < neighborCell.length; b++) {
                const pj = particles[neighborCell[b]];
                const dx = pi.x - pj.x;
                const dy = pi.y - pj.y;
                const dSq = dx * dx + dy * dy;
                if (dSq > maxDistSq || dSq < 1) continue;

                const alpha = (1 - Math.sqrt(dSq) / maxDist) * 0.08 * Math.min(pi.alpha, pj.alpha);
                if (alpha < 0.003) continue;

                connectionCtx.strokeStyle = `rgba(180,160,130,${alpha})`;
                connectionCtx.beginPath();
                connectionCtx.moveTo(pi.x, pi.y);
                connectionCtx.lineTo(pj.x, pj.y);
                connectionCtx.stroke();
              }
            }
          }
        }
      }
    }

    ctx.drawImage(connectionCanvas, 0, 0, W, H);
  }

  function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
  }

  function init() {
    resize();
    buildCrystal();

    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mouseleave', onMouseLeave);
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd);

    window.addEventListener('resize', () => {
      resize();
      buildCrystal();
      erosionCount = 0;
      countEl.textContent = '0';
    });

    // Fade hint after 5 seconds regardless
    setTimeout(() => {
      if (!hasInteracted) {
        hintEl.style.transition = 'opacity 4s ease';
        hintEl.style.opacity = '0.15';
      }
    }, 5000);

    loop();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
