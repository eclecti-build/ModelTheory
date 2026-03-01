(function () {
  'use strict';

  const canvas = document.getElementById('terrain');
  const ctx = canvas.getContext('2d');
  const ageEl = document.getElementById('age');
  const btnReset = document.getElementById('btn-reset');
  const btnPause = document.getElementById('btn-pause');
  const btnRain = document.getElementById('btn-rain');

  // Simulation grid size (independent of canvas pixel size)
  const W = 256;
  const H = 256;

  let heightmap, water, sediment, velocity;
  let drops = [];
  let paused = false;
  let showRain = true;
  let simAge = 0;
  let frameCount = 0;

  // Color palette for terrain elevation
  const terrainColors = [
    { h: 0.00, r: 30,  g: 40,  b: 50  },  // deep basin
    { h: 0.15, r: 50,  g: 65,  b: 55  },  // low valley
    { h: 0.30, r: 85,  g: 100, b: 70  },  // lowland
    { h: 0.45, r: 140, g: 135, b: 95  },  // mid slope
    { h: 0.60, r: 170, g: 155, b: 120 },  // upper slope
    { h: 0.75, r: 190, g: 180, b: 165 },  // highland
    { h: 0.90, r: 210, g: 205, b: 200 },  // near peak
    { h: 1.00, r: 240, g: 238, b: 235 },  // peak
  ];

  function lerpColor(a, b, t) {
    return {
      r: a.r + (b.r - a.r) * t,
      g: a.g + (b.g - a.g) * t,
      b: a.b + (b.b - a.b) * t,
    };
  }

  function getTerrainColor(h) {
    h = Math.max(0, Math.min(1, h));
    for (let i = 1; i < terrainColors.length; i++) {
      if (h <= terrainColors[i].h) {
        const prev = terrainColors[i - 1];
        const next = terrainColors[i];
        const t = (h - prev.h) / (next.h - prev.h);
        return lerpColor(prev, next, t);
      }
    }
    const last = terrainColors[terrainColors.length - 1];
    return { r: last.r, g: last.g, b: last.b };
  }

  // Simple 2D noise via diamond-square
  function generateTerrain() {
    heightmap = new Float32Array(W * H);
    water = new Float32Array(W * H);
    sediment = new Float32Array(W * H);
    velocity = new Float32Array(W * H);
    drops = [];
    simAge = 0;
    frameCount = 0;

    // Multi-octave value noise
    const octaves = 6;
    const grids = [];
    for (let o = 0; o < octaves; o++) {
      const freq = Math.pow(2, o + 2);
      const gw = freq + 1;
      const gh = freq + 1;
      const grid = new Float32Array(gw * gh);
      for (let i = 0; i < grid.length; i++) grid[i] = Math.random();
      grids.push({ gw, gh, freq, grid });
    }

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let val = 0;
        let amp = 1;
        let totalAmp = 0;
        for (let o = 0; o < octaves; o++) {
          const { gw, freq, grid } = grids[o];
          const fx = (x / W) * freq;
          const fy = (y / H) * freq;
          const ix = Math.floor(fx);
          const iy = Math.floor(fy);
          const tx = fx - ix;
          const ty = fy - iy;
          const st = smoothstep(tx);
          const su = smoothstep(ty);

          const v00 = grid[iy * gw + ix];
          const v10 = grid[iy * gw + ix + 1];
          const v01 = grid[(iy + 1) * gw + ix];
          const v11 = grid[(iy + 1) * gw + ix + 1];

          const top = v00 + (v10 - v00) * st;
          const bot = v01 + (v11 - v01) * st;
          val += (top + (bot - top) * su) * amp;
          totalAmp += amp;
          amp *= 0.5;
        }
        val /= totalAmp;

        // Add a gentle bowl shape so water drains toward center-bottom
        const cx = x / W - 0.5;
        const cy = y / H - 0.6;
        const bowl = 0.15 * (cx * cx + cy * cy * 0.8);
        heightmap[y * W + x] = val * 0.85 + bowl;
      }
    }

    normalizeHeightmap();
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function normalizeHeightmap() {
    let min = Infinity, max = -Infinity;
    for (let i = 0; i < heightmap.length; i++) {
      if (heightmap[i] < min) min = heightmap[i];
      if (heightmap[i] > max) max = heightmap[i];
    }
    const range = max - min || 1;
    for (let i = 0; i < heightmap.length; i++) {
      heightmap[i] = (heightmap[i] - min) / range;
    }
  }

  // Hydraulic erosion: drop-based particle simulation
  const EROSION_DROPS_PER_FRAME = 200;
  const DROP_LIFETIME = 80;
  const INERTIA = 0.3;
  const CAPACITY_FACTOR = 8;
  const DEPOSITION_RATE = 0.02;
  const EROSION_RATE = 0.01;
  const EVAPORATION = 0.01;
  const GRAVITY = 4;
  const MIN_SLOPE = 0.01;

  function erodeStep() {
    for (let d = 0; d < EROSION_DROPS_PER_FRAME; d++) {
      let px = Math.random() * (W - 2) + 1;
      let py = Math.random() * (H - 2) + 1;
      let dx = 0, dy = 0;
      let speed = 1;
      let dropWater = 1;
      let dropSediment = 0;

      for (let life = 0; life < DROP_LIFETIME; life++) {
        const ix = Math.floor(px);
        const iy = Math.floor(py);
        if (ix < 1 || ix >= W - 1 || iy < 1 || iy >= H - 1) break;

        const fx = px - ix;
        const fy = py - iy;

        const idx = iy * W + ix;
        const h00 = heightmap[idx];
        const h10 = heightmap[idx + 1];
        const h01 = heightmap[idx + W];
        const h11 = heightmap[idx + W + 1];

        // Gradient via bilinear interpolation
        const gx = (h10 - h00) * (1 - fy) + (h11 - h01) * fy;
        const gy = (h01 - h00) * (1 - fx) + (h11 - h10) * fx;

        // Update direction with inertia
        dx = dx * INERTIA - gx * (1 - INERTIA);
        dy = dy * INERTIA - gy * (1 - INERTIA);

        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 1e-6) {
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

        if (npx < 1 || npx >= W - 1 || npy < 1 || npy >= H - 1) break;

        const hOld = h00 * (1 - fx) * (1 - fy) + h10 * fx * (1 - fy) +
                     h01 * (1 - fx) * fy + h11 * fx * fy;

        const nix = Math.floor(npx);
        const niy = Math.floor(npy);
        const nfx = npx - nix;
        const nfy = npy - niy;
        const nIdx = niy * W + nix;
        const hNew = heightmap[nIdx] * (1 - nfx) * (1 - nfy) +
                     heightmap[nIdx + 1] * nfx * (1 - nfy) +
                     heightmap[nIdx + W] * (1 - nfx) * nfy +
                     heightmap[nIdx + W + 1] * nfx * nfy;

        const heightDiff = hNew - hOld;
        const slope = Math.max(-heightDiff, MIN_SLOPE);
        const capacity = Math.max(slope, MIN_SLOPE) * speed * dropWater * CAPACITY_FACTOR;

        if (dropSediment > capacity || heightDiff > 0) {
          // Deposit
          const deposit = heightDiff > 0
            ? Math.min(dropSediment, heightDiff)
            : (dropSediment - capacity) * DEPOSITION_RATE;
          dropSediment -= deposit;
          depositAt(ix, iy, fx, fy, deposit);
        } else {
          // Erode
          const erode = Math.min((capacity - dropSediment) * EROSION_RATE, -heightDiff);
          dropSediment += erode;
          erodeAt(ix, iy, fx, fy, erode);
        }

        speed = Math.sqrt(Math.max(0, speed * speed + heightDiff * GRAVITY));
        dropWater *= (1 - EVAPORATION);

        // Leave water trace
        water[iy * W + ix] = Math.min(water[iy * W + ix] + 0.05, 1.0);

        px = npx;
        py = npy;

        // Track for rain visualization
        if (life === 0 && showRain) {
          drops.push({ x: px, y: py, age: 0 });
        }
      }
    }

    // Fade water
    for (let i = 0; i < water.length; i++) {
      water[i] *= 0.992;
    }

    // Age rain drops
    for (let i = drops.length - 1; i >= 0; i--) {
      drops[i].age++;
      if (drops[i].age > 30) drops.splice(i, 1);
    }

    simAge += 50;
  }

  function depositAt(ix, iy, fx, fy, amount) {
    const idx = iy * W + ix;
    heightmap[idx] += amount * (1 - fx) * (1 - fy);
    heightmap[idx + 1] += amount * fx * (1 - fy);
    heightmap[idx + W] += amount * (1 - fx) * fy;
    heightmap[idx + W + 1] += amount * fx * fy;
  }

  function erodeAt(ix, iy, fx, fy, amount) {
    const idx = iy * W + ix;
    heightmap[idx] -= amount * (1 - fx) * (1 - fy);
    heightmap[idx + 1] -= amount * fx * (1 - fy);
    heightmap[idx + W] -= amount * (1 - fx) * fy;
    heightmap[idx + W + 1] -= amount * fx * fy;
  }

  // Rendering
  let imageData;

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    imageData = ctx.createImageData(canvas.width, canvas.height);
  }

  function render() {
    const cw = canvas.width;
    const ch = canvas.height;
    const data = imageData.data;

    const scaleX = W / cw;
    const scaleY = H / ch;

    for (let py = 0; py < ch; py++) {
      for (let px = 0; px < cw; px++) {
        const mx = px * scaleX;
        const my = py * scaleY;
        const ix = Math.min(Math.floor(mx), W - 2);
        const iy = Math.min(Math.floor(my), H - 2);
        const fx = mx - ix;
        const fy = my - iy;

        const idx = iy * W + ix;
        const h = heightmap[idx] * (1 - fx) * (1 - fy) +
                  heightmap[idx + 1] * fx * (1 - fy) +
                  heightmap[idx + W] * (1 - fx) * fy +
                  heightmap[idx + W + 1] * fx * fy;

        const w = water[idx] * (1 - fx) * (1 - fy) +
                  water[idx + 1] * fx * (1 - fy) +
                  water[idx + W] * (1 - fx) * fy +
                  water[idx + W + 1] * fx * fy;

        // Hillshading: light from upper-left
        const hL = ix > 0 ? heightmap[idx - 1] : heightmap[idx];
        const hR = heightmap[idx + 1];
        const hU = iy > 0 ? heightmap[(iy - 1) * W + ix] : heightmap[idx];
        const hD = heightmap[idx + W];

        const shade = ((hL - hR) + (hU - hD)) * 3.0;
        const shadeFactor = Math.max(0.4, Math.min(1.4, 1.0 + shade));

        const tc = getTerrainColor(h);
        let r = tc.r * shadeFactor;
        let g = tc.g * shadeFactor;
        let b = tc.b * shadeFactor;

        // Water overlay
        if (w > 0.01) {
          const waterAlpha = Math.min(w * 1.5, 0.7);
          const wr = 40, wg = 70, wb = 120;
          r = r * (1 - waterAlpha) + wr * waterAlpha;
          g = g * (1 - waterAlpha) + wg * waterAlpha;
          b = b * (1 - waterAlpha) + wb * waterAlpha;
        }

        // Contour lines
        const contourInterval = 0.05;
        const contourWidth = 0.003;
        const hMod = h % contourInterval;
        if (hMod < contourWidth || hMod > contourInterval - contourWidth) {
          r *= 0.75;
          g *= 0.75;
          b *= 0.75;
        }

        const pi = (py * cw + px) * 4;
        data[pi] = Math.max(0, Math.min(255, r | 0));
        data[pi + 1] = Math.max(0, Math.min(255, g | 0));
        data[pi + 2] = Math.max(0, Math.min(255, b | 0));
        data[pi + 3] = 255;
      }
    }

    ctx.putImageData(imageData, 0, 0);

    // Render rain drops
    if (showRain && drops.length > 0) {
      ctx.save();
      for (const drop of drops) {
        const sx = (drop.x / W) * cw;
        const sy = (drop.y / H) * ch;
        const alpha = 1 - drop.age / 30;
        const radius = 1 + drop.age * 0.15;
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(180, 210, 240, ${alpha * 0.4})`;
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function formatAge(years) {
    if (years >= 1000000) return (years / 1000000).toFixed(1) + 'M';
    if (years >= 1000) return (years / 1000).toFixed(1) + 'k';
    return years.toString();
  }

  function loop() {
    if (!paused) {
      erodeStep();
      frameCount++;
    }
    render();
    ageEl.textContent = formatAge(simAge);
    requestAnimationFrame(loop);
  }

  // Controls
  btnReset.addEventListener('click', () => {
    generateTerrain();
  });

  btnPause.addEventListener('click', () => {
    paused = !paused;
    btnPause.innerHTML = paused ? '&#x25b6;' : '&#x23f8;';
  });

  btnRain.addEventListener('click', () => {
    showRain = !showRain;
    btnRain.style.opacity = showRain ? '1' : '0.4';
    if (!showRain) drops = [];
  });

  window.addEventListener('resize', resize);

  // Init
  resize();
  generateTerrain();
  loop();
})();
