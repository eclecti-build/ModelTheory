(() => {
  'use strict';

  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

  const elNodes = /** @type {HTMLInputElement} */ ($('nodes'));
  const elDensity = /** @type {HTMLInputElement} */ ($('density'));
  const elRounds = /** @type {HTMLInputElement} */ ($('rounds'));
  const outNodes = /** @type {HTMLOutputElement} */ ($('nodesOut'));
  const outDensity = /** @type {HTMLOutputElement} */ ($('densityOut'));
  const outRounds = /** @type {HTMLOutputElement} */ ($('roundsOut'));
  const btnNew = /** @type {HTMLButtonElement} */ ($('newGraphs'));
  const btnReset = /** @type {HTMLButtonElement} */ ($('reset'));
  const btnUndo = /** @type {HTMLButtonElement} */ ($('undo'));

  const badge = $('badge');
  const statusMsg = $('statusMsg');
  const metaA = $('metaA');
  const metaB = $('metaB');
  const pairsList = /** @type {HTMLOListElement} */ ($('pairs'));

  const canvasA = /** @type {HTMLCanvasElement} */ ($('canvasA'));
  const canvasB = /** @type {HTMLCanvasElement} */ ($('canvasB'));

  /** @type {ResizeObserver | null} */
  let ro = null;

  const COLORS = [
    '#8CF2D3',
    '#8FB4FF',
    '#FFB86B',
    '#FF7A90',
    '#B98CFF',
    '#7CFF8A',
    '#FFD36B',
    '#5FE1FF',
    '#FF66C4',
    '#A7FFEB',
    '#C4B8FF',
    '#FFA7A7',
  ];

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const rand = (a, b) => a + Math.random() * (b - a);

  function formatDensity(p) {
    return p.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  }

  function makeGraph(n, p) {
    /** @type {Uint8Array[]} */
    const adj = Array.from({ length: n }, () => new Uint8Array(n));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (Math.random() < p) {
          adj[i][j] = 1;
          adj[j][i] = 1;
        }
      }
    }
    return adj;
  }

  function degrees(adj) {
    const n = adj.length;
    const d = new Uint16Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) s += adj[i][j];
      d[i] = s;
    }
    return d;
  }

  function layout(n) {
    const pts = [];
    const phase = rand(-0.6, 0.6);
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2 + phase;
      pts.push({ x: Math.cos(t), y: Math.sin(t) });
    }
    return pts;
  }

  function setCanvasSize(canvas) {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return { w, h, dpr };
  }

  function drawGraph(ctx, adj, ptsUnit, view, highlight) {
    const n = adj.length;
    const { w, h } = view;

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const cx = w * 0.5;
    const cy = h * 0.52;
    const radius = Math.min(w, h) * 0.33;

    /** @type {{x:number,y:number}[]} */
    const pts = new Array(n);
    for (let i = 0; i < n; i++) {
      pts[i] = {
        x: cx + ptsUnit[i].x * radius,
        y: cy + ptsUnit[i].y * radius,
      };
    }

    // Edges
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,.14)';
    ctx.lineWidth = Math.max(1, Math.floor(Math.min(w, h) * 0.0018));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!adj[i][j]) continue;
        const a = pts[i];
        const b = pts[j];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    // Nodes
    const r = Math.max(11, Math.floor(Math.min(w, h) * 0.022));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.max(10, Math.floor(r * 0.85))}px ui-sans-serif, system-ui`;

    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const col = highlight.nodeColors[i];

      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,.08)';
      ctx.fill();

      ctx.lineWidth = 2;
      ctx.strokeStyle = col ? col : 'rgba(255,255,255,.18)';
      ctx.stroke();

      if (highlight.flash && highlight.flash.i === i) {
        ctx.globalAlpha = highlight.flash.t;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 10, 0, Math.PI * 2);
        ctx.strokeStyle = highlight.flash.color;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = 'rgba(255,255,255,.86)';
      ctx.fillText(String(i + 1), p.x, p.y + 0.5);
    }

    ctx.restore();
    return { pts, r };
  }

  function pickNodeFromCanvas(canvas, model, ev) {
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const px = x * dpr;
    const py = y * dpr;
    const { pts, r } = model;

    let best = -1;
    let bestDist = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i].x - px;
      const dy = pts[i].y - py;
      const dd = dx * dx + dy * dy;
      if (dd <= (r + 6) * (r + 6) && dd < bestDist) {
        best = i;
        bestDist = dd;
      }
    }
    return best;
  }

  function isPartialIso(adjA, adjB, mapAtoB) {
    const n = mapAtoB.length;
    /** @type {boolean[]} */
    const usedB = new Array(n).fill(false);
    for (let a = 0; a < n; a++) {
      const b = mapAtoB[a];
      if (b < 0) continue;
      if (usedB[b]) return false;
      usedB[b] = true;
    }
    for (let i = 0; i < n; i++) {
      const bi = mapAtoB[i];
      if (bi < 0) continue;
      for (let j = 0; j < n; j++) {
        const bj = mapAtoB[j];
        if (bj < 0) continue;
        if (adjA[i][j] !== adjB[bi][bj]) return false;
      }
    }
    return true;
  }

  function usedValues(mapAtoB) {
    /** @type {boolean[]} */
    const used = new Array(mapAtoB.length).fill(false);
    for (let i = 0; i < mapAtoB.length; i++) {
      const v = mapAtoB[i];
      if (v >= 0) used[v] = true;
    }
    return used;
  }

  function chooseResponseNew(adjFrom, adjTo, fromV, mapFromTo, degFrom, degTo) {
    const n = adjFrom.length;
    const usedTo = usedValues(mapFromTo);

    /** @type {number[]} */
    const mappedFrom = [];
    for (let i = 0; i < n; i++) if (mapFromTo[i] >= 0) mappedFrom.push(i);

    let best = -1;
    let bestScore = -1;
    let bestDeg = Infinity;
    for (let cand = 0; cand < n; cand++) {
      if (usedTo[cand]) continue;
      let score = 0;
      for (let k = 0; k < mappedFrom.length; k++) {
        const u = mappedFrom[k];
        const mu = mapFromTo[u];
        if (adjFrom[fromV][u] === adjTo[cand][mu]) score++;
      }
      const degDiff = Math.abs(degFrom[fromV] - degTo[cand]);
      if (score > bestScore || (score === bestScore && degDiff < bestDeg)) {
        bestScore = score;
        bestDeg = degDiff;
        best = cand;
      }
    }

    if (best >= 0) return best;

    // Fallback: everything used (should be rare with these sizes)
    for (let cand = 0; cand < n; cand++) if (!usedTo[cand]) return cand;
    return 0;
  }

  function pairColor(i) {
    return COLORS[i % COLORS.length];
  }

  const state = {
    n: 9,
    p: 0.33,
    rounds: 6,
    round: 1,
    over: false,
    winner: null, // 'spoiler' | 'duplicator' | null

    adjA: makeGraph(9, 0.33),
    adjB: makeGraph(9, 0.33),
    degA: null,
    degB: null,
    ptsA: layout(9),
    ptsB: layout(9),

    mapAtoB: new Int16Array(9).fill(-1),
    // Reverse map computed when needed
    history: /** @type {{spoilerSide:'A'|'B', spoiler:number, dup:number, color:string, forced:boolean}[]} */ ([]),

    drawModelA: null,
    drawModelB: null,
    hiA: { nodeColors: /** @type {(string|null)[]} */ ([]), flash: null },
    hiB: { nodeColors: /** @type {(string|null)[]} */ ([]), flash: null },
  };

  function syncOutputs() {
    outNodes.textContent = String(state.n);
    outRounds.textContent = String(state.rounds);
    outDensity.textContent = formatDensity(state.p);
    metaA.textContent = `n=${state.n}`;
    metaB.textContent = `n=${state.n}`;
  }

  function setStatus(msg, hint) {
    statusMsg.textContent = msg;
    const el = $('statusHint');
    el.textContent = hint;
  }

  function setBadge() {
    if (state.over) {
      badge.textContent = state.winner === 'spoiler' ? 'You win' : 'You lose';
      badge.style.borderColor = state.winner === 'spoiler' ? 'rgba(255,122,144,.35)' : 'rgba(140,242,211,.30)';
      badge.style.background = state.winner === 'spoiler' ? 'rgba(255,122,144,.10)' : 'rgba(140,242,211,.08)';
      badge.style.color = 'rgba(255,255,255,.84)';
      return;
    }
    badge.textContent = `Round ${state.round} of ${state.rounds}`;
    badge.style.borderColor = 'rgba(255,255,255,.14)';
    badge.style.background = 'rgba(255,255,255,.08)';
    badge.style.color = 'rgba(255,255,255,.70)';
  }

  function clearHighlights() {
    state.hiA.nodeColors = new Array(state.n).fill(null);
    state.hiB.nodeColors = new Array(state.n).fill(null);
  }

  function applyMatchColors() {
    clearHighlights();
    for (let i = 0; i < state.history.length; i++) {
      const h = state.history[i];
      const col = h.color;
      if (h.spoilerSide === 'A') {
        state.hiA.nodeColors[h.spoiler] = col;
        state.hiB.nodeColors[h.dup] = col;
      } else {
        state.hiB.nodeColors[h.spoiler] = col;
        state.hiA.nodeColors[h.dup] = col;
      }
    }
  }

  function listPairs() {
    pairsList.innerHTML = '';
    for (let i = 0; i < state.history.length; i++) {
      const h = state.history[i];
      const li = document.createElement('li');
      const left = document.createElement('div');
      const right = document.createElement('div');

      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = h.color;
      left.appendChild(dot);

      const a = h.spoilerSide === 'A' ? h.spoiler : h.dup;
      const b = h.spoilerSide === 'A' ? h.dup : h.spoiler;
      left.appendChild(document.createTextNode(`A${a + 1} ↔ B${b + 1}`));

      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = h.forced ? 'forced' : 'choice';
      right.appendChild(tag);

      li.appendChild(left);
      li.appendChild(right);
      pairsList.appendChild(li);
    }
  }

  function resetGame(keepGraphs) {
    state.over = false;
    state.winner = null;
    state.round = 1;
    state.history = [];
    state.mapAtoB = new Int16Array(state.n).fill(-1);
    state.hiA.flash = null;
    state.hiB.flash = null;

    if (!keepGraphs) {
      state.adjA = makeGraph(state.n, state.p);
      state.adjB = makeGraph(state.n, state.p);
      state.ptsA = layout(state.n);
      state.ptsB = layout(state.n);
    }
    state.degA = degrees(state.adjA);
    state.degB = degrees(state.adjB);

    applyMatchColors();
    listPairs();
    btnUndo.disabled = true;
    setBadge();
    setStatus('Click a node in either graph.', 'Tip: pick nodes that seem hard to match by their edge pattern.');
    renderAll();
  }

  function renderAll() {
    const aView = setCanvasSize(canvasA);
    const bView = setCanvasSize(canvasB);
    const ctxA = canvasA.getContext('2d');
    const ctxB = canvasB.getContext('2d');
    if (!ctxA || !ctxB) return;
    state.drawModelA = drawGraph(ctxA, state.adjA, state.ptsA, aView, state.hiA);
    state.drawModelB = drawGraph(ctxB, state.adjB, state.ptsB, bView, state.hiB);
  }

  function flash(side, i, color) {
    const target = side === 'A' ? state.hiA : state.hiB;
    target.flash = { i, t: 1, color };
    const t0 = performance.now();
    const tick = () => {
      const t = (performance.now() - t0) / 240;
      if (!target.flash) return;
      target.flash.t = clamp(1 - t, 0, 1);
      renderAll();
      if (t < 1) requestAnimationFrame(tick);
      else target.flash = null;
    };
    requestAnimationFrame(tick);
  }

  function reverseMap(mapAtoB) {
    const n = mapAtoB.length;
    const mapBtoA = new Int16Array(n).fill(-1);
    for (let a = 0; a < n; a++) {
      const b = mapAtoB[a];
      if (b >= 0) mapBtoA[b] = a;
    }
    return mapBtoA;
  }

  function applyMove(spoilerSide, v) {
    if (state.over) return;
    const n = state.n;
    const color = pairColor(state.history.length);

    let forced = false;
    let dup = -1;

    if (spoilerSide === 'A') {
      const existing = state.mapAtoB[v];
      if (existing >= 0) {
        dup = existing;
        forced = true;
      } else {
        dup = chooseResponseNew(state.adjA, state.adjB, v, state.mapAtoB, state.degA, state.degB);
        state.mapAtoB[v] = dup;
      }
    } else {
      const mapBtoA = reverseMap(state.mapAtoB);
      const existing = mapBtoA[v];
      if (existing >= 0) {
        dup = existing;
        forced = true;
      } else {
        // Choose a in A not used, then set mapAtoB[a] = v
        const usedB = usedValues(state.mapAtoB);
        // v is in B. Ensure v is not already used if new mapping.
        if (usedB[v]) {
          // This should not happen unless map is inconsistent.
          state.over = true;
          state.winner = 'spoiler';
          setBadge();
          setStatus('The match became inconsistent.', 'Reset and try again.');
          return;
        }
        const a = chooseResponseNew(state.adjB, state.adjA, v, mapBtoA, state.degB, state.degA);
        dup = a;
        state.mapAtoB[a] = v;
      }
    }

    state.history.push({ spoilerSide, spoiler: v, dup, color, forced });
    btnUndo.disabled = state.history.length === 0;

    applyMatchColors();
    listPairs();

    const ok = isPartialIso(state.adjA, state.adjB, state.mapAtoB);
    flash(spoilerSide, v, color);
    flash(spoilerSide === 'A' ? 'B' : 'A', dup, color);

    if (!ok) {
      state.over = true;
      state.winner = 'spoiler';
      setBadge();
      setStatus('You broke the match.', 'New graphs often make it easier. Undo lets you explore alternatives.');
      renderAll();
      return;
    }

    if (state.round >= state.rounds) {
      state.over = true;
      state.winner = 'duplicator';
      setBadge();
      setStatus('The match held for all rounds.', 'Try more rounds, or use denser graphs.');
      renderAll();
      return;
    }

    state.round++;
    setBadge();
    setStatus('Good. Pick again.', 'You can click in either graph each round.');
    renderAll();
  }

  function undo() {
    if (state.history.length === 0) return;
    const last = state.history.pop();
    if (!last) return;

    // Rebuild mapping from history.
    state.mapAtoB = new Int16Array(state.n).fill(-1);
    for (let i = 0; i < state.history.length; i++) {
      const h = state.history[i];
      const a = h.spoilerSide === 'A' ? h.spoiler : h.dup;
      const b = h.spoilerSide === 'A' ? h.dup : h.spoiler;
      state.mapAtoB[a] = b;
    }

    state.over = false;
    state.winner = null;
    state.round = state.history.length + 1;
    btnUndo.disabled = state.history.length === 0;
    applyMatchColors();
    listPairs();
    setBadge();
    setStatus('Move undone. Pick again.', 'Try a different node, or switch sides.');
    renderAll();
  }

  function hookCanvas(canvas, side) {
    canvas.addEventListener('pointerdown', (ev) => {
      if (!state.drawModelA || !state.drawModelB) return;
      const model = side === 'A' ? state.drawModelA : state.drawModelB;
      const i = pickNodeFromCanvas(canvas, model, ev);
      if (i < 0) return;
      applyMove(side, i);
    });
  }

  function persistSettings() {
    const data = { n: state.n, p: state.p, rounds: state.rounds };
    try {
      localStorage.setItem('mt_5k2_3i9_settings', JSON.stringify(data));
    } catch {
      // ignore
    }
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem('mt_5k2_3i9_settings');
      if (!raw) return;
      const d = JSON.parse(raw);
      if (typeof d?.n === 'number') state.n = clamp(Math.round(d.n), 4, 14);
      if (typeof d?.p === 'number') state.p = clamp(d.p, 0, 1);
      if (typeof d?.rounds === 'number') state.rounds = clamp(Math.round(d.rounds), 1, 10);
    } catch {
      // ignore
    }
  }

  function applyControlsToState() {
    state.n = parseInt(elNodes.value, 10);
    state.p = parseInt(elDensity.value, 10) / 100;
    state.rounds = parseInt(elRounds.value, 10);
    syncOutputs();
    persistSettings();
    resetGame(false);
  }

  function updateDensityOutput() {
    const p = parseInt(elDensity.value, 10) / 100;
    outDensity.textContent = formatDensity(p);
  }

  function updateNodesOutput() {
    outNodes.textContent = elNodes.value;
  }

  function updateRoundsOutput() {
    outRounds.textContent = elRounds.value;
  }

  function init() {
    loadSettings();

    elNodes.value = String(state.n);
    elDensity.value = String(Math.round(state.p * 100));
    elRounds.value = String(state.rounds);
    syncOutputs();
    updateDensityOutput();

    state.degA = degrees(state.adjA);
    state.degB = degrees(state.adjB);

    btnNew.addEventListener('click', () => resetGame(false));
    btnReset.addEventListener('click', () => resetGame(true));
    btnUndo.addEventListener('click', () => undo());

    elNodes.addEventListener('input', updateNodesOutput);
    elDensity.addEventListener('input', updateDensityOutput);
    elRounds.addEventListener('input', updateRoundsOutput);

    elNodes.addEventListener('change', applyControlsToState);
    elDensity.addEventListener('change', applyControlsToState);
    elRounds.addEventListener('change', applyControlsToState);

    hookCanvas(canvasA, 'A');
    hookCanvas(canvasB, 'B');

    ro = new ResizeObserver(() => renderAll());
    ro.observe(canvasA);
    ro.observe(canvasB);

    resetGame(false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
