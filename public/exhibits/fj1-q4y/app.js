(() => {
  "use strict";

  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

  const els = {
    canvas: /** @type {HTMLCanvasElement} */ ($("canvas")),
    rounds: /** @type {HTMLInputElement} */ ($("rounds")),
    roundsVal: $("roundsVal"),
    nodes: /** @type {HTMLInputElement} */ ($("nodes")),
    nodesVal: $("nodesVal"),
    p: /** @type {HTMLInputElement} */ ($("p")),
    pVal: $("pVal"),
    newRandom: /** @type {HTMLButtonElement} */ ($("newRandom")),
    preset: /** @type {HTMLButtonElement} */ ($("preset")),
    swap: /** @type {HTMLButtonElement} */ ($("swap")),
    resetGame: /** @type {HTMLButtonElement} */ ($("resetGame")),
    autoDup: /** @type {HTMLInputElement} */ ($("autoDup")),
    solve: /** @type {HTMLButtonElement} */ ($("solve")),
    status: $("status"),
    turn: $("turn"),
    round: $("round"),
    remaining: $("remaining"),
    pairs: /** @type {HTMLOListElement} */ ($("pairs")),
  };

  const palette = [
    "#7cddff",
    "#74f0b4",
    "#ffd27c",
    "#ff7c9a",
    "#c5a2ff",
    "#9fe1ff",
    "#a7ffcf",
  ];

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = t;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * @param {number} n
   * @param {number} p
   * @param {() => number} rnd
   */
  function randomGraph(n, p, rnd) {
    /** @type {boolean[][]} */
    const adj = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const e = rnd() < p;
        adj[i][j] = e;
        adj[j][i] = e;
      }
    }
    return adj;
  }

  function cycleGraph(n) {
    /** @type {boolean[][]} */
    const adj = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      adj[i][j] = true;
      adj[j][i] = true;
    }
    return adj;
  }

  function disjointTriangles() {
    const n = 6;
    /** @type {boolean[][]} */
    const adj = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    const tris = [
      [0, 1, 2],
      [3, 4, 5],
    ];
    for (const t of tris) {
      for (let i = 0; i < t.length; i++) {
        for (let j = i + 1; j < t.length; j++) {
          const a = t[i];
          const b = t[j];
          adj[a][b] = true;
          adj[b][a] = true;
        }
      }
    }
    return adj;
  }

  /**
   * @param {number} n
   * @param {() => number} rnd
   */
  function randomPositions(n, rnd) {
    /** @type {{x:number,y:number}[]} */
    const pos = [];
    for (let i = 0; i < n; i++) {
      pos.push({ x: 0.18 + 0.64 * rnd(), y: 0.18 + 0.64 * rnd() });
    }
    return pos;
  }

  /**
   * @param {number} n
   */
  function ringPositions(n) {
    /** @type {{x:number,y:number}[]} */
    const pos = [];
    const cx = 0.5;
    const cy = 0.5;
    const r = 0.33;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      pos.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
    return pos;
  }

  /**
   * @typedef {{n:number, adj:boolean[][], pos:{x:number,y:number}[]}} Graph
   * @typedef {{a:number, b:number}} Pair
   */

  /** @type {{A:Graph, B:Graph}} */
  let graphs;

  /** @type {Pair[]} */
  let pairs = [];

  /** @type {{side:0|1, v:number} | null} */
  let pendingSpoiler = null;

  /** @type {number} */
  let roundsTotal = 3;

  /** @type {number} */
  let roundsRemaining = 3;

  /** @type {"playing"|"spoiler_wins"|"duplicator_wins"} */
  let outcome = "playing";

  const rng = mulberry32((Date.now() ^ 0x9e3779b9) >>> 0);

  function initGraphs(kind = "random") {
    const n = parseInt(els.nodes.value, 10);
    const p = parseFloat(els.p.value);
    if (kind === "preset") {
      const A = { n: 6, adj: cycleGraph(6), pos: ringPositions(6) };
      const B = { n: 6, adj: disjointTriangles(), pos: ringPositions(6) };
      graphs = { A, B };
      els.nodes.value = "6";
      els.nodesVal.textContent = "6";
      return;
    }
    const A = { n, adj: randomGraph(n, p, rng), pos: randomPositions(n, rng) };
    const B = { n, adj: randomGraph(n, p, rng), pos: randomPositions(n, rng) };
    graphs = { A, B };
  }

  function resetGame(keepGraphs = true) {
    if (!keepGraphs) initGraphs("random");
    pairs = [];
    pendingSpoiler = null;
    roundsTotal = parseInt(els.rounds.value, 10);
    roundsRemaining = roundsTotal;
    outcome = "playing";
    updateUI();
    requestDraw();
  }

  function swapSides() {
    const gA = graphs.A;
    graphs.A = graphs.B;
    graphs.B = gA;
    pairs = pairs.map((p) => ({ a: p.b, b: p.a }));
    if (pendingSpoiler) {
      pendingSpoiler = { side: pendingSpoiler.side === 0 ? 1 : 0, v: pendingSpoiler.v };
    }
    updateUI();
    requestDraw();
  }

  function edge(adj, i, j) {
    return adj[i][j] === true;
  }

  /**
   * Checks whether the chosen pairs form a partial isomorphism of graphs.
   * @param {Graph} A
   * @param {Graph} B
   * @param {Pair[]} ps
   */
  function isPartialIso(A, B, ps) {
    for (let i = 0; i < ps.length; i++) {
      for (let j = 0; j < ps.length; j++) {
        const ai = ps[i].a;
        const aj = ps[j].a;
        const bi = ps[i].b;
        const bj = ps[j].b;
        const eqA = ai === aj;
        const eqB = bi === bj;
        if (eqA !== eqB) return false;
        const eA = edge(A.adj, ai, aj);
        const eB = edge(B.adj, bi, bj);
        if (eA !== eB) return false;
      }
    }
    return true;
  }

  /**
   * @param {Graph} A
   * @param {Graph} B
   */
  function makeSolver(A, B) {
    /** @type {Map<string, boolean>} */
    const memo = new Map();

    /** @param {number} k @param {Pair[]} ps */
    function keyOf(k, ps) {
      let s = `${k}|`;
      for (let i = 0; i < ps.length; i++) s += `${ps[i].a},${ps[i].b};`;
      return s;
    }

    /** @param {number} k @param {Pair[]} ps */
    function canWin(k, ps) {
      if (!isPartialIso(A, B, ps)) return false;
      if (k === 0) return true;
      const key = keyOf(k, ps);
      const cached = memo.get(key);
      if (cached !== undefined) return cached;

      const n = A.n;
      for (let side = 0; side < 2; side++) {
        for (let v = 0; v < n; v++) {
          let hasResponse = false;
          for (let w = 0; w < n; w++) {
            /** @type {Pair} */
            const next = side === 0 ? { a: v, b: w } : { a: w, b: v };
            if (canWin(k - 1, ps.concat([next]))) {
              hasResponse = true;
              break;
            }
          }
          if (!hasResponse) {
            memo.set(key, false);
            return false;
          }
        }
      }

      memo.set(key, true);
      return true;
    }

    /**
     * @param {0|1} spoilerSide
     * @param {number} v
     * @param {number} kRemainingAfterThisRound
     * @param {Pair[]} ps
     */
    function bestResponse(spoilerSide, v, kRemainingAfterThisRound, ps) {
      const n = A.n;
      const candidates = [];
      for (let w = 0; w < n; w++) {
        const next = spoilerSide === 0 ? { a: v, b: w } : { a: w, b: v };
        if (isPartialIso(A, B, ps.concat([next]))) candidates.push(w);
      }
      if (candidates.length === 0) return 0;

      for (const w of candidates) {
        const next = spoilerSide === 0 ? { a: v, b: w } : { a: w, b: v };
        if (canWin(kRemainingAfterThisRound, ps.concat([next]))) return w;
      }
      return candidates[0];
    }

    return { canWin, bestResponse };
  }

  /**
   * Greedy response when we do not want the full solver.
   * @param {0|1} spoilerSide
   * @param {number} v
   */
  function greedyResponse(spoilerSide, v) {
    const A = graphs.A;
    const B = graphs.B;
    const n = A.n;
    /** @type {{w:number, score:number}[]} */
    const scored = [];
    for (let w = 0; w < n; w++) {
      const next = spoilerSide === 0 ? { a: v, b: w } : { a: w, b: v };
      const nextPairs = pairs.concat([next]);
      if (!isPartialIso(A, B, nextPairs)) continue;
      let score = 0;
      for (let i = 0; i < pairs.length; i++) {
        const pi = pairs[i];
        const aEdge = edge(A.adj, next.a, pi.a);
        const bEdge = edge(B.adj, next.b, pi.b);
        score += aEdge === bEdge ? 1 : -3;
      }
      scored.push({ w, score });
    }
    if (scored.length === 0) return 0;
    scored.sort((x, y) => y.score - x.score);
    const best = scored[0].score;
    const top = scored.filter((s) => s.score === best).map((s) => s.w);
    return top[Math.floor(rng() * top.length)];
  }

  function currentRoundIndex() {
    return pairs.length + (pendingSpoiler ? 1 : 0);
  }

  function updateUI() {
    const round = pairs.length + 1;
    els.round.textContent = String(Math.min(round, roundsTotal));
    els.remaining.textContent = String(roundsRemaining);
    els.turn.textContent = pendingSpoiler ? "Duplicator" : "Spoiler";

    els.pairs.innerHTML = "";
    for (let i = 0; i < pairs.length; i++) {
      const li = document.createElement("li");
      const c = palette[i % palette.length];
      li.innerHTML = `<span class="dot" style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${c};margin-right:8px;transform:translateY(1px)"></span> A${pairs[i].a} ↔ B${pairs[i].b}`;
      els.pairs.appendChild(li);
    }

    const A = graphs.A;
    const B = graphs.B;
    const ok = isPartialIso(A, B, pairs);

    let msg = "";
    if (outcome === "spoiler_wins") {
      msg = `<span class="bad">Spoiler wins.</span> The picked pairs stopped matching edges.`;
    } else if (outcome === "duplicator_wins") {
      msg = `<span class="good">Duplicator wins.</span> The mapping survived all rounds.`;
    } else if (!ok) {
      msg = `<span class="bad">Broken mapping.</span> That should not happen mid-turn. Reset and try again.`;
    } else if (pendingSpoiler) {
      msg = `<span class="warn">Duplicator to move.</span> Click a node on the other side to answer.`;
      if (els.autoDup.checked) msg += ` <span class="muted">Auto is on, it will answer when you click.</span>`;
    } else {
      msg = `<span class="muted">Spoiler to move.</span> Click any node on either side.`;
    }
    els.status.innerHTML = msg;
  }

  function maybeFinish() {
    if (outcome !== "playing") return;
    if (!isPartialIso(graphs.A, graphs.B, pairs)) {
      outcome = "spoiler_wins";
      updateUI();
      requestDraw();
      return;
    }
    if (roundsRemaining <= 0) {
      outcome = "duplicator_wins";
      pendingSpoiler = null;
      updateUI();
      requestDraw();
    }
  }

  /**
   * @param {0|1} side
   * @param {number} v
   */
  function spoilerPick(side, v) {
    if (outcome !== "playing") return;
    if (pendingSpoiler) return;
    pendingSpoiler = { side, v };
    updateUI();
    requestDraw();
  }

  /**
   * @param {number} w
   */
  function duplicatorRespond(w) {
    if (outcome !== "playing") return;
    if (!pendingSpoiler) return;
    const { side, v } = pendingSpoiler;
    const next = side === 0 ? { a: v, b: w } : { a: w, b: v };
    pairs.push(next);
    pendingSpoiler = null;
    roundsRemaining -= 1;
    if (!isPartialIso(graphs.A, graphs.B, pairs)) outcome = "spoiler_wins";
    if (outcome === "playing" && roundsRemaining === 0) outcome = "duplicator_wins";
    updateUI();
    requestDraw();
  }

  function autoRespond() {
    if (!pendingSpoiler) return;
    const n = graphs.A.n;
    const k = roundsRemaining - 1;
    const { side, v } = pendingSpoiler;

    let w;
    const useSolver = n <= 6 && k <= 5;
    if (useSolver) {
      const { bestResponse } = makeSolver(graphs.A, graphs.B);
      w = bestResponse(side, v, k, pairs);
    } else {
      w = greedyResponse(side, v);
    }
    duplicatorRespond(w);
  }

  async function solveFromStart() {
    const n = graphs.A.n;
    const k = roundsTotal;
    if (n > 6 || k > 5) {
      els.status.innerHTML =
        `<span class="warn">Solver is limited.</span> Use nodes ≤ 6 and rounds ≤ 5 for the full search.`;
      return;
    }
    els.status.innerHTML = `<span class="muted">Solving...</span> This is a small brute force search.`;
    await new Promise((r) => setTimeout(r, 10));

    const { canWin } = makeSolver(graphs.A, graphs.B);
    const ok = canWin(k, []);
    els.status.innerHTML = ok
      ? `<span class="good">Duplicator has a winning strategy.</span> Spoiler cannot force a break in ${k} rounds.`
      : `<span class="bad">Spoiler can force a win.</span> There is a break within ${k} rounds.`;
  }

  // Canvas rendering
  const ctx = els.canvas.getContext("2d", { alpha: true });
  if (!ctx) throw new Error("Canvas context not available");

  /** @type {number | null} */
  let raf = null;
  function requestDraw() {
    if (raf !== null) return;
    raf = requestAnimationFrame(() => {
      raf = null;
      draw();
    });
  }

  function resizeCanvasToDisplaySize() {
    const dpr = Math.max(1, Math.floor(window.devicePixelRatio || 1));
    const rect = els.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(360, Math.floor(rect.height));
    const cw = w * dpr;
    const ch = h * dpr;
    if (els.canvas.width !== cw || els.canvas.height !== ch) {
      els.canvas.width = cw;
      els.canvas.height = ch;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return true;
    }
    return false;
  }

  function layoutRects() {
    const rect = els.canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const pad = Math.max(14, Math.min(22, w * 0.03));
    const gap = Math.max(10, Math.min(18, w * 0.03));
    const innerW = w - pad * 2;
    const innerH = h - pad * 2;
    const sideW = (innerW - gap) / 2;
    const left = { x: pad, y: pad, w: sideW, h: innerH };
    const right = { x: pad + sideW + gap, y: pad, w: sideW, h: innerH };
    return { left, right, pad, gap };
  }

  /**
   * @param {{x:number,y:number,w:number,h:number}} r
   * @param {{x:number,y:number}} p
   */
  function toCanvasPoint(r, p) {
    return { x: r.x + p.x * r.w, y: r.y + p.y * r.h };
  }

  /**
   * @param {{x:number,y:number,w:number,h:number}} r
   * @param {{x:number,y:number}} p
   */
  function toNormPoint(r, p) {
    return { x: clamp01((p.x - r.x) / r.w), y: clamp01((p.y - r.y) / r.h) };
  }

  /**
   * @param {0|1} side
   * @param {number} node
   */
  function lastRoundForNode(side, node) {
    for (let i = pairs.length - 1; i >= 0; i--) {
      const p = pairs[i];
      const v = side === 0 ? p.a : p.b;
      if (v === node) return i;
    }
    if (pendingSpoiler) {
      if (side === pendingSpoiler.side && pendingSpoiler.v === node) return currentRoundIndex() - 1;
    }
    return -1;
  }

  function draw() {
    resizeCanvasToDisplaySize();
    const { left, right, gap } = layoutRects();
    const w = els.canvas.getBoundingClientRect().width;
    const h = els.canvas.getBoundingClientRect().height;

    ctx.clearRect(0, 0, w, h);

    // Separator
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = "rgba(231,236,245,0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(left.x + left.w + gap / 2, left.y);
    ctx.lineTo(left.x + left.w + gap / 2, left.y + left.h);
    ctx.stroke();
    ctx.restore();

    drawGraph(0, graphs.A, left, "A");
    drawGraph(1, graphs.B, right, "B");
  }

  /**
   * @param {0|1} side
   * @param {Graph} G
   * @param {{x:number,y:number,w:number,h:number}} r
   * @param {"A"|"B"} label
   */
  function drawGraph(side, G, r, label) {
    const n = G.n;
    const base = side === 0 ? "rgba(124,221,255,0.55)" : "rgba(116,240,180,0.55)";
    const edgeC = side === 0 ? "rgba(124,221,255,0.20)" : "rgba(116,240,180,0.20)";

    // Title
    ctx.save();
    ctx.fillStyle = "rgba(231,236,245,0.78)";
    ctx.font = "600 12px ui-sans-serif, system-ui, Segoe UI, Roboto, Helvetica, Arial";
    ctx.fillText(label, r.x + 10, r.y + 16);
    ctx.restore();

    const radius = Math.max(10, Math.min(18, Math.min(r.w, r.h) * 0.042));

    // Edges
    ctx.save();
    ctx.strokeStyle = edgeC;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!G.adj[i][j]) continue;
        const pi = toCanvasPoint(r, G.pos[i]);
        const pj = toCanvasPoint(r, G.pos[j]);
        ctx.beginPath();
        ctx.moveTo(pi.x, pi.y);
        ctx.lineTo(pj.x, pj.y);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Nodes
    for (let i = 0; i < n; i++) {
      const p = toCanvasPoint(r, G.pos[i]);
      const idx = lastRoundForNode(side, i);
      const color = idx >= 0 ? palette[idx % palette.length] : base;
      const isPending = pendingSpoiler && pendingSpoiler.side === side && pendingSpoiler.v === i;

      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.26)";
      ctx.beginPath();
      ctx.arc(p.x + 2, p.y + 2, radius + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = "rgba(15,23,42,0.95)";
      ctx.strokeStyle = color;
      ctx.lineWidth = isPending ? 4 : 2.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = "rgba(231,236,245,0.92)";
      ctx.font = "700 12px ui-sans-serif, system-ui, Segoe UI, Roboto, Helvetica, Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), p.x, p.y + 0.5);
      ctx.restore();
    }
  }

  // Interaction
  /** @type {{side:0|1, idx:number} | null} */
  let dragging = null;
  /** @type {{x:number,y:number} | null} */
  let dragOffset = null;

  function getPointerPos(ev) {
    const rect = els.canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  /**
   * @param {{x:number,y:number}} pt
   */
  function hitTest(pt) {
    const { left, right } = layoutRects();
    const trySide = (side, r, G) => {
      const radius = Math.max(10, Math.min(18, Math.min(r.w, r.h) * 0.042));
      let best = { idx: -1, d: Infinity };
      for (let i = 0; i < G.n; i++) {
        const p = toCanvasPoint(r, G.pos[i]);
        const dx = pt.x - p.x;
        const dy = pt.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d < best.d) best = { idx: i, d };
      }
      if (best.idx >= 0 && best.d <= radius + 6) return { side, idx: best.idx, r };
      return null;
    };
    return (
      trySide(0, left, graphs.A) ||
      trySide(1, right, graphs.B) ||
      null
    );
  }

  els.canvas.addEventListener("pointerdown", (ev) => {
    const pt = getPointerPos(ev);
    const hit = hitTest(pt);
    if (!hit) return;
    dragging = { side: hit.side, idx: hit.idx };
    const rects = layoutRects();
    const r = hit.side === 0 ? rects.left : rects.right;
    const G = hit.side === 0 ? graphs.A : graphs.B;
    const p = toCanvasPoint(r, G.pos[hit.idx]);
    dragOffset = { x: pt.x - p.x, y: pt.y - p.y };
    els.canvas.setPointerCapture(ev.pointerId);
  });

  els.canvas.addEventListener("pointermove", (ev) => {
    if (!dragging || !dragOffset) return;
    const pt = getPointerPos(ev);
    const rects = layoutRects();
    const r = dragging.side === 0 ? rects.left : rects.right;
    const G = dragging.side === 0 ? graphs.A : graphs.B;
    const target = { x: pt.x - dragOffset.x, y: pt.y - dragOffset.y };
    const norm = toNormPoint(r, target);
    G.pos[dragging.idx] = norm;
    requestDraw();
  });

  els.canvas.addEventListener("pointerup", (ev) => {
    if (!dragging) return;
    els.canvas.releasePointerCapture(ev.pointerId);
    dragging = null;
    dragOffset = null;
  });

  els.canvas.addEventListener("click", (ev) => {
    // Ignore click right after drag
    if (dragging) return;
    const pt = getPointerPos(ev);
    const hit = hitTest(pt);
    if (!hit) return;
    if (outcome !== "playing") return;

    if (!pendingSpoiler) {
      spoilerPick(hit.side, hit.idx);
      if (els.autoDup.checked) {
        autoRespond();
      }
      return;
    }

    // Duplicator's manual move must be on the opposite side.
    const neededSide = pendingSpoiler.side === 0 ? 1 : 0;
    if (hit.side !== neededSide) {
      els.status.innerHTML = `<span class="warn">Pick on the other side.</span> Duplicator must answer across the split.`;
      return;
    }
    duplicatorRespond(hit.idx);
  });

  // Controls
  function syncLabels() {
    els.roundsVal.textContent = els.rounds.value;
    els.nodesVal.textContent = els.nodes.value;
    els.pVal.textContent = String(parseFloat(els.p.value).toFixed(2));
  }

  els.rounds.addEventListener("input", () => {
    syncLabels();
    resetGame(true);
  });

  els.nodes.addEventListener("input", () => {
    syncLabels();
    initGraphs("random");
    resetGame(true);
  });

  els.p.addEventListener("input", () => {
    syncLabels();
    initGraphs("random");
    resetGame(true);
  });

  els.newRandom.addEventListener("click", () => {
    initGraphs("random");
    resetGame(true);
  });

  els.preset.addEventListener("click", () => {
    initGraphs("preset");
    resetGame(true);
  });

  els.swap.addEventListener("click", () => swapSides());
  els.resetGame.addEventListener("click", () => resetGame(true));

  els.autoDup.addEventListener("change", () => {
    updateUI();
    if (els.autoDup.checked && pendingSpoiler && outcome === "playing") autoRespond();
  });

  els.solve.addEventListener("click", () => {
    solveFromStart().catch(() => {
      els.status.innerHTML = `<span class="bad">Solver failed.</span> Reset and try again.`;
    });
  });

  // Resize
  const ro = new ResizeObserver(() => {
    requestDraw();
  });
  ro.observe(els.canvas);
  window.addEventListener("resize", () => requestDraw());

  // Boot
  syncLabels();
  initGraphs("random");
  resetGame(true);
  requestDraw();
})();

