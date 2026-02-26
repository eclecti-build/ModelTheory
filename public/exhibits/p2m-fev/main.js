(function () {
  'use strict';

  // --- Configuration ---
  const SIM_SCALE = 2;       // pixels per simulation cell
  const RAIN_RATE = 0.12;    // probability of rain per cell per frame
  const EVAP_RATE = 0.005;   // water evaporation per frame
  const DEPOSIT_RATE = 0.15; // sediment deposit rate
  const ERODE_RATE = 0.3;    // erosion rate
  const GRAVITY = 4.0;       // flow strength
  const BRUSH_RADIUS = 14;   // terrain brush radius in sim cells
  const BRUSH_STRENGTH = 0.6;
  const RAIN_CLUSTER_SIZE = 40;
  const SOURCE_RATE = 0.8;

  // --- State ---
  const terrainCanvas = document.getElementById('terrain');
  const waterCanvas = document.getElementById('water');
  const tCtx = terrainCanvas.getContext('2d');
  const wCtx = waterCanvas.getContext('2d');

  let W, H, cols, rows;
  let terrain, water, sediment, flux;
  let sources = [];
  let tool = 'raise'; // 'raise' | 'lower' | 'source'
  let mouseDown = false;
  let mouseX = 0, mouseY = 0;
  let cycles = 0;
  let tImageData, wImageData;

  // --- Color palettes ---
  // Terrain: deep ocean blue -> earth brown -> sand -> snow white
  function terrainColor(h) {
    h = Math.max(0, Math.min(1, h));
    const stops = [
      { t: 0.0,  r: 12,  g: 14,  b: 28  },
      { t: 0.15, r: 22,  g: 26,  b: 48  },
      { t: 0.3,  r: 38,  g: 42,  b: 58  },
      { t: 0.45, r: 62,  g: 58,  b: 52  },
      { t: 0.6,  r: 98,  g: 82,  b: 58  },
      { t: 0.75, r: 142, g: 118, b: 78  },
      { t: 0.9,  r: 188, g: 172, b: 138 },
      { t: 1.0,  r: 220, g: 215, b: 200 },
    ];

    let lo = stops[0], hi = stops[stops.length - 1];
    for (let i = 0; i < stops.length - 1; i++) {
      if (h >= stops[i].t && h <= stops[i + 1].t) {
        lo = stops[i];
        hi = stops[i + 1];
        break;
      }
    }
    const f = (hi.t === lo.t) ? 0 : (h - lo.t) / (hi.t - lo.t);
    return {
      r: lo.r + (hi.r - lo.r) * f,
      g: lo.g + (hi.g - lo.g) * f,
      b: lo.b + (hi.b - lo.b) * f,
    };
  }

  // Water: transparent -> luminous blue-white
  function waterColor(depth, vel) {
    const d = Math.min(1, depth * 3);
    const v = Math.min(1, vel * 8);
    const brightness = 0.5 + v * 0.5;
    return {
      r: Math.floor(60 + 120 * brightness * d),
      g: Math.floor(130 + 100 * brightness * d),
      b: Math.floor(200 + 55 * brightness * d),
      a: Math.floor(Math.min(255, d * 220)),
    };
  }

  // --- Initialization ---
  function init() {
    W = window.innerWidth;
    H = window.innerHeight;
    terrainCanvas.width = W;
    terrainCanvas.height = H;
    waterCanvas.width = W;
    waterCanvas.height = H;

    cols = Math.ceil(W / SIM_SCALE);
    rows = Math.ceil(H / SIM_SCALE);

    terrain = new Float32Array(cols * rows);
    water = new Float32Array(cols * rows);
    sediment = new Float32Array(cols * rows);
    flux = new Float32Array(cols * rows * 4); // left, right, up, down

    sources = [];
    cycles = 0;

    generateTerrain();

    tImageData = tCtx.createImageData(W, H);
    wImageData = wCtx.createImageData(W, H);
  }

  function generateTerrain() {
    // Multi-octave value noise for initial terrain
    const octaves = 5;
    const persistence = 0.55;
    const lacunarity = 2.0;
    const baseFreq = 3.0;

    // Simple hash-based noise (no dependencies)
    const perm = new Uint8Array(512);
    for (let i = 0; i < 256; i++) perm[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(seededRandom() * (i + 1));
      const tmp = perm[i]; perm[i] = perm[j]; perm[j] = tmp;
    }
    for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];

    function grad(hash, x, y) {
      const h = hash & 3;
      const u = h < 2 ? x : -x;
      const v = h === 0 || h === 3 ? y : -y;
      return u + v;
    }

    function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
    function lerp(a, b, t) { return a + t * (b - a); }

    function noise2d(x, y) {
      const xi = Math.floor(x) & 255;
      const yi = Math.floor(y) & 255;
      const xf = x - Math.floor(x);
      const yf = y - Math.floor(y);
      const u = fade(xf);
      const v = fade(yf);

      const aa = perm[perm[xi] + yi];
      const ab = perm[perm[xi] + yi + 1];
      const ba = perm[perm[xi + 1] + yi];
      const bb = perm[perm[xi + 1] + yi + 1];

      return lerp(
        lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u),
        lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u),
        v
      );
    }

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        let val = 0;
        let amp = 1;
        let freq = baseFreq;
        let maxAmp = 0;

        for (let o = 0; o < octaves; o++) {
          val += amp * noise2d(x / cols * freq, y / rows * freq);
          maxAmp += amp;
          amp *= persistence;
          freq *= lacunarity;
        }

        val = (val / maxAmp + 1) * 0.5; // normalize to 0-1

        // Gentle bowl shape so water pools toward center-ish areas
        const cx = (x / cols - 0.5) * 2;
        const cy = (y / rows - 0.5) * 2;
        const dist = Math.sqrt(cx * cx + cy * cy);
        const bowl = 0.15 * dist * dist;

        // Ridge lines
        const ridge = Math.abs(noise2d(x / cols * 6 + 100, y / rows * 6 + 100));

        terrain[y * cols + x] = Math.max(0, Math.min(1, val * 0.7 + ridge * 0.15 + bowl));
      }
    }

    // Add a few initial water sources near peaks
    addSource(Math.floor(cols * 0.2), Math.floor(rows * 0.15));
    addSource(Math.floor(cols * 0.75), Math.floor(rows * 0.25));
    addSource(Math.floor(cols * 0.5), Math.floor(rows * 0.5));
  }

  let seed = Date.now() % 100000;
  function seededRandom() {
    seed = (seed * 16807 + 0) % 2147483647;
    return (seed - 1) / 2147483646;
  }

  function addSource(sx, sy) {
    sx = Math.max(2, Math.min(cols - 3, sx));
    sy = Math.max(2, Math.min(rows - 3, sy));
    sources.push({ x: sx, y: sy });
  }

  // --- Simulation ---
  function simulate() {
    const n = cols * rows;

    // Rain: sparse random rainfall in small clusters
    for (let i = 0; i < 3; i++) {
      const cx = Math.floor(Math.random() * cols);
      const cy = Math.floor(Math.random() * rows);
      const r = RAIN_CLUSTER_SIZE;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r * r) continue;
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
          if (Math.random() < RAIN_RATE) {
            water[ny * cols + nx] += 0.01;
          }
        }
      }
    }

    // Water sources
    for (const s of sources) {
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          if (dx * dx + dy * dy > 9) continue;
          const nx = s.x + dx;
          const ny = s.y + dy;
          if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
            if (Math.random() < SOURCE_RATE) {
              water[ny * cols + nx] += 0.05;
            }
          }
        }
      }
    }

    // Compute flux (pipe model)
    const dt = 0.25;
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const idx = y * cols + x;
        const h = terrain[idx] + water[idx];
        const fi = idx * 4;

        // Flux to neighbors based on height difference
        const hL = terrain[idx - 1] + water[idx - 1];
        const hR = terrain[idx + 1] + water[idx + 1];
        const hU = terrain[idx - cols] + water[idx - cols];
        const hD = terrain[idx + cols] + water[idx + cols];

        flux[fi]     = Math.max(0, flux[fi]     + dt * GRAVITY * (h - hL));
        flux[fi + 1] = Math.max(0, flux[fi + 1] + dt * GRAVITY * (h - hR));
        flux[fi + 2] = Math.max(0, flux[fi + 2] + dt * GRAVITY * (h - hU));
        flux[fi + 3] = Math.max(0, flux[fi + 3] + dt * GRAVITY * (h - hD));

        // Scale flux if total outflow exceeds available water
        const totalOut = flux[fi] + flux[fi + 1] + flux[fi + 2] + flux[fi + 3];
        if (totalOut > 0) {
          const scale = Math.min(1, water[idx] / (totalOut * dt + 0.0001));
          flux[fi]     *= scale;
          flux[fi + 1] *= scale;
          flux[fi + 2] *= scale;
          flux[fi + 3] *= scale;
        }
      }
    }

    // Apply flux to update water levels
    const newWater = new Float32Array(n);
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const idx = y * cols + x;
        const fi = idx * 4;

        // Inflow from neighbors
        const inL = flux[(idx + 1) * 4];       // neighbor to the right's left-flux
        const inR = flux[(idx - 1) * 4 + 1];   // neighbor to the left's right-flux
        const inU = flux[(idx + cols) * 4 + 2]; // neighbor below's up-flux
        const inD = flux[(idx - cols) * 4 + 3]; // neighbor above's down-flux

        const outflow = flux[fi] + flux[fi + 1] + flux[fi + 2] + flux[fi + 3];
        const inflow = inL + inR + inU + inD;

        newWater[idx] = Math.max(0, water[idx] + dt * (inflow - outflow));
      }
    }

    // Compute velocity for erosion and rendering
    const velX = new Float32Array(n);
    const velY = new Float32Array(n);
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const idx = y * cols + x;
        const fi = idx * 4;
        const avgWater = (water[idx] + newWater[idx]) * 0.5 + 0.0001;
        // Left/right flux difference gives x velocity
        const inL = flux[(idx + 1) * 4];
        const inR = flux[(idx - 1) * 4 + 1];
        velX[idx] = (inL - flux[fi] + flux[fi + 1] - inR) / (2 * avgWater);
        // Up/down flux difference gives y velocity
        const inU = flux[(idx + cols) * 4 + 2];
        const inD = flux[(idx - cols) * 4 + 3];
        velY[idx] = (inU - flux[fi + 2] + flux[fi + 3] - inD) / (2 * avgWater);
      }
    }

    // Erosion and deposition
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const idx = y * cols + x;
        const vel = Math.sqrt(velX[idx] * velX[idx] + velY[idx] * velY[idx]);

        // Compute local tilt (terrain slope)
        const dhdx = (terrain[idx + 1] - terrain[idx - 1]) * 0.5;
        const dhdy = (terrain[idx + cols] - terrain[idx - cols]) * 0.5;
        const slope = Math.sqrt(dhdx * dhdx + dhdy * dhdy);

        // Carrying capacity
        const capacity = Math.max(0.001, (slope + 0.01) * vel * newWater[idx] * 10);

        if (sediment[idx] < capacity) {
          // Erode
          const amount = Math.min(ERODE_RATE * (capacity - sediment[idx]), terrain[idx] * 0.1);
          terrain[idx] -= amount;
          sediment[idx] += amount;
        } else {
          // Deposit
          const amount = DEPOSIT_RATE * (sediment[idx] - capacity);
          terrain[idx] += amount;
          sediment[idx] -= amount;
        }
      }
    }

    // Move sediment with water (advection)
    const newSediment = new Float32Array(n);
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const idx = y * cols + x;
        // Semi-Lagrangian advection
        const sx = x - velX[idx] * dt;
        const sy = y - velY[idx] * dt;
        const sx0 = Math.max(0, Math.min(cols - 2, Math.floor(sx)));
        const sy0 = Math.max(0, Math.min(rows - 2, Math.floor(sy)));
        const fx = sx - sx0;
        const fy = sy - sy0;
        newSediment[idx] =
          sediment[sy0 * cols + sx0] * (1 - fx) * (1 - fy) +
          sediment[sy0 * cols + sx0 + 1] * fx * (1 - fy) +
          sediment[(sy0 + 1) * cols + sx0] * (1 - fx) * fy +
          sediment[(sy0 + 1) * cols + sx0 + 1] * fx * fy;
      }
    }

    // Evaporation
    for (let i = 0; i < n; i++) {
      newWater[i] = Math.max(0, newWater[i] - EVAP_RATE);
      if (newWater[i] < 0.001) {
        newWater[i] = 0;
        // Deposit remaining sediment
        terrain[i] += newSediment[i] * 0.5;
        newSediment[i] *= 0.5;
      }
    }

    // Boundary: drain edges
    for (let x = 0; x < cols; x++) {
      newWater[x] = 0;
      newWater[(rows - 1) * cols + x] = 0;
    }
    for (let y = 0; y < rows; y++) {
      newWater[y * cols] = 0;
      newWater[y * cols + cols - 1] = 0;
    }

    // Write back
    water.set(newWater);
    sediment.set(newSediment);

    // Dampen flux slightly for stability
    for (let i = 0; i < flux.length; i++) {
      flux[i] *= 0.98;
    }

    cycles++;
    return { velX, velY };
  }

  // --- Rendering ---
  function renderTerrain() {
    const data = tImageData.data;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x;
        const h = terrain[idx];
        const c = terrainColor(h);

        // Fill SIM_SCALE x SIM_SCALE block
        for (let py = 0; py < SIM_SCALE && y * SIM_SCALE + py < H; py++) {
          for (let px = 0; px < SIM_SCALE && x * SIM_SCALE + px < W; px++) {
            const pi = ((y * SIM_SCALE + py) * W + x * SIM_SCALE + px) * 4;
            data[pi]     = c.r;
            data[pi + 1] = c.g;
            data[pi + 2] = c.b;
            data[pi + 3] = 255;
          }
        }
      }
    }
    tCtx.putImageData(tImageData, 0, 0);
  }

  function renderWater(velX, velY) {
    const data = wImageData.data;
    // Clear
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 0;
    }

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x;
        const w = water[idx];
        if (w < 0.002) continue;

        const vx = velX ? velX[idx] : 0;
        const vy = velY ? velY[idx] : 0;
        const vel = Math.sqrt(vx * vx + vy * vy);
        const c = waterColor(w, vel);

        // Sediment tints the water brownish
        const sed = Math.min(1, sediment[idx] * 5);
        const sr = c.r + (140 - c.r) * sed * 0.4;
        const sg = c.g + (100 - c.g) * sed * 0.4;
        const sb = c.b + (60 - c.b) * sed * 0.4;

        for (let py = 0; py < SIM_SCALE && y * SIM_SCALE + py < H; py++) {
          for (let px = 0; px < SIM_SCALE && x * SIM_SCALE + px < W; px++) {
            const pi = ((y * SIM_SCALE + py) * W + x * SIM_SCALE + px) * 4;
            data[pi]     = sr;
            data[pi + 1] = sg;
            data[pi + 2] = sb;
            data[pi + 3] = c.a;
          }
        }
      }
    }

    // Render source indicators
    for (const s of sources) {
      const px = s.x * SIM_SCALE + SIM_SCALE / 2;
      const py = s.y * SIM_SCALE + SIM_SCALE / 2;
      const r = 4;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r * r) continue;
          const ix = Math.floor(px + dx);
          const iy = Math.floor(py + dy);
          if (ix < 0 || ix >= W || iy < 0 || iy >= H) continue;
          const pi = (iy * W + ix) * 4;
          const brightness = 1 - Math.sqrt(dx * dx + dy * dy) / r;
          data[pi]     = Math.min(255, data[pi] + 100 * brightness);
          data[pi + 1] = Math.min(255, data[pi + 1] + 180 * brightness);
          data[pi + 2] = Math.min(255, data[pi + 2] + 255 * brightness);
          data[pi + 3] = Math.max(data[pi + 3], Math.floor(200 * brightness));
        }
      }
    }

    wCtx.putImageData(wImageData, 0, 0);
  }

  // --- Interaction ---
  function applyBrush(px, py) {
    const sx = Math.floor(px / SIM_SCALE);
    const sy = Math.floor(py / SIM_SCALE);

    if (tool === 'source') {
      addSource(sx, sy);
      return;
    }

    const sign = tool === 'raise' ? 1 : -1;
    for (let dy = -BRUSH_RADIUS; dy <= BRUSH_RADIUS; dy++) {
      for (let dx = -BRUSH_RADIUS; dx <= BRUSH_RADIUS; dx++) {
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > BRUSH_RADIUS) continue;
        const nx = sx + dx;
        const ny = sy + dy;
        if (nx < 1 || nx >= cols - 1 || ny < 1 || ny >= rows - 1) continue;
        const falloff = 1 - dist / BRUSH_RADIUS;
        const strength = BRUSH_STRENGTH * falloff * falloff;
        const idx = ny * cols + nx;
        terrain[idx] = Math.max(0, Math.min(1, terrain[idx] + sign * strength * 0.02));
      }
    }
  }

  terrainCanvas.addEventListener('mousedown', (e) => {
    mouseDown = true;
    mouseX = e.clientX;
    mouseY = e.clientY;
    applyBrush(mouseX, mouseY);
  });

  terrainCanvas.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    if (mouseDown) applyBrush(mouseX, mouseY);
  });

  terrainCanvas.addEventListener('mouseup', () => { mouseDown = false; });
  terrainCanvas.addEventListener('mouseleave', () => { mouseDown = false; });

  // Touch support
  terrainCanvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    mouseDown = true;
    const t = e.touches[0];
    mouseX = t.clientX;
    mouseY = t.clientY;
    applyBrush(mouseX, mouseY);
  }, { passive: false });

  terrainCanvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const t = e.touches[0];
    mouseX = t.clientX;
    mouseY = t.clientY;
    if (mouseDown) applyBrush(mouseX, mouseY);
  }, { passive: false });

  terrainCanvas.addEventListener('touchend', () => { mouseDown = false; });

  // Tool buttons
  const btnRaise = document.getElementById('btn-raise');
  const btnLower = document.getElementById('btn-lower');
  const btnSource = document.getElementById('btn-source');
  const btnReset = document.getElementById('btn-reset');

  function setTool(t) {
    tool = t;
    btnRaise.classList.toggle('active', t === 'raise');
    btnLower.classList.toggle('active', t === 'lower');
    btnSource.classList.toggle('active', t === 'source');
  }

  btnRaise.addEventListener('click', () => setTool('raise'));
  btnLower.addEventListener('click', () => setTool('lower'));
  btnSource.addEventListener('click', () => setTool('source'));
  btnReset.addEventListener('click', () => {
    init();
    setTool('raise');
  });

  // --- Main Loop ---
  const ageEl = document.getElementById('age');
  let lastRender = 0;
  const RENDER_INTERVAL = 50; // ms between full terrain redraws

  function loop(timestamp) {
    // Run simulation steps
    const result = simulate();
    simulate();

    // Render terrain less frequently since it changes slowly
    if (timestamp - lastRender > RENDER_INTERVAL) {
      renderTerrain();
      lastRender = timestamp;
    }

    // Water overlay every frame
    renderWater(result.velX, result.velY);

    // Update stats
    if (cycles % 10 === 0) {
      ageEl.textContent = cycles.toLocaleString();
    }

    requestAnimationFrame(loop);
  }

  // --- Start ---
  init();
  window.addEventListener('resize', () => {
    init();
  });
  requestAnimationFrame(loop);

})();
