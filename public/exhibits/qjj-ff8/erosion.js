(function() {
  'use strict';

  const canvas = document.getElementById('terrain');
  const ctx = canvas.getContext('2d');
  const ageEl = document.getElementById('age');
  const hintEl = document.getElementById('hint');

  let W, H, scale;
  let cols, rows;
  let heightmap;
  let erosionMap;
  let imageData;
  let pixels;
  let simAge = 0;
  let mouseDown = false;
  let mouseX = -1, mouseY = -1;
  let hintHidden = false;
  let totalErosion = 0;

  // Pixel scale: we simulate at a lower resolution for performance
  const SIM_SCALE = 2;

  // Geological strata colors (from surface down)
  // Each layer: [r, g, b, depth_start]
  const STRATA = [
    { r: 165, g: 145, b: 120, depth: 0 },     // weathered sandstone surface
    { r: 180, g: 155, b: 125, depth: 0.06 },   // dry sand
    { r: 150, g: 120, b: 90,  depth: 0.12 },   // brown clay
    { r: 130, g: 105, b: 80,  depth: 0.2 },    // dark earth
    { r: 100, g: 85,  b: 75,  depth: 0.3 },    // mudstone
    { r: 85,  g: 90,  b: 100, depth: 0.42 },   // blue-grey shale
    { r: 70,  g: 75,  b: 90,  depth: 0.55 },   // dark slate
    { r: 110, g: 80,  b: 65,  depth: 0.65 },   // iron-rich layer
    { r: 140, g: 100, b: 70,  depth: 0.75 },   // ochre vein
    { r: 60,  g: 55,  b: 65,  depth: 0.85 },   // deep basalt
    { r: 45,  g: 40,  b: 50,  depth: 0.95 },   // bedrock
  ];

  // Simplex-like noise using multiple sine waves
  function noise2D(x, y) {
    return (
      Math.sin(x * 0.013 + y * 0.009) * 0.3 +
      Math.sin(x * 0.031 - y * 0.023) * 0.2 +
      Math.sin(x * 0.071 + y * 0.059 + 1.7) * 0.15 +
      Math.sin(x * 0.007 + y * 0.011 - 0.5) * 0.35 +
      Math.sin((x + y) * 0.017 + 2.3) * 0.1
    );
  }

  function fbm(x, y, octaves) {
    let val = 0;
    let amp = 0.5;
    let freq = 1;
    for (let i = 0; i < octaves; i++) {
      val += noise2D(x * freq, y * freq) * amp;
      amp *= 0.5;
      freq *= 2.1;
    }
    return val;
  }

  function init() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.scale(dpr, dpr);

    scale = SIM_SCALE;
    cols = Math.ceil(W / scale);
    rows = Math.ceil(H / scale);

    heightmap = new Float32Array(cols * rows);
    erosionMap = new Float32Array(cols * rows);

    // Generate initial terrain
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const nx = x / cols;
        const ny = y / rows;
        // Large-scale terrain shape
        let h = fbm(x * 1.5, y * 1.5, 5);
        // Add medium detail
        h += fbm(x * 4.0 + 100, y * 4.0 + 200, 3) * 0.3;
        // Fine grain texture
        h += noise2D(x * 0.2, y * 0.2) * 0.08;
        // Slight vignette to make edges lower (natural basin)
        const dx = nx - 0.5;
        const dy = ny - 0.5;
        const vignette = 1.0 - (dx * dx + dy * dy) * 0.4;
        h *= vignette;
        // Normalize roughly to 0-1
        h = h * 0.5 + 0.5;
        h = Math.max(0, Math.min(1, h));
        heightmap[y * cols + x] = h;
      }
    }

    // Create offscreen image
    imageData = ctx.createImageData(cols, rows);
    pixels = imageData.data;

    simAge = 0;
    totalErosion = 0;
  }

  function getStrataColor(depth) {
    // depth is 0 (surface) to 1 (bedrock)
    depth = Math.max(0, Math.min(1, depth));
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
    const smooth = t * t * (3 - 2 * t);
    return {
      r: lower.r + (upper.r - lower.r) * smooth,
      g: lower.g + (upper.g - lower.g) * smooth,
      b: lower.b + (upper.b - lower.b) * smooth,
    };
  }

  // Hydraulic erosion: drop a raindrop and let it flow
  function erodeDroplet(startX, startY, strength) {
    let x = startX;
    let y = startY;
    let sediment = 0;
    let speed = 1;
    let water = 1;
    const inertia = 0.3;
    const capacity = 4 * strength;
    const deposition = 0.3;
    const erosionRate = 0.3 * strength;
    const evaporation = 0.02;
    const gravity = 4;
    const maxSteps = 60;

    let dirX = 0, dirY = 0;

    for (let step = 0; step < maxSteps; step++) {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      if (ix < 1 || ix >= cols - 1 || iy < 1 || iy >= rows - 1) break;

      const idx = iy * cols + ix;
      const h = heightmap[idx];

      // Calculate gradient using neighbors
      const hL = heightmap[idx - 1];
      const hR = heightmap[idx + 1];
      const hU = heightmap[(iy - 1) * cols + ix];
      const hD = heightmap[(iy + 1) * cols + ix];

      let gx = hL - hR;
      let gy = hU - hD;

      // Apply inertia
      dirX = dirX * inertia + gx * (1 - inertia);
      dirY = dirY * inertia + gy * (1 - inertia);

      const len = Math.sqrt(dirX * dirX + dirY * dirY);
      if (len > 0.0001) {
        dirX /= len;
        dirY /= len;
      } else {
        // Random direction if flat
        const angle = Math.random() * Math.PI * 2;
        dirX = Math.cos(angle);
        dirY = Math.sin(angle);
      }

      const newX = x + dirX;
      const newY = y + dirY;

      const nix = Math.floor(newX);
      const niy = Math.floor(newY);
      if (nix < 0 || nix >= cols || niy < 0 || niy >= rows) break;

      const newH = heightmap[niy * cols + nix];
      const dh = newH - h;

      // Sediment capacity based on speed and slope
      const c = Math.max(-dh, 0.001) * speed * water * capacity;

      if (sediment > c || dh > 0) {
        // Deposit sediment
        const deposit = dh > 0
          ? Math.min(dh, sediment)
          : (sediment - c) * deposition;
        sediment -= deposit;
        heightmap[idx] += deposit;
      } else {
        // Erode terrain
        const erode = Math.min((c - sediment) * erosionRate, -dh);
        sediment += erode;
        heightmap[idx] -= erode;
        erosionMap[idx] += erode;
        totalErosion += erode;
      }

      speed = Math.sqrt(Math.max(0, speed * speed + dh * gravity));
      water *= (1 - evaporation);
      x = newX;
      y = newY;

      if (water < 0.01) break;
    }
  }

  // Wind erosion: gentle uniform removal from exposed surfaces
  function windErode() {
    const windStrength = 0.0002;
    const windDir = simAge * 0.00001; // slowly rotating wind
    const wx = Math.cos(windDir);
    const wy = Math.sin(windDir);

    for (let i = 0; i < 200; i++) {
      const x = Math.floor(Math.random() * (cols - 2)) + 1;
      const y = Math.floor(Math.random() * (rows - 2)) + 1;
      const idx = y * cols + x;

      // Check if the point is exposed (higher than windward neighbor)
      const windwardIdx = Math.floor(y - wy) * cols + Math.floor(x - wx);
      if (windwardIdx >= 0 && windwardIdx < cols * rows) {
        const exposure = heightmap[idx] - heightmap[windwardIdx];
        if (exposure > 0) {
          const removal = Math.min(exposure * windStrength, 0.0005);
          heightmap[idx] -= removal;
          erosionMap[idx] += removal;
          totalErosion += removal;

          // Deposit downwind
          const depositIdx = Math.floor(y + wy) * cols + Math.floor(x + wx);
          if (depositIdx >= 0 && depositIdx < cols * rows) {
            heightmap[depositIdx] += removal * 0.7;
          }
        }
      }
    }
  }

  // Mouse-driven erosion: concentrated rainfall at cursor
  function mouseErode() {
    if (mouseX < 0 || mouseY < 0) return;
    const cx = Math.floor(mouseX / scale);
    const cy = Math.floor(mouseY / scale);
    const radius = 25;
    const drops = mouseDown ? 12 : 4;

    for (let i = 0; i < drops; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * radius;
      const dx = Math.floor(cx + Math.cos(angle) * dist);
      const dy = Math.floor(cy + Math.sin(angle) * dist);
      if (dx >= 1 && dx < cols - 1 && dy >= 1 && dy < rows - 1) {
        const strength = mouseDown ? 1.5 : 0.6;
        erodeDroplet(dx, dy, strength);
      }
    }
  }

  function simulateStep() {
    // Natural rainfall: random droplets across the surface
    const rainDrops = 15;
    for (let i = 0; i < rainDrops; i++) {
      const x = Math.floor(Math.random() * (cols - 2)) + 1;
      const y = Math.floor(Math.random() * (rows - 2)) + 1;
      erodeDroplet(x, y, 0.4);
    }

    // Wind erosion every few frames
    windErode();

    // Mouse-driven erosion
    if (mouseX >= 0) {
      mouseErode();
    }

    simAge++;
  }

  function render() {
    // Map heightmap to pixels with strata coloring
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const idx = y * cols + x;
        const h = heightmap[idx];
        const eroded = erosionMap[idx];

        // Depth from original surface (more erosion = deeper)
        const depth = 1 - h;

        const color = getStrataColor(depth);

        // Add subtle shadow based on slope
        let shadow = 0;
        if (x > 0 && x < cols - 1 && y > 0 && y < rows - 1) {
          const hL = heightmap[idx - 1];
          const hR = heightmap[idx + 1];
          const hU = heightmap[(y - 1) * cols + x];
          const hD = heightmap[(y + 1) * cols + x];
          // Light from upper-left
          shadow = ((hL - hR) + (hU - hD)) * 60;
        }

        // Add texture variation based on erosion amount
        const erosionTint = Math.min(eroded * 8, 1);
        const texNoise = noise2D(x * 0.5, y * 0.5) * 3;

        let r = color.r + shadow + texNoise;
        let g = color.g + shadow + texNoise * 0.8;
        let b = color.b + shadow + texNoise * 0.5;

        // Slightly darken heavily eroded channels
        const channelDarken = Math.min(eroded * 2, 0.3);
        r *= (1 - channelDarken * 0.3);
        g *= (1 - channelDarken * 0.2);
        b *= (1 - channelDarken * 0.15);

        // Moisture in deep erosion channels (subtle blue tint)
        if (eroded > 0.05) {
          const moisture = Math.min((eroded - 0.05) * 3, 0.4);
          r -= moisture * 10;
          g -= moisture * 5;
          b += moisture * 8;
        }

        const pi = (y * cols + x) * 4;
        pixels[pi]     = Math.max(0, Math.min(255, r));
        pixels[pi + 1] = Math.max(0, Math.min(255, g));
        pixels[pi + 2] = Math.max(0, Math.min(255, b));
        pixels[pi + 3] = 255;
      }
    }

    if (!offCanvas || offCanvas.width !== cols || offCanvas.height !== rows) {
      offCanvas = document.createElement('canvas');
      offCanvas.width = cols;
      offCanvas.height = rows;
      offCtx = offCanvas.getContext('2d');
    }
    offCtx.putImageData(imageData, 0, 0);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(offCanvas, 0, 0, W, H);
  }

  function formatAge(ticks) {
    // Each tick is roughly 100 years
    const years = ticks * 100;
    if (years < 1000) return years.toLocaleString() + ' years';
    if (years < 1000000) return (years / 1000).toFixed(1) + ' thousand years';
    if (years < 1000000000) return (years / 1000000).toFixed(2) + ' million years';
    return (years / 1000000000).toFixed(2) + ' billion years';
  }

  function updateUI() {
    ageEl.textContent = formatAge(simAge);
  }

  let offCanvas, offCtx;

  function loop() {
    simulateStep();
    render();

    if (simAge % 10 === 0) {
      updateUI();
    }

    requestAnimationFrame(loop);
  }

  // Input handling
  function getPos(e) {
    if (e.touches && e.touches.length > 0) {
      return { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }
    return { x: e.clientX, y: e.clientY };
  }

  canvas.addEventListener('mousedown', function(e) {
    mouseDown = true;
    const pos = getPos(e);
    mouseX = pos.x;
    mouseY = pos.y;
    if (!hintHidden) {
      hintEl.classList.add('hidden');
      hintHidden = true;
    }
  });

  canvas.addEventListener('mousemove', function(e) {
    const pos = getPos(e);
    mouseX = pos.x;
    mouseY = pos.y;
    if (!hintHidden) {
      hintEl.classList.add('hidden');
      hintHidden = true;
    }
  });

  canvas.addEventListener('mouseup', function() {
    mouseDown = false;
  });

  canvas.addEventListener('mouseleave', function() {
    mouseDown = false;
    mouseX = -1;
    mouseY = -1;
  });

  canvas.addEventListener('touchstart', function(e) {
    e.preventDefault();
    mouseDown = true;
    const pos = getPos(e);
    mouseX = pos.x;
    mouseY = pos.y;
    if (!hintHidden) {
      hintEl.classList.add('hidden');
      hintHidden = true;
    }
  }, { passive: false });

  canvas.addEventListener('touchmove', function(e) {
    e.preventDefault();
    const pos = getPos(e);
    mouseX = pos.x;
    mouseY = pos.y;
  }, { passive: false });

  canvas.addEventListener('touchend', function() {
    mouseDown = false;
    mouseX = -1;
    mouseY = -1;
  });

  window.addEventListener('resize', function() {
    init();
  });

  init();
  loop();
})();
