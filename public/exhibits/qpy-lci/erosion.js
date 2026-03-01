(function () {
  'use strict';

  const canvas = document.getElementById('terrain');
  const ctx = canvas.getContext('2d');
  const dropsEl = document.getElementById('drops-count');
  const ageEl = document.getElementById('age');

  const SIM_SIZE = 256;
  const heightmap = new Float32Array(SIM_SIZE * SIM_SIZE);
  const water = new Float32Array(SIM_SIZE * SIM_SIZE);
  const sediment = new Float32Array(SIM_SIZE * SIM_SIZE);
  const hardness = new Float32Array(SIM_SIZE * SIM_SIZE);

  let totalDrops = 0;
  let startTime = Date.now();
  let zoom = 1.0;
  let panX = 0;
  let panY = 0;
  let dragging = false;
  let lastMouse = { x: 0, y: 0 };
  let mouseDown = false;
  let mouseX = 0;
  let mouseY = 0;

  // Perlin-ish noise via layered sine
  function noise2D(x, y) {
    let v = 0;
    v += Math.sin(x * 0.013 + y * 0.009) * 0.5;
    v += Math.sin(x * 0.031 - y * 0.027 + 1.7) * 0.25;
    v += Math.sin(x * 0.071 + y * 0.059 - 0.9) * 0.125;
    v += Math.sin(x * 0.157 - y * 0.131 + 3.1) * 0.0625;
    v += Math.sin(x * 0.293 + y * 0.271 + 0.4) * 0.03125;
    return v;
  }

  function fbm(x, y, octaves) {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let max = 0;
    for (let i = 0; i < octaves; i++) {
      value += noise2D(x * frequency, y * frequency) * amplitude;
      max += amplitude;
      amplitude *= 0.5;
      frequency *= 2.1;
    }
    return value / max;
  }

  function initTerrain() {
    const seed = Math.random() * 1000;
    for (let y = 0; y < SIM_SIZE; y++) {
      for (let x = 0; x < SIM_SIZE; x++) {
        const idx = y * SIM_SIZE + x;
        const nx = x + seed;
        const ny = y + seed;

        // Base terrain from layered noise
        let h = fbm(nx * 0.8, ny * 0.8, 6) * 0.6;

        // Add some ridge-like features
        const ridge = 1.0 - Math.abs(fbm(nx * 0.4 + 100, ny * 0.4 + 100, 4));
        h += ridge * ridge * 0.35;

        // Gentle dome to keep edges low
        const cx = (x / SIM_SIZE - 0.5) * 2;
        const cy = (y / SIM_SIZE - 0.5) * 2;
        const dist = Math.sqrt(cx * cx + cy * cy);
        const falloff = Math.max(0, 1.0 - dist * 0.7);
        h *= falloff;

        heightmap[idx] = Math.max(0, h);
        water[idx] = 0;
        sediment[idx] = 0;

        // Hardness varies spatially
        hardness[idx] = 0.3 + fbm(nx * 2 + 500, ny * 2 + 500, 3) * 0.7;
      }
    }
  }

  function idx(x, y) {
    return y * SIM_SIZE + x;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function getHeight(x, y) {
    x = clamp(x, 0, SIM_SIZE - 1);
    y = clamp(y, 0, SIM_SIZE - 1);
    return heightmap[idx(x, y)];
  }

  // Simulate a single raindrop path
  function simulateDrop(startX, startY) {
    let x = startX;
    let y = startY;
    let dx = 0;
    let dy = 0;
    let speed = 0;
    let carrying = 0;
    let vol = 1.0;

    const inertia = 0.3;
    const capacity = 8.0;
    const deposition = 0.02;
    const erosionRate = 0.04;
    const evapRate = 0.01;
    const gravity = 4.0;
    const minSlope = 0.01;

    for (let step = 0; step < 80; step++) {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      if (ix < 1 || ix >= SIM_SIZE - 1 || iy < 1 || iy >= SIM_SIZE - 1) break;

      // Gradient
      const gx = getHeight(ix + 1, iy) - getHeight(ix - 1, iy);
      const gy = getHeight(ix, iy + 1) - getHeight(ix, iy - 1);

      // Update direction with inertia
      dx = dx * inertia - gx * (1 - inertia);
      dy = dy * inertia - gy * (1 - inertia);

      const len = Math.sqrt(dx * dx + dy * dy);
      if (len < 0.0001) {
        // Random direction if stuck
        const angle = Math.random() * Math.PI * 2;
        dx = Math.cos(angle);
        dy = Math.sin(angle);
      } else {
        dx /= len;
        dy /= len;
      }

      const newX = x + dx;
      const newY = y + dy;
      const nix = Math.floor(newX);
      const niy = Math.floor(newY);
      if (nix < 0 || nix >= SIM_SIZE || niy < 0 || niy >= SIM_SIZE) break;

      const hOld = heightmap[idx(ix, iy)];
      const hNew = heightmap[idx(nix, niy)];
      const slope = Math.max(hOld - hNew, minSlope);

      const cap = Math.max(slope * speed * vol * capacity, minSlope);

      if (carrying > cap) {
        // Deposit
        const deposit = (carrying - cap) * deposition;
        heightmap[idx(ix, iy)] += deposit;
        sediment[idx(ix, iy)] += deposit * 0.5;
        carrying -= deposit;
      } else {
        // Erode
        const amount = Math.min((cap - carrying) * erosionRate, hOld * 0.5);
        const h = hardness[idx(ix, iy)];
        const adjusted = amount * (1.0 - h * 0.6);

        // Erode in a small radius for smoother channels
        for (let ey = -1; ey <= 1; ey++) {
          for (let ex = -1; ex <= 1; ex++) {
            const px = ix + ex;
            const py = iy + ey;
            if (px < 0 || px >= SIM_SIZE || py < 0 || py >= SIM_SIZE) continue;
            const w = (ex === 0 && ey === 0) ? 0.5 : 0.0625;
            heightmap[idx(px, py)] = Math.max(0, heightmap[idx(px, py)] - adjusted * w);
          }
        }
        carrying += adjusted;
      }

      // Add water trace
      water[idx(ix, iy)] = Math.min(water[idx(ix, iy)] + vol * 0.05, 1.0);

      speed = Math.sqrt(Math.max(0, speed * speed + slope * gravity));
      vol *= (1 - evapRate);
      if (vol < 0.001) break;

      x = newX;
      y = newY;
    }
    totalDrops++;
  }

  function rainBurst(cx, cy, count, radius) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * radius;
      const sx = cx + Math.cos(angle) * r;
      const sy = cy + Math.sin(angle) * r;
      if (sx >= 0 && sx < SIM_SIZE && sy >= 0 && sy < SIM_SIZE) {
        simulateDrop(sx, sy);
      }
    }
  }

  function ambientRain(count) {
    for (let i = 0; i < count; i++) {
      const x = Math.random() * (SIM_SIZE - 4) + 2;
      const y = Math.random() * (SIM_SIZE - 4) + 2;
      simulateDrop(x, y);
    }
  }

  // Decay water traces
  function decayWater() {
    for (let i = 0; i < water.length; i++) {
      water[i] *= 0.97;
    }
  }

  // Render
  const palette = [
    [12, 18, 28],    // deep
    [18, 40, 50],    // low
    [30, 65, 55],    // valley
    [55, 100, 60],   // mid green
    [120, 140, 80],  // mid
    [160, 150, 100], // dry
    [180, 170, 140], // high
    [200, 195, 185], // peak
    [230, 228, 225], // snow
  ];

  function lerpColor(a, b, t) {
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];
  }

  function heightToColor(h) {
    const t = clamp(h, 0, 1) * (palette.length - 1);
    const i = Math.floor(t);
    const f = t - i;
    const a = palette[Math.min(i, palette.length - 1)];
    const b = palette[Math.min(i + 1, palette.length - 1)];
    return lerpColor(a, b, f);
  }

  function render() {
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;

    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0a0e14';
    ctx.fillRect(0, 0, w, h);

    const offsetX = (w - w * zoom) / 2 + panX;
    const offsetY = (h - h * zoom) / 2 + panY;

    // Find height range for normalization
    let minH = Infinity, maxH = -Infinity;
    for (let i = 0; i < heightmap.length; i++) {
      if (heightmap[i] < minH) minH = heightmap[i];
      if (heightmap[i] > maxH) maxH = heightmap[i];
    }
    const range = maxH - minH || 1;

    // Create image data for terrain
    const imgData = ctx.createImageData(SIM_SIZE, SIM_SIZE);
    const data = imgData.data;

    for (let y = 0; y < SIM_SIZE; y++) {
      for (let x = 0; x < SIM_SIZE; x++) {
        const i = idx(x, y);
        const nh = (heightmap[i] - minH) / range;
        const color = heightToColor(nh);

        // Hillshade
        const hL = getHeight(Math.max(0, x - 1), y);
        const hR = getHeight(Math.min(SIM_SIZE - 1, x + 1), y);
        const hU = getHeight(x, Math.max(0, y - 1));
        const hD = getHeight(x, Math.min(SIM_SIZE - 1, y + 1));
        const shade = clamp(((hL - hR) + (hU - hD)) * 15 + 0.5, 0.15, 1.2);

        // Water tint
        const wt = water[i];
        const waterMix = wt * 0.6;

        const pi = (y * SIM_SIZE + x) * 4;
        data[pi] = clamp(color[0] * shade * (1 - waterMix) + 40 * waterMix, 0, 255);
        data[pi + 1] = clamp(color[1] * shade * (1 - waterMix) + 90 * waterMix, 0, 255);
        data[pi + 2] = clamp(color[2] * shade * (1 - waterMix) + 160 * waterMix, 0, 255);
        data[pi + 3] = 255;
      }
    }

    // Draw terrain to offscreen buffer then scale up
    if (!render._off) {
      render._off = document.createElement('canvas');
      render._off.width = SIM_SIZE;
      render._off.height = SIM_SIZE;
    }
    render._off.getContext('2d').putImageData(imgData, 0, 0);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(render._off, offsetX, offsetY, w * zoom, h * zoom);

    // Contour lines
    drawContours(ctx, offsetX, offsetY, w * zoom, h * zoom, minH, range);

    // Update stats
    dropsEl.textContent = totalDrops.toLocaleString();
    ageEl.textContent = Math.floor((Date.now() - startTime) / 1000);
  }

  function drawContours(ctx, ox, oy, tw, th, minH, range) {
    const numContours = 20;
    const cellW = tw / SIM_SIZE;
    const cellH = th / SIM_SIZE;

    ctx.lineWidth = 0.5;

    for (let c = 1; c < numContours; c++) {
      const level = minH + (c / numContours) * range;
      const brightness = 20 + (c / numContours) * 30;
      const isMajor = c % 5 === 0;

      if (isMajor) {
        ctx.strokeStyle = `rgba(${brightness + 20}, ${brightness + 30}, ${brightness + 40}, 0.5)`;
        ctx.lineWidth = 1;
      } else {
        ctx.strokeStyle = `rgba(${brightness}, ${brightness + 10}, ${brightness + 20}, 0.2)`;
        ctx.lineWidth = 0.5;
      }

      ctx.beginPath();

      // Marching squares for this contour level
      for (let y = 0; y < SIM_SIZE - 1; y++) {
        for (let x = 0; x < SIM_SIZE - 1; x++) {
          const h00 = heightmap[idx(x, y)];
          const h10 = heightmap[idx(x + 1, y)];
          const h01 = heightmap[idx(x, y + 1)];
          const h11 = heightmap[idx(x + 1, y + 1)];

          const b00 = h00 >= level ? 1 : 0;
          const b10 = h10 >= level ? 1 : 0;
          const b01 = h01 >= level ? 1 : 0;
          const b11 = h11 >= level ? 1 : 0;
          const code = b00 | (b10 << 1) | (b01 << 2) | (b11 << 3);

          if (code === 0 || code === 15) continue;

          const px = ox + x * cellW;
          const py = oy + y * cellH;

          // Interpolation helpers
          const lerp = (a, b) => (level - a) / (b - a);

          const top = lerp(h00, h10) * cellW;
          const bottom = lerp(h01, h11) * cellW;
          const left = lerp(h00, h01) * cellH;
          const right = lerp(h10, h11) * cellH;

          const segments = marchingSegments(code, px, py, cellW, cellH, top, bottom, left, right);
          for (let s = 0; s < segments.length; s += 4) {
            ctx.moveTo(segments[s], segments[s + 1]);
            ctx.lineTo(segments[s + 2], segments[s + 3]);
          }
        }
      }
      ctx.stroke();
    }
  }

  function marchingSegments(code, px, py, cw, ch, top, bottom, left, right) {
    const segs = [];
    const addSeg = (x1, y1, x2, y2) => { segs.push(x1, y1, x2, y2); };

    switch (code) {
      case 1: addSeg(px + top, py, px, py + left); break;
      case 2: addSeg(px + top, py, px + cw, py + right); break;
      case 3: addSeg(px, py + left, px + cw, py + right); break;
      case 4: addSeg(px, py + left, px + bottom, py + ch); break;
      case 5: addSeg(px + top, py, px + bottom, py + ch); break;
      case 6:
        addSeg(px + top, py, px, py + left);
        addSeg(px + cw, py + right, px + bottom, py + ch);
        break;
      case 7: addSeg(px + cw, py + right, px + bottom, py + ch); break;
      case 8: addSeg(px + cw, py + right, px + bottom, py + ch); break;
      case 9:
        addSeg(px + top, py, px + cw, py + right);
        addSeg(px, py + left, px + bottom, py + ch);
        break;
      case 10: addSeg(px + top, py, px + bottom, py + ch); break;
      case 11: addSeg(px, py + left, px + bottom, py + ch); break;
      case 12: addSeg(px, py + left, px + cw, py + right); break;
      case 13: addSeg(px + top, py, px + cw, py + right); break;
      case 14: addSeg(px + top, py, px, py + left); break;
    }
    return segs;
  }

  // Mouse interaction
  function screenToSim(mx, my) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const offsetX = (w - w * zoom) / 2 + panX;
    const offsetY = (h - h * zoom) / 2 + panY;
    const sx = ((mx - offsetX) / (w * zoom)) * SIM_SIZE;
    const sy = ((my - offsetY) / (h * zoom)) * SIM_SIZE;
    return { x: sx, y: sy };
  }

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      mouseDown = true;
      mouseX = e.clientX;
      mouseY = e.clientY;
      const sim = screenToSim(e.clientX, e.clientY);
      rainBurst(sim.x, sim.y, 30, 12);
    }
    if (e.button === 1 || e.button === 2) {
      dragging = true;
      lastMouse.x = e.clientX;
      lastMouse.y = e.clientY;
    }
  });

  canvas.addEventListener('mousemove', (e) => {
    if (mouseDown) {
      mouseX = e.clientX;
      mouseY = e.clientY;
      const sim = screenToSim(e.clientX, e.clientY);
      rainBurst(sim.x, sim.y, 5, 8);
    }
    if (dragging) {
      panX += e.clientX - lastMouse.x;
      panY += e.clientY - lastMouse.y;
      lastMouse.x = e.clientX;
      lastMouse.y = e.clientY;
    }
  });

  canvas.addEventListener('mouseup', () => {
    mouseDown = false;
    dragging = false;
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    zoom = clamp(zoom * factor, 0.5, 5);
  }, { passive: false });

  // Touch support
  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    mouseDown = true;
    const sim = screenToSim(touch.clientX, touch.clientY);
    rainBurst(sim.x, sim.y, 30, 12);
  }, { passive: false });

  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (mouseDown && e.touches.length === 1) {
      const touch = e.touches[0];
      const sim = screenToSim(touch.clientX, touch.clientY);
      rainBurst(sim.x, sim.y, 5, 8);
    }
  }, { passive: false });

  canvas.addEventListener('touchend', () => {
    mouseDown = false;
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Main loop
  let frame = 0;
  function tick() {
    ambientRain(3);
    decayWater();
    render();
    frame++;
    requestAnimationFrame(tick);
  }

  initTerrain();
  tick();
})();
