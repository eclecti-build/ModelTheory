(function () {
  'use strict';

  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const hint = document.getElementById('hint');

  let W, H;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  // --- Pseudorandom with seed ---
  let seed = 91827364;
  function rand() {
    seed = (seed * 16807 + 0) % 2147483647;
    return (seed - 1) / 2147483646;
  }

  // --- Perlin-like noise (value noise with smoothing) ---
  const NOISE_SIZE = 256;
  const noiseTable = [];
  for (let i = 0; i < NOISE_SIZE; i++) noiseTable[i] = rand();

  function noise1D(x) {
    const xi = Math.floor(x) & (NOISE_SIZE - 1);
    const xf = x - Math.floor(x);
    const t = xf * xf * (3 - 2 * xf);
    return noiseTable[xi] * (1 - t) + noiseTable[(xi + 1) & (NOISE_SIZE - 1)] * t;
  }

  function noise2D(x, y) {
    const yi = Math.floor(y) & (NOISE_SIZE - 1);
    const yf = y - Math.floor(y);
    const t = yf * yf * (3 - 2 * yf);
    seed = 91827364 + yi * 7919;
    const a = noise1D(x + yi * 0.7653);
    seed = 91827364 + ((yi + 1) & (NOISE_SIZE - 1)) * 7919;
    const b = noise1D(x + ((yi + 1) & (NOISE_SIZE - 1)) * 0.7653);
    return a * (1 - t) + b * t;
  }

  function fbm(x, y, octaves) {
    let v = 0, amp = 1, freq = 1, total = 0;
    for (let i = 0; i < octaves; i++) {
      v += noise2D(x * freq, y * freq) * amp;
      total += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return v / total;
  }

  // --- Strata layers ---
  // Each layer has a base depth (fraction of H), color palette, permeability, and texture params
  const LAYERS = [
    { depth: 0.00, name: 'sky',      baseColor: [30, 28, 38],    perm: 1.0, grain: 0 },
    { depth: 0.08, name: 'grass',     baseColor: [55, 62, 35],    perm: 0.9, grain: 0.3 },
    { depth: 0.13, name: 'topsoil',   baseColor: [60, 45, 30],    perm: 0.85, grain: 0.5 },
    { depth: 0.28, name: 'subsoil',   baseColor: [80, 60, 40],    perm: 0.6, grain: 0.4 },
    { depth: 0.45, name: 'clay',      baseColor: [95, 75, 55],    perm: 0.15, grain: 0.2 },
    { depth: 0.58, name: 'sand',      baseColor: [130, 115, 80],  perm: 0.8, grain: 0.7 },
    { depth: 0.72, name: 'gravel',    baseColor: [90, 85, 75],    perm: 0.7, grain: 0.9 },
    { depth: 0.85, name: 'bedrock',   baseColor: [55, 50, 48],    perm: 0.02, grain: 0.1 },
  ];

  function getLayerBoundary(layerIdx, xNorm) {
    if (layerIdx === 0) return 0;
    const layer = LAYERS[layerIdx];
    const baseY = layer.depth;
    const wobble = fbm(xNorm * 4 + layerIdx * 13.7, layerIdx * 3.1, 3) * 0.04 - 0.02;
    return baseY + wobble;
  }

  function getLayerAt(xNorm, yNorm) {
    for (let i = LAYERS.length - 1; i >= 0; i--) {
      if (yNorm >= getLayerBoundary(i, xNorm)) return i;
    }
    return 0;
  }

  // --- Water particles ---
  const waterDrops = [];
  const MAX_WATER = 600;

  function addWater(xNorm, yNorm, count) {
    for (let i = 0; i < count; i++) {
      if (waterDrops.length >= MAX_WATER) waterDrops.shift();
      waterDrops.push({
        x: xNorm + (Math.random() - 0.5) * 0.04,
        y: yNorm + (Math.random() - 0.5) * 0.02,
        vx: (Math.random() - 0.5) * 0.0003,
        vy: 0.0002 + Math.random() * 0.0003,
        life: 1.0,
        size: 1.5 + Math.random() * 2,
      });
    }
  }

  function updateWater() {
    for (let i = waterDrops.length - 1; i >= 0; i--) {
      const d = waterDrops[i];
      const li = getLayerAt(d.x, d.y);
      const layer = LAYERS[li];
      const perm = layer.perm;

      // Gravity + permeability
      d.vy += 0.00004;
      d.vy *= (0.7 + perm * 0.3);
      d.vx *= 0.98;

      // Low permeability causes lateral spread
      if (perm < 0.3) {
        d.vx += (Math.random() - 0.5) * 0.0006;
        d.vy *= 0.4;
      }

      d.x += d.vx;
      d.y += d.vy;
      d.life -= 0.0008;

      if (d.life <= 0 || d.y > 1.05 || d.y < 0 || d.x < -0.05 || d.x > 1.05) {
        waterDrops.splice(i, 1);
      }
    }
  }

  // --- Root system ---
  const roots = [];
  const MAX_ROOTS = 3;
  const ROOT_SEGMENTS_MAX = 800;

  function initRoots() {
    roots.length = 0;
    for (let i = 0; i < MAX_ROOTS; i++) {
      const baseX = 0.2 + Math.random() * 0.6;
      roots.push({
        segments: [{ x: baseX, y: 0.08, thickness: 2.5 }],
        growDir: Math.PI * 0.5 + (Math.random() - 0.5) * 0.3,
        growSpeed: 0.0006 + Math.random() * 0.0003,
        alive: true,
        branches: [],
        branchChance: 0.015,
        maxDepth: 0.5 + Math.random() * 0.3,
      });
    }
  }
  initRoots();

  function growRoot(root) {
    if (!root.alive) return;
    const last = root.segments[root.segments.length - 1];
    if (root.segments.length >= ROOT_SEGMENTS_MAX) { root.alive = false; return; }
    if (last.y > root.maxDepth) { root.alive = false; return; }

    const li = getLayerAt(last.x, last.y);
    const perm = LAYERS[li].perm;
    if (perm < 0.05) { root.alive = false; return; }

    // Roots grow toward water
    let waterPullX = 0, waterPullY = 0, waterCount = 0;
    for (let w = 0; w < waterDrops.length; w++) {
      const wd = waterDrops[w];
      const dx = wd.x - last.x;
      const dy = wd.y - last.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 0.15 && dist > 0.001) {
        const pull = 1 / (dist * dist + 0.01);
        waterPullX += dx * pull;
        waterPullY += dy * pull;
        waterCount++;
      }
    }

    if (waterCount > 0) {
      const mag = Math.sqrt(waterPullX * waterPullX + waterPullY * waterPullY) + 0.001;
      waterPullX /= mag;
      waterPullY /= mag;
      const waterAngle = Math.atan2(waterPullY, waterPullX);
      root.growDir += (waterAngle - root.growDir) * 0.08;
    }

    // Add wandering
    root.growDir += (Math.random() - 0.5) * 0.2;
    // Bias downward
    root.growDir += (Math.PI * 0.5 - root.growDir) * 0.02;

    const speed = root.growSpeed * (0.5 + perm * 0.5);
    const nx = last.x + Math.cos(root.growDir) * speed;
    const ny = last.y + Math.sin(root.growDir) * speed;
    const thickness = Math.max(0.3, last.thickness * 0.997);

    root.segments.push({ x: nx, y: ny, thickness });

    // Branching
    if (Math.random() < root.branchChance && root.branches.length < 6) {
      root.branches.push({
        segments: [{ x: nx, y: ny, thickness: thickness * 0.6 }],
        growDir: root.growDir + (Math.random() - 0.5) * 1.2,
        growSpeed: speed * 0.7,
        alive: true,
        branches: [],
        branchChance: root.branchChance * 0.4,
        maxDepth: root.maxDepth,
      });
    }

    // Grow sub-branches
    for (let b = 0; b < root.branches.length; b++) {
      growRoot(root.branches[b]);
    }
  }

  // --- Small organisms ---
  const organisms = [];
  const NUM_ORGANISMS = 20;

  function initOrganisms() {
    organisms.length = 0;
    for (let i = 0; i < NUM_ORGANISMS; i++) {
      organisms.push({
        x: Math.random(),
        y: 0.15 + Math.random() * 0.65,
        vx: (Math.random() - 0.5) * 0.0004,
        vy: (Math.random() - 0.5) * 0.0002,
        size: 1 + Math.random() * 2,
        color: [
          180 + Math.floor(Math.random() * 60),
          160 + Math.floor(Math.random() * 60),
          130 + Math.floor(Math.random() * 40),
        ],
        wigglePhase: Math.random() * Math.PI * 2,
        wiggleSpeed: 0.02 + Math.random() * 0.04,
      });
    }
  }
  initOrganisms();

  function updateOrganisms() {
    for (let i = 0; i < organisms.length; i++) {
      const o = organisms[i];
      o.wigglePhase += o.wiggleSpeed;
      o.vx += Math.sin(o.wigglePhase) * 0.00002;
      o.vy += Math.cos(o.wigglePhase * 1.3) * 0.00001;
      o.vx *= 0.99;
      o.vy *= 0.99;
      o.x += o.vx;
      o.y += o.vy;

      // Stay in soil
      if (o.y < 0.1) o.vy += 0.00005;
      if (o.y > 0.82) o.vy -= 0.00005;
      if (o.x < 0.02) o.vx += 0.00005;
      if (o.x > 0.98) o.vx -= 0.00005;
    }
  }

  // --- Rendering ---
  let frame = 0;

  // Pre-render the static strata into an offscreen canvas
  let strataCanvas = null;
  let lastStrataW = 0, lastStrataH = 0;

  function renderStrata() {
    if (strataCanvas && lastStrataW === W && lastStrataH === H) return;
    strataCanvas = document.createElement('canvas');
    strataCanvas.width = W;
    strataCanvas.height = H;
    const sctx = strataCanvas.getContext('2d');
    lastStrataW = W;
    lastStrataH = H;

    // Pixel-by-pixel rendering of strata (at reduced resolution, then scale)
    const scale = 3;
    const sw = Math.ceil(W / scale);
    const sh = Math.ceil(H / scale);
    const imgData = sctx.createImageData(sw, sh);
    const px = imgData.data;

    for (let y = 0; y < sh; y++) {
      const yNorm = y / sh;
      for (let x = 0; x < sw; x++) {
        const xNorm = x / sw;
        const li = getLayerAt(xNorm, yNorm);
        const layer = LAYERS[li];
        const [br, bg, bb] = layer.baseColor;

        // Texture noise
        const n1 = fbm(xNorm * 30, yNorm * 30, 3);
        const n2 = fbm(xNorm * 60 + 100, yNorm * 60 + 100, 2);
        const grain = layer.grain;
        const texVar = (n1 - 0.5) * grain * 40 + (n2 - 0.5) * grain * 15;

        // Depth darkening
        const depthDarken = yNorm * 0.15;

        let r = br + texVar - depthDarken * 40;
        let g = bg + texVar * 0.8 - depthDarken * 35;
        let b = bb + texVar * 0.6 - depthDarken * 25;

        // Subtle horizontal banding in sedimentary layers
        if (li >= 3 && li <= 6) {
          const band = Math.sin(yNorm * 200 + n1 * 10) * 0.5 + 0.5;
          r += band * 6 - 3;
          g += band * 5 - 2.5;
          b += band * 4 - 2;
        }

        // Pebbles in gravel layer
        if (li === 6) {
          const pebble = fbm(xNorm * 80, yNorm * 80, 2);
          if (pebble > 0.62) {
            r += 20;
            g += 18;
            b += 15;
          }
        }

        r = Math.max(0, Math.min(255, r));
        g = Math.max(0, Math.min(255, g));
        b = Math.max(0, Math.min(255, b));

        const idx = (y * sw + x) * 4;
        px[idx] = r;
        px[idx + 1] = g;
        px[idx + 2] = b;
        px[idx + 3] = 255;
      }
    }

    // Draw low-res image and scale up
    const tmpCanvas = document.createElement('canvas');
    tmpCanvas.width = sw;
    tmpCanvas.height = sh;
    tmpCanvas.getContext('2d').putImageData(imgData, 0, 0);
    sctx.imageSmoothingEnabled = true;
    sctx.drawImage(tmpCanvas, 0, 0, W, H);
  }

  function drawRootSystem(root, alpha) {
    if (root.segments.length < 2) return;
    ctx.beginPath();
    const s0 = root.segments[0];
    ctx.moveTo(s0.x * W, s0.y * H);
    for (let i = 1; i < root.segments.length; i++) {
      const s = root.segments[i];
      ctx.lineTo(s.x * W, s.y * H);
    }
    ctx.strokeStyle = `rgba(70, 50, 30, ${alpha})`;
    ctx.lineWidth = root.segments[0].thickness;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Finer lines for detail
    if (root.segments.length > 4) {
      ctx.beginPath();
      ctx.moveTo(root.segments[0].x * W, root.segments[0].y * H);
      for (let i = 1; i < root.segments.length; i++) {
        ctx.lineTo(root.segments[i].x * W, root.segments[i].y * H);
      }
      ctx.strokeStyle = `rgba(90, 65, 40, ${alpha * 0.5})`;
      ctx.lineWidth = Math.max(0.5, root.segments[0].thickness * 0.5);
      ctx.stroke();
    }

    for (let b = 0; b < root.branches.length; b++) {
      drawRootSystem(root.branches[b], alpha * 0.85);
    }
  }

  // Sky gradient with subtle stars
  function drawSky() {
    const skyH = H * 0.08;
    const grad = ctx.createLinearGradient(0, 0, 0, skyH);
    grad.addColorStop(0, '#12101a');
    grad.addColorStop(0.6, '#1a1825');
    grad.addColorStop(1, '#222030');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, skyH + 10);

    // A few dim stars
    seed = 555;
    for (let i = 0; i < 30; i++) {
      const sx = rand() * W;
      const sy = rand() * skyH * 0.85;
      const brightness = 0.2 + rand() * 0.4;
      const twinkle = 0.7 + Math.sin(frame * 0.02 + i * 2.3) * 0.3;
      ctx.fillStyle = `rgba(200, 195, 210, ${brightness * twinkle})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 0.5 + rand() * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Surface grass blades
  function drawGrass() {
    seed = 12345;
    const grassY = H * 0.08;
    const bladeCount = Math.floor(W * 0.6);
    for (let i = 0; i < bladeCount; i++) {
      const bx = rand() * W;
      const baseY = grassY + (fbm(bx / W * 4, 0.5, 2) - 0.5) * H * 0.02;
      const height = 8 + rand() * 18;
      const lean = Math.sin(frame * 0.015 + bx * 0.01) * 3 + (rand() - 0.5) * 4;
      const greenBase = 50 + rand() * 40;
      rand(); // advance rng for consistent blade appearance

      ctx.beginPath();
      ctx.moveTo(bx, baseY);
      ctx.quadraticCurveTo(bx + lean * 0.5, baseY - height * 0.6, bx + lean, baseY - height);
      ctx.strokeStyle = `rgba(${30 + rand() * 20}, ${greenBase}, ${20 + rand() * 15}, 0.7)`;
      ctx.lineWidth = 0.8 + rand() * 0.6;
      ctx.stroke();
    }
  }

  function render() {
    frame++;
    ctx.clearRect(0, 0, W, H);

    // Grow roots slowly
    if (frame % 3 === 0) {
      for (let r = 0; r < roots.length; r++) {
        growRoot(roots[r]);
      }
    }

    updateWater();
    updateOrganisms();

    // Draw strata background
    renderStrata();
    if (strataCanvas) {
      ctx.drawImage(strataCanvas, 0, 0, W, H);
    }

    // Draw sky
    drawSky();

    // Draw surface grass
    drawGrass();

    // Draw roots
    for (let r = 0; r < roots.length; r++) {
      drawRootSystem(roots[r], 0.8);
    }

    // Draw water
    for (let i = 0; i < waterDrops.length; i++) {
      const d = waterDrops[i];
      const alpha = d.life * 0.6;
      const size = d.size;

      ctx.beginPath();
      ctx.arc(d.x * W, d.y * H, size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(100, 150, 200, ${alpha})`;
      ctx.fill();

      // Glow
      ctx.beginPath();
      ctx.arc(d.x * W, d.y * H, size * 2.5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(80, 130, 190, ${alpha * 0.15})`;
      ctx.fill();
    }

    // Draw organisms
    for (let i = 0; i < organisms.length; i++) {
      const o = organisms[i];
      const [or, og, ob] = o.color;
      const wiggle = Math.sin(o.wigglePhase) * o.size * 0.3;

      // Body
      ctx.beginPath();
      ctx.ellipse(
        o.x * W, o.y * H,
        o.size * 1.5 + wiggle * 0.3, o.size,
        Math.sin(o.wigglePhase * 0.5) * 0.2,
        0, Math.PI * 2
      );
      ctx.fillStyle = `rgba(${or}, ${og}, ${ob}, 0.5)`;
      ctx.fill();

      // Highlight
      ctx.beginPath();
      ctx.arc(o.x * W - o.size * 0.3, o.y * H - o.size * 0.2, o.size * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${Math.min(255, or + 40)}, ${Math.min(255, og + 30)}, ${Math.min(255, ob + 20)}, 0.3)`;
      ctx.fill();
    }

    // Subtle surface line
    ctx.beginPath();
    for (let x = 0; x <= W; x += 3) {
      const xn = x / W;
      const sy = H * getLayerBoundary(1, xn);
      if (x === 0) ctx.moveTo(x, sy);
      else ctx.lineTo(x, sy);
    }
    ctx.strokeStyle = 'rgba(80, 90, 50, 0.3)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Moisture accumulation glow on clay layer
    if (waterDrops.length > 10) {
      const clayTop = 0.45 * H;
      const clayGrad = ctx.createLinearGradient(0, clayTop - 20, 0, clayTop + 30);
      clayGrad.addColorStop(0, 'rgba(60, 100, 150, 0)');
      clayGrad.addColorStop(0.5, `rgba(60, 100, 150, ${Math.min(0.12, waterDrops.length * 0.0004)})`);
      clayGrad.addColorStop(1, 'rgba(60, 100, 150, 0)');
      ctx.fillStyle = clayGrad;
      ctx.fillRect(0, clayTop - 20, W, 50);
    }

    requestAnimationFrame(render);
  }

  // Input handling
  let hintVisible = true;

  canvas.addEventListener('click', function (e) {
    const rect = canvas.getBoundingClientRect();
    const xn = (e.clientX - rect.left) / rect.width;
    const yn = (e.clientY - rect.top) / rect.height;
    addWater(xn, yn, 25);
    if (hintVisible) {
      hint.style.opacity = '0';
      hintVisible = false;
    }
  });

  canvas.addEventListener('mousemove', function (e) {
    if (e.buttons === 1) {
      const rect = canvas.getBoundingClientRect();
      const xn = (e.clientX - rect.left) / rect.width;
      const yn = (e.clientY - rect.top) / rect.height;
      addWater(xn, yn, 3);
    }
  });

  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const touch = e.touches[0];
    const xn = (touch.clientX - rect.left) / rect.width;
    const yn = (touch.clientY - rect.top) / rect.height;
    addWater(xn, yn, 5);
    if (hintVisible) {
      hint.style.opacity = '0';
      hintVisible = false;
    }
  }, { passive: false });

  render();
})();
