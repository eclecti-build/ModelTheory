(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const svg = document.getElementById('field');
  const waveGroup = document.getElementById('waveGroup');

  const palette = [
    { stroke: '#5e8c7a', fill: '#5e8c7a' },
    { stroke: '#8a6d5b', fill: '#8a6d5b' },
    { stroke: '#c49a6c', fill: '#c49a6c' },
    { stroke: '#7b9ea8', fill: '#7b9ea8' },
    { stroke: '#a67c6d', fill: '#a67c6d' },
    { stroke: '#6b8f71', fill: '#6b8f71' },
    { stroke: '#9b7e6a', fill: '#9b7e6a' },
    { stroke: '#5a7f8a', fill: '#5a7f8a' },
    { stroke: '#b08968', fill: '#b08968' },
    { stroke: '#4a7c72', fill: '#4a7c72' },
  ];

  let W = window.innerWidth;
  let H = window.innerHeight;
  let mouseX = W * 0.5;
  let mouseY = H * 0.5;
  let targetMouseX = mouseX;
  let targetMouseY = mouseY;
  let time = Math.random() * 1000;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
  }

  window.addEventListener('resize', resize);
  resize();

  function onPointerMove(e) {
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    targetMouseX = clientX;
    targetMouseY = clientY;
  }

  window.addEventListener('mousemove', onPointerMove);
  window.addEventListener('touchmove', onPointerMove, { passive: true });

  const LAYER_COUNT = 14;
  const POINTS_PER_WAVE = 80;

  function createWaveLayer(index) {
    const color = palette[index % palette.length];
    const group = document.createElementNS(SVG_NS, 'g');

    const fillPath = document.createElementNS(SVG_NS, 'path');
    fillPath.setAttribute('class', 'wave-fill');
    fillPath.setAttribute('fill', color.fill);
    fillPath.setAttribute('opacity', 0.035 + Math.random() * 0.025);

    const strokePath = document.createElementNS(SVG_NS, 'path');
    strokePath.setAttribute('class', 'wave-path');
    strokePath.setAttribute('stroke', color.stroke);
    strokePath.setAttribute('stroke-width', (0.6 + Math.random() * 1.2).toFixed(2));
    strokePath.setAttribute('opacity', (0.25 + Math.random() * 0.35).toFixed(2));

    if (index % 3 === 0) {
      strokePath.setAttribute('filter', 'url(#softBlur)');
    }

    group.appendChild(fillPath);
    group.appendChild(strokePath);
    waveGroup.appendChild(group);

    return {
      group,
      fillPath,
      strokePath,
      freq: 0.8 + Math.random() * 2.5,
      amp: 0.08 + Math.random() * 0.15,
      phase: Math.random() * Math.PI * 2,
      speed: 0.15 + Math.random() * 0.4,
      yBase: (index + 1) / (LAYER_COUNT + 1),
      drift: Math.random() * 0.02 - 0.01,
      mouseInfluence: 0.3 + Math.random() * 0.7,
      harmonic: 1 + Math.floor(Math.random() * 3),
      secondaryFreq: 2 + Math.random() * 4,
      secondaryAmp: 0.02 + Math.random() * 0.05,
    };
  }

  const layers = [];
  for (let i = 0; i < LAYER_COUNT; i++) {
    layers.push(createWaveLayer(i));
  }

  function computeWavePoints(layer, t) {
    const points = [];
    const mouseNormX = mouseX / W;
    const mouseNormY = mouseY / H;

    const freqMod = 1 + (mouseNormX - 0.5) * 0.4 * layer.mouseInfluence;
    const ampMod = 1 + (mouseNormY - 0.5) * 0.6 * layer.mouseInfluence;

    for (let i = 0; i <= POINTS_PER_WAVE; i++) {
      const pct = i / POINTS_PER_WAVE;
      const x = pct * W;

      const basePhase = layer.phase + t * layer.speed;
      const primaryWave = Math.sin(pct * Math.PI * 2 * layer.freq * freqMod + basePhase);
      const secondaryWave = Math.sin(pct * Math.PI * 2 * layer.secondaryFreq + basePhase * 1.3);
      const harmonicWave = Math.sin(pct * Math.PI * 2 * layer.freq * layer.harmonic + basePhase * 0.7);

      const combined = primaryWave * layer.amp * ampMod
        + secondaryWave * layer.secondaryAmp * ampMod
        + harmonicWave * layer.amp * 0.3 * ampMod;

      const breathe = Math.sin(t * 0.07 + layer.phase) * 0.015;
      const yNorm = layer.yBase + combined + breathe + layer.drift * Math.sin(t * 0.1);

      const y = yNorm * H;
      points.push({ x, y });
    }

    return points;
  }

  function pointsToSmoothPath(points) {
    if (points.length < 2) return '';

    let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;

    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[Math.max(0, i - 1)];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[Math.min(points.length - 1, i + 2)];

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }

    return d;
  }

  function pointsToFilledPath(points) {
    const strokeD = pointsToSmoothPath(points);
    if (!strokeD) return '';
    const lastPt = points[points.length - 1];
    const firstPt = points[0];
    return strokeD + ` L ${lastPt.x.toFixed(1)} ${H} L ${firstPt.x.toFixed(1)} ${H} Z`;
  }

  // Interference dots: rendered as small circles where waves cross
  let interferenceGroup = document.createElementNS(SVG_NS, 'g');
  interferenceGroup.setAttribute('id', 'interference');
  waveGroup.appendChild(interferenceGroup);

  const MAX_DOTS = 60;
  const dots = [];
  for (let i = 0; i < MAX_DOTS; i++) {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('r', '0');
    circle.setAttribute('fill', '#8a6d5b');
    circle.setAttribute('opacity', '0');
    interferenceGroup.appendChild(circle);
    dots.push({ el: circle, life: 0, maxLife: 0, x: 0, y: 0 });
  }

  let dotIndex = 0;
  let prevLayerPoints = [];

  function spawnInterferenceDots(allLayerPoints, t) {
    for (let a = 0; a < allLayerPoints.length - 1; a++) {
      for (let b = a + 1; b < allLayerPoints.length; b++) {
        const ptsA = allLayerPoints[a];
        const ptsB = allLayerPoints[b];
        const step = 8;
        for (let i = 0; i < ptsA.length && i < ptsB.length; i += step) {
          const dy = Math.abs(ptsA[i].y - ptsB[i].y);
          if (dy < 4) {
            const dot = dots[dotIndex % MAX_DOTS];
            dot.x = ptsA[i].x;
            dot.y = (ptsA[i].y + ptsB[i].y) / 2;
            dot.life = 0;
            dot.maxLife = 60 + Math.random() * 80;
            const color = palette[(a + b) % palette.length];
            dot.el.setAttribute('fill', color.stroke);
            dotIndex++;
          }
        }
      }
    }
  }

  function updateDots() {
    for (const dot of dots) {
      if (dot.maxLife <= 0) continue;
      dot.life++;
      if (dot.life > dot.maxLife) {
        dot.el.setAttribute('r', '0');
        dot.el.setAttribute('opacity', '0');
        dot.maxLife = 0;
        continue;
      }
      const progress = dot.life / dot.maxLife;
      const fadeIn = Math.min(1, progress * 5);
      const fadeOut = Math.max(0, 1 - (progress - 0.6) / 0.4);
      const opacity = fadeIn * fadeOut * 0.4;
      const radius = 1.5 + Math.sin(progress * Math.PI) * 2.5;
      dot.el.setAttribute('cx', dot.x.toFixed(1));
      dot.el.setAttribute('cy', dot.y.toFixed(1));
      dot.el.setAttribute('r', radius.toFixed(2));
      dot.el.setAttribute('opacity', opacity.toFixed(3));
    }
  }

  // Tide text: faint words that drift through the composition
  const tideWords = [
    'ebb', 'flow', 'swell', 'drift', 'pull', 'wash',
    'surge', 'recede', 'carry', 'lull', 'turn', 'deep',
    'salt', 'shore', 'foam', 'wake', 'still', 'rise',
  ];

  let textGroup = document.createElementNS(SVG_NS, 'g');
  textGroup.setAttribute('id', 'tideText');
  waveGroup.insertBefore(textGroup, waveGroup.firstChild);

  const MAX_TEXTS = 8;
  const textItems = [];
  for (let i = 0; i < MAX_TEXTS; i++) {
    const text = document.createElementNS(SVG_NS, 'text');
    text.setAttribute('font-family', 'Georgia, "Times New Roman", serif');
    text.setAttribute('fill', '#a09080');
    text.setAttribute('opacity', '0');
    text.setAttribute('font-style', 'italic');
    textGroup.appendChild(text);
    textItems.push({ el: text, life: 0, maxLife: 0, x: 0, y: 0, vx: 0, vy: 0 });
  }

  let textIndex = 0;
  let lastTextSpawn = 0;

  function spawnText(t) {
    if (t - lastTextSpawn < 3) return;
    lastTextSpawn = t;

    const item = textItems[textIndex % MAX_TEXTS];
    const word = tideWords[Math.floor(Math.random() * tideWords.length)];
    item.el.textContent = word;
    item.el.setAttribute('font-size', (12 + Math.random() * 18).toFixed(0));
    item.x = Math.random() * W;
    item.y = 0.2 * H + Math.random() * 0.6 * H;
    item.vx = (Math.random() - 0.5) * 0.3;
    item.vy = (Math.random() - 0.5) * 0.15;
    item.life = 0;
    item.maxLife = 200 + Math.random() * 300;
    textIndex++;
  }

  function updateTexts() {
    for (const item of textItems) {
      if (item.maxLife <= 0) continue;
      item.life++;
      if (item.life > item.maxLife) {
        item.el.setAttribute('opacity', '0');
        item.maxLife = 0;
        continue;
      }
      item.x += item.vx;
      item.y += item.vy;
      const progress = item.life / item.maxLife;
      const fadeIn = Math.min(1, progress * 8);
      const fadeOut = Math.max(0, 1 - (progress - 0.7) / 0.3);
      const opacity = fadeIn * fadeOut * 0.09;
      item.el.setAttribute('x', item.x.toFixed(1));
      item.el.setAttribute('y', item.y.toFixed(1));
      item.el.setAttribute('opacity', opacity.toFixed(4));
    }
  }

  let frameCount = 0;

  function animate() {
    requestAnimationFrame(animate);

    time += 0.016;
    frameCount++;

    mouseX += (targetMouseX - mouseX) * 0.04;
    mouseY += (targetMouseY - mouseY) * 0.04;

    const allLayerPoints = [];

    for (const layer of layers) {
      const points = computeWavePoints(layer, time);
      allLayerPoints.push(points);

      const strokeD = pointsToSmoothPath(points);
      const fillD = pointsToFilledPath(points);

      layer.strokePath.setAttribute('d', strokeD);
      layer.fillPath.setAttribute('d', fillD);
    }

    if (frameCount % 6 === 0) {
      spawnInterferenceDots(allLayerPoints, time);
    }

    updateDots();

    spawnText(time);
    updateTexts();
  }

  animate();
})();
