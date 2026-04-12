(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);

  const ui = {
    mode: $("#mode"),
    rounds: $("#rounds"),
    roundsVal: $("#roundsVal"),
    nodes: $("#nodes"),
    nodesVal: $("#nodesVal"),
    density: $("#density"),
    densityVal: $("#densityVal"),
    newGraphs: $("#newGraphs"),
    resetGame: $("#resetGame"),
    undo: $("#undo"),
    canvasA: $("#canvasA"),
    canvasB: $("#canvasB"),
    hintA: $("#hintA"),
    hintB: $("#hintB"),
    pill: $("#pill"),
    turn: $("#turn"),
    msg: $("#msg"),
    fineprint: $("#fineprint"),
    pairs: $("#pairs"),
    seedInfo: $("#seedInfo"),
  };

  const COLORS = [
    { fill: "#78d4ff", glow: "rgba(120,212,255,0.40)" },
    { fill: "#7cffb2", glow: "rgba(124,255,178,0.40)" },
    { fill: "#ff9bd2", glow: "rgba(255,155,210,0.40)" },
  ];

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeRngSeed() {
    const a = (crypto && crypto.getRandomValues) ? crypto.getRandomValues(new Uint32Array(1))[0] : (Date.now() >>> 0);
    const b = (performance.now() * 1e6) >>> 0;
    return (a ^ b) >>> 0;
  }

  function makeGraph(n, p, rng) {
    const adj = Array.from({ length: n }, () => new Uint8Array(n));
    const color = new Uint8Array(n);

    for (let i = 0; i < n; i++) {
      color[i] = (rng() < 0.5) ? 0 : 1;
    }

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const e = rng() < p ? 1 : 0;
        adj[i][j] = e;
        adj[j][i] = e;
      }
    }

    const pos = initialLayout(n, rng);
    relaxLayout(pos, adj, rng);

    return { n, p, adj, color, pos };
  }

  function initialLayout(n, rng) {
    const pos = Array.from({ length: n }, () => ({ x: 0, y: 0, vx: 0, vy: 0 }));
    const jitter = 0.15;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      const r = 0.44 + (rng() - 0.5) * 0.04;
      pos[i].x = 0.5 + Math.cos(t) * r + (rng() - 0.5) * jitter * 0.06;
      pos[i].y = 0.5 + Math.sin(t) * r + (rng() - 0.5) * jitter * 0.06;
    }
    return pos;
  }

  function relaxLayout(pos, adj, rng) {
    const n = pos.length;
    const iters = 220;
    const repel = 0.0018;
    const spring = 0.0045;
    const damp = 0.92;

    for (let iter = 0; iter < iters; iter++) {
      for (let i = 0; i < n; i++) {
        let fx = 0, fy = 0;
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const dx = pos[i].x - pos[j].x;
          const dy = pos[i].y - pos[j].y;
          const d2 = dx * dx + dy * dy + 1e-4;
          const f = repel / d2;
          fx += dx * f;
          fy += dy * f;
        }
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          if (!adj[i][j]) continue;
          const dx = pos[j].x - pos[i].x;
          const dy = pos[j].y - pos[i].y;
          fx += dx * spring;
          fy += dy * spring;
        }
        pos[i].vx = (pos[i].vx + fx) * damp;
        pos[i].vy = (pos[i].vy + fy) * damp;
      }
      for (let i = 0; i < n; i++) {
        pos[i].x = clamp(pos[i].x + pos[i].vx, 0.08, 0.92);
        pos[i].y = clamp(pos[i].y + pos[i].vy, 0.08, 0.92);
      }
      if (iter % 80 === 0) {
        for (let i = 0; i < n; i++) {
          pos[i].x = clamp(pos[i].x + (rng() - 0.5) * 0.002, 0.08, 0.92);
          pos[i].y = clamp(pos[i].y + (rng() - 0.5) * 0.002, 0.08, 0.92);
        }
      }
    }
  }

  function canvasSize(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    return { rect, dpr, w, h };
  }

  function drawGraph(ctx, canvas, graph, view) {
    const { rect, dpr, w, h } = canvasSize(canvas);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const bg = view.side === "A" ? "rgba(12,18,41,0.00)" : "rgba(12,18,41,0.00)";
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const pad = 10 * dpr;
    const scale = Math.min(w, h) - pad * 2;
    const toX = (u) => pad + u * scale;
    const toY = (v) => pad + v * scale;

    const n = graph.n;
    const adj = graph.adj;

    ctx.lineWidth = 1 * dpr;
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!adj[i][j]) continue;
        const xi = toX(graph.pos[i].x);
        const yi = toY(graph.pos[i].y);
        const xj = toX(graph.pos[j].x);
        const yj = toY(graph.pos[j].y);
        ctx.beginPath();
        ctx.moveTo(xi, yi);
        ctx.lineTo(xj, yj);
        ctx.stroke();
      }
    }

    const baseR = clamp(scale / 26, 10 * dpr, 18 * dpr);
    ctx.font = `${Math.floor(11 * dpr)}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let i = 0; i < n; i++) {
      const x = toX(graph.pos[i].x);
      const y = toY(graph.pos[i].y);
      const c = COLORS[graph.color[i] % COLORS.length];

      const isMapped = view.isMapped(i);
      const isPending = view.pendingNode === i;
      const hint = view.hintScore(i);

      if (hint > 0) {
        const g = clamp(hint, 0, 1);
        ctx.beginPath();
        ctx.fillStyle = `rgba(124,255,178,${0.10 + 0.22 * g})`;
        ctx.arc(x, y, baseR * (1.6 + 0.35 * g), 0, Math.PI * 2);
        ctx.fill();
      }

      if (isMapped) {
        ctx.beginPath();
        ctx.fillStyle = "rgba(255,211,110,0.12)";
        ctx.arc(x, y, baseR * 1.55, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.beginPath();
      ctx.fillStyle = c.fill;
      ctx.arc(x, y, baseR, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = 2 * dpr;
      if (isPending) {
        ctx.strokeStyle = "rgba(255,110,122,0.92)";
      } else if (isMapped) {
        ctx.strokeStyle = "rgba(255,211,110,0.92)";
      } else {
        ctx.strokeStyle = "rgba(0,0,0,0.25)";
      }
      ctx.stroke();

      ctx.fillStyle = "rgba(11,16,32,0.92)";
      ctx.fillText(String(i + 1), x, y);
    }

    return { rect, dpr, pad, scale, toX, toY };
  }

  function nearestNode(graph, xPx, yPx, geom) {
    const { dpr, pad, scale } = geom;
    const x = (xPx * dpr - pad) / scale;
    const y = (yPx * dpr - pad) / scale;
    let best = -1;
    let bestD2 = Infinity;
    for (let i = 0; i < graph.n; i++) {
      const dx = x - graph.pos[i].x;
      const dy = y - graph.pos[i].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    const threshold = 0.03;
    return bestD2 < threshold ? best : -1;
  }

  function makeState() {
    return {
      seed: makeRngSeed(),
      rng: null,
      graphA: null,
      graphB: null,
      k: 5,
      round: 1,
      phase: "spoiler",
      mode: "spoiler",
      pending: null, // { side: "A"|"B", node: idx }
      mapAtoB: new Map(),
      mapBtoA: new Map(),
      history: [],
      winner: null, // "spoiler" | "duplicator"
      lastMistake: "",
    };
  }

  const state = makeState();

  function resetGraphs() {
    state.seed = makeRngSeed();
    state.rng = mulberry32(state.seed);
    const n = Number(ui.nodes.value);
    const p = Number(ui.density.value);
    state.graphA = makeGraph(n, p, state.rng);
    state.graphB = makeGraph(n, p, state.rng);
    ui.seedInfo.textContent = `seed ${state.seed.toString(16)}`;
    resetGame(true);
  }

  function resetGame(keepGraphs) {
    state.k = Number(ui.rounds.value);
    state.round = 1;
    state.phase = "spoiler";
    state.pending = null;
    state.mapAtoB.clear();
    state.mapBtoA.clear();
    state.history = [];
    state.winner = null;
    state.lastMistake = "";
    if (!keepGraphs) resetGraphs();
    syncPairs();
    updateText();
    maybeAiMove();
    render();
  }

  function undo() {
    if (state.history.length === 0 || state.winner) return;
    const last = state.history.pop();
    if (last && last.type === "pair") {
      const { a, b, spoilerSide } = last;
      state.mapAtoB.delete(a);
      state.mapBtoA.delete(b);
      state.pending = { side: spoilerSide, node: spoilerSide === "A" ? a : b };
      state.phase = "duplicator";
      state.round = Math.max(1, state.round - 1);
    } else if (last && last.type === "spoiler") {
      state.pending = null;
      state.phase = "spoiler";
    }
    state.winner = null;
    state.lastMistake = "";
    syncPairs();
    updateText();
    render();
  }

  function mappedCount() {
    return state.mapAtoB.size;
  }

  function otherSide(side) {
    return side === "A" ? "B" : "A";
  }

  function isUsed(side, node) {
    if (side === "A") return state.mapAtoB.has(node) || (state.pending && state.pending.side === "A" && state.pending.node === node);
    return state.mapBtoA.has(node) || (state.pending && state.pending.side === "B" && state.pending.node === node);
  }

  function addSpoilerPick(side, node) {
    if (state.winner) return;
    if (state.phase !== "spoiler") return;
    if (isUsed(side, node)) return;
    state.pending = { side, node };
    state.phase = "duplicator";
    state.history.push({ type: "spoiler", side, node });
    updateText();
    maybeAiMove();
    render();
  }

  function addDuplicatorPick(nodeOnOther) {
    if (state.winner) return;
    if (state.phase !== "duplicator" || !state.pending) return;
    const s = state.pending.side;
    const other = otherSide(s);
    if (isUsed(other, nodeOnOther)) return;

    const a = s === "A" ? state.pending.node : nodeOnOther;
    const b = s === "A" ? nodeOnOther : state.pending.node;

    state.mapAtoB.set(a, b);
    state.mapBtoA.set(b, a);
    const spoilerSide = s;

    state.pending = null;
    state.phase = "spoiler";
    state.history.push({ type: "pair", a, b, spoilerSide });

    const check = checkPartialIsomorphism();
    if (!check.ok) {
      state.winner = "spoiler";
      state.lastMistake = check.why;
    } else if (mappedCount() >= state.k) {
      state.winner = "duplicator";
    } else {
      state.round = mappedCount() + 1;
    }

    syncPairs();
    updateText();
    maybeAiMove();
    render();
  }

  function checkPartialIsomorphism() {
    const A = state.graphA;
    const B = state.graphB;
    const pairs = Array.from(state.mapAtoB.entries()); // [a,b]

    for (const [a, b] of pairs) {
      if (A.color[a] !== B.color[b]) {
        return { ok: false, why: `Color mismatch: A${a + 1} vs B${b + 1}` };
      }
    }

    for (let i = 0; i < pairs.length; i++) {
      const [ai, bi] = pairs[i];
      for (let j = i + 1; j < pairs.length; j++) {
        const [aj, bj] = pairs[j];
        const eA = A.adj[ai][aj] ? 1 : 0;
        const eB = B.adj[bi][bj] ? 1 : 0;
        if (eA !== eB) {
          const sA = eA ? "edge" : "no edge";
          const sB = eB ? "edge" : "no edge";
          return {
            ok: false,
            why: `Edge mismatch among picked nodes: A(${ai + 1},${aj + 1}) is ${sA}, B(${bi + 1},${bj + 1}) is ${sB}`,
          };
        }
      }
    }

    return { ok: true, why: "" };
  }

  function hintScores(side) {
    if (state.phase !== "duplicator" || !state.pending) return new Map();
    const needSide = otherSide(state.pending.side);
    if (side !== needSide) return new Map();

    const A = state.graphA;
    const B = state.graphB;
    const scores = new Map();

    const spoilerSide = state.pending.side;
    const spoilerNode = state.pending.node;
    const used = side === "A" ? state.mapAtoB : state.mapBtoA;
    const n = side === "A" ? A.n : B.n;

    for (let cand = 0; cand < n; cand++) {
      if (used.has(cand)) continue;
      let score = 0;

      const cSpoiler = spoilerSide === "A" ? A.color[spoilerNode] : B.color[spoilerNode];
      const cCand = side === "A" ? A.color[cand] : B.color[cand];
      if (cSpoiler === cCand) score += 2;

      for (const [a, b] of state.mapAtoB.entries()) {
        const leftNode = spoilerSide === "A" ? spoilerNode : cand;
        const rightNode = spoilerSide === "A" ? cand : spoilerNode;

        const leftMapped = a;
        const rightMapped = b;

        const e1 = A.adj[leftNode][leftMapped] ? 1 : 0;
        const e2 = B.adj[rightNode][rightMapped] ? 1 : 0;
        if (e1 === e2) score += 1;
      }

      scores.set(cand, score);
    }

    let max = 0;
    for (const v of scores.values()) max = Math.max(max, v);
    const norm = new Map();
    for (const [k, v] of scores.entries()) {
      norm.set(k, max > 0 ? v / max : 0);
    }
    return norm;
  }

  function aiPickDuplicator() {
    if (state.phase !== "duplicator" || !state.pending) return null;

    const sideSpoiler = state.pending.side;
    const nodeSpoiler = state.pending.node;
    const sideDup = otherSide(sideSpoiler);
    const A = state.graphA;
    const B = state.graphB;
    const n = sideDup === "A" ? A.n : B.n;

    const scores = hintScores(sideDup);
    let best = -1;
    let bestS = -1;
    const candidates = [];

    for (let v = 0; v < n; v++) {
      if (isUsed(sideDup, v)) continue;
      const s = scores.get(v) ?? 0;
      candidates.push(v);
      if (s > bestS) {
        bestS = s;
        best = v;
      }
    }

    if (best >= 0) {
      const score = bestS;
      if (score < 0.35 && candidates.length > 0) {
        const rnd = candidates[Math.floor(state.rng() * candidates.length)];
        return rnd;
      }
      return best;
    }

    return null;
  }

  function aiPickSpoiler() {
    if (state.phase !== "spoiler" || state.winner) return null;
    const A = state.graphA;
    const B = state.graphB;
    const options = [];

    for (const side of ["A", "B"]) {
      const n = side === "A" ? A.n : B.n;
      for (let i = 0; i < n; i++) {
        if (isUsed(side, i)) continue;
        options.push({ side, node: i });
      }
    }
    if (options.length === 0) return null;

    const target = options[Math.floor(state.rng() * options.length)];
    return target;
  }

  function maybeAiMove() {
    if (state.winner) return;

    if (state.mode === "spoiler") {
      if (state.phase === "duplicator") {
        const pick = aiPickDuplicator();
        if (pick !== null) addDuplicatorPick(pick);
      }
      return;
    }

    if (state.mode === "duplicator") {
      if (state.phase === "spoiler") {
        const move = aiPickSpoiler();
        if (move) addSpoilerPick(move.side, move.node);
      }
      return;
    }
  }

  function updateText() {
    ui.roundsVal.textContent = String(ui.rounds.value);
    ui.nodesVal.textContent = String(ui.nodes.value);
    ui.densityVal.textContent = String(ui.density.value);

    ui.pill.textContent = state.winner ? "Game over" : `Round ${state.round} of ${state.k}`;

    if (state.winner) {
      ui.turn.textContent = state.winner === "spoiler" ? "Spoiler wins" : "Duplicator wins";
      ui.turn.style.borderColor = state.winner === "spoiler" ? "rgba(255,110,122,.55)" : "rgba(124,255,178,.50)";
      ui.turn.style.background = state.winner === "spoiler" ? "rgba(255,110,122,.12)" : "rgba(124,255,178,.12)";
      ui.turn.style.color = state.winner === "spoiler" ? "rgba(255,210,214,.96)" : "rgba(214,255,232,.96)";
      ui.msg.textContent =
        state.winner === "spoiler"
          ? `Spoiler wins. ${state.lastMistake}`
          : `Duplicator survives ${state.k} rounds. The picked nodes stayed consistent.`;
      ui.fineprint.textContent = "Try new graphs and see how often you can keep a match.";
      ui.hintA.textContent = "Click nodes";
      ui.hintB.textContent = "Click nodes";
      return;
    }

    ui.turn.style.borderColor = "";
    ui.turn.style.background = "";
    ui.turn.style.color = "";

    if (state.phase === "spoiler") {
      ui.turn.textContent = "Spoiler to move";
      ui.msg.textContent =
        state.mode === "duplicator"
          ? "The computer is Spoiler. It will pick a node. Then you reply."
          : "Pick a node in either graph. Then Duplicator replies in the other graph.";
      ui.fineprint.textContent = "Undo is there if you misclick.";
      ui.hintA.textContent = state.mode === "duplicator" ? "Wait for Spoiler" : "Pick any unused node";
      ui.hintB.textContent = state.mode === "duplicator" ? "Wait for Spoiler" : "Pick any unused node";
      return;
    }

    const s = state.pending ? state.pending.side : "A";
    const other = otherSide(s);
    const who = state.mode === "spoiler" ? "Computer" : "You";
    ui.turn.textContent = "Duplicator to move";
    ui.msg.textContent =
      state.mode === "spoiler"
        ? `You picked ${s}${state.pending.node + 1}. ${who} will answer in ${other}.`
        : `Spoiler picked ${s}${state.pending.node + 1}. Answer with a node in ${other}.`;
    ui.fineprint.textContent = "Green glow suggests replies that match the already-picked pattern.";
    ui.hintA.textContent = other === "A" ? "Pick a reply in A" : "Waiting";
    ui.hintB.textContent = other === "B" ? "Pick a reply in B" : "Waiting";
  }

  function syncPairs() {
    ui.pairs.innerHTML = "";
    const pairs = Array.from(state.mapAtoB.entries()).sort((x, y) => x[0] - y[0]);
    for (const [a, b] of pairs) {
      const li = document.createElement("li");
      li.className = "pairItem";
      li.textContent = `A${a + 1} ↔ B${b + 1}`;
      ui.pairs.appendChild(li);
    }
    if (pairs.length === 0) {
      const li = document.createElement("li");
      li.className = "pairMeta";
      li.textContent = "No pairs yet";
      ui.pairs.appendChild(li);
    }
  }

  let geomA = null;
  let geomB = null;

  function render() {
    if (!state.graphA || !state.graphB) return;
    const ctxA = ui.canvasA.getContext("2d");
    const ctxB = ui.canvasB.getContext("2d");

    const scoresA = hintScores("A");
    const scoresB = hintScores("B");

    geomA = drawGraph(ctxA, ui.canvasA, state.graphA, {
      side: "A",
      pendingNode: state.pending && state.pending.side === "A" ? state.pending.node : -1,
      isMapped: (i) => state.mapAtoB.has(i),
      hintScore: (i) => scoresA.get(i) ?? 0,
    });

    geomB = drawGraph(ctxB, ui.canvasB, state.graphB, {
      side: "B",
      pendingNode: state.pending && state.pending.side === "B" ? state.pending.node : -1,
      isMapped: (i) => state.mapBtoA.has(i),
      hintScore: (i) => scoresB.get(i) ?? 0,
    });
  }

  function onCanvasClick(side, ev) {
    if (state.winner) return;
    const canvas = side === "A" ? ui.canvasA : ui.canvasB;
    const geom = side === "A" ? geomA : geomB;
    const graph = side === "A" ? state.graphA : state.graphB;
    if (!geom) return;

    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const node = nearestNode(graph, x, y, geom);
    if (node < 0) return;

    if (state.phase === "spoiler") {
      if (state.mode === "duplicator") return;
      addSpoilerPick(side, node);
      return;
    }

    if (!state.pending) return;
    const need = otherSide(state.pending.side);
    if (side !== need) return;

    if (state.mode === "spoiler") return;
    addDuplicatorPick(node);
  }

  function wireUi() {
    const ro = new ResizeObserver(() => render());
    ro.observe(ui.canvasA);
    ro.observe(ui.canvasB);

    ui.canvasA.addEventListener("pointerdown", (e) => onCanvasClick("A", e));
    ui.canvasB.addEventListener("pointerdown", (e) => onCanvasClick("B", e));

    ui.mode.addEventListener("change", () => {
      state.mode = ui.mode.value;
      updateText();
      maybeAiMove();
      render();
    });

    ui.rounds.addEventListener("input", () => {
      ui.roundsVal.textContent = String(ui.rounds.value);
    });
    ui.nodes.addEventListener("input", () => {
      ui.nodesVal.textContent = String(ui.nodes.value);
    });
    ui.density.addEventListener("input", () => {
      ui.densityVal.textContent = String(ui.density.value);
    });

    ui.rounds.addEventListener("change", () => resetGame(true));
    ui.nodes.addEventListener("change", () => resetGraphs());
    ui.density.addEventListener("change", () => resetGraphs());

    ui.newGraphs.addEventListener("click", () => resetGraphs());
    ui.resetGame.addEventListener("click", () => resetGame(true));
    ui.undo.addEventListener("click", () => undo());

    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
      }
    });
  }

  function init() {
    state.mode = ui.mode.value;
    state.k = Number(ui.rounds.value);
    resetGraphs();
    wireUi();
    updateText();
    render();
  }

  init();
})();

