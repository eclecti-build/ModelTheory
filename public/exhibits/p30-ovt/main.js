(() => {
  const canvas = document.getElementById('c');
  const fpsEl = document.getElementById('stat-fps');
  const particlesEl = document.getElementById('stat-particles');
  const btnReset = document.getElementById('btn-reset');
  const btnSave = document.getElementById('btn-save');

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });

  const DPR = Math.min(2, window.devicePixelRatio || 1);

  const palettes = [
    ['#9b5cff', '#ff4fb2', '#55fff1', '#ffd76a'],
    ['#72a6ff', '#f3a0ff', '#9cffc1', '#ffe88c'],
    ['#ff6b6b', '#ffd166', '#7bf1a8', '#60a5fa'],
    ['#c084fc', '#f472b6', '#22d3ee', '#fbbf24'],
  ];

  const saved = safeParse(localStorage.getItem('p30-ovt-palette'));
  let paletteIndex = typeof saved?.index === 'number' ? clampInt(saved.index, 0, palettes.length - 1) : 0;

  let running = true;
  let pointer = { x: 0, y: 0, vx: 0, vy: 0, down: false };
  let size = { w: 0, h: 0 };

  const N = 1200;
  /** @type {{x:number,y:number,vx:number,vy:number,life:number,seed:number,color:number}[]} */
  let pts = [];

  function safeParse(s) {
    try {
      return s ? JSON.parse(s) : null;
    } catch {
      return null;
    }
  }

  function clampInt(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v | 0));
  }

  function rand(seed) {
    seed ^= seed << 13;
    seed ^= seed >> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  }

  function initParticles() {
    pts = [];
    const now = (performance.now() * 997) | 0;
    for (let i = 0; i < N; i++) {
      const seed = (now + i * 2654435761) | 0;
      const r1 = rand(seed);
      const r2 = rand(seed ^ 0x9e3779b9);
      pts.push({
        x: r1 * size.w,
        y: r2 * size.h,
        vx: (rand(seed ^ 0x85ebca6b) - 0.5) * 0.4,
        vy: (rand(seed ^ 0xc2b2ae35) - 0.5) * 0.4,
        life: 100 + rand(seed ^ 0x27d4eb2f) * 140,
        seed,
        color: i % 4,
      });
    }
    particlesEl.textContent = `${N} particles`;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    size.w = Math.max(1, Math.floor(rect.width));
    size.h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(size.w * DPR);
    canvas.height = Math.floor(size.h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    initParticles();
  }

  function onMove(e) {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    pointer.vx = x - pointer.x;
    pointer.vy = y - pointer.y;
    pointer.x = x;
    pointer.y = y;
  }

  function onDown() {
    pointer.down = true;
  }

  function onUp() {
    pointer.down = false;
  }

  function nextPalette() {
    paletteIndex = (paletteIndex + 1) % palettes.length;
  }

  function savePalette() {
    try {
      localStorage.setItem('p30-ovt-palette', JSON.stringify({ index: paletteIndex }));
      btnSave.textContent = 'Saved';
      window.setTimeout(() => (btnSave.textContent = 'Remember palette'), 900);
    } catch {
      btnSave.textContent = 'No storage';
      window.setTimeout(() => (btnSave.textContent = 'Remember palette'), 900);
    }
  }

  function reset() {
    initParticles();
  }

  let lastT = performance.now();
  let fpsAvg = 60;

  function tick(t) {
    const dt = Math.min(0.05, (t - lastT) / 1000);
    lastT = t;

    if (running) step(dt);
    draw(dt);

    const fps = 1 / Math.max(1e-6, dt);
    fpsAvg = fpsAvg * 0.92 + fps * 0.08;
    fpsEl.textContent = `${Math.round(fpsAvg)} fps`;

    requestAnimationFrame(tick);
  }

  function step(dt) {
    const cx = pointer.x;
    const cy = pointer.y;

    const px = pointer.down ? cx : cx + pointer.vx * 0.2;
    const py = pointer.down ? cy : cy + pointer.vy * 0.2;

    const pull = pointer.down ? 160 : 90;
    const swirl = pointer.down ? 2.8 : 1.9;

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      p.life -= dt * 60;
      if (p.life <= 0) {
        const seed = ((p.seed + 1) * 1664525 + 1013904223) | 0;
        p.seed = seed;
        p.x = rand(seed) * size.w;
        p.y = rand(seed ^ 0x9e3779b9) * size.h;
        p.vx = (rand(seed ^ 0x85ebca6b) - 0.5) * 0.4;
        p.vy = (rand(seed ^ 0xc2b2ae35) - 0.5) * 0.4;
        p.life = 120 + rand(seed ^ 0x27d4eb2f) * 160;
        p.color = (p.color + 1) % 4;
      }

      const dx = p.x - px;
      const dy = p.y - py;
      const d2 = dx * dx + dy * dy + 30;
      const inv = 1 / d2;

      const ax = -dx * pull * inv;
      const ay = -dy * pull * inv;

      const sx = -dy * swirl * inv * 700;
      const sy = dx * swirl * inv * 700;

      p.vx += (ax + sx) * dt;
      p.vy += (ay + sy) * dt;

      const drag = Math.pow(0.001, dt);
      p.vx *= drag;
      p.vy *= drag;

      p.x += p.vx * 60 * dt;
      p.y += p.vy * 60 * dt;

      if (p.x < -40) p.x += size.w + 80;
      if (p.x > size.w + 40) p.x -= size.w + 80;
      if (p.y < -40) p.y += size.h + 80;
      if (p.y > size.h + 40) p.y -= size.h + 80;
    }
  }

  function draw(dt) {
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, 0, size.w, size.h);

    const pal = palettes[paletteIndex];
    const time = performance.now() * 0.001;
    const wob = 0.5 + 0.5 * Math.sin(time * 0.7);
    const base = 0.85 + wob * 0.12;

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const speed = Math.hypot(p.vx, p.vy);
      const a = Math.min(0.9, 0.12 + speed * 0.02) * base;

      ctx.strokeStyle = withAlpha(pal[p.color], a);
      ctx.lineWidth = 0.8 + Math.min(3.2, speed * 0.12);

      const ox = Math.sin((p.x + time * 60) * 0.02 + p.seed) * 0.9;
      const oy = Math.cos((p.y - time * 50) * 0.02 + p.seed) * 0.9;

      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 2 + ox, p.y - p.vy * 2 + oy);
      ctx.stroke();
    }

    ctx.globalCompositeOperation = 'source-over';

    const fade = Math.max(0, Math.min(1, dt * 18));
    ctx.fillStyle = `rgba(7, 6, 11, ${0.02 + fade * 0.02})`;
    ctx.fillRect(0, 0, size.w, size.h);
  }

  function withAlpha(hex, a) {
    const c = hex.replace('#', '');
    const r = parseInt(c.slice(0, 2), 16);
    const g = parseInt(c.slice(2, 4), 16);
    const b = parseInt(c.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${a})`;
  }

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('pointerup', onUp, { passive: true });
  window.addEventListener('pointercancel', onUp, { passive: true });

  window.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.code === 'Space') {
      running = !running;
      e.preventDefault();
    } else if (e.key === 'p' || e.key === 'P') {
      nextPalette();
    } else if (e.key === 'r' || e.key === 'R') {
      reset();
    }
  });

  btnReset.addEventListener('click', reset);
  btnSave.addEventListener('click', savePalette);

  resize();
  requestAnimationFrame(tick);
})();
