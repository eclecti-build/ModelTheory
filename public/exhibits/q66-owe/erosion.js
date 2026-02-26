(function () {
  'use strict';

  const canvas = document.getElementById('terrain');
  const ctx = canvas.getContext('2d');
  const ageEl = document.getElementById('age');
  const waterEl = document.getElementById('water-label');
  const hintEl = document.getElementById('hint');

  let W, H, cols, rows, cellSize;
  let heightmap, water, sediment, hardness;
  let age = 0;
  let totalWater = 0;
  let mouseDown = false;
  let mouseX = 0, mouseY = 0;
  let hintDismissed = false;
  let imageData;

  const EVAPORATION = 0.002;
  const RAIN_RATE = 0.0003;
  const EROSION_RATE = 0.03;
  const DEPOSITION_RATE = 0.02;
  const GRAVITY = 0.15;
  const MIN_SLOPE = 0.001;
  const THERMAL_RATE = 0.0008;
  const THERMAL_THRESHOLD = 0.04;

  function init() {
    resize();
    generateTerrain();
    window.addEventListener('resize', resize);
    canvas.addEventListener('mousedown', onMouseDown);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('mouseleave', onMouseUp);
    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onMouseUp);
    requestAnimationFrame(loop);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.floor(window.innerWidth * dpr);
    H = Math.floor(window.innerHeight * dpr);
    canvas.width = W;
    canvas.height = H;

    cellSize = 2;
    cols = Math.floor(W / cellSize);
    rows = Math.floor(H / cellSize);

    imageData = ctx.createImageData(W, H);
  }

  function generateTerrain() {
    heightmap = new Float32Array(cols * rows);
    water = new Float32Array(cols * rows);
    sediment = new Float32Array(cols * rows);
    hardness = new Float32Array(cols * rows);

    const octaves = 7;
    const persistence = 0.55;
    const lacunarity = 2.1;

    const permutation = new Uint8Array(512);
    for (let i = 0; i < 256; i++) permutation[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = permutation[i];
      permutation[i] = permutation[j];
      permutation[j] = tmp;
    }
    for (let i = 0; i < 256; i++) permutation[i + 256] = permutation[i];

    function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
    function lerp(a, b, t) { return a + t * (b - a); }
    function grad(hash, x, y) {
      const h = hash & 3;
      const u = h < 2 ? x : y;
      const v = h < 2 ? y : x;
      return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
    }

    function perlin(x, y) {
      const xi = Math.floor(x) & 255;
      const yi = Math.floor(y) & 255;
      const xf = x - Math.floor(x);
      const yf = y - Math.floor(y);
      const u = fade(xf);
      const v = fade(yf);
      const aa = permutation[permutation[xi] + yi];
      const ab = permutation[permutation[xi] + yi + 1];
      const ba = permutation[permutation[xi + 1] + yi];
      const bb = permutation[permutation[xi + 1] + yi + 1];
      return lerp(
        lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u),
        lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u),
        v
      );
    }

    function fbm(x, y) {
      let value = 0;
      let amplitude = 1;
      let frequency = 1;
      let maxVal = 0;
      for (let o = 0; o < octaves; o++) {
        value += amplitude * perlin(x * frequency, y * frequency);
        maxVal += amplitude;
        amplitude *= persistence;
        frequency *= lacunarity;
      }
      return value / maxVal;
    }

    // ridge noise for mountain ranges
    function ridgeNoise(x, y) {
      let value = 0;
      let amplitude = 1;
      let frequency = 1;
      let maxVal = 0;
      let prev = 1;
      for (let o = 0; o < 6; o++) {
        let n = Math.abs(perlin(x * frequency, y * frequency));
        n = 1 - n;
        n = n * n;
        n *= prev;
        prev = n;
        value += amplitude * n;
        maxVal += amplitude;
        amplitude *= 0.5;
        frequency *= 2.2;
      }
      return value / maxVal;
    }

    const offsetX = Math.random() * 1000;
    const offsetY = Math.random() * 1000;
    const scale = 0.006;

    let minH = Infinity, maxH = -Infinity;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const nx = (x + offsetX) * scale;
        const ny = (y + offsetY) * scale;

        let h = fbm(nx, ny) * 0.5 + ridgeNoise(nx * 0.7, ny * 0.7) * 0.5;

        // edge falloff
        const dx = (x / cols - 0.5) * 2;
        const dy = (y / rows - 0.5) * 2;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const falloff = 1 - Math.pow(Math.min(dist / 1.2, 1), 2.5);
        h *= falloff;

        const idx = y * cols + x;
        heightmap[idx] = h;

        if (h < minH) minH = h;
        if (h > maxH) maxH = h;
      }
    }

    // normalize
    const range = maxH - minH || 1;
    for (let i = 0; i < heightmap.length; i++) {
      heightmap[i] = (heightmap[i] - minH) / range;
      // hardness varies: higher = harder rock
      hardness[i] = 0.3 + heightmap[i] * 0.7;
    }
  }

  function idx(x, y) {
    return y * cols + x;
  }

  function simulateStep() {
    // ambient rain
    for (let i = 0; i < heightmap.length; i++) {
      water[i] += RAIN_RATE;
    }

    // mouse rain
    if (mouseDown) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cx = Math.floor(mouseX * dpr / cellSize);
      const cy = Math.floor(mouseY * dpr / cellSize);
      const radius = 20;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d <= radius) {
            const strength = 1 - d / radius;
            water[idx(nx, ny)] += 0.05 * strength * strength;
          }
        }
      }
    }

    // water flow and erosion
    const newWater = new Float32Array(cols * rows);
    const newSediment = new Float32Array(cols * rows);

    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const i = idx(x, y);
        const h = heightmap[i] + water[i];
        let w = water[i];
        let s = sediment[i];

        if (w < 0.0001) {
          newWater[i] += w;
          newSediment[i] += s;
          continue;
        }

        // find lowest neighbor
        let lowestH = h;
        let lowestIdx = -1;
        const neighbors = [
          idx(x - 1, y), idx(x + 1, y),
          idx(x, y - 1), idx(x, y + 1)
        ];

        for (let n = 0; n < 4; n++) {
          const ni = neighbors[n];
          const nh = heightmap[ni] + water[ni];
          if (nh < lowestH) {
            lowestH = nh;
            lowestIdx = ni;
          }
        }

        if (lowestIdx === -1 || h - lowestH < MIN_SLOPE) {
          // no flow, deposit sediment
          const deposit = Math.min(s, DEPOSITION_RATE * w);
          heightmap[i] += deposit;
          s -= deposit;
          newWater[i] += w;
          newSediment[i] += s;
          continue;
        }

        const slope = h - lowestH;
        const flow = Math.min(w, slope * GRAVITY);

        // erosion
        const erodeAmount = EROSION_RATE * flow * slope / hardness[i];
        heightmap[i] -= erodeAmount;
        s += erodeAmount;

        // capacity check
        const capacity = flow * slope * 8;
        if (s > capacity) {
          const deposit = (s - capacity) * DEPOSITION_RATE;
          heightmap[i] += deposit;
          s -= deposit;
        }

        // move water and sediment to neighbor
        const sedimentFlow = flow > 0 ? s * (flow / w) : 0;

        newWater[i] += w - flow;
        newSediment[i] += s - sedimentFlow;
        newWater[lowestIdx] += flow;
        newSediment[lowestIdx] += sedimentFlow;
      }
    }

    // evaporation and copy back
    totalWater = 0;
    for (let i = 0; i < heightmap.length; i++) {
      water[i] = Math.max(0, newWater[i] * (1 - EVAPORATION));
      sediment[i] = newSediment[i];
      totalWater += water[i];

      // deposit remaining sediment if water is very low
      if (water[i] < 0.001 && sediment[i] > 0) {
        heightmap[i] += sediment[i] * 0.1;
        sediment[i] *= 0.9;
      }
    }

    // thermal erosion (material slides downhill)
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const i = idx(x, y);
        const h = heightmap[i];

        const neighbors = [
          idx(x - 1, y), idx(x + 1, y),
          idx(x, y - 1), idx(x, y + 1)
        ];

        for (let n = 0; n < 4; n++) {
          const ni = neighbors[n];
          const diff = h - heightmap[ni];
          if (diff > THERMAL_THRESHOLD) {
            const transfer = diff * THERMAL_RATE;
            heightmap[i] -= transfer;
            heightmap[ni] += transfer;
          }
        }
      }
    }

    age++;
  }

  function render() {
    const data = imageData.data;

    // color palette for terrain height
    const palette = [
      [12, 18, 38],     // deep water / low
      [18, 32, 52],     // shallow water
      [28, 48, 42],     // marsh
      [38, 62, 38],     // lowland green
      [58, 78, 48],     // mid green
      [88, 92, 62],     // highland
      [118, 108, 82],   // dry rock
      [138, 128, 102],  // light rock
      [168, 158, 138],  // high stone
      [198, 192, 182],  // snow line
      [228, 225, 220],  // snow
    ];

    function getColor(h) {
      const t = Math.max(0, Math.min(1, h)) * (palette.length - 1);
      const i0 = Math.floor(t);
      const i1 = Math.min(i0 + 1, palette.length - 1);
      const f = t - i0;
      return [
        palette[i0][0] + (palette[i1][0] - palette[i0][0]) * f,
        palette[i0][1] + (palette[i1][1] - palette[i0][1]) * f,
        palette[i0][2] + (palette[i1][2] - palette[i0][2]) * f,
      ];
    }

    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const i = idx(cx, cy);
        const h = heightmap[i];
        const w = water[i];

        let color = getColor(h);

        // contour lines
        const contourInterval = 0.05;
        const contourWidth = 0.003;
        const mod = h % contourInterval;
        if (mod < contourWidth || mod > contourInterval - contourWidth) {
          color = [color[0] * 0.65, color[1] * 0.65, color[2] * 0.65];
        }

        // hillshade (simple gradient-based)
        if (cx > 0 && cx < cols - 1 && cy > 0 && cy < rows - 1) {
          const dhdx = heightmap[idx(cx + 1, cy)] - heightmap[idx(cx - 1, cy)];
          const dhdy = heightmap[idx(cx, cy + 1)] - heightmap[idx(cx, cy - 1)];
          const shade = 0.5 + dhdx * 3 - dhdy * 2;
          const s = Math.max(0.3, Math.min(1.4, shade));
          color = [color[0] * s, color[1] * s, color[2] * s];
        }

        // water overlay
        if (w > 0.01) {
          const waterDepth = Math.min(w * 8, 1);
          const wr = 20 + waterDepth * 10;
          const wg = 40 + waterDepth * 30;
          const wb = 80 + waterDepth * 60;
          color = [
            color[0] * (1 - waterDepth * 0.7) + wr * waterDepth * 0.7,
            color[1] * (1 - waterDepth * 0.7) + wg * waterDepth * 0.7,
            color[2] * (1 - waterDepth * 0.7) + wb * waterDepth * 0.7,
          ];
        }

        // fill cellSize x cellSize block
        const px = cx * cellSize;
        const py = cy * cellSize;
        for (let dy = 0; dy < cellSize && py + dy < H; dy++) {
          for (let dx = 0; dx < cellSize && px + dx < W; dx++) {
            const pi = ((py + dy) * W + (px + dx)) * 4;
            data[pi] = Math.min(255, Math.max(0, color[0] | 0));
            data[pi + 1] = Math.min(255, Math.max(0, color[1] | 0));
            data[pi + 2] = Math.min(255, Math.max(0, color[2] | 0));
            data[pi + 3] = 255;
          }
        }
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }

  function updateUI() {
    if (age % 10 === 0) {
      const years = age < 1000 ? age : (age / 1000).toFixed(1) + 'k';
      ageEl.textContent = 'Age: ' + years;
      waterEl.textContent = 'Water: ' + (totalWater | 0);
    }
  }

  let lastTime = 0;
  const stepsPerFrame = 3;

  function loop(time) {
    if (time - lastTime > 16) {
      for (let s = 0; s < stepsPerFrame; s++) {
        simulateStep();
      }
      render();
      updateUI();
      lastTime = time;
    }
    requestAnimationFrame(loop);
  }

  function onMouseDown(e) {
    mouseDown = true;
    mouseX = e.clientX;
    mouseY = e.clientY;
    if (!hintDismissed) {
      hintDismissed = true;
      hintEl.classList.add('hidden');
    }
  }

  function onMouseMove(e) {
    mouseX = e.clientX;
    mouseY = e.clientY;
  }

  function onMouseUp() {
    mouseDown = false;
  }

  function onTouchStart(e) {
    e.preventDefault();
    mouseDown = true;
    mouseX = e.touches[0].clientX;
    mouseY = e.touches[0].clientY;
    if (!hintDismissed) {
      hintDismissed = true;
      hintEl.classList.add('hidden');
    }
  }

  function onTouchMove(e) {
    e.preventDefault();
    mouseX = e.touches[0].clientX;
    mouseY = e.touches[0].clientY;
  }

  init();
})();
