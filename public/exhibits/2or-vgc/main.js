/* Pebble Game: a k-round Ehrenfeucht–Fraïssé game on undirected simple graphs.
   Visitor-facing text avoids em dashes by design. */

(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);

  const els = {
    statusLine: $('#statusLine'),
    statusSub: $('#statusSub'),
    pairing: $('#pairing'),
    leftType: $('#leftType'),
    rightType: $('#rightType'),
    nodeCount: $('#nodeCount'),
    nodeCountValue: $('#nodeCountValue'),
    densityRow: $('#densityRow'),
    density: $('#density'),
    densityValue: $('#densityValue'),
    rounds: $('#rounds'),
    roundsValue: $('#roundsValue'),
    youPlay: $('#youPlay'),
    aiLevel: $('#aiLevel'),
    newGame: $('#newGame'),
    resetPebbles: $('#resetPebbles'),
    hint: $('#hint'),
    leftCanvas: $('#leftCanvas'),
    rightCanvas: $('#rightCanvas'),
    leftOverlay: $('#leftOverlay'),
    rightOverlay: $('#rightOverlay'),
    leftMeta: $('#leftMeta'),
    rightMeta: $('#rightMeta'),
  };

  const PALETTE = [
    '#8be9fd',
    '#ffb86c',
    '#50fa7b',
    '#bd93f9',
    '#ff79c6',
    '#f1fa8c',
    '#a4ffff',
    '#9aedfe',
  ];

  const DEFAULTS = {
    leftType: 'random',
    rightType: 'cycle',
    nodeCount: 8,
    density: 28,
    rounds: 5,
    youPlay: 'spoiler',
    aiLevel: 'optimal',
  };

  function clamp(n, a, b) {
    return Math.max(a, Math.min(b, n));
  }

  function seededRng(seed) {
    // xorshift32
    let x = seed >>> 0;
    return () => {
      x ^= x << 13; x >>>= 0;
      x ^= x >>> 17; x >>>= 0;
      x ^= x << 5; x >>>= 0;
      return (x >>> 0) / 0x100000000;
    };
  }

  function nowSeed() {
    const t = Date.now() >>> 0;
    const r = (Math.random() * 0xffffffff) >>> 0;
    return (t ^ (r + 0x9e3779b9)) >>> 0;
  }

  function emptyGraph(n) {
    const a = Array.from({ length: n }, () => Array(n).fill(false));
    return a;
  }

  function addEdge(adj, i, j) {
    if (i === j) return;
    adj[i][j] = true;
    adj[j][i] = true;
  }

  function graphStats(adj) {
    const n = adj.length;
    let m = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) if (adj[i][j]) m++;
    }
    const dens = n <= 1 ? 0 : (2 * m) / (n * (n - 1));
    return { n, m, dens };
  }

  function makeGraph(type, n, densityPct, rng) {
    const adj = emptyGraph(n);
    const t = String(type);

    if (t === 'path') {
      for (let i = 0; i < n - 1; i++) addEdge(adj, i, i + 1);
      return adj;
    }
    if (t === 'cycle') {
      for (let i = 0; i < n; i++) addEdge(adj, i, (i + 1) % n);
      return adj;
    }
    if (t === 'complete') {
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) addEdge(adj, i, j);
      return adj;
    }
    if (t === 'star') {
      for (let i = 1; i < n; i++) addEdge(adj, 0, i);
      return adj;
    }
    if (t === 'bipartite') {
      const left = Math.max(1, Math.floor(n / 2));
      const right = n - left;
      const p = clamp(densityPct / 100, 0, 1);
      for (let i = 0; i < left; i++) {
        for (let j = 0; j < right; j++) {
          if (rng() < p) addEdge(adj, i, left + j);
        }
      }
      return adj;
    }
    // random (Erdos–Renyi)
    const p = clamp(densityPct / 100, 0, 1);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rng() < p) addEdge(adj, i, j);
      }
    }
    return adj;
  }

  function layoutCircle(n, rect, pad = 34) {
    const w = rect.width;
    const h = rect.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.max(40, Math.min(w, h) / 2 - pad);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n - Math.PI / 2;
      pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
    return pts;
  }

  function devicePixelRatioSafe() {
    return clamp(window.devicePixelRatio || 1, 1, 2.5);
  }

  function fitCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = devicePixelRatioSafe();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return { rect, dpr, w, h };
  }

  function drawGraph(ctx, adj, pts, opts) {
    const n = adj.length;
    const { w, h } = opts;
    ctx.clearRect(0, 0, w, h);

    // background wash
    ctx.fillStyle = 'rgba(0,0,0,.08)';
    ctx.fillRect(0, 0, w, h);

    // edges
    ctx.lineWidth = 1.2 * opts.dpr;
    ctx.strokeStyle = 'rgba(255,255,255,.16)';
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!adj[i][j]) continue;
        const a = pts[i], b = pts[j];
        ctx.beginPath();
        ctx.moveTo(a.x * opts.dpr, a.y * opts.dpr);
        ctx.lineTo(b.x * opts.dpr, b.y * opts.dpr);
        ctx.stroke();
      }
    }

    // nodes
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const peb = opts.pebbles[i];
      const isHover = opts.hoverIndex === i;
      const isSelectable = opts.selectable;
      const baseR = 11;
      const r = (baseR + (isHover ? 2 : 0)) * opts.dpr;
      const x = p.x * opts.dpr;
      const y = p.y * opts.dpr;

      // glow
      if (peb != null) {
        ctx.beginPath();
        ctx.fillStyle = withAlpha(peb.color, 0.18);
        ctx.arc(x, y, r + 9 * opts.dpr, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.beginPath();
      ctx.fillStyle = peb != null ? withAlpha(peb.color, 0.88) : 'rgba(255,255,255,.20)';
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = (isSelectable ? 2.0 : 1.2) * opts.dpr;
      ctx.strokeStyle = isSelectable ? 'rgba(139,233,253,.55)' : 'rgba(255,255,255,.18)';
      ctx.stroke();

      // label
      ctx.font = `${11 * opts.dpr}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0,0,0,.75)';
      ctx.fillText(String(i + 1), x, y + 0.5 * opts.dpr);

      if (peb != null) {
        ctx.font = `${10 * opts.dpr}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
        ctx.fillStyle = 'rgba(255,255,255,.88)';
        ctx.fillText(String(peb.round), x, y - 18 * opts.dpr);
      }
    }
  }

  function withAlpha(hex, alpha) {
    const h = String(hex).trim();
    if (!h.startsWith('#') || (h.length !== 7 && h.length !== 4)) return `rgba(255,255,255,${alpha})`;
    const rgb = h.length === 7
      ? [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
      : [parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16), parseInt(h[3] + h[3], 16)];
    return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
  }

  function hitTest(pts, x, y) {
    const r = 16;
    let best = -1;
    let bestD = 1e9;
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < r * r && d2 < bestD) {
        bestD = d2;
        best = i;
      }
    }
    return best;
  }

  function formatPct(x) {
    return `${Math.round(x * 100)}%`;
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem('mt-pebble-game-v1');
      if (!raw) return { ...DEFAULTS };
      const v = JSON.parse(raw);
      return { ...DEFAULTS, ...v };
    } catch {
      return { ...DEFAULTS };
    }
  }

  function saveSettings(s) {
    try {
      localStorage.setItem('mt-pebble-game-v1', JSON.stringify(s));
    } catch {}
  }

  function makeOverlayBadge(html) {
    const div = document.createElement('div');
    div.className = 'badge';
    div.innerHTML = html;
    return div;
  }

  function setOverlay(el, html) {
    el.innerHTML = '';
    if (!html) return;
    el.appendChild(makeOverlayBadge(html));
  }

  function mapKey(mapLtoR) {
    return mapLtoR.join('.');
  }

  function countMapped(mapLtoR) {
    let c = 0;
    for (let i = 0; i < mapLtoR.length; i++) if (mapLtoR[i] !== -1) c++;
    return c;
  }

  function listPairs(mapLtoR) {
    const pairs = [];
    for (let i = 0; i < mapLtoR.length; i++) {
      if (mapLtoR[i] !== -1) pairs.push([i, mapLtoR[i]]);
    }
    pairs.sort((a, b) => a[0] - b[0]);
    return pairs;
  }

  function pairingText(mapLtoR) {
    const pairs = listPairs(mapLtoR);
    if (!pairs.length) return '(no pebbles yet)';
    return pairs.map(([l, r], idx) => {
      const k = idx + 1;
      return `#${k}: L${l + 1}  <->  R${r + 1}`;
    }).join('\n');
  }

  function consistentMove(graphL, graphR, mapLtoR, mapRtoL, newL, newR) {
    // equality and partial bijection
    if (mapLtoR[newL] !== -1 && mapLtoR[newL] !== newR) return false;
    if (mapRtoL[newR] !== -1 && mapRtoL[newR] !== newL) return false;

    // check adjacency preservation against all existing pebbled pairs
    for (let u = 0; u < mapLtoR.length; u++) {
      const ru = mapLtoR[u];
      if (ru === -1) continue;
      const leftEdge = graphL[newL][u];
      const rightEdge = graphR[newR][ru];
      if (leftEdge !== rightEdge) return false;
    }
    return true;
  }

  function applyMove(mapLtoR, mapRtoL, l, r) {
    const nextL = mapLtoR.slice();
    const nextR = mapRtoL.slice();
    nextL[l] = r;
    nextR[r] = l;
    return [nextL, nextR];
  }

  function computePebblesFromMap(mapLtoR, roundsTotal) {
    // create stable pebble colors by order of first appearance
    const n = mapLtoR.length;
    const leftPeb = Array(n).fill(null);
    const rightPeb = Array(n).fill(null);
    const pairs = listPairs(mapLtoR);
    for (let i = 0; i < pairs.length; i++) {
      const [l, r] = pairs[i];
      const round = i + 1;
      const color = PALETTE[(round - 1) % PALETTE.length];
      const pb = { round, color };
      leftPeb[l] = pb;
      rightPeb[r] = pb;
    }
    return { leftPeb, rightPeb, placed: pairs.length, roundsTotal };
  }

  function degSeq(adj) {
    return adj.map((row) => row.reduce((acc, v) => acc + (v ? 1 : 0), 0)).sort((a, b) => a - b);
  }

  function multisetKey(arr) {
    return arr.join(',');
  }

  function candidateRepliesByDegree(graphL, graphR, mapLtoR, mapRtoL, newL) {
    const n = graphR.length;
    const degL = graphL[newL].reduce((a, v) => a + (v ? 1 : 0), 0);
    const options = [];
    for (let r = 0; r < n; r++) {
      if (mapRtoL[r] !== -1 && mapRtoL[r] !== newL) continue;
      const degR = graphR[r].reduce((a, v) => a + (v ? 1 : 0), 0);
      const score = Math.abs(degR - degL);
      options.push({ r, score });
    }
    options.sort((a, b) => a.score - b.score);
    return options.map((o) => o.r);
  }

  function solver(graphL, graphR, roundsLeft, mapLtoR, mapRtoL, opts, memo) {
    // returns boolean: Duplicator can force win with roundsLeft remaining (Spoiler to move)
    if (roundsLeft <= 0) return true;
    const key = `${roundsLeft}|${mapKey(mapLtoR)}`;
    if (memo.has(key)) return memo.get(key);

    const nL = graphL.length;
    const nR = graphR.length;
    const maxSpoilerMoves = nL + nR;

    // Small pruning: if degree multiset differs and no pebbles yet, Spoiler can win in 1 round sometimes,
    // but we still run full check. This just speeds up in obvious cases.
    if (countMapped(mapLtoR) === 0 && roundsLeft === 1) {
      if (multisetKey(degSeq(graphL)) !== multisetKey(degSeq(graphR))) {
        memo.set(key, false);
        return false;
      }
    }

    // For Duplicator to force win: for every Spoiler move, there exists a reply that keeps winning.
    for (let s = 0; s < maxSpoilerMoves; s++) {
      const spoilerSide = s < nL ? 'L' : 'R';
      const spoilerNode = s < nL ? s : (s - nL);

      let defended = false;
      if (spoilerSide === 'L') {
        const order = opts.replyOrder === 'degree'
          ? candidateRepliesByDegree(graphL, graphR, mapLtoR, mapRtoL, spoilerNode)
          : [...Array(nR).keys()];
        for (let i = 0; i < order.length; i++) {
          const r = order[i];
          if (!consistentMove(graphL, graphR, mapLtoR, mapRtoL, spoilerNode, r)) continue;
          const [nextL, nextR] = applyMove(mapLtoR, mapRtoL, spoilerNode, r);
          if (solver(graphL, graphR, roundsLeft - 1, nextL, nextR, opts, memo)) {
            defended = true;
            break;
          }
        }
      } else {
        // Spoiler picked on Right, so Duplicator answers on Left: we add (l, spoilerNode)
        const order = opts.replyOrder === 'degree'
          ? candidateRepliesByDegree(graphR, graphL, mapRtoL, mapLtoR, spoilerNode) // degrees reversed
          : [...Array(nL).keys()];
        for (let i = 0; i < order.length; i++) {
          const l = order[i];
          if (!consistentMove(graphL, graphR, mapLtoR, mapRtoL, l, spoilerNode)) continue;
          const [nextL, nextR] = applyMove(mapLtoR, mapRtoL, l, spoilerNode);
          if (solver(graphL, graphR, roundsLeft - 1, nextL, nextR, opts, memo)) {
            defended = true;
            break;
          }
        }
      }

      if (!defended) {
        memo.set(key, false);
        return false;
      }
    }

    memo.set(key, true);
    return true;
  }

  function bestDuplicatorReply(graphL, graphR, roundsLeft, mapLtoR, mapRtoL, spoilerSide, spoilerNode, mode) {
    const nL = graphL.length;
    const nR = graphR.length;
    const memo = new Map();
    const opts = { replyOrder: mode === 'greedy' ? 'degree' : 'degree' };

    if (spoilerSide === 'L') {
      const order = candidateRepliesByDegree(graphL, graphR, mapLtoR, mapRtoL, spoilerNode);
      let best = -1;
      let bestScore = -1;
      for (const r of order) {
        if (!consistentMove(graphL, graphR, mapLtoR, mapRtoL, spoilerNode, r)) continue;
        if (mode === 'greedy') return r;
        const [nextL, nextR] = applyMove(mapLtoR, mapRtoL, spoilerNode, r);
        const ok = solver(graphL, graphR, roundsLeft - 1, nextL, nextR, opts, memo);
        if (ok) return r;
        // fallback score: count how many Spoiler moves are defended next (cheap heuristic)
        const score = heuristicDefendedCount(graphL, graphR, roundsLeft - 1, nextL, nextR);
        if (score > bestScore) {
          bestScore = score;
          best = r;
        }
      }
      return best;
    } else {
      const order = candidateRepliesByDegree(graphR, graphL, mapRtoL, mapLtoR, spoilerNode);
      let best = -1;
      let bestScore = -1;
      for (const l of order) {
        if (!consistentMove(graphL, graphR, mapLtoR, mapRtoL, l, spoilerNode)) continue;
        if (mode === 'greedy') return l;
        const [nextL, nextR] = applyMove(mapLtoR, mapRtoL, l, spoilerNode);
        const ok = solver(graphL, graphR, roundsLeft - 1, nextL, nextR, opts, memo);
        if (ok) return l;
        const score = heuristicDefendedCount(graphL, graphR, roundsLeft - 1, nextL, nextR);
        if (score > bestScore) {
          bestScore = score;
          best = l;
        }
      }
      return best;
    }
  }

  function heuristicDefendedCount(graphL, graphR, roundsLeft, mapLtoR, mapRtoL) {
    if (roundsLeft <= 0) return 999;
    const nL = graphL.length;
    const nR = graphR.length;
    let defended = 0;
    for (let l = 0; l < nL; l++) {
      let ok = false;
      const order = candidateRepliesByDegree(graphL, graphR, mapLtoR, mapRtoL, l);
      for (const r of order.slice(0, 6)) {
        if (!consistentMove(graphL, graphR, mapLtoR, mapRtoL, l, r)) continue;
        ok = true;
        break;
      }
      if (ok) defended++;
    }
    for (let r = 0; r < nR; r++) {
      let ok = false;
      const order = candidateRepliesByDegree(graphR, graphL, mapRtoL, mapLtoR, r);
      for (const l of order.slice(0, 6)) {
        if (!consistentMove(graphL, graphR, mapLtoR, mapRtoL, l, r)) continue;
        ok = true;
        break;
      }
      if (ok) defended++;
    }
    return defended;
  }

  function chooseSpoilerMove(graphL, graphR, roundsLeft, mapLtoR, mapRtoL, mode) {
    const nL = graphL.length;
    const nR = graphR.length;
    const memo = new Map();
    const opts = { replyOrder: 'degree' };
    const candidates = [];

    // Try all moves, pick one that breaks Duplicator if possible (only in optimal mode).
    // Otherwise pick a move that reduces Duplicator's defended count after best reply.
    for (let side = 0; side < 2; side++) {
      const isLeft = side === 0;
      const n = isLeft ? nL : nR;
      for (let node = 0; node < n; node++) {
        if (isLeft && mapLtoR[node] !== -1) continue;
        if (!isLeft && mapRtoL[node] !== -1) continue;
        if (mode === 'greedy') {
          candidates.push({ side: isLeft ? 'L' : 'R', node, score: 0, winning: false });
          continue;
        }
        // Determine if Spoiler has a winning move here by checking if there exists a move with no winning reply.
        let hasWinningReply = false;
        if (isLeft) {
          const order = candidateRepliesByDegree(graphL, graphR, mapLtoR, mapRtoL, node);
          for (const r of order) {
            if (!consistentMove(graphL, graphR, mapLtoR, mapRtoL, node, r)) continue;
            const [nextL, nextR] = applyMove(mapLtoR, mapRtoL, node, r);
            if (solver(graphL, graphR, roundsLeft - 1, nextL, nextR, opts, memo)) {
              hasWinningReply = true;
              break;
            }
          }
        } else {
          const order = candidateRepliesByDegree(graphR, graphL, mapRtoL, mapLtoR, node);
          for (const l of order) {
            if (!consistentMove(graphL, graphR, mapLtoR, mapRtoL, l, node)) continue;
            const [nextL, nextR] = applyMove(mapLtoR, mapRtoL, l, node);
            if (solver(graphL, graphR, roundsLeft - 1, nextL, nextR, opts, memo)) {
              hasWinningReply = true;
              break;
            }
          }
        }
        candidates.push({ side: isLeft ? 'L' : 'R', node, score: 0, winning: !hasWinningReply });
      }
    }

    const winMoves = candidates.filter((c) => c.winning);
    if (winMoves.length) return winMoves[Math.floor(Math.random() * winMoves.length)];

    // heuristic: pick a move with the lowest defended count after a greedy best reply
    let best = null;
    for (const c of candidates) {
      const reply = bestDuplicatorReply(graphL, graphR, roundsLeft, mapLtoR, mapRtoL, c.side, c.node, 'greedy');
      if (reply === -1) continue;
      let nextL, nextR;
      if (c.side === 'L') [nextL, nextR] = applyMove(mapLtoR, mapRtoL, c.node, reply);
      else [nextL, nextR] = applyMove(mapLtoR, mapRtoL, reply, c.node);
      const score = heuristicDefendedCount(graphL, graphR, roundsLeft - 1, nextL, nextR);
      if (!best || score < best.score) best = { ...c, score };
    }
    return best || { side: 'L', node: 0 };
  }

  function describeGraph(type, adj, densityPct) {
    const st = graphStats(adj);
    const nice = {
      random: 'Random',
      path: 'Path',
      cycle: 'Cycle',
      complete: 'Complete',
      bipartite: 'Bipartite',
      star: 'Star',
    }[type] || String(type);
    const densTxt = type === 'random' || type === 'bipartite'
      ? `p≈${Math.round(densityPct)}%`
      : `dens=${formatPct(st.dens)}`;
    return `${nice}, n=${st.n}, m=${st.m}, ${densTxt}`;
  }

  function estimateMode(n, k, aiLevel) {
    if (aiLevel !== 'optimal') return 'greedy';
    if (n <= 9 && k <= 6) return 'optimal';
    return 'greedy';
  }

  const state = {
    settings: loadSettings(),
    seed: nowSeed(),
    rng: null,
    left: { adj: null, pts: [], hover: -1 },
    right: { adj: null, pts: [], hover: -1 },
    round: 1,
    roundsTotal: 5,
    mapLtoR: [],
    mapRtoL: [],
    phase: 'idle', // idle | spoilerPick | duplicatorPick | done
    toPick: 'L', // which side is currently clickable for the human
    youPlay: 'spoiler',
    aiLevel: 'optimal',
    densityPct: 28,
    activeSpoilerMove: null, // {side,node}
    lastHint: null,
  };

  function setStatus(line, sub = '') {
    els.statusLine.textContent = line;
    els.statusSub.textContent = sub;
  }

  function setPairingUI() {
    els.pairing.textContent = pairingText(state.mapLtoR);
  }

  function overlayForSide(side) {
    const youAre = state.youPlay;
    const other = youAre === 'spoiler' ? 'Duplicator' : 'Spoiler';

    if (state.phase === 'done') {
      return `<strong>Game over.</strong> Press New game to try again.`;
    }
    if (state.phase === 'idle') {
      return `<strong>Ready.</strong> Press New game.`;
    }
    if (state.phase === 'spoilerPick') {
      if (youAre === 'spoiler') {
        if (allowSpoilerPickOnEitherSide()) {
          return `<strong>Your turn.</strong> You are Spoiler. Pick an unpebbled node on either side.`;
        }
        const clickable = state.toPick === side;
        if (!clickable) return `<strong>Waiting.</strong> Pick on the other side.`;
        return `<strong>Your turn.</strong> You are Spoiler. Pick an unpebbled node.`;
      } else {
        // computer is Spoiler, human is Duplicator
        return `<strong>${other} is thinking.</strong>`;
      }
    }
    if (state.phase === 'duplicatorPick') {
      if (youAre === 'duplicator') {
        const clickable = state.toPick === side;
        if (!clickable) return `<strong>Waiting.</strong> Answer on the other side.`;
        return `<strong>Your turn.</strong> You are Duplicator. Answer with a node.`;
      } else {
        return `<strong>Duplicator is answering.</strong>`;
      }
    }
    return '';
  }

  function updateOverlays() {
    setOverlay(els.leftOverlay, overlayForSide('L'));
    setOverlay(els.rightOverlay, overlayForSide('R'));
  }

  function updateControlValues() {
    els.nodeCountValue.textContent = String(state.settings.nodeCount);
    els.densityValue.textContent = `${state.settings.density}%`;
    els.roundsValue.textContent = String(state.settings.rounds);
    const showDensity = state.settings.leftType === 'random' || state.settings.leftType === 'bipartite' ||
                        state.settings.rightType === 'random' || state.settings.rightType === 'bipartite';
    els.densityRow.style.display = showDensity ? '' : 'none';
  }

  function resizeAndLayout() {
    const lfit = fitCanvas(els.leftCanvas);
    const rfit = fitCanvas(els.rightCanvas);
    state.left.pts = layoutCircle(state.left.adj.length, lfit.rect, 36);
    state.right.pts = layoutCircle(state.right.adj.length, rfit.rect, 36);
    redraw();
  }

  function redraw() {
    if (!state.left.adj || !state.right.adj) return;
    const lfit = fitCanvas(els.leftCanvas);
    const rfit = fitCanvas(els.rightCanvas);

    const pb = computePebblesFromMap(state.mapLtoR, state.roundsTotal);
    const bothSelectable = allowSpoilerPickOnEitherSide() && state.phase === 'spoilerPick';
    const leftOpts = {
      dpr: lfit.dpr,
      w: lfit.w,
      h: lfit.h,
      pebbles: pb.leftPeb,
      hoverIndex: state.left.hover,
      selectable: (state.phase === 'spoilerPick' || state.phase === 'duplicatorPick') && (bothSelectable || state.toPick === 'L'),
    };
    const rightOpts = {
      dpr: rfit.dpr,
      w: rfit.w,
      h: rfit.h,
      pebbles: pb.rightPeb,
      hoverIndex: state.right.hover,
      selectable: (state.phase === 'spoilerPick' || state.phase === 'duplicatorPick') && (bothSelectable || state.toPick === 'R'),
    };

    const lctx = els.leftCanvas.getContext('2d');
    const rctx = els.rightCanvas.getContext('2d');
    drawGraph(lctx, state.left.adj, state.left.pts, leftOpts);
    drawGraph(rctx, state.right.adj, state.right.pts, rightOpts);

    updateOverlays();
    setPairingUI();
  }

  function setMeta() {
    els.leftMeta.textContent = describeGraph(state.settings.leftType, state.left.adj, state.settings.density);
    els.rightMeta.textContent = describeGraph(state.settings.rightType, state.right.adj, state.settings.density);
  }

  function resetPebbles() {
    const n = state.settings.nodeCount;
    state.mapLtoR = Array(n).fill(-1);
    state.mapRtoL = Array(n).fill(-1);
    state.round = 1;
    state.lastHint = null;
  }

  function newGame() {
    state.seed = nowSeed();
    state.rng = seededRng(state.seed);

    const n = state.settings.nodeCount;
    state.roundsTotal = state.settings.rounds;
    state.youPlay = state.settings.youPlay;
    state.aiLevel = state.settings.aiLevel;

    const leftAdj = makeGraph(state.settings.leftType, n, state.settings.density, state.rng);
    const rightAdj = makeGraph(state.settings.rightType, n, state.settings.density, state.rng);
    state.left.adj = leftAdj;
    state.right.adj = rightAdj;

    resetPebbles();
    state.phase = 'spoilerPick';
    state.toPick = state.youPlay === 'spoiler' ? 'L' : 'L'; // if human is Duplicator, Spoiler will be computer
    state.activeSpoilerMove = null;

    setMeta();
    resizeAndLayout();
    tick();
  }

  function roundLeft() {
    return state.roundsTotal - (countMapped(state.mapLtoR));
  }

  function declareWinner(who) {
    state.phase = 'done';
    const msg = who === 'duplicator' ? 'Duplicator wins.' : 'Spoiler wins.';
    setStatus(msg, 'Reset pebbles, or start a new game.');
    redraw();
  }

  function finishIfComplete() {
    if (countMapped(state.mapLtoR) >= state.roundsTotal) {
      declareWinner('duplicator');
      return true;
    }
    return false;
  }

  function failDuplicator(reason) {
    state.phase = 'done';
    setStatus('Spoiler wins.', reason);
    redraw();
  }

  function humanPick(side, node) {
    if (state.phase !== 'spoilerPick' && state.phase !== 'duplicatorPick') return;
    if (side !== state.toPick) return;
    const roundsLeft = roundLeft();
    if (roundsLeft <= 0) return;

    if (state.phase === 'spoilerPick') {
      // human is Spoiler
      if (side === 'L' && state.mapLtoR[node] !== -1) {
        setStatus(`Round ${countMapped(state.mapLtoR) + 1} of ${state.roundsTotal}`, 'Pick an unpebbled node.');
        return;
      }
      if (side === 'R' && state.mapRtoL[node] !== -1) {
        setStatus(`Round ${countMapped(state.mapLtoR) + 1} of ${state.roundsTotal}`, 'Pick an unpebbled node.');
        return;
      }
      state.activeSpoilerMove = { side, node };
      state.phase = 'duplicatorPick';
      state.toPick = side === 'L' ? 'R' : 'L';
      setStatus(`Round ${countMapped(state.mapLtoR) + 1} of ${state.roundsTotal}`, 'Duplicator to answer.');
      redraw();
      tick();
      return;
    }

    if (state.phase === 'duplicatorPick') {
      // human is Duplicator
      const sm = state.activeSpoilerMove;
      if (!sm) return;

      const graphL = state.left.adj;
      const graphR = state.right.adj;

      let l, r;
      if (sm.side === 'L') {
        l = sm.node;
        r = node;
      } else {
        l = node;
        r = sm.node;
      }

      if (!consistentMove(graphL, graphR, state.mapLtoR, state.mapRtoL, l, r)) {
        failDuplicator('The pairing stopped matching adjacency.');
        return;
      }
      const [nextL, nextR] = applyMove(state.mapLtoR, state.mapRtoL, l, r);
      state.mapLtoR = nextL;
      state.mapRtoL = nextR;
      state.lastHint = null;

      if (finishIfComplete()) return;

      state.phase = 'spoilerPick';
      state.toPick = 'L';
      state.activeSpoilerMove = null;
      setStatus(`Round ${countMapped(state.mapLtoR) + 1} of ${state.roundsTotal}`, 'Spoiler to pick.');
      redraw();
      tick();
    }
  }

  function tick() {
    if (state.phase === 'done' || state.phase === 'idle') return;
    const roundsLeft = roundLeft();
    if (roundsLeft <= 0) return;

    const mode = estimateMode(state.settings.nodeCount, state.settings.rounds, state.aiLevel);
    const youAre = state.youPlay;

    if (state.phase === 'spoilerPick' && youAre === 'duplicator') {
      // computer Spoiler moves now
      setStatus(`Round ${countMapped(state.mapLtoR) + 1} of ${state.roundsTotal}`, 'Spoiler is picking.');
      const move = chooseSpoilerMove(state.left.adj, state.right.adj, roundsLeft, state.mapLtoR, state.mapRtoL, mode);
      state.activeSpoilerMove = { side: move.side, node: move.node };
      state.phase = 'duplicatorPick';
      state.toPick = move.side === 'L' ? 'R' : 'L';
      redraw();
      setStatus(`Round ${countMapped(state.mapLtoR) + 1} of ${state.roundsTotal}`, `Spoiler picked on ${move.side === 'L' ? 'Left' : 'Right'}. Your answer.`);
      return;
    }

    if (state.phase === 'duplicatorPick' && youAre === 'spoiler') {
      // computer Duplicator answers now
      const sm = state.activeSpoilerMove;
      if (!sm) return;

      const reply = bestDuplicatorReply(
        state.left.adj,
        state.right.adj,
        roundsLeft,
        state.mapLtoR,
        state.mapRtoL,
        sm.side,
        sm.node,
        mode
      );

      if (reply === -1) {
        failDuplicator('No legal reply kept adjacency matching.');
        return;
      }

      let l, r;
      if (sm.side === 'L') {
        l = sm.node;
        r = reply;
      } else {
        l = reply;
        r = sm.node;
      }

      if (!consistentMove(state.left.adj, state.right.adj, state.mapLtoR, state.mapRtoL, l, r)) {
        failDuplicator('No legal reply kept adjacency matching.');
        return;
      }
      const [nextL, nextR] = applyMove(state.mapLtoR, state.mapRtoL, l, r);
      state.mapLtoR = nextL;
      state.mapRtoL = nextR;
      state.lastHint = null;

      if (finishIfComplete()) return;

      state.phase = 'spoilerPick';
      state.toPick = 'L';
      state.activeSpoilerMove = null;
      setStatus(`Round ${countMapped(state.mapLtoR) + 1} of ${state.roundsTotal}`, 'Your pick as Spoiler.');
      redraw();
      return;
    }

    if (state.phase === 'spoilerPick' && youAre === 'spoiler') {
      setStatus(`Round ${countMapped(state.mapLtoR) + 1} of ${state.roundsTotal}`, 'Pick an unpebbled node on either side.');
      redraw();
      return;
    }

    if (state.phase === 'duplicatorPick' && youAre === 'duplicator') {
      setStatus(`Round ${countMapped(state.mapLtoR) + 1} of ${state.roundsTotal}`, 'Answer on the other side.');
      redraw();
      return;
    }
  }

  function allowSpoilerPickOnEitherSide() {
    // When human is Spoiler, we let them click either canvas at spoilerPick time.
    return state.youPlay === 'spoiler' && state.phase === 'spoilerPick';
  }

  function canvasClick(side, ev) {
    if (state.phase !== 'spoilerPick' && state.phase !== 'duplicatorPick') return;
    const rect = (side === 'L' ? els.leftCanvas : els.rightCanvas).getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const pts = side === 'L' ? state.left.pts : state.right.pts;
    const idx = hitTest(pts, x, y);
    if (idx === -1) return;

    if (allowSpoilerPickOnEitherSide()) {
      // bypass side gating for Spoiler
      state.toPick = side;
      humanPick(side, idx);
      return;
    }

    if (side !== state.toPick) return;
    humanPick(side, idx);
  }

  function canvasMove(side, ev) {
    const rect = (side === 'L' ? els.leftCanvas : els.rightCanvas).getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const pts = side === 'L' ? state.left.pts : state.right.pts;
    const idx = hitTest(pts, x, y);
    if (side === 'L') state.left.hover = idx;
    else state.right.hover = idx;
    redraw();
  }

  function clearHover(side) {
    if (side === 'L') state.left.hover = -1;
    else state.right.hover = -1;
    redraw();
  }

  function applySettingsToControls() {
    els.leftType.value = state.settings.leftType;
    els.rightType.value = state.settings.rightType;
    els.nodeCount.value = String(state.settings.nodeCount);
    els.density.value = String(state.settings.density);
    els.rounds.value = String(state.settings.rounds);
    els.youPlay.value = state.settings.youPlay;
    els.aiLevel.value = state.settings.aiLevel;
    updateControlValues();
  }

  function readControlsIntoSettings() {
    state.settings.leftType = els.leftType.value;
    state.settings.rightType = els.rightType.value;
    state.settings.nodeCount = clamp(parseInt(els.nodeCount.value, 10) || DEFAULTS.nodeCount, 4, 12);
    state.settings.density = clamp(parseInt(els.density.value, 10) || DEFAULTS.density, 0, 100);
    state.settings.rounds = clamp(parseInt(els.rounds.value, 10) || DEFAULTS.rounds, 1, 8);
    state.settings.youPlay = els.youPlay.value;
    state.settings.aiLevel = els.aiLevel.value;
    saveSettings(state.settings);
    updateControlValues();
  }

  function doHint() {
    if (state.phase !== 'duplicatorPick') {
      setStatus('Hint is available when Duplicator must answer.', '');
      return;
    }
    const sm = state.activeSpoilerMove;
    if (!sm) return;
    const roundsLeft = roundLeft();
    const mode = estimateMode(state.settings.nodeCount, state.settings.rounds, state.aiLevel);
    const reply = bestDuplicatorReply(
      state.left.adj,
      state.right.adj,
      roundsLeft,
      state.mapLtoR,
      state.mapRtoL,
      sm.side,
      sm.node,
      mode === 'optimal' ? 'optimal' : 'greedy'
    );
    if (reply === -1) {
      setStatus('No hint.', 'Duplicator has no legal reply that preserves adjacency.');
      return;
    }
    state.lastHint = { reply };
    const sideTxt = sm.side === 'L' ? 'Right' : 'Left';
    setStatus('Hint', `Try node ${reply + 1} on the ${sideTxt}.`);
  }

  function init() {
    applySettingsToControls();

    els.leftType.addEventListener('change', () => { readControlsIntoSettings(); });
    els.rightType.addEventListener('change', () => { readControlsIntoSettings(); });
    els.nodeCount.addEventListener('input', () => { readControlsIntoSettings(); });
    els.density.addEventListener('input', () => { readControlsIntoSettings(); });
    els.rounds.addEventListener('input', () => { readControlsIntoSettings(); });
    els.youPlay.addEventListener('change', () => { readControlsIntoSettings(); });
    els.aiLevel.addEventListener('change', () => { readControlsIntoSettings(); });

    els.newGame.addEventListener('click', () => {
      readControlsIntoSettings();
      newGame();
    });
    els.resetPebbles.addEventListener('click', () => {
      resetPebbles();
      state.phase = 'spoilerPick';
      state.activeSpoilerMove = null;
      setStatus(`Round ${countMapped(state.mapLtoR) + 1} of ${state.roundsTotal}`, state.youPlay === 'spoiler' ? 'Your pick as Spoiler.' : 'Spoiler is picking.');
      redraw();
      tick();
    });
    els.hint.addEventListener('click', () => doHint());

    els.leftCanvas.addEventListener('click', (ev) => canvasClick('L', ev));
    els.rightCanvas.addEventListener('click', (ev) => canvasClick('R', ev));
    els.leftCanvas.addEventListener('mousemove', (ev) => canvasMove('L', ev));
    els.rightCanvas.addEventListener('mousemove', (ev) => canvasMove('R', ev));
    els.leftCanvas.addEventListener('mouseleave', () => clearHover('L'));
    els.rightCanvas.addEventListener('mouseleave', () => clearHover('R'));

    window.addEventListener('resize', () => resizeAndLayout());

    // initial
    state.left.adj = makeGraph(state.settings.leftType, state.settings.nodeCount, state.settings.density, seededRng(nowSeed()));
    state.right.adj = makeGraph(state.settings.rightType, state.settings.nodeCount, state.settings.density, seededRng(nowSeed() ^ 0xa5a5a5a5));
    resetPebbles();
    state.roundsTotal = state.settings.rounds;
    state.youPlay = state.settings.youPlay;
    state.aiLevel = state.settings.aiLevel;
    setMeta();
    resizeAndLayout();
    state.phase = 'idle';
    setStatus('Ready.', 'Press New game to start.');
    updateOverlays();
    setPairingUI();
  }

  init();
})();

