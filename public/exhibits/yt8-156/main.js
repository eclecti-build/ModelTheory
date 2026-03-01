(() => {
  const canvas = document.getElementById('c');
  const overlay = document.getElementById('overlay');
  const statusTitle = document.getElementById('statusTitle');
  const statusText = document.getElementById('statusText');
  const btnClose = document.getElementById('btn-close');
  const btnReset = document.getElementById('btn-reset');
  const btnNew = document.getElementById('btn-new');
  const btnHelp = document.getElementById('btn-help');

  const kEl = document.getElementById('k');
  const rEl = document.getElementById('r');
  const kVal = document.getElementById('kVal');
  const rVal = document.getElementById('rVal');
  const soundEl = document.getElementById('sound');

  const badgeRound = document.getElementById('badgeRound');
  const badgePebble = document.getElementById('badgePebble');
  const badgeSeed = document.getElementById('badgeSeed');

  const STORAGE_KEY = 'yt8-156.pebbles.v2';

  const ctx2d = canvas.getContext('2d', { alpha: false });
  if (!ctx2d) return;

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6D2B79F5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash(n) {
    let x = n | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return x >>> 0;
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function savePrefs(p) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
    } catch {
      // ignore
    }
  }

  const prefs = loadPrefs() ?? { k: 3, rounds: 10, sound: false };
  kEl.value = String(prefs.k);
  rEl.value = String(prefs.rounds);
  soundEl.checked = !!prefs.sound;

  kVal.textContent = String(prefs.k);
  rVal.textContent = String(prefs.rounds);

  let audio = null;
  function ensureAudio() {
    if (audio) return audio;
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const out = ac.createGain();
    out.gain.value = 0.06;
    out.connect(ac.destination);
    audio = { ac, out };
    return audio;
  }

  function blip(freq, dur = 0.045, type = 'sine') {
    if (!soundEl.checked) return;
    const { ac, out } = ensureAudio();
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.value = freq;
    const t0 = ac.currentTime;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(1.0, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(out);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function showOverlay(title, text) {
    statusTitle.textContent = title;
    statusText.textContent = text;
    overlay.classList.add('show');
  }

  function hideOverlay() {
    overlay.classList.remove('show');
  }

  btnClose.addEventListener('click', hideOverlay);
  btnHelp.addEventListener('click', () => {
    showOverlay(
      'How this works',
      [
        'You play Spoiler against a greedy Duplicator.',
        'Each round uses one pebble, cycling 1..k.',
        'Click a node in either world. Duplicator picks a node in the other world.',
        'Spoiler wins as soon as the pebbled map fails to respect node colors and edges.',
        'If you reach the final round without a mismatch, Duplicator wins.',
      ].join(' ')
    );
  });

  let dpr = 1;
  let W = 0;
  let H = 0;

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    W = Math.max(1, Math.floor(r.width * dpr));
    H = Math.max(1, Math.floor(r.height * dpr));
    canvas.width = W;
    canvas.height = H;
  }

  window.addEventListener('resize', resize);

  const COLORS = [
    { fill: '#A7FFB1', stroke: 'rgba(255,255,255,0.80)' },
    { fill: '#A7C7FF', stroke: 'rgba(255,255,255,0.80)' },
    { fill: '#FFB2E6', stroke: 'rgba(255,255,255,0.80)' },
  ];

  const PEBBLE_COLORS = [
    '#FEEA9A',
    '#FFB4B4',
    '#B2F2FF',
    '#D8B2FF',
    '#B9FFB2',
    '#FFC7A7',
  ];

  function makeStructure(seed, n) {
    const rnd = mulberry32(hash(seed));
    const nodes = [];
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TAU + (rnd() - 0.5) * 0.25;
      const rad = 0.34 + rnd() * 0.10;
      nodes.push({
        x: Math.cos(ang) * rad,
        y: Math.sin(ang) * rad,
        color: Math.floor(rnd() * COLORS.length),
        mark: rnd() < 0.28,
      });
    }

    const adj = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    const p = 0.28 + (rnd() - 0.5) * 0.05;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rnd() < p) {
          adj[i][j] = true;
          adj[j][i] = true;
        }
      }
    }

    for (let i = 0; i < n; i++) {
      if (rnd() < 0.10) adj[i][i] = true;
    }

    return { seed, n, nodes, adj };
  }

  function perturb(struct, seed) {
    const rnd = mulberry32(hash(seed));
    const n = struct.n;
    const out = {
      seed: struct.seed,
      n,
      nodes: struct.nodes.map((v) => ({ ...v })),
      adj: struct.adj.map((row) => row.slice()),
    };

    const flips = 2 + Math.floor(rnd() * 5);
    for (let k = 0; k < flips; k++) {
      const i = Math.floor(rnd() * n);
      const j = Math.floor(rnd() * n);
      out.adj[i][j] = !out.adj[i][j];
      out.adj[j][i] = out.adj[i][j];
    }

    const recolors = rnd() < 0.45 ? 1 : 0;
    for (let k = 0; k < recolors; k++) {
      const i = Math.floor(rnd() * n);
      out.nodes[i].color = (out.nodes[i].color + 1 + Math.floor(rnd() * 2)) % COLORS.length;
    }

    const remark = rnd() < 0.35 ? 1 : 0;
    for (let k = 0; k < remark; k++) {
      const i = Math.floor(rnd() * n);
      out.nodes[i].mark = !out.nodes[i].mark;
    }

    out.seed = seed >>> 0;
    return out;
  }

  function degrees(struct) {
    const d = new Array(struct.n).fill(0);
    for (let i = 0; i < struct.n; i++) {
      let c = struct.adj[i][i] ? 1 : 0;
      for (let j = 0; j < struct.n; j++) if (j !== i && struct.adj[i][j]) c++;
      d[i] = c;
    }
    return d;
  }

  const state = {
    baseSeed: 0,
    A: null,
    B: null,
    degA: null,
    degB: null,
    k: prefs.k,
    rounds: prefs.rounds,
    round: 0,
    pebble: 0,
    pebbles: [],
    over: false,
    hover: { side: null, idx: -1 },
    t0: performance.now(),
    rnd: Math.random,
  };

  function resetGame(keepWorlds = true) {
    state.k = Number(kEl.value);
    state.rounds = Number(rEl.value);
    state.round = 0;
    state.pebble = 0;
    state.over = false;
    state.pebbles = Array.from({ length: state.k }, () => ({ a: -1, b: -1 }));

    if (!keepWorlds || !state.A || !state.B) {
      const base = (Math.random() * 1e9) | 0;
      state.baseSeed = base >>> 0;
      const n = 7 + Math.floor(Math.random() * 4);
      const A = makeStructure(base, n);
      const B = perturb(A, base ^ 0x9E3779B9);
      state.A = { ...A, seed: base >>> 0 };
      state.B = B;
      state.degA = degrees(state.A);
      state.degB = degrees(state.B);
      state.rnd = mulberry32(hash(base ^ 0xC0FFEE));
    }

    badgeSeed.textContent = `Seed ${state.baseSeed}`;
    updateBadges();
    hideOverlay();
  }

  function updateBadges() {
    badgeRound.textContent = `Round ${state.round + 1} of ${state.rounds}`;
    badgePebble.textContent = `Pebble ${state.pebble + 1} of ${state.k}`;
    kVal.textContent = String(state.k);
    rVal.textContent = String(state.rounds);
  }

  function usedNodes(side, skipPebble) {
    const used = new Set();
    for (let i = 0; i < state.pebbles.length; i++) {
      if (i === skipPebble) continue;
      const p = state.pebbles[i];
      const idx = side === 'A' ? p.a : p.b;
      if (idx >= 0) used.add(idx);
    }
    return used;
  }

  function checkPartialIsomorphism() {
    const { A, B, pebbles } = state;
    for (const p of pebbles) {
      if (p.a < 0 || p.b < 0) continue;
      const na = A.nodes[p.a];
      const nb = B.nodes[p.b];
      if (na.color !== nb.color) return { ok: false, why: 'A pebbled node has a different color.' };
      if (na.mark !== nb.mark) return { ok: false, why: 'A pebbled node has a different mark.' };
      if (A.adj[p.a][p.a] !== B.adj[p.b][p.b]) return { ok: false, why: 'A self-loop does not match.' };
    }

    for (let i = 0; i < pebbles.length; i++) {
      for (let j = i + 1; j < pebbles.length; j++) {
        const pi = pebbles[i];
        const pj = pebbles[j];
        if (pi.a < 0 || pi.b < 0 || pj.a < 0 || pj.b < 0) continue;
        const ea = A.adj[pi.a][pj.a];
        const eb = B.adj[pi.b][pj.b];
        if (ea !== eb) return { ok: false, why: 'An edge relation between pebbled nodes does not match.' };
      }
    }
    return { ok: true, why: '' };
  }

  function scoreCandidate(fromSide, fromIdx, toIdx, pebbleId) {
    const A = state.A;
    const B = state.B;
    const pebbles = state.pebbles;
    const used = usedNodes(fromSide === 'A' ? 'B' : 'A', pebbleId);

    let score = 0;
    if (used.has(toIdx)) score += 4;

    const fromNode = fromSide === 'A' ? A.nodes[fromIdx] : B.nodes[fromIdx];
    const toNode = fromSide === 'A' ? B.nodes[toIdx] : A.nodes[toIdx];
    const fromDeg = fromSide === 'A' ? state.degA[fromIdx] : state.degB[fromIdx];
    const toDeg = fromSide === 'A' ? state.degB[toIdx] : state.degA[toIdx];

    if (fromNode.color !== toNode.color) score += 6;
    if (fromNode.mark !== toNode.mark) score += 3;
    score += Math.min(3, Math.abs(fromDeg - toDeg) * 0.35);

    for (let i = 0; i < pebbles.length; i++) {
      if (i === pebbleId) continue;
      const p = pebbles[i];
      const a = p.a;
      const b = p.b;
      if (a < 0 || b < 0) continue;

      if (fromSide === 'A') {
        const ea = A.adj[fromIdx][a];
        const eb = B.adj[toIdx][b];
        if (ea !== eb) score += 5;
      } else {
        const eb = B.adj[fromIdx][b];
        const ea = A.adj[toIdx][a];
        if (ea !== eb) score += 5;
      }
    }

    return score;
  }

  function duplicatorReply(fromSide, fromIdx, pebbleId) {
    const targetSide = fromSide === 'A' ? 'B' : 'A';
    const S = targetSide === 'A' ? state.A : state.B;
    const used = usedNodes(targetSide, pebbleId);

    let best = -1;
    let bestScore = Infinity;
    const candidates = [];
    for (let i = 0; i < S.n; i++) candidates.push(i);

    for (let k = candidates.length - 1; k > 0; k--) {
      const j = Math.floor(state.rnd() * (k + 1));
      const tmp = candidates[k];
      candidates[k] = candidates[j];
      candidates[j] = tmp;
    }

    for (const toIdx of candidates) {
      const s = scoreCandidate(fromSide, fromIdx, toIdx, pebbleId);
      if (s < bestScore) {
        bestScore = s;
        best = toIdx;
      }
    }

    if (best < 0) {
      for (let i = 0; i < S.n; i++) if (!used.has(i)) return i;
      return 0;
    }
    return best;
  }

  function placeMove(side, idx) {
    if (state.over) return;
    const p = state.pebble;

    if (side === 'A') {
      state.pebbles[p].a = idx;
      const reply = duplicatorReply('A', idx, p);
      state.pebbles[p].b = reply;
    } else {
      state.pebbles[p].b = idx;
      const reply = duplicatorReply('B', idx, p);
      state.pebbles[p].a = reply;
    }

    blip(320 + p * 40, 0.035, 'triangle');
    const check = checkPartialIsomorphism();
    if (!check.ok) {
      state.over = true;
      blip(120, 0.12, 'sawtooth');
      showOverlay('Spoiler wins', check.why);
      return;
    }

    if (state.round + 1 >= state.rounds) {
      state.over = true;
      blip(520, 0.06, 'sine');
      blip(660, 0.06, 'sine');
      showOverlay(
        'Duplicator wins',
        'No mismatch appeared in time. Try again with more rounds, fewer pebbles, or a new pair.'
      );
      return;
    }

    state.round++;
    state.pebble = (state.pebble + 1) % state.k;
    updateBadges();
  }

  function layout(world, rect) {
    const { x, y, w, h } = rect;
    const cx = x + w * 0.5;
    const cy = y + h * 0.52;
    const r = Math.min(w, h) * 0.42;
    return world.nodes.map((n) => ({
      x: cx + n.x * r,
      y: cy + n.y * r,
    }));
  }

  function draw() {
    const t = performance.now();
    const time = (t - state.t0) / 1000;

    ctx2d.save();
    ctx2d.clearRect(0, 0, W, H);
    ctx2d.fillStyle = '#070912';
    ctx2d.fillRect(0, 0, W, H);

    const pad = 26 * dpr;
    const mid = W * 0.5;
    const gap = 18 * dpr;
    const rectA = { x: pad, y: pad, w: mid - pad - gap * 0.5, h: H - pad * 2 };
    const rectB = { x: mid + gap * 0.5, y: pad, w: W - (mid + gap * 0.5) - pad, h: H - pad * 2 };

    const ptsA = layout(state.A, rectA);
    const ptsB = layout(state.B, rectB);

    ctx2d.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx2d.lineWidth = 1 * dpr;
    ctx2d.beginPath();
    ctx2d.moveTo(mid, pad);
    ctx2d.lineTo(mid, H - pad);
    ctx2d.stroke();

    function drawWorld(world, rect, pts, label) {
      ctx2d.save();
      ctx2d.fillStyle = 'rgba(255,255,255,0.06)';
      roundRect(rect.x, rect.y, rect.w, rect.h, 16 * dpr);
      ctx2d.fill();
      ctx2d.strokeStyle = 'rgba(255,255,255,0.10)';
      ctx2d.stroke();

      ctx2d.fillStyle = 'rgba(255,255,255,0.78)';
      ctx2d.font = `${12 * dpr}px ${getComputedStyle(document.documentElement).getPropertyValue('--mono') || 'monospace'}`;
      ctx2d.textBaseline = 'top';
      ctx2d.fillText(`${label} (n=${world.n})`, rect.x + 14 * dpr, rect.y + 12 * dpr);
      ctx2d.fillStyle = 'rgba(255,255,255,0.48)';
      ctx2d.fillText(`seed ${world.seed}`, rect.x + 14 * dpr, rect.y + 28 * dpr);

      ctx2d.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx2d.lineWidth = 1 * dpr;
      for (let i = 0; i < world.n; i++) {
        for (let j = i + 1; j < world.n; j++) {
          if (!world.adj[i][j]) continue;
          ctx2d.beginPath();
          ctx2d.moveTo(pts[i].x, pts[i].y);
          ctx2d.lineTo(pts[j].x, pts[j].y);
          ctx2d.stroke();
        }
      }

      for (let i = 0; i < world.n; i++) {
        if (!world.adj[i][i]) continue;
        const p = pts[i];
        ctx2d.strokeStyle = 'rgba(255,255,255,0.20)';
        ctx2d.beginPath();
        ctx2d.arc(p.x, p.y, 16 * dpr, 0.25 * TAU, 0.90 * TAU);
        ctx2d.stroke();
      }

      for (let i = 0; i < world.n; i++) {
        const p = pts[i];
        const n = world.nodes[i];
        const base = COLORS[n.color];

        const hover = state.hover.side === label && state.hover.idx === i;
        const pulse = 0.5 + 0.5 * Math.sin(time * 3.0 + i * 0.6);
        const r = (12 + (hover ? 3 : 0) + pulse * (state.pebble === 0 ? 0.0 : 0.0)) * dpr;

        ctx2d.fillStyle = base.fill;
        ctx2d.strokeStyle = 'rgba(255,255,255,0.70)';
        ctx2d.lineWidth = (hover ? 2.4 : 1.6) * dpr;
        ctx2d.beginPath();
        ctx2d.arc(p.x, p.y, r, 0, TAU);
        ctx2d.fill();
        ctx2d.stroke();

        if (n.mark) {
          ctx2d.strokeStyle = 'rgba(0,0,0,0.48)';
          ctx2d.lineWidth = 2.0 * dpr;
          ctx2d.beginPath();
          ctx2d.arc(p.x, p.y, r - 3.2 * dpr, 0, TAU);
          ctx2d.stroke();
        }

        ctx2d.fillStyle = 'rgba(0,0,0,0.62)';
        ctx2d.font = `${11 * dpr}px ${getComputedStyle(document.documentElement).getPropertyValue('--mono') || 'monospace'}`;
        ctx2d.textAlign = 'center';
        ctx2d.textBaseline = 'middle';
        ctx2d.fillText(String(i + 1), p.x, p.y + 0.2 * dpr);
      }

      ctx2d.restore();
    }

    drawWorld(state.A, rectA, ptsA, 'A');
    drawWorld(state.B, rectB, ptsB, 'B');

    ctx2d.save();
    ctx2d.setLineDash([6 * dpr, 7 * dpr]);
    ctx2d.lineWidth = 1 * dpr;
    ctx2d.strokeStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < state.pebbles.length; i++) {
      const p = state.pebbles[i];
      if (p.a < 0 || p.b < 0) continue;
      const a = ptsA[p.a];
      const b = ptsB[p.b];
      ctx2d.beginPath();
      ctx2d.moveTo(a.x, a.y);
      ctx2d.lineTo(b.x, b.y);
      ctx2d.stroke();
    }
    ctx2d.restore();

    for (let i = 0; i < state.pebbles.length; i++) {
      const p = state.pebbles[i];
      const col = PEBBLE_COLORS[i % PEBBLE_COLORS.length];
      if (p.a >= 0) drawPebble(ptsA[p.a], i + 1, col, i === state.pebble && !state.over, time);
      if (p.b >= 0) drawPebble(ptsB[p.b], i + 1, col, i === state.pebble && !state.over, time);
    }

    ctx2d.restore();
    requestAnimationFrame(draw);
  }

  function roundRect(x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx2d.beginPath();
    ctx2d.moveTo(x + rr, y);
    ctx2d.arcTo(x + w, y, x + w, y + h, rr);
    ctx2d.arcTo(x + w, y + h, x, y + h, rr);
    ctx2d.arcTo(x, y + h, x, y, rr);
    ctx2d.arcTo(x, y, x + w, y, rr);
    ctx2d.closePath();
  }

  function drawPebble(p, id, col, active, time) {
    const r = (8.5 + (active ? 1.8 * (0.5 + 0.5 * Math.sin(time * 4.0)) : 0)) * dpr;
    ctx2d.save();
    ctx2d.fillStyle = col;
    ctx2d.strokeStyle = 'rgba(0,0,0,0.60)';
    ctx2d.lineWidth = 2.0 * dpr;
    ctx2d.beginPath();
    ctx2d.arc(p.x, p.y - 18 * dpr, r, 0, TAU);
    ctx2d.fill();
    ctx2d.stroke();
    ctx2d.fillStyle = 'rgba(0,0,0,0.72)';
    ctx2d.font = `${10.5 * dpr}px ${getComputedStyle(document.documentElement).getPropertyValue('--mono') || 'monospace'}`;
    ctx2d.textAlign = 'center';
    ctx2d.textBaseline = 'middle';
    ctx2d.fillText(String(id), p.x, p.y - 18 * dpr + 0.4 * dpr);
    ctx2d.restore();
  }

  function hitTest(x, y) {
    const pad = 26 * dpr;
    const mid = W * 0.5;
    const gap = 18 * dpr;
    const rectA = { x: pad, y: pad, w: mid - pad - gap * 0.5, h: H - pad * 2 };
    const rectB = { x: mid + gap * 0.5, y: pad, w: W - (mid + gap * 0.5) - pad, h: H - pad * 2 };
    const inA = x >= rectA.x && x <= rectA.x + rectA.w && y >= rectA.y && y <= rectA.y + rectA.h;
    const inB = x >= rectB.x && x <= rectB.x + rectB.w && y >= rectB.y && y <= rectB.y + rectB.h;
    if (!inA && !inB) return null;
    const side = inA ? 'A' : 'B';

    const pts = side === 'A' ? layout(state.A, rectA) : layout(state.B, rectB);
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d = Math.hypot(dx, dy);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const radius = 17 * dpr;
    if (bestD <= radius) return { side, idx: best };
    return { side, idx: -1 };
  }

  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * dpr;
    const y = (e.clientY - r.top) * dpr;
    return { x, y };
  }

  canvas.addEventListener('pointermove', (e) => {
    const p = canvasPos(e);
    const h = hitTest(p.x, p.y);
    if (!h || h.idx < 0) {
      state.hover.side = null;
      state.hover.idx = -1;
      canvas.style.cursor = 'default';
      return;
    }
    state.hover.side = h.side;
    state.hover.idx = h.idx;
    canvas.style.cursor = state.over ? 'default' : 'pointer';
  });

  canvas.addEventListener('pointerleave', () => {
    state.hover.side = null;
    state.hover.idx = -1;
    canvas.style.cursor = 'default';
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (overlay.classList.contains('show')) return;
    const p = canvasPos(e);
    const h = hitTest(p.x, p.y);
    if (!h || h.idx < 0) return;
    if (state.over) return;
    placeMove(h.side, h.idx);
  });

  btnReset.addEventListener('click', () => {
    resetGame(true);
    blip(200, 0.08, 'sine');
  });

  btnNew.addEventListener('click', () => {
    resetGame(false);
    blip(240, 0.07, 'sine');
  });

  kEl.addEventListener('input', () => {
    prefs.k = Number(kEl.value);
    kVal.textContent = String(prefs.k);
    savePrefs(prefs);
  });
  kEl.addEventListener('change', () => resetGame(true));

  rEl.addEventListener('input', () => {
    prefs.rounds = Number(rEl.value);
    rVal.textContent = String(prefs.rounds);
    savePrefs(prefs);
  });
  rEl.addEventListener('change', () => resetGame(true));

  soundEl.addEventListener('change', () => {
    prefs.sound = !!soundEl.checked;
    savePrefs(prefs);
    if (prefs.sound) blip(360, 0.06, 'sine');
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === '?' || (e.shiftKey && e.key === '/')) {
      e.preventDefault();
      btnHelp.click();
    }
    if (e.key === 'Escape' && overlay.classList.contains('show')) hideOverlay();
  });

  resize();
  resetGame(false);
  showOverlay(
    'Your move',
    'You are Spoiler. Click a node in either world. Duplicator will answer in the other world. Try to force a mismatch.'
  );
  requestAnimationFrame(draw);
})();
