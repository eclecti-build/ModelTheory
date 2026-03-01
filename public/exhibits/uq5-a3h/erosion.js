(function () {
  'use strict';

  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const info = document.getElementById('info');
  const depthIndicator = document.getElementById('depth-indicator');

  // --- Configuration ---
  const LAYERS = [
    { name: 'Topsoil',       color: [82, 70, 50],    texture: 0.15 },
    { name: 'Clay',          color: [140, 95, 55],    texture: 0.08 },
    { name: 'Sandstone',     color: [195, 160, 100],  texture: 0.12 },
    { name: 'Limestone',     color: [200, 195, 175],  texture: 0.06 },
    { name: 'Shale',         color: [95, 100, 110],   texture: 0.10 },
    { name: 'Slate',         color: [70, 75, 85],     texture: 0.05 },
    { name: 'Granite',       color: [130, 120, 125],  texture: 0.18 },
    { name: 'Basalt',        color: [45, 42, 48],     texture: 0.04 },
    { name: 'Obsidian',      color: [20, 18, 25],     texture: 0.02 },
  ];

  const TOTAL_DEPTH = LAYERS.length * 40;
  const BRUSH_RADIUS = 28;
  const ERODE_RATE = 1.8;
  const PARTICLE_LIMIT = 600;

  // --- State ---
  let W, H;
  let heightMap;       // 2D array: current depth eroded at each pixel
  let particles = [];
  let mouseX = -1000, mouseY = -1000;
  let isInteracting = false;
  let hasInteracted = false;
  let totalEroded = 0;
  let maxPossibleErosion = 0;
  let noiseCache;

  // --- Noise: simple value noise for texture ---
  function initNoise(w, h) {
    noiseCache = new Float32Array(w * h);
    // Layered value noise
    for (let i = 0; i < w * h; i++) {
      noiseCache[i] = Math.random();
    }
    // Smooth pass
    const temp = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        temp[idx] = (
          noiseCache[idx] * 4 +
          noiseCache[idx - 1] + noiseCache[idx + 1] +
          noiseCache[idx - w] + noiseCache[idx + w]
        ) / 8;
      }
    }
    noiseCache = temp;
  }

  // Fractal-style noise lookup with octaves
  function sampleNoise(x, y) {
    const ix = Math.floor(x) % W;
    const iy = Math.floor(y) % H;
    if (ix < 0 || iy < 0 || ix >= W || iy >= H) return 0.5;
    return noiseCache[iy * W + ix];
  }

  function fbmNoise(x, y) {
    let val = 0, amp = 1, totalAmp = 0;
    for (let o = 0; o < 3; o++) {
      val += sampleNoise(x * (1 + o * 1.7), y * (1 + o * 1.3)) * amp;
      totalAmp += amp;
      amp *= 0.5;
    }
    return val / totalAmp;
  }

  // --- Layer undulation: strata aren't flat ---
  function layerOffset(x, y) {
    return Math.sin(x * 0.008 + y * 0.003) * 12 +
           Math.sin(x * 0.003 - y * 0.006) * 8 +
           Math.sin(x * 0.015 + y * 0.01) * 4;
  }

  // --- Color at a given erosion depth ---
  function getLayerAtDepth(depth, x, y) {
    const offset = layerOffset(x, y);
    const adjustedDepth = depth + offset;
    const layerThickness = TOTAL_DEPTH / LAYERS.length;
    let layerIdx = Math.floor(adjustedDepth / layerThickness);
    layerIdx = Math.max(0, Math.min(LAYERS.length - 1, layerIdx));
    const layer = LAYERS[layerIdx];
    const withinLayer = (adjustedDepth % layerThickness) / layerThickness;

    // Blend at boundaries
    const blendZone = 0.15;
    let blendFactor = 0;
    let nextLayer = layer;
    if (withinLayer > (1 - blendZone) && layerIdx < LAYERS.length - 1) {
      nextLayer = LAYERS[layerIdx + 1];
      blendFactor = (withinLayer - (1 - blendZone)) / blendZone;
    } else if (withinLayer < blendZone && layerIdx > 0) {
      nextLayer = LAYERS[layerIdx - 1];
      blendFactor = (blendZone - withinLayer) / blendZone;
    }

    const noise = fbmNoise(x, y);
    const texAmt = layer.texture;

    const r = layer.color[0] + (nextLayer.color[0] - layer.color[0]) * blendFactor + (noise - 0.5) * texAmt * 120;
    const g = layer.color[1] + (nextLayer.color[1] - layer.color[1]) * blendFactor + (noise - 0.5) * texAmt * 120;
    const b = layer.color[2] + (nextLayer.color[2] - layer.color[2]) * blendFactor + (noise - 0.5) * texAmt * 120;

    return {
      r: Math.max(0, Math.min(255, r)),
      g: Math.max(0, Math.min(255, g)),
      b: Math.max(0, Math.min(255, b)),
      layerIdx,
      layerName: layer.name
    };
  }

  // --- Particles ---
  function spawnParticles(cx, cy, depth) {
    const count = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      if (particles.length >= PARTICLE_LIMIT) break;
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.5 + Math.random() * 2.5;
      const col = getLayerAtDepth(depth, cx, cy);
      particles.push({
        x: cx + (Math.random() - 0.5) * BRUSH_RADIUS * 0.8,
        y: cy + (Math.random() - 0.5) * BRUSH_RADIUS * 0.8,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed + 0.5, // slight gravity bias
        life: 40 + Math.random() * 60,
        maxLife: 40 + Math.random() * 60,
        size: 1 + Math.random() * 2.5,
        r: col.r,
        g: col.g,
        b: col.b,
      });
    }
  }

  function updateParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.04; // gravity
      p.vx *= 0.99;
      p.life--;
      if (p.life <= 0) {
        particles.splice(i, 1);
      }
    }
  }

  function drawParticles() {
    for (const p of particles) {
      const alpha = (p.life / p.maxLife) * 0.7;
      ctx.fillStyle = `rgba(${Math.floor(p.r)},${Math.floor(p.g)},${Math.floor(p.b)},${alpha})`;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
  }

  // --- Erosion ---
  function erode(cx, cy) {
    const r = BRUSH_RADIUS;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(W - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(H - 1, Math.ceil(cy + r));
    let didErode = false;

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > r) continue;

        const falloff = 1 - (dist / r);
        const amount = ERODE_RATE * falloff * falloff;
        const idx = y * W + x;
        const prev = heightMap[idx];
        heightMap[idx] = Math.min(TOTAL_DEPTH, prev + amount);
        if (heightMap[idx] > prev) {
          totalEroded += (heightMap[idx] - prev);
          didErode = true;
        }
      }
    }

    if (didErode) {
      const depth = heightMap[Math.floor(cy) * W + Math.floor(cx)] || 0;
      spawnParticles(cx, cy, depth);
    }
  }

  // --- Rendering ---
  function renderTerrain() {
    const imageData = ctx.createImageData(W, H);
    const data = imageData.data;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = y * W + x;
        const depth = heightMap[idx];
        const col = getLayerAtDepth(depth, x, y);

        // Depth shading: eroded areas are slightly darker (like shadows in a carved surface)
        const depthShadow = depth > 0.5 ? 0.92 : 1.0;

        // Edge detection for carved edges (highlight)
        let edgeLight = 0;
        if (x > 0 && y > 0) {
          const dLeft = heightMap[idx - 1] || 0;
          const dUp = heightMap[idx - W] || 0;
          const grad = (depth - dLeft) + (depth - dUp);
          edgeLight = Math.max(0, Math.min(30, grad * 8));
        }

        const pi = idx * 4;
        data[pi]     = Math.min(255, col.r * depthShadow + edgeLight);
        data[pi + 1] = Math.min(255, col.g * depthShadow + edgeLight * 0.9);
        data[pi + 2] = Math.min(255, col.b * depthShadow + edgeLight * 0.7);
        data[pi + 3] = 255;
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }

  // Render only the changed region (optimization for large canvases)
  let dirtyRegion = null;

  function markDirty(cx, cy, r) {
    const margin = r + 5;
    const nx0 = Math.max(0, Math.floor(cx - margin));
    const ny0 = Math.max(0, Math.floor(cy - margin));
    const nx1 = Math.min(W - 1, Math.ceil(cx + margin));
    const ny1 = Math.min(H - 1, Math.ceil(cy + margin));

    if (!dirtyRegion) {
      dirtyRegion = { x0: nx0, y0: ny0, x1: nx1, y1: ny1 };
    } else {
      dirtyRegion.x0 = Math.min(dirtyRegion.x0, nx0);
      dirtyRegion.y0 = Math.min(dirtyRegion.y0, ny0);
      dirtyRegion.x1 = Math.max(dirtyRegion.x1, nx1);
      dirtyRegion.y1 = Math.max(dirtyRegion.y1, ny1);
    }
  }

  function renderDirty() {
    if (!dirtyRegion) return;

    const { x0, y0, x1, y1 } = dirtyRegion;
    const rw = x1 - x0 + 1;
    const rh = y1 - y0 + 1;
    if (rw <= 0 || rh <= 0) { dirtyRegion = null; return; }

    const imageData = ctx.createImageData(rw, rh);
    const data = imageData.data;

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const idx = y * W + x;
        const depth = heightMap[idx];
        const col = getLayerAtDepth(depth, x, y);
        const depthShadow = depth > 0.5 ? 0.92 : 1.0;

        let edgeLight = 0;
        if (x > 0 && y > 0) {
          const dLeft = heightMap[idx - 1] || 0;
          const dUp = heightMap[idx - W] || 0;
          const grad = (depth - dLeft) + (depth - dUp);
          edgeLight = Math.max(0, Math.min(30, grad * 8));
        }

        const lx = x - x0;
        const ly = y - y0;
        const pi = (ly * rw + lx) * 4;
        data[pi]     = Math.min(255, col.r * depthShadow + edgeLight);
        data[pi + 1] = Math.min(255, col.g * depthShadow + edgeLight * 0.9);
        data[pi + 2] = Math.min(255, col.b * depthShadow + edgeLight * 0.7);
        data[pi + 3] = 255;
      }
    }

    ctx.putImageData(imageData, x0, y0);
    dirtyRegion = null;
  }

  // --- Depth indicator ---
  function updateDepthIndicator() {
    const cx = Math.floor(mouseX);
    const cy = Math.floor(mouseY);
    if (cx < 0 || cy < 0 || cx >= W || cy >= H) {
      depthIndicator.textContent = '';
      return;
    }
    const depth = heightMap[cy * W + cx] || 0;
    const col = getLayerAtDepth(depth, cx, cy);
    depthIndicator.textContent = col.layerName;
    depthIndicator.style.color = `rgba(${Math.floor(col.r)},${Math.floor(col.g)},${Math.floor(col.b)},0.6)`;
  }

  // --- Initialization ---
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const displayW = window.innerWidth;
    const displayH = window.innerHeight;
    // Use a capped resolution for performance
    W = Math.floor(displayW * dpr);
    H = Math.floor(displayH * dpr);
    // Cap to prevent massive buffers
    if (W > 1200) { const s = 1200 / W; W = 1200; H = Math.floor(H * s); }
    canvas.width = W;
    canvas.height = H;
    canvas.style.width = displayW + 'px';
    canvas.style.height = displayH + 'px';
  }

  function init() {
    resize();
    heightMap = new Float32Array(W * H);
    maxPossibleErosion = W * H * TOTAL_DEPTH;
    initNoise(W, H);
    renderTerrain();
  }

  // --- Input ---
  function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = W / rect.width;
    const scaleY = H / rect.height;
    if (e.touches) {
      return {
        x: (e.touches[0].clientX - rect.left) * scaleX,
        y: (e.touches[0].clientY - rect.top) * scaleY
      };
    }
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  canvas.addEventListener('mousedown', (e) => {
    isInteracting = true;
    const pos = getPos(e);
    mouseX = pos.x; mouseY = pos.y;
    if (!hasInteracted) {
      hasInteracted = true;
      info.classList.add('faded');
    }
  });
  canvas.addEventListener('mousemove', (e) => {
    const pos = getPos(e);
    mouseX = pos.x; mouseY = pos.y;
    if (e.buttons === 1) isInteracting = true;
  });
  canvas.addEventListener('mouseup', () => { isInteracting = false; });
  canvas.addEventListener('mouseleave', () => { isInteracting = false; mouseX = -1000; mouseY = -1000; });

  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    isInteracting = true;
    const pos = getPos(e);
    mouseX = pos.x; mouseY = pos.y;
    if (!hasInteracted) {
      hasInteracted = true;
      info.classList.add('faded');
    }
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const pos = getPos(e);
    mouseX = pos.x; mouseY = pos.y;
  }, { passive: false });
  canvas.addEventListener('touchend', () => { isInteracting = false; });

  // --- Main loop ---
  let lastTime = 0;
  let frameCount = 0;

  function loop(time) {
    requestAnimationFrame(loop);
    const dt = time - lastTime;
    lastTime = time;
    frameCount++;

    if (isInteracting && mouseX >= 0 && mouseY >= 0 && mouseX < W && mouseY < H) {
      erode(mouseX, mouseY);
      markDirty(mouseX, mouseY, BRUSH_RADIUS);
    }

    updateParticles();

    // Render dirty terrain region
    renderDirty();

    // Draw particles over terrain
    drawParticles();

    // Update depth indicator periodically
    if (frameCount % 6 === 0) {
      updateDepthIndicator();
    }
  }

  init();
  requestAnimationFrame(loop);

  // Handle resize (reinitialize, losing progress - that's erosion for you)
  let resizeTimeout;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(() => {
      init();
    }, 300);
  });
})();
