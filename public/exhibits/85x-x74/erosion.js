(function () {
  'use strict';

  const SIZE = 512;
  const DROPS_PER_FRAME = 800;
  const EVAPORATE = 0.02;
  const DEPOSIT = 0.08;
  const EROSION_RATE = 0.35;
  const GRAVITY = 6.0;
  const MIN_SLOPE = 0.01;
  const INERTIA = 0.3;
  const CAPACITY_FACTOR = 12.0;
  const MAX_LIFETIME = 80;
  const INITIAL_WATER = 1.0;
  const INITIAL_SPEED = 1.0;

  const canvas = document.getElementById('terrain');
  const ctx = canvas.getContext('2d');
  const ageEl = document.getElementById('age');

  const RENDER_SIZE = 512;
  let width, height, scale;
  let heightmap, sediment;
  let offscreen, offCtx, imageData, pixels;
  let frame = 0;
  let simYears = 0;
  let dragStartX = 0, dragStartY = 0;
  let lightAz = 315, lightEl = 40;
  let dragging = false;

  // Color palette: earth tones from deep valley to high ridge
  const palette = buildPalette();

  function buildPalette() {
    const stops = [
      { t: 0.0,  r: 30,  g: 45,  b: 50  },  // deep water/valley
      { t: 0.12, r: 50,  g: 65,  b: 55  },  // dark lowland
      { t: 0.25, r: 85,  g: 95,  b: 60  },  // lowland green
      { t: 0.4,  r: 130, g: 120, b: 80  },  // dry grassland
      { t: 0.55, r: 155, g: 135, b: 95  },  // tawny earth
      { t: 0.7,  r: 140, g: 120, b: 100 },  // rocky
      { t: 0.85, r: 170, g: 160, b: 150 },  // high stone
      { t: 1.0,  r: 220, g: 215, b: 205 },  // snow/peak
    ];

    const lut = new Uint8Array(256 * 3);
    for (let i = 0; i < 256; i++) {
      const t = i / 255;
      let lo = 0;
      for (let s = 0; s < stops.length - 1; s++) {
        if (t >= stops[s].t && t <= stops[s + 1].t) { lo = s; break; }
      }
      const seg = stops[lo], next = stops[lo + 1];
      const f = (t - seg.t) / (next.t - seg.t);
      const sm = f * f * (3 - 2 * f); // smoothstep
      lut[i * 3]     = seg.r + (next.r - seg.r) * sm;
      lut[i * 3 + 1] = seg.g + (next.g - seg.g) * sm;
      lut[i * 3 + 2] = seg.b + (next.b - seg.b) * sm;
    }
    return lut;
  }

  function init() {
    resize();
    generateTerrain();
    sediment = new Float32Array(SIZE * SIZE);
    window.addEventListener('resize', resize);
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
    requestAnimationFrame(loop);
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width;
    canvas.height = height;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    scale = Math.min(width, height) / SIZE;

    if (!offscreen) {
      offscreen = document.createElement('canvas');
      offscreen.width = RENDER_SIZE;
      offscreen.height = RENDER_SIZE;
      offCtx = offscreen.getContext('2d');
      imageData = offCtx.createImageData(RENDER_SIZE, RENDER_SIZE);
      pixels = imageData.data;
    }
  }

  function generateTerrain() {
    heightmap = new Float32Array(SIZE * SIZE);

    // Multi-octave simplex-like noise via diamond-square with perturbation
    // Using a simpler approach: layered sine waves + noise for interesting terrain
    const rng = mulberry32(Date.now() & 0xFFFFFFFF);

    // Base heightmap from diamond-square
    const ds = diamondSquare(SIZE, rng);
    for (let i = 0; i < SIZE * SIZE; i++) {
      heightmap[i] = ds[i];
    }

    // Add ridged noise for mountain features
    const freq1 = 4 + rng() * 4;
    const freq2 = 8 + rng() * 8;
    const phase1x = rng() * Math.PI * 2;
    const phase1y = rng() * Math.PI * 2;
    const phase2x = rng() * Math.PI * 2;
    const phase2y = rng() * Math.PI * 2;

    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const idx = y * SIZE + x;
        const nx = x / SIZE, ny = y / SIZE;

        // Ridged multifractal-like contribution
        const v1 = Math.sin(nx * freq1 * Math.PI * 2 + phase1x) *
                    Math.cos(ny * freq1 * Math.PI * 2 + phase1y);
        const ridge = 1.0 - Math.abs(v1);
        const ridged = ridge * ridge * 0.3;

        const v2 = Math.sin(nx * freq2 * Math.PI * 2 + phase2x) *
                    Math.sin(ny * freq2 * Math.PI * 2 + phase2y) * 0.1;

        heightmap[idx] = heightmap[idx] * 0.7 + ridged + v2;

        // Gentle bowl: lower the edges so water flows inward then out
        const cx = nx - 0.5, cy = ny - 0.5;
        const dist = Math.sqrt(cx * cx + cy * cy) * 2;
        const bowl = Math.max(0, dist - 0.3) * 0.6;
        heightmap[idx] -= bowl * bowl;
      }
    }

    // Normalize to 0..1
    let mn = Infinity, mx = -Infinity;
    for (let i = 0; i < SIZE * SIZE; i++) {
      if (heightmap[i] < mn) mn = heightmap[i];
      if (heightmap[i] > mx) mx = heightmap[i];
    }
    const range = mx - mn || 1;
    for (let i = 0; i < SIZE * SIZE; i++) {
      heightmap[i] = (heightmap[i] - mn) / range;
    }
  }

  // Simple PRNG
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = t + Math.imul(t ^ (t >>> 7), 61 | t) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Diamond-square algorithm
  function diamondSquare(size, rng) {
    const map = new Float32Array(size * size);
    const get = (x, y) => map[((y % size + size) % size) * size + ((x % size + size) % size)];
    const set = (x, y, v) => { map[((y % size + size) % size) * size + ((x % size + size) % size)] = v; };

    // Seed corners
    set(0, 0, rng());
    set(size - 1, 0, rng());
    set(0, size - 1, rng());
    set(size - 1, size - 1, rng());

    let step = size - 1;
    let roughness = 0.55;

    while (step > 1) {
      const half = step >> 1;

      // Diamond step
      for (let y = half; y < size; y += step) {
        for (let x = half; x < size; x += step) {
          const avg = (get(x - half, y - half) + get(x + half, y - half) +
                       get(x - half, y + half) + get(x + half, y + half)) / 4;
          set(x, y, avg + (rng() - 0.5) * roughness);
        }
      }

      // Square step
      for (let y = 0; y < size; y += half) {
        for (let x = ((y / half) % 2 === 0 ? half : 0); x < size; x += step) {
          const avg = (get(x, y - half) + get(x, y + half) +
                       get(x - half, y) + get(x + half, y)) / 4;
          set(x, y, avg + (rng() - 0.5) * roughness);
        }
      }

      roughness *= 0.5;
      step = half;
    }

    return map;
  }

  // --- Hydraulic erosion ---
  function erode() {
    const rng = Math.random;
    for (let d = 0; d < DROPS_PER_FRAME; d++) {
      let px = rng() * (SIZE - 2) + 1;
      let py = rng() * (SIZE - 2) + 1;
      let dx = 0, dy = 0;
      let water = INITIAL_WATER;
      let speed = INITIAL_SPEED;
      let carried = 0;

      for (let life = 0; life < MAX_LIFETIME; life++) {
        const ix = Math.floor(px), iy = Math.floor(py);
        if (ix < 1 || ix >= SIZE - 2 || iy < 1 || iy >= SIZE - 2) break;

        const fx = px - ix, fy = py - iy;
        const idx00 = iy * SIZE + ix;
        const idx10 = idx00 + 1;
        const idx01 = idx00 + SIZE;
        const idx11 = idx00 + SIZE + 1;

        const h00 = heightmap[idx00];
        const h10 = heightmap[idx10];
        const h01 = heightmap[idx01];
        const h11 = heightmap[idx11];

        // Bilinear height
        const h = h00 * (1 - fx) * (1 - fy) + h10 * fx * (1 - fy) +
                  h01 * (1 - fx) * fy + h11 * fx * fy;

        // Gradient
        const gx = (h10 - h00) * (1 - fy) + (h11 - h01) * fy;
        const gy = (h01 - h00) * (1 - fx) + (h11 - h10) * fx;

        // Update direction with inertia
        dx = dx * INERTIA - gx * (1 - INERTIA);
        dy = dy * INERTIA - gy * (1 - INERTIA);

        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 1e-8) break;
        dx /= len;
        dy /= len;

        const npx = px + dx;
        const npy = py + dy;

        if (npx < 1 || npx >= SIZE - 2 || npy < 1 || npy >= SIZE - 2) break;

        // New height
        const nix = Math.floor(npx), niy = Math.floor(npy);
        const nfx = npx - nix, nfy = npy - niy;
        const ni00 = niy * SIZE + nix;
        const nh = heightmap[ni00] * (1 - nfx) * (1 - nfy) +
                   heightmap[ni00 + 1] * nfx * (1 - nfy) +
                   heightmap[ni00 + SIZE] * (1 - nfx) * nfy +
                   heightmap[ni00 + SIZE + 1] * nfx * nfy;

        const dh = nh - h;

        // Capacity based on slope, speed, water
        const slope = Math.max(-dh, MIN_SLOPE);
        const capacity = slope * speed * water * CAPACITY_FACTOR;

        if (carried > capacity || dh > 0) {
          // Deposit
          const depositAmt = (dh > 0)
            ? Math.min(dh, carried)
            : (carried - capacity) * DEPOSIT;

          heightmap[idx00] += depositAmt * (1 - fx) * (1 - fy);
          heightmap[idx10] += depositAmt * fx * (1 - fy);
          heightmap[idx01] += depositAmt * (1 - fx) * fy;
          heightmap[idx11] += depositAmt * fx * fy;
          carried -= depositAmt;
        } else {
          // Erode
          const erodeAmt = Math.min((capacity - carried) * EROSION_RATE, -dh);

          heightmap[idx00] -= erodeAmt * (1 - fx) * (1 - fy);
          heightmap[idx10] -= erodeAmt * fx * (1 - fy);
          heightmap[idx01] -= erodeAmt * (1 - fx) * fy;
          heightmap[idx11] -= erodeAmt * fx * fy;
          carried += erodeAmt;
        }

        speed = Math.sqrt(Math.max(speed * speed + dh * GRAVITY, 0.01));
        water *= (1 - EVAPORATE);
        px = npx;
        py = npy;
      }
    }
  }

  // --- Rendering ---
  function render() {
    const RS = RENDER_SIZE;
    const data = pixels;

    const azRad = lightAz * Math.PI / 180;
    const elRad = lightEl * Math.PI / 180;
    const lx = Math.cos(elRad) * Math.sin(azRad);
    const ly = -Math.cos(elRad) * Math.cos(azRad);
    const lz = Math.sin(elRad);

    const mapScale = SIZE / RS;
    const ambientStrength = 0.25;
    const diffuseStrength = 0.7;
    const specStrength = 0.15;

    const hzLen = Math.sqrt(lx * lx + ly * ly + (lz + 1) * (lz + 1));
    const hlx = lx / hzLen, hly = ly / hzLen, hlz = (lz + 1) / hzLen;

    for (let py = 0; py < RS; py++) {
      const hy = py * mapScale;
      const iy = Math.min(Math.floor(hy), SIZE - 2);

      for (let px = 0; px < RS; px++) {
        const hx = px * mapScale;
        const ix = Math.min(Math.floor(hx), SIZE - 2);

        const idx = iy * SIZE + ix;
        const h = heightmap[idx];

        const xm = ix > 0 ? heightmap[idx - 1] : h;
        const xp = ix < SIZE - 2 ? heightmap[idx + 1] : h;
        const ym = iy > 0 ? heightmap[idx - SIZE] : h;
        const yp = iy < SIZE - 2 ? heightmap[idx + SIZE] : h;

        const dzdx = (xp - xm) * 0.5;
        const dzdy = (yp - ym) * 0.5;

        const heightScale = 3.0;
        const nx = -dzdx * heightScale;
        const ny = -dzdy * heightScale;
        const nz = 1.0;
        const nLen = Math.sqrt(nx * nx + ny * ny + nz * nz);
        const invLen = 1.0 / nLen;
        const nnx = nx * invLen, nny = ny * invLen, nnz = nz * invLen;

        const dot = nnx * lx + nny * ly + nnz * lz;
        const diffuse = Math.max(0, dot) * diffuseStrength;

        const specDot = Math.max(0, nnx * hlx + nny * hly + nnz * hlz);
        const spec = Math.pow(specDot, 32) * specStrength;

        const light = ambientStrength + diffuse + spec;

        const ci = Math.max(0, Math.min(255, Math.floor(h * 255)));
        const cr = palette[ci * 3];
        const cg = palette[ci * 3 + 1];
        const cb = palette[ci * 3 + 2];

        const pidx = (py * RS + px) * 4;
        data[pidx]     = Math.min(255, cr * light) | 0;
        data[pidx + 1] = Math.min(255, cg * light) | 0;
        data[pidx + 2] = Math.min(255, cb * light) | 0;
        data[pidx + 3] = 255;
      }
    }

    offCtx.putImageData(imageData, 0, 0);
    ctx.drawImage(offscreen, 0, 0, width, height);
  }

  // --- Interaction: drag to change light angle ---
  function onMouseDown(e) {
    dragging = true;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
  }
  function onMouseMove(e) {
    if (!dragging) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    lightAz = (lightAz + dx * 0.5) % 360;
    lightEl = Math.max(5, Math.min(80, lightEl - dy * 0.3));
    dragStartX = e.clientX;
    dragStartY = e.clientY;
  }
  function onMouseUp() { dragging = false; }

  function onTouchStart(e) {
    e.preventDefault();
    const t = e.touches[0];
    dragging = true;
    dragStartX = t.clientX;
    dragStartY = t.clientY;
  }
  function onTouchMove(e) {
    e.preventDefault();
    if (!dragging) return;
    const t = e.touches[0];
    const dx = t.clientX - dragStartX;
    const dy = t.clientY - dragStartY;
    lightAz = (lightAz + dx * 0.5) % 360;
    lightEl = Math.max(5, Math.min(80, lightEl - dy * 0.3));
    dragStartX = t.clientX;
    dragStartY = t.clientY;
  }
  function onTouchEnd() { dragging = false; }

  // --- Main loop ---
  function loop() {
    erode();
    frame++;

    // Each frame ~= 500 years of geological time
    simYears += 500;
    if (frame % 6 === 0) {
      const formatted = simYears >= 1000000
        ? (simYears / 1000000).toFixed(1) + 'M'
        : simYears >= 1000
        ? (simYears / 1000).toFixed(0) + 'k'
        : String(simYears);
      ageEl.textContent = formatted;
    }

    render();
    requestAnimationFrame(loop);
  }

  init();
})();
