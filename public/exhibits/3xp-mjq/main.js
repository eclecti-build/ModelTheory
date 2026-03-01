(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);

  const scene = $('#scene');
  const edgesG = $('#edges', scene);
  const nodesG = $('#nodes', scene);
  const resetBtn = $('#resetBtn');
  const shuffleBtn = $('#shuffleBtn');
  const soundBtn = $('#soundBtn');

  if (!scene || !edgesG || !nodesG || !resetBtn || !shuffleBtn || !soundBtn) return;

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function rand(seed) {
    let x = seed >>> 0;
    return () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0) / 4294967296;
    };
  }

  const symbolSets = [
    ['∀', '∃', '⊢', '⊣', '∧', '∨', '¬', '→', '↔', '≡', '⊨', '⊥', '⊤', '∈', '∉', '⊂', '⊆', '⊇', '⊃', '∅'],
    ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T'],
    ['α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'ι', 'κ', 'λ', 'μ', 'ν', 'ξ', 'ο', 'π', 'ρ', 'σ', 'τ', 'φ'],
  ];

  const palette = [
    { stroke: 'rgba(224, 106, 122, 0.55)', fill: 'rgba(224, 106, 122, 0.12)' },
    { stroke: 'rgba(42, 163, 163, 0.58)', fill: 'rgba(42, 163, 163, 0.12)' },
    { stroke: 'rgba(124, 98, 216, 0.55)', fill: 'rgba(124, 98, 216, 0.12)' },
    { stroke: 'rgba(240, 163, 67, 0.62)', fill: 'rgba(240, 163, 67, 0.12)' },
  ];

  let vw = 1000;
  let vh = 700;

  function resize() {
    const r = scene.getBoundingClientRect();
    vw = Math.max(320, Math.floor(r.width));
    vh = Math.max(320, Math.floor(r.height));
    scene.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
  }
  resize();
  window.addEventListener('resize', resize, { passive: true });
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => resize());
    ro.observe(scene);
  }

  const state = {
    seed: 0,
    nodes: [],
    edges: [],
    edgeEls: [],
    nodeEls: [],
    t0: performance.now(),
    last: performance.now(),
    breatheAt: -1,
    pointer: {
      active: false,
      x: vw * 0.5,
      y: vh * 0.5,
      px: vw * 0.5,
      py: vh * 0.5,
      mode: 'field',
      grabbedId: -1,
      moved: 0,
      shift: false,
    },
  };

  function makeSeed() {
    const a = Math.floor(Math.random() * 1e9) >>> 0;
    const b = (Date.now() & 0xffffffff) >>> 0;
    return (a ^ b ^ ((a << 7) | (a >>> 25))) >>> 0;
  }

  function pickSymbols(rng, count) {
    const set = symbolSets[Math.floor(rng() * symbolSets.length)];
    const bag = set.slice();
    const out = [];
    for (let i = 0; i < count; i++) {
      const j = Math.floor(rng() * bag.length);
      out.push(bag.splice(j, 1)[0] ?? set[Math.floor(rng() * set.length)]);
    }
    return out;
  }

  function makeEdges(rng, n) {
    const edges = [];
    const add = (a, b) => {
      if (a === b) return;
      const i = Math.min(a, b);
      const j = Math.max(a, b);
      const key = `${i}-${j}`;
      if (seen.has(key)) return;
      seen.add(key);
      edges.push([i, j]);
    };

    const seen = new Set();

    for (let i = 1; i < n; i++) {
      add(i, Math.floor(rng() * i));
    }

    const extra = Math.floor(0.9 * n + rng() * n);
    for (let k = 0; k < extra; k++) {
      const a = Math.floor(rng() * n);
      const b = Math.floor(rng() * n);
      add(a, b);
    }

    return edges;
  }

  function clearGroup(g) {
    while (g.firstChild) g.removeChild(g.firstChild);
  }

  function createNodeEl(node) {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.classList.add('node');
    g.dataset.id = String(node.id);

    const glow = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    glow.classList.add('nodeGlow');
    glow.setAttribute('r', '22');
    glow.setAttribute('fill', node.color.fill);

    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.classList.add('nodeCircle');
    c.setAttribute('r', '14');

    const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.classList.add('nodeText');
    t.textContent = node.symbol;

    g.appendChild(glow);
    g.appendChild(c);
    g.appendChild(t);

    g.addEventListener('pointerdown', (e) => onNodePointerDown(e, node.id));
    g.addEventListener('click', (e) => onNodeClick(e, node.id));

    return { g, c, glow, t };
  }

  function createEdgeEl() {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.classList.add('edge');
    return line;
  }

  function rebuild({ keepSeed = false } = {}) {
    resize();
    clearGroup(edgesG);
    clearGroup(nodesG);

    state.edgeEls = [];
    state.nodeEls = [];
    state.nodes = [];
    state.edges = [];

    state.seed = keepSeed ? state.seed : makeSeed();
    const rng = rand(state.seed);

    const nodeCount = clamp(Math.floor(14 + rng() * 10), 14, 26);
    const syms = pickSymbols(rng, nodeCount);

    const cx = vw * 0.5;
    const cy = vh * 0.5;
    const R = Math.min(vw, vh) * 0.28;

    for (let i = 0; i < nodeCount; i++) {
      const a = (i / nodeCount) * TAU + rng() * 0.35;
      const rr = R * (0.45 + rng() * 0.75);
      const x = cx + Math.cos(a) * rr + (rng() - 0.5) * 18;
      const y = cy + Math.sin(a) * rr + (rng() - 0.5) * 18;
      const color = palette[i % palette.length];

      state.nodes.push({
        id: i,
        x,
        y,
        vx: (rng() - 0.5) * 0.3,
        vy: (rng() - 0.5) * 0.3,
        pinned: false,
        grabbed: false,
        symbol: syms[i],
        color,
        mass: lerp(0.9, 1.15, rng()),
      });
    }

    state.edges = makeEdges(rng, nodeCount);

    for (const _ of state.edges) {
      const el = createEdgeEl();
      edgesG.appendChild(el);
      state.edgeEls.push(el);
    }

    for (const node of state.nodes) {
      const el = createNodeEl(node);
      nodesG.appendChild(el.g);
      state.nodeEls.push(el);
    }
  }

  const audio = (() => {
    let ctx = null;
    let master = null;
    let pad = null;
    let enabled = false;

    const scale = [0, 2, 3, 5, 7, 9, 10];
    const base = 220;

    const now = () => (ctx ? ctx.currentTime : 0);

    function ensure() {
      if (ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();

      master = ctx.createGain();
      master.gain.value = 0.0;
      master.connect(ctx.destination);
    }

    function startPad() {
      if (!ctx || pad) return;
      const g = ctx.createGain();
      g.gain.value = 0.0;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      lp.Q.value = 0.8;

      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      o1.type = 'sine';
      o2.type = 'triangle';
      o1.frequency.value = base * 0.5;
      o2.frequency.value = base * (3 / 4);

      const wob = ctx.createOscillator();
      const wobG = ctx.createGain();
      wob.type = 'sine';
      wob.frequency.value = 0.08;
      wobG.gain.value = 9;
      wob.connect(wobG);
      wobG.connect(lp.frequency);

      o1.connect(g);
      o2.connect(g);
      g.connect(lp);
      lp.connect(master);

      o1.start();
      o2.start();
      wob.start();

      pad = { o1, o2, wob, g, lp };
    }

    function stopPad() {
      if (!ctx || !pad) return;
      try {
        pad.o1.stop();
        pad.o2.stop();
        pad.wob.stop();
      } catch (_) {}
      pad = null;
    }

    function setMaster(target, ramp = 0.18) {
      if (!ctx || !master) return;
      master.gain.cancelScheduledValues(now());
      master.gain.setTargetAtTime(target, now(), ramp);
    }

    function pluck(amount = 0.6) {
      if (!ctx || !enabled) return;
      const t = now();
      const o = ctx.createOscillator();
      const g = ctx.createGain();

      const degree = scale[Math.floor(Math.random() * scale.length)];
      const oct = Math.random() < 0.5 ? 1 : 2;
      const f = base * Math.pow(2, oct) * Math.pow(2, degree / 12);

      o.type = Math.random() < 0.5 ? 'sine' : 'triangle';
      o.frequency.value = f;

      g.gain.value = 0;
      o.connect(g);
      g.connect(master);

      const a = clamp(amount, 0.08, 1.0);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.055 * a, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);

      o.start(t);
      o.stop(t + 0.62);
    }

    async function toggle(next) {
      const desired = typeof next === 'boolean' ? next : !enabled;
      ensure();
      if (!ctx || !master) {
        enabled = false;
        return false;
      }
      if (ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch (_) {}
      }

      enabled = desired;
      if (enabled) {
        startPad();
        setMaster(1.0);
        if (pad) {
          const t = now();
          pad.g.gain.cancelScheduledValues(t);
          pad.g.gain.setTargetAtTime(0.045, t, 0.22);
        }
        pluck(0.6);
      } else {
        setMaster(0.0);
        if (pad) {
          const t = now();
          pad.g.gain.cancelScheduledValues(t);
          pad.g.gain.setTargetAtTime(0.0, t, 0.16);
        }
        window.setTimeout(() => stopPad(), 400);
      }
      return enabled;
    }

    function setEnergy(e) {
      if (!ctx || !enabled || !pad) return;
      const t = now();
      const target = lerp(0.035, 0.07, clamp(e, 0, 1));
      pad.g.gain.cancelScheduledValues(t);
      pad.g.gain.setTargetAtTime(target, t, 0.18);
      pad.lp.frequency.cancelScheduledValues(t);
      pad.lp.frequency.setTargetAtTime(lerp(650, 1250, clamp(e, 0, 1)), t, 0.25);
    }

    function isEnabled() {
      return enabled;
    }

    return { toggle, pluck, setEnergy, isEnabled };
  })();

  function setSoundButton(on) {
    soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    soundBtn.textContent = on ? 'Sound: on' : 'Sound: off';
  }

  function getLocalBool(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      if (v === null) return fallback;
      return v === '1';
    } catch (_) {
      return fallback;
    }
  }
  function setLocalBool(key, value) {
    try {
      localStorage.setItem(key, value ? '1' : '0');
    } catch (_) {}
  }

  const SOUND_KEY = '3xp-mjq:sound';
  setSoundButton(false);

  async function initSoundFromStorage() {
    const should = getLocalBool(SOUND_KEY, false);
    if (!should) return;
    const on = await audio.toggle(true);
    setSoundButton(on);
  }

  function nodeAtPoint(x, y) {
    let best = -1;
    let bd = 1e9;
    for (const n of state.nodes) {
      const dx = n.x - x;
      const dy = n.y - y;
      const d = dx * dx + dy * dy;
      if (d < bd) {
        bd = d;
        best = n.id;
      }
    }
    const hit = bd <= 22 * 22;
    return hit ? best : -1;
  }

  function svgPointFromEvent(e) {
    const r = scene.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * vw;
    const y = ((e.clientY - r.top) / r.height) * vh;
    return { x, y };
  }

  function onNodePointerDown(e, id) {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (_) {}

    const p = svgPointFromEvent(e);
    state.pointer.active = true;
    state.pointer.mode = 'node';
    state.pointer.grabbedId = id;
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.px = p.x;
    state.pointer.py = p.y;
    state.pointer.moved = 0;
    state.pointer.shift = !!e.shiftKey;

    const n = state.nodes[id];
    if (n) n.grabbed = true;
  }

  function onNodeClick(e, id) {
    e.preventDefault();
    e.stopPropagation();
    if (state.pointer.moved > 5) return;
    const n = state.nodes[id];
    if (!n) return;
    n.pinned = !n.pinned;
    if (audio.isEnabled()) audio.pluck(n.pinned ? 0.9 : 0.55);
    const el = state.nodeEls[id];
    if (el) {
      el.c.classList.toggle('nodeCircle--pinned', n.pinned);
      el.c.style.stroke = n.pinned ? n.color.stroke : '';
      el.glow.style.opacity = n.pinned ? '0.55' : '';
    }
  }

  function onScenePointerDown(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    try {
      scene.setPointerCapture(e.pointerId);
    } catch (_) {}

    const p = svgPointFromEvent(e);
    const id = nodeAtPoint(p.x, p.y);
    state.pointer.active = true;
    state.pointer.mode = id >= 0 ? 'node' : 'field';
    state.pointer.grabbedId = id;
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.px = p.x;
    state.pointer.py = p.y;
    state.pointer.moved = 0;
    state.pointer.shift = !!e.shiftKey;

    if (id >= 0) {
      const n = state.nodes[id];
      if (n) n.grabbed = true;
    }
  }

  function onScenePointerMove(e) {
    if (!state.pointer.active) return;
    const p = svgPointFromEvent(e);
    const dx = p.x - state.pointer.x;
    const dy = p.y - state.pointer.y;
    state.pointer.moved += Math.hypot(dx, dy);
    state.pointer.px = state.pointer.x;
    state.pointer.py = state.pointer.y;
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    state.pointer.shift = !!e.shiftKey;
  }

  function onScenePointerUp(e) {
    if (!state.pointer.active) return;
    e.preventDefault();
    state.pointer.active = false;

    const id = state.pointer.grabbedId;
    if (id >= 0) {
      const n = state.nodes[id];
      if (n) n.grabbed = false;
    }
    state.pointer.grabbedId = -1;
    state.pointer.mode = 'field';
  }

  function onDoubleClick(e) {
    const p = svgPointFromEvent(e);
    const id = nodeAtPoint(p.x, p.y);
    if (id >= 0) return;
    state.breatheAt = performance.now();
    if (audio.isEnabled()) audio.pluck(0.75);
  }

  scene.addEventListener('pointerdown', onScenePointerDown);
  scene.addEventListener('pointermove', onScenePointerMove, { passive: true });
  scene.addEventListener('pointerup', onScenePointerUp);
  scene.addEventListener('pointercancel', onScenePointerUp);
  scene.addEventListener('dblclick', onDoubleClick);

  resetBtn.addEventListener('click', () => {
    rebuild({ keepSeed: false });
    if (audio.isEnabled()) audio.pluck(0.7);
  });

  shuffleBtn.addEventListener('click', () => {
    state.seed = makeSeed();
    rebuild({ keepSeed: true });
    if (audio.isEnabled()) audio.pluck(0.85);
  });

  soundBtn.addEventListener('click', async () => {
    const on = await audio.toggle();
    setSoundButton(on);
    setLocalBool(SOUND_KEY, on);
  });

  function step(dt) {
    const n = state.nodes.length;
    if (!n) return;

    const cx = vw * 0.5;
    const cy = vh * 0.5;
    const soft = 0.0008;
    const drag = 0.985;

    const repulsion = lerp(860, 1040, clamp(vw / 1100, 0.6, 1.2));
    const springK = 0.0105;
    const springLen = lerp(90, 130, clamp(Math.min(vw, vh) / 900, 0.6, 1.2));

    const pointer = state.pointer;
    const pulling = pointer.active ? (pointer.shift ? 2.2 : 1.0) : 0.0;

    const grabbed = pointer.active && pointer.grabbedId >= 0 ? state.nodes[pointer.grabbedId] : null;
    if (grabbed && pointer.mode === 'node') {
      grabbed.x = lerp(grabbed.x, pointer.x, 0.35);
      grabbed.y = lerp(grabbed.y, pointer.y, 0.35);
      grabbed.vx *= 0.6;
      grabbed.vy *= 0.6;
    }

    const dxp = pointer.x - pointer.px;
    const dyp = pointer.y - pointer.py;
    const impulse = pointer.active && pointer.mode === 'field' ? 0.055 * pulling : 0.0;

    for (let i = 0; i < n; i++) {
      const a = state.nodes[i];
      if (a.pinned) {
        a.vx *= 0.5;
        a.vy *= 0.5;
        continue;
      }

      let fx = 0;
      let fy = 0;

      const toC = 0.0019;
      fx += (cx - a.x) * toC;
      fy += (cy - a.y) * toC;

      if (impulse > 0) {
        fx += dxp * impulse;
        fy += dyp * impulse;
      }

      if (pulling > 0) {
        const dx = pointer.x - a.x;
        const dy = pointer.y - a.y;
        const d2 = dx * dx + dy * dy + 1400;
        const f = (2200 * pulling) / d2;
        fx += dx * f;
        fy += dy * f;
      }

      for (let j = i + 1; j < n; j++) {
        const b = state.nodes[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy + 40;
        const inv = 1 / d2;
        const f = repulsion * inv;
        fx += dx * f;
        fy += dy * f;
        if (!b.pinned) {
          b.vx -= (dx * f * dt) / b.mass;
          b.vy -= (dy * f * dt) / b.mass;
        }
      }

      if (state.breatheAt > 0) {
        const t = (performance.now() - state.breatheAt) / 1000;
        if (t > 1.35) state.breatheAt = -1;
        const k = Math.exp(-t * 2.0);
        const ox = a.x - cx;
        const oy = a.y - cy;
        const d = Math.hypot(ox, oy) + 0.001;
        const wave = Math.sin(t * 5.2 - d * 0.015);
        fx += (ox / d) * 22 * wave * k * 0.22;
        fy += (oy / d) * 22 * wave * k * 0.22;
      }

      a.vx = (a.vx + (fx * dt) / a.mass) * drag;
      a.vy = (a.vy + (fy * dt) / a.mass) * drag;

      a.vx = clamp(a.vx, -2.6, 2.6);
      a.vy = clamp(a.vy, -2.6, 2.6);

      a.x += a.vx * dt * 60;
      a.y += a.vy * dt * 60;

      const pad = 24;
      if (a.x < pad) a.vx += (pad - a.x) * soft;
      if (a.y < pad) a.vy += (pad - a.y) * soft;
      if (a.x > vw - pad) a.vx -= (a.x - (vw - pad)) * soft;
      if (a.y > vh - pad) a.vy -= (a.y - (vh - pad)) * soft;

      a.x = clamp(a.x, 10, vw - 10);
      a.y = clamp(a.y, 10, vh - 10);
    }

    for (const [ai, bi] of state.edges) {
      const a = state.nodes[ai];
      const b = state.nodes[bi];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) + 0.001;
      const stretch = d - springLen;
      const f = springK * stretch;
      const fx = (dx / d) * f;
      const fy = (dy / d) * f;
      if (!a.pinned && !(a.grabbed && state.pointer.mode === 'node')) {
        a.vx += fx * dt;
        a.vy += fy * dt;
      }
      if (!b.pinned && !(b.grabbed && state.pointer.mode === 'node')) {
        b.vx -= fx * dt;
        b.vy -= fy * dt;
      }
    }
  }

  function render() {
    const nodes = state.nodes;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const el = state.nodeEls[i];
      if (!el) continue;
      el.g.setAttribute('transform', `translate(${n.x.toFixed(2)} ${n.y.toFixed(2)})`);
      if (n.pinned) {
        el.c.classList.add('nodeCircle--pinned');
        el.c.style.stroke = n.color.stroke;
        el.glow.style.opacity = '0.55';
        el.glow.setAttribute('fill', n.color.fill);
      } else {
        el.c.classList.remove('nodeCircle--pinned');
        el.c.style.stroke = '';
        el.glow.style.opacity = '';
        el.glow.setAttribute('fill', n.color.fill);
      }
    }

    let hottest = -1;
    let hotVal = -1;
    for (let i = 0; i < state.edges.length; i++) {
      const [ai, bi] = state.edges[i];
      const a = nodes[ai];
      const b = nodes[bi];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > hotVal) {
        hotVal = d;
        hottest = i;
      }
    }

    for (let i = 0; i < state.edges.length; i++) {
      const [ai, bi] = state.edges[i];
      const a = nodes[ai];
      const b = nodes[bi];
      const el = state.edgeEls[i];
      if (!el) continue;
      el.setAttribute('x1', a.x.toFixed(2));
      el.setAttribute('y1', a.y.toFixed(2));
      el.setAttribute('x2', b.x.toFixed(2));
      el.setAttribute('y2', b.y.toFixed(2));
      el.classList.toggle('edge--hot', i === hottest);
    }

    if (audio.isEnabled()) {
      let e = 0;
      for (const n of nodes) e += Math.hypot(n.vx, n.vy);
      e /= Math.max(1, nodes.length);
      audio.setEnergy(clamp(e / 1.3, 0, 1));
    }
  }

  function loop(now) {
    const dt = clamp((now - state.last) / 1000, 0.0, 0.05);
    state.last = now;
    step(dt);
    render();
    requestAnimationFrame(loop);
  }

  rebuild();
  initSoundFromStorage();
  requestAnimationFrame(loop);
})();

