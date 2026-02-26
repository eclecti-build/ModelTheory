(function () {
  'use strict';

  const canvas = document.getElementById('terrain');
  const ctx = canvas.getContext('2d');
  const epochLabel = document.getElementById('epoch-label');
  const epochName = document.getElementById('epoch-name');
  const btnReset = document.getElementById('btn-reset');
  const btnPause = document.getElementById('btn-pause');

  // Simulation grid (lower resolution than display for performance)
  const GRID_SCALE = 2;
  let cols, rows;
  let heightMap, waterMap, sedimentMap, hardnessMap;
  let particles = [];
  let cachedImageData = null;

  // Time tracking
  let geologicalAge = 0; // in millions of years
  const AGE_PER_FRAME = 0.8;
  const CYCLE_LENGTH = 4500; // Ma before full reset
  let paused = false;
  let frameCount = 0;

  // Tectonic state
  let tectonicPhase = 0;
  let upliftCenterX = 0.5;
  let upliftCenterY = 0.5;
  let upliftIntensity = 0;
  let nextTectonicEvent = 200;

  const EPOCHS = [
    { start: 0, name: 'Hadean', color: [140, 40, 20] },
    { start: 500, name: 'Archean', color: [100, 70, 40] },
    { start: 1000, name: 'Proterozoic', color: [70, 90, 60] },
    { start: 1500, name: 'Cambrian', color: [60, 100, 80] },
    { start: 2000, name: 'Devonian', color: [80, 110, 70] },
    { start: 2500, name: 'Carboniferous', color: [50, 80, 50] },
    { start: 3000, name: 'Permian', color: [120, 80, 50] },
    { start: 3500, name: 'Jurassic', color: [70, 100, 70] },
    { start: 4000, name: 'Cretaceous', color: [90, 120, 80] },
    { start: 4200, name: 'Cenozoic', color: [100, 130, 100] },
  ];

  function getCurrentEpoch() {
    let epoch = EPOCHS[0];
    for (let i = EPOCHS.length - 1; i >= 0; i--) {
      if (geologicalAge >= EPOCHS[i].start) {
        epoch = EPOCHS[i];
        break;
      }
    }
    return epoch;
  }

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    cols = Math.floor(canvas.width / GRID_SCALE);
    rows = Math.floor(canvas.height / GRID_SCALE);
    cachedImageData = ctx.createImageData(canvas.width, canvas.height);
    initTerrain();
  }

  function noise2d(x, y, seed) {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 43758.5453) * 43758.5453;
    return n - Math.floor(n);
  }

  function fbm(x, y, octaves, seed) {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxAmp = 0;
    for (let i = 0; i < octaves; i++) {
      value += amplitude * smoothNoise(x * frequency, y * frequency, seed + i * 17.3);
      maxAmp += amplitude;
      amplitude *= 0.5;
      frequency *= 2.0;
    }
    return value / maxAmp;
  }

  function smoothNoise(x, y, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);

    const n00 = noise2d(ix, iy, seed);
    const n10 = noise2d(ix + 1, iy, seed);
    const n01 = noise2d(ix, iy + 1, seed);
    const n11 = noise2d(ix + 1, iy + 1, seed);

    const nx0 = n00 * (1 - sx) + n10 * sx;
    const nx1 = n01 * (1 - sx) + n11 * sx;
    return nx0 * (1 - sy) + nx1 * sy;
  }

  function initTerrain() {
    const seed = Math.random() * 1000;
    heightMap = new Float32Array(cols * rows);
    waterMap = new Float32Array(cols * rows);
    sedimentMap = new Float32Array(cols * rows);
    hardnessMap = new Float32Array(cols * rows);

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x;
        const nx = x / cols;
        const ny = y / rows;

        // Multi-octave terrain generation
        let h = fbm(nx * 6, ny * 6, 6, seed);

        // Add some ridge-like features
        const ridge = Math.abs(fbm(nx * 4, ny * 4, 4, seed + 100) - 0.5) * 2;
        h = h * 0.7 + ridge * 0.3;

        // Edge falloff for an island-like appearance
        const dx = (nx - 0.5) * 2;
        const dy = (ny - 0.5) * 2;
        const edgeDist = 1 - Math.sqrt(dx * dx + dy * dy);
        const falloff = Math.max(0, edgeDist * 1.5);
        h *= falloff;

        heightMap[idx] = h;
        hardnessMap[idx] = 0.3 + fbm(nx * 8, ny * 8, 3, seed + 200) * 0.7;
        waterMap[idx] = 0;
        sedimentMap[idx] = 0;
      }
    }

    particles = [];
    geologicalAge = 0;
    tectonicPhase = 0;
    upliftIntensity = 0;
    nextTectonicEvent = 150 + Math.random() * 300;
  }

  function idx(x, y) {
    return y * cols + x;
  }

  function getHeight(x, y) {
    if (x < 0 || x >= cols || y < 0 || y >= rows) return 0;
    return heightMap[idx(x, y)] + waterMap[idx(x, y)];
  }

  // Hydraulic erosion via raindrop particles
  function spawnRaindrops(count) {
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * (cols - 2) + 1,
        y: Math.random() * (rows - 2) + 1,
        dx: 0,
        dy: 0,
        sediment: 0,
        water: 1,
        life: 60 + Math.random() * 40,
      });
    }
  }

  function simulateDroplet(p) {
    const inertia = 0.3;
    const capacity = 8;
    const deposition = 0.02;
    const erosion = 0.01;
    const evaporation = 0.01;
    const gravity = 4;
    const minSlope = 0.01;

    for (let step = 0; step < p.life; step++) {
      const ix = Math.floor(p.x);
      const iy = Math.floor(p.y);
      if (ix <= 0 || ix >= cols - 1 || iy <= 0 || iy >= rows - 1) break;

      // Calculate gradient
      const h = heightMap[idx(ix, iy)];
      const hR = heightMap[idx(ix + 1, iy)];
      const hL = heightMap[idx(ix - 1, iy)];
      const hU = heightMap[idx(ix, iy - 1)];
      const hD = heightMap[idx(ix, iy + 1)];

      let gx = hL - hR;
      let gy = hU - hD;

      // Update velocity with inertia
      p.dx = p.dx * inertia + gx * gravity * (1 - inertia);
      p.dy = p.dy * inertia + gy * gravity * (1 - inertia);

      const speed = Math.sqrt(p.dx * p.dx + p.dy * p.dy);
      if (speed < 0.001) break;

      // Normalize and move
      p.x += p.dx / speed;
      p.y += p.dy / speed;

      const nix = Math.floor(p.x);
      const niy = Math.floor(p.y);
      if (nix <= 0 || nix >= cols - 1 || niy <= 0 || niy >= rows - 1) break;

      const newH = heightMap[idx(nix, niy)];
      const heightDiff = newH - h;
      const slope = Math.max(-heightDiff, minSlope);

      const c = Math.max(slope * speed * p.water * capacity, 0);
      const hard = hardnessMap[idx(nix, niy)];

      if (p.sediment > c) {
        // Deposit
        const amount = (p.sediment - c) * deposition;
        heightMap[idx(ix, iy)] += amount;
        sedimentMap[idx(ix, iy)] += amount * 0.5;
        p.sediment -= amount;
      } else {
        // Erode
        const amount = Math.min((c - p.sediment) * erosion * (1 - hard * 0.6), heightMap[idx(nix, niy)] * 0.3);
        if (amount > 0) {
          heightMap[idx(nix, niy)] -= amount;
          p.sediment += amount;
          sedimentMap[idx(nix, niy)] = Math.max(0, sedimentMap[idx(nix, niy)] - amount * 0.3);
        }
      }

      p.water *= (1 - evaporation);
      if (p.water < 0.01) break;
    }

    // Deposit remaining sediment
    const fx = Math.floor(p.x);
    const fy = Math.floor(p.y);
    if (fx > 0 && fx < cols - 1 && fy > 0 && fy < rows - 1) {
      heightMap[idx(fx, fy)] += p.sediment * 0.5;
      sedimentMap[idx(fx, fy)] += p.sediment * 0.3;
    }
  }

  // Thermal erosion (landslides)
  function thermalErosion(iterations) {
    const maxSlope = 0.04;
    const transferRate = 0.25;

    for (let iter = 0; iter < iterations; iter++) {
      for (let y = 1; y < rows - 1; y++) {
        for (let x = 1; x < cols - 1; x++) {
          const i = idx(x, y);
          const h = heightMap[i];

          const neighbors = [
            idx(x - 1, y), idx(x + 1, y),
            idx(x, y - 1), idx(x, y + 1),
          ];

          let maxDiff = 0;
          let lowest = -1;

          for (const ni of neighbors) {
            const diff = h - heightMap[ni];
            if (diff > maxDiff) {
              maxDiff = diff;
              lowest = ni;
            }
          }

          if (maxDiff > maxSlope && lowest >= 0) {
            const transfer = (maxDiff - maxSlope) * transferRate;
            heightMap[i] -= transfer;
            heightMap[lowest] += transfer;
            sedimentMap[lowest] += transfer * 0.2;
          }
        }
      }
    }
  }

  // Tectonic uplift
  function applyTectonics() {
    if (geologicalAge > nextTectonicEvent) {
      tectonicPhase++;
      upliftCenterX = 0.2 + Math.random() * 0.6;
      upliftCenterY = 0.2 + Math.random() * 0.6;
      upliftIntensity = 0.003 + Math.random() * 0.007;
      nextTectonicEvent = geologicalAge + 200 + Math.random() * 400;
    }

    if (upliftIntensity > 0) {
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const nx = x / cols;
          const ny = y / rows;
          const dx = nx - upliftCenterX;
          const dy = ny - upliftCenterY;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const influence = Math.exp(-dist * dist * 8);
          const i = idx(x, y);
          heightMap[i] += upliftIntensity * influence;
          // Occasionally increase hardness near uplift centers (magma intrusion)
          if (influence > 0.5) {
            hardnessMap[i] = Math.min(1, hardnessMap[i] + 0.001);
          }
        }
      }
      upliftIntensity *= 0.997;
      if (upliftIntensity < 0.0005) upliftIntensity = 0;
    }
  }

  // Wind erosion (gentle smoothing of exposed peaks)
  function windErosion() {
    const windStrength = 0.002;
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const i = idx(x, y);
        const h = heightMap[i];
        if (h > 0.6) {
          const avg = (
            heightMap[idx(x - 1, y)] +
            heightMap[idx(x + 1, y)] +
            heightMap[idx(x, y - 1)] +
            heightMap[idx(x, y + 1)]
          ) / 4;
          const exposed = h - avg;
          if (exposed > 0) {
            heightMap[i] -= exposed * windStrength;
          }
        }
      }
    }
  }

  // Render terrain to canvas
  function render() {
    const epoch = getCurrentEpoch();
    const data = cachedImageData.data;

    // Color palette varies by epoch
    const baseR = epoch.color[0];
    const baseG = epoch.color[1];
    const baseB = epoch.color[2];

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = idx(x, y);
        let h = heightMap[i];
        const sed = sedimentMap[i];
        const hard = hardnessMap[i];

        // Clamp height for coloring
        h = Math.max(0, Math.min(1, h));

        let r, g, b;

        if (h < 0.08) {
          // Deep water
          const t = h / 0.08;
          r = 8 + t * 12;
          g = 12 + t * 18;
          b = 25 + t * 30;
        } else if (h < 0.15) {
          // Shallow water
          const t = (h - 0.08) / 0.07;
          r = 20 + t * 20;
          g = 30 + t * 30;
          b = 55 + t * 25;
        } else if (h < 0.2) {
          // Beach / lowland
          const t = (h - 0.15) / 0.05;
          r = baseR * 0.8 + t * 20 + sed * 60;
          g = baseG * 0.7 + t * 15 + sed * 40;
          b = baseB * 0.4 + t * 10 + sed * 20;
        } else if (h < 0.5) {
          // Midland
          const t = (h - 0.2) / 0.3;
          r = baseR * (0.6 + t * 0.4) + sed * 40;
          g = baseG * (0.7 + t * 0.3) + sed * 25;
          b = baseB * (0.4 + t * 0.2) + sed * 15;
          // Hardness adds a bluish-grey tint (metamorphic rock)
          r += hard * 15;
          g += hard * 12;
          b += hard * 20;
        } else if (h < 0.75) {
          // Highland
          const t = (h - 0.5) / 0.25;
          r = baseR * 0.9 + t * 30 + hard * 20;
          g = baseG * 0.8 + t * 20 + hard * 15;
          b = baseB * 0.6 + t * 25 + hard * 25;
        } else {
          // Peaks / snow
          const t = (h - 0.75) / 0.25;
          r = 140 + t * 100;
          g = 135 + t * 105;
          b = 130 + t * 110;
        }

        // Slope-based shading for depth
        if (x > 0 && x < cols - 1 && y > 0 && y < rows - 1) {
          const slope = (heightMap[idx(x - 1, y)] - heightMap[idx(x + 1, y)]) +
                        (heightMap[idx(x, y - 1)] - heightMap[idx(x, y + 1)]);
          const shade = slope * 80;
          r += shade;
          g += shade;
          b += shade;
        }

        r = Math.max(0, Math.min(255, Math.round(r)));
        g = Math.max(0, Math.min(255, Math.round(g)));
        b = Math.max(0, Math.min(255, Math.round(b)));

        // Paint the GRID_SCALE x GRID_SCALE block
        for (let py = 0; py < GRID_SCALE; py++) {
          for (let px = 0; px < GRID_SCALE; px++) {
            const cx = x * GRID_SCALE + px;
            const cy = y * GRID_SCALE + py;
            if (cx < canvas.width && cy < canvas.height) {
              const pi = (cy * canvas.width + cx) * 4;
              data[pi] = r;
              data[pi + 1] = g;
              data[pi + 2] = b;
              data[pi + 3] = 255;
            }
          }
        }
      }
    }

    ctx.putImageData(cachedImageData, 0, 0);

    // Subtle vignette
    const gradient = ctx.createRadialGradient(
      canvas.width / 2, canvas.height / 2, canvas.height * 0.3,
      canvas.width / 2, canvas.height / 2, canvas.height * 0.85
    );
    gradient.addColorStop(0, 'rgba(10, 10, 15, 0)');
    gradient.addColorStop(1, 'rgba(10, 10, 15, 0.4)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function updateUI() {
    const epoch = getCurrentEpoch();
    const ageDisplay = geologicalAge < 1000
      ? Math.round(geologicalAge) + ' Ma'
      : (geologicalAge / 1000).toFixed(1) + ' Ga';
    epochLabel.textContent = ageDisplay;
    epochName.textContent = epoch.name;
  }

  function tick() {
    if (paused) {
      requestAnimationFrame(tick);
      return;
    }

    frameCount++;
    geologicalAge += AGE_PER_FRAME;

    // Cycle reset
    if (geologicalAge >= CYCLE_LENGTH) {
      initTerrain();
    }

    // Tectonic uplift every frame
    applyTectonics();

    // Hydraulic erosion: spawn rain and simulate
    const rainIntensity = 8 + Math.sin(geologicalAge * 0.005) * 4;
    spawnRaindrops(Math.round(rainIntensity));

    // Only simulate a batch of particles per frame
    const batch = particles.splice(0, Math.min(particles.length, 20));
    for (const p of batch) {
      simulateDroplet(p);
    }

    // Thermal erosion periodically
    if (frameCount % 3 === 0) {
      thermalErosion(1);
    }

    // Wind erosion on high terrain periodically
    if (frameCount % 7 === 0) {
      windErosion();
    }

    // Sediment decay over time
    if (frameCount % 10 === 0) {
      for (let i = 0; i < sedimentMap.length; i++) {
        sedimentMap[i] *= 0.98;
      }
    }

    render();
    updateUI();
    requestAnimationFrame(tick);
  }

  // Controls
  btnReset.addEventListener('click', () => {
    resize();
  });

  btnPause.addEventListener('click', () => {
    paused = !paused;
    btnPause.innerHTML = paused ? '&#x25b6;' : '&#x23f8;';
    btnPause.title = paused ? 'Play' : 'Pause';
  });

  window.addEventListener('resize', () => {
    resize();
  });

  // Initialize and start
  resize();
  requestAnimationFrame(tick);
})();
