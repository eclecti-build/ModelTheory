(function () {
  'use strict';

  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const ui = document.getElementById('ui');

  let W, H;

  // Simulation grid
  let gridW, gridH;
  const CELL = 3; // pixels per cell
  let grid; // height map: how many grains stacked at each cell
  let colorGrid; // hue offset per cell for visual variety

  // Wind field
  let windX, windY; // 2D arrays for wind vectors
  const WIND_RES = 16; // wind grid cell size in pixels
  let windCols, windRows;

  // Mouse
  let mouseX = -1000, mouseY = -1000;
  let pmouseX = -1000, pmouseY = -1000;
  let mouseDown = false;
  let mouseVX = 0, mouseVY = 0;

  // Time
  let time = 0;
  let frameCount = 0;

  // Palette: earth tones shifting to pale dust
  const PALETTE = [
    { r: 140, g: 100, b: 60 },   // raw sienna
    { r: 180, g: 140, b: 90 },   // sand
    { r: 120, g: 80, b: 50 },    // umber
    { r: 160, g: 130, b: 100 },  // warm gray
    { r: 200, g: 170, b: 130 },  // pale dust
    { r: 100, g: 70, b: 45 },    // dark earth
    { r: 170, g: 150, b: 120 },  // stone
    { r: 90, g: 65, b: 40 },     // deep soil
  ];

  // Noise implementation (simplex-like via value noise with smoothing)
  const NOISE_SIZE = 256;
  const noisePerm = new Uint8Array(512);
  const noiseGrad = new Float32Array(NOISE_SIZE);

  function initNoise() {
    for (let i = 0; i < NOISE_SIZE; i++) {
      noisePerm[i] = i;
      noiseGrad[i] = Math.random() * 2 - 1;
    }
    for (let i = NOISE_SIZE - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = noisePerm[i];
      noisePerm[i] = noisePerm[j];
      noisePerm[j] = tmp;
    }
    for (let i = 0; i < NOISE_SIZE; i++) {
      noisePerm[i + NOISE_SIZE] = noisePerm[i];
    }
  }

  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function lerp(a, b, t) {
    return a + t * (b - a);
  }

  function noise2D(x, y) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    const u = fade(fx);
    const v = fade(fy);

    const aa = noisePerm[noisePerm[X] + Y];
    const ab = noisePerm[noisePerm[X] + Y + 1];
    const ba = noisePerm[noisePerm[X + 1] + Y];
    const bb = noisePerm[noisePerm[X + 1] + Y + 1];

    const g1 = noiseGrad[aa] * fx + noiseGrad[(aa + 1) & 255] * fy;
    const g2 = noiseGrad[ba] * (fx - 1) + noiseGrad[(ba + 1) & 255] * fy;
    const g3 = noiseGrad[ab] * fx + noiseGrad[(ab + 1) & 255] * (fy - 1);
    const g4 = noiseGrad[bb] * (fx - 1) + noiseGrad[(bb + 1) & 255] * (fy - 1);

    return lerp(lerp(g1, g2, u), lerp(g3, g4, u), v);
  }

  function fbm(x, y, octaves) {
    let val = 0;
    let amp = 1;
    let freq = 1;
    let max = 0;
    for (let i = 0; i < octaves; i++) {
      val += noise2D(x * freq, y * freq) * amp;
      max += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return val / max;
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W;
    canvas.height = H;

    gridW = Math.ceil(W / CELL);
    gridH = Math.ceil(H / CELL);

    windCols = Math.ceil(W / WIND_RES) + 1;
    windRows = Math.ceil(H / WIND_RES) + 1;
    windX = new Float32Array(windCols * windRows);
    windY = new Float32Array(windCols * windRows);

    buildTerrain();
  }

  function buildTerrain() {
    grid = new Float32Array(gridW * gridH);
    colorGrid = new Uint8Array(gridW * gridH);

    for (let gy = 0; gy < gridH; gy++) {
      for (let gx = 0; gx < gridW; gx++) {
        const idx = gy * gridW + gx;
        const nx = gx / gridW;
        const ny = gy / gridH;

        // Build terrain from noise
        let h = fbm(nx * 4 + 10, ny * 4 + 10, 5);
        h = (h + 1) * 0.5; // normalize to 0-1

        // Add some mesa-like structures
        const mesa = fbm(nx * 2 + 50, ny * 2 + 50, 3);
        if (mesa > 0.15) {
          h += (mesa - 0.15) * 2;
        }

        // Vary the base height: higher in center, lower at edges
        const cx = (nx - 0.5) * 2;
        const cy = (ny - 0.5) * 2;
        const edgeFade = 1 - Math.sqrt(cx * cx + cy * cy) * 0.6;
        h *= Math.max(0, edgeFade);

        // Add crystalline vertical structures
        const crystal = fbm(nx * 8 + 30, ny * 8 + 30, 2);
        if (crystal > 0.25) {
          h += (crystal - 0.25) * 3;
        }

        grid[idx] = Math.max(0, h * 8);
        colorGrid[idx] = Math.floor(Math.random() * PALETTE.length);
      }
    }
  }

  function updateWind() {
    const t = time * 0.15;
    for (let row = 0; row < windRows; row++) {
      for (let col = 0; col < windCols; col++) {
        const idx = row * windCols + col;
        const nx = col / windCols;
        const ny = row / windRows;

        // Base wind: slow-moving noise field
        const wx = fbm(nx * 3 + t, ny * 3 + 100, 3) * 0.8;
        const wy = fbm(nx * 3 + 200, ny * 3 + t * 0.7, 3) * 0.4 + 0.1;

        windX[idx] = wx;
        windY[idx] = wy;
      }
    }

    // Mouse influence on wind
    if (mouseX >= 0 && mouseX < W && mouseY >= 0 && mouseY < H) {
      const radius = 120;
      const strength = 2.5;
      const mcol = Math.floor(mouseX / WIND_RES);
      const mrow = Math.floor(mouseY / WIND_RES);
      const r = Math.ceil(radius / WIND_RES);

      for (let dr = -r; dr <= r; dr++) {
        for (let dc = -r; dc <= r; dc++) {
          const row = mrow + dr;
          const col = mcol + dc;
          if (row < 0 || row >= windRows || col < 0 || col >= windCols) continue;
          const idx = row * windCols + col;
          const dx = (col * WIND_RES - mouseX);
          const dy = (row * WIND_RES - mouseY);
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist > radius || dist < 1) continue;
          const falloff = 1 - dist / radius;
          const f = falloff * falloff * strength;
          windX[idx] += mouseVX * f;
          windY[idx] += mouseVY * f;
        }
      }
    }
  }

  function getWind(px, py) {
    const col = px / WIND_RES;
    const row = py / WIND_RES;
    const c0 = Math.floor(col);
    const r0 = Math.floor(row);
    const c1 = Math.min(c0 + 1, windCols - 1);
    const r1 = Math.min(r0 + 1, windRows - 1);
    const fc = col - c0;
    const fr = row - r0;

    const c0r = Math.max(0, Math.min(c0, windCols - 1));
    const r0r = Math.max(0, Math.min(r0, windRows - 1));

    const wx = lerp(
      lerp(windX[r0r * windCols + c0r], windX[r0r * windCols + c1], fc),
      lerp(windX[r1 * windCols + c0r], windX[r1 * windCols + c1], fc),
      fr
    );
    const wy = lerp(
      lerp(windY[r0r * windCols + c0r], windY[r0r * windCols + c1], fc),
      lerp(windY[r1 * windCols + c0r], windY[r1 * windCols + c1], fc),
      fr
    );

    return { x: wx, y: wy };
  }

  function erode() {
    // Process a subset of cells each frame for performance
    const cellsPerFrame = Math.floor(gridW * gridH * 0.08);

    for (let i = 0; i < cellsPerFrame; i++) {
      const gx = Math.floor(Math.random() * gridW);
      const gy = Math.floor(Math.random() * gridH);
      const idx = gy * gridW + gx;
      const h = grid[idx];
      if (h < 0.02) continue;

      const px = gx * CELL + CELL * 0.5;
      const py = gy * CELL + CELL * 0.5;
      const wind = getWind(px, py);

      // Wind erosion: stronger wind removes more material
      const windStr = Math.sqrt(wind.x * wind.x + wind.y * wind.y);
      const erosionRate = 0.015 + windStr * 0.04;

      // Height-based erosion: taller stacks erode faster (exposed to wind)
      const heightFactor = Math.min(h * 0.3, 1.5);
      const amount = erosionRate * heightFactor;

      if (amount < 0.001) continue;

      // Remove material from source
      const removed = Math.min(grid[idx], amount);
      grid[idx] -= removed;

      // Deposit it downwind
      const destGX = Math.round(gx + wind.x * (2 + Math.random() * 3));
      const destGY = Math.round(gy + wind.y * (2 + Math.random() * 3));

      if (destGX >= 0 && destGX < gridW && destGY >= 0 && destGY < gridH) {
        const destIdx = destGY * gridW + destGX;
        grid[destIdx] += removed * 0.85; // some material lost to "dust"
        colorGrid[destIdx] = colorGrid[idx]; // carry color
      }
      // Material that falls off edges or the 15% loss represents dust carried away
    }

    // Gravity: material slides downhill
    const gravityPasses = Math.floor(gridW * gridH * 0.02);
    for (let i = 0; i < gravityPasses; i++) {
      const gx = Math.floor(Math.random() * (gridW - 2)) + 1;
      const gy = Math.floor(Math.random() * (gridH - 2)) + 1;
      const idx = gy * gridW + gx;
      const h = grid[idx];

      // Check neighbors for lower ground
      let lowestIdx = idx;
      let lowestH = h;
      const neighbors = [
        (gy - 1) * gridW + gx,
        (gy + 1) * gridW + gx,
        gy * gridW + gx - 1,
        gy * gridW + gx + 1,
      ];

      for (const ni of neighbors) {
        if (grid[ni] < lowestH) {
          lowestH = grid[ni];
          lowestIdx = ni;
        }
      }

      const diff = h - lowestH;
      if (diff > 0.5) {
        const slide = diff * 0.15;
        grid[idx] -= slide;
        grid[lowestIdx] += slide;
      }
    }
  }

  function rebuild(cx, cy) {
    const radius = 30;
    const rCells = Math.ceil(radius / CELL);
    const gcx = Math.floor(cx / CELL);
    const gcy = Math.floor(cy / CELL);

    for (let dy = -rCells; dy <= rCells; dy++) {
      for (let dx = -rCells; dx <= rCells; dx++) {
        const gx = gcx + dx;
        const gy = gcy + dy;
        if (gx < 0 || gx >= gridW || gy < 0 || gy >= gridH) continue;
        const dist = Math.sqrt(dx * dx + dy * dy) * CELL;
        if (dist > radius) continue;

        const idx = gy * gridW + gx;
        const falloff = 1 - dist / radius;
        const addHeight = falloff * falloff * 5;
        grid[idx] += addHeight;
        colorGrid[idx] = Math.floor(Math.random() * PALETTE.length);
      }
    }
  }

  // Rendering: draw the heightmap as colored cells
  // Use ImageData for performance
  let imageData, pixels;

  function initImageData() {
    imageData = ctx.createImageData(W, H);
    pixels = imageData.data;
  }

  function render() {
    const bgR = 26, bgG = 20, bgB = 16;

    // Fast background fill using 32-bit view
    const buf32 = new Uint32Array(imageData.data.buffer);
    const bgColor = (255 << 24) | (bgB << 16) | (bgG << 8) | bgR;
    buf32.fill(bgColor);

    // Draw terrain
    for (let gy = 0; gy < gridH; gy++) {
      for (let gx = 0; gx < gridW; gx++) {
        const idx = gy * gridW + gx;
        const h = grid[idx];
        if (h < 0.05) continue;

        const col = PALETTE[colorGrid[idx] % PALETTE.length];
        const brightness = Math.min(h / 6, 1);

        // Height gives both brightness and a slight specular-like highlight
        const highlight = h > 4 ? (h - 4) * 0.08 : 0;
        const shadow = Math.max(0, 1 - h * 0.05);

        let r = col.r * brightness * (0.6 + shadow * 0.4) + highlight * 60;
        let g = col.g * brightness * (0.6 + shadow * 0.4) + highlight * 50;
        let b = col.b * brightness * (0.6 + shadow * 0.4) + highlight * 30;

        // Slight atmospheric perspective for lower heights: more muted
        const atmo = Math.min(h * 0.15, 1);
        r = lerp(bgR, r, atmo * 0.7 + 0.3);
        g = lerp(bgG, g, atmo * 0.7 + 0.3);
        b = lerp(bgB, b, atmo * 0.7 + 0.3);

        r = Math.min(255, Math.max(0, Math.round(r)));
        g = Math.min(255, Math.max(0, Math.round(g)));
        b = Math.min(255, Math.max(0, Math.round(b)));

        // Fill the cell's pixels using 32-bit writes
        const color32 = (255 << 24) | (b << 16) | (g << 8) | r;
        const sx = gx * CELL;
        const sy = gy * CELL;
        const exEnd = Math.min(sx + CELL, W);
        const eyEnd = Math.min(sy + CELL, H);
        for (let py = sy; py < eyEnd; py++) {
          const rowOff = py * W;
          for (let px = sx; px < exEnd; px++) {
            buf32[rowOff + px] = color32;
          }
        }
      }
    }

    // Draw airborne dust particles near mouse
    if (mouseX >= 0 && mouseX < W && mouseY >= 0 && mouseY < H) {
      const wind = getWind(mouseX, mouseY);
      const windStr = Math.sqrt(wind.x * wind.x + wind.y * wind.y);
      const dustCount = Math.floor(windStr * 40);

      for (let i = 0; i < dustCount; i++) {
        const angle = Math.atan2(wind.y, wind.x) + (Math.random() - 0.5) * 1.2;
        const dist = Math.random() * 80 + 10;
        const dx = mouseX + Math.cos(angle) * dist;
        const dy = mouseY + Math.sin(angle) * dist;
        const px = Math.round(dx);
        const py = Math.round(dy);
        if (px < 0 || px >= W || py < 0 || py >= H) continue;

        const alpha = (1 - dist / 90) * 0.4;
        const pi = (py * W + px) * 4;
        pixels[pi] = Math.min(255, pixels[pi] + Math.round(200 * alpha));
        pixels[pi + 1] = Math.min(255, pixels[pi + 1] + Math.round(170 * alpha));
        pixels[pi + 2] = Math.min(255, pixels[pi + 2] + Math.round(120 * alpha));
      }
    }

    ctx.putImageData(imageData, 0, 0);

    // Draw subtle wind lines
    ctx.save();
    ctx.globalAlpha = 0.06;
    ctx.strokeStyle = '#d2bea0';
    ctx.lineWidth = 0.5;

    const lineCount = 60;
    for (let i = 0; i < lineCount; i++) {
      let lx = Math.random() * W;
      let ly = Math.random() * H;

      ctx.beginPath();
      ctx.moveTo(lx, ly);

      for (let step = 0; step < 20; step++) {
        const w = getWind(lx, ly);
        lx += w.x * 4;
        ly += w.y * 4;
        if (lx < 0 || lx >= W || ly < 0 || ly >= H) break;
        ctx.lineTo(lx, ly);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Periodically rebuild small random structures so the landscape never fully dies
  let lastAutoRebuild = 0;

  function autoRebuild() {
    // Check total mass
    let totalMass = 0;
    for (let i = 0; i < grid.length; i++) {
      totalMass += grid[i];
    }

    const avgMass = totalMass / grid.length;

    // If landscape is getting very flat, seed new structures
    if (avgMass < 0.8 || frameCount - lastAutoRebuild > 600) {
      lastAutoRebuild = frameCount;
      const cx = Math.random() * W;
      const cy = Math.random() * H;
      rebuild(cx, cy);
    }
  }

  function loop() {
    time += 0.016;
    frameCount++;

    // Smooth mouse velocity
    mouseVX = mouseVX * 0.85 + (mouseX - pmouseX) * 0.15;
    mouseVY = mouseVY * 0.85 + (mouseY - pmouseY) * 0.15;
    pmouseX = mouseX;
    pmouseY = mouseY;

    updateWind();
    erode();
    autoRebuild();
    render();

    requestAnimationFrame(loop);
  }

  // Fade out UI after 6 seconds
  setTimeout(function () {
    if (ui) ui.classList.add('faded');
  }, 6000);

  // Events
  window.addEventListener('resize', function () {
    resize();
    initImageData();
  });

  canvas.addEventListener('mousemove', function (e) {
    mouseX = e.clientX;
    mouseY = e.clientY;
  });

  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    if (e.touches.length > 0) {
      mouseX = e.touches[0].clientX;
      mouseY = e.touches[0].clientY;
    }
  }, { passive: false });

  canvas.addEventListener('mousedown', function (e) {
    mouseDown = true;
    rebuild(e.clientX, e.clientY);
  });

  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    mouseDown = true;
    if (e.touches.length > 0) {
      mouseX = e.touches[0].clientX;
      mouseY = e.touches[0].clientY;
      rebuild(mouseX, mouseY);
    }
  }, { passive: false });

  canvas.addEventListener('mouseup', function () {
    mouseDown = false;
  });

  canvas.addEventListener('touchend', function () {
    mouseDown = false;
  });

  canvas.addEventListener('mouseleave', function () {
    mouseX = -1000;
    mouseY = -1000;
  });

  // Continuous rebuild while holding
  setInterval(function () {
    if (mouseDown && mouseX >= 0 && mouseX < W && mouseY >= 0 && mouseY < H) {
      rebuild(mouseX, mouseY);
    }
  }, 200);

  // Init
  initNoise();
  resize();
  initImageData();
  loop();
})();
