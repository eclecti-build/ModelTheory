(function () {
  'use strict';

  const PHI = (1 + Math.sqrt(5)) / 2;

  // Warm, earthy palette with some cooler accents
  const PALETTES = [
    ['#e8c4a0', '#d4a373', '#c2855a', '#a67c52', '#8b6d47'],
    ['#c9b99a', '#b5a68a', '#d9c4a0', '#e2d1b5', '#bfae8e'],
    ['#d4a5a5', '#c48b8b', '#b07272', '#dbb5a0', '#c99e85'],
    ['#a5b8a0', '#8fa382', '#b8c4a8', '#c2cfb5', '#97ad8c'],
    ['#a0b5c4', '#8aa3b5', '#b5c4d0', '#c4d1db', '#94aab8'],
  ];

  const svg = document.getElementById('tiling');
  let tiles = [];
  let tileElements = [];
  let width, height;

  // Triangle types for Penrose P2 tiling
  const THIN = 0;
  const THICK = 1;

  function cx(ax, ay, bx, by, t) {
    return ax + (bx - ax) * t;
  }
  function cy(ax, ay, bx, by, t) {
    return ay + (by - ay) * t;
  }

  // Subdivide a triangle into smaller Penrose triangles
  function subdivide(triangles) {
    const result = [];
    for (const tri of triangles) {
      const [type, ax, ay, bx, by, cxv, cyv] = tri;
      if (type === THIN) {
        // Subdivide thin rhombus triangle
        const px = cx(ax, ay, bx, by, 1 / PHI);
        const py = cy(ax, ay, bx, by, 1 / PHI);
        result.push([THIN, cxv, cyv, px, py, bx, by]);
        result.push([THICK, px, py, cxv, cyv, ax, ay]);
      } else {
        // Subdivide thick rhombus triangle
        const qx = cx(bx, by, ax, ay, 1 / PHI);
        const qy = cy(bx, by, ax, ay, 1 / PHI);
        const rx = cx(bx, by, cxv, cyv, 1 / PHI);
        const ry = cy(bx, by, cxv, cyv, 1 / PHI);
        result.push([THICK, qx, qy, rx, ry, bx, by]);
        result.push([THICK, rx, ry, qx, qy, ax, ay]);
        result.push([THIN, rx, ry, cxv, cyv, ax, ay]);
      }
    }
    return result;
  }

  // Generate initial wheel of triangles
  function generateWheel(centerX, centerY, radius) {
    const triangles = [];
    for (let i = 0; i < 10; i++) {
      const angle1 = ((2 * Math.PI) / 10) * i;
      const angle2 = ((2 * Math.PI) / 10) * (i + 1);
      const bx = centerX + radius * Math.cos(angle1);
      const by = centerY + radius * Math.sin(angle1);
      const cxv = centerX + radius * Math.cos(angle2);
      const cyv = centerY + radius * Math.sin(angle2);
      if (i % 2 === 0) {
        triangles.push([THICK, centerX, centerY, bx, by, cxv, cyv]);
      } else {
        triangles.push([THICK, centerX, centerY, cxv, cyv, bx, by]);
      }
    }
    return triangles;
  }

  // Pair up triangles into rhombus quads where possible
  function pairTriangles(triangles) {
    const quads = [];
    const used = new Set();
    const eps = 0.5;

    function close(x1, y1, x2, y2) {
      return Math.abs(x1 - x2) < eps && Math.abs(y1 - y2) < eps;
    }

    for (let i = 0; i < triangles.length; i++) {
      if (used.has(i)) continue;
      const [t1, a1x, a1y, b1x, b1y, c1x, c1y] = triangles[i];
      let paired = false;

      for (let j = i + 1; j < triangles.length; j++) {
        if (used.has(j)) continue;
        const [t2, a2x, a2y, b2x, b2y, c2x, c2y] = triangles[j];
        if (t1 !== t2) continue;

        // Check if triangles share edge B-C (in either order)
        if (
          (close(b1x, b1y, b2x, b2y) && close(c1x, c1y, c2x, c2y)) ||
          (close(b1x, b1y, c2x, c2y) && close(c1x, c1y, b2x, b2y))
        ) {
          // Form a quad: A1, B1, A2, C1
          quads.push({
            type: t1 === THICK ? 'thick' : 'thin',
            points: [
              [a1x, a1y],
              [b1x, b1y],
              [a2x, a2y],
              [c1x, c1y],
            ],
          });
          used.add(i);
          used.add(j);
          paired = true;
          break;
        }
      }

      if (!paired) {
        // Keep as a triangle tile
        quads.push({
          type: t1 === THICK ? 'thick-tri' : 'thin-tri',
          points: [
            [a1x, a1y],
            [b1x, b1y],
            [c1x, c1y],
          ],
        });
        used.add(i);
      }
    }
    return quads;
  }

  // Compute centroid of a tile
  function centroid(tile) {
    let sx = 0, sy = 0;
    for (const [px, py] of tile.points) {
      sx += px;
      sy += py;
    }
    return [sx / tile.points.length, sy / tile.points.length];
  }

  // Build adjacency: tiles that share at least one vertex
  function buildAdjacency(tiles) {
    const vertexMap = new Map();
    const eps = 1;

    function key(x, y) {
      return Math.round(x / eps) + ',' + Math.round(y / eps);
    }

    for (let i = 0; i < tiles.length; i++) {
      for (const [px, py] of tiles[i].points) {
        const k = key(px, py);
        if (!vertexMap.has(k)) vertexMap.set(k, []);
        vertexMap.get(k).push(i);
      }
    }

    const adj = tiles.map(() => new Set());
    for (const group of vertexMap.values()) {
      for (let a = 0; a < group.length; a++) {
        for (let b = a + 1; b < group.length; b++) {
          adj[group[a]].add(group[b]);
          adj[group[b]].add(group[a]);
        }
      }
    }
    return adj.map((s) => Array.from(s));
  }

  // Pick a color from a palette for a tile based on its properties
  function tileColor(tile, paletteIndex, phase) {
    const palette = PALETTES[paletteIndex % PALETTES.length];
    const [cx, cy] = centroid(tile);
    const angle = Math.atan2(cy - height / 2, cx - width / 2);
    const dist = Math.hypot(cx - width / 2, cy - height / 2);
    const idx =
      Math.floor(
        (((angle + Math.PI) / (2 * Math.PI)) * palette.length +
          dist * 0.002 +
          phase) %
          palette.length
      ) % palette.length;
    return palette[Math.abs(idx)];
  }

  // Interpolate between two hex colors
  function lerpColor(a, b, t) {
    const ar = parseInt(a.slice(1, 3), 16);
    const ag = parseInt(a.slice(3, 5), 16);
    const ab = parseInt(a.slice(5, 7), 16);
    const br = parseInt(b.slice(1, 3), 16);
    const bg = parseInt(b.slice(3, 5), 16);
    const bb = parseInt(b.slice(5, 7), 16);
    const rr = Math.round(ar + (br - ar) * t);
    const rg = Math.round(ag + (bg - ag) * t);
    const rb = Math.round(ab + (bb - ab) * t);
    return '#' + ((1 << 24) + (rr << 16) + (rg << 8) + rb).toString(16).slice(1);
  }

  let adjacency = [];
  let currentPalette = 0;
  let phase = 0;
  let waveOrigins = [];
  let animFrame;

  function generate() {
    width = window.innerWidth;
    height = window.innerHeight;
    const size = Math.max(width, height) * 0.85;

    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.innerHTML = '';

    let triangles = generateWheel(width / 2, height / 2, size);
    for (let i = 0; i < 6; i++) {
      triangles = subdivide(triangles);
    }

    // Filter out triangles whose centroid is far outside viewport
    const margin = 20;
    triangles = triangles.filter((tri) => {
      const [, ax, ay, bx, by, cxv, cyv] = tri;
      const mx = (ax + bx + cxv) / 3;
      const my = (ay + by + cyv) / 3;
      return (
        mx > -margin &&
        mx < width + margin &&
        my > -margin &&
        my < height + margin
      );
    });

    tiles = pairTriangles(triangles);
    adjacency = buildAdjacency(tiles);

    // Assign initial colors
    for (const tile of tiles) {
      tile.baseColor = tileColor(tile, currentPalette, 0);
      tile.currentColor = tile.baseColor;
      tile.waveTime = -1;
      tile.waveColor = null;
    }

    // Create SVG polygons
    tileElements = [];
    const frag = document.createDocumentFragment();
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      const pts = tile.points.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
      poly.setAttribute('points', pts);
      poly.setAttribute('fill', tile.baseColor);
      poly.style.animation = `breathe ${3 + Math.random() * 4}s ease-in-out infinite`;
      poly.style.animationDelay = `${Math.random() * 3}s`;
      poly.dataset.idx = i;
      frag.appendChild(poly);
      tileElements.push(poly);
    }
    svg.appendChild(frag);

    svg.addEventListener('click', handleInteraction);
    svg.addEventListener('touchstart', handleTouch, { passive: true });
  }

  function handleTouch(e) {
    if (e.touches.length > 0) {
      const touch = e.touches[0];
      startWave(touch.clientX, touch.clientY);
    }
  }

  function handleInteraction(e) {
    startWave(e.clientX, e.clientY);
  }

  function startWave(clientX, clientY) {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const svgPt = pt.matrixTransform(svg.getScreenCTM().inverse());

    // Find the closest tile
    let closest = -1;
    let closestDist = Infinity;
    for (let i = 0; i < tiles.length; i++) {
      const [cx, cy] = centroid(tiles[i]);
      const d = Math.hypot(cx - svgPt.x, cy - svgPt.y);
      if (d < closestDist) {
        closestDist = d;
        closest = i;
      }
    }

    if (closest >= 0) {
      // Cycle palette on each click
      currentPalette = (currentPalette + 1) % PALETTES.length;
      const palette = PALETTES[currentPalette];

      waveOrigins.push({
        index: closest,
        time: performance.now(),
        palette: currentPalette,
      });

      // BFS color wave
      propagateWave(closest, currentPalette);
    }
  }

  function propagateWave(startIdx, paletteIdx) {
    const visited = new Set();
    const queue = [[startIdx, 0]];
    visited.add(startIdx);
    const now = performance.now();

    while (queue.length > 0) {
      const [idx, depth] = queue.shift();
      const tile = tiles[idx];
      tile.waveTime = now + depth * 35;
      tile.waveColor = tileColor(tile, paletteIdx, depth * 0.3);
      tile.waveDepth = depth;

      for (const neighbor of adjacency[idx]) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          queue.push([neighbor, depth + 1]);
        }
      }
    }
  }

  // Slow ambient drift
  let driftPhase = 0;

  function animate(now) {
    driftPhase += 0.0001;

    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i];
      const el = tileElements[i];

      if (tile.waveTime > 0 && now >= tile.waveTime) {
        const elapsed = now - tile.waveTime;
        const duration = 1200;

        if (elapsed < duration) {
          // Animate wave: flash then settle into new color
          const t = elapsed / duration;
          const flash = Math.sin(t * Math.PI);
          const flashColor = '#ffffff';
          const targetColor = tile.waveColor || tile.baseColor;

          if (t < 0.2) {
            // Brief bright flash
            el.setAttribute('fill', lerpColor(tile.baseColor, flashColor, flash * 0.4));
          } else {
            // Transition to new color
            const settleT = (t - 0.2) / 0.8;
            el.setAttribute('fill', lerpColor(tile.baseColor, targetColor, settleT));
          }
        } else {
          // Wave complete, settle
          tile.baseColor = tile.waveColor || tile.baseColor;
          tile.currentColor = tile.baseColor;
          tile.waveTime = -1;
          el.setAttribute('fill', tile.baseColor);
        }
      }
    }

    animFrame = requestAnimationFrame(animate);
  }

  function init() {
    generate();
    animFrame = requestAnimationFrame(animate);
  }

  let resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      cancelAnimationFrame(animFrame);
      waveOrigins = [];
      generate();
      animFrame = requestAnimationFrame(animate);
    }, 300);
  });

  init();
})();
