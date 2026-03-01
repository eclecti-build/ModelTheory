(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const svg = document.getElementById('field');

  // Palette: warm, light tones
  const palette = [
    [240, 218, 190], // sand
    [220, 190, 160], // warm tan
    [200, 170, 145], // clay
    [180, 200, 185], // sage
    [210, 195, 175], // wheat
    [195, 175, 165], // dusty rose beige
    [225, 210, 185], // cream
    [175, 190, 175], // muted green
    [215, 185, 170], // peach
    [190, 205, 200], // pale teal
  ];

  const COLS_BASE = 18;
  const HEX_RADIUS_BASE = 36;
  let cols, rows, hexRadius, hexW, hexH;
  let cells = [];
  let startTime = performance.now();
  let mouseX = -1000, mouseY = -1000;
  let width, height;

  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s /= 100;
    l /= 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs((h / 60) % 2 - 1));
    const m = l - c / 2;
    let r, g, b;
    if (h < 60) { r = c; g = x; b = 0; }
    else if (h < 120) { r = x; g = c; b = 0; }
    else if (h < 180) { r = 0; g = c; b = x; }
    else if (h < 240) { r = 0; g = x; b = c; }
    else if (h < 300) { r = x; g = 0; b = c; }
    else { r = c; g = 0; b = x; }
    return [
      Math.round((r + m) * 255),
      Math.round((g + m) * 255),
      Math.round((b + m) * 255)
    ];
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;
    if (max === min) {
      h = s = 0;
    } else {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
      h *= 360;
    }
    return [h, s * 100, l * 100];
  }

  function hexPoints(cx, cy, r, rotation) {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i + rotation;
      pts.push([
        cx + r * Math.cos(angle),
        cy + r * Math.sin(angle)
      ]);
    }
    return pts;
  }

  function pointsToString(pts) {
    return pts.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' ');
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpColor(c1, c2, t) {
    return [
      Math.round(lerp(c1[0], c2[0], t)),
      Math.round(lerp(c1[1], c2[1], t)),
      Math.round(lerp(c1[2], c2[2], t))
    ];
  }

  function createGrid() {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    cells = [];

    const rect = svg.getBoundingClientRect();
    width = rect.width || window.innerWidth;
    height = rect.height || window.innerHeight;

    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

    const scale = width / (COLS_BASE * HEX_RADIUS_BASE * 1.8);
    hexRadius = HEX_RADIUS_BASE * Math.max(scale, 0.6);
    hexW = hexRadius * Math.sqrt(3);
    hexH = hexRadius * 2;

    cols = Math.ceil(width / hexW) + 2;
    rows = Math.ceil(height / (hexH * 0.75)) + 2;

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const offset = (row % 2) * (hexW / 2);
        const cx = col * hexW + offset - hexW;
        const cy = row * (hexH * 0.75) - hexH;

        const poly = document.createElementNS(SVG_NS, 'polygon');

        const baseColor = palette[(row * 7 + col * 3) % palette.length];
        const neighborColor = palette[(row * 3 + col * 7 + 5) % palette.length];

        cells.push({
          el: poly,
          cx, cy,
          col, row,
          baseColor,
          neighborColor,
          phase: Math.random() * Math.PI * 2,
          speed: 0.3 + Math.random() * 0.4,
          rotationOffset: (Math.random() - 0.5) * 0.15,
        });

        svg.appendChild(poly);
      }
    }
  }

  function animate(now) {
    const t = (now - startTime) / 1000;

    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];

      // Wave propagation from center
      const dx = c.cx - width / 2;
      const dy = c.cy - height / 2;
      const distCenter = Math.sqrt(dx * dx + dy * dy);
      const waveCenter = Math.sin(distCenter * 0.008 - t * c.speed + c.phase);

      // Secondary wave from top-left
      const wave2 = Math.sin(c.cx * 0.005 + c.cy * 0.007 - t * 0.6 + c.phase);

      // Mouse proximity influence
      const mdx = c.cx - mouseX;
      const mdy = c.cy - mouseY;
      const mouseDist = Math.sqrt(mdx * mdx + mdy * mdy);
      const mouseInfluence = Math.max(0, 1 - mouseDist / (hexRadius * 6));

      // Breathing radius: oscillates between 0.8 and 1.1 of base
      const breathFactor = 0.9 + 0.1 * waveCenter + 0.05 * wave2 + 0.15 * mouseInfluence;
      const r = hexRadius * breathFactor;

      // Rotation: subtle twist following wave
      const rotation = Math.PI / 6 + c.rotationOffset * waveCenter * 0.5
        + mouseInfluence * 0.3 * Math.sin(t * 2);

      const pts = hexPoints(c.cx, c.cy, r, rotation);
      c.el.setAttribute('points', pointsToString(pts));

      // Color: blend base and neighbor based on wave, shift hue with mouse
      const blendT = (waveCenter + 1) / 2; // 0..1
      const blended = lerpColor(c.baseColor, c.neighborColor, blendT * 0.6);

      // Subtle hue shift over time
      const hsl = rgbToHsl(blended[0], blended[1], blended[2]);
      hsl[0] += Math.sin(t * 0.2 + c.phase) * 12; // gentle hue rotation
      hsl[1] = Math.min(55, hsl[1] + wave2 * 8 + mouseInfluence * 15);
      hsl[2] = Math.min(85, Math.max(55, hsl[2] + waveCenter * 6));

      const rgb = hslToRgb(hsl[0], hsl[1], hsl[2]);

      // Opacity: mostly solid, slight pulse
      const opacity = 0.75 + 0.2 * breathFactor + 0.05 * mouseInfluence;

      c.el.setAttribute('fill', `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`);
      c.el.setAttribute('opacity', opacity.toFixed(3));
      c.el.setAttribute('stroke', `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.25)`);
      c.el.setAttribute('stroke-width', (0.5 + mouseInfluence * 1.5).toFixed(2));
    }

    requestAnimationFrame(animate);
  }

  function onPointerMove(e) {
    const rect = svg.getBoundingClientRect();
    const svgW = parseFloat(svg.getAttribute('viewBox').split(' ')[2]);
    const svgH = parseFloat(svg.getAttribute('viewBox').split(' ')[3]);
    mouseX = ((e.clientX - rect.left) / rect.width) * svgW;
    mouseY = ((e.clientY - rect.top) / rect.height) * svgH;
  }

  function onPointerLeave() {
    mouseX = -1000;
    mouseY = -1000;
  }

  let resizeTimer;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(createGrid, 200);
  }

  document.addEventListener('pointermove', onPointerMove);
  document.addEventListener('pointerleave', onPointerLeave);
  window.addEventListener('resize', onResize);

  createGrid();
  requestAnimationFrame(animate);
})();
