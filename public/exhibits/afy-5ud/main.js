(function () {
  'use strict';

  const svg = document.getElementById('terrain');
  const info = document.getElementById('info');

  const LAYER_COUNT = 9;
  const RESOLUTION = 120;

  const palettes = [
    // Front layers (bottom) to back layers (top)
    { fill: '#6b5344', opacity: 0.95 },
    { fill: '#7d6455', opacity: 0.88 },
    { fill: '#8e7565', opacity: 0.80 },
    { fill: '#a08878', opacity: 0.72 },
    { fill: '#b09a88', opacity: 0.62 },
    { fill: '#c0ab98', opacity: 0.52 },
    { fill: '#cfbbaa', opacity: 0.42 },
    { fill: '#deccbb', opacity: 0.32 },
    { fill: '#e8dccb', opacity: 0.22 },
  ];

  let mouseX = 0.5;
  let mouseY = 0.5;
  let targetX = 0.5;
  let targetY = 0.5;
  let interacted = false;
  let width = window.innerWidth;
  let height = window.innerHeight;
  let time = 0;
  let paths = [];

  function init() {
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.innerHTML = '';

    // Create a subtle noise filter for texture
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');

    const filter = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
    filter.setAttribute('id', 'grain');
    filter.setAttribute('x', '0');
    filter.setAttribute('y', '0');
    filter.setAttribute('width', '100%');
    filter.setAttribute('height', '100%');

    const turbulence = document.createElementNS('http://www.w3.org/2000/svg', 'feTurbulence');
    turbulence.setAttribute('type', 'fractalNoise');
    turbulence.setAttribute('baseFrequency', '0.65');
    turbulence.setAttribute('numOctaves', '3');
    turbulence.setAttribute('stitchTiles', 'stitch');

    const colorMatrix = document.createElementNS('http://www.w3.org/2000/svg', 'feColorMatrix');
    colorMatrix.setAttribute('type', 'saturate');
    colorMatrix.setAttribute('values', '0');

    const blend = document.createElementNS('http://www.w3.org/2000/svg', 'feBlend');
    blend.setAttribute('in', 'SourceGraphic');
    blend.setAttribute('mode', 'multiply');

    filter.appendChild(turbulence);
    filter.appendChild(colorMatrix);
    filter.appendChild(blend);
    defs.appendChild(filter);
    svg.appendChild(defs);

    paths = [];
    for (let i = LAYER_COUNT - 1; i >= 0; i--) {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('fill', palettes[i].fill);
      path.setAttribute('opacity', String(palettes[i].opacity));
      if (i < 4) {
        path.setAttribute('filter', 'url(#grain)');
      }
      svg.appendChild(path);
      paths.unshift(path);
    }
  }

  function harmonicHeight(x, layerIndex, t) {
    const norm = x / width;
    const layerFactor = (layerIndex + 1) / LAYER_COUNT;

    // Base harmonic frequencies influenced by mouse position
    const freqShift = (mouseX - 0.5) * 2.0;
    const ampShift = (mouseY - 0.5) * 0.4;

    // Multiple harmonics summed together
    const h1 = Math.sin(norm * (2.5 + freqShift) * Math.PI + t * 0.3 + layerIndex * 0.8) * (40 + ampShift * 30);
    const h2 = Math.sin(norm * (4.2 - freqShift * 0.5) * Math.PI + t * 0.17 + layerIndex * 1.2) * (25 + ampShift * 15);
    const h3 = Math.sin(norm * (7.1 + freqShift * 0.3) * Math.PI + t * 0.09 + layerIndex * 0.4) * 15;
    const h4 = Math.sin(norm * (11.3) * Math.PI + t * 0.05 + layerIndex * 2.1) * 8;
    const h5 = Math.cos(norm * (1.7 + freqShift * 0.7) * Math.PI + t * 0.23 + layerIndex * 0.6) * (20 + ampShift * 20);

    // Envelope: smoother edges
    const envelope = Math.sin(norm * Math.PI) * 0.6 + 0.4;

    // Vertical position: distribute layers from top to bottom
    const baseY = height * (0.15 + layerFactor * 0.55);

    return baseY + (h1 + h2 + h3 + h4 + h5) * envelope * (0.5 + layerFactor * 0.5);
  }

  function buildPath(layerIndex) {
    const step = width / RESOLUTION;
    let d = `M 0 ${height}`;

    for (let i = 0; i <= RESOLUTION; i++) {
      const x = i * step;
      const y = harmonicHeight(x, layerIndex, time);
      d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
    }

    d += ` L ${width} ${height} Z`;
    return d;
  }

  function update() {
    // Smooth interpolation toward target
    mouseX += (targetX - mouseX) * 0.03;
    mouseY += (targetY - mouseY) * 0.03;

    time += 0.008;

    for (let i = 0; i < LAYER_COUNT; i++) {
      paths[i].setAttribute('d', buildPath(i));
    }

    requestAnimationFrame(update);
  }

  function onPointerMove(e) {
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;

    targetX = clientX / width;
    targetY = clientY / height;

    if (!interacted) {
      interacted = true;
      info.classList.add('faded');
    }
  }

  function onResize() {
    width = window.innerWidth;
    height = window.innerHeight;
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  }

  window.addEventListener('mousemove', onPointerMove);
  window.addEventListener('touchmove', onPointerMove, { passive: true });
  window.addEventListener('resize', onResize);

  init();
  update();
})();
