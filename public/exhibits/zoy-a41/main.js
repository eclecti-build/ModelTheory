(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);

  const canvas = $('#c');
  const ui = {
    btnNew: $('#btnNew'),
    btnShuffle: $('#btnShuffle'),
    btnPause: $('#btnPause'),
    help: $('#help'),
    consistencyFill: $('#consistencyFill'),
    consistencyText: $('#consistencyText'),
    seedCount: $('#seedCount'),
    threadCount: $('#threadCount'),
  };

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  if (!ctx) return;

  const STORAGE_KEY = 'mt:zoy-a41:seeds:v1';

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    t: 0,
    paused: false,
    pointer: {
      x: 0,
      y: 0,
      down: false,
      id: null,
      dragging: null,
      dragDx: 0,
      dragDy: 0,
      moved: false,
    },
    seeds: [],
    nextId: 1,
    hintFade: 1,
  };

  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist2 = (ax, ay, bx, by) => {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  };

  function nowMs() {
    return performance.now();
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));

    state.w = w;
    state.h = h;
    state.dpr = dpr;

    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function rand(seed) {
    // xorshift32
    let x = seed | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  }

  function hash2(a, b) {
    let x = (a * 374761393 + b * 668265263) | 0;
    x = (x ^ (x >>> 13)) | 0;
    x = (x * 1274126177) | 0;
    return x | 0;
  }

  function makeSeed(x, y) {
    const id = state.nextId++;
    const r0 = rand(hash2(id, 11));
    const r1 = rand(hash2(id, 29));
    const r2 = rand(hash2(id, 47));
    const hue = Math.floor(180 + 160 * r0); // cool to pink
    const tone = (r1 * 2 - 1); // [-1, 1]
    const size = lerp(6, 13, r2);
    const phase = rand(hash2(id, 97)) * Math.PI * 2;
    const spin = lerp(-0.9, 0.9, rand(hash2(id, 101)));

    return {
      id,
      x,
      y,
      vx: 0,
      vy: 0,
      ax: 0,
      ay: 0,
      hue,
      tone,
      size,
      phase,
      spin,
      heat: 0,
      born: state.t,
    };
  }

  function inBounds(x, y) {
    const pad = 16;
    return x >= pad && y >= pad && x <= state.w - pad && y <= state.h - pad;
  }

  function seedAt(x, y) {
    let best = null;
    let bestD2 = Infinity;
    for (const s of state.seeds) {
      const d2 = dist2(x, y, s.x, s.y);
      const r = Math.max(10, s.size + 6);
      if (d2 <= r * r && d2 < bestD2) {
        best = s;
        bestD2 = d2;
      }
    }
    return best;
  }

  function saveSeeds() {
    try {
      const packed = state.seeds.map((s) => ({
        id: s.id,
        x: s.x,
        y: s.y,
        vx: s.vx,
        vy: s.vy,
        hue: s.hue,
        tone: s.tone,
        size: s.size,
        phase: s.phase,
        spin: s.spin,
      }));
      const payload = {
        nextId: state.nextId,
        seeds: packed,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function loadSeeds() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const payload = JSON.parse(raw);
      if (!payload || !Array.isArray(payload.seeds)) return false;
      const seeds = [];
      for (const it of payload.seeds) {
        if (!it || typeof it.x !== 'number' || typeof it.y !== 'number') continue;
        const s = makeSeed(it.x, it.y);
        s.id = (typeof it.id === 'number' ? it.id : s.id);
        s.vx = (typeof it.vx === 'number' ? it.vx : 0);
        s.vy = (typeof it.vy === 'number' ? it.vy : 0);
        s.hue = (typeof it.hue === 'number' ? it.hue : s.hue);
        s.tone = (typeof it.tone === 'number' ? it.tone : s.tone);
        s.size = (typeof it.size === 'number' ? it.size : s.size);
        s.phase = (typeof it.phase === 'number' ? it.phase : s.phase);
        s.spin = (typeof it.spin === 'number' ? it.spin : s.spin);
        seeds.push(s);
      }
      state.seeds = seeds;
      const maxId = seeds.reduce((m, s) => Math.max(m, s.id), 0);
      state.nextId = Math.max(maxId + 1, (payload.nextId | 0) || 1);
      return true;
    } catch {
      return false;
    }
  }

  function resetSeeds() {
    state.seeds = [];
    state.nextId = 1;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  function shuffle() {
    const r = Math.min(state.w, state.h) * 0.36;
    const cx = state.w * 0.5;
    const cy = state.h * 0.54;
    for (const s of state.seeds) {
      const a = rand(hash2(s.id, 123)) * Math.PI * 2;
      const u = Math.sqrt(rand(hash2(s.id, 321)));
      s.x = cx + Math.cos(a) * r * u;
      s.y = cy + Math.sin(a) * r * u;
      s.vx *= 0.2;
      s.vy *= 0.2;
    }
    saveSeeds();
  }

  function pointerPos(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left),
      y: (ev.clientY - rect.top),
    };
  }

  function setPaused(v) {
    state.paused = !!v;
    ui.btnPause.textContent = state.paused ? 'Play' : 'Pause';
  }

  function toggleHelp(open) {
    if (!ui.help) return;
    if (typeof open === 'boolean') {
      ui.help.open = open;
    } else {
      ui.help.open = !ui.help.open;
    }
  }

  function addSeedAt(x, y) {
    if (!inBounds(x, y)) return;
    if (state.seeds.length >= 64) return;
    state.seeds.push(makeSeed(x, y));
    saveSeeds();
  }

  function removeSeed(seed) {
    const idx = state.seeds.indexOf(seed);
    if (idx >= 0) state.seeds.splice(idx, 1);
    saveSeeds();
  }

  function onPointerDown(ev) {
    ev.preventDefault();
    canvas.setPointerCapture(ev.pointerId);
    const p = pointerPos(ev);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.down = true;
    state.pointer.id = ev.pointerId;
    state.pointer.moved = false;

    const hit = seedAt(p.x, p.y);
    if (hit) {
      if (ev.shiftKey) {
        removeSeed(hit);
        state.pointer.dragging = null;
        return;
      }
      state.pointer.dragging = hit;
      state.pointer.dragDx = hit.x - p.x;
      state.pointer.dragDy = hit.y - p.y;
      hit.heat = Math.min(1, hit.heat + 0.5);
      return;
    }

    // Plant on empty spot. If we later move, we will treat as a pan gesture and not plant.
  }

  function onPointerMove(ev) {
    if (!state.pointer.down || state.pointer.id !== ev.pointerId) return;
    const p = pointerPos(ev);
    const dx = p.x - state.pointer.x;
    const dy = p.y - state.pointer.y;
    if (dx * dx + dy * dy > 8 * 8) state.pointer.moved = true;
    state.pointer.x = p.x;
    state.pointer.y = p.y;

    const drag = state.pointer.dragging;
    if (drag) {
      drag.x = p.x + state.pointer.dragDx;
      drag.y = p.y + state.pointer.dragDy;
      drag.x = Math.max(16, Math.min(state.w - 16, drag.x));
      drag.y = Math.max(16, Math.min(state.h - 16, drag.y));
      drag.vx *= 0.25;
      drag.vy *= 0.25;
      drag.heat = Math.min(1, drag.heat + 0.06);
    }
  }

  function onPointerUp(ev) {
    if (state.pointer.id !== ev.pointerId) return;
    const p = pointerPos(ev);
    const drag = state.pointer.dragging;
    if (!drag) {
      if (!state.pointer.moved && !ev.shiftKey) {
        addSeedAt(p.x, p.y);
      }
    } else {
      saveSeeds();
    }

    state.pointer.down = false;
    state.pointer.id = null;
    state.pointer.dragging = null;
  }

  function onKeyDown(ev) {
    const k = ev.key.toLowerCase();
    if (k === ' ') {
      ev.preventDefault();
      setPaused(!state.paused);
      return;
    }
    if (k === 'h') {
      toggleHelp();
      return;
    }
    if (k === 'r') {
      resetSeeds();
      return;
    }
    if (k === 's') {
      shuffle();
      return;
    }
  }

  function attachEvents() {
    window.addEventListener('resize', resize, { passive: true });
    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    canvas.addEventListener('pointermove', onPointerMove, { passive: true });
    canvas.addEventListener('pointerup', onPointerUp, { passive: true });
    canvas.addEventListener('pointercancel', onPointerUp, { passive: true });
    window.addEventListener('keydown', onKeyDown);

    ui.btnNew?.addEventListener('click', () => resetSeeds());
    ui.btnShuffle?.addEventListener('click', () => shuffle());
    ui.btnPause?.addEventListener('click', () => setPaused(!state.paused));
  }

  function compatibility(a, b) {
    // Soft agreement score in [0, 1]. Symmetric.
    const dt = Math.abs(a.tone - b.tone); // [0,2]
    const base = 1 - Math.min(1, dt / 1.2);
    const phase = (a.phase + b.phase) * 0.5;
    const wobble = 0.5 + 0.5 * Math.cos(phase + state.t * 0.00035);
    const salt = rand(hash2(a.id, b.id)) * 0.18;
    return clamp01(base * 0.72 + wobble * 0.22 + salt);
  }

  function step(dt) {
    const seeds = state.seeds;
    const n = seeds.length;
    if (n === 0) return { threads: 0, consistency: 0 };

    const cx = state.w * 0.5;
    const cy = state.h * 0.56;
    const centerPull = 0.0006;
    const friction = 0.975;
    const repelR = Math.max(26, Math.min(60, Math.min(state.w, state.h) * 0.07));
    const repelR2 = repelR * repelR;
    const linkR = Math.max(90, Math.min(210, Math.min(state.w, state.h) * 0.26));
    const linkR2 = linkR * linkR;

    let threads = 0;
    let agreeSum = 0;
    let disagreeSum = 0;

    for (let i = 0; i < n; i++) {
      const a = seeds[i];
      a.ax = 0;
      a.ay = 0;

      const dxC = (cx - a.x);
      const dyC = (cy - a.y);
      a.ax += dxC * centerPull;
      a.ay += dyC * centerPull;
    }

    for (let i = 0; i < n; i++) {
      const a = seeds[i];
      for (let j = i + 1; j < n; j++) {
        const b = seeds[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;

        if (d2 < 0.0001) continue;

        // Repel when too close.
        if (d2 < repelR2) {
          const d = Math.sqrt(d2);
          const t = 1 - d / repelR;
          const f = (0.018 + 0.065 * t) * t;
          const nx = dx / d;
          const ny = dy / d;
          a.ax -= nx * f;
          a.ay -= ny * f;
          b.ax += nx * f;
          b.ay += ny * f;
          disagreeSum += t;
        }

        // Link influence when within range.
        if (d2 < linkR2) {
          const d = Math.sqrt(d2);
          const s = compatibility(a, b);
          const t = 1 - d / linkR;
          const pull = (0.002 + 0.01 * s) * t;
          const nx = dx / d;
          const ny = dy / d;

          a.ax += nx * pull;
          a.ay += ny * pull;
          b.ax -= nx * pull;
          b.ay -= ny * pull;

          if (s > 0.62) {
            threads++;
            agreeSum += (s - 0.62) * t;
          } else {
            disagreeSum += (0.62 - s) * t * 0.55;
          }
        }
      }
    }

    const stepScale = Math.min(2, dt / 16.6667);

    for (const s of seeds) {
      if (state.pointer.dragging && state.pointer.dragging === s) {
        s.heat *= 0.92;
        continue;
      }
      const wob = 0.0014 * Math.sin(s.phase + state.t * 0.002 + s.spin * 0.4);
      s.ax += wob * (s.tone * 0.7 + 0.3);
      s.ay -= wob * (s.tone * 0.6 + 0.4);

      s.vx = (s.vx + s.ax * stepScale) * friction;
      s.vy = (s.vy + s.ay * stepScale) * friction;

      s.x += s.vx * stepScale;
      s.y += s.vy * stepScale;

      const pad = 14;
      if (s.x < pad) { s.x = pad; s.vx *= -0.55; }
      if (s.y < pad) { s.y = pad; s.vy *= -0.55; }
      if (s.x > state.w - pad) { s.x = state.w - pad; s.vx *= -0.55; }
      if (s.y > state.h - pad) { s.y = state.h - pad; s.vy *= -0.55; }

      s.phase += 0.007 * s.spin * stepScale;
      s.heat *= 0.93;
    }

    const agree = agreeSum / Math.max(1, threads);
    const disagree = disagreeSum / Math.max(1, n);
    const consistency = clamp01(0.62 + agree * 0.85 - disagree * 0.42);

    return { threads, consistency };
  }

  function draw(metrics) {
    const w = state.w;
    const h = state.h;
    ctx.clearRect(0, 0, w, h);

    const seeds = state.seeds;
    const n = seeds.length;
    const linkR = Math.max(90, Math.min(210, Math.min(w, h) * 0.26));
    const linkR2 = linkR * linkR;

    // Soft background grain.
    ctx.save();
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = '#ffffff';
    const t = state.t * 0.001;
    for (let i = 0; i < 120; i++) {
      const x = (Math.sin(i * 12.9898 + t * 0.9) * 43758.5453) % 1;
      const y = (Math.sin(i * 78.233 + t * 0.7) * 96241.123) % 1;
      const px = (x < 0 ? x + 1 : x) * w;
      const py = (y < 0 ? y + 1 : y) * h;
      ctx.fillRect(px, py, 1, 1);
    }
    ctx.restore();

    // Threads.
    let shownThreads = 0;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = seeds[i];
      for (let j = i + 1; j < n; j++) {
        const b = seeds[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > linkR2) continue;
        const d = Math.sqrt(d2);
        const s = compatibility(a, b);
        const t01 = 1 - d / linkR;
        const alpha = 0.04 + 0.20 * t01 * (0.35 + 0.65 * s);
        const lw = 0.5 + 1.9 * t01 * (0.2 + 0.8 * s);
        const hue = Math.round(lerp(a.hue, b.hue, 0.5));

        ctx.globalAlpha = alpha;
        ctx.lineWidth = lw;
        ctx.strokeStyle = `hsl(${hue} 90% 70%)`;
        ctx.beginPath();

        const bend = (0.04 + 0.14 * (1 - s)) * t01;
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const nx = -dy / (d || 1);
        const ny = dx / (d || 1);
        const wob = Math.sin(state.t * 0.002 + (a.id + b.id) * 0.11);
        const cx = mx + nx * bend * d * wob;
        const cy = my + ny * bend * d * wob;

        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(cx, cy, b.x, b.y);
        ctx.stroke();

        if (s > 0.62) shownThreads++;
      }
    }
    ctx.restore();

    // Seeds.
    ctx.save();
    for (const s of seeds) {
      const age = Math.min(1, (state.t - s.born) / 600);
      const pulse = 0.5 + 0.5 * Math.sin(s.phase + state.t * 0.004);
      const glow = 0.15 + 0.45 * pulse + 0.4 * s.heat;
      const r = s.size * (0.82 + 0.18 * age);

      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.22 * glow;
      ctx.fillStyle = `hsl(${s.hue} 95% 70%)`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r * 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = `hsl(${s.hue} 85% 68%)`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r * 1.05, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.18;
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(s.x + r * 0.28, s.y + r * 0.32, r * 0.88, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.10;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r * 2.1, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // A small corner signature that stays quiet.
    if (n === 0) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = 'rgba(240,245,255,0.70)';
      ctx.font = '13px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial';
      ctx.textAlign = 'center';
      ctx.fillText('Click to plant a seed.', w * 0.5, h * 0.56);
      ctx.globalAlpha = 0.34;
      ctx.fillText('Drag to move. Shift + click to remove.', w * 0.5, h * 0.56 + 18);
      ctx.restore();
    }

    ui.seedCount.textContent = String(n);
    ui.threadCount.textContent = String(shownThreads);

    const pct = Math.round(metrics.consistency * 100);
    ui.consistencyFill.style.width = `${pct}%`;
    ui.consistencyText.textContent = `${pct}%`;
  }

  function frame(ms) {
    if (!state._lastMs) state._lastMs = ms;
    const dt = Math.min(50, ms - state._lastMs);
    state._lastMs = ms;

    if (!state.paused) state.t += dt;

    const metrics = state.paused ? (state._lastMetrics || { threads: 0, consistency: 0 }) : step(dt);
    state._lastMetrics = metrics;

    draw(metrics);
    requestAnimationFrame(frame);
  }

  function boot() {
    resize();
    attachEvents();

    const loaded = loadSeeds();
    if (!loaded) {
      // Start with a few seeds, but keep it gentle.
      const cx = state.w * 0.5;
      const cy = state.h * 0.56;
      addSeedAt(cx - 90, cy + 20);
      addSeedAt(cx + 70, cy - 10);
      addSeedAt(cx + 10, cy + 70);
      saveSeeds();
    }

    setPaused(false);
    requestAnimationFrame(frame);
  }

  boot();
})();
