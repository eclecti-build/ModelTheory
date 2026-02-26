(function () {
  'use strict';

  const canvas = document.getElementById('terrain');
  const ctx = canvas.getContext('2d');
  const clockEl = document.getElementById('clock');
  const cycleEl = document.getElementById('cycle-label');
  const grainsEl = document.getElementById('grains-lost');

  let W, H;
  let cols, rows;
  const CELL = 3;
  let heightMap = [];
  let sediment = [];
  let totalGrainsEroded = 0;
  let currentHour = -1;
  let cycleCount = 0;
  let lastSecond = -1;

  const palette = [
    [15, 15, 25],
    [25, 22, 35],
    [40, 32, 45],
    [60, 45, 50],
    [85, 60, 55],
    [110, 78, 60],
    [140, 100, 70],
    [170, 130, 85],
    [195, 160, 110],
    [215, 190, 145],
    [230, 215, 180],
    [240, 232, 210],
    [248, 244, 235],
  ];

  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
    cols = Math.ceil(W / CELL);
    rows = Math.ceil(H / CELL);
  }

  function seededRandom(seed) {
    let s = seed;
    return function () {
      s = (s * 1664525 + 1013904223) & 0xffffffff;
      return (s >>> 0) / 0xffffffff;
    };
  }

  function generateTerrain(seed) {
    const rng = seededRandom(seed);
    heightMap = new Float32Array(cols * rows);
    sediment = new Float32Array(cols * rows);

    for (let i = 0; i < cols * rows; i++) {
      heightMap[i] = 0;
    }

    const octaves = 6;
    const gradients = [];
    const permSize = 512;
    const perm = new Uint16Array(permSize);

    for (let o = 0; o < octaves; o++) {
      const gSize = 256;
      const g = [];
      for (let i = 0; i < gSize; i++) {
        const angle = rng() * Math.PI * 2;
        g.push([Math.cos(angle), Math.sin(angle)]);
      }
      gradients.push(g);

      const p = [];
      for (let i = 0; i < gSize; i++) p.push(i);
      for (let i = gSize - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [p[i], p[j]] = [p[j], p[i]];
      }
      for (let i = 0; i < permSize; i++) perm[i] = p[i % gSize];
    }

    function fade(t) {
      return t * t * t * (t * (t * 6 - 15) + 10);
    }

    function lerp(a, b, t) {
      return a + t * (b - a);
    }

    function dot2(g, x, y) {
      return g[0] * x + g[1] * y;
    }

    function perlinNoise(x, y, grads, p) {
      const gSize = grads.length;
      const xi = Math.floor(x) & (gSize - 1);
      const yi = Math.floor(y) & (gSize - 1);
      const xf = x - Math.floor(x);
      const yf = y - Math.floor(y);

      const u = fade(xf);
      const v = fade(yf);

      const g00 = grads[p[(xi + p[yi & 255]) & 255] & (gSize - 1)];
      const g10 = grads[p[((xi + 1) & (gSize - 1)) + p[yi & 255] & 255] & (gSize - 1)];
      const g01 = grads[p[(xi + p[((yi + 1) & (gSize - 1)) & 255]) & 255] & (gSize - 1)];
      const g11 = grads[p[((xi + 1) & (gSize - 1)) + p[((yi + 1) & (gSize - 1)) & 255] & 255] & (gSize - 1)];

      const n00 = dot2(g00, xf, yf);
      const n10 = dot2(g10, xf - 1, yf);
      const n01 = dot2(g01, xf, yf - 1);
      const n11 = dot2(g11, xf - 1, yf - 1);

      return lerp(lerp(n00, n10, u), lerp(n01, n11, u), v);
    }

    for (let o = 0; o < octaves; o++) {
      const freq = Math.pow(2, o) * 0.008;
      const amp = Math.pow(0.5, o);
      const grads = gradients[o];
      const p = [];
      for (let i = 0; i < permSize; i++) p.push(perm[i]);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const nx = c * freq;
          const ny = r * freq;
          heightMap[r * cols + c] += perlinNoise(nx, ny, grads, p) * amp;
        }
      }
    }

    let minH = Infinity, maxH = -Infinity;
    for (let i = 0; i < heightMap.length; i++) {
      if (heightMap[i] < minH) minH = heightMap[i];
      if (heightMap[i] > maxH) maxH = heightMap[i];
    }
    const range = maxH - minH || 1;
    for (let i = 0; i < heightMap.length; i++) {
      heightMap[i] = (heightMap[i] - minH) / range;
    }

    addRidges(rng);
    addBasins(rng);
  }

  function addRidges(rng) {
    const ridgeCount = 2 + Math.floor(rng() * 3);
    for (let r = 0; r < ridgeCount; r++) {
      const startX = rng() * cols;
      const startY = rng() * rows;
      const angle = rng() * Math.PI * 2;
      const length = Math.min(cols, rows) * (0.3 + rng() * 0.5);
      const width = 15 + rng() * 30;
      const height = 0.2 + rng() * 0.3;

      for (let t = 0; t < length; t++) {
        const cx = startX + Math.cos(angle) * t + Math.sin(t * 0.05) * 20;
        const cy = startY + Math.sin(angle) * t + Math.cos(t * 0.07) * 15;

        for (let dy = -width; dy <= width; dy++) {
          for (let dx = -width; dx <= width; dx++) {
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > width) continue;
            const ix = Math.round(cx + dx);
            const iy = Math.round(cy + dy);
            if (ix < 0 || ix >= cols || iy < 0 || iy >= rows) continue;
            const falloff = 1 - dist / width;
            const bump = falloff * falloff * height;
            heightMap[iy * cols + ix] = Math.min(1, heightMap[iy * cols + ix] + bump);
          }
        }
      }
    }
  }

  function addBasins(rng) {
    const basinCount = 1 + Math.floor(rng() * 2);
    for (let b = 0; b < basinCount; b++) {
      const cx = rng() * cols;
      const cy = rng() * rows;
      const radius = 30 + rng() * 60;
      const depth = 0.15 + rng() * 0.2;

      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist > radius) continue;
          const ix = Math.round(cx + dx);
          const iy = Math.round(cy + dy);
          if (ix < 0 || ix >= cols || iy < 0 || iy >= rows) continue;
          const falloff = 1 - dist / radius;
          const scoop = falloff * falloff * depth;
          heightMap[iy * cols + ix] = Math.max(0, heightMap[iy * cols + ix] - scoop);
        }
      }
    }
  }

  function getColor(h) {
    const t = Math.max(0, Math.min(1, h)) * (palette.length - 1);
    const i = Math.floor(t);
    const f = t - i;
    const c0 = palette[Math.min(i, palette.length - 1)];
    const c1 = palette[Math.min(i + 1, palette.length - 1)];
    return [
      Math.round(c0[0] + (c1[0] - c0[0]) * f),
      Math.round(c0[1] + (c1[1] - c0[1]) * f),
      Math.round(c0[2] + (c1[2] - c0[2]) * f),
    ];
  }

  function render() {
    const imageData = ctx.createImageData(W, H);
    const data = imageData.data;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const h = heightMap[r * cols + c];
        const s = sediment[r * cols + c];
        const combined = Math.min(1, h + s * 0.3);
        const [cr, cg, cb] = getColor(combined);

        let shade = 1.0;
        if (c > 0 && r > 0) {
          const dhdx = heightMap[r * cols + c] - heightMap[r * cols + (c - 1)];
          const dhdy = heightMap[r * cols + c] - heightMap[(r - 1) * cols + c];
          shade = 0.6 + 0.4 * Math.max(0, Math.min(1, 0.5 + dhdx * 3 - dhdy * 2));
        }

        const px0 = c * CELL;
        const py0 = r * CELL;
        const px1 = Math.min(px0 + CELL, W);
        const py1 = Math.min(py0 + CELL, H);

        for (let py = py0; py < py1; py++) {
          for (let px = px0; px < px1; px++) {
            const idx = (py * W + px) * 4;
            data[idx] = Math.round(cr * shade);
            data[idx + 1] = Math.round(cg * shade);
            data[idx + 2] = Math.round(cb * shade);
            data[idx + 3] = 255;
          }
        }
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }

  function erodeHydraulic(iterations) {
    const rng = Math.random;

    for (let iter = 0; iter < iterations; iter++) {
      let px = rng() * (cols - 2) + 1;
      let py = rng() * (rows - 2) + 1;
      let dx = 0, dy = 0;
      let speed = 1;
      let water = 1;
      let sedimentCarried = 0;
      const inertia = 0.3;
      const capacity = 8;
      const deposition = 0.02;
      const erosion = 0.03;
      const evaporation = 0.01;
      const gravity = 4;
      const maxSteps = 80;

      for (let step = 0; step < maxSteps; step++) {
        const xi = Math.floor(px);
        const yi = Math.floor(py);
        if (xi <= 0 || xi >= cols - 1 || yi <= 0 || yi >= rows - 1) break;

        const xf = px - xi;
        const yf = py - yi;

        const idx00 = yi * cols + xi;
        const idx10 = yi * cols + xi + 1;
        const idx01 = (yi + 1) * cols + xi;
        const idx11 = (yi + 1) * cols + xi + 1;

        const h00 = heightMap[idx00];
        const h10 = heightMap[idx10];
        const h01 = heightMap[idx01];
        const h11 = heightMap[idx11];

        const gx = (h10 - h00) * (1 - yf) + (h11 - h01) * yf;
        const gy = (h01 - h00) * (1 - xf) + (h11 - h10) * xf;

        dx = dx * inertia - gx * (1 - inertia);
        dy = dy * inertia - gy * (1 - inertia);

        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 0.0001) break;
        dx /= len;
        dy /= len;

        const newX = px + dx;
        const newY = py + dy;

        if (newX <= 0 || newX >= cols - 1 || newY <= 0 || newY >= rows - 1) break;

        const hOld = h00 * (1 - xf) * (1 - yf) + h10 * xf * (1 - yf) +
                     h01 * (1 - xf) * yf + h11 * xf * yf;

        const nxi = Math.floor(newX);
        const nyi = Math.floor(newY);
        const nxf = newX - nxi;
        const nyf = newY - nyi;
        const hNew = heightMap[nyi * cols + nxi] * (1 - nxf) * (1 - nyf) +
                     heightMap[nyi * cols + nxi + 1] * nxf * (1 - nyf) +
                     heightMap[(nyi + 1) * cols + nxi] * (1 - nxf) * nyf +
                     heightMap[(nyi + 1) * cols + nxi + 1] * nxf * nyf;

        const hDiff = hNew - hOld;
        const c = Math.max(-hDiff, 0) * speed * water * capacity;

        if (sedimentCarried > c || hDiff > 0) {
          const amount = hDiff > 0
            ? Math.min(hDiff, sedimentCarried)
            : (sedimentCarried - c) * deposition;

          heightMap[idx00] += amount * (1 - xf) * (1 - yf);
          heightMap[idx10] += amount * xf * (1 - yf);
          heightMap[idx01] += amount * (1 - xf) * yf;
          heightMap[idx11] += amount * xf * yf;
          sedimentCarried -= amount;
        } else {
          const amount = Math.min((c - sedimentCarried) * erosion, -hDiff);
          heightMap[idx00] -= amount * (1 - xf) * (1 - yf);
          heightMap[idx10] -= amount * xf * (1 - yf);
          heightMap[idx01] -= amount * (1 - xf) * yf;
          heightMap[idx11] -= amount * xf * yf;
          sedimentCarried += amount;
          totalGrainsEroded++;
        }

        speed = Math.sqrt(Math.max(0, speed * speed + hDiff * gravity));
        water *= (1 - evaporation);
        px = newX;
        py = newY;
      }
    }
  }

  function thermalErosion(iterations) {
    const talusAngle = 0.01;

    for (let iter = 0; iter < iterations; iter++) {
      const x = Math.floor(Math.random() * (cols - 2)) + 1;
      const y = Math.floor(Math.random() * (rows - 2)) + 1;
      const idx = y * cols + x;
      const h = heightMap[idx];

      const neighbors = [
        [-1, -1], [0, -1], [1, -1],
        [-1, 0],           [1, 0],
        [-1, 1],  [0, 1],  [1, 1],
      ];

      let maxDiff = 0;
      let totalDiff = 0;
      const diffs = [];

      for (const [ndx, ndy] of neighbors) {
        const ni = (y + ndy) * cols + (x + ndx);
        const diff = h - heightMap[ni];
        if (diff > talusAngle) {
          totalDiff += diff;
          if (diff > maxDiff) maxDiff = diff;
        }
        diffs.push(diff > talusAngle ? diff : 0);
      }

      if (totalDiff > 0) {
        const amount = maxDiff * 0.5;
        heightMap[idx] -= amount;
        totalGrainsEroded++;

        for (let n = 0; n < neighbors.length; n++) {
          if (diffs[n] > 0) {
            const [ndx, ndy] = neighbors[n];
            const ni = (y + ndy) * cols + (x + ndx);
            heightMap[ni] += amount * (diffs[n] / totalDiff);
            sediment[ni] += amount * (diffs[n] / totalDiff) * 0.1;
          }
        }
      }
    }
  }

  function windErosion(iterations, windAngle) {
    const windX = Math.cos(windAngle);
    const windY = Math.sin(windAngle);

    for (let iter = 0; iter < iterations; iter++) {
      const x = Math.floor(Math.random() * (cols - 4)) + 2;
      const y = Math.floor(Math.random() * (rows - 4)) + 2;
      const idx = y * cols + x;
      const h = heightMap[idx];

      if (h < 0.15) continue;

      const exposure = Math.max(0,
        h - heightMap[y * cols + x - Math.sign(windX)] * 0.5 -
        heightMap[(y - Math.sign(windY)) * cols + x] * 0.5
      );

      if (exposure > 0.01) {
        const amount = Math.min(exposure * 0.003, h * 0.01);
        heightMap[idx] -= amount;
        totalGrainsEroded++;

        const depositX = Math.round(x + windX * (3 + Math.random() * 5));
        const depositY = Math.round(y + windY * (3 + Math.random() * 5));
        if (depositX >= 0 && depositX < cols && depositY >= 0 && depositY < rows) {
          const di = depositY * cols + depositX;
          sediment[di] += amount * 0.7;
        }
      }
    }
  }

  function decaySediment() {
    for (let i = 0; i < sediment.length; i++) {
      if (sediment[i] > 0) {
        const transfer = sediment[i] * 0.02;
        heightMap[i] += transfer;
        sediment[i] -= transfer;
        if (sediment[i] < 0.0001) sediment[i] = 0;
      }
    }
  }

  function formatTime(d) {
    const h = String(d.getHours()).padStart(2, '0');
    const m = String(d.getMinutes()).padStart(2, '0');
    const s = String(d.getSeconds()).padStart(2, '0');
    return h + ':' + m + ':' + s;
  }

  function formatGrains(n) {
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return String(n);
  }

  function tick() {
    const now = new Date();
    const hour = now.getHours();
    const minute = now.getMinutes();
    const second = now.getSeconds();

    if (hour !== currentHour) {
      currentHour = hour;
      cycleCount++;
      totalGrainsEroded = 0;
      const seed = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
      generateTerrain(seed * 100 + hour);
    }

    if (second !== lastSecond) {
      lastSecond = second;

      const erosionIntensity = minute / 59;
      const baseDroplets = 15 + Math.floor(erosionIntensity * 60);
      erodeHydraulic(baseDroplets);

      const thermalRate = 10 + Math.floor(erosionIntensity * 40);
      thermalErosion(thermalRate);

      const windAngle = (minute / 60) * Math.PI * 2 + hour;
      const windRate = Math.floor(erosionIntensity * 25);
      if (windRate > 0) windErosion(windRate, windAngle);

      decaySediment();
    }

    clockEl.textContent = formatTime(now);
    cycleEl.textContent = 'cycle ' + cycleCount;
    grainsEl.textContent = formatGrains(totalGrainsEroded);

    render();
    requestAnimationFrame(tick);
  }

  function init() {
    resize();
    window.addEventListener('resize', function () {
      resize();
      const now = new Date();
      const seed = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
      generateTerrain(seed * 100 + now.getHours());
    });

    const now = new Date();
    currentHour = now.getHours();
    cycleCount = 1;
    const seed = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
    generateTerrain(seed * 100 + currentHour);

    requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
