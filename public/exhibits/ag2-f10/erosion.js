(function () {
  'use strict';

  const canvas = document.getElementById('terrain');
  const ctx = canvas.getContext('2d');

  const GRID = 256;
  const DROPS_PER_FRAME = { low: 200, med: 600, high: 1400 };
  const DROP_LIFETIME = 60;
  const SEDIMENT_CAPACITY = 0.012;
  const DEPOSITION_RATE = 0.15;
  const EROSION_RATE = 0.3;
  const EVAPORATION = 0.015;
  const GRAVITY = 4.0;
  const INERTIA = 0.15;
  const MIN_SLOPE = 0.005;

  let heightmap = new Float32Array(GRID * GRID);
  let waterAccum = new Float32Array(GRID * GRID);
  let sedimentAccum = new Float32Array(GRID * GRID);
  let paused = false;
  let rainLevel = 'med';
  let year = 0;
  let frameCount = 0;
  let imageData;
  let mouseDown = false;
  let mouseX = 0;
  let mouseY = 0;

  function idx(x, y) {
    return y * GRID + x;
  }

  function generateTerrain() {
    heightmap.fill(0);
    waterAccum.fill(0);
    sedimentAccum.fill(0);
    year = 0;
    frameCount = 0;

    const octaves = 6;
    const persistence = 0.5;
    const lacunarity = 2.0;
    const baseScale = 4.0;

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

    const gradients = [
      [1,1],[-1,1],[1,-1],[-1,-1],
      [1,0],[-1,0],[0,1],[0,-1]
    ];

    function grad(hash, x, y) {
      const g = gradients[hash & 7];
      return g[0] * x + g[1] * y;
    }

    function perlin(px, py) {
      const xi = Math.floor(px) & 255;
      const yi = Math.floor(py) & 255;
      const xf = px - Math.floor(px);
      const yf = py - Math.floor(py);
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

    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        let amp = 1.0;
        let freq = baseScale;
        let val = 0;
        let maxAmp = 0;
        for (let o = 0; o < octaves; o++) {
          val += amp * perlin(x / GRID * freq, y / GRID * freq);
          maxAmp += amp;
          amp *= persistence;
          freq *= lacunarity;
        }
        val = (val / maxAmp + 1) * 0.5;

        const cx = x / GRID - 0.5;
        const cy = y / GRID - 0.5;
        const dist = Math.sqrt(cx * cx + cy * cy) * 2;
        const falloff = Math.max(0, 1 - dist * dist);
        val *= falloff * 0.7 + 0.3;

        heightmap[idx(x, y)] = val;
      }
    }
  }

  function getGradient(px, py) {
    const ix = Math.floor(px);
    const iy = Math.floor(py);
    const fx = px - ix;
    const fy = py - iy;

    if (ix < 0 || ix >= GRID - 1 || iy < 0 || iy >= GRID - 1) {
      return { dx: 0, dy: 0, h: 0 };
    }

    const h00 = heightmap[idx(ix, iy)];
    const h10 = heightmap[idx(ix + 1, iy)];
    const h01 = heightmap[idx(ix, iy + 1)];
    const h11 = heightmap[idx(ix + 1, iy + 1)];

    const dx = (h10 - h00) * (1 - fy) + (h11 - h01) * fy;
    const dy = (h01 - h00) * (1 - fx) + (h11 - h10) * fx;
    const h = h00 * (1 - fx) * (1 - fy) + h10 * fx * (1 - fy) +
              h01 * (1 - fx) * fy + h11 * fx * fy;

    return { dx, dy, h };
  }

  function deposit(px, py, amount) {
    const ix = Math.floor(px);
    const iy = Math.floor(py);
    if (ix < 0 || ix >= GRID - 1 || iy < 0 || iy >= GRID - 1) return;
    const fx = px - ix;
    const fy = py - iy;
    heightmap[idx(ix, iy)] += amount * (1 - fx) * (1 - fy);
    heightmap[idx(ix + 1, iy)] += amount * fx * (1 - fy);
    heightmap[idx(ix, iy + 1)] += amount * (1 - fx) * fy;
    heightmap[idx(ix + 1, iy + 1)] += amount * fx * fy;
  }

  function erode(px, py, amount) {
    deposit(px, py, -amount);
  }

  function simulateDroplet(startX, startY) {
    let x = startX;
    let y = startY;
    let dx = 0;
    let dy = 0;
    let sediment = 0;
    let water = 1;
    let speed = 1;

    for (let step = 0; step < DROP_LIFETIME; step++) {
      const grad = getGradient(x, y);
      const oldH = grad.h;

      dx = dx * INERTIA - grad.dx * (1 - INERTIA);
      dy = dy * INERTIA - grad.dy * (1 - INERTIA);

      const len = Math.sqrt(dx * dx + dy * dy);
      if (len > 0) {
        dx /= len;
        dy /= len;
      } else {
        dx = Math.random() * 2 - 1;
        dy = Math.random() * 2 - 1;
      }

      const newX = x + dx;
      const newY = y + dy;

      if (newX < 1 || newX >= GRID - 2 || newY < 1 || newY >= GRID - 2) {
        break;
      }

      const newGrad = getGradient(newX, newY);
      const newH = newGrad.h;
      const heightDiff = newH - oldH;

      const capacity = Math.max(-heightDiff, MIN_SLOPE) * speed * water * SEDIMENT_CAPACITY;

      if (sediment > capacity || heightDiff > 0) {
        const depositAmount = heightDiff > 0
          ? Math.min(heightDiff, sediment)
          : (sediment - capacity) * DEPOSITION_RATE;
        sediment -= depositAmount;
        deposit(x, y, depositAmount);

        const pix = Math.floor(x);
        const piy = Math.floor(y);
        if (pix >= 0 && pix < GRID && piy >= 0 && piy < GRID) {
          sedimentAccum[idx(pix, piy)] += depositAmount * 2;
        }
      } else {
        const erodeAmount = Math.min((capacity - sediment) * EROSION_RATE, -heightDiff);
        sediment += erodeAmount;
        erode(x, y, erodeAmount);
      }

      const pix = Math.floor(x);
      const piy = Math.floor(y);
      if (pix >= 0 && pix < GRID && piy >= 0 && piy < GRID) {
        waterAccum[idx(pix, piy)] += water * 0.3;
      }

      speed = Math.sqrt(Math.max(speed * speed + heightDiff * GRAVITY, 0.01));
      water *= (1 - EVAPORATION);

      x = newX;
      y = newY;
    }
  }

  function simulateStep() {
    const drops = DROPS_PER_FRAME[rainLevel];

    for (let i = 0; i < drops; i++) {
      let sx, sy;
      if (mouseDown && Math.random() < 0.4) {
        const scaleX = GRID / canvas.width;
        const scaleY = GRID / canvas.height;
        sx = mouseX * scaleX + (Math.random() - 0.5) * 20;
        sy = mouseY * scaleY + (Math.random() - 0.5) * 20;
        sx = Math.max(2, Math.min(GRID - 3, sx));
        sy = Math.max(2, Math.min(GRID - 3, sy));
      } else {
        sx = Math.random() * (GRID - 4) + 2;
        sy = Math.random() * (GRID - 4) + 2;
      }
      simulateDroplet(sx, sy);
    }

    for (let i = 0; i < waterAccum.length; i++) {
      waterAccum[i] *= 0.97;
      sedimentAccum[i] *= 0.985;
    }
  }

  function heightToColor(h, water, sed) {
    const colors = [
      { h: 0.0,  r: 26,  g: 58,  b: 42 },
      { h: 0.15, r: 35,  g: 80,  b: 50 },
      { h: 0.3,  r: 65,  g: 110, b: 55 },
      { h: 0.42, r: 107, g: 138, b: 74 },
      { h: 0.55, r: 196, g: 168, b: 85 },
      { h: 0.65, r: 176, g: 112, b: 64 },
      { h: 0.75, r: 138, g: 85,  b: 53 },
      { h: 0.85, r: 106, g: 64,  b: 48 },
      { h: 1.0,  r: 232, g: 220, b: 208 },
    ];

    h = Math.max(0, Math.min(1, h));

    let i = 0;
    while (i < colors.length - 2 && colors[i + 1].h < h) i++;
    const c0 = colors[i];
    const c1 = colors[i + 1];
    const t = (h - c0.h) / (c1.h - c0.h);

    let r = c0.r + (c1.r - c0.r) * t;
    let g = c0.g + (c1.g - c0.g) * t;
    let b = c0.b + (c1.b - c0.b) * t;

    const waterBlend = Math.min(water * 0.08, 0.5);
    r = r * (1 - waterBlend) + 40 * waterBlend;
    g = g * (1 - waterBlend) + 80 * waterBlend;
    b = b * (1 - waterBlend) + 160 * waterBlend;

    const sedBlend = Math.min(sed * 0.05, 0.35);
    r = r * (1 - sedBlend) + 180 * sedBlend;
    g = g * (1 - sedBlend) + 155 * sedBlend;
    b = b * (1 - sedBlend) + 110 * sedBlend;

    return { r: Math.round(r), g: Math.round(g), b: Math.round(b) };
  }

  function computeShading(x, y) {
    if (x < 1 || x >= GRID - 1 || y < 1 || y >= GRID - 1) return 0;
    const l = heightmap[idx(x - 1, y)];
    const r = heightmap[idx(x + 1, y)];
    const u = heightmap[idx(x, y - 1)];
    const d = heightmap[idx(x, y + 1)];
    const nx = (l - r) * 0.5;
    const ny = (u - d) * 0.5;
    const nz = 0.08;
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);

    const lx = -0.5, ly = -0.7, lz = 0.6;
    const ll = Math.sqrt(lx * lx + ly * ly + lz * lz);
    const dot = (nx / len) * (lx / ll) + (ny / len) * (ly / ll) + (nz / len) * (lz / ll);
    return dot;
  }

  function render() {
    const w = canvas.width;
    const h = canvas.height;

    if (!imageData || imageData.width !== w || imageData.height !== h) {
      imageData = ctx.createImageData(w, h);
    }

    const data = imageData.data;
    const scaleX = GRID / w;
    const scaleY = GRID / h;

    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const gx = Math.min(Math.floor(px * scaleX), GRID - 1);
        const gy = Math.min(Math.floor(py * scaleY), GRID - 1);
        const i = idx(gx, gy);

        const hVal = heightmap[i];
        const wVal = waterAccum[i];
        const sVal = sedimentAccum[i];

        const color = heightToColor(hVal, wVal, sVal);
        const shade = computeShading(gx, gy);

        const brightness = 0.6 + shade * 0.5;
        const r = Math.max(0, Math.min(255, color.r * brightness));
        const g = Math.max(0, Math.min(255, color.g * brightness));
        const b = Math.max(0, Math.min(255, color.b * brightness));

        const off = (py * w + px) * 4;
        data[off] = r;
        data[off + 1] = g;
        data[off + 2] = b;
        data[off + 3] = 255;
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const maxDim = 512;
    const w = Math.min(window.innerWidth * dpr, maxDim);
    const h = Math.min(window.innerHeight * dpr, maxDim);
    canvas.width = w;
    canvas.height = h;
    imageData = null;
  }

  function updateUI() {
    const ageEl = document.getElementById('age');
    const rainEl = document.getElementById('rainfall');
    ageEl.textContent = 'Year ' + Math.floor(year).toLocaleString();
    rainEl.textContent = 'Rainfall: ' + rainLevel;
  }

  function loop() {
    if (!paused) {
      simulateStep();
      year += rainLevel === 'low' ? 5 : rainLevel === 'med' ? 15 : 40;
      frameCount++;
    }
    render();
    if (frameCount % 10 === 0) updateUI();
    requestAnimationFrame(loop);
  }

  // Controls
  const btnRain = document.getElementById('btn-rain');
  const btnReset = document.getElementById('btn-reset');
  const btnPause = document.getElementById('btn-pause');

  btnRain.addEventListener('click', function () {
    if (rainLevel === 'low') { rainLevel = 'med'; btnRain.textContent = 'Rain: Med'; }
    else if (rainLevel === 'med') { rainLevel = 'high'; btnRain.textContent = 'Rain: High'; }
    else { rainLevel = 'low'; btnRain.textContent = 'Rain: Low'; }
    updateUI();
  });

  btnReset.addEventListener('click', function () {
    generateTerrain();
    updateUI();
  });

  btnPause.addEventListener('click', function () {
    paused = !paused;
    btnPause.textContent = paused ? 'Resume' : 'Pause';
  });

  canvas.addEventListener('mousedown', function (e) {
    mouseDown = true;
    mouseX = e.offsetX;
    mouseY = e.offsetY;
  });
  canvas.addEventListener('mousemove', function (e) {
    mouseX = e.offsetX;
    mouseY = e.offsetY;
  });
  canvas.addEventListener('mouseup', function () { mouseDown = false; });
  canvas.addEventListener('mouseleave', function () { mouseDown = false; });

  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    mouseDown = true;
    const rect = canvas.getBoundingClientRect();
    mouseX = e.touches[0].clientX - rect.left;
    mouseY = e.touches[0].clientY - rect.top;
  }, { passive: false });
  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    mouseX = e.touches[0].clientX - rect.left;
    mouseY = e.touches[0].clientY - rect.top;
  }, { passive: false });
  canvas.addEventListener('touchend', function () { mouseDown = false; });

  window.addEventListener('resize', resize);

  resize();
  generateTerrain();
  updateUI();
  loop();
})();
