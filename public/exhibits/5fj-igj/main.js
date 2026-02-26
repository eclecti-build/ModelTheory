(function () {
  'use strict';

  const canvas = document.getElementById('tidal');
  const ctx = canvas.getContext('2d');
  const prompt = document.getElementById('prompt');

  let W, H;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let mouse = { x: -1000, y: -1000, active: false };
  let hasInteracted = false;
  let time = 0;

  // Memory trail: stores past cursor positions with timestamps
  const memories = [];
  const MAX_MEMORIES = 600;
  const MEMORY_LIFETIME = 12000; // ms

  // Particle system
  const PARTICLE_COUNT = 2500;
  const particles = [];

  // Wave field parameters
  const FIELD_RESOLUTION = 24;
  let fieldCols, fieldRows;
  let flowField = [];

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    fieldCols = Math.ceil(W / FIELD_RESOLUTION) + 1;
    fieldRows = Math.ceil(H / FIELD_RESOLUTION) + 1;
    flowField = new Float32Array(fieldCols * fieldRows * 2);
  }

  function initParticles() {
    particles.length = 0;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particles.push(createParticle());
    }
  }

  function createParticle() {
    return {
      x: Math.random() * W,
      y: Math.random() * H,
      vx: 0,
      vy: 0,
      life: Math.random(),
      speed: 0.3 + Math.random() * 0.7,
      size: 0.5 + Math.random() * 1.5,
      depth: Math.random(), // 0 = deep, 1 = surface
    };
  }

  // Simplex-like noise using sine combinations
  function flowNoise(x, y, t) {
    const s = 0.003;
    const ax = Math.sin(x * s * 1.1 + t * 0.4) + Math.sin(y * s * 0.9 + t * 0.3);
    const ay = Math.cos(x * s * 0.8 + t * 0.35) + Math.cos(y * s * 1.2 + t * 0.45);
    const bx = Math.sin((x + y) * s * 0.6 + t * 0.25);
    const by = Math.cos((x - y) * s * 0.7 + t * 0.2);
    return {
      fx: (ax + bx) * 0.33,
      fy: (ay + by) * 0.33,
    };
  }

  function updateFlowField() {
    for (let row = 0; row < fieldRows; row++) {
      for (let col = 0; col < fieldCols; col++) {
        const px = col * FIELD_RESOLUTION;
        const py = row * FIELD_RESOLUTION;
        const { fx, fy } = flowNoise(px, py, time);

        // Memory disturbance: ripple outward from remembered touches
        let mx = 0, my = 0;
        const now = performance.now();
        for (let i = memories.length - 1; i >= 0; i--) {
          const mem = memories[i];
          const age = (now - mem.t) / MEMORY_LIFETIME;
          if (age > 1) continue;

          const dx = px - mem.x;
          const dy = py - mem.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const rippleRadius = age * 300 + 30;
          const rippleWidth = 60 + age * 80;

          const distFromRipple = Math.abs(dist - rippleRadius);
          if (distFromRipple < rippleWidth) {
            const strength = (1 - age) * (1 - distFromRipple / rippleWidth) * 2.5;
            const angle = Math.atan2(dy, dx);
            // Tangential + radial flow
            mx += Math.cos(angle + Math.PI * 0.5) * strength * 0.7;
            my += Math.sin(angle + Math.PI * 0.5) * strength * 0.7;
            mx += Math.cos(angle) * strength * 0.3 * (1 - age);
            my += Math.sin(angle) * strength * 0.3 * (1 - age);
          }
        }

        // Direct mouse influence
        if (mouse.active) {
          const dx = px - mouse.x;
          const dy = py - mouse.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 200) {
            const strength = (1 - dist / 200) * 3;
            const angle = Math.atan2(dy, dx);
            mx += Math.cos(angle + Math.PI * 0.4) * strength;
            my += Math.sin(angle + Math.PI * 0.4) * strength;
          }
        }

        const idx = (row * fieldCols + col) * 2;
        flowField[idx] = fx + mx;
        flowField[idx + 1] = fy + my;
      }
    }
  }

  function sampleField(x, y) {
    const col = x / FIELD_RESOLUTION;
    const row = y / FIELD_RESOLUTION;
    const c0 = Math.floor(col);
    const r0 = Math.floor(row);
    const c1 = Math.min(c0 + 1, fieldCols - 1);
    const r1 = Math.min(r0 + 1, fieldRows - 1);
    const tx = col - c0;
    const ty = row - r0;

    const i00 = (r0 * fieldCols + c0) * 2;
    const i10 = (r0 * fieldCols + c1) * 2;
    const i01 = (r1 * fieldCols + c0) * 2;
    const i11 = (r1 * fieldCols + c1) * 2;

    const fx = (flowField[i00] * (1 - tx) + flowField[i10] * tx) * (1 - ty) +
               (flowField[i01] * (1 - tx) + flowField[i11] * tx) * ty;
    const fy = (flowField[i00 + 1] * (1 - tx) + flowField[i10 + 1] * tx) * (1 - ty) +
               (flowField[i01 + 1] * (1 - tx) + flowField[i11 + 1] * tx) * ty;

    return { fx, fy };
  }

  function updateParticles(dt) {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const { fx, fy } = sampleField(
        Math.max(0, Math.min(p.x, W - 1)),
        Math.max(0, Math.min(p.y, H - 1))
      );

      // Tidal base drift: slow vertical oscillation
      const tidalPull = Math.sin(time * 0.15 + p.x * 0.002) * 0.15;

      p.vx += fx * p.speed * dt * 60;
      p.vy += (fy + tidalPull) * p.speed * dt * 60;

      // Damping
      p.vx *= 0.96;
      p.vy *= 0.96;

      p.x += p.vx;
      p.y += p.vy;

      p.life -= dt * 0.015;

      // Wrap or respawn
      if (p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20 || p.life <= 0) {
        const np = createParticle();
        p.x = np.x;
        p.y = np.y;
        p.vx = 0;
        p.vy = 0;
        p.life = np.life;
        p.speed = np.speed;
        p.size = np.size;
        p.depth = np.depth;
      }
    }
  }

  function pruneMemories() {
    const now = performance.now();
    while (memories.length > 0 && now - memories[0].t > MEMORY_LIFETIME) {
      memories.shift();
    }
  }

  function drawBackground() {
    // Deep ocean gradient with subtle variation
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    const t1 = Math.sin(time * 0.08) * 0.01;
    grd.addColorStop(0, `rgb(${2 + t1 * 255}, ${6 + t1 * 100}, ${18 + t1 * 50})`);
    grd.addColorStop(0.5, '#020a14');
    grd.addColorStop(1, `rgb(${3 + t1 * 200}, ${8 + t1 * 80}, ${20 + t1 * 40})`);
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
  }

  function drawMemoryGlow() {
    const now = performance.now();
    for (let i = 0; i < memories.length; i++) {
      const mem = memories[i];
      const age = (now - mem.t) / MEMORY_LIFETIME;
      if (age > 1) continue;

      const alpha = (1 - age) * 0.06;
      const radius = age * 250 + 20;

      ctx.beginPath();
      ctx.arc(mem.x, mem.y, radius, 0, Math.PI * 2);
      const grad = ctx.createRadialGradient(mem.x, mem.y, 0, mem.x, mem.y, radius);
      grad.addColorStop(0, `rgba(80, 190, 220, ${alpha * 1.5})`);
      grad.addColorStop(0.4, `rgba(40, 140, 180, ${alpha * 0.6})`);
      grad.addColorStop(1, 'rgba(20, 80, 120, 0)');
      ctx.fillStyle = grad;
      ctx.fill();
    }
  }

  function drawParticles() {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const vel = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      const excitement = Math.min(vel / 3, 1);

      // Color shifts with depth and velocity
      const r = Math.floor(20 + p.depth * 40 + excitement * 100);
      const g = Math.floor(80 + p.depth * 80 + excitement * 120);
      const b = Math.floor(140 + p.depth * 60 + excitement * 60);
      const alpha = (0.15 + p.depth * 0.35 + excitement * 0.4) * p.life;

      const sz = p.size * (0.8 + excitement * 1.5);

      ctx.beginPath();
      ctx.arc(p.x, p.y, sz, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
      ctx.fill();

      // Phosphorescent glow on excited particles
      if (excitement > 0.3) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, sz * 3, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${r + 40}, ${g + 40}, ${b + 20}, ${alpha * 0.12 * excitement})`;
        ctx.fill();
      }
    }
  }

  function drawCursor() {
    if (!mouse.active) return;
    const pulse = Math.sin(time * 3) * 0.3 + 0.7;
    ctx.beginPath();
    ctx.arc(mouse.x, mouse.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(160, 230, 240, ${0.3 * pulse})`;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(mouse.x, mouse.y, 15, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(120, 200, 220, ${0.15 * pulse})`;
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }

  // Ambient caustics overlay
  function drawCaustics() {
    ctx.globalCompositeOperation = 'screen';
    const now = time * 0.5;
    for (let i = 0; i < 5; i++) {
      const cx = W * 0.5 + Math.sin(now * 0.3 + i * 1.8) * W * 0.35;
      const cy = H * 0.5 + Math.cos(now * 0.25 + i * 2.1) * H * 0.35;
      const r = 100 + Math.sin(now * 0.4 + i) * 50;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0, 'rgba(30, 90, 120, 0.015)');
      grad.addColorStop(1, 'rgba(10, 50, 80, 0)');
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  let lastTime = 0;
  let memoryTimer = 0;

  function frame(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;
    time += dt;

    // Record memories from cursor movement
    if (mouse.active) {
      memoryTimer += dt;
      if (memoryTimer > 0.05) {
        memoryTimer = 0;
        memories.push({ x: mouse.x, y: mouse.y, t: performance.now() });
        if (memories.length > MAX_MEMORIES) memories.shift();
      }
    }

    pruneMemories();
    updateFlowField();
    updateParticles(dt);

    drawBackground();
    drawCaustics();
    drawMemoryGlow();
    drawParticles();
    drawCursor();

    requestAnimationFrame(frame);
  }

  // Input handling
  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX || (e.touches && e.touches[0].clientX)) - rect.left;
    mouse.y = (e.clientY || (e.touches && e.touches[0].clientY)) - rect.top;
    mouse.active = true;

    if (!hasInteracted) {
      hasInteracted = true;
      prompt.classList.add('hidden');
    }
  }

  function onPointerLeave() {
    mouse.active = false;
  }

  canvas.addEventListener('mousemove', onPointerMove);
  canvas.addEventListener('touchmove', function (e) {
    e.preventDefault();
    onPointerMove(e.touches[0]);
  }, { passive: false });
  canvas.addEventListener('touchstart', function (e) {
    e.preventDefault();
    onPointerMove(e.touches[0]);
  }, { passive: false });
  canvas.addEventListener('mouseleave', onPointerLeave);
  canvas.addEventListener('touchend', onPointerLeave);
  canvas.addEventListener('touchcancel', onPointerLeave);

  window.addEventListener('resize', function () {
    resize();
  });

  resize();
  initParticles();
  requestAnimationFrame(frame);
})();
