(function () {
  'use strict';

  const canvas = document.getElementById('terrain');
  const ctx = canvas.getContext('2d');

  const btnReset = document.getElementById('btn-reset');
  const btnPause = document.getElementById('btn-pause');
  const rainRateSlider = document.getElementById('rain-rate');
  const viewModeSelect = document.getElementById('view-mode');
  const statYear = document.getElementById('stat-year');
  const statErosion = document.getElementById('stat-erosion');

  // Simulation grid size (the simulation runs at this resolution)
  const W = 256;
  const H = 256;

  // Terrain layers
  let heightMap = new Float32Array(W * H);
  let waterMap = new Float32Array(W * H);
  let sedimentMap = new Float32Array(W * H);
  let initialTotalHeight = 0;

  // Simulation state
  let paused = false;
  let year = 0;
  let viewMode = 'height';
  let mouseDown = false;
  let mouseX = -1;
  let mouseY = -1;

  // Image buffer for rendering
  let imageData = null;

  // Neighbor offsets (8-directional)
  const DX = [-1, 0, 1, -1, 1, -1, 0, 1];
  const DY = [-1, -1, -1, 0, 0, 1, 1, 1];

  // --- Terrain Generation ---

  function idx(x, y) {
    return y * W + x;
  }

  // Diamond-square with slight modifications for interesting terrain
  function generateTerrain() {
    heightMap.fill(0);
    waterMap.fill(0);
    sedimentMap.fill(0);
    year = 0;

    // Use layered simplex-like noise via midpoint displacement
    const size = W; // assume square
    diamondSquare(heightMap, size, 0.65);

    // Add a secondary layer of roughness
    const rough = new Float32Array(W * H);
    diamondSquare(rough, size, 0.45);
    for (let i = 0; i < W * H; i++) {
      heightMap[i] = heightMap[i] * 0.7 + rough[i] * 0.3;
    }

    // Normalize to [0, 1]
    let min = Infinity, max = -Infinity;
    for (let i = 0; i < W * H; i++) {
      if (heightMap[i] < min) min = heightMap[i];
      if (heightMap[i] > max) max = heightMap[i];
    }
    const range = max - min || 1;
    for (let i = 0; i < W * H; i++) {
      heightMap[i] = (heightMap[i] - min) / range;
    }

    // Apply a power curve for more dramatic peaks and valleys
    for (let i = 0; i < W * H; i++) {
      heightMap[i] = Math.pow(heightMap[i], 1.3);
    }

    // Gentle border falloff so water drains off edges
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const edgeDist = Math.min(x, y, W - 1 - x, H - 1 - y);
        const falloff = Math.min(1, edgeDist / 20);
        heightMap[idx(x, y)] *= falloff;
      }
    }

    initialTotalHeight = 0;
    for (let i = 0; i < W * H; i++) {
      initialTotalHeight += heightMap[i];
    }
  }

  function diamondSquare(arr, size, roughness) {
    // Initialize corners
    arr[idx(0, 0)] = Math.random();
    arr[idx(size - 1, 0)] = Math.random();
    arr[idx(0, size - 1)] = Math.random();
    arr[idx(size - 1, size - 1)] = Math.random();

    let step = size - 1;
    let scale = roughness;

    while (step > 1) {
      const half = step >> 1;

      // Diamond step
      for (let y = half; y < size; y += step) {
        for (let x = half; x < size; x += step) {
          const a = arr[idx(x - half, y - half)];
          const b = arr[idx(x + half, y - half)];
          const c = arr[idx(x - half, y + half)];
          const d = arr[idx(x + half, y + half)];
          arr[idx(x, y)] = (a + b + c + d) / 4 + (Math.random() - 0.5) * scale;
        }
      }

      // Square step
      for (let y = 0; y < size; y += half) {
        for (let x = (y + half) % step; x < size; x += step) {
          let sum = 0, count = 0;
          if (y - half >= 0) { sum += arr[idx(x, y - half)]; count++; }
          if (y + half < size) { sum += arr[idx(x, y + half)]; count++; }
          if (x - half >= 0) { sum += arr[idx(x - half, y)]; count++; }
          if (x + half < size) { sum += arr[idx(x + half, y)]; count++; }
          arr[idx(x, y)] = sum / count + (Math.random() - 0.5) * scale;
        }
      }

      scale *= 0.5;
      step = half;
    }
  }

  // --- Erosion Simulation ---

  function simulateStep() {
    const rainRate = rainRateSlider.value / 100;
    const Krain = 0.012 * rainRate;
    const Kevap = 0.005;
    const Ksolubility = 0.006;
    const Kdeposition = 0.004;
    const Kminslope = 0.0001;
    const Kgravity = 4.0;

    // 1. Rainfall: add water
    for (let i = 0; i < W * H; i++) {
      if (Math.random() < Krain) {
        waterMap[i] += 0.01;
      }
    }

    // Mouse-driven rain
    if (mouseDown && mouseX >= 0 && mouseY >= 0) {
      const radius = 12;
      const cx = Math.floor(mouseX * W);
      const cy = Math.floor(mouseY * H);
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const px = cx + dx;
          const py = cy + dy;
          if (px < 0 || px >= W || py < 0 || py >= H) continue;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist <= radius) {
            waterMap[idx(px, py)] += 0.02 * (1 - dist / radius);
          }
        }
      }
    }

    // Temporary arrays for flow redistribution
    const newWater = new Float32Array(W * H);
    const newSediment = new Float32Array(W * H);

    // 2. Erosion, flow, and deposition
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = idx(x, y);
        const h = heightMap[i] + waterMap[i];

        // Find lowest neighbor
        let totalDrop = 0;
        const drops = [];

        for (let d = 0; d < 8; d++) {
          const nx = x + DX[d];
          const ny = y + DY[d];
          if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
          const ni = idx(nx, ny);
          const nh = heightMap[ni] + waterMap[ni];
          const drop = h - nh;
          if (drop > Kminslope) {
            drops.push({ ni, drop });
            totalDrop += drop;
          }
        }

        if (totalDrop > 0 && waterMap[i] > 0) {
          // Distribute water proportional to slope
          const flowAmount = Math.min(waterMap[i], totalDrop / (Kgravity + totalDrop) * waterMap[i]);

          for (const { ni, drop } of drops) {
            const fraction = drop / totalDrop;
            const waterFlow = flowAmount * fraction;
            newWater[ni] += waterFlow;

            // Carry sediment
            const sedFlow = sedimentMap[i] * (waterFlow / (waterMap[i] + 0.0001));
            newSediment[ni] += sedFlow;
          }

          // Remove flowed water and sediment
          waterMap[i] -= flowAmount;
          const sedRemoved = sedimentMap[i] * (flowAmount / (waterMap[i] + flowAmount + 0.0001));
          sedimentMap[i] -= sedRemoved;

          // Erosion: dissolve terrain into sediment based on water speed * slope
          const avgSlope = totalDrop / drops.length;
          const erosionAmount = Ksolubility * waterMap[i] * avgSlope;
          const actualErosion = Math.min(erosionAmount, heightMap[i] * 0.01);
          heightMap[i] -= actualErosion;
          sedimentMap[i] += actualErosion;
        }

        // Deposition: if moving slowly (flat area), drop sediment
        if (totalDrop < Kminslope * 4 && sedimentMap[i] > 0) {
          const deposit = sedimentMap[i] * Kdeposition;
          heightMap[i] += deposit;
          sedimentMap[i] -= deposit;
        }
      }
    }

    // Add redistributed water and sediment
    for (let i = 0; i < W * H; i++) {
      waterMap[i] += newWater[i];
      sedimentMap[i] += newSediment[i];
    }

    // 3. Evaporation
    for (let i = 0; i < W * H; i++) {
      waterMap[i] = Math.max(0, waterMap[i] - Kevap * waterMap[i] - 0.0002);
      // Slow sediment settling
      if (sedimentMap[i] > 0) {
        const settle = sedimentMap[i] * 0.001;
        heightMap[i] += settle;
        sedimentMap[i] -= settle;
      }
    }

    // 4. Drain edges
    for (let x = 0; x < W; x++) {
      waterMap[idx(x, 0)] = 0;
      waterMap[idx(x, H - 1)] = 0;
      sedimentMap[idx(x, 0)] = 0;
      sedimentMap[idx(x, H - 1)] = 0;
    }
    for (let y = 0; y < H; y++) {
      waterMap[idx(0, y)] = 0;
      waterMap[idx(W - 1, y)] = 0;
      sedimentMap[idx(0, y)] = 0;
      sedimentMap[idx(W - 1, y)] = 0;
    }

    year++;
  }

  // --- Rendering ---

  function colorForHeight(h) {
    // Deep blue -> green -> tan -> brown -> grey -> white
    if (h < 0.08) return [20, 30, 50];       // deep low
    if (h < 0.15) return lerpColor([20, 30, 50], [35, 60, 35], (h - 0.08) / 0.07);
    if (h < 0.30) return lerpColor([35, 60, 35], [50, 80, 40], (h - 0.15) / 0.15);
    if (h < 0.50) return lerpColor([50, 80, 40], [120, 110, 70], (h - 0.30) / 0.20);
    if (h < 0.70) return lerpColor([120, 110, 70], [100, 80, 55], (h - 0.50) / 0.20);
    if (h < 0.85) return lerpColor([100, 80, 55], [140, 135, 130], (h - 0.70) / 0.15);
    return lerpColor([140, 135, 130], [220, 220, 225], (h - 0.85) / 0.15);
  }

  function lerpColor(a, b, t) {
    t = Math.max(0, Math.min(1, t));
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t
    ];
  }

  function render() {
    const cw = canvas.width;
    const ch = canvas.height;

    if (!imageData || imageData.width !== cw || imageData.height !== ch) {
      imageData = ctx.createImageData(cw, ch);
    }

    const data = imageData.data;
    const scaleX = W / cw;
    const scaleY = H / ch;

    for (let py = 0; py < ch; py++) {
      for (let px = 0; px < cw; px++) {
        const gx = Math.min(W - 1, Math.floor(px * scaleX));
        const gy = Math.min(H - 1, Math.floor(py * scaleY));
        const i = idx(gx, gy);
        const pi = (py * cw + px) * 4;

        let r, g, b;

        if (viewMode === 'height') {
          const h = heightMap[i];
          const w = waterMap[i];
          const s = sedimentMap[i];

          // Base terrain color
          const base = colorForHeight(h);
          r = base[0]; g = base[1]; b = base[2];

          // Simple hillshading: compare with neighbor to the upper-left
          if (gx > 0 && gy > 0) {
            const slope = heightMap[i] - heightMap[idx(gx - 1, gy - 1)];
            const shade = 0.5 + slope * 15;
            r *= shade; g *= shade; b *= shade;
          }

          // Water overlay (blue tint)
          if (w > 0.001) {
            const wt = Math.min(1, w * 20);
            r = r * (1 - wt * 0.7) + 40 * wt;
            g = g * (1 - wt * 0.5) + 70 * wt;
            b = b * (1 - wt * 0.3) + 180 * wt;
          }

          // Sediment overlay (tan tint)
          if (s > 0.001) {
            const st = Math.min(1, s * 15);
            r = r * (1 - st * 0.3) + 160 * st * 0.3;
            g = g * (1 - st * 0.3) + 130 * st * 0.3;
            b = b * (1 - st * 0.3) + 80 * st * 0.3;
          }

        } else if (viewMode === 'water') {
          const w = waterMap[i];
          const intensity = Math.min(1, w * 30);
          r = 8 + intensity * 30;
          g = 10 + intensity * 60;
          b = 20 + intensity * 180;

        } else if (viewMode === 'sediment') {
          const s = sedimentMap[i];
          const intensity = Math.min(1, s * 20);
          r = 15 + intensity * 180;
          g = 12 + intensity * 140;
          b = 10 + intensity * 60;

        } else if (viewMode === 'slope') {
          let slopeVal = 0;
          if (gx > 0 && gx < W - 1 && gy > 0 && gy < H - 1) {
            const dx = heightMap[idx(gx + 1, gy)] - heightMap[idx(gx - 1, gy)];
            const dy = heightMap[idx(gx, gy + 1)] - heightMap[idx(gx, gy - 1)];
            slopeVal = Math.sqrt(dx * dx + dy * dy);
          }
          const intensity = Math.min(1, slopeVal * 8);
          r = 12 + intensity * 200;
          g = 12 + intensity * 80;
          b = 20 + intensity * 40;
        }

        data[pi] = Math.max(0, Math.min(255, r));
        data[pi + 1] = Math.max(0, Math.min(255, g));
        data[pi + 2] = Math.max(0, Math.min(255, b));
        data[pi + 3] = 255;
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }

  function updateStats() {
    statYear.textContent = 'Year ' + year;
    let currentTotal = 0;
    for (let i = 0; i < W * H; i++) {
      currentTotal += heightMap[i];
    }
    const erosionPct = initialTotalHeight > 0
      ? ((1 - currentTotal / initialTotalHeight) * 100).toFixed(1)
      : '0.0';
    statErosion.textContent = 'Eroded: ' + erosionPct + '%';
  }

  // --- Canvas sizing ---

  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    // Use simulation resolution for crisp pixelated look, or scale up
    // For a nice balance, render at 2x simulation size
    canvas.width = Math.min(W * 2, rect.width * dpr);
    canvas.height = Math.min(H * 2, rect.height * dpr);
    imageData = null;
  }

  // --- Input handling ---

  function getCanvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    let clientX, clientY;
    if (e.touches) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }
    mouseX = (clientX - rect.left) / rect.width;
    mouseY = (clientY - rect.top) / rect.height;
  }

  canvas.addEventListener('mousedown', (e) => { mouseDown = true; getCanvasPos(e); });
  canvas.addEventListener('mousemove', (e) => { if (mouseDown) getCanvasPos(e); });
  canvas.addEventListener('mouseup', () => { mouseDown = false; });
  canvas.addEventListener('mouseleave', () => { mouseDown = false; });

  canvas.addEventListener('touchstart', (e) => { e.preventDefault(); mouseDown = true; getCanvasPos(e); }, { passive: false });
  canvas.addEventListener('touchmove', (e) => { e.preventDefault(); if (mouseDown) getCanvasPos(e); }, { passive: false });
  canvas.addEventListener('touchend', () => { mouseDown = false; });

  btnReset.addEventListener('click', () => {
    generateTerrain();
    render();
    updateStats();
  });

  btnPause.addEventListener('click', () => {
    paused = !paused;
    btnPause.textContent = paused ? 'Resume' : 'Pause';
  });

  viewModeSelect.addEventListener('change', () => {
    viewMode = viewModeSelect.value;
  });

  window.addEventListener('resize', resizeCanvas);

  // --- Main loop ---

  const STEPS_PER_FRAME = 3;

  function loop() {
    if (!paused) {
      for (let s = 0; s < STEPS_PER_FRAME; s++) {
        simulateStep();
      }
    }
    render();
    if (year % 9 === 0) updateStats();
    requestAnimationFrame(loop);
  }

  // --- Init ---

  resizeCanvas();
  generateTerrain();
  render();
  updateStats();
  requestAnimationFrame(loop);

})();
