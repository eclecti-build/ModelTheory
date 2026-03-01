(function () {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const garden = document.getElementById('garden');

  const PALETTE = {
    greens: ['#8fbc8f', '#a3c9a8', '#b5d5b0', '#7da67d', '#6b9e6b'],
    roses: ['#d4a0a0', '#c98b8b', '#e0b5b5', '#d9aaaa', '#cf9e9e'],
    terracottas: ['#c4826e', '#d4967f', '#b87460', '#cc9078', '#e0a890'],
    creams: ['#f5e6c8', '#ede0c0', '#f0dbb8', '#e8d5b0', '#f2e2ca'],
    golds: ['#d4b065', '#c9a555', '#debb75', '#caac60', '#d9c080'],
    lavenders: ['#b8a0c8', '#c4aed4', '#a890b8', '#d0bae0', '#bca4cc'],
  };

  const ALL_COLORS = Object.values(PALETTE).flat();

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function hexToHsl(hex) {
    let r = parseInt(hex.slice(1, 3), 16) / 255;
    let g = parseInt(hex.slice(3, 5), 16) / 255;
    let b = parseInt(hex.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;
    if (max === min) {
      h = s = 0;
    } else {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
        case g: h = ((b - r) / d + 2) / 6; break;
        case b: h = ((r - g) / d + 4) / 6; break;
      }
    }
    return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
  }

  // Tile shape generators: each returns an SVG path string centered at (0,0)
  const SHAPES = {
    hexagon(size) {
      const pts = [];
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i - Math.PI / 6;
        pts.push(`${Math.cos(angle) * size},${Math.sin(angle) * size}`);
      }
      return `M${pts.join('L')}Z`;
    },

    diamond(size) {
      return `M0,${-size} L${size * 0.7},0 L0,${size} L${-size * 0.7},0 Z`;
    },

    triangle(size) {
      const h = size * Math.sqrt(3) / 2;
      return `M0,${-h * 0.667} L${size / 2},${h * 0.333} L${-size / 2},${h * 0.333} Z`;
    },

    petal(size) {
      const r = size * 0.8;
      return `M0,${-r} C${r * 0.55},${-r} ${r},${-r * 0.55} ${r},0 ` +
             `C${r},${r * 0.55} ${r * 0.55},${r} 0,${r} ` +
             `C${-r * 0.55},${r} ${-r},${r * 0.55} ${-r},0 ` +
             `C${-r},${-r * 0.55} ${-r * 0.55},${-r} 0,${-r} Z`;
    },

    star(size) {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const angle = (Math.PI / 5) * i - Math.PI / 2;
        const r = i % 2 === 0 ? size : size * 0.45;
        pts.push(`${Math.cos(angle) * r},${Math.sin(angle) * r}`);
      }
      return `M${pts.join('L')}Z`;
    },

    cross(size) {
      const a = size * 0.3;
      const b = size * 0.85;
      return `M${-a},${-b} L${a},${-b} L${a},${-a} L${b},${-a} ` +
             `L${b},${a} L${a},${a} L${a},${b} L${-a},${b} ` +
             `L${-a},${a} L${-b},${a} L${-b},${-a} L${-a},${-a} Z`;
    },

    roundedSquare(size) {
      const s = size * 0.8;
      const r = size * 0.2;
      return `M${-s + r},${-s} L${s - r},${-s} ` +
             `Q${s},${-s} ${s},${-s + r} L${s},${s - r} ` +
             `Q${s},${s} ${s - r},${s} L${-s + r},${s} ` +
             `Q${-s},${s} ${-s},${s - r} L${-s},${-s + r} ` +
             `Q${-s},${-s} ${-s + r},${-s} Z`;
    }
  };

  const shapeNames = Object.keys(SHAPES);

  // Grid layout: offset hex-style grid for the tessellation
  function computeGrid() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cellSize = Math.max(36, Math.min(60, w / 20));
    const cols = Math.ceil(w / (cellSize * 1.5)) + 2;
    const rows = Math.ceil(h / (cellSize * 1.3)) + 2;
    return { w, h, cellSize, cols, rows };
  }

  let tiles = [];
  let tileElements = [];

  function createTile(cx, cy, size, delay, fromClick) {
    const group = document.createElementNS(SVG_NS, 'g');
    group.setAttribute('class', 'tile tile--entering');
    group.style.animationDelay = delay + 's';

    const shapeName = pick(shapeNames);
    const shapePath = SHAPES[shapeName](size * randRange(0.4, 0.7));
    const color = pick(ALL_COLORS);
    const [h, s, l] = hexToHsl(color);

    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', shapePath);
    path.setAttribute('fill', `hsl(${h}, ${s}%, ${l}%)`);
    path.setAttribute('fill-opacity', randRange(0.55, 0.9).toFixed(2));
    path.setAttribute('stroke', `hsl(${h}, ${Math.max(0, s - 15)}%, ${Math.min(100, l + 12)}%)`);
    path.setAttribute('stroke-width', randRange(0.5, 1.5).toFixed(1));
    path.setAttribute('transform', `translate(${cx},${cy}) rotate(${Math.floor(randRange(0, 360))})`);

    group.appendChild(path);
    garden.appendChild(group);

    const animClass = Math.random() > 0.5 ? 'tile--breathe' : 'tile--sway';
    const animDur = randRange(5, 14);
    const animDelay = randRange(0, 6);

    // After entrance animation, switch to idle animation
    setTimeout(() => {
      group.classList.remove('tile--entering');
      group.classList.add(animClass);
      group.style.setProperty('--breathe-dur', animDur + 's');
      group.style.setProperty('--breathe-delay', animDelay + 's');
      group.style.setProperty('--sway-dur', animDur + 's');
      group.style.setProperty('--sway-delay', animDelay + 's');
    }, (delay + 0.8) * 1000);

    // Inner decorative element for some tiles
    if (Math.random() > 0.55) {
      const innerShape = pick(shapeNames);
      const innerPath = SHAPES[innerShape](size * randRange(0.12, 0.25));
      const inner = document.createElementNS(SVG_NS, 'path');
      const innerColor = pick(ALL_COLORS);
      const [ih, is, il] = hexToHsl(innerColor);
      inner.setAttribute('d', innerPath);
      inner.setAttribute('fill', `hsl(${ih}, ${is}%, ${il}%)`);
      inner.setAttribute('fill-opacity', randRange(0.4, 0.7).toFixed(2));
      inner.setAttribute('stroke', 'none');
      inner.setAttribute('transform', `translate(${cx},${cy}) rotate(${Math.floor(randRange(0, 360))})`);
      group.appendChild(inner);
    }

    const tileData = { cx, cy, size, group, path, shapeName, color, fromClick };
    tiles.push(tileData);
    tileElements.push(group);

    return tileData;
  }

  function populateGarden() {
    const { w, h, cellSize, cols, rows } = computeGrid();

    garden.setAttribute('viewBox', `0 0 ${w} ${h}`);

    const offsetX = -cellSize;
    const offsetY = -cellSize;
    let tileIndex = 0;

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const isOddRow = row % 2 === 1;
        const cx = offsetX + col * cellSize * 1.5 + (isOddRow ? cellSize * 0.75 : 0);
        const cy = offsetY + row * cellSize * 1.3;

        // Add slight jitter for organic feel
        const jx = cx + randRange(-cellSize * 0.12, cellSize * 0.12);
        const jy = cy + randRange(-cellSize * 0.12, cellSize * 0.12);

        // Stagger entrance delays from center outward
        const distFromCenter = Math.sqrt(
          Math.pow(jx - w / 2, 2) + Math.pow(jy - h / 2, 2)
        );
        const maxDist = Math.sqrt(w * w + h * h) / 2;
        const delay = (distFromCenter / maxDist) * 2.5 + randRange(0, 0.3);

        createTile(jx, jy, cellSize, delay, false);
        tileIndex++;
      }
    }
  }

  // Plant a seed: click to grow a cluster of new tiles
  function plantSeed(x, y) {
    // Visual seed ring
    const ring = document.createElementNS(SVG_NS, 'circle');
    ring.setAttribute('cx', x);
    ring.setAttribute('cy', y);
    ring.setAttribute('r', '0');
    ring.setAttribute('fill', 'none');
    ring.setAttribute('stroke', pick(PALETTE.golds));
    ring.setAttribute('stroke-width', '2');
    ring.setAttribute('class', 'seed-ring');
    garden.appendChild(ring);
    setTimeout(() => ring.remove(), 1300);

    // Grow 5-9 tiles around the click point
    const count = Math.floor(randRange(5, 10));
    const { cellSize } = computeGrid();
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 / count) * i + randRange(-0.3, 0.3);
      const dist = randRange(cellSize * 0.5, cellSize * 1.8);
      const tx = x + Math.cos(angle) * dist;
      const ty = y + Math.sin(angle) * dist;
      createTile(tx, ty, cellSize * randRange(0.6, 1.1), i * 0.08, true);
    }
    // Central tile
    createTile(x, y, cellSize * randRange(0.8, 1.2), 0, true);
  }

  // Hover bloom effect
  let lastBloomTime = 0;
  function handleMove(e) {
    const now = Date.now();
    if (now - lastBloomTime < 120) return;
    lastBloomTime = now;

    const rect = garden.getBoundingClientRect();
    const svgX = (e.clientX - rect.left) / rect.width * garden.viewBox.baseVal.width;
    const svgY = (e.clientY - rect.top) / rect.height * garden.viewBox.baseVal.height;

    const bloomRadius = 80;

    for (const tile of tiles) {
      const dx = tile.cx - svgX;
      const dy = tile.cy - svgY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < bloomRadius) {
        const el = tile.group;
        if (!el.classList.contains('tile--bloom')) {
          el.classList.add('tile--bloom');
          setTimeout(() => el.classList.remove('tile--bloom'), 500);
        }
      }
    }
  }

  function handleClick(e) {
    const rect = garden.getBoundingClientRect();
    const svgX = (e.clientX - rect.left) / rect.width * garden.viewBox.baseVal.width;
    const svgY = (e.clientY - rect.top) / rect.height * garden.viewBox.baseVal.height;
    plantSeed(svgX, svgY);
  }

  // Slow global hue rotation for seasonal drift
  let globalHueShift = 0;
  function seasonalDrift() {
    globalHueShift += 0.02;
    garden.style.filter = `hue-rotate(${Math.sin(globalHueShift) * 8}deg)`;
    requestAnimationFrame(seasonalDrift);
  }

  // Occasional spontaneous bloom
  function spontaneousBloom() {
    if (tiles.length === 0) return;
    const count = Math.floor(randRange(3, 8));
    const startIdx = Math.floor(Math.random() * tiles.length);
    for (let i = 0; i < count; i++) {
      const idx = (startIdx + i) % tiles.length;
      const el = tiles[idx].group;
      if (!el.classList.contains('tile--bloom')) {
        el.classList.add('tile--bloom');
        setTimeout(() => el.classList.remove('tile--bloom'), 500);
      }
    }
    setTimeout(spontaneousBloom, randRange(3000, 8000));
  }

  // Slow color shifting for individual tiles
  function colorShift() {
    if (tiles.length === 0) return;
    const batchSize = Math.floor(tiles.length * 0.05) + 1;
    for (let i = 0; i < batchSize; i++) {
      const tile = tiles[Math.floor(Math.random() * tiles.length)];
      const newColor = pick(ALL_COLORS);
      const [h, s, l] = hexToHsl(newColor);
      tile.path.setAttribute('fill', `hsl(${h}, ${s}%, ${l}%)`);
    }
    setTimeout(colorShift, randRange(2000, 5000));
  }

  // Initialize
  populateGarden();
  garden.addEventListener('mousemove', handleMove);
  garden.addEventListener('click', handleClick);
  requestAnimationFrame(seasonalDrift);
  setTimeout(spontaneousBloom, 4000);
  setTimeout(colorShift, 3000);

  // Handle resize
  let resizeTimeout;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(() => {
      // Clear and rebuild
      while (garden.children.length > 1) { // keep <defs>
        garden.removeChild(garden.lastChild);
      }
      tiles = [];
      tileElements = [];
      populateGarden();
    }, 300);
  });
})();
