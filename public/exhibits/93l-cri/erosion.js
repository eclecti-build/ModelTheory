(function () {
  'use strict';

  const canvas = document.getElementById('erosion');
  const ctx = canvas.getContext('2d');
  const ageEl = document.getElementById('age');
  const hintEl = document.getElementById('hint');

  let W, H, cols, rows;
  const CELL = 2;
  let terrain = null;
  let water = null;
  let sediment = null;
  let waterSources = [];
  let simYears = 0;
  let frameCount = 0;
  let hintHidden = false;

  // Strata layers: depth thresholds and colors (from surface down)
  // Each layer is a band of geological material
  const STRATA = [
    { depth: 0,    r: 182, g: 168, b: 140 }, // topsoil - pale sand
    { depth: 0.08, r: 156, g: 130, b:  90 }, // sandstone - warm ochre
    { depth: 0.16, r: 120, g:  95, b:  65 }, // mudstone - deep brown
    { depth: 0.24, r: 85,  g: 100, b:  80 }, // shale - grey-green
    { depth: 0.33, r: 140, g: 110, b:  75 }, // limestone - golden
    { depth: 0.42, r: 95,  g:  80, b:  70 }, // slate - warm grey
    { depth: 0.52, r: 70,  g:  55, b:  50 }, // basalt - dark brown
    { depth: 0.63, r: 110, g:  75, b:  65 }, // iron-rich - rust
    { depth: 0.74, r: 55,  g:  50, b:  55 }, // granite - dark violet-grey
    { depth: 0.86, r: 35,  g:  30, b:  38 }, // deep bedrock
    { depth: 1.0,  r: 20,  g:  16, b:  22 }, // mantle
  ];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.floor(canvas.clientWidth * dpr);
    H = Math.floor(canvas.clientHeight * dpr);
    canvas.width = W;
    canvas.height = H;
    cols = Math.floor(W / CELL);
    rows = Math.floor(H / CELL);
    initTerrain();
  }

  function initTerrain() {
    terrain = new Float32Array(cols * rows);
    water = new Float32Array(cols * rows);
    sediment = new Float32Array(cols * rows);

    // Generate initial terrain with layered noise
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const ny = y / rows;
        // Base height: higher at top, lower at bottom (cliff face viewed from side)
        let h = 1.0 - ny;

        // Add undulating layers
        h += 0.06 * Math.sin(x * 0.02 + y * 0.005);
        h += 0.03 * Math.sin(x * 0.05 + y * 0.01 + 2.7);
        h += 0.02 * Math.cos(x * 0.08 - y * 0.003 + 1.3);

        // Slight vertical variation to make strata wavy
        h += 0.04 * Math.sin(x * 0.015 + 0.5) * Math.cos(y * 0.008);

        // Small-scale noise for texture
        h += 0.015 * (pseudoNoise(x * 0.1, y * 0.1) - 0.5);
        h += 0.008 * (pseudoNoise(x * 0.3 + 100, y * 0.3 + 100) - 0.5);

        terrain[i] = Math.max(0, Math.min(1, h));
      }
    }

    // Add a natural water source at the top
    waterSources = [];
    addWaterSource(cols * 0.3, 2);
    addWaterSource(cols * 0.7, 2);

    simYears = 0;
  }

  // Simple deterministic hash-based noise
  function pseudoNoise(x, y) {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  function addWaterSource(x, y) {
    waterSources.push({
      x: Math.floor(x),
      y: Math.floor(y),
      strength: 0.3 + Math.random() * 0.4
    });
  }

  // Hydraulic erosion simulation step
  function simulateStep() {
    const len = cols * rows;

    // Add water at sources
    for (const src of waterSources) {
      const spread = 3;
      for (let dy = -spread; dy <= spread; dy++) {
        for (let dx = -spread; dx <= spread; dx++) {
          const wx = src.x + dx;
          const wy = src.y + dy;
          if (wx >= 0 && wx < cols && wy >= 0 && wy < rows) {
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist <= spread) {
              const idx = wy * cols + wx;
              water[idx] += src.strength * (1 - dist / (spread + 1)) * 0.02;
            }
          }
        }
      }
    }

    // Rain: very light, sporadic
    if (Math.random() < 0.3) {
      for (let i = 0; i < 20; i++) {
        const rx = Math.floor(Math.random() * cols);
        const ry = Math.floor(Math.random() * (rows * 0.3));
        const idx = ry * cols + rx;
        water[idx] += 0.005;
      }
    }

    // Create temporary arrays for water/sediment flow
    const newWater = new Float32Array(len);
    const newSediment = new Float32Array(len);

    const erosionRate = 0.002;
    const depositionRate = 0.001;
    const evaporationRate = 0.005;
    const minSlope = 0.0001;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const w = water[i];
        if (w < 0.0001) continue;

        const h = terrain[i] + w;

        // Find lowest neighbor
        let lowestH = h;
        let lowestIdx = -1;
        const neighbors = [];

        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) {
              // Edge: water flows off
              neighbors.push({ idx: -1, h: -1, dx, dy });
              if (-1 < lowestH) {
                lowestH = -1;
                lowestIdx = -2; // off-edge marker
              }
              continue;
            }
            const ni = ny * cols + nx;
            const nh = terrain[ni] + water[ni];
            neighbors.push({ idx: ni, h: nh, dx, dy });
            if (nh < lowestH) {
              lowestH = nh;
              lowestIdx = ni;
            }
          }
        }

        const slope = h - lowestH;
        if (slope < minSlope) {
          // No flow, just sit
          newWater[i] += w * (1 - evaporationRate);
          newSediment[i] += sediment[i];

          // Deposit sediment when water is still
          if (sediment[i] > 0) {
            const deposit = Math.min(sediment[i], depositionRate);
            terrain[i] += deposit;
            newSediment[i] -= deposit;
          }
          continue;
        }

        // Erode
        const erodeAmount = Math.min(erosionRate * slope * w, terrain[i] * 0.1);
        terrain[i] -= erodeAmount;

        // Transfer water and sediment downhill
        const transferRatio = Math.min(0.5, slope * 2);
        const waterTransfer = w * transferRatio;
        const sedimentTotal = sediment[i] + erodeAmount;
        const sedTransfer = sedimentTotal * transferRatio;

        newWater[i] += (w - waterTransfer) * (1 - evaporationRate);
        newSediment[i] += sedimentTotal - sedTransfer;

        if (lowestIdx === -2) {
          // Water flows off edge, lost
        } else if (lowestIdx >= 0) {
          newWater[lowestIdx] += waterTransfer;
          newSediment[lowestIdx] += sedTransfer;
        }
      }
    }

    // Deposit excess sediment
    for (let i = 0; i < len; i++) {
      const capacity = newWater[i] * 0.5;
      if (newSediment[i] > capacity) {
        const excess = newSediment[i] - capacity;
        terrain[i] += excess * 0.5;
        newSediment[i] -= excess * 0.5;
      }
    }

    water = newWater;
    sediment = newSediment;

    simYears += 1200;
  }

  function getStrataColor(normalizedHeight) {
    const h = Math.max(0, Math.min(1, normalizedHeight));
    const depth = 1 - h;

    let lower = STRATA[0];
    let upper = STRATA[STRATA.length - 1];

    for (let i = 0; i < STRATA.length - 1; i++) {
      if (depth >= STRATA[i].depth && depth < STRATA[i + 1].depth) {
        lower = STRATA[i];
        upper = STRATA[i + 1];
        break;
      }
    }

    const range = upper.depth - lower.depth;
    const t = range > 0 ? (depth - lower.depth) / range : 0;

    return {
      r: Math.floor(lower.r + (upper.r - lower.r) * t),
      g: Math.floor(lower.g + (upper.g - lower.g) * t),
      b: Math.floor(lower.b + (upper.b - lower.b) * t),
    };
  }

  function render() {
    const imgData = ctx.createImageData(W, H);
    const data = imgData.data;

    // Background color
    const bgR = 10, bgG = 8, bgB = 6;

    // Fill with background
    for (let i = 0; i < data.length; i += 4) {
      data[i] = bgR;
      data[i + 1] = bgG;
      data[i + 2] = bgB;
      data[i + 3] = 255;
    }

    // Draw terrain cells
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const ti = cy * cols + cx;
        const h = terrain[ti];
        const w = water[ti];

        if (h < 0.01 && w < 0.01) continue;

        const color = getStrataColor(h);

        // Darken slightly based on water presence for wet look
        let wr = color.r;
        let wg = color.g;
        let wb = color.b;

        if (w > 0.001) {
          const wetness = Math.min(w * 5, 0.6);
          wr = Math.floor(wr * (1 - wetness * 0.4) + 40 * wetness * 0.3);
          wg = Math.floor(wg * (1 - wetness * 0.4) + 55 * wetness * 0.3);
          wb = Math.floor(wb * (1 - wetness * 0.4) + 70 * wetness * 0.3);
        }

        // Add subtle lighting based on local slope
        if (cx > 0 && cx < cols - 1) {
          const leftH = terrain[ti - 1];
          const rightH = terrain[ti + 1];
          const slopeX = (rightH - leftH) * 8;
          wr = Math.max(0, Math.min(255, wr + Math.floor(slopeX * 20)));
          wg = Math.max(0, Math.min(255, wg + Math.floor(slopeX * 18)));
          wb = Math.max(0, Math.min(255, wb + Math.floor(slopeX * 15)));
        }

        // Paint the cell (CELL x CELL pixels)
        const px = cx * CELL;
        const py = cy * CELL;
        for (let dy = 0; dy < CELL && (py + dy) < H; dy++) {
          for (let dx = 0; dx < CELL && (px + dx) < W; dx++) {
            const pi = ((py + dy) * W + (px + dx)) * 4;
            data[pi] = wr;
            data[pi + 1] = wg;
            data[pi + 2] = wb;
            data[pi + 3] = 255;
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }

  function formatYears(y) {
    if (y < 1000) return y + ' years';
    if (y < 1000000) return (y / 1000).toFixed(1) + ' thousand years';
    if (y < 1000000000) return (y / 1000000).toFixed(2) + ' million years';
    return (y / 1000000000).toFixed(2) + ' billion years';
  }

  function loop() {
    // Run multiple simulation steps per frame for visible erosion
    for (let i = 0; i < 4; i++) {
      simulateStep();
    }

    render();

    frameCount++;
    if (frameCount % 3 === 0) {
      ageEl.textContent = formatYears(simYears);
    }

    if (!hintHidden && frameCount > 300) {
      hintEl.classList.add('hidden');
      hintHidden = true;
    }

    requestAnimationFrame(loop);
  }

  // Handle click: add a water source
  canvas.addEventListener('click', function (e) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const mx = (e.clientX - rect.left) * dpr;
    const my = (e.clientY - rect.top) * dpr;
    const cx = Math.floor(mx / CELL);
    const cy = Math.floor(my / CELL);
    if (cx >= 0 && cx < cols && cy >= 0 && cy < rows) {
      addWaterSource(cx, cy);
      if (!hintHidden) {
        hintEl.classList.add('hidden');
        hintHidden = true;
      }
    }
  });

  // Handle touch
  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    const touch = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const mx = (touch.clientX - rect.left) * dpr;
    const my = (touch.clientY - rect.top) * dpr;
    const cx = Math.floor(mx / CELL);
    const cy = Math.floor(my / CELL);
    if (cx >= 0 && cx < cols && cy >= 0 && cy < rows) {
      addWaterSource(cx, cy);
    }
  }, { passive: false });

  window.addEventListener('resize', function () {
    resize();
  });

  resize();
  requestAnimationFrame(loop);
})();
