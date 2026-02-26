(function () {
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const elapsedEl = document.getElementById('elapsed');
  const grainsEl = document.getElementById('grains');
  const hintEl = document.getElementById('hint');

  let W, H, cx, cy;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    cx = W / 2;
    cy = H / 2;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  window.addEventListener('resize', resize);

  // --- Monolith: grid of cells that can erode ---

  const CELL_SIZE = 3;
  const MONOLITH_COLS = 80;
  const MONOLITH_ROWS = 120;
  const MONOLITH_W = MONOLITH_COLS * CELL_SIZE;
  const MONOLITH_H = MONOLITH_ROWS * CELL_SIZE;

  // Each cell: 1 = solid, 0 = eroded
  const cells = new Uint8Array(MONOLITH_COLS * MONOLITH_ROWS);
  let solidCount = 0;

  // Shape the monolith: a tall, slightly irregular obelisk
  function initMonolith() {
    cells.fill(0);
    solidCount = 0;
    for (let r = 0; r < MONOLITH_ROWS; r++) {
      const t = r / MONOLITH_ROWS;
      // Taper: wider at bottom, narrower at top
      const halfWidth = Math.floor(MONOLITH_COLS * 0.5 * (0.3 + 0.7 * (1 - t * t * 0.6)));
      const centerCol = Math.floor(MONOLITH_COLS / 2);
      for (let c = centerCol - halfWidth; c <= centerCol + halfWidth; c++) {
        if (c >= 0 && c < MONOLITH_COLS) {
          // Add slight irregularity at edges
          const distFromEdge = Math.min(c - (centerCol - halfWidth), (centerCol + halfWidth) - c);
          if (distFromEdge > 0 || Math.random() > 0.3) {
            cells[r * MONOLITH_COLS + c] = 1;
            solidCount++;
          }
        }
      }
    }
    totalSolid = solidCount;
  }

  let totalSolid = 0;
  initMonolith();

  // Monolith position (top-left corner in world coords)
  function monolithX() { return cx - MONOLITH_W / 2; }
  function monolithY() { return cy - MONOLITH_H / 2 + 20; }

  // --- Particles (eroded grains) ---

  const MAX_PARTICLES = 12000;
  const px = new Float32Array(MAX_PARTICLES);
  const py = new Float32Array(MAX_PARTICLES);
  const pvx = new Float32Array(MAX_PARTICLES);
  const pvy = new Float32Array(MAX_PARTICLES);
  const plife = new Float32Array(MAX_PARTICLES);
  const pmaxLife = new Float32Array(MAX_PARTICLES);
  const psize = new Float32Array(MAX_PARTICLES);
  const phue = new Float32Array(MAX_PARTICLES); // warm hue offset
  let pCount = 0;
  let totalGrains = 0;

  function spawnParticle(x, y) {
    if (pCount >= MAX_PARTICLES) {
      // Recycle oldest
      let oldest = 0;
      let oldestLife = plife[0] / pmaxLife[0];
      for (let i = 1; i < pCount; i++) {
        const ratio = plife[i] / pmaxLife[i];
        if (ratio > oldestLife) {
          oldest = i;
          oldestLife = ratio;
        }
      }
      const i = oldest;
      px[i] = x;
      py[i] = y;
      pvx[i] = (Math.random() - 0.5) * 1.2;
      pvy[i] = -Math.random() * 0.8 - 0.2;
      pmaxLife[i] = 200 + Math.random() * 400;
      plife[i] = 0;
      psize[i] = 1 + Math.random() * 2;
      phue[i] = Math.random() * 30 - 10;
      totalGrains++;
      return;
    }
    const i = pCount++;
    px[i] = x;
    py[i] = y;
    pvx[i] = (Math.random() - 0.5) * 1.2;
    pvy[i] = -Math.random() * 0.8 - 0.2;
    pmaxLife[i] = 200 + Math.random() * 400;
    plife[i] = 0;
    psize[i] = 1 + Math.random() * 2;
    phue[i] = Math.random() * 30 - 10;
    totalGrains++;
  }

  // --- Wind field: subtle Perlin-like noise ---

  function noise2d(x, y) {
    const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
    return n - Math.floor(n);
  }

  function smoothNoise(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const a = noise2d(ix, iy);
    const b = noise2d(ix + 1, iy);
    const c = noise2d(ix, iy + 1);
    const d = noise2d(ix + 1, iy + 1);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }

  function fbm(x, y) {
    let val = 0, amp = 0.5, freq = 1;
    for (let i = 0; i < 4; i++) {
      val += amp * smoothNoise(x * freq, y * freq);
      amp *= 0.5;
      freq *= 2;
    }
    return val;
  }

  // --- Natural erosion ---

  let erosionTimer = 0;
  const BASE_EROSION_INTERVAL = 3; // frames between natural erosion events
  let windAngle = 0;
  let windSpeed = 0.3;

  function isExposed(r, c) {
    // A cell is exposed if at least one neighbor is empty
    if (r <= 0 || r >= MONOLITH_ROWS - 1 || c <= 0 || c >= MONOLITH_COLS - 1) return true;
    const idx = r * MONOLITH_COLS + c;
    if (!cells[idx]) return false;
    return (
      !cells[(r - 1) * MONOLITH_COLS + c] ||
      !cells[(r + 1) * MONOLITH_COLS + c] ||
      !cells[r * MONOLITH_COLS + c - 1] ||
      !cells[r * MONOLITH_COLS + c + 1] ||
      !cells[(r - 1) * MONOLITH_COLS + c - 1] ||
      !cells[(r - 1) * MONOLITH_COLS + c + 1] ||
      !cells[(r + 1) * MONOLITH_COLS + c - 1] ||
      !cells[(r + 1) * MONOLITH_COLS + c + 1]
    );
  }

  function erodeRandom(count) {
    if (solidCount <= 0) return;
    let attempts = 0;
    let eroded = 0;
    while (eroded < count && attempts < count * 20) {
      attempts++;
      const r = Math.floor(Math.random() * MONOLITH_ROWS);
      const c = Math.floor(Math.random() * MONOLITH_COLS);
      const idx = r * MONOLITH_COLS + c;
      if (cells[idx] && isExposed(r, c)) {
        // Wind bias: cells on the windward side erode faster
        const windBias = 0.5 + 0.5 * Math.sin(windAngle + c / MONOLITH_COLS * Math.PI);
        if (Math.random() < windBias) {
          cells[idx] = 0;
          solidCount--;
          eroded++;
          const wx = monolithX() + c * CELL_SIZE + CELL_SIZE / 2;
          const wy = monolithY() + r * CELL_SIZE + CELL_SIZE / 2;
          spawnParticle(wx, wy);
        }
      }
    }
  }

  function erodeAtPoint(worldX, worldY, radius) {
    const mx = monolithX();
    const my = monolithY();
    const col = Math.floor((worldX - mx) / CELL_SIZE);
    const row = Math.floor((worldY - my) / CELL_SIZE);
    const cellRadius = Math.ceil(radius / CELL_SIZE);
    let count = 0;
    for (let dr = -cellRadius; dr <= cellRadius; dr++) {
      for (let dc = -cellRadius; dc <= cellRadius; dc++) {
        const r = row + dr;
        const c = col + dc;
        if (r < 0 || r >= MONOLITH_ROWS || c < 0 || c >= MONOLITH_COLS) continue;
        const dist = Math.sqrt(dr * dr + dc * dc);
        if (dist > cellRadius) continue;
        const idx = r * MONOLITH_COLS + c;
        if (cells[idx] && (isExposed(r, c) || Math.random() < 0.3)) {
          const prob = 1 - (dist / cellRadius) * 0.7;
          if (Math.random() < prob) {
            cells[idx] = 0;
            solidCount--;
            count++;
            const wx = mx + c * CELL_SIZE + CELL_SIZE / 2;
            const wy = my + r * CELL_SIZE + CELL_SIZE / 2;
            spawnParticle(wx, wy);
          }
        }
      }
    }
    return count;
  }

  // --- Interaction ---

  let hintVisible = true;
  let interacted = false;

  canvas.addEventListener('click', function (e) {
    if (!interacted) {
      interacted = true;
      hintEl.classList.add('hidden');
      setTimeout(function () { hintEl.style.display = 'none'; }, 2000);
    }
    erodeAtPoint(e.clientX, e.clientY, 40);
  });

  canvas.addEventListener('mousemove', function (e) {
    if (e.buttons === 1) {
      erodeAtPoint(e.clientX, e.clientY, 20);
    }
  });

  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    if (!interacted) {
      interacted = true;
      hintEl.classList.add('hidden');
      setTimeout(function () { hintEl.style.display = 'none'; }, 2000);
    }
    for (let i = 0; i < e.touches.length; i++) {
      erodeAtPoint(e.touches[i].clientX, e.touches[i].clientY, 40);
    }
  }, { passive: false });

  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    for (let i = 0; i < e.touches.length; i++) {
      erodeAtPoint(e.touches[i].clientX, e.touches[i].clientY, 20);
    }
  }, { passive: false });

  // --- Time tracking ---

  const startTime = Date.now();

  function formatElapsed() {
    const s = Math.floor((Date.now() - startTime) / 1000);
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return m + ':' + (sec < 10 ? '0' : '') + sec;
  }

  // --- Rendering ---

  let frame = 0;

  // Color palette for monolith: warm sandstone gradient
  function monolithColor(r, c, t) {
    const rowT = r / MONOLITH_ROWS;
    const colT = c / MONOLITH_COLS;
    const n = fbm(c * 0.08 + t * 0.001, r * 0.08);
    const base = 0.25 + n * 0.15;
    const rr = Math.floor((140 + n * 60 + rowT * 20) * base);
    const gg = Math.floor((110 + n * 40 + rowT * 10) * base);
    const bb = Math.floor((80 + n * 30) * base);
    return 'rgb(' + rr + ',' + gg + ',' + bb + ')';
  }

  // Subtle dust/atmosphere layer
  function drawAtmosphere(t) {
    const gradient = ctx.createRadialGradient(cx, cy, 50, cx, cy, Math.max(W, H) * 0.7);
    gradient.addColorStop(0, 'rgba(140, 110, 80, 0.015)');
    gradient.addColorStop(0.5, 'rgba(80, 60, 40, 0.01)');
    gradient.addColorStop(1, 'rgba(10, 10, 15, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);
  }

  function drawMonolith(t) {
    const mx = monolithX();
    const my = monolithY();

    for (let r = 0; r < MONOLITH_ROWS; r++) {
      for (let c = 0; c < MONOLITH_COLS; c++) {
        if (!cells[r * MONOLITH_COLS + c]) continue;
        ctx.fillStyle = monolithColor(r, c, t);
        ctx.fillRect(mx + c * CELL_SIZE, my + r * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      }
    }

    // Subtle shadow beneath
    const shadowGrad = ctx.createLinearGradient(
      mx, my + MONOLITH_H,
      mx, my + MONOLITH_H + 30
    );
    shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.3)');
    shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.fillRect(mx - 10, my + MONOLITH_H, MONOLITH_W + 20, 30);
  }

  function drawParticles(t) {
    for (let i = 0; i < pCount; i++) {
      const lifeRatio = plife[i] / pmaxLife[i];
      if (lifeRatio >= 1) continue;

      const alpha = lifeRatio < 0.1
        ? lifeRatio / 0.1
        : 1 - (lifeRatio - 0.1) / 0.9;

      const hue = 30 + phue[i];
      const sat = 30 + lifeRatio * 20;
      const light = 40 + lifeRatio * 20;
      const size = psize[i] * (1 + lifeRatio * 0.5);

      ctx.globalAlpha = alpha * 0.7;
      ctx.fillStyle = 'hsl(' + hue + ',' + sat + '%,' + light + '%)';
      ctx.beginPath();
      ctx.arc(px[i], py[i], size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Subtle ground line where particles settle
  function drawGround(t) {
    const groundY = monolithY() + MONOLITH_H + 10;
    const gradient = ctx.createLinearGradient(cx - 200, groundY, cx + 200, groundY);
    gradient.addColorStop(0, 'rgba(100, 80, 60, 0)');
    gradient.addColorStop(0.3, 'rgba(100, 80, 60, 0.08)');
    gradient.addColorStop(0.5, 'rgba(100, 80, 60, 0.12)');
    gradient.addColorStop(0.7, 'rgba(100, 80, 60, 0.08)');
    gradient.addColorStop(1, 'rgba(100, 80, 60, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(cx - 200, groundY, 400, 2);
  }

  // Accumulated dust on ground
  const dustPiles = new Float32Array(400); // horizontal dust accumulation

  function accumulateDust(x) {
    const mx = monolithX();
    const relX = Math.floor(x - (cx - 200));
    if (relX >= 0 && relX < 400) {
      dustPiles[relX] += 0.15;
      // Spread slightly
      if (relX > 0) dustPiles[relX - 1] += 0.05;
      if (relX < 399) dustPiles[relX + 1] += 0.05;
    }
  }

  function drawDustPiles() {
    const groundY = monolithY() + MONOLITH_H + 10;
    const baseX = cx - 200;
    ctx.fillStyle = 'rgba(110, 90, 65, 0.4)';
    for (let i = 0; i < 400; i++) {
      if (dustPiles[i] > 0.1) {
        const h = Math.min(dustPiles[i], 20);
        ctx.fillRect(baseX + i, groundY - h, 1, h);
      }
    }
  }

  function updateParticles() {
    const windX = Math.cos(windAngle) * windSpeed * 0.05;
    const windY = Math.sin(windAngle) * windSpeed * 0.02;
    const groundY = monolithY() + MONOLITH_H + 8;

    for (let i = pCount - 1; i >= 0; i--) {
      plife[i]++;
      if (plife[i] >= pmaxLife[i]) {
        accumulateDust(px[i]);
        // Swap with last
        pCount--;
        if (i < pCount) {
          px[i] = px[pCount];
          py[i] = py[pCount];
          pvx[i] = pvx[pCount];
          pvy[i] = pvy[pCount];
          plife[i] = plife[pCount];
          pmaxLife[i] = pmaxLife[pCount];
          psize[i] = psize[pCount];
          phue[i] = phue[pCount];
        }
        continue;
      }

      // Wind and gravity
      const nx = fbm(px[i] * 0.003 + frame * 0.002, py[i] * 0.003) - 0.5;
      const ny = fbm(px[i] * 0.003, py[i] * 0.003 + frame * 0.002) - 0.5;

      pvx[i] += nx * 0.03 + windX;
      pvy[i] += 0.008 + ny * 0.02 + windY; // gentle gravity

      // Damping
      pvx[i] *= 0.995;
      pvy[i] *= 0.995;

      px[i] += pvx[i];
      py[i] += pvy[i];

      // Settle on ground
      if (py[i] > groundY) {
        py[i] = groundY;
        pvy[i] *= -0.2;
        pvx[i] *= 0.8;
        if (Math.abs(pvy[i]) < 0.1) {
          plife[i] = pmaxLife[i] - 10; // fade out soon
        }
      }
    }
  }

  function drawPercentage() {
    if (totalSolid === 0) return;
    const pct = ((1 - solidCount / totalSolid) * 100).toFixed(1);
    ctx.save();
    ctx.font = '10px "Courier New", monospace';
    ctx.fillStyle = 'rgba(180, 160, 140, 0.25)';
    ctx.textAlign = 'right';
    ctx.fillText(pct + '% eroded', W - 20, H - 20);
    ctx.restore();
  }

  function animate() {
    frame++;

    // Update wind slowly
    windAngle += 0.001 * Math.sin(frame * 0.0003);
    windSpeed = 0.2 + 0.15 * Math.sin(frame * 0.001);

    // Natural erosion
    erosionTimer++;
    if (erosionTimer >= BASE_EROSION_INTERVAL && solidCount > 0) {
      erosionTimer = 0;
      const erosionStrength = 1 + Math.floor(frame / 1000);
      erodeRandom(Math.min(erosionStrength, 4));
    }

    // Update
    updateParticles();

    // Draw
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, W, H);

    drawAtmosphere(frame);
    drawGround(frame);
    drawDustPiles();
    drawMonolith(frame);
    drawParticles(frame);
    drawPercentage();

    // Update UI
    if (frame % 30 === 0) {
      elapsedEl.textContent = formatElapsed();
      grainsEl.textContent = totalGrains.toLocaleString() + ' grains released';
    }

    requestAnimationFrame(animate);
  }

  animate();
})();
