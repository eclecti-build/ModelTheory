(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const svg = document.getElementById('field');
  const waveLayer = document.getElementById('wave-layer');
  const nodeLayer = document.getElementById('node-layer');
  const interferenceLayer = document.getElementById('interference-layer');

  let W, H;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  }

  window.addEventListener('resize', resize);
  resize();

  // Deterministic pseudo-random (mulberry32)
  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rand = mulberry32(7919);

  // Palette
  const gradients = ['grad-amber', 'grad-coral', 'grad-sage', 'grad-ochre', 'grad-plum'];
  const solidColors = ['#e8a87c', '#e07a5f', '#81b29a', '#f2cc8f', '#9b7e9b'];

  // Source nodes: origins of belief propagation
  const sourceCount = 5 + Math.floor(rand() * 3);
  const sources = [];

  for (let i = 0; i < sourceCount; i++) {
    const margin = 0.15;
    sources.push({
      x: margin * W + rand() * W * (1 - 2 * margin),
      y: margin * H + rand() * H * (1 - 2 * margin),
      phase: rand() * Math.PI * 2,
      frequency: 0.3 + rand() * 0.5,
      amplitude: 40 + rand() * 80,
      colorIndex: i % gradients.length,
      waveCount: 4 + Math.floor(rand() * 5),
    });
  }

  // Build a single sinusoidal wave path radiating outward from a source
  function buildWavePath(cx, cy, radius, waveFreq, waveAmp, phaseOffset) {
    const points = 180;
    let d = '';
    for (let i = 0; i <= points; i++) {
      const angle = (i / points) * Math.PI * 2;
      const wobble = Math.sin(angle * waveFreq + phaseOffset) * waveAmp;
      const r = radius + wobble;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      d += (i === 0 ? 'M' : 'L') + px.toFixed(1) + ',' + py.toFixed(1);
    }
    d += 'Z';
    return d;
  }

  // Draw source nodes
  sources.forEach(function (src, idx) {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', src.x);
    circle.setAttribute('cy', src.y);
    circle.setAttribute('r', 4 + rand() * 3);
    circle.setAttribute('fill', solidColors[src.colorIndex]);
    circle.classList.add('source-node');
    circle.style.animationDelay = (idx * 0.4) + 's';
    nodeLayer.appendChild(circle);

    // Pulsating ring
    const ring = document.createElementNS(SVG_NS, 'circle');
    ring.setAttribute('cx', src.x);
    ring.setAttribute('cy', src.y);
    ring.setAttribute('r', 6);
    ring.setAttribute('fill', 'none');
    ring.setAttribute('stroke', solidColors[src.colorIndex]);
    ring.setAttribute('stroke-width', '1');
    ring.setAttribute('opacity', '0.3');
    nodeLayer.appendChild(ring);

    // SMIL animation for pulsating ring
    const animR = document.createElementNS(SVG_NS, 'animate');
    animR.setAttribute('attributeName', 'r');
    animR.setAttribute('from', '6');
    animR.setAttribute('to', '20');
    animR.setAttribute('dur', (3 + rand() * 2).toFixed(1) + 's');
    animR.setAttribute('repeatCount', 'indefinite');
    ring.appendChild(animR);

    const animO = document.createElementNS(SVG_NS, 'animate');
    animO.setAttribute('attributeName', 'opacity');
    animO.setAttribute('from', '0.3');
    animO.setAttribute('to', '0');
    animO.setAttribute('dur', (3 + rand() * 2).toFixed(1) + 's');
    animO.setAttribute('repeatCount', 'indefinite');
    ring.appendChild(animO);
  });

  // Draw concentric wave rings for each source
  sources.forEach(function (src, srcIdx) {
    const group = document.createElementNS(SVG_NS, 'g');
    group.classList.add('wave-group');
    const dx = (rand() - 0.5) * 20;
    const dy = (rand() - 0.5) * 15;
    group.style.setProperty('--dx', dx + 'px');
    group.style.setProperty('--dy', dy + 'px');
    group.style.animationDelay = (rand() * -20) + 's';
    group.style.animationDuration = (25 + rand() * 20) + 's';

    for (let w = 0; w < src.waveCount; w++) {
      const radius = 50 + w * (35 + rand() * 30);
      const freq = 3 + rand() * 6;
      const amp = src.amplitude * (0.3 + rand() * 0.7) * (1 - w / (src.waveCount + 2));

      const path = document.createElementNS(SVG_NS, 'path');
      const d = buildWavePath(src.x, src.y, radius, freq, amp, src.phase + w * 0.7);
      path.setAttribute('d', d);
      path.setAttribute('stroke', 'url(#' + gradients[src.colorIndex] + ')');
      path.setAttribute('stroke-width', (1.2 + rand() * 1.5).toFixed(1));
      path.classList.add('wave-path');

      const targetOpacity = 0.15 + rand() * 0.3;
      path.style.setProperty('--target-opacity', targetOpacity);
      path.style.animationDelay = (srcIdx * 0.8 + w * 0.3) + 's';

      group.appendChild(path);
    }

    waveLayer.appendChild(group);
  });

  // Interference points: where two source fields overlap
  function distSq(a, b) {
    return (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);
  }

  const interferenceDots = [];

  for (let i = 0; i < sources.length; i++) {
    for (let j = i + 1; j < sources.length; j++) {
      const a = sources[i];
      const b = sources[j];
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const dist = Math.sqrt(distSq(a, b));

      // Place dots along the perpendicular bisector
      const dx = -(b.y - a.y) / dist;
      const dy = (b.x - a.x) / dist;
      const count = 3 + Math.floor(rand() * 5);
      const spread = dist * 0.4;

      for (let k = 0; k < count; k++) {
        const t = ((k / (count - 1)) - 0.5) * spread;
        const jitterX = (rand() - 0.5) * 30;
        const jitterY = (rand() - 0.5) * 30;
        const px = mx + dx * t + jitterX;
        const py = my + dy * t + jitterY;

        if (px > 0 && px < W && py > 0 && py < H) {
          interferenceDots.push({
            x: px,
            y: py,
            r: 2 + rand() * 5,
            colorA: solidColors[a.colorIndex],
            colorB: solidColors[b.colorIndex],
            delay: rand() * 8,
          });
        }
      }

      // Also scatter some along the midline between the two sources
      const midCount = 2 + Math.floor(rand() * 4);
      for (let k = 0; k < midCount; k++) {
        const t = 0.2 + rand() * 0.6;
        const px = a.x + (b.x - a.x) * t + (rand() - 0.5) * 40;
        const py = a.y + (b.y - a.y) * t + (rand() - 0.5) * 40;
        if (px > 0 && px < W && py > 0 && py < H) {
          interferenceDots.push({
            x: px,
            y: py,
            r: 1.5 + rand() * 4,
            colorA: solidColors[a.colorIndex],
            colorB: solidColors[b.colorIndex],
            delay: rand() * 10,
          });
        }
      }
    }
  }

  // Render interference dots
  interferenceDots.forEach(function (dot) {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('cx', dot.x.toFixed(1));
    circle.setAttribute('cy', dot.y.toFixed(1));
    circle.setAttribute('r', dot.r.toFixed(1));

    // Blend the two overlapping source colors
    circle.setAttribute('fill', rand() > 0.5 ? dot.colorA : dot.colorB);
    circle.classList.add('interference-dot');
    const dotOpacity = 0.15 + rand() * 0.35;
    circle.style.setProperty('--dot-opacity', dotOpacity);
    circle.style.animationDelay = dot.delay.toFixed(1) + 's';
    circle.style.animationDuration = (4 + rand() * 6).toFixed(1) + 's';

    interferenceLayer.appendChild(circle);
  });

  // Connecting filaments between nearby sources
  for (let i = 0; i < sources.length; i++) {
    for (let j = i + 1; j < sources.length; j++) {
      const a = sources[i];
      const b = sources[j];
      const dist = Math.sqrt(distSq(a, b));

      if (dist < W * 0.55) {
        const line = document.createElementNS(SVG_NS, 'path');
        // Curved connecting line with control points offset perpendicular
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const perpX = -(b.y - a.y) / dist;
        const perpY = (b.x - a.x) / dist;
        const offset = (rand() - 0.5) * dist * 0.3;

        const cx1 = mx + perpX * offset;
        const cy1 = my + perpY * offset;

        const d = `M${a.x.toFixed(1)},${a.y.toFixed(1)} Q${cx1.toFixed(1)},${cy1.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`;
        line.setAttribute('d', d);
        line.setAttribute('fill', 'none');
        line.setAttribute('stroke', solidColors[a.colorIndex]);
        line.setAttribute('stroke-width', '0.6');
        line.setAttribute('opacity', '0.12');
        line.setAttribute('stroke-dasharray', '4 8');

        // Animate dash offset for flowing effect
        const animDash = document.createElementNS(SVG_NS, 'animate');
        animDash.setAttribute('attributeName', 'stroke-dashoffset');
        animDash.setAttribute('from', '0');
        animDash.setAttribute('to', (rand() > 0.5 ? '-' : '') + '48');
        animDash.setAttribute('dur', (8 + rand() * 12).toFixed(1) + 's');
        animDash.setAttribute('repeatCount', 'indefinite');
        line.appendChild(animDash);

        waveLayer.appendChild(line);
      }
    }
  }

  // Ambient floating particles
  const particleCount = 30 + Math.floor(rand() * 40);
  for (let i = 0; i < particleCount; i++) {
    const px = rand() * W;
    const py = rand() * H;
    const pr = 0.8 + rand() * 2;

    const particle = document.createElementNS(SVG_NS, 'circle');
    particle.setAttribute('cx', px.toFixed(1));
    particle.setAttribute('cy', py.toFixed(1));
    particle.setAttribute('r', pr.toFixed(1));
    particle.setAttribute('fill', solidColors[Math.floor(rand() * solidColors.length)]);
    particle.setAttribute('opacity', '0');

    // Fade in/out animation
    const animOp = document.createElementNS(SVG_NS, 'animate');
    animOp.setAttribute('attributeName', 'opacity');
    animOp.setAttribute('values', '0;' + (0.1 + rand() * 0.2).toFixed(2) + ';0');
    animOp.setAttribute('dur', (6 + rand() * 10).toFixed(1) + 's');
    animOp.setAttribute('begin', (rand() * 8).toFixed(1) + 's');
    animOp.setAttribute('repeatCount', 'indefinite');
    particle.appendChild(animOp);

    // Slow vertical drift
    const animCy = document.createElementNS(SVG_NS, 'animate');
    animCy.setAttribute('attributeName', 'cy');
    animCy.setAttribute('from', py.toFixed(1));
    animCy.setAttribute('to', (py - 15 - rand() * 30).toFixed(1));
    animCy.setAttribute('dur', (15 + rand() * 20).toFixed(1) + 's');
    animCy.setAttribute('repeatCount', 'indefinite');
    particle.appendChild(animCy);

    interferenceLayer.appendChild(particle);
  }

  // Slow global phase animation via morphing wave paths
  let time = 0;
  const wavePaths = waveLayer.querySelectorAll('.wave-path');
  const waveData = [];

  wavePaths.forEach(function (path, idx) {
    // Determine which source this path belongs to
    const parent = path.parentElement;
    const groupIndex = Array.from(waveLayer.children).filter(function (el) {
      return el.classList && el.classList.contains('wave-group');
    }).indexOf(parent);

    if (groupIndex >= 0 && groupIndex < sources.length) {
      const src = sources[groupIndex];
      const waveIndex = Array.from(parent.querySelectorAll('.wave-path')).indexOf(path);
      waveData.push({
        el: path,
        src: src,
        waveIndex: waveIndex,
        baseRadius: 50 + waveIndex * (35 + (mulberry32(7919 + groupIndex * 100 + waveIndex * 10))() * 30),
        freq: 3 + (mulberry32(7919 + groupIndex * 200 + waveIndex * 20))() * 6,
        amp: src.amplitude * (0.3 + (mulberry32(7919 + groupIndex * 300 + waveIndex * 30))() * 0.7) *
          (1 - waveIndex / (src.waveCount + 2)),
      });
    }
  });

  function animate() {
    time += 0.008;

    waveData.forEach(function (w) {
      const d = buildWavePath(
        w.src.x, w.src.y,
        w.baseRadius + Math.sin(time * w.src.frequency) * 8,
        w.freq,
        w.amp * (0.9 + 0.1 * Math.sin(time * 0.7 + w.waveIndex)),
        w.src.phase + w.waveIndex * 0.7 + time * 0.3
      );
      w.el.setAttribute('d', d);
    });

    requestAnimationFrame(animate);
  }

  animate();
})();
