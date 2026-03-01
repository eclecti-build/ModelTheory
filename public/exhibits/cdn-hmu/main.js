(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const svg = document.getElementById('mosaic');

  const palettes = [
    ['#c2785c', '#d4a276', '#e8c9a0', '#a3b18a', '#588157', '#3a5a40'],
    ['#6d597a', '#b56576', '#e56b6f', '#eaac8b', '#e6ccb2', '#ddb892'],
    ['#264653', '#2a9d8f', '#e9c46a', '#f4a261', '#e76f51', '#d4a373'],
    ['#606c38', '#283618', '#fefae0', '#dda15e', '#bc6c25', '#ccd5ae'],
    ['#7f5539', '#9c6644', '#b08968', '#ddb892', '#e6ccb2', '#ede0d4'],
  ];

  let palette = palettes[Math.floor(Math.random() * palettes.length)];

  let mouseX = -9999;
  let mouseY = -9999;
  const mouseRadius = 180;

  document.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
  });
  document.addEventListener('mouseleave', () => {
    mouseX = -9999;
    mouseY = -9999;
  });

  // Touch support
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 0) {
      mouseX = e.touches[0].clientX;
      mouseY = e.touches[0].clientY;
    }
  }, { passive: true });
  document.addEventListener('touchend', () => {
    mouseX = -9999;
    mouseY = -9999;
  });

  const HEX_RADIUS = 42;
  const ROW_HEIGHT = HEX_RADIUS * Math.sqrt(3);
  const COL_WIDTH = HEX_RADIUS * 1.5;

  function hexPoints(cx, cy, r) {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i - Math.PI / 6;
      pts.push([cx + r * Math.cos(angle), cy + r * Math.sin(angle)]);
    }
    return pts;
  }

  function pointsToString(pts) {
    return pts.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' ');
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpColor(hex1, hex2, t) {
    const r1 = parseInt(hex1.slice(1, 3), 16);
    const g1 = parseInt(hex1.slice(3, 5), 16);
    const b1 = parseInt(hex1.slice(5, 7), 16);
    const r2 = parseInt(hex2.slice(1, 3), 16);
    const g2 = parseInt(hex2.slice(3, 5), 16);
    const b2 = parseInt(hex2.slice(5, 7), 16);
    const r = Math.round(lerp(r1, r2, t));
    const g = Math.round(lerp(g1, g2, t));
    const b = Math.round(lerp(b1, b2, t));
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  class Tile {
    constructor(col, row, cx, cy) {
      this.col = col;
      this.row = row;
      this.cx = cx;
      this.cy = cy;
      this.baseColor = palette[Math.floor(Math.random() * palette.length)];
      this.targetColor = palette[Math.floor(Math.random() * palette.length)];
      this.colorPhase = Math.random();
      this.colorSpeed = 0.0003 + Math.random() * 0.0004;
      this.breathPhase = Math.random() * Math.PI * 2;
      this.breathSpeed = 0.4 + Math.random() * 0.6;
      this.breathAmp = 0.06 + Math.random() * 0.1;
      this.rotationOffset = (Math.random() - 0.5) * 0.15;
      this.rotationSpeed = 0.2 + Math.random() * 0.3;

      this.el = document.createElementNS(SVG_NS, 'polygon');
      this.el.setAttribute('stroke', '#f0e6d3');
      this.el.setAttribute('stroke-width', '1.5');
      this.el.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(this.el);
    }

    update(time) {
      // Color cycling
      this.colorPhase += this.colorSpeed;
      if (this.colorPhase >= 1) {
        this.colorPhase = 0;
        this.baseColor = this.targetColor;
        this.targetColor = palette[Math.floor(Math.random() * palette.length)];
      }
      const currentColor = lerpColor(this.baseColor, this.targetColor, this.colorPhase);

      // Mouse proximity
      const dx = mouseX - this.cx;
      const dy = mouseY - this.cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const proximity = Math.max(0, 1 - dist / mouseRadius);

      // Breathing scale
      const breathCycle = Math.sin(time * this.breathSpeed + this.breathPhase);
      const breathScale = 1 + breathCycle * this.breathAmp;
      const mouseScale = 1 + proximity * 0.2;
      const finalScale = breathScale * mouseScale;

      // Subtle rotation
      const rotation = Math.sin(time * this.rotationSpeed + this.breathPhase) * this.rotationOffset;
      const mouseRotation = proximity * 0.15 * Math.sin(time * 2);
      const totalRotation = rotation + mouseRotation;

      // Compute warped hex points
      const r = HEX_RADIUS * finalScale;
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i - Math.PI / 6 + totalRotation;
        // Per-vertex noise for organic feel
        const vertexNoise = 1 + 0.03 * Math.sin(time * 1.3 + i * 1.7 + this.breathPhase);
        const vr = r * vertexNoise;
        pts.push([
          this.cx + vr * Math.cos(angle),
          this.cy + vr * Math.sin(angle)
        ]);
      }

      this.el.setAttribute('points', pointsToString(pts));

      // Color brightened by mouse proximity
      let displayColor = currentColor;
      if (proximity > 0) {
        displayColor = lerpColor(currentColor, '#fffdf7', proximity * 0.4);
      }
      this.el.setAttribute('fill', displayColor);

      // Opacity: slight pulse
      const opacity = lerp(0.75, 1, 0.5 + 0.5 * breathCycle) + proximity * 0.15;
      this.el.setAttribute('opacity', Math.min(1, opacity).toFixed(3));
    }
  }

  let tiles = [];

  function buildGrid() {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    tiles = [];

    const W = window.innerWidth;
    const H = window.innerHeight;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);

    const cols = Math.ceil(W / COL_WIDTH) + 2;
    const rows = Math.ceil(H / ROW_HEIGHT) + 2;

    for (let row = -1; row <= rows; row++) {
      for (let col = -1; col <= cols; col++) {
        const cx = col * COL_WIDTH;
        const cy = row * ROW_HEIGHT + (col % 2 === 0 ? 0 : ROW_HEIGHT / 2);
        tiles.push(new Tile(col, row, cx, cy));
      }
    }
  }

  buildGrid();

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(buildGrid, 200);
  });

  // Global slow palette drift
  let paletteTimer = 0;
  const PALETTE_INTERVAL = 30000;

  function animate(timestamp) {
    const time = timestamp / 1000;

    // Palette drift
    if (timestamp - paletteTimer > PALETTE_INTERVAL) {
      paletteTimer = timestamp;
      palette = palettes[Math.floor(Math.random() * palettes.length)];
    }

    for (let i = 0; i < tiles.length; i++) {
      tiles[i].update(time);
    }

    requestAnimationFrame(animate);
  }

  requestAnimationFrame(animate);
})();
