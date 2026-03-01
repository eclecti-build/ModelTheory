(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const canvas = $('c');
  const ctx = canvas.getContext('2d', { alpha: true });

  const ui = {
    nodes: $('nodes'),
    nodesVal: $('nodesVal'),
    rounds: $('rounds'),
    roundsVal: $('roundsVal'),
    sim: $('sim'),
    simVal: $('simVal'),
    seed: $('seed'),
    newBtn: $('new'),
    resetBtn: $('reset'),
    remaining: $('remaining'),
    mode: $('mode'),
    pill: $('pill'),
    statusText: $('statusText'),
  };

  const dpr = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function hash32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function makeRng(seedStr) {
    let s = hash32(seedStr) || 1;
    return () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return ((s >>> 0) / 4294967296);
    };
  }

  function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  function shuffleInPlace(rng, arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }

  function makeGraph(n, rng, p = 0.28) {
    const adj = Array.from({ length: n }, () => new Uint8Array(n));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rng() < p) {
          adj[i][j] = 1;
          adj[j][i] = 1;
        }
      }
    }
    return { n, adj };
  }

  function permuteGraph(g, perm) {
    const n = g.n;
    const adj = Array.from({ length: n }, () => new Uint8Array(n));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        adj[i][j] = g.adj[perm[i]][perm[j]];
      }
    }
    return { n, adj };
  }

  function mutateGraph(g, rng, flips) {
    const n = g.n;
    for (let t = 0; t < flips; t++) {
      let i = Math.floor(rng() * n);
      let j = Math.floor(rng() * n);
      if (i === j) {
        t--;
        continue;
      }
      if (i > j) {
        const tmp = i;
        i = j;
        j = tmp;
      }
      const v = g.adj[i][j] ? 0 : 1;
      g.adj[i][j] = v;
      g.adj[j][i] = v;
    }
    return g;
  }

  function degrees(g) {
    const deg = new Array(g.n).fill(0);
    for (let i = 0; i < g.n; i++) {
      let d = 0;
      const row = g.adj[i];
      for (let j = 0; j < g.n; j++) d += row[j];
      deg[i] = d;
    }
    return deg;
  }

  function isConsistentPair(gA, gB, mapAtoB, newA, newB) {
    for (const [a, b] of mapAtoB.entries()) {
      if (a === newA) continue;
      const ea = gA.adj[newA][a];
      const eb = gB.adj[newB][b];
      if (ea !== eb) return false;
    }
    return true;
  }

  function findDuplicatorMove(gA, gB, mapAtoB, aPick, rng) {
    const usedB = new Set(mapAtoB.values());
    const candidates = [];
    for (let b = 0; b < gB.n; b++) {
      if (usedB.has(b)) continue;
      if (!isConsistentPair(gA, gB, mapAtoB, aPick, b)) continue;
      candidates.push(b);
    }
    if (!candidates.length) return { ok: false, b: null };

    const degA = degrees(gA);
    const degB = degrees(gB);
    const target = degA[aPick];

    let best = candidates[0];
    let bestScore = -Infinity;
    for (const b of candidates) {
      let score = -Math.abs(degB[b] - target);
      score += (rng() - 0.5) * 0.05;
      if (score > bestScore) {
        bestScore = score;
        best = b;
      }
    }
    return { ok: true, b: best };
  }

  function checkMapGlobal(gA, gB, mapAtoB) {
    const pairs = [...mapAtoB.entries()];
    for (let i = 0; i < pairs.length; i++) {
      for (let j = i + 1; j < pairs.length; j++) {
        const [a1, b1] = pairs[i];
        const [a2, b2] = pairs[j];
        if (gA.adj[a1][a2] !== gB.adj[b1][b2]) {
          return { ok: false, bad: [a1, a2, b1, b2] };
        }
      }
    }
    return { ok: true, bad: null };
  }

  function palette(k) {
    const hues = [200, 34, 120, 280, 160, 52, 220, 310, 95, 15, 260, 180];
    const h = hues[k % hues.length];
    return {
      fill: `hsla(${h}, 90%, 62%, 0.95)`,
      ring: `hsla(${h}, 95%, 74%, 0.95)`,
      ink: `hsla(${h}, 92%, 18%, 0.95)`,
      glow: `hsla(${h}, 90%, 62%, 0.22)`,
    };
  }

  let audio = null;
  function ensureAudio() {
    if (audio) return audio;
    try {
      audio = new (window.AudioContext || window.webkitAudioContext)();
      return audio;
    } catch {
      return null;
    }
  }

  function tone(type) {
    const ac = ensureAudio();
    if (!ac) return;
    const t0 = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    const base = type === 'bad' ? 168 : type === 'warn' ? 258 : 318;
    o.frequency.setValueAtTime(base, t0);
    o.frequency.exponentialRampToValueAtTime(base * (type === 'bad' ? 0.72 : 1.34), t0 + 0.11);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
    o.connect(g).connect(ac.destination);
    o.start(t0);
    o.stop(t0 + 0.25);
  }

  const state = {
    rng: makeRng('il4-8nm'),
    gA: null,
    gB: null,
    posA: [],
    posB: [],
    roundTotal: 5,
    remaining: 5,
    pebbles: [],
    mapAtoB: new Map(),
    lastLoss: null,
    lastMsg: 'Ready.',
    mode: 'Play',
  };

  function setStatus(kind, text) {
    ui.pill.classList.remove('warn', 'bad');
    if (kind === 'warn') ui.pill.classList.add('warn');
    if (kind === 'bad') ui.pill.classList.add('bad');
    ui.statusText.textContent = text;
    state.lastMsg = text;
  }

  function setMode(mode) {
    state.mode = mode;
    ui.mode.textContent = mode;
  }

  function setRemaining(n) {
    state.remaining = n;
    ui.remaining.textContent = String(n);
  }

  function computeLayout(n, side, rng, w, h) {
    const pad = Math.min(w, h) * 0.08;
    const cx = side === 'A' ? w * 0.27 : w * 0.73;
    const cy = h * 0.54;
    const r = Math.min(w, h) * 0.29;

    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (rng() - 0.5) * 0.4;
      const rr = r * (0.86 + (rng() - 0.5) * 0.15);
      pts.push({
        x: clamp(cx + Math.cos(a) * rr, pad, w - pad),
        y: clamp(cy + Math.sin(a) * rr, pad, h - pad),
      });
    }
    return pts;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const p = dpr();
    canvas.width = Math.max(1, Math.floor(rect.width * p));
    canvas.height = Math.max(1, Math.floor(rect.height * p));
    ctx.setTransform(p, 0, 0, p, 0, 0);

    if (state.gA && state.gB) {
      const rngA = makeRng(ui.seed.value + '|layoutA|' + ui.nodes.value);
      const rngB = makeRng(ui.seed.value + '|layoutB|' + ui.nodes.value);
      state.posA = computeLayout(state.gA.n, 'A', rngA, rect.width, rect.height);
      state.posB = computeLayout(state.gB.n, 'B', rngB, rect.width, rect.height);
    }
    draw();
  }

  function newStructures() {
    const n = Number(ui.nodes.value);
    const rounds = Number(ui.rounds.value);
    const sim = Number(ui.sim.value);
    const seed = ui.seed.value.trim() || 'seed';

    state.rng = makeRng(seed + '|graphs|' + n + '|' + sim);
    const rng = state.rng;
    const base = makeGraph(n, rng, 0.25 + (rng() * 0.08));

    const perm = shuffleInPlace(rng, Array.from({ length: n }, (_, i) => i));
    const iso = permuteGraph(base, perm);

    const flipsMax = Math.max(1, Math.floor((1 - sim / 100) * (n * 2.2)));
    const flips = Math.floor(rng() * (flipsMax + 1));
    const other = mutateGraph(iso, rng, flips);

    state.gA = base;
    state.gB = other;
    state.roundTotal = rounds;
    setRemaining(rounds);
    state.pebbles = [];
    state.mapAtoB = new Map();
    state.lastLoss = null;
    setMode('Play');
    setStatus('good', 'Ready. Click a node in A or B.');

    resize();
  }

  function resetPebbles() {
    state.pebbles = [];
    state.mapAtoB = new Map();
    state.lastLoss = null;
    setRemaining(state.roundTotal);
    setMode('Play');
    setStatus('good', 'Pebbles reset.');
    draw();
  }

  function roundOver() {
    if (state.remaining <= 0) return true;
    if (state.mode !== 'Play') return true;
    return false;
  }

  function nodeAt(x, y) {
    const rect = canvas.getBoundingClientRect();
    const mx = x - rect.left;
    const my = y - rect.top;
    const hitR = Math.max(14, Math.min(rect.width, rect.height) * 0.04);

    let best = null;
    let bestD = Infinity;

    for (let i = 0; i < state.posA.length; i++) {
      const p = state.posA[i];
      const dx = mx - p.x;
      const dy = my - p.y;
      const d = Math.hypot(dx, dy);
      if (d < hitR && d < bestD) {
        bestD = d;
        best = { side: 'A', i };
      }
    }
    for (let i = 0; i < state.posB.length; i++) {
      const p = state.posB[i];
      const dx = mx - p.x;
      const dy = my - p.y;
      const d = Math.hypot(dx, dy);
      if (d < hitR && d < bestD) {
        bestD = d;
        best = { side: 'B', i };
      }
    }
    return best;
  }

  function usedInSide(side) {
    const used = new Set();
    for (const peb of state.pebbles) {
      used.add(side === 'A' ? peb.a : peb.b);
    }
    return used;
  }

  function mapFromPebbles() {
    const m = new Map();
    for (const peb of state.pebbles) {
      if (peb.a != null && peb.b != null) m.set(peb.a, peb.b);
    }
    return m;
  }

  function aiRespond(spoilerSide, pickedIndex) {
    const rng = state.rng;

    if (spoilerSide === 'A') {
      const mapAtoB = mapFromPebbles();
      const usedA = usedInSide('A');
      if (usedA.has(pickedIndex)) {
        setStatus('warn', 'That node already has a pebble. Pick a fresh node.');
        tone('warn');
        return null;
      }
      const move = findDuplicatorMove(state.gA, state.gB, mapAtoB, pickedIndex, rng);
      return { a: pickedIndex, b: move.b, ok: move.ok };
    }

    const inv = new Map();
    for (const [a, b] of mapFromPebbles().entries()) inv.set(b, a);
    const usedB = usedInSide('B');
    if (usedB.has(pickedIndex)) {
      setStatus('warn', 'That node already has a pebble. Pick a fresh node.');
      tone('warn');
      return null;
    }

    const candidatesA = [];
    const usedA = new Set(inv.values());
    for (let a = 0; a < state.gA.n; a++) {
      if (usedA.has(a)) continue;
      let ok = true;
      for (const [b, aPrev] of inv.entries()) {
        if (b === pickedIndex) continue;
        const eb = state.gB.adj[pickedIndex][b];
        const ea = state.gA.adj[a][aPrev];
        if (ea !== eb) {
          ok = false;
          break;
        }
      }
      if (ok) candidatesA.push(a);
    }
    if (!candidatesA.length) return { a: null, b: pickedIndex, ok: false };

    const degA = degrees(state.gA);
    const degB = degrees(state.gB);
    const target = degB[pickedIndex];
    let best = candidatesA[0];
    let bestScore = -Infinity;
    for (const a of candidatesA) {
      let score = -Math.abs(degA[a] - target);
      score += (rng() - 0.5) * 0.05;
      if (score > bestScore) {
        bestScore = score;
        best = a;
      }
    }
    return { a: best, b: pickedIndex, ok: true };
  }

  function placeRound(spoilerSide, pickedIndex) {
    if (roundOver()) return;
    const r = aiRespond(spoilerSide, pickedIndex);
    if (!r) return;

    const k = state.pebbles.length;
    const col = palette(k);

    let a = r.a;
    let b = r.b;
    let ok = r.ok;

    if (!ok) {
      const rng = state.rng;
      if (spoilerSide === 'A') {
        const usedB = new Set(state.pebbles.map((p) => p.b));
        const options = [];
        for (let i = 0; i < state.gB.n; i++) if (!usedB.has(i)) options.push(i);
        b = options.length ? pick(rng, options) : Math.floor(rng() * state.gB.n);
      } else {
        const usedA = new Set(state.pebbles.map((p) => p.a));
        const options = [];
        for (let i = 0; i < state.gA.n; i++) if (!usedA.has(i)) options.push(i);
        a = options.length ? pick(rng, options) : Math.floor(rng() * state.gA.n);
      }
    }

    state.pebbles.push({ a, b, color: col, ok });
    state.mapAtoB = mapFromPebbles();
    setRemaining(state.remaining - 1);

    const global = checkMapGlobal(state.gA, state.gB, state.mapAtoB);
    if (!ok || !global.ok) {
      state.lastLoss = global.bad || null;
      setMode('Loss');
      setStatus('bad', 'Mismatch. The map broke this round.');
      tone('bad');
    } else if (state.remaining - 1 <= 0) {
      setMode('Win');
      setStatus('good', 'No mismatch within the chosen rounds.');
      tone('good');
    } else {
      setStatus('good', 'Placed. Pick the next pebble.');
      tone('good');
    }
    draw();
  }

  function draw() {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    ctx.clearRect(0, 0, w, h);

    const gA = state.gA;
    const gB = state.gB;
    if (!gA || !gB) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.font = '600 14px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial';
      ctx.textAlign = 'center';
      ctx.fillText('Loading…', w * 0.5, h * 0.5);
      ctx.restore();
      return;
    }

    const midX = w * 0.5;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.setLineDash([6, 10]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(midX, h * 0.10);
    ctx.lineTo(midX, h * 0.92);
    ctx.stroke();
    ctx.restore();

    drawGraph(gA, state.posA, 'A', w, h);
    drawGraph(gB, state.posB, 'B', w, h);
    drawLinks(w, h);
    drawPebbles(w, h);
    drawOverlayText(w, h);
  }

  function drawGraph(g, pos, side, w, h) {
    const edgeAlpha = 0.14;
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(255,255,255,${edgeAlpha})`;
    for (let i = 0; i < g.n; i++) {
      for (let j = i + 1; j < g.n; j++) {
        if (!g.adj[i][j]) continue;
        const a = pos[i];
        const b = pos[j];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.restore();

    const r = Math.max(10, Math.min(w, h) * 0.022);
    ctx.save();
    for (let i = 0; i < g.n; i++) {
      const p = pos[i];
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < g.n; i++) {
      const p = pos[i];
      ctx.fillText(String(i + 1), p.x, p.y + 0.5);
    }
    ctx.restore();

    ctx.save();
    ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    ctx.textAlign = 'left';
    const x = side === 'A' ? 14 : w - 14;
    ctx.textAlign = side === 'A' ? 'left' : 'right';
    const label = side === 'A' ? 'Graph A' : 'Graph B';
    ctx.fillText(label, x, h - 14);
    ctx.restore();
  }

  function drawLinks(w, h) {
    if (!state.pebbles.length) return;
    ctx.save();
    ctx.lineWidth = 2;
    ctx.globalCompositeOperation = 'screen';
    for (let k = 0; k < state.pebbles.length; k++) {
      const peb = state.pebbles[k];
      const a = state.posA[peb.a];
      const b = state.posB[peb.b];
      if (!a || !b) continue;
      const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      grad.addColorStop(0, peb.color.glow);
      grad.addColorStop(0.5, 'rgba(255,255,255,0.05)');
      grad.addColorStop(1, peb.color.glow);
      ctx.strokeStyle = grad;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPebbles(w, h) {
    const baseR = Math.max(12, Math.min(w, h) * 0.028);
    for (let k = 0; k < state.pebbles.length; k++) {
      const peb = state.pebbles[k];
      const c = peb.color;
      const a = state.posA[peb.a];
      const b = state.posB[peb.b];
      if (a) drawPebbleAt(a.x, a.y, baseR, c, k + 1, peb.ok);
      if (b) drawPebbleAt(b.x, b.y, baseR, c, k + 1, peb.ok);
    }
  }

  function drawPebbleAt(x, y, r, col, label, ok) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r + 8, 0, Math.PI * 2);
    ctx.fillStyle = col.glow;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = col.fill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = ok ? col.ring : 'rgba(255,77,109,0.92)';
    ctx.stroke();

    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = col.ink;
    ctx.fillText(String(label), x, y + 0.5);
    ctx.restore();
  }

  function drawOverlayText(w, h) {
    const lines = [];
    if (state.mode === 'Loss') {
      lines.push('Loss: adjacency mismatch among pebbled nodes.');
      lines.push('Reset pebbles or generate new structures.');
    } else if (state.mode === 'Win') {
      lines.push('Win: no mismatch within the chosen rounds.');
      lines.push('Try more rounds, or lower similarity.');
    } else {
      lines.push('Click a node to place the next pebble.');
      lines.push('You can play in either graph each round.');
    }

    ctx.save();
    ctx.font = '12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    const boxW = Math.min(420, Math.max(260, w * 0.44));
    const x = 14;
    const y = 14;
    const lh = 16;
    const pad = 12;
    const boxH = pad * 2 + lines.length * lh + 8;

    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, boxW, boxH, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.74)';
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], x + pad, y + pad + i * lh);
    }
    ctx.restore();
  }

  function roundRect(c, x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  function wireUi() {
    const reflect = () => {
      ui.nodesVal.textContent = ui.nodes.value;
      ui.roundsVal.textContent = ui.rounds.value;
      ui.simVal.textContent = ui.sim.value;
    };

    ui.nodes.addEventListener('input', () => {
      reflect();
      newStructures();
    });
    ui.rounds.addEventListener('input', () => {
      reflect();
      state.roundTotal = Number(ui.rounds.value);
      resetPebbles();
    });
    ui.sim.addEventListener('input', () => {
      reflect();
      newStructures();
    });

    ui.seed.addEventListener('change', () => newStructures());
    ui.newBtn.addEventListener('click', () => newStructures());
    ui.resetBtn.addEventListener('click', () => resetPebbles());

    canvas.addEventListener('pointerdown', (ev) => {
      const hit = nodeAt(ev.clientX, ev.clientY);
      if (!hit) return;
      ensureAudio()?.resume?.().catch(() => {});
      placeRound(hit.side, hit.i);
    }, { passive: true });

    window.addEventListener('resize', resize, { passive: true });
    reflect();
  }

  wireUi();
  newStructures();
})();
