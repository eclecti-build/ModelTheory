(() => {
  'use strict';

  const canvas = document.getElementById('terrain');
  const ctx = canvas.getContext('2d');
  const ageEl = document.getElementById('age');

  // Simulation grid resolution (independent of display)
  const W = 512;
  const H = 512;

  // Heightmap and water/sediment tracking
  let height = new Float32Array(W * H);
  let water = new Float32Array(W * H);
  let sediment = new Float32Array(W * H);
  let hardness = new Float32Array(W * H);

  // Color buffer
  let imageData;

  // Simulation time
  let simYear = 0;
  let frameCount = 0;

  // --- Noise generation ---

  function permutation() {
    const p = new Uint8Array(512);
    const base = new Uint8Array(256);
    for (let i = 0; i < 256; i++) base[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      const t = base[i]; base[i] = base[j]; base[j] = t;
    }
    for (let i = 0; i < 512; i++) p[i] = base[i & 255];
    return p;
  }

  const perm = permutation();

  function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  function lerp(a, b, t) { return a + t * (b - a); }

  function grad(hash, x, y) {
    const h = hash & 3;
    const u = h < 2 ? x : y;
    const v = h < 2 ? y : x;
    return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
  }

  function perlin(x, y) {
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

  function fbm(x, y, octaves) {
    let val = 0, amp = 1, freq = 1, max = 0;
    for (let i = 0; i < octaves; i++) {
      val += perlin(x * freq, y * freq) * amp;
      max += amp;
      amp *= 0.5;
      freq *= 2.0;
    }
    return val / max;
  }

  // --- Initialize terrain ---

  function initTerrain() {
    const ox = Math.random() * 1000;
    const oy = Math.random() * 1000;
    const scale = 4.0;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const nx = x / W * scale + ox;
        const ny = y / H * scale + oy;

        // Multi-octave terrain with ridge noise for mountains
        let base = fbm(nx, ny, 6) * 0.5 + 0.5;
        let ridge = 1.0 - Math.abs(fbm(nx * 1.5 + 100, ny * 1.5 + 100, 4));
        ridge = ridge * ridge;

        // Blend base and ridge
        let h = base * 0.6 + ridge * 0.4;

        // Gentle bowl shape to keep water flowing inward
        const cx = (x / W - 0.5) * 2;
        const cy = (y / H - 0.5) * 2;
        const dist = Math.sqrt(cx * cx + cy * cy);
        h = h * (1.0 - dist * 0.15);

        height[i] = h;

        // Hardness varies: ridges are harder rock
        hardness[i] = 0.3 + ridge * 0.7;
      }
    }
  }

  // --- Hydraulic erosion (droplet-based) ---

  const DROPLET_INERTIA = 0.3;
  const DROPLET_CAPACITY = 8.0;
  const DROPLET_DEPOSITION = 0.02;
  const DROPLET_EROSION = 0.03;
  const DROPLET_EVAPORATION = 0.01;
  const DROPLET_MIN_SLOPE = 0.01;
  const DROPLET_GRAVITY = 4.0;
  const DROPLET_MAX_STEPS = 120;
  const DROPLET_RADIUS = 3;

  function getGradient(px, py) {
    const x0 = px | 0;
    const y0 = py | 0;
    if (x0 < 1 || x0 >= W - 2 || y0 < 1 || y0 >= H - 2) return { gx: 0, gy: 0, h: 0 };

    const fx = px - x0;
    const fy = py - y0;

    const i00 = y0 * W + x0;
    const i10 = i00 + 1;
    const i01 = i00 + W;
    const i11 = i01 + 1;

    const h00 = height[i00];
    const h10 = height[i10];
    const h01 = height[i01];
    const h11 = height[i11];

    const gx = (h10 - h00) * (1 - fy) + (h11 - h01) * fy;
    const gy = (h01 - h00) * (1 - fx) + (h11 - h10) * fx;
    const h = h00 * (1 - fx) * (1 - fy) + h10 * fx * (1 - fy) +
              h01 * (1 - fx) * fy + h11 * fx * fy;

    return { gx, gy, h };
  }

  function erodeAt(cx, cy, amount) {
    const r = DROPLET_RADIUS;
    const x0 = Math.max(0, (cx | 0) - r);
    const y0 = Math.max(0, (cy | 0) - r);
    const x1 = Math.min(W - 1, (cx | 0) + r);
    const y1 = Math.min(H - 1, (cy | 0) + r);

    let totalW = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < r * r) {
          totalW += (r * r - d2);
        }
      }
    }
    if (totalW === 0) return;

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < r * r) {
          const w = (r * r - d2) / totalW;
          const i = y * W + x;
          const hardFactor = 1.0 / (1.0 + hardness[i] * 3.0);
          height[i] -= amount * w * hardFactor;
        }
      }
    }
  }

  function depositAt(cx, cy, amount) {
    const r = DROPLET_RADIUS;
    const x0 = Math.max(0, (cx | 0) - r);
    const y0 = Math.max(0, (cy | 0) - r);
    const x1 = Math.min(W - 1, (cx | 0) + r);
    const y1 = Math.min(H - 1, (cy | 0) + r);

    let totalW = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < r * r) totalW += (r * r - d2);
      }
    }
    if (totalW === 0) return;

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < r * r) {
          const w = (r * r - d2) / totalW;
          const i = y * W + x;
          height[i] += amount * w;
        }
      }
    }
  }

  function simulateDroplet() {
    let px = Math.random() * (W - 4) + 2;
    let py = Math.random() * (H - 4) + 2;
    let dx = 0, dy = 0;
    let speed = 1;
    let waterAmt = 1;
    let sed = 0;

    for (let step = 0; step < DROPLET_MAX_STEPS; step++) {
      const g = getGradient(px, py);

      // Update direction with inertia
      dx = dx * DROPLET_INERTIA - g.gx * (1 - DROPLET_INERTIA);
      dy = dy * DROPLET_INERTIA - g.gy * (1 - DROPLET_INERTIA);

      const len = Math.sqrt(dx * dx + dy * dy);
      if (len > 0) { dx /= len; dy /= len; }

      const newX = px + dx;
      const newY = py + dy;

      if (newX < 1 || newX >= W - 2 || newY < 1 || newY >= H - 2) break;

      const newG = getGradient(newX, newY);
      const heightDiff = newG.h - g.h;

      // Capacity based on speed and slope
      const slope = Math.max(-heightDiff, DROPLET_MIN_SLOPE);
      const capacity = Math.max(slope, DROPLET_MIN_SLOPE) * speed * waterAmt * DROPLET_CAPACITY;

      if (sed > capacity || heightDiff > 0) {
        // Deposit sediment
        const deposit = heightDiff > 0
          ? Math.min(sed, heightDiff)
          : (sed - capacity) * DROPLET_DEPOSITION;
        sed -= deposit;
        depositAt(px, py, deposit);

        // Track water presence for coloring
        const wi = ((py | 0)) * W + (px | 0);
        if (wi >= 0 && wi < W * H) water[wi] += 0.01;
      } else {
        // Erode
        const erodeAmt = Math.min(
          (capacity - sed) * DROPLET_EROSION,
          -heightDiff
        );
        sed += erodeAmt;
        erodeAt(px, py, erodeAmt);

        const wi = ((py | 0)) * W + (px | 0);
        if (wi >= 0 && wi < W * H) water[wi] += 0.02;
      }

      // Update speed and water
      speed = Math.sqrt(Math.max(0, speed * speed + heightDiff * DROPLET_GRAVITY));
      waterAmt *= (1 - DROPLET_EVAPORATION);

      px = newX;
      py = newY;

      if (waterAmt < 0.01) break;
    }
  }

  // --- Thermal erosion pass ---

  function thermalErosion() {
    const talus = 0.004;
    const dt = 0.25;

    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        const h = height[i];
        let maxDiff = 0;
        let totalDiff = 0;
        const diffs = [];

        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const ni = (y + dy) * W + (x + dx);
            const diff = h - height[ni];
            if (diff > talus) {
              diffs.push({ ni, diff });
              totalDiff += diff;
              if (diff > maxDiff) maxDiff = diff;
            }
          }
        }

        if (diffs.length > 0) {
          const move = (maxDiff - talus) * dt * 0.5;
          for (const d of diffs) {
            const share = (d.diff / totalDiff) * move;
            height[i] -= share;
            height[d.ni] += share;
          }
        }
      }
    }
  }

  // --- Rendering ---

  // Color palette for terrain elevation
  function terrainColor(h, w, hard) {
    // Deep areas: dark blue-gray
    // Low areas: sandy brown
    // Mid areas: earthy green-brown
    // High areas: gray rock
    // Peaks: light gray / snow

    let r, g, b;

    if (h < 0.25) {
      const t = h / 0.25;
      r = lerp(35, 90, t);
      g = lerp(40, 75, t);
      b = lerp(55, 62, t);
    } else if (h < 0.4) {
      const t = (h - 0.25) / 0.15;
      r = lerp(90, 120, t);
      g = lerp(75, 100, t);
      b = lerp(62, 65, t);
    } else if (h < 0.55) {
      const t = (h - 0.4) / 0.15;
      r = lerp(120, 140, t);
      g = lerp(100, 115, t);
      b = lerp(65, 75, t);
    } else if (h < 0.7) {
      const t = (h - 0.55) / 0.15;
      r = lerp(140, 155, t);
      g = lerp(115, 135, t);
      b = lerp(75, 105, t);
    } else if (h < 0.85) {
      const t = (h - 0.7) / 0.15;
      r = lerp(155, 175, t);
      g = lerp(135, 165, t);
      b = lerp(105, 145, t);
    } else {
      const t = (h - 0.85) / 0.15;
      r = lerp(175, 210, t);
      g = lerp(165, 205, t);
      b = lerp(145, 200, t);
    }

    // Water influence: shift toward blue-teal
    if (w > 0.01) {
      const wt = Math.min(w, 1.0);
      const waterR = 40 + h * 30;
      const waterG = 60 + h * 40;
      const waterB = 100 + h * 50;
      r = lerp(r, waterR, wt * 0.8);
      g = lerp(g, waterG, wt * 0.7);
      b = lerp(b, waterB, wt * 0.9);
    }

    return { r: r | 0, g: g | 0, b: b | 0 };
  }

  function render() {
    if (!imageData || imageData.width !== W || imageData.height !== H) {
      imageData = ctx.createImageData(W, H);
    }

    const data = imageData.data;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const h = height[i];
        const w = water[i];
        const hard = hardness[i];

        // Simple lighting: compute gradient for shading
        let shade = 1.0;
        if (x > 0 && x < W - 1 && y > 0 && y < H - 1) {
          const dhdx = height[i + 1] - height[i - 1];
          const dhdy = height[i + W] - height[i - W];
          // Light from upper-left
          shade = 0.5 + (dhdx * -1.5 + dhdy * -1.5) * 8.0;
          shade = Math.max(0.2, Math.min(1.4, shade));
        }

        const color = terrainColor(h, w, hard);
        const pi = i * 4;
        data[pi] = Math.min(255, Math.max(0, (color.r * shade) | 0));
        data[pi + 1] = Math.min(255, Math.max(0, (color.g * shade) | 0));
        data[pi + 2] = Math.min(255, Math.max(0, (color.b * shade) | 0));
        data[pi + 3] = 255;
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }

  // --- Resize handling ---

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = W;
    canvas.height = H;
    canvas.style.imageRendering = 'auto';
    ctx.imageSmoothingEnabled = true;
  }

  // --- Main loop ---

  const DROPLETS_PER_FRAME = 800;
  const THERMAL_INTERVAL = 30;
  const YEARS_PER_FRAME = 50;

  function step() {
    for (let i = 0; i < DROPLETS_PER_FRAME; i++) {
      simulateDroplet();
    }

    if (frameCount % THERMAL_INTERVAL === 0) {
      thermalErosion();
    }

    // Slowly decay water tracks (evaporation visualization)
    for (let i = 0; i < W * H; i++) {
      water[i] *= 0.998;
    }

    simYear += YEARS_PER_FRAME;
    frameCount++;

    render();
    ageEl.textContent = simYear.toLocaleString();

    requestAnimationFrame(step);
  }

  // --- Boot ---

  resize();
  window.addEventListener('resize', resize);

  initTerrain();
  render();

  // Small delay so the initial terrain is visible before erosion starts
  setTimeout(() => {
    requestAnimationFrame(step);
  }, 600);

})();
