(() => {
  'use strict';

  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  const pillStatus = document.getElementById('pillStatus');
  const tensionFill = document.getElementById('tensionFill');
  const sizeFill = document.getElementById('sizeFill');

  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  const camera = { x: 0, y: 0, zoom: 1 };
  const pointer = {
    down: false,
    id: null,
    sx: 0,
    sy: 0,
    cx: 0,
    cy: 0,
    moved: false,
  };

  const world = {
    rng: mulberry32(hashSeed(String(Date.now()))),
    nodes: [],
    rules: [],
    nextId: 1,
    muted: false,
    audio: null,
    lastSoundAt: 0,
    tension: 0,
  };

  function resize() {
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  function screenToWorld(sx, sy) {
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.5;
    return {
      x: (sx - cx) / camera.zoom + camera.x,
      y: (sy - cy) / camera.zoom + camera.y,
    };
  }

  function worldToScreen(x, y) {
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.5;
    return {
      x: (x - camera.x) * camera.zoom + cx,
      y: (y - camera.y) * camera.zoom + cy,
    };
  }

  function pickNode(sx, sy) {
    const w = screenToWorld(sx, sy);
    let best = null;
    let bestD2 = Infinity;
    for (const n of world.nodes) {
      const dx = n.x - w.x;
      const dy = n.y - w.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = n;
      }
    }
    const pickRadius = 18 / camera.zoom;
    if (best && bestD2 <= pickRadius * pickRadius) return best;
    return null;
  }

  function nodeColor(t) {
    if (t > 0.35) return { a: '#66ffd8', b: '#7aa0ff' };
    if (t < -0.35) return { a: '#ff6ebf', b: '#ff9473' };
    return { a: '#c7b6ff', b: '#6a6fff' };
  }

  function makeLabel(id) {
    const greek = ['φ', 'ψ', 'χ', 'θ', 'σ', 'ρ', 'λ', 'μ', 'ν', 'ξ', 'ζ'];
    const g = greek[id % greek.length];
    return `${g}${id}`;
  }

  function addNode(opts = {}) {
    const id = world.nextId++;
    const r = world.rng;
    const spread = opts.spread ?? 220;
    const base = opts.base ?? { x: camera.x, y: camera.y };
    const n = {
      id,
      x: base.x + (r() * 2 - 1) * spread,
      y: base.y + (r() * 2 - 1) * spread,
      vx: 0,
      vy: 0,
      t: typeof opts.t === 'number' ? clamp(opts.t, -1, 1) : (r() * 2 - 1) * 0.6,
      lock: false,
      label: makeLabel(id),
    };
    world.nodes.push(n);
    return n;
  }

  function addRule(a, b, type, weight = 1) {
    if (!a || !b || a === b) return null;
    const r = { a: a.id, b: b.id, type, w: weight };
    world.rules.push(r);
    return r;
  }

  function reseed(seedStr = String(Date.now())) {
    world.rng = mulberry32(hashSeed(seedStr));
    world.nodes = [];
    world.rules = [];
    world.nextId = 1;
    camera.x = 0;
    camera.y = 0;
    camera.zoom = 1;

    const r = world.rng;
    const n0 = 14 + Math.floor(r() * 8);
    for (let i = 0; i < n0; i++) addNode({ spread: 260 });

    const types = ['imp', 'eq', 'xor'];
    const m0 = n0 * 2 + Math.floor(r() * n0 * 1.2);
    for (let i = 0; i < m0; i++) {
      const a = world.nodes[Math.floor(r() * world.nodes.length)];
      let b = world.nodes[Math.floor(r() * world.nodes.length)];
      if (b === a) b = world.nodes[(a.id + 3) % world.nodes.length];
      const type = types[Math.floor(r() * types.length)];
      addRule(a, b, type, lerp(0.6, 1.4, r()));
    }
  }

  function ensureAudio() {
    if (world.muted) return null;
    if (world.audio && world.audio.state !== 'closed') return world.audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ac = new AC();
    world.audio = ac;
    return ac;
  }

  function blip(kind, amount = 0.5) {
    const now = performance.now();
    if (world.muted) return;
    if (now - world.lastSoundAt < 35) return;
    const ac = ensureAudio();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});

    const t0 = ac.currentTime;
    const gain = ac.createGain();
    const osc = ac.createOscillator();
    const filt = ac.createBiquadFilter();
    filt.type = 'lowpass';

    const base = kind === 'flip' ? 260 : kind === 'add' ? 190 : 220;
    const jitter = (world.rng() * 2 - 1) * 18;
    const freq = clamp(base + jitter + amount * 220, 80, 900);
    osc.type = kind === 'bad' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, t0);

    const q = kind === 'bad' ? 1.2 : 0.7;
    filt.Q.setValueAtTime(q, t0);
    filt.frequency.setValueAtTime(900 + amount * 1800, t0);

    const a = clamp(0.035 + amount * 0.07, 0.02, 0.12);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(clamp(0.04 + amount * 0.08, 0.02, 0.12), t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + a);

    osc.connect(filt);
    filt.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + a + 0.02);

    world.lastSoundAt = now;
  }

  function cycleTruth(n) {
    const v = n.t;
    const snapped = v > 0.5 ? 1 : v < -0.5 ? -1 : 0;
    const next = snapped === -1 ? 0 : snapped === 0 ? 1 : -1;
    n.t = next;
  }

  function rulePenalty(ta, tb, type) {
    if (type === 'imp') {
      const a = Math.max(0, ta);
      const b = Math.max(0, -tb);
      return a * b;
    }
    if (type === 'eq') return Math.abs(ta - tb);
    if (type === 'xor') return 1 - Math.abs(ta + tb) * 0.5;
    return 0;
  }

  function applyRuleForces(nodesById, dt) {
    let tension = 0;
    for (const r of world.rules) {
      const a = nodesById.get(r.a);
      const b = nodesById.get(r.b);
      if (!a || !b) continue;

      const pa = a.t;
      const pb = b.t;
      const p = rulePenalty(pa, pb, r.type) * r.w;
      tension += p;

      const k = 0.55 * r.w * dt;
      if (r.type === 'imp') {
        const push = Math.max(0, pa) * Math.max(0, -pb);
        if (push > 0) {
          b.t += k * 1.6 * Math.max(0, pa);
          a.t -= k * 1.0 * Math.max(0, -pb);
        }
      } else if (r.type === 'eq') {
        const d = pa - pb;
        a.t -= k * d * 0.9;
        b.t += k * d * 0.9;
      } else if (r.type === 'xor') {
        const s = pa + pb;
        a.t -= k * s * 0.7;
        b.t -= k * s * 0.7;
      }
    }
    world.tension = tension;
  }

  function applyLayoutForces(nodesById, dt) {
    const nodes = world.nodes;
    const rep = 9000;
    const damping = prefersReducedMotion ? 0.72 : 0.84;

    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let d2 = dx * dx + dy * dy + 12;
        const f = rep / d2;
        const inv = 1 / Math.sqrt(d2);
        dx *= inv;
        dy *= inv;
        a.vx += dx * f * dt;
        a.vy += dy * f * dt;
        b.vx -= dx * f * dt;
        b.vy -= dy * f * dt;
      }
    }

    for (const r of world.rules) {
      const a = nodesById.get(r.a);
      const b = nodesById.get(r.b);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
      const target = 140 + (r.type === 'eq' ? 30 : r.type === 'xor' ? 50 : 0);
      const spring = 18 * r.w;
      const f = (d - target) * spring;
      const ux = dx / d;
      const uy = dy / d;
      a.vx += ux * f * dt;
      a.vy += uy * f * dt;
      b.vx -= ux * f * dt;
      b.vy -= uy * f * dt;
    }

    for (const n of nodes) {
      n.vx *= damping;
      n.vy *= damping;
      n.x += n.vx * dt;
      n.y += n.vy * dt;

      n.t *= 0.996;
      n.t = clamp(n.t, -1, 1);
    }
  }

  function drawGrid() {
    const spacing = 90;
    const alpha = clamp(0.08 * (1 / Math.max(1, camera.zoom)), 0.02, 0.10);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;

    const w0 = screenToWorld(0, 0);
    const w1 = screenToWorld(canvas.width, canvas.height);
    const x0 = Math.floor(w0.x / spacing) * spacing;
    const y0 = Math.floor(w0.y / spacing) * spacing;
    const x1 = Math.ceil(w1.x / spacing) * spacing;
    const y1 = Math.ceil(w1.y / spacing) * spacing;

    for (let x = x0; x <= x1; x += spacing) {
      const s0 = worldToScreen(x, y0);
      const s1 = worldToScreen(x, y1);
      ctx.beginPath();
      ctx.moveTo(s0.x, s0.y);
      ctx.lineTo(s1.x, s1.y);
      ctx.stroke();
    }
    for (let y = y0; y <= y1; y += spacing) {
      const s0 = worldToScreen(x0, y);
      const s1 = worldToScreen(x1, y);
      ctx.beginPath();
      ctx.moveTo(s0.x, s0.y);
      ctx.lineTo(s1.x, s1.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw() {
    const w = canvas.width;
    const h = canvas.height;

    if (!prefersReducedMotion) {
      ctx.fillStyle = 'rgba(7, 8, 17, 0.16)';
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.clearRect(0, 0, w, h);
    }

    drawGrid();

    const nodesById = new Map();
    for (const n of world.nodes) nodesById.set(n.id, n);

    const tNorm = clamp(world.tension / Math.max(1, world.nodes.length * 1.6), 0, 1);
    const edgeBase = lerp(0.22, 0.52, tNorm);

    for (const r of world.rules) {
      const a = nodesById.get(r.a);
      const b = nodesById.get(r.b);
      if (!a || !b) continue;
      const sa = worldToScreen(a.x, a.y);
      const sb = worldToScreen(b.x, b.y);
      const dx = sb.x - sa.x;
      const dy = sb.y - sa.y;
      const d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
      const nx = -dy / d;
      const ny = dx / d;
      const bend = (r.type === 'imp' ? 18 : r.type === 'xor' ? -22 : 10) * clamp(1 / camera.zoom, 0.7, 1.8);
      const cx = (sa.x + sb.x) * 0.5 + nx * bend;
      const cy = (sa.y + sb.y) * 0.5 + ny * bend;

      const p = rulePenalty(a.t, b.t, r.type) * r.w;
      const violated = p > 0.55;

      ctx.save();
      ctx.globalAlpha = violated ? clamp(edgeBase + 0.25, 0, 0.9) : edgeBase;
      ctx.strokeStyle = violated ? 'rgba(255, 120, 180, 0.85)' : 'rgba(120, 210, 255, 0.70)';
      ctx.lineWidth = (violated ? 1.6 : 1.1) * clamp(camera.zoom, 0.7, 2.2);
      ctx.beginPath();
      ctx.moveTo(sa.x, sa.y);
      ctx.quadraticCurveTo(cx, cy, sb.x, sb.y);
      ctx.stroke();
      ctx.restore();
    }

    for (const n of world.nodes) {
      const s = worldToScreen(n.x, n.y);
      const col = nodeColor(n.t);
      const radius = (10 + 6 * Math.abs(n.t)) * clamp(camera.zoom, 0.75, 2.0);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, radius * 2.0);
      g.addColorStop(0, `${col.a}cc`);
      g.addColorStop(0.55, `${col.b}66`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, radius * 2.0, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = 'rgba(8, 9, 18, 0.85)';
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y, radius, 0, TAU);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(240, 242, 255, 0.92)';
      ctx.font = `${clamp(11 * camera.zoom, 10, 16)}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(n.label, s.x, s.y + 0.5);
      ctx.restore();
    }

    const badge = tNorm < 0.18 ? 'stable' : tNorm < 0.45 ? 'strained' : 'contradictory';
    pillStatus.textContent = world.muted ? `${badge}, muted` : badge;

    const tensionPct = Math.round(clamp(tNorm, 0, 1) * 100);
    tensionFill.style.width = `${tensionPct}%`;
    const sizePct = Math.round(clamp(world.nodes.length / 52, 0, 1) * 100);
    sizeFill.style.width = `${sizePct}%`;

    pillStatus.style.background =
      badge === 'stable'
        ? 'rgba(128, 255, 215, 0.12)'
        : badge === 'strained'
          ? 'rgba(255, 220, 120, 0.12)'
          : 'rgba(255, 110, 190, 0.14)';
    pillStatus.style.borderColor =
      badge === 'stable'
        ? 'rgba(128, 255, 215, 0.26)'
        : badge === 'strained'
          ? 'rgba(255, 220, 120, 0.26)'
          : 'rgba(255, 110, 190, 0.28)';
  }

  let lastT = performance.now();
  function frame(now) {
    const rawDt = (now - lastT) / 1000;
    lastT = now;
    const dt = clamp(rawDt, 0.001, 0.045) * (prefersReducedMotion ? 0.7 : 1);

    const nodesById = new Map();
    for (const n of world.nodes) nodesById.set(n.id, n);

    applyRuleForces(nodesById, dt);
    applyLayoutForces(nodesById, dt);

    const tNorm = clamp(world.tension / Math.max(1, world.nodes.length * 1.6), 0, 1);
    if (tNorm > 0.65 && !world.muted) blip('bad', tNorm);

    draw();
    requestAnimationFrame(frame);
  }

  function addAxiom() {
    const r = world.rng;
    const n = addNode({ spread: 110, t: 1 });
    const count = clamp(3 + Math.floor(r() * 4), 2, 7);
    const types = ['imp', 'eq', 'xor'];
    for (let i = 0; i < count; i++) {
      const other = world.nodes[Math.floor(r() * (world.nodes.length - 1))];
      const type = types[Math.floor(r() * types.length)];
      addRule(n, other, type, lerp(0.7, 1.5, r()));
    }
    blip('add', 0.7);
  }

  function onPointerDown(e) {
    pointer.down = true;
    pointer.id = e.pointerId;
    pointer.sx = e.clientX;
    pointer.sy = e.clientY;
    pointer.cx = e.clientX;
    pointer.cy = e.clientY;
    pointer.moved = false;
    canvas.setPointerCapture?.(e.pointerId);
    ensureAudio();
  }

  function onPointerMove(e) {
    if (!pointer.down || pointer.id !== e.pointerId) return;
    const dx = e.clientX - pointer.cx;
    const dy = e.clientY - pointer.cy;
    pointer.cx = e.clientX;
    pointer.cy = e.clientY;
    const moved = Math.hypot(e.clientX - pointer.sx, e.clientY - pointer.sy) > 4;
    pointer.moved = pointer.moved || moved;
    if (pointer.moved) {
      camera.x -= dx / camera.zoom;
      camera.y -= dy / camera.zoom;
    }
  }

  function onPointerUp(e) {
    if (!pointer.down || pointer.id !== e.pointerId) return;
    pointer.down = false;
    canvas.releasePointerCapture?.(e.pointerId);
    if (!pointer.moved) {
      const n = pickNode(e.clientX, e.clientY);
      if (n) {
        cycleTruth(n);
        blip('flip', Math.abs(n.t));
      } else {
        addAxiom();
      }
    }
  }

  function onWheel(e) {
    e.preventDefault();
    const scale = Math.exp(-e.deltaY * 0.0014);
    const nextZoom = clamp(camera.zoom * scale, 0.35, 2.8);
    const before = screenToWorld(e.clientX, e.clientY);
    camera.zoom = nextZoom;
    const after = screenToWorld(e.clientX, e.clientY);
    camera.x += before.x - after.x;
    camera.y += before.y - after.y;
  }

  function onKeyDown(e) {
    if (e.key === 'a' || e.key === 'A') addAxiom();
    if (e.key === 'r' || e.key === 'R') {
      reseed(String(Date.now()));
      blip('add', 0.5);
    }
    if (e.key === 'm' || e.key === 'M') {
      world.muted = !world.muted;
      if (world.muted && world.audio && world.audio.state !== 'closed') {
        world.audio.close().catch(() => {});
      }
      if (!world.muted) ensureAudio();
    }
  }

  function start() {
    resize();
    reseed(String(Date.now()));
    window.addEventListener('resize', resize, { passive: true });
    canvas.addEventListener('pointerdown', onPointerDown, { passive: true });
    canvas.addEventListener('pointermove', onPointerMove, { passive: true });
    canvas.addEventListener('pointerup', onPointerUp, { passive: true });
    canvas.addEventListener('pointercancel', onPointerUp, { passive: true });
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown, { passive: true });
    requestAnimationFrame(frame);
  }

  start();
})();
