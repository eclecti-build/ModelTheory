(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const el = {
    nodes: $('nodes'),
    rounds: $('rounds'),
    density: $('density'),
    densityOut: $('densityOut'),
    newGraphs: $('newGraphs'),
    resetMap: $('resetMap'),
    undo: $('undo'),
    autoSpoiler: $('autoSpoiler'),
    autoDup: $('autoDup'),
    canvasA: $('canvasA'),
    canvasB: $('canvasB'),
    metaA: $('metaA'),
    metaB: $('metaB'),
    roundLine: $('roundLine'),
    turnLine: $('turnLine'),
    mapLine: $('mapLine'),
    hintLine: $('hintLine'),
    log: $('log'),
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = (n, digits = 2) => Number.isFinite(n) ? n.toFixed(digits) : String(n);

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function rand() {
      t += 0x6D2B79F5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seedFromNow() {
    const a = (performance.now() * 1e6) >>> 0;
    const b = (Date.now() & 0xffffffff) >>> 0;
    return (a ^ ((b << 13) | (b >>> 19))) >>> 0;
  }

  class Graph {
    constructor(n, p, seed) {
      this.n = n;
      this.p = p;
      this.seed = seed >>> 0;
      this.rand = mulberry32(this.seed);
      this.adj = Array.from({ length: n }, () => new Uint8Array(n));
      this.pos = Array.from({ length: n }, () => ({ x: 0, y: 0 }));
      this._make();
    }

    _make() {
      const n = this.n;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const e = this.rand() < this.p ? 1 : 0;
          this.adj[i][j] = e;
          this.adj[j][i] = e;
        }
      }
      this._layout();
    }

    _layout() {
      const n = this.n;
      const jitter = 0.09;
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2;
        const r = 0.40 + 0.04 * (this.rand() - 0.5);
        const jx = jitter * (this.rand() - 0.5);
        const jy = jitter * (this.rand() - 0.5);
        this.pos[i].x = 0.5 + r * Math.cos(ang) + jx;
        this.pos[i].y = 0.5 + r * Math.sin(ang) + jy;
      }
    }

    edgeCount() {
      let c = 0;
      for (let i = 0; i < this.n; i++) {
        for (let j = i + 1; j < this.n; j++) c += this.adj[i][j];
      }
      return c;
    }

    hasEdge(i, j) {
      return this.adj[i][j] === 1;
    }
  }

  class CanvasView {
    constructor(canvas, name) {
      this.canvas = canvas;
      this.name = name;
      this.ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
      this.dpr = 1;
      this.rect = { w: 0, h: 0 };
      this.ro = new ResizeObserver(() => this._resize());
      this.ro.observe(canvas);
      this._resize();
    }

    _resize() {
      const r = this.canvas.getBoundingClientRect();
      const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
      this.dpr = dpr;
      const w = Math.max(1, Math.floor(r.width * dpr));
      const h = Math.max(1, Math.floor(r.height * dpr));
      if (this.canvas.width !== w) this.canvas.width = w;
      if (this.canvas.height !== h) this.canvas.height = h;
      this.rect.w = w;
      this.rect.h = h;
    }

    toPx(u) {
      return { x: u.x * this.rect.w, y: u.y * this.rect.h };
    }

    pickNode(graph, clientX, clientY) {
      const r = this.canvas.getBoundingClientRect();
      const x = (clientX - r.left) * this.dpr;
      const y = (clientY - r.top) * this.dpr;
      const rad = Math.max(14, Math.min(this.rect.w, this.rect.h) * 0.04);
      let best = -1;
      let bestD = Infinity;
      for (let i = 0; i < graph.n; i++) {
        const p = this.toPx(graph.pos[i]);
        const dx = p.x - x;
        const dy = p.y - y;
        const d2 = dx * dx + dy * dy;
        if (d2 < rad * rad && d2 < bestD) {
          best = i;
          bestD = d2;
        }
      }
      return best;
    }

    draw(graph, state, side) {
      const ctx = this.ctx;
      const w = this.rect.w;
      const h = this.rect.h;
      ctx.clearRect(0, 0, w, h);

      const accent = side === 'A' ? '#88B2FF' : '#6EE7B7';
      const faintEdge = 'rgba(167,188,255,.12)';
      const faintEdge2 = 'rgba(167,188,255,.07)';
      const nodeFill = 'rgba(234,240,255,.92)';
      const nodeRing = 'rgba(167,188,255,.35)';
      const text = 'rgba(7,10,18,.92)';

      const radius = Math.max(14, Math.min(w, h) * 0.04);
      const lw = clamp(Math.min(w, h) * 0.003, 1.2, 2.2);

      // edges
      ctx.lineWidth = lw;
      for (let i = 0; i < graph.n; i++) {
        const pi = this.toPx(graph.pos[i]);
        for (let j = i + 1; j < graph.n; j++) {
          if (!graph.hasEdge(i, j)) continue;
          const pj = this.toPx(graph.pos[j]);
          ctx.strokeStyle = (state.focusEdge && state.focusEdge.side === side && (
            (state.focusEdge.i === i && state.focusEdge.j === j) ||
            (state.focusEdge.i === j && state.focusEdge.j === i)
          )) ? 'rgba(255,107,134,.65)' : (state.isMapped(side, i) && state.isMapped(side, j) ? faintEdge : faintEdge2);
          ctx.beginPath();
          ctx.moveTo(pi.x, pi.y);
          ctx.lineTo(pj.x, pj.y);
          ctx.stroke();
        }
      }

      // nodes
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `${Math.floor(radius * 0.9)}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;

      for (let i = 0; i < graph.n; i++) {
        const p = this.toPx(graph.pos[i]);
        const mapped = state.isMapped(side, i);
        const picked = (state.stage === 'awaitDuplicator' && state.spoilerSide === side && state.spoilerNode === i);
        const hovered = (state.hover && state.hover.side === side && state.hover.node === i);

        const ring = picked ? 'rgba(251,191,36,.85)' : (hovered ? 'rgba(136,178,255,.55)' : (mapped ? 'rgba(136,178,255,.35)' : nodeRing));
        const fill = picked ? 'rgba(251,191,36,.95)' : nodeFill;

        ctx.beginPath();
        ctx.fillStyle = fill;
        ctx.arc(p.x, p.y, radius * 0.92, 0, Math.PI * 2);
        ctx.fill();

        ctx.lineWidth = lw * (picked ? 2.0 : 1.4);
        ctx.strokeStyle = ring;
        ctx.stroke();

        if (mapped) {
          const id = state.mappedLabel(side, i);
          ctx.beginPath();
          ctx.lineWidth = lw * 2.2;
          ctx.strokeStyle = accent;
          ctx.arc(p.x, p.y, radius * 1.25, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = accent;
          ctx.globalAlpha = 0.18;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius * 1.25, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;

          ctx.fillStyle = text;
          ctx.fillText(String(id), p.x, p.y);
        } else {
          ctx.fillStyle = 'rgba(7,10,18,.68)';
          ctx.fillText(String(i + 1), p.x, p.y);
        }
      }
    }
  }

  class GameState {
    constructor() {
      this.graphA = null;
      this.graphB = null;
      this.maxRounds = 4;
      this.stage = 'awaitSpoiler'; // awaitSpoiler | awaitDuplicator | ended
      this.round = 0;
      this.spoilerSide = null;
      this.spoilerNode = -1;
      this.mapAtoB = [];
      this.mapBtoA = [];
      this.history = [];
      this.hover = null;
      this.focusEdge = null;
      this.lastViolation = null;
    }

    init(n, p, maxRounds, seedA, seedB) {
      this.graphA = new Graph(n, p, seedA);
      this.graphB = new Graph(n, p, seedB);
      this.maxRounds = maxRounds;
      this.resetMapping(true);
    }

    resetMapping(keepGraphs = false) {
      const n = keepGraphs && this.graphA ? this.graphA.n : 0;
      this.stage = 'awaitSpoiler';
      this.round = 0;
      this.spoilerSide = null;
      this.spoilerNode = -1;
      this.mapAtoB = Array.from({ length: n }, () => -1);
      this.mapBtoA = Array.from({ length: n }, () => -1);
      this.history = [];
      this.hover = null;
      this.focusEdge = null;
      this.lastViolation = null;
    }

    isMapped(side, i) {
      if (side === 'A') return this.mapAtoB[i] !== -1;
      return this.mapBtoA[i] !== -1;
    }

    mappedLabel(side, i) {
      const pair = this.history.findIndex((h) => (side === 'A' ? h.a === i : h.b === i));
      return pair === -1 ? '?' : (pair + 1);
    }

    mappedPairs() {
      return this.history.map((h) => [h.a, h.b]);
    }

    mappingText() {
      if (this.history.length === 0) return '∅';
      return this.history
        .map((h, idx) => `${idx + 1}: A${h.a + 1} ↔ B${h.b + 1}`)
        .join('\n');
    }

    canUndo() {
      return this.history.length > 0 && this.stage !== 'ended';
    }

    undo() {
      if (!this.canUndo()) return false;
      const last = this.history.pop();
      this.mapAtoB[last.a] = -1;
      this.mapBtoA[last.b] = -1;
      this.round = Math.max(0, this.round - 1);
      this.stage = 'awaitSpoiler';
      this.spoilerSide = null;
      this.spoilerNode = -1;
      this.focusEdge = null;
      this.lastViolation = null;
      return true;
    }

    spoilerPick(side, node) {
      if (this.stage !== 'awaitSpoiler') return { ok: false, reason: 'Not your turn.' };
      if (!this.graphA || !this.graphB) return { ok: false, reason: 'No graphs loaded.' };
      if (node < 0) return { ok: false, reason: 'Pick a node.' };
      this.spoilerSide = side;
      this.spoilerNode = node;
      this.stage = 'awaitDuplicator';
      this.focusEdge = null;
      this.lastViolation = null;
      return { ok: true };
    }

    duplicatorPick(node) {
      if (this.stage !== 'awaitDuplicator') return { ok: false, reason: 'Pick a Spoiler node first.' };
      if (node < 0) return { ok: false, reason: 'Pick a node.' };
      const sideS = this.spoilerSide;
      const sideD = sideS === 'A' ? 'B' : 'A';
      const s = this.spoilerNode;
      const n = this.graphA.n;
      if (node >= n) return { ok: false, reason: 'Out of range.' };

      const a = sideS === 'A' ? s : node;
      const b = sideS === 'A' ? node : s;

      if (this.mapAtoB[a] !== -1 && this.mapAtoB[a] !== b) {
        return { ok: false, reason: 'That A-node is already mapped.' };
      }
      if (this.mapBtoA[b] !== -1 && this.mapBtoA[b] !== a) {
        return { ok: false, reason: 'That B-node is already mapped.' };
      }
      if (this.mapAtoB[a] === b && this.mapBtoA[b] === a) {
        // repeated pair, allow but do not advance round
        this.stage = 'awaitSpoiler';
        this.spoilerSide = null;
        this.spoilerNode = -1;
        this.focusEdge = null;
        this.lastViolation = null;
        return { ok: true, repeated: true };
      }

      // injective mapping enforced by map arrays, but still guard
      if (this.mapAtoB[a] !== -1 || this.mapBtoA[b] !== -1) {
        return { ok: false, reason: 'That would break one-to-one mapping.' };
      }

      // try extending mapping
      const res = this._checkExtension(a, b);
      this.mapAtoB[a] = b;
      this.mapBtoA[b] = a;
      this.history.push({
        a, b,
        spoilerSide: sideS,
        spoilerNode: s,
        responseNode: node,
      });
      this.round += 1;

      this.stage = 'awaitSpoiler';
      this.spoilerSide = null;
      this.spoilerNode = -1;

      if (!res.ok) {
        this.stage = 'ended';
        this.lastViolation = res;
        this.focusEdge = res.focusEdge || null;
        return { ok: false, ended: true, violation: res };
      }

      if (this.round >= this.maxRounds) {
        this.stage = 'ended';
        return { ok: true, ended: true, winner: 'Duplicator' };
      }

      return { ok: true };
    }

    _checkExtension(aNew, bNew) {
      // Checks partial isomorphism with aNew -> bNew included.
      // For all mapped pairs (a_i -> b_i), adjacency must match.
      const mappedA = [];
      for (let i = 0; i < this.graphA.n; i++) {
        const b = this.mapAtoB[i];
        if (b !== -1) mappedA.push(i);
      }
      mappedA.push(aNew);

      const f = (a) => (a === aNew ? bNew : this.mapAtoB[a]);

      for (let i = 0; i < mappedA.length; i++) {
        for (let j = i + 1; j < mappedA.length; j++) {
          const a1 = mappedA[i];
          const a2 = mappedA[j];
          const b1 = f(a1);
          const b2 = f(a2);
          if (b1 === -1 || b2 === -1) continue;
          const eA = this.graphA.hasEdge(a1, a2);
          const eB = this.graphB.hasEdge(b1, b2);
          if (eA !== eB) {
            return {
              ok: false,
              kind: 'edge-mismatch',
              a1, a2, b1, b2,
              focusEdge: { side: eA ? 'A' : 'B', i: eA ? a1 : b1, j: eA ? a2 : b2 },
              message: `Edge mismatch: A(${a1 + 1},${a2 + 1}) is ${eA ? 'an edge' : 'not an edge'}, but B(${b1 + 1},${b2 + 1}) is ${eB ? 'an edge' : 'not an edge'}.`,
            };
          }
        }
      }

      return { ok: true };
    }

    legalResponsesForSpoilerPick(sideS, sNode) {
      // Returns nodes on the other side that keep partial isomorphism when mapped.
      const other = sideS === 'A' ? 'B' : 'A';
      const n = this.graphA.n;
      const out = [];
      for (let node = 0; node < n; node++) {
        const a = sideS === 'A' ? sNode : node;
        const b = sideS === 'A' ? node : sNode;
        if (this.mapAtoB[a] !== -1 && this.mapAtoB[a] !== b) continue;
        if (this.mapBtoA[b] !== -1 && this.mapBtoA[b] !== a) continue;
        if (this.mapAtoB[a] === b && this.mapBtoA[b] === a) {
          out.push(node);
          continue;
        }
        if (this.mapAtoB[a] !== -1 || this.mapBtoA[b] !== -1) continue;
        const chk = this._checkExtension(a, b);
        if (chk.ok) out.push(node);
      }
      return { otherSide: other, nodes: out };
    }

    hardSpoilerMove() {
      if (this.stage !== 'awaitSpoiler') return null;
      const n = this.graphA.n;
      let best = null;
      for (const side of ['A', 'B']) {
        for (let s = 0; s < n; s++) {
          const legal = this.legalResponsesForSpoilerPick(side, s).nodes.length;
          const score = legal; // smaller is harder
          const tiebreak = Math.random(); // tiny noise, fine
          if (!best || score < best.score || (score === best.score && tiebreak < best.tiebreak)) {
            best = { side, node: s, score, tiebreak };
          }
        }
      }
      return best;
    }

    autoRespond() {
      if (this.stage !== 'awaitDuplicator') return null;
      const sideS = this.spoilerSide;
      const s = this.spoilerNode;
      const legal = this.legalResponsesForSpoilerPick(sideS, s).nodes;
      if (legal.length === 0) return { node: -1, legal: [] };
      const pick = legal[Math.floor(Math.random() * legal.length)];
      return { node: pick, legal };
    }
  }

  function pushLog(html) {
    const line = document.createElement('div');
    line.className = 'line';
    line.innerHTML = html;
    el.log.appendChild(line);
    el.log.scrollTop = el.log.scrollHeight;
  }

  function clearLog() {
    el.log.innerHTML = '';
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[c]));
  }

  const state = new GameState();
  const viewA = new CanvasView(el.canvasA, 'A');
  const viewB = new CanvasView(el.canvasB, 'B');

  function loadSettings() {
    try {
      const raw = localStorage.getItem('8iv-yeq-settings');
      if (!raw) return;
      const s = JSON.parse(raw);
      if (s && typeof s === 'object') {
        if (typeof s.nodes === 'number') el.nodes.value = String(clamp(s.nodes, 6, 14));
        if (typeof s.rounds === 'number') el.rounds.value = String(clamp(s.rounds, 1, 8));
        if (typeof s.density === 'number') el.density.value = String(clamp(s.density, 0.05, 0.85));
      }
    } catch {
      // ignore
    }
  }

  function saveSettings() {
    const s = {
      nodes: Number(el.nodes.value),
      rounds: Number(el.rounds.value),
      density: Number(el.density.value),
    };
    try { localStorage.setItem('8iv-yeq-settings', JSON.stringify(s)); } catch { /* ignore */ }
  }

  function updateMeta() {
    const aE = state.graphA.edgeCount();
    const bE = state.graphB.edgeCount();
    el.metaA.textContent = `n=${state.graphA.n}, m=${aE}, seed=${state.graphA.seed}`;
    el.metaB.textContent = `n=${state.graphB.n}, m=${bE}, seed=${state.graphB.seed}`;
  }

  function updateHud() {
    el.roundLine.textContent = `${state.round} / ${state.maxRounds}`;
    el.mapLine.textContent = state.history.length === 0 ? '∅' : `${state.history.length} pair${state.history.length === 1 ? '' : 's'}`;

    if (state.stage === 'awaitSpoiler') {
      el.turnLine.textContent = 'Pick a Spoiler node';
      el.autoDup.disabled = true;
      const hard = state.hardSpoilerMove();
      if (hard) {
        el.hintLine.innerHTML = `Hint: A “hard” move often leaves few replies. Try a dense corner, then see what stays consistent.`;
      } else {
        el.hintLine.textContent = '';
      }
    } else if (state.stage === 'awaitDuplicator') {
      const other = state.spoilerSide === 'A' ? 'B' : 'A';
      el.turnLine.textContent = `Respond in Graph ${other}`;
      const legal = state.legalResponsesForSpoilerPick(state.spoilerSide, state.spoilerNode).nodes.length;
      el.autoDup.disabled = false;
      if (legal === 0) {
        el.hintLine.innerHTML = `<span class="tag warn">0 legal replies</span>Any response will break the mapping.`;
      } else if (legal <= 3) {
        el.hintLine.innerHTML = `<span class="tag warn">${legal} legal</span>There are only a few safe replies.`;
      } else {
        el.hintLine.innerHTML = `<span class="tag">${legal} legal</span>You have room to breathe.`;
      }
    } else {
      el.autoDup.disabled = true;
    }

    el.undo.disabled = !state.canUndo();
  }

  function newGame() {
    saveSettings();
    const n = Number(el.nodes.value);
    const r = Number(el.rounds.value);
    const p = Number(el.density.value);
    const s0 = seedFromNow();
    const seedA = (s0 ^ 0xA5A5A5A5) >>> 0;
    const seedB = (s0 ^ 0xC3C3C3C3) >>> 0;
    state.init(n, p, r, seedA, seedB);
    updateMeta();
    clearLog();
    pushLog(`<span class="tag">new</span>Two graphs generated. Pick a Spoiler node.`);
    updateHud();
  }

  function resetMappingOnly() {
    state.resetMapping(true);
    clearLog();
    pushLog(`<span class="tag">reset</span>Mapping cleared. Same graphs.`);
    updateHud();
  }

  function applySpoilerPick(side, node) {
    const r = state.spoilerPick(side, node);
    if (!r.ok) return;
    const other = side === 'A' ? 'B' : 'A';
    pushLog(`<span class="tag">spoiler</span>Picked <b>${side}${node + 1}</b>. Respond in <b>${other}</b>.`);
    updateHud();
  }

  function applyDuplicatorPick(node) {
    const r = state.duplicatorPick(node);
    if (!r.ok && !r.ended) {
      pushLog(`<span class="tag warn">note</span>${escapeHtml(r.reason || 'Not allowed.')}`);
      return;
    }
    if (r.repeated) {
      pushLog(`<span class="tag">repeat</span>That pair was already mapped. No new round.`);
      updateHud();
      return;
    }

    const last = state.history[state.history.length - 1];
    pushLog(`<span class="tag">pair</span><b>A${last.a + 1}</b> ↔ <b>B${last.b + 1}</b> added.`);

    if (r.ended && r.violation) {
      pushLog(`<span class="tag bad">spoiler wins</span><span class="bad">${escapeHtml(r.violation.message)}</span>`);
      el.turnLine.textContent = 'Game over';
      el.hintLine.innerHTML = `You can undo, then try a different reply. Or reset.`;
      el.autoDup.disabled = true;
      el.undo.disabled = false;
      return;
    }
    if (r.ended && r.winner === 'Duplicator') {
      pushLog(`<span class="tag good">duplicator wins</span><span class="good">You kept a partial isomorphism for all rounds.</span>`);
      el.turnLine.textContent = 'Game over';
      el.hintLine.textContent = 'Try more rounds, or higher density.';
      el.autoDup.disabled = true;
      el.undo.disabled = false;
      return;
    }

    updateHud();
  }

  function onCanvasPointerMove(side, ev) {
    const graph = side === 'A' ? state.graphA : state.graphB;
    if (!graph) return;
    const view = side === 'A' ? viewA : viewB;
    const node = view.pickNode(graph, ev.clientX, ev.clientY);
    if (node === -1) {
      state.hover = null;
      return;
    }
    state.hover = { side, node };
  }

  function onCanvasClick(side, ev) {
    const graph = side === 'A' ? state.graphA : state.graphB;
    if (!graph) return;
    const view = side === 'A' ? viewA : viewB;
    const node = view.pickNode(graph, ev.clientX, ev.clientY);
    if (node === -1) return;

    if (state.stage === 'awaitSpoiler') {
      applySpoilerPick(side, node);
      return;
    }
    if (state.stage === 'awaitDuplicator') {
      const other = state.spoilerSide === 'A' ? 'B' : 'A';
      if (side !== other) {
        pushLog(`<span class="tag warn">note</span>Respond in Graph <b>${other}</b>.`);
        return;
      }
      applyDuplicatorPick(node);
      return;
    }
  }

  function hardSpoilerAction() {
    const m = state.hardSpoilerMove();
    if (!m) return;
    applySpoilerPick(m.side, m.node);
    const legal = state.legalResponsesForSpoilerPick(m.side, m.node).nodes.length;
    if (legal === 0) {
      pushLog(`<span class="tag warn">hard</span>No legal replies exist for that move.`);
    } else if (legal <= 2) {
      pushLog(`<span class="tag warn">hard</span>Only ${legal} legal reply${legal === 1 ? '' : 'ies'} exist.`);
    } else {
      pushLog(`<span class="tag">hard</span>${legal} legal replies exist.`);
    }
  }

  function autoRespondAction() {
    const a = state.autoRespond();
    if (!a) return;
    if (a.node === -1) {
      const other = state.spoilerSide === 'A' ? 'B' : 'A';
      const n = state.graphA.n;
      const pick = Math.floor(Math.random() * n);
      pushLog(`<span class="tag warn">auto</span>No legal reply. Picking ${other}${pick + 1}.`);
      applyDuplicatorPick(pick);
      return;
    }
    const other = state.spoilerSide === 'A' ? 'B' : 'A';
    pushLog(`<span class="tag">auto</span>Chose ${other}${a.node + 1} from ${a.legal.length} legal replies.`);
    applyDuplicatorPick(a.node);
  }

  function render() {
    if (state.graphA && state.graphB) {
      viewA.draw(state.graphA, state, 'A');
      viewB.draw(state.graphB, state, 'B');
    }
    requestAnimationFrame(render);
  }

  // wire controls
  el.densityOut.textContent = fmt(Number(el.density.value), 2);
  el.density.addEventListener('input', () => {
    el.densityOut.textContent = fmt(Number(el.density.value), 2);
    saveSettings();
  });
  el.nodes.addEventListener('change', saveSettings);
  el.rounds.addEventListener('change', saveSettings);

  el.newGraphs.addEventListener('click', newGame);
  el.resetMap.addEventListener('click', resetMappingOnly);
  el.undo.addEventListener('click', () => {
    if (state.undo()) {
      pushLog(`<span class="tag">undo</span>Last pair removed.`);
      updateHud();
    }
  });
  el.autoSpoiler.addEventListener('click', hardSpoilerAction);
  el.autoDup.addEventListener('click', autoRespondAction);

  el.canvasA.addEventListener('pointermove', (ev) => onCanvasPointerMove('A', ev));
  el.canvasB.addEventListener('pointermove', (ev) => onCanvasPointerMove('B', ev));
  el.canvasA.addEventListener('pointerleave', () => { state.hover = null; });
  el.canvasB.addEventListener('pointerleave', () => { state.hover = null; });
  el.canvasA.addEventListener('click', (ev) => onCanvasClick('A', ev));
  el.canvasB.addEventListener('click', (ev) => onCanvasClick('B', ev));

  // init
  loadSettings();
  newGame();
  render();
})();

