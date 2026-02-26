(function () {
  'use strict';

  // --- Simplex-style noise (2D/3D) ---
  // Permutation table
  const perm = new Uint8Array(512);
  const grad3 = [
    [1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],
    [1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],
    [0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]
  ];

  function initNoise(seed) {
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    // Fisher-Yates shuffle with seed
    let s = seed;
    for (let i = 255; i > 0; i--) {
      s = (s * 16807 + 0) % 2147483647;
      const j = s % (i + 1);
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  }

  function dot3(g, x, y, z) {
    return g[0] * x + g[1] * y + g[2] * z;
  }

  function noise3D(xin, yin, zin) {
    const F3 = 1 / 3;
    const G3 = 1 / 6;
    const s = (xin + yin + zin) * F3;
    const i = Math.floor(xin + s);
    const j = Math.floor(yin + s);
    const k = Math.floor(zin + s);
    const t = (i + j + k) * G3;
    const X0 = i - t;
    const Y0 = j - t;
    const Z0 = k - t;
    const x0 = xin - X0;
    const y0 = yin - Y0;
    const z0 = zin - Z0;

    let i1, j1, k1, i2, j2, k2;
    if (x0 >= y0) {
      if (y0 >= z0)      { i1=1; j1=0; k1=0; i2=1; j2=1; k2=0; }
      else if (x0 >= z0) { i1=1; j1=0; k1=0; i2=1; j2=0; k2=1; }
      else               { i1=0; j1=0; k1=1; i2=1; j2=0; k2=1; }
    } else {
      if (y0 < z0)       { i1=0; j1=0; k1=1; i2=0; j2=1; k2=1; }
      else if (x0 < z0)  { i1=0; j1=1; k1=0; i2=0; j2=1; k2=1; }
      else               { i1=0; j1=1; k1=0; i2=1; j2=1; k2=0; }
    }

    const x1 = x0 - i1 + G3;
    const y1 = y0 - j1 + G3;
    const z1 = z0 - k1 + G3;
    const x2 = x0 - i2 + 2 * G3;
    const y2 = y0 - j2 + 2 * G3;
    const z2 = z0 - k2 + 2 * G3;
    const x3 = x0 - 1 + 3 * G3;
    const y3 = y0 - 1 + 3 * G3;
    const z3 = z0 - 1 + 3 * G3;

    const ii = i & 255;
    const jj = j & 255;
    const kk = k & 255;

    let n0 = 0, n1 = 0, n2 = 0, n3 = 0;

    let t0 = 0.6 - x0*x0 - y0*y0 - z0*z0;
    if (t0 > 0) {
      t0 *= t0;
      const gi0 = perm[ii + perm[jj + perm[kk]]] % 12;
      n0 = t0 * t0 * dot3(grad3[gi0], x0, y0, z0);
    }
    let t1 = 0.6 - x1*x1 - y1*y1 - z1*z1;
    if (t1 > 0) {
      t1 *= t1;
      const gi1 = perm[ii + i1 + perm[jj + j1 + perm[kk + k1]]] % 12;
      n1 = t1 * t1 * dot3(grad3[gi1], x1, y1, z1);
    }
    let t2 = 0.6 - x2*x2 - y2*y2 - z2*z2;
    if (t2 > 0) {
      t2 *= t2;
      const gi2 = perm[ii + i2 + perm[jj + j2 + perm[kk + k2]]] % 12;
      n2 = t2 * t2 * dot3(grad3[gi2], x2, y2, z2);
    }
    let t3 = 0.6 - x3*x3 - y3*y3 - z3*z3;
    if (t3 > 0) {
      t3 *= t3;
      const gi3 = perm[ii + 1 + perm[jj + 1 + perm[kk + 1]]] % 12;
      n3 = t3 * t3 * dot3(grad3[gi3], x3, y3, z3);
    }

    return 32 * (n0 + n1 + n2 + n3);
  }

  // --- Canvas setup ---
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  let W, H, dpr;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener('resize', resize);
  resize();

  // --- Interaction ---
  let mouseX = W / 2;
  let mouseY = H / 2;
  let mouseActive = false;
  let lastInteraction = 0;

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouseX = (e.clientX || (e.touches && e.touches[0].clientX)) - rect.left;
    mouseY = (e.clientY || (e.touches && e.touches[0].clientY)) - rect.top;
    mouseActive = true;
    lastInteraction = performance.now();
  }

  canvas.addEventListener('mousemove', onPointerMove);
  canvas.addEventListener('touchmove', function(e) {
    e.preventDefault();
    onPointerMove(e.touches[0]);
  }, { passive: false });
  canvas.addEventListener('touchstart', function(e) {
    e.preventDefault();
    onPointerMove(e.touches[0]);
  }, { passive: false });

  // --- Particles ---
  const PARTICLE_COUNT = 2400;
  const particles = [];

  function createParticle(i) {
    return {
      x: Math.random() * W,
      y: Math.random() * H,
      baseX: 0,
      baseY: 0,
      vx: 0,
      vy: 0,
      size: 1 + Math.random() * 1.5,
      life: Math.random() * Math.PI * 2,
      speed: 0.2 + Math.random() * 0.3,
      hueOffset: Math.random() * 40 - 20,
      phase: Math.random() * Math.PI * 2,
    };
  }

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    particles.push(createParticle(i));
  }

  // --- Color palette ---
  // Deep ocean blues, teals, occasional warm highlight
  function particleColor(p, alpha, time) {
    const n = noise3D(p.x * 0.002, p.y * 0.002, time * 0.15);
    const baseHue = 200 + n * 30 + p.hueOffset;
    const sat = 55 + n * 20;
    const light = 50 + n * 15;
    return `hsla(${baseHue}, ${sat}%, ${light}%, ${alpha})`;
  }

  // --- Structures: geometric forms that emerge from noise ---
  // Returns a "structure field" influence at (x, y) given time
  function structureField(x, y, time) {
    const scale = 0.0025;
    const n1 = noise3D(x * scale, y * scale, time * 0.08);
    const n2 = noise3D(x * scale * 2.3 + 100, y * scale * 2.3 + 100, time * 0.05 + 50);

    // Ring structures
    const cx1 = W * (0.35 + 0.15 * Math.sin(time * 0.07));
    const cy1 = H * (0.45 + 0.1 * Math.cos(time * 0.09));
    const r1 = 120 + 60 * Math.sin(time * 0.12);
    const d1 = Math.sqrt((x - cx1) ** 2 + (y - cy1) ** 2);
    const ring1 = Math.exp(-((d1 - r1) ** 2) / 800);

    const cx2 = W * (0.65 + 0.12 * Math.cos(time * 0.06 + 1));
    const cy2 = H * (0.55 + 0.12 * Math.sin(time * 0.08 + 2));
    const r2 = 80 + 40 * Math.cos(time * 0.1 + 1);
    const d2 = Math.sqrt((x - cx2) ** 2 + (y - cy2) ** 2);
    const ring2 = Math.exp(-((d2 - r2) ** 2) / 600);

    // Line/arc structures via noise threshold
    const lineStrength = Math.max(0, Math.abs(n2) - 0.15) * 3;

    // Breathing factor
    const breath = 0.5 + 0.5 * Math.sin(time * 0.04);

    return (ring1 * 0.6 + ring2 * 0.4 + lineStrength * 0.5) * breath + n1 * 0.3;
  }

  // --- Ripple system ---
  const ripples = [];
  const MAX_RIPPLES = 8;

  function addRipple(x, y) {
    if (ripples.length >= MAX_RIPPLES) {
      ripples.shift();
    }
    ripples.push({
      x: x,
      y: y,
      birth: performance.now(),
      radius: 0,
      maxRadius: 180 + Math.random() * 120,
      strength: 0.8 + Math.random() * 0.4,
    });
  }

  let rippleTimer = 0;

  // --- Main loop ---
  initNoise(42);
  let startTime = performance.now();
  let uiFaded = false;

  function animate(now) {
    requestAnimationFrame(animate);

    const elapsed = (now - startTime) / 1000;

    // Fade UI after a few seconds
    if (!uiFaded && elapsed > 4) {
      document.getElementById('ui').classList.add('faded');
      uiFaded = true;
    }

    // Clear with semi-transparent background for trails
    ctx.fillStyle = 'rgba(4, 6, 14, 0.12)';
    ctx.fillRect(0, 0, W, H);

    // Add ripples on interaction
    if (mouseActive) {
      rippleTimer += 1;
      if (rippleTimer % 12 === 0) {
        addRipple(mouseX, mouseY);
      }
    }

    // Update ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      const age = (now - r.birth) / 1000;
      r.radius = r.maxRadius * (1 - Math.exp(-age * 2));
      if (age > 3) {
        ripples.splice(i, 1);
      }
    }

    // Mouse influence decay
    if (mouseActive && now - lastInteraction > 2000) {
      mouseActive = false;
    }

    // Update and draw particles
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = particles[i];

      // Noise-driven flow field
      const angle = noise3D(p.x * 0.003, p.y * 0.003, elapsed * 0.1) * Math.PI * 2;
      const flowX = Math.cos(angle) * p.speed;
      const flowY = Math.sin(angle) * p.speed;

      // Structure attraction
      const sf = structureField(p.x, p.y, elapsed);
      const structGradX = structureField(p.x + 2, p.y, elapsed) - sf;
      const structGradY = structureField(p.x, p.y + 2, elapsed) - sf;
      const attractX = structGradX * 8;
      const attractY = structGradY * 8;

      // Ripple displacement
      let rippleX = 0;
      let rippleY = 0;
      for (let r = 0; r < ripples.length; r++) {
        const rip = ripples[r];
        const dx = p.x - rip.x;
        const dy = p.y - rip.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const age = (now - rip.birth) / 1000;
        const decay = Math.exp(-age * 1.2);
        const wave = Math.sin((dist - rip.radius) * 0.08) * decay * rip.strength;
        const ringProximity = Math.exp(-((dist - rip.radius) ** 2) / 2000);
        if (dist > 1) {
          rippleX += (dx / dist) * wave * ringProximity * 12;
          rippleY += (dy / dist) * wave * ringProximity * 12;
        }
      }

      // Mouse repulsion (gentle)
      let repelX = 0;
      let repelY = 0;
      if (mouseActive) {
        const dx = p.x - mouseX;
        const dy = p.y - mouseY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 150 && dist > 1) {
          const force = (1 - dist / 150) * 2;
          repelX = (dx / dist) * force;
          repelY = (dy / dist) * force;
        }
      }

      // Combine forces
      p.vx = p.vx * 0.92 + (flowX + attractX + rippleX + repelX) * 0.08;
      p.vy = p.vy * 0.92 + (flowY + attractY + rippleY + repelY) * 0.08;
      p.x += p.vx;
      p.y += p.vy;

      // Wrap around edges with margin
      const margin = 20;
      if (p.x < -margin) p.x = W + margin;
      if (p.x > W + margin) p.x = -margin;
      if (p.y < -margin) p.y = H + margin;
      if (p.y > H + margin) p.y = -margin;

      // Pulsing life
      p.life += 0.015 + p.speed * 0.01;
      const pulse = 0.4 + 0.6 * Math.pow((Math.sin(p.life + p.phase) + 1) / 2, 2);
      const brightness = sf * 0.7 + 0.3;
      const alpha = pulse * brightness * 0.7;

      // Draw
      const size = p.size * (0.8 + sf * 0.6);
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      ctx.fillStyle = particleColor(p, Math.min(alpha, 0.85), elapsed);
      ctx.fill();

      // Glow for bright particles near structures
      if (sf > 0.5 && alpha > 0.4) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, size * 3, 0, Math.PI * 2);
        ctx.fillStyle = particleColor(p, alpha * 0.08, elapsed);
        ctx.fill();
      }
    }

    // Draw faint connecting lines between nearby particles in structured regions
    drawConnections(elapsed);
  }

  // Connection lines between nearby particles
  function drawConnections(time) {
    const maxDist = 50;
    const maxDistSq = maxDist * maxDist;

    // Spatial bucketing for performance
    const cellSize = maxDist;
    const cols = Math.ceil(W / cellSize);
    const rows = Math.ceil(H / cellSize);
    const grid = new Array(cols * rows);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const col = Math.floor(p.x / cellSize);
      const row = Math.floor(p.y / cellSize);
      if (col >= 0 && col < cols && row >= 0 && row < rows) {
        const idx = row * cols + col;
        if (!grid[idx]) grid[idx] = [];
        grid[idx].push(i);
      }
    }

    ctx.lineWidth = 0.4;

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const cell = grid[row * cols + col];
        if (!cell) continue;

        // Check this cell and neighbors
        for (let dr = 0; dr <= 1; dr++) {
          for (let dc = (dr === 0 ? 0 : -1); dc <= 1; dc++) {
            const nr = row + dr;
            const nc = col + dc;
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
            const neighbor = grid[nr * cols + nc];
            if (!neighbor) continue;

            const isSame = (dr === 0 && dc === 0);

            for (let a = 0; a < cell.length; a++) {
              const pa = particles[cell[a]];
              const startB = isSame ? a + 1 : 0;
              for (let b = startB; b < neighbor.length; b++) {
                const pb = particles[neighbor[b]];
                const dx = pa.x - pb.x;
                const dy = pa.y - pb.y;
                const distSq = dx * dx + dy * dy;

                if (distSq < maxDistSq) {
                  const sf = structureField((pa.x + pb.x) / 2, (pa.y + pb.y) / 2, time);
                  if (sf > 0.35) {
                    const dist = Math.sqrt(distSq);
                    const alpha = (1 - dist / maxDist) * sf * 0.2;
                    if (alpha > 0.02) {
                      const hue = 200 + noise3D(pa.x * 0.002, pa.y * 0.002, time * 0.1) * 30;
                      ctx.strokeStyle = `hsla(${hue}, 50%, 55%, ${alpha})`;
                      ctx.beginPath();
                      ctx.moveTo(pa.x, pa.y);
                      ctx.lineTo(pb.x, pb.y);
                      ctx.stroke();
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  requestAnimationFrame(animate);
})();
