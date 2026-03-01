(function () {
  'use strict';

  const svg = document.getElementById('tides');
  const foamCanvas = document.getElementById('foam-canvas');
  const foamCtx = foamCanvas.getContext('2d');
  const textEl = document.getElementById('text-main');

  let W, H, horizonY;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const phrases = [
    'what the shore remembers',
    'drawn back, drawn forward',
    'salt keeps its own time',
    'every return is different',
    'the line that never holds',
    'sand rearranges itself',
    'listen between waves',
    'nothing stays, nothing leaves',
    'the pattern is the patience',
    'water writes, wind reads',
  ];

  let currentPhrase = -1;
  let phraseTimeout = null;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    horizonY = H * 0.32;
    foamCanvas.width = W;
    foamCanvas.height = H;
  }

  resize();
  window.addEventListener('resize', resize);

  // --- Wave Layer System ---
  // Each wave layer is a set of SVG paths that animate vertically and horizontally

  const waveLayers = [];
  const NUM_LAYERS = 7;

  const layerConfigs = [
    { yBase: 0.34, amplitude: 8,  frequency: 0.003, speed: 0.15, color: 'rgba(70,120,145,0.30)',  fillGrad: 'url(#waterDeep)',   strokeWidth: 1.5, fillOpacity: 0.25 },
    { yBase: 0.40, amplitude: 12, frequency: 0.004, speed: 0.20, color: 'rgba(80,140,155,0.25)',  fillGrad: 'url(#waterDeep)',   strokeWidth: 1.2, fillOpacity: 0.20 },
    { yBase: 0.48, amplitude: 10, frequency: 0.005, speed: 0.28, color: 'rgba(95,155,165,0.22)',  fillGrad: 'url(#waterMid)',    strokeWidth: 1.0, fillOpacity: 0.18 },
    { yBase: 0.56, amplitude: 14, frequency: 0.003, speed: 0.18, color: 'rgba(110,170,175,0.20)', fillGrad: 'url(#waterMid)',    strokeWidth: 0.8, fillOpacity: 0.15 },
    { yBase: 0.65, amplitude: 8,  frequency: 0.006, speed: 0.35, color: 'rgba(135,190,185,0.18)', fillGrad: 'url(#waterShallow)',strokeWidth: 0.7, fillOpacity: 0.12 },
    { yBase: 0.74, amplitude: 6,  frequency: 0.004, speed: 0.25, color: 'rgba(160,205,195,0.15)', fillGrad: 'url(#waterShallow)',strokeWidth: 0.5, fillOpacity: 0.10 },
    { yBase: 0.82, amplitude: 4,  frequency: 0.008, speed: 0.40, color: 'rgba(200,220,215,0.20)', fillGrad: 'url(#foam)',        strokeWidth: 0.4, fillOpacity: 0.08 },
  ];

  function createWaveLayer(config, index) {
    const group = document.createElementNS(SVG_NS, 'g');

    const fillPath = document.createElementNS(SVG_NS, 'path');
    fillPath.setAttribute('class', 'wave-fill');
    fillPath.setAttribute('fill', config.fillGrad);
    fillPath.setAttribute('opacity', String(config.fillOpacity));

    const strokePath = document.createElementNS(SVG_NS, 'path');
    strokePath.setAttribute('class', 'wave-path');
    strokePath.setAttribute('stroke', config.color);
    strokePath.setAttribute('stroke-width', String(config.strokeWidth));

    group.appendChild(fillPath);
    group.appendChild(strokePath);
    svg.appendChild(group);

    return {
      config,
      index,
      group,
      fillPath,
      strokePath,
      phase: index * 1.3,
      // Tidal breathing: each layer has a slow in/out cycle
      tidalPhase: index * 0.7,
      tidalSpeed: 0.02 + index * 0.005,
    };
  }

  for (let i = 0; i < NUM_LAYERS; i++) {
    waveLayers.push(createWaveLayer(layerConfigs[i], i));
  }

  // --- Sand Ripples ---
  const sandRippleGroup = document.createElementNS(SVG_NS, 'g');
  sandRippleGroup.setAttribute('opacity', '0.4');
  svg.appendChild(sandRippleGroup);

  function createSandRipples() {
    while (sandRippleGroup.firstChild) {
      sandRippleGroup.removeChild(sandRippleGroup.firstChild);
    }

    const rippleCount = Math.floor(H * 0.3 / 12);
    for (let i = 0; i < rippleCount; i++) {
      const y = H * 0.7 + i * 12 + Math.random() * 4;
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('class', 'sand-ripple');

      let d = `M 0 ${y}`;
      const segments = Math.ceil(W / 60);
      for (let s = 1; s <= segments; s++) {
        const x = (s / segments) * W;
        const cy = y + (Math.random() - 0.5) * 2;
        const cx = x - 30 + Math.random() * 10;
        d += ` Q ${cx} ${cy} ${x} ${y + (Math.random() - 0.5) * 1.5}`;
      }

      path.setAttribute('d', d);
      path.setAttribute('stroke', `rgba(180,165,140,${0.08 + Math.random() * 0.1})`);
      path.setAttribute('stroke-width', String(0.3 + Math.random() * 0.5));
      sandRippleGroup.appendChild(path);
    }
  }

  createSandRipples();
  window.addEventListener('resize', createSandRipples);

  // --- Foam Particles (Canvas overlay for sparkle/froth) ---
  const foamParticles = [];
  const MAX_FOAM = 120;

  function spawnFoam(time) {
    if (foamParticles.length >= MAX_FOAM) return;

    const layerIdx = Math.floor(Math.random() * NUM_LAYERS);
    const config = layerConfigs[layerIdx];
    const baseY = config.yBase * H;
    const tidalShift = Math.sin(time * 0.0003 + layerIdx * 0.7) * 30;

    foamParticles.push({
      x: Math.random() * W,
      y: baseY + tidalShift + (Math.random() - 0.5) * 20,
      radius: 0.5 + Math.random() * 2,
      opacity: 0.2 + Math.random() * 0.4,
      life: 0,
      maxLife: 2000 + Math.random() * 4000,
      vx: (Math.random() - 0.5) * 0.3,
      vy: -0.05 + Math.random() * 0.1,
    });
  }

  function updateFoam(dt, time) {
    for (let i = foamParticles.length - 1; i >= 0; i--) {
      const p = foamParticles[i];
      p.life += dt;
      if (p.life > p.maxLife) {
        foamParticles.splice(i, 1);
        continue;
      }
      p.x += p.vx;
      p.y += p.vy;
      p.vx += (Math.random() - 0.5) * 0.02;
    }
  }

  function drawFoam(time) {
    foamCtx.clearRect(0, 0, W, H);

    for (const p of foamParticles) {
      const lifeRatio = p.life / p.maxLife;
      const fade = lifeRatio < 0.1 ? lifeRatio / 0.1
                 : lifeRatio > 0.7 ? (1 - lifeRatio) / 0.3
                 : 1;
      const alpha = p.opacity * fade;
      if (alpha < 0.01) continue;

      foamCtx.beginPath();
      foamCtx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      foamCtx.fillStyle = `rgba(245, 242, 235, ${alpha})`;
      foamCtx.fill();
    }
  }

  // --- Wave Path Generation ---

  function generateWavePath(layer, time) {
    const { config, phase, tidalPhase, tidalSpeed } = layer;
    const baseY = config.yBase * H;
    const tidalBreath = Math.sin(time * 0.0003 * tidalSpeed / 0.02 + tidalPhase) * 30;
    const waveY = baseY + tidalBreath;

    const points = [];
    const step = 4;
    const count = Math.ceil(W / step) + 1;

    for (let i = 0; i < count; i++) {
      const x = i * step;
      const noise1 = Math.sin(x * config.frequency + time * config.speed * 0.001 + phase) * config.amplitude;
      const noise2 = Math.sin(x * config.frequency * 1.7 + time * config.speed * 0.0007 + phase * 2.1) * config.amplitude * 0.5;
      const noise3 = Math.sin(x * config.frequency * 0.5 + time * config.speed * 0.0004 + phase * 0.3) * config.amplitude * 0.3;
      const y = waveY + noise1 + noise2 + noise3;
      points.push({ x, y });
    }

    // Build stroke path (smooth curve through points)
    let strokeD = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length - 1; i++) {
      const prev = points[i - 1];
      const curr = points[i];
      const next = points[i + 1];
      const cpx1 = prev.x + (curr.x - prev.x) * 0.5;
      const cpy1 = prev.y;
      const cpx2 = prev.x + (curr.x - prev.x) * 0.5;
      const cpy2 = curr.y;
      strokeD += ` C ${cpx1} ${cpy1} ${cpx2} ${cpy2} ${curr.x} ${curr.y}`;
    }

    // Fill path: close under the wave
    const fillD = strokeD + ` L ${W} ${H} L 0 ${H} Z`;

    return { strokeD, fillD };
  }

  // --- Text System ---

  function showNextPhrase() {
    currentPhrase = (currentPhrase + 1) % phrases.length;
    textEl.textContent = phrases[currentPhrase];
    textEl.classList.add('visible');

    if (phraseTimeout) clearTimeout(phraseTimeout);
    phraseTimeout = setTimeout(() => {
      textEl.classList.remove('visible');
      phraseTimeout = setTimeout(showNextPhrase, 6000 + Math.random() * 8000);
    }, 8000 + Math.random() * 4000);
  }

  setTimeout(showNextPhrase, 3000);

  // --- Distant Birds (SVG) ---

  const birdGroup = document.createElementNS(SVG_NS, 'g');
  birdGroup.setAttribute('opacity', '0.15');
  svg.appendChild(birdGroup);

  const birds = [];

  function spawnBird() {
    const y = H * 0.08 + Math.random() * H * 0.2;
    const startX = -20;
    const bird = {
      x: startX,
      y,
      speed: 0.3 + Math.random() * 0.4,
      wingPhase: Math.random() * Math.PI * 2,
      wingSpeed: 3 + Math.random() * 2,
      size: 3 + Math.random() * 4,
      el: document.createElementNS(SVG_NS, 'path'),
    };
    bird.el.setAttribute('fill', 'none');
    bird.el.setAttribute('stroke', 'rgba(80,90,95,0.5)');
    bird.el.setAttribute('stroke-width', '0.8');
    bird.el.setAttribute('stroke-linecap', 'round');
    birdGroup.appendChild(bird.el);
    birds.push(bird);
  }

  function updateBirds(time) {
    for (let i = birds.length - 1; i >= 0; i--) {
      const b = birds[i];
      b.x += b.speed;
      b.y += Math.sin(time * 0.001 + b.wingPhase) * 0.1;

      if (b.x > W + 30) {
        birdGroup.removeChild(b.el);
        birds.splice(i, 1);
        continue;
      }

      const wingY = Math.sin(time * 0.005 * b.wingSpeed + b.wingPhase) * b.size * 0.6;
      const d = `M ${b.x - b.size} ${b.y + wingY} Q ${b.x - b.size * 0.3} ${b.y - b.size * 0.3 + wingY * 0.3} ${b.x} ${b.y} Q ${b.x + b.size * 0.3} ${b.y - b.size * 0.3 + wingY * 0.3} ${b.x + b.size} ${b.y + wingY}`;
      b.el.setAttribute('d', d);
    }

    if (Math.random() < 0.002 && birds.length < 5) {
      spawnBird();
    }
  }

  // --- Pebbles / Small Details ---

  const pebbleGroup = document.createElementNS(SVG_NS, 'g');
  svg.appendChild(pebbleGroup);

  function createPebbles() {
    while (pebbleGroup.firstChild) {
      pebbleGroup.removeChild(pebbleGroup.firstChild);
    }

    const count = 15 + Math.floor(Math.random() * 10);
    for (let i = 0; i < count; i++) {
      const cx = Math.random() * W;
      const cy = H * 0.75 + Math.random() * H * 0.2;
      const rx = 1 + Math.random() * 3;
      const ry = 0.8 + Math.random() * 1.5;

      const el = document.createElementNS(SVG_NS, 'ellipse');
      el.setAttribute('cx', String(cx));
      el.setAttribute('cy', String(cy));
      el.setAttribute('rx', String(rx));
      el.setAttribute('ry', String(ry));
      el.setAttribute('fill', `rgba(${150 + Math.floor(Math.random() * 40)}, ${140 + Math.floor(Math.random() * 30)}, ${120 + Math.floor(Math.random() * 30)}, ${0.15 + Math.random() * 0.2})`);
      el.setAttribute('transform', `rotate(${Math.random() * 360} ${cx} ${cy})`);
      pebbleGroup.appendChild(el);
    }
  }

  createPebbles();
  window.addEventListener('resize', createPebbles);

  // --- Water Shimmer Lines ---

  const shimmerGroup = document.createElementNS(SVG_NS, 'g');
  shimmerGroup.setAttribute('opacity', '0.12');
  svg.appendChild(shimmerGroup);

  const shimmerLines = [];
  const NUM_SHIMMERS = 20;

  for (let i = 0; i < NUM_SHIMMERS; i++) {
    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('stroke', 'rgba(220,230,235,0.6)');
    line.setAttribute('stroke-width', '0.5');
    line.setAttribute('stroke-linecap', 'round');
    shimmerGroup.appendChild(line);
    shimmerLines.push({
      el: line,
      baseX: Math.random() * W,
      baseY: H * 0.34 + Math.random() * H * 0.35,
      length: 10 + Math.random() * 40,
      phase: Math.random() * Math.PI * 2,
      speed: 0.5 + Math.random() * 1.5,
    });
  }

  function updateShimmers(time) {
    for (const s of shimmerLines) {
      const drift = Math.sin(time * 0.001 * s.speed + s.phase) * 15;
      const alpha = 0.3 + Math.sin(time * 0.002 * s.speed + s.phase * 2) * 0.3;
      const x1 = s.baseX + drift;
      const y1 = s.baseY + Math.sin(time * 0.0005 + s.phase) * 5;
      const x2 = x1 + s.length;
      const y2 = y1 + (Math.random() - 0.5) * 2;

      s.el.setAttribute('x1', String(x1));
      s.el.setAttribute('y1', String(y1));
      s.el.setAttribute('x2', String(x2));
      s.el.setAttribute('y2', String(y2));
      s.el.setAttribute('opacity', String(Math.max(0, alpha)));
    }
  }

  // --- Main Animation Loop ---

  let lastTime = 0;

  function animate(time) {
    const dt = lastTime ? time - lastTime : 16;
    lastTime = time;

    // Update wave layers
    for (const layer of waveLayers) {
      const { strokeD, fillD } = generateWavePath(layer, time);
      layer.strokePath.setAttribute('d', strokeD);
      layer.fillPath.setAttribute('d', fillD);
    }

    // Foam
    if (Math.random() < 0.3) spawnFoam(time);
    updateFoam(dt, time);
    drawFoam(time);

    // Birds
    updateBirds(time);

    // Shimmers
    updateShimmers(time);

    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);
})();
