(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);

  const ui = {
    n: $('#n'),
    p: $('#p'),
    c: $('#c'),
    k: $('#k'),
    nOut: $('#nOut'),
    pOut: $('#pOut'),
    cOut: $('#cOut'),
    kOut: $('#kOut'),
    regen: $('#regen'),
    reset: $('#reset'),
    swap: $('#swap'),
    hint: $('#hint'),
    pill: $('#pill'),
    roundsLeft: $('#roundsLeft'),
    isoState: $('#isoState'),
    solverState: $('#solverState'),
    log: $('#log'),
    svg: $('#stage'),
    gLinks: $('#links'),
    gStructures: $('#structures'),
    gNodes: $('#nodes'),
    gLabels: $('#labels'),
  };

  const palette = [
    { name: 'sky', fill: '#88B7FF', ring: 'rgba(136,183,255,0.55)' },
    { name: 'violet', fill: '#B38CFF', ring: 'rgba(179,140,255,0.55)' },
    { name: 'mint', fill: '#7CFFB2', ring: 'rgba(124,255,178,0.55)' },
    { name: 'amber', fill: '#FFD37C', ring: 'rgba(255,211,124,0.55)' },
  ];

  const state = {
    n: 7,
    p: 0.35,
    colors: 3,
    k: 4,
    roundsRemaining: 4,
    sideNames: ['A', 'B'],
    graphs: null,
    mappingAtoB: [],
    mappingBtoA: [],
    history: [],
    lock: false,
    solver: {
      cache: new Map(),
      lastSummary: null,
      busy: false,
    },
  };

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6D2B79F5;
      let x = t;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randInt(rng, n) {
    return Math.floor(rng() * n);
  }

  function makeGraph(n, p, colors, rng) {
    const adj = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    for (let i = 0; i < n; i++) adj[i][i] = false;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const e = rng() < p;
        adj[i][j] = e;
        adj[j][i] = e;
      }
    }
    const col = Array.from({ length: n }, () => randInt(rng, colors));
    return { n, p, colors, adj, col };
  }

  function freshGame() {
    state.roundsRemaining = state.k;
    state.mappingAtoB = Array.from({ length: state.n }, () => -1);
    state.mappingBtoA = Array.from({ length: state.n }, () => -1);
    state.history = [];
    state.lock = false;
    state.solver.cache = new Map();
    state.solver.lastSummary = null;
    state.solver.busy = false;
    ui.log.textContent = '';
    setPill('Ready', 'neutral');
    updateStatus();
    render();
  }

  function setPill(text, kind) {
    ui.pill.textContent = text;
    const base = '1px solid rgba(255,255,255,0.16)';
    let bg = 'rgba(255,255,255,0.05)';
    let fg = 'rgba(255,255,255,0.88)';
    if (kind === 'good') {
      bg = 'rgba(124,255,178,0.10)';
      fg = 'rgba(200,255,225,0.95)';
    } else if (kind === 'warn') {
      bg = 'rgba(255,211,124,0.10)';
      fg = 'rgba(255,235,210,0.95)';
    } else if (kind === 'bad') {
      bg = 'rgba(255,124,155,0.10)';
      fg = 'rgba(255,220,232,0.95)';
    }
    ui.pill.style.border = base;
    ui.pill.style.background = bg;
    ui.pill.style.color = fg;
  }

  function updateOutputs() {
    ui.nOut.textContent = String(state.n);
    ui.pOut.textContent = state.p.toFixed(2);
    ui.cOut.textContent = String(state.colors);
    ui.kOut.textContent = String(state.k);
  }

  function updateStatus() {
    ui.roundsLeft.textContent = `Rounds left: ${state.roundsRemaining} of ${state.k}`;
    const ok = isPartialIsomorphism(state.graphs?.A, state.graphs?.B, state.mappingAtoB);
    if (!state.graphs) {
      ui.isoState.textContent = 'No structures yet';
    } else if (state.history.length === 0) {
      ui.isoState.textContent = 'No moves yet';
    } else {
      ui.isoState.textContent = ok ? 'Partial isomorphism holds' : 'Mismatch detected';
    }
  }

  function logLine(s) {
    state.history.push(s);
    ui.log.textContent = state.history.join('\n');
    ui.log.scrollTop = ui.log.scrollHeight;
  }

  function pickLabel(i) {
    const alpha = 'abcdefghijklmnopqrstuvwxyz';
    if (i < alpha.length) return alpha[i];
    return `x${i}`;
  }

  function layoutCircle(n, cx, cy, r) {
    const pos = [];
    const start = -Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const t = start + (i * 2 * Math.PI) / n;
      pos.push({ x: cx + r * Math.cos(t), y: cy + r * Math.sin(t) });
    }
    return pos;
  }

  function clearChildren(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function render() {
    if (!state.graphs) return;
    clearChildren(ui.gLinks);
    clearChildren(ui.gStructures);
    clearChildren(ui.gNodes);
    clearChildren(ui.gLabels);

    const { A, B } = state.graphs;
    const left = layoutCircle(state.n, 250, 290, 160);
    const right = layoutCircle(state.n, 750, 290, 160);

    const leftCard = svgEl('rect', {
      x: 40,
      y: 55,
      width: 420,
      height: 435,
      rx: 22,
      fill: 'url(#bgSheen)',
      stroke: 'rgba(255,255,255,0.10)',
    });
    const rightCard = svgEl('rect', {
      x: 540,
      y: 55,
      width: 420,
      height: 435,
      rx: 22,
      fill: 'url(#bgSheen)',
      stroke: 'rgba(255,255,255,0.10)',
    });
    ui.gStructures.appendChild(leftCard);
    ui.gStructures.appendChild(rightCard);

    const leftTitle = svgEl('text', {
      x: 68,
      y: 90,
      fill: 'rgba(255,255,255,0.82)',
      'font-size': 14,
      'font-weight': 700,
    });
    leftTitle.textContent = `${state.sideNames[0]} (left)`;
    const rightTitle = svgEl('text', {
      x: 568,
      y: 90,
      fill: 'rgba(255,255,255,0.82)',
      'font-size': 14,
      'font-weight': 700,
    });
    rightTitle.textContent = `${state.sideNames[1]} (right)`;
    ui.gLabels.appendChild(leftTitle);
    ui.gLabels.appendChild(rightTitle);

    const edgeStroke = 'rgba(255,255,255,0.14)';
    for (let i = 0; i < state.n; i++) {
      for (let j = i + 1; j < state.n; j++) {
        if (A.adj[i][j]) {
          ui.gLinks.appendChild(
            svgEl('line', {
              x1: left[i].x,
              y1: left[i].y,
              x2: left[j].x,
              y2: left[j].y,
              stroke: edgeStroke,
              'stroke-width': 1.5,
            })
          );
        }
        if (B.adj[i][j]) {
          ui.gLinks.appendChild(
            svgEl('line', {
              x1: right[i].x,
              y1: right[i].y,
              x2: right[j].x,
              y2: right[j].y,
              stroke: edgeStroke,
              'stroke-width': 1.5,
            })
          );
        }
      }
    }

    for (let a = 0; a < state.n; a++) {
      const b = state.mappingAtoB[a];
      if (b >= 0) {
        const p1 = left[a];
        const p2 = right[b];
        const dx = p2.x - p1.x;
        const c1 = { x: p1.x + dx * 0.35, y: p1.y };
        const c2 = { x: p2.x - dx * 0.35, y: p2.y };
        const d = `M ${p1.x} ${p1.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${p2.x} ${p2.y}`;
        ui.gLinks.appendChild(
          svgEl('path', {
            d,
            fill: 'none',
            stroke: 'rgba(136,183,255,0.40)',
            'stroke-width': 2,
            'stroke-dasharray': '6 6',
          })
        );
      }
    }

    function nodeStyle(colId, mapped, side) {
      const c = palette[colId % palette.length];
      const stroke = mapped ? c.ring : 'rgba(255,255,255,0.22)';
      const sw = mapped ? 3.25 : 2;
      const glow = mapped ? 'url(#softGlow)' : '';
      const opacity = side === 'left' ? 1.0 : 1.0;
      return { fill: c.fill, stroke, sw, glow, opacity };
    }

    function addNode(side, i, pt, colId, mapped) {
      const st = nodeStyle(colId, mapped, side);
      const hit = svgEl('circle', {
        cx: pt.x,
        cy: pt.y,
        r: 22,
        fill: 'transparent',
        stroke: 'transparent',
        'stroke-width': 10,
        'data-side': side,
        'data-i': i,
        cursor: 'pointer',
      });

      const circle = svgEl('circle', {
        cx: pt.x,
        cy: pt.y,
        r: 16,
        fill: st.fill,
        stroke: st.stroke,
        'stroke-width': st.sw,
        opacity: st.opacity,
      });
      if (st.glow) circle.setAttribute('filter', st.glow);

      const t = svgEl('text', {
        x: pt.x,
        y: pt.y + 4,
        'text-anchor': 'middle',
        fill: 'rgba(8,10,18,0.92)',
        'font-size': 12,
        'font-weight': 800,
      });
      t.textContent = pickLabel(i);

      ui.gNodes.appendChild(circle);
      ui.gNodes.appendChild(hit);
      ui.gLabels.appendChild(t);
    }

    for (let i = 0; i < state.n; i++) {
      addNode('left', i, left[i], A.col[i], state.mappingAtoB[i] >= 0);
      addNode('right', i, right[i], B.col[i], state.mappingBtoA[i] >= 0);
    }
  }

  function isPartialIsomorphism(A, B, mapAtoB) {
    if (!A || !B) return true;
    const n = A.n;
    for (let a = 0; a < n; a++) {
      const b = mapAtoB[a];
      if (b < 0) continue;
      if (A.col[a] !== B.col[b]) return false;
    }
    for (let i = 0; i < n; i++) {
      const bi = mapAtoB[i];
      if (bi < 0) continue;
      for (let j = i + 1; j < n; j++) {
        const bj = mapAtoB[j];
        if (bj < 0) continue;
        if (A.adj[i][j] !== B.adj[bi][bj]) return false;
      }
    }
    return true;
  }

  function keyFor(r, mapAtoB, mapBtoA) {
    return `${r}|${mapAtoB.join(',')}|${mapBtoA.join(',')}`;
  }

  function duplicatorWins(r, A, B, mapAtoB, mapBtoA) {
    if (!isPartialIsomorphism(A, B, mapAtoB)) return false;
    if (r === 0) return true;
    const key = keyFor(r, mapAtoB, mapBtoA);
    const hit = state.solver.cache.get(key);
    if (hit !== undefined) return hit;

    const n = A.n;

    const result = (() => {
      for (let side = 0; side < 2; side++) {
        for (let x = 0; x < n; x++) {
          if (!duplicatorCanAnswerMove(r, side, x, A, B, mapAtoB, mapBtoA)) return false;
        }
      }
      return true;
    })();

    state.solver.cache.set(key, result);
    return result;
  }

  function duplicatorCanAnswerMove(r, side, x, A, B, mapAtoB, mapBtoA) {
    const n = A.n;
    if (side === 0) {
      const a = x;
      const forced = mapAtoB[a];
      if (forced >= 0) {
        return duplicatorWins(r - 1, A, B, mapAtoB, mapBtoA);
      }
      for (let b = 0; b < n; b++) {
        if (mapBtoA[b] >= 0) continue;
        const m1 = mapAtoB.slice();
        const m2 = mapBtoA.slice();
        m1[a] = b;
        m2[b] = a;
        if (!isPartialIsomorphism(A, B, m1)) continue;
        if (duplicatorWins(r - 1, A, B, m1, m2)) return true;
      }
      return false;
    }
    const b = x;
    const forced = mapBtoA[b];
    if (forced >= 0) {
      return duplicatorWins(r - 1, A, B, mapAtoB, mapBtoA);
    }
    for (let a = 0; a < n; a++) {
      if (mapAtoB[a] >= 0) continue;
      const m1 = mapAtoB.slice();
      const m2 = mapBtoA.slice();
      m1[a] = b;
      m2[b] = a;
      if (!isPartialIsomorphism(A, B, m1)) continue;
      if (duplicatorWins(r - 1, A, B, m1, m2)) return true;
    }
    return false;
  }

  function bestResponseForMove(side, x) {
    const { A, B } = state.graphs;
    const r = state.roundsRemaining;
    const n = state.n;

    if (side === 0) {
      const a = x;
      const forced = state.mappingAtoB[a];
      if (forced >= 0) return { a, b: forced, forced: true };
      let fallback = null;
      for (let b = 0; b < n; b++) {
        if (state.mappingBtoA[b] >= 0) continue;
        if (!fallback) fallback = { a, b, forced: false };
        const m1 = state.mappingAtoB.slice();
        const m2 = state.mappingBtoA.slice();
        m1[a] = b;
        m2[b] = a;
        if (!isPartialIsomorphism(A, B, m1)) continue;
        if (duplicatorWins(r - 1, A, B, m1, m2)) return { a, b, forced: false };
      }
      return fallback;
    }

    const b = x;
    const forced = state.mappingBtoA[b];
    if (forced >= 0) return { a: forced, b, forced: true };
    let fallback = null;
    for (let a = 0; a < n; a++) {
      if (state.mappingAtoB[a] >= 0) continue;
      if (!fallback) fallback = { a, b, forced: false };
      const m1 = state.mappingAtoB.slice();
      const m2 = state.mappingBtoA.slice();
      m1[a] = b;
      m2[b] = a;
      if (!isPartialIsomorphism(A, B, m1)) continue;
      if (duplicatorWins(r - 1, A, B, m1, m2)) return { a, b, forced: false };
    }
    return fallback;
  }

  async function computeHint() {
    if (!state.graphs) return;
    if (state.solver.busy) return;
    state.solver.busy = true;
    ui.solverState.textContent = 'Solver: thinking';

    const start = performance.now();
    await new Promise((r) => setTimeout(r, 0));

    const { A, B } = state.graphs;
    const ok = duplicatorWins(state.roundsRemaining, A, B, state.mappingAtoB, state.mappingBtoA);
    const ms = Math.round(performance.now() - start);

    state.solver.lastSummary = { ok, ms, cache: state.solver.cache.size };
    ui.solverState.textContent = `Solver: ${ok ? 'Duplicator survives' : 'Spoiler can force a mismatch'} (${ms} ms)`;
    setPill(ok ? 'Still matched' : 'Crack found', ok ? 'good' : 'warn');
    state.solver.busy = false;
  }

  function applyPair(a, b) {
    state.mappingAtoB[a] = b;
    state.mappingBtoA[b] = a;
  }

  function handleSpoilerPick(side, i) {
    if (!state.graphs) return;
    if (state.lock) return;
    if (state.roundsRemaining <= 0) return;

    state.lock = true;

    const sideName = side === 0 ? state.sideNames[0] : state.sideNames[1];
    const label = pickLabel(i);
    logLine(`Round ${state.k - state.roundsRemaining + 1}: Spoiler picked ${sideName}.${label}`);

    const resp = bestResponseForMove(side, i);
    if (!resp) {
      setPill('Spoiler wins', 'good');
      logLine('Duplicator has no legal response.');
      state.roundsRemaining = 0;
      updateStatus();
      render();
      state.lock = false;
      return;
    }

    const { a, b, forced } = resp;
    if (state.mappingAtoB[a] >= 0 && state.mappingAtoB[a] !== b) {
      setPill('Spoiler wins', 'good');
      logLine('Duplicator broke equality. Game over.');
      state.roundsRemaining = 0;
    } else if (state.mappingBtoA[b] >= 0 && state.mappingBtoA[b] !== a) {
      setPill('Spoiler wins', 'good');
      logLine('Duplicator broke equality. Game over.');
      state.roundsRemaining = 0;
    } else {
      applyPair(a, b);
      const dupSideName = side === 0 ? state.sideNames[1] : state.sideNames[0];
      const dupLabel = pickLabel(side === 0 ? b : a);
      logLine(`          Duplicator replied ${dupSideName}.${dupLabel}${forced ? ' (forced)' : ''}`);
      state.roundsRemaining -= 1;
    }

    const ok = isPartialIsomorphism(state.graphs.A, state.graphs.B, state.mappingAtoB);
    if (!ok) {
      setPill('Mismatch', 'bad');
      logLine('Mismatch detected. Spoiler wins.');
      state.roundsRemaining = 0;
    } else if (state.roundsRemaining === 0) {
      setPill('Duplicator survives', 'good');
      logLine('No rounds left. Duplicator survives the chosen k.');
    } else {
      setPill('Your move', 'neutral');
    }

    updateStatus();
    render();
    state.lock = false;
  }

  function swapSides() {
    if (!state.graphs) return;
    const tmp = state.graphs.A;
    state.graphs.A = state.graphs.B;
    state.graphs.B = tmp;
    const tmpName = state.sideNames[0];
    state.sideNames[0] = state.sideNames[1];
    state.sideNames[1] = tmpName;
    freshGame();
  }

  function regenStructures() {
    const seed = (Math.random() * 2 ** 32) >>> 0;
    const rngA = mulberry32(seed ^ 0xA1B2C3D4);
    const rngB = mulberry32(seed ^ 0x4D3C2B1A);
    state.graphs = {
      A: makeGraph(state.n, state.p, state.colors, rngA),
      B: makeGraph(state.n, state.p, state.colors, rngB),
    };
    freshGame();
    computeHint();
  }

  function bindUI() {
    const sync = () => {
      state.n = Number(ui.n.value);
      state.p = Number(ui.p.value) / 100;
      state.colors = Number(ui.c.value);
      state.k = Number(ui.k.value);
      state.roundsRemaining = state.k;
      updateOutputs();
      regenStructures();
    };

    ui.n.addEventListener('input', () => {
      state.n = Number(ui.n.value);
      updateOutputs();
    });
    ui.p.addEventListener('input', () => {
      state.p = Number(ui.p.value) / 100;
      updateOutputs();
    });
    ui.c.addEventListener('input', () => {
      state.colors = Number(ui.c.value);
      updateOutputs();
    });
    ui.k.addEventListener('input', () => {
      state.k = Number(ui.k.value);
      updateOutputs();
    });

    ui.n.addEventListener('change', sync);
    ui.p.addEventListener('change', sync);
    ui.c.addEventListener('change', sync);
    ui.k.addEventListener('change', sync);

    ui.regen.addEventListener('click', () => regenStructures());
    ui.reset.addEventListener('click', () => freshGame());
    ui.swap.addEventListener('click', () => swapSides());
    ui.hint.addEventListener('click', () => computeHint());

    ui.svg.addEventListener('click', (ev) => {
      const t = ev.target;
      if (!(t instanceof Element)) return;
      const side = t.getAttribute('data-side');
      const iStr = t.getAttribute('data-i');
      if (!side || iStr == null) return;
      const i = Number(iStr);
      if (!Number.isFinite(i)) return;
      if (side === 'left') handleSpoilerPick(0, i);
      if (side === 'right') handleSpoilerPick(1, i);
    });
  }

  function init() {
    state.n = Number(ui.n.value);
    state.p = Number(ui.p.value) / 100;
    state.colors = Number(ui.c.value);
    state.k = Number(ui.k.value);
    state.roundsRemaining = state.k;
    updateOutputs();
    bindUI();
    regenStructures();
    setPill('Ready', 'neutral');
  }

  init();
})();
