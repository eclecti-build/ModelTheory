(function () {
  'use strict';

  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');

  const SIM_W = 256;
  const SIM_H = 256;

  let heightmap = new Float32Array(SIM_W * SIM_H);
  let water = new Float32Array(SIM_W * SIM_H);
  let sediment = new Float32Array(SIM_W * SIM_H);
  let waterTrails = new Float32Array(SIM_W * SIM_H);

  let mode = 'water'; // 'water' | 'raise'
  let mouseDown = false;
  let mouseX = 0;
  let mouseY = 0;
  let canvasW = 0;
  let canvasH = 0;
  let dpr = 1;

  // Palette for elevation
  const PALETTE = [
    [12, 18, 28],     // deep
    [18, 35, 52],     // low
    [24, 58, 68],     // mid-low
    [42, 82, 72],     // mid
    [68, 110, 78],    // mid-high
    [118, 148, 96],   // high
    [168, 172, 128],  // peak-low
    [208, 198, 168],  // peak
    [235, 228, 210],  // summit
  ];

  const WATER_COLOR = [70, 140, 210];
  const CONTOUR_COLOR = [0, 0, 0];

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpColor(c1, c2, t) {
    return [
      lerp(c1[0], c2[0], t),
      lerp(c1[1], c2[1], t),
      lerp(c1[2], c2[2], t),
    ];
  }

  function getElevationColor(h) {
    const t = Math.max(0, Math.min(1, h)) * (PALETTE.length - 1);
    const i = Math.floor(t);
    const f = t - i;
    if (i >= PALETTE.length - 1) return PALETTE[PALETTE.length - 1];
    return lerpColor(PALETTE[i], PALETTE[i + 1], f);
  }

  // Generate terrain using diamond-square with some octaves of noise
  function generateTerrain() {
    const size = Math.max(SIM_W, SIM_H);

    // Start with multiple octaves of value noise
    for (let i = 0; i < SIM_W * SIM_H; i++) {
      heightmap[i] = 0;
    }

    const octaves = [
      { freq: 4, amp: 0.45 },
      { freq: 8, amp: 0.25 },
      { freq: 16, amp: 0.15 },
      { freq: 32, amp: 0.08 },
      { freq: 64, amp: 0.04 },
      { freq: 128, amp: 0.03 },
    ];

    for (const oct of octaves) {
      const grid = [];
      const gw = oct.freq + 1;
      const gh = oct.freq + 1;
      for (let i = 0; i < gw * gh; i++) {
        grid[i] = Math.random();
      }

      for (let y = 0; y < SIM_H; y++) {
        for (let x = 0; x < SIM_W; x++) {
          const gx = (x / SIM_W) * oct.freq;
          const gy = (y / SIM_H) * oct.freq;
          const ix = Math.floor(gx);
          const iy = Math.floor(gy);
          const fx = gx - ix;
          const fy = gy - iy;

          const sx = fx * fx * (3 - 2 * fx);
          const sy = fy * fy * (3 - 2 * fy);

          const v00 = grid[iy * gw + ix];
          const v10 = grid[iy * gw + ix + 1];
          const v01 = grid[(iy + 1) * gw + ix];
          const v11 = grid[(iy + 1) * gw + ix + 1];

          const top = lerp(v00, v10, sx);
          const bot = lerp(v01, v11, sx);
          const val = lerp(top, bot, sy);

          heightmap[y * SIM_W + x] += val * oct.amp;
        }
      }
    }

    // Normalize
    let minH = Infinity, maxH = -Infinity;
    for (let i = 0; i < SIM_W * SIM_H; i++) {
      if (heightmap[i] < minH) minH = heightmap[i];
      if (heightmap[i] > maxH) maxH = heightmap[i];
    }
    const range = maxH - minH || 1;
    for (let i = 0; i < SIM_W * SIM_H; i++) {
      heightmap[i] = (heightmap[i] - minH) / range;
    }

    // Add a basin shape to encourage water flow toward center-bottom
    for (let y = 0; y < SIM_H; y++) {
      for (let x = 0; x < SIM_W; x++) {
        const nx = x / SIM_W - 0.5;
        const ny = y / SIM_H - 0.5;
        const dist = Math.sqrt(nx * nx + ny * ny) * 2;
        const rim = Math.pow(dist, 2.5) * 0.3;
        heightmap[y * SIM_W + x] = Math.min(1, heightmap[y * SIM_W + x] + rim);
      }
    }

    // Clear water and sediment
    water.fill(0);
    sediment.fill(0);
    waterTrails.fill(0);
  }

  function idx(x, y) {
    return y * SIM_W + x;
  }

  function getHeight(x, y) {
    if (x < 0 || x >= SIM_W || y < 0 || y >= SIM_H) return 1;
    return heightmap[idx(x, y)];
  }

  // Simulate hydraulic erosion with droplets
  function simulateErosionStep() {
    const numDroplets = 200;
    const maxSteps = 80;
    const inertia = 0.3;
    const capacity = 8.0;
    const deposition = 0.02;
    const erosion = 0.01;
    const evaporation = 0.01;
    const minSlope = 0.001;
    const gravity = 4.0;

    for (let d = 0; d < numDroplets; d++) {
      let px = Math.random() * (SIM_W - 2) + 1;
      let py = Math.random() * (SIM_H - 2) + 1;
      let dx = 0, dy = 0;
      let vel = 1;
      let w = 1;
      let sed = 0;

      for (let step = 0; step < maxSteps; step++) {
        const ix = Math.floor(px);
        const iy = Math.floor(py);

        if (ix < 1 || ix >= SIM_W - 1 || iy < 1 || iy >= SIM_H - 1) break;

        // Bilinear gradient
        const fx = px - ix;
        const fy = py - iy;
        const h00 = heightmap[idx(ix, iy)];
        const h10 = heightmap[idx(ix + 1, iy)];
        const h01 = heightmap[idx(ix, iy + 1)];
        const h11 = heightmap[idx(ix + 1, iy + 1)];

        const gx = (h10 - h00) * (1 - fy) + (h11 - h01) * fy;
        const gy = (h01 - h00) * (1 - fx) + (h11 - h10) * fx;

        dx = dx * inertia - gx * (1 - inertia);
        dy = dy * inertia - gy * (1 - inertia);

        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 0.0001) {
          dx = Math.random() * 2 - 1;
          dy = Math.random() * 2 - 1;
          const l2 = Math.sqrt(dx * dx + dy * dy);
          dx /= l2;
          dy /= l2;
        } else {
          dx /= len;
          dy /= len;
        }

        const npx = px + dx;
        const npy = py + dy;

        const nix = Math.floor(npx);
        const niy = Math.floor(npy);
        if (nix < 0 || nix >= SIM_W - 1 || niy < 0 || niy >= SIM_H - 1) break;

        const hOld = h00 * (1 - fx) * (1 - fy) + h10 * fx * (1 - fy) + h01 * (1 - fx) * fy + h11 * fx * fy;
        const nfx = npx - nix;
        const nfy = npy - niy;
        const nh00 = heightmap[idx(nix, niy)];
        const nh10 = heightmap[idx(nix + 1, niy)];
        const nh01 = heightmap[idx(nix, niy + 1)];
        const nh11 = heightmap[idx(nix + 1, niy + 1)];
        const hNew = nh00 * (1 - nfx) * (1 - nfy) + nh10 * nfx * (1 - nfy) + nh01 * (1 - nfx) * nfy + nh11 * nfx * nfy;

        const dh = hNew - hOld;
        const slope = Math.max(-dh, minSlope);
        const cap = Math.max(slope * vel * w * capacity, minSlope);

        // Record water trail
        const trailIdx = idx(ix, iy);
        waterTrails[trailIdx] = Math.min(1, waterTrails[trailIdx] + 0.015 * w);

        if (sed > cap || dh > 0) {
          // Deposit
          const deposit = (dh > 0)
            ? Math.min(sed, dh)
            : (sed - cap) * deposition;

          sed -= deposit;
          heightmap[idx(ix, iy)] += deposit * (1 - fx) * (1 - fy);
          heightmap[idx(ix + 1, iy)] += deposit * fx * (1 - fy);
          heightmap[idx(ix, iy + 1)] += deposit * (1 - fx) * fy;
          heightmap[idx(ix + 1, iy + 1)] += deposit * fx * fy;
        } else {
          // Erode
          const erodeAmt = Math.min((cap - sed) * erosion, -dh);

          sed += erodeAmt;
          heightmap[idx(ix, iy)] -= erodeAmt * (1 - fx) * (1 - fy);
          heightmap[idx(ix + 1, iy)] -= erodeAmt * fx * (1 - fy);
          heightmap[idx(ix, iy + 1)] -= erodeAmt * (1 - fx) * fy;
          heightmap[idx(ix + 1, iy + 1)] -= erodeAmt * fx * fy;
        }

        vel = Math.sqrt(Math.max(0, vel * vel + dh * gravity));
        w *= (1 - evaporation);

        px = npx;
        py = npy;

        if (w < 0.01) break;
      }
    }
  }

  // Add water at a point (used for mouse interaction)
  function addWater(simX, simY, radius) {
    const r = radius;
    const ix = Math.floor(simX);
    const iy = Math.floor(simY);

    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const px = ix + dx;
        const py = iy + dy;
        if (px < 1 || px >= SIM_W - 1 || py < 1 || py >= SIM_H - 1) continue;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > r) continue;
        const strength = (1 - dist / r);
        waterTrails[idx(px, py)] = Math.min(1, waterTrails[idx(px, py)] + strength * 0.1);
      }
    }

    // Spawn concentrated droplets from this point
    for (let d = 0; d < 30; d++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * radius * 0.5;
      let px = simX + Math.cos(angle) * dist;
      let py = simY + Math.sin(angle) * dist;
      let dx = 0, dy = 0;
      let vel = 0.5;
      let w = 1.5;
      let sed = 0;

      for (let step = 0; step < 100; step++) {
        const cix = Math.floor(px);
        const ciy = Math.floor(py);
        if (cix < 1 || cix >= SIM_W - 1 || ciy < 1 || ciy >= SIM_H - 1) break;

        const fx = px - cix;
        const fy = py - ciy;
        const h00 = heightmap[idx(cix, ciy)];
        const h10 = heightmap[idx(cix + 1, ciy)];
        const h01 = heightmap[idx(cix, ciy + 1)];
        const h11 = heightmap[idx(cix + 1, ciy + 1)];

        const gx = (h10 - h00) * (1 - fy) + (h11 - h01) * fy;
        const gy = (h01 - h00) * (1 - fx) + (h11 - h10) * fx;

        dx = dx * 0.3 - gx * 0.7;
        dy = dy * 0.3 - gy * 0.7;

        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 0.0001) break;
        dx /= len;
        dy /= len;

        const npx = px + dx;
        const npy = py + dy;
        const nix = Math.floor(npx);
        const niy = Math.floor(npy);
        if (nix < 0 || nix >= SIM_W - 1 || niy < 0 || niy >= SIM_H - 1) break;

        const hOld = h00 * (1 - fx) * (1 - fy) + h10 * fx * (1 - fy) + h01 * (1 - fx) * fy + h11 * fx * fy;
        const nfx = npx - nix;
        const nfy = npy - niy;
        const hNew = heightmap[idx(nix, niy)] * (1 - nfx) * (1 - nfy)
          + heightmap[idx(nix + 1, niy)] * nfx * (1 - nfy)
          + heightmap[idx(nix, niy + 1)] * (1 - nfx) * nfy
          + heightmap[idx(nix + 1, niy + 1)] * nfx * nfy;

        const dh = hNew - hOld;
        const slope = Math.max(-dh, 0.001);
        const cap = Math.max(slope * vel * w * 8, 0.001);

        waterTrails[idx(cix, ciy)] = Math.min(1, waterTrails[idx(cix, ciy)] + 0.03 * w);

        if (sed > cap || dh > 0) {
          const deposit = (dh > 0) ? Math.min(sed, dh) : (sed - cap) * 0.03;
          sed -= deposit;
          heightmap[idx(cix, ciy)] += deposit * (1 - fx) * (1 - fy);
          heightmap[idx(cix + 1, ciy)] += deposit * fx * (1 - fy);
          heightmap[idx(cix, ciy + 1)] += deposit * (1 - fx) * fy;
          heightmap[idx(cix + 1, ciy + 1)] += deposit * fx * fy;
        } else {
          const erodeAmt = Math.min((cap - sed) * 0.015, -dh);
          sed += erodeAmt;
          heightmap[idx(cix, ciy)] -= erodeAmt * (1 - fx) * (1 - fy);
          heightmap[idx(cix + 1, ciy)] -= erodeAmt * fx * (1 - fy);
          heightmap[idx(cix, ciy + 1)] -= erodeAmt * (1 - fx) * fy;
          heightmap[idx(cix + 1, ciy + 1)] -= erodeAmt * fx * fy;
        }

        vel = Math.sqrt(Math.max(0, vel * vel + dh * 4));
        w *= 0.99;
        px = npx;
        py = npy;
        if (w < 0.01) break;
      }
    }
  }

  function raiseTerrain(simX, simY, radius) {
    const ix = Math.floor(simX);
    const iy = Math.floor(simY);
    const r = radius;

    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const px = ix + dx;
        const py = iy + dy;
        if (px < 0 || px >= SIM_W || py < 0 || py >= SIM_H) continue;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > r) continue;
        const strength = Math.pow(1 - dist / r, 2) * 0.008;
        heightmap[idx(px, py)] = Math.min(1, heightmap[idx(px, py)] + strength);
      }
    }
  }

  // Render
  let imageData;
  let pixels;

  function render() {
    if (!imageData || imageData.width !== canvasW || imageData.height !== canvasH) {
      imageData = ctx.createImageData(canvasW, canvasH);
      pixels = imageData.data;
    }

    const scaleX = SIM_W / canvasW;
    const scaleY = SIM_H / canvasH;
    const contourInterval = 0.05;

    for (let cy = 0; cy < canvasH; cy++) {
      for (let cx = 0; cx < canvasW; cx++) {
        const sx = cx * scaleX;
        const sy = cy * scaleY;

        const six = Math.min(Math.floor(sx), SIM_W - 1);
        const siy = Math.min(Math.floor(sy), SIM_H - 1);
        const fx = sx - six;
        const fy = sy - siy;

        const six1 = Math.min(six + 1, SIM_W - 1);
        const siy1 = Math.min(siy + 1, SIM_H - 1);

        const h00 = heightmap[siy * SIM_W + six];
        const h10 = heightmap[siy * SIM_W + six1];
        const h01 = heightmap[siy1 * SIM_W + six];
        const h11 = heightmap[siy1 * SIM_W + six1];

        const h = h00 * (1 - fx) * (1 - fy) + h10 * fx * (1 - fy) + h01 * (1 - fx) * fy + h11 * fx * fy;

        let color = getElevationColor(h);

        // Contour lines
        const contourPhase = (h % contourInterval) / contourInterval;
        const hRight = (six1 < SIM_W) ? heightmap[siy * SIM_W + six1] : h;
        const hDown = (siy1 < SIM_H) ? heightmap[siy1 * SIM_W + six] : h;

        const contourHere = Math.floor(h / contourInterval);
        const contourRight = Math.floor(hRight / contourInterval);
        const contourDown = Math.floor(hDown / contourInterval);

        let contourStrength = 0;
        if (contourHere !== contourRight || contourHere !== contourDown) {
          contourStrength = 0.25;
        }

        // Major contours every 5 intervals
        const majorHere = Math.floor(h / (contourInterval * 5));
        const majorRight = Math.floor(hRight / (contourInterval * 5));
        const majorDown = Math.floor(hDown / (contourInterval * 5));
        if (majorHere !== majorRight || majorHere !== majorDown) {
          contourStrength = 0.5;
        }

        // Water trail overlay
        const wt00 = waterTrails[siy * SIM_W + six];
        const wt10 = waterTrails[siy * SIM_W + six1];
        const wt01 = waterTrails[siy1 * SIM_W + six];
        const wt11 = waterTrails[siy1 * SIM_W + six1];
        const wt = wt00 * (1 - fx) * (1 - fy) + wt10 * fx * (1 - fy) + wt01 * (1 - fx) * fy + wt11 * fx * fy;

        let r = color[0];
        let g = color[1];
        let b = color[2];

        // Mix in contour
        if (contourStrength > 0) {
          r = lerp(r, r * 0.4, contourStrength);
          g = lerp(g, g * 0.4, contourStrength);
          b = lerp(b, b * 0.4, contourStrength);
        }

        // Mix in water trails
        if (wt > 0.001) {
          const waterAlpha = Math.min(0.8, wt * 1.5);
          r = lerp(r, WATER_COLOR[0], waterAlpha);
          g = lerp(g, WATER_COLOR[1], waterAlpha);
          b = lerp(b, WATER_COLOR[2], waterAlpha);
        }

        // Hillshade (simple directional lighting)
        const lightDirX = -1;
        const lightDirY = -1;
        const dhdx = hRight - h;
        const dhdy = hDown - h;
        const shade = 0.5 + 0.5 * (dhdx * lightDirX + dhdy * lightDirY) * 15;
        const shadeFactor = Math.max(0.5, Math.min(1.3, shade));

        r = Math.max(0, Math.min(255, r * shadeFactor));
        g = Math.max(0, Math.min(255, g * shadeFactor));
        b = Math.max(0, Math.min(255, b * shadeFactor));

        const pi = (cy * canvasW + cx) * 4;
        pixels[pi] = r;
        pixels[pi + 1] = g;
        pixels[pi + 2] = b;
        pixels[pi + 3] = 255;
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const maxDim = 512;
    const w = Math.min(window.innerWidth, maxDim);
    const h = Math.min(window.innerHeight, maxDim);

    // Use a fixed render resolution for performance, scale to fill
    canvasW = Math.floor(w * (dpr > 1 ? 1 : 1));
    canvasH = Math.floor(h * (dpr > 1 ? 1 : 1));

    // Cap render resolution for performance
    canvasW = Math.min(canvasW, 512);
    canvasH = Math.min(canvasH, 512);

    canvas.width = canvasW;
    canvas.height = canvasH;

    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.imageRendering = 'pixelated';

    imageData = null;
  }

  function screenToSim(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    return {
      x: nx * SIM_W,
      y: ny * SIM_H,
    };
  }

  // Input
  canvas.addEventListener('mousedown', (e) => {
    mouseDown = true;
    const p = screenToSim(e.clientX, e.clientY);
    mouseX = p.x;
    mouseY = p.y;
    handleInteraction(p.x, p.y);
  });

  canvas.addEventListener('mousemove', (e) => {
    const p = screenToSim(e.clientX, e.clientY);
    mouseX = p.x;
    mouseY = p.y;
    if (mouseDown) {
      handleInteraction(p.x, p.y);
    }
  });

  canvas.addEventListener('mouseup', () => { mouseDown = false; });
  canvas.addEventListener('mouseleave', () => { mouseDown = false; });

  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    mouseDown = true;
    const touch = e.touches[0];
    const p = screenToSim(touch.clientX, touch.clientY);
    mouseX = p.x;
    mouseY = p.y;
    handleInteraction(p.x, p.y);
  }, { passive: false });

  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    const p = screenToSim(touch.clientX, touch.clientY);
    mouseX = p.x;
    mouseY = p.y;
    if (mouseDown) {
      handleInteraction(p.x, p.y);
    }
  }, { passive: false });

  canvas.addEventListener('touchend', () => { mouseDown = false; });

  function handleInteraction(sx, sy) {
    if (mode === 'water') {
      addWater(sx, sy, 8);
    } else if (mode === 'raise') {
      raiseTerrain(sx, sy, 10);
    }
  }

  // UI buttons
  const btnWater = document.getElementById('btn-water');
  const btnRaise = document.getElementById('btn-raise');
  const btnReset = document.getElementById('btn-reset');

  btnWater.addEventListener('click', () => {
    mode = 'water';
    btnWater.classList.add('active');
    btnRaise.classList.remove('active');
  });

  btnRaise.addEventListener('click', () => {
    mode = 'raise';
    btnRaise.classList.add('active');
    btnWater.classList.remove('active');
  });

  btnReset.addEventListener('click', () => {
    generateTerrain();
  });

  // Decay water trails
  function decayTrails() {
    for (let i = 0; i < waterTrails.length; i++) {
      waterTrails[i] *= 0.997;
      if (waterTrails[i] < 0.001) waterTrails[i] = 0;
    }
  }

  // Main loop
  let frameCount = 0;

  function loop() {
    simulateErosionStep();
    decayTrails();
    render();
    frameCount++;
    requestAnimationFrame(loop);
  }

  // Init
  window.addEventListener('resize', resize);
  resize();
  generateTerrain();
  loop();
})();
