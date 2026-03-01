(function () {
  'use strict';

  const canvas = document.getElementById('terrain');
  const ctx = canvas.getContext('2d');
  const statsEl = document.getElementById('stats');
  const modeLabel = document.getElementById('mode-label');

  // Simulation grid size
  const W = 512;
  const H = 512;

  // Display scaling
  let scale = 1;
  function resize() {
    const wrap = document.getElementById('wrap');
    const maxW = wrap.clientWidth;
    const maxH = wrap.clientHeight;
    scale = Math.max(1, Math.min(Math.floor(maxW / W), Math.floor(maxH / H)));
    canvas.width = W * scale;
    canvas.height = H * scale;
    ctx.imageSmoothingEnabled = false;
  }
  resize();
  window.addEventListener('resize', resize);

  // Terrain data
  const height = new Float32Array(W * H);
  const sediment = new Float32Array(W * H);
  const water = new Float32Array(W * H);
  const erosionDepth = new Float32Array(W * H);

  // Render buffer
  const offscreen = document.createElement('canvas');
  offscreen.width = W;
  offscreen.height = H;
  const offCtx = offscreen.getContext('2d');
  const imgData = offCtx.createImageData(W, H);
  const pixels = imgData.data;

  // View modes
  const MODES = ['elevation', 'erosion', 'water', 'sediment'];
  let modeIndex = 0;

  // Simple seeded PRNG for reproducibility
  let seed = (Math.random() * 2147483647) | 0;
  function rand() {
    seed = (seed * 16807 + 0) % 2147483647;
    return (seed - 1) / 2147483646;
  }

  // Perlin-like noise via value noise with interpolation
  const NOISE_SIZE = 64;
  const noiseTable = new Float32Array(NOISE_SIZE * NOISE_SIZE);
  for (let i = 0; i < noiseTable.length; i++) noiseTable[i] = rand();

  function noiseAt(x, y) {
    const xi = ((x % NOISE_SIZE) + NOISE_SIZE) % NOISE_SIZE;
    const yi = ((y % NOISE_SIZE) + NOISE_SIZE) % NOISE_SIZE;
    const x0 = xi | 0, y0 = yi | 0;
    const x1 = (x0 + 1) % NOISE_SIZE, y1 = (y0 + 1) % NOISE_SIZE;
    const fx = xi - x0, fy = yi - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const n00 = noiseTable[y0 * NOISE_SIZE + x0];
    const n10 = noiseTable[y0 * NOISE_SIZE + x1];
    const n01 = noiseTable[y1 * NOISE_SIZE + x0];
    const n11 = noiseTable[y1 * NOISE_SIZE + x1];
    return n00 * (1 - sx) * (1 - sy) + n10 * sx * (1 - sy) +
           n01 * (1 - sx) * sy + n11 * sx * sy;
  }

  function fbm(x, y, octaves) {
    let val = 0, amp = 1, freq = 1, max = 0;
    for (let i = 0; i < octaves; i++) {
      val += noiseAt(x * freq, y * freq) * amp;
      max += amp;
      amp *= 0.5;
      freq *= 2.0;
    }
    return val / max;
  }

  // Generate initial terrain
  function generateTerrain() {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const nx = x / W, ny = y / H;

        // Multi-octave noise for interesting terrain
        let h = fbm(nx * 8, ny * 8, 6);

        // Add a broad ridge system
        const ridge = 1.0 - Math.abs(fbm(nx * 3 + 100, ny * 3 + 100, 4) - 0.5) * 2.0;
        h = h * 0.6 + ridge * ridge * 0.4;

        // Gentle falloff toward edges to form a basin
        const dx = (nx - 0.5) * 2, dy = (ny - 0.5) * 2;
        const edgeDist = 1.0 - Math.sqrt(dx * dx + dy * dy) * 0.7;
        h *= Math.max(0, edgeDist);

        height[i] = h;
        sediment[i] = 0;
        water[i] = 0;
        erosionDepth[i] = 0;
      }
    }
  }

  // Hydraulic erosion parameters
  const RAIN_RATE = 0.001;
  const EVAPORATION = 0.005;
  const SOLUBILITY = 0.005;
  const DEPOSIT_RATE = 0.02;
  const MIN_SLOPE = 0.0001;
  const FLOW_SPEED = 0.35;

  // Temp buffers for water flow
  const waterDelta = new Float32Array(W * H);
  const sedDelta = new Float32Array(W * H);

  function simulateStep() {
    // 1. Rain - add water
    for (let i = 0; i < W * H; i++) {
      water[i] += RAIN_RATE;
    }

    // 2. Water flow and erosion
    waterDelta.fill(0);
    sedDelta.fill(0);

    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        const totalH = height[i] + water[i];

        // Find lowest neighbor
        let lowestH = totalH;
        let lowestIdx = -1;
        const neighbors = [
          i - 1, i + 1, i - W, i + W,
          i - W - 1, i - W + 1, i + W - 1, i + W + 1
        ];
        for (let n = 0; n < neighbors.length; n++) {
          const ni = neighbors[n];
          const nh = height[ni] + water[ni];
          if (nh < lowestH) {
            lowestH = nh;
            lowestIdx = ni;
          }
        }

        if (lowestIdx === -1) continue;

        const diff = totalH - lowestH;
        if (diff < MIN_SLOPE) continue;

        // Flow amount proportional to height difference
        const flow = Math.min(water[i], diff * FLOW_SPEED);

        waterDelta[i] -= flow;
        waterDelta[lowestIdx] += flow;

        // Erosion: water picks up sediment proportional to slope and flow
        const erodeAmt = diff * flow * SOLUBILITY;
        const actualErode = Math.min(erodeAmt, height[i] * 0.1);

        if (actualErode > 0) {
          sedDelta[i] += actualErode;
          height[i] -= actualErode;
          erosionDepth[i] += actualErode;
        }

        // Move sediment with water
        const sedFlow = sediment[i] * (flow / Math.max(water[i], 0.001));
        sedDelta[i] -= sedFlow;
        sedDelta[lowestIdx] += sedFlow;
      }
    }

    // Apply deltas
    for (let i = 0; i < W * H; i++) {
      water[i] = Math.max(0, water[i] + waterDelta[i]);
      sediment[i] = Math.max(0, sediment[i] + sedDelta[i]);
    }

    // 3. Deposit sediment and evaporate
    for (let i = 0; i < W * H; i++) {
      // Deposit
      const deposit = sediment[i] * DEPOSIT_RATE;
      sediment[i] -= deposit;
      height[i] += deposit;

      // Evaporation
      water[i] = Math.max(0, water[i] - EVAPORATION);

      // When water evaporates, leftover sediment deposits
      if (water[i] < 0.001 && sediment[i] > 0) {
        height[i] += sediment[i] * 0.5;
        sediment[i] *= 0.5;
      }
    }
  }

  // Color palettes
  function elevationColor(h, erosion) {
    // Deep water to snow peaks with erosion tint
    h = Math.max(0, Math.min(1, h));
    let r, g, b;
    if (h < 0.15) {
      // Deep water
      r = 20 + h * 100;
      g = 30 + h * 120;
      b = 60 + h * 200;
    } else if (h < 0.3) {
      // Shallow water / shore
      const t = (h - 0.15) / 0.15;
      r = 35 + t * 100;
      g = 48 + t * 100;
      b = 90 + t * 50;
    } else if (h < 0.5) {
      // Lowlands
      const t = (h - 0.3) / 0.2;
      r = 135 - t * 40;
      g = 148 - t * 20;
      b = 140 - t * 70;
    } else if (h < 0.7) {
      // Highlands
      const t = (h - 0.5) / 0.2;
      r = 95 + t * 60;
      g = 128 - t * 30;
      b = 70 + t * 30;
    } else if (h < 0.85) {
      // Rocky peaks
      const t = (h - 0.7) / 0.15;
      r = 155 + t * 50;
      g = 98 + t * 60;
      b = 100 + t * 50;
    } else {
      // Snow caps
      const t = (h - 0.85) / 0.15;
      r = 205 + t * 50;
      g = 158 + t * 90;
      b = 150 + t * 100;
    }

    // Subtle erosion channel darkening
    const eFactor = Math.min(1, erosion * 8);
    r = r * (1 - eFactor * 0.3);
    g = g * (1 - eFactor * 0.2);
    b = b * (1 - eFactor * 0.1);

    return [r | 0, g | 0, b | 0];
  }

  function erosionColor(depth) {
    // Black to amber for erosion depth
    const d = Math.min(1, depth * 15);
    const r = d * 220;
    const g = d * 140;
    const b = d * 40;
    return [r | 0, g | 0, b | 0];
  }

  function waterColor(w, h) {
    const baseH = Math.max(0, Math.min(1, h));
    const wt = Math.min(1, w * 20);
    const r = (1 - wt) * (baseH * 60 + 10) + wt * 30;
    const g = (1 - wt) * (baseH * 60 + 10) + wt * 80;
    const b = (1 - wt) * (baseH * 60 + 15) + wt * 200;
    return [r | 0, g | 0, b | 0];
  }

  function sedimentColor(s, h) {
    const baseH = Math.max(0, Math.min(1, h));
    const st = Math.min(1, s * 30);
    const r = (1 - st) * (baseH * 50 + 15) + st * 200;
    const g = (1 - st) * (baseH * 50 + 15) + st * 160;
    const b = (1 - st) * (baseH * 50 + 20) + st * 60;
    return [r | 0, g | 0, b | 0];
  }

  function render() {
    const mode = MODES[modeIndex];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const pi = i * 4;
        let r, g, b;

        if (mode === 'elevation') {
          [r, g, b] = elevationColor(height[i], erosionDepth[i]);
        } else if (mode === 'erosion') {
          [r, g, b] = erosionColor(erosionDepth[i]);
        } else if (mode === 'water') {
          [r, g, b] = waterColor(water[i], height[i]);
        } else {
          [r, g, b] = sedimentColor(sediment[i], height[i]);
        }

        pixels[pi] = Math.max(0, Math.min(255, r));
        pixels[pi + 1] = Math.max(0, Math.min(255, g));
        pixels[pi + 2] = Math.max(0, Math.min(255, b));
        pixels[pi + 3] = 255;
      }
    }
    offCtx.putImageData(imgData, 0, 0);
    ctx.drawImage(offscreen, 0, 0, canvas.width, canvas.height);
  }

  // Click to add rain burst
  canvas.addEventListener('mousedown', function (e) {
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width * W) | 0;
    const cy = ((e.clientY - rect.top) / rect.height * H) | 0;
    const radius = 30;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const px = cx + dx, py = cy + dy;
        if (px < 0 || px >= W || py < 0 || py >= H) continue;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > radius) continue;
        const strength = (1 - dist / radius) * 0.15;
        water[py * W + px] += strength;
      }
    }
  });

  // Touch support
  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    const touch = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    const cx = ((touch.clientX - rect.left) / rect.width * W) | 0;
    const cy = ((touch.clientY - rect.top) / rect.height * H) | 0;
    const radius = 30;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const px = cx + dx, py = cy + dy;
        if (px < 0 || px >= W || py < 0 || py >= H) continue;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > radius) continue;
        const strength = (1 - dist / radius) * 0.15;
        water[py * W + px] += strength;
      }
    }
  }, { passive: false });

  // Cycle view mode with scroll or keyboard
  window.addEventListener('wheel', function (e) {
    e.preventDefault();
    if (e.deltaY > 0) {
      modeIndex = (modeIndex + 1) % MODES.length;
    } else {
      modeIndex = (modeIndex - 1 + MODES.length) % MODES.length;
    }
    modeLabel.textContent = MODES[modeIndex];
  }, { passive: false });

  window.addEventListener('keydown', function (e) {
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      modeIndex = (modeIndex + 1) % MODES.length;
      modeLabel.textContent = MODES[modeIndex];
    }
    if (e.key === 'r' || e.key === 'R') {
      generateTerrain();
      totalSteps = 0;
    }
  });

  // Main loop
  let totalSteps = 0;
  let lastTime = performance.now();
  const STEPS_PER_FRAME = 2;

  function loop(now) {
    const dt = now - lastTime;
    lastTime = now;

    for (let s = 0; s < STEPS_PER_FRAME; s++) {
      simulateStep();
      totalSteps++;
    }

    render();

    // Stats
    let totalWater = 0, totalSediment = 0, totalErosion = 0;
    for (let i = 0; i < W * H; i++) {
      totalWater += water[i];
      totalSediment += sediment[i];
      totalErosion += erosionDepth[i];
    }
    const fps = dt > 0 ? (1000 / dt) | 0 : 0;
    statsEl.textContent =
      'steps: ' + totalSteps +
      '  |  fps: ' + fps +
      '  |  water: ' + totalWater.toFixed(1) +
      '  |  eroded: ' + totalErosion.toFixed(2);

    requestAnimationFrame(loop);
  }

  generateTerrain();
  requestAnimationFrame(loop);

})();
