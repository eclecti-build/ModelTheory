(() => {
  "use strict";

  const el = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const ui = {
    canvas: /** @type {HTMLCanvasElement} */ (el("canvas")),
    nodes: /** @type {HTMLInputElement} */ (el("nodes")),
    density: /** @type {HTMLInputElement} */ (el("density")),
    rounds: /** @type {HTMLInputElement} */ (el("rounds")),
    nodesVal: el("nodesVal"),
    densityVal: el("densityVal"),
    roundsVal: el("roundsVal"),
    newGame: /** @type {HTMLButtonElement} */ (el("newGame")),
    restart: /** @type {HTMLButtonElement} */ (el("restart")),
    undo: /** @type {HTMLButtonElement} */ (el("undo")),
    labels: /** @type {HTMLInputElement} */ (el("labels")),
    editMode: /** @type {HTMLInputElement} */ (el("editMode")),
    status: el("status"),
    mapping: el("mapping"),
  };

  /** @returns {number} [0,1) */
  function rand() {
    return Math.random();
  }

  /**
   * @param {number} n
   * @param {number} p
   */
  function makeGraph(n, p) {
    /** @type {boolean[][]} */
    const adj = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const has = rand() < p;
        adj[i][j] = has;
        adj[j][i] = has;
      }
    }
    return { n, adj };
  }

  /**
   * @param {{n:number, adj:boolean[][]}} g
   * @param {number} i
   * @returns {number}
   */
  function degree(g, i) {
    let d = 0;
    for (let j = 0; j < g.n; j++) if (g.adj[i][j]) d++;
    return d;
  }

  /**
   * @param {{n:number, adj:boolean[][]}} g
   * @param {number} a
   * @param {number} b
   */
  function toggleEdge(g, a, b) {
    if (a === b) return;
    const v = !g.adj[a][b];
    g.adj[a][b] = v;
    g.adj[b][a] = v;
  }

  /**
   * @param {{n:number, adj:boolean[][]}} g
   * @param {number} a
   * @param {number} b
   * @returns {boolean}
   */
  function edge(g, a, b) {
    return g.adj[a][b];
  }

  /**
   * A move produces a pair (l,r). `moveSide` records where Spoiler played.
   * @typedef {{l:number, r:number, moveSide:"L"|"R"}} Pair
   */

  const state = {
    n: 9,
    p: 0.28,
    k: 6,
    L: makeGraph(9, 0.28),
    R: makeGraph(9, 0.28),
    /** @type {Pair[]} */
    pairs: [],
    alive: true,
    editMode: false,
    showLabels: true,
    /** @type {{side:"L"|"R", idx:number} | null} */
    hover: null,
    /** @type {{side:"L"|"R", idx:number} | null} */
    pendingEdgePick: null,
    message: "Ready.",
  };

  /** @returns {{usedL:Set<number>, usedR:Set<number>}} */
  function usedSets() {
    const usedL = new Set();
    const usedR = new Set();
    for (const p of state.pairs) {
      usedL.add(p.l);
      usedR.add(p.r);
    }
    return { usedL, usedR };
  }

  /** @returns {boolean} */
  function checkPartialIso() {
    for (let a = 0; a < state.pairs.length; a++) {
      for (let b = a + 1; b < state.pairs.length; b++) {
        const pa = state.pairs[a];
        const pb = state.pairs[b];
        const eL = edge(state.L, pa.l, pb.l);
        const eR = edge(state.R, pa.r, pb.r);
        if (eL !== eR) return false;
      }
    }
    return true;
  }

  /**
   * @param {"L"|"R"} moveSide
   * @param {number} spoilerIdx
   * @returns {number}
   */
  function duplicatorPick(moveSide, spoilerIdx) {
    const { usedL, usedR } = usedSets();
    const targetGraph = moveSide === "L" ? state.R : state.L;
    const sourceGraph = moveSide === "L" ? state.L : state.R;
    const targetUsed = moveSide === "L" ? usedR : usedL;

    /** @type {number[]} */
    const sig = [];
    for (const pair of state.pairs) {
      if (moveSide === "L") sig.push(edge(sourceGraph, spoilerIdx, pair.l) ? 1 : 0);
      else sig.push(edge(sourceGraph, spoilerIdx, pair.r) ? 1 : 0);
    }

    const degSrc = degree(sourceGraph, spoilerIdx);

    /** @type {{idx:number, score:number, mismatches:number}[]} */
    const candidates = [];
    for (let cand = 0; cand < targetGraph.n; cand++) {
      if (targetUsed.has(cand)) continue;
      let mismatches = 0;
      for (let i = 0; i < state.pairs.length; i++) {
        const pair = state.pairs[i];
        const want = sig[i];
        const got = moveSide === "L"
          ? edge(targetGraph, cand, pair.r) ? 1 : 0
          : edge(targetGraph, cand, pair.l) ? 1 : 0;
        if (got !== want) mismatches++;
      }
      const d = degree(targetGraph, cand);
      const score = mismatches * 100 + Math.abs(d - degSrc);
      candidates.push({ idx: cand, score, mismatches });
    }

    candidates.sort((a, b) => a.score - b.score || a.idx - b.idx);
    return candidates.length ? candidates[0].idx : 0;
  }

  /**
   * @param {"L"|"R"} side
   * @param {number} idx
   */
  function playMove(side, idx) {
    if (!state.alive) {
      state.message = "Game over. Restart rounds or start a new pair.";
      return;
    }
    if (state.pairs.length >= state.k) {
      state.message = "No rounds left. Restart rounds or start a new pair.";
      return;
    }

    const { usedL, usedR } = usedSets();
    if (side === "L" && usedL.has(idx)) {
      state.message = "That left node is already used in the mapping.";
      return;
    }
    if (side === "R" && usedR.has(idx)) {
      state.message = "That right node is already used in the mapping.";
      return;
    }

    const reply = duplicatorPick(side, idx);
    if (side === "L") {
      if (usedR.has(reply)) {
        state.message = "Duplicator had no unused reply. Restart rounds.";
        state.alive = false;
        return;
      }
      state.pairs.push({ l: idx, r: reply, moveSide: "L" });
    } else {
      if (usedL.has(reply)) {
        state.message = "Duplicator had no unused reply. Restart rounds.";
        state.alive = false;
        return;
      }
      state.pairs.push({ l: reply, r: idx, moveSide: "R" });
    }

    state.alive = checkPartialIso();
    if (!state.alive) {
      state.message = `Spoiler found a difference on round ${state.pairs.length}.`;
    } else if (state.pairs.length >= state.k) {
      state.message = `Duplicator survived ${state.k} rounds.`;
    } else {
      state.message = `Round ${state.pairs.length} complete.`;
    }
  }

  function undoMove() {
    if (!state.pairs.length) return;
    state.pairs.pop();
    state.alive = checkPartialIso();
    state.message = state.pairs.length ? `Back to round ${state.pairs.length}.` : "Ready.";
  }

  function restartRounds() {
    state.pairs = [];
    state.alive = true;
    state.pendingEdgePick = null;
    state.message = "Rounds restarted.";
  }

  function newPair() {
    state.L = makeGraph(state.n, state.p);
    state.R = makeGraph(state.n, state.p);
    state.pairs = [];
    state.alive = true;
    state.pendingEdgePick = null;
    state.message = "New pair generated.";
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} x
   * @param {number} y
   * @param {number} r
   * @param {string} fill
   * @param {string} stroke
   * @param {number} strokeW
   */
  function dot(ctx, x, y, r, fill, stroke, strokeW) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = strokeW;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }

  /**
   * @param {number} cx
   * @param {number} cy
   * @param {number} radius
   * @param {number} n
   */
  function circleLayout(cx, cy, radius, n) {
    const pts = [];
    const start = -Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const t = start + (i * 2 * Math.PI) / n;
      pts.push({ x: cx + Math.cos(t) * radius, y: cy + Math.sin(t) * radius });
    }
    return pts;
  }

  /**
   * @param {{x:number, y:number}} p
   * @param {{x:number, y:number}} q
   */
  function dist2(p, q) {
    const dx = p.x - q.x;
    const dy = p.y - q.y;
    return dx * dx + dy * dy;
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {Array<{x:number,y:number}>} pts
   * @param {number} hitR
   * @returns {number}
   */
  function pickNode(x, y, pts, hitR) {
    const q = { x, y };
    const r2 = hitR * hitR;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const d = dist2(pts[i], q);
      if (d <= r2 && d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /**
   * @param {number} w
   * @param {number} h
   */
  function render(w, h) {
    const ctx = /** @type {CanvasRenderingContext2D} */ (ui.canvas.getContext("2d"));
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);

    const pad = 26;
    const gap = 40;
    const left = { x: pad, y: pad + 8, w: (w - pad * 2 - gap) / 2, h: h - pad * 2 - 10 };
    const right = { x: left.x + left.w + gap, y: left.y, w: left.w, h: left.h };

    const n = state.n;
    const r = Math.min(left.w, left.h) * 0.36;
    const Lpts = circleLayout(left.x + left.w / 2, left.y + left.h / 2, r, n);
    const Rpts = circleLayout(right.x + right.w / 2, right.y + right.h / 2, r, n);

    const hover = state.hover;
    const { usedL, usedR } = usedSets();

    /** @type {Map<number, "spoiler"|"dup">} */
    const roleL = new Map();
    /** @type {Map<number, "spoiler"|"dup">} */
    const roleR = new Map();
    for (const [i, pair] of state.pairs.entries()) {
      if (pair.moveSide === "L") {
        roleL.set(pair.l, "spoiler");
        roleR.set(pair.r, "dup");
      } else {
        roleR.set(pair.r, "spoiler");
        roleL.set(pair.l, "dup");
      }
    }

    // Mapping lines (faint)
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = "#8aa4ff";
    for (const pair of state.pairs) {
      const a = Lpts[pair.l];
      const b = Rpts[pair.r];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      const mx = (a.x + b.x) / 2;
      ctx.bezierCurveTo(mx, a.y, mx, b.y, b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();

    // Edges
    function drawEdges(g, pts, alpha, warm) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = warm ? "rgba(123,247,217,.45)" : "rgba(138,164,255,.38)";
      for (let i = 0; i < g.n; i++) {
        for (let j = i + 1; j < g.n; j++) {
          if (!g.adj[i][j]) continue;
          const a = pts[i], b = pts[j];
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    drawEdges(state.L, Lpts, 0.45, true);
    drawEdges(state.R, Rpts, 0.42, false);

    // Separator glow
    ctx.save();
    const sx = left.x + left.w + gap / 2;
    const grad = ctx.createLinearGradient(sx, 0, sx, h);
    grad.addColorStop(0, "rgba(138,164,255,.0)");
    grad.addColorStop(0.2, "rgba(138,164,255,.08)");
    grad.addColorStop(0.8, "rgba(123,247,217,.08)");
    grad.addColorStop(1, "rgba(123,247,217,.0)");
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, left.y - 8);
    ctx.lineTo(sx, left.y + left.h + 8);
    ctx.stroke();
    ctx.restore();

    // Nodes
    const baseR = clamp(Math.min(left.w, left.h) * 0.032, 10, 18);
    const hitR = baseR * 1.45;

    function drawNodes(side, pts, used, roleMap) {
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const usedHere = used.has(i);
        const role = roleMap.get(i) || "dup";
        const isHover = hover && hover.side === side && hover.idx === i;
        const isPending =
          state.pendingEdgePick && state.pendingEdgePick.side === side && state.pendingEdgePick.idx === i;

        let fill = "rgba(233,233,243,.10)";
        let stroke = "rgba(166,167,192,.35)";
        let sw = 1.2;

        if (usedHere) {
          if (role === "spoiler") {
            fill = "rgba(138,164,255,.26)";
            stroke = "rgba(138,164,255,.85)";
          } else {
            fill = "rgba(123,247,217,.20)";
            stroke = "rgba(123,247,217,.85)";
          }
          sw = 1.6;
        }
        if (!state.alive && usedHere) {
          stroke = "rgba(255,107,139,.95)";
          fill = "rgba(255,107,139,.20)";
        }
        if (isPending) {
          stroke = "rgba(255,230,132,.95)";
          fill = "rgba(255,230,132,.18)";
          sw = 2.0;
        }
        if (isHover) {
          sw = Math.max(sw, 2.1);
          stroke = "rgba(233,233,243,.92)";
          fill = "rgba(233,233,243,.14)";
        }

        dot(ctx, p.x, p.y, baseR, fill, stroke, sw);

        if (state.showLabels) {
          ctx.save();
          ctx.font = `12px ${getComputedStyle(document.documentElement).getPropertyValue("--mono") || "monospace"}`;
          ctx.fillStyle = "rgba(233,233,243,.85)";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(i), p.x, p.y);
          ctx.restore();
        }
      }
    }

    drawNodes("L", Lpts, usedL, roleL);
    drawNodes("R", Rpts, usedR, roleR);

    // Store layout for hit testing.
    lastLayout = { w, h, left, right, Lpts, Rpts, hitR };
  }

  /** @type {null | {w:number,h:number,left:any,right:any,Lpts:any[],Rpts:any[],hitR:number}} */
  let lastLayout = null;

  function setStatus() {
    const round = state.pairs.length;
    const head = state.alive ? "alive" : "broken";
    const tail = round >= state.k ? "done" : `${round}/${state.k}`;
    const mode = state.editMode ? "edit edges on" : "play mode";
    ui.status.textContent = `${state.message}  [${head}, ${tail}, ${mode}]`;
  }

  function setMapping() {
    if (!state.pairs.length) {
      ui.mapping.textContent = "No nodes chosen yet.";
      return;
    }
    const lines = [];
    for (let i = 0; i < state.pairs.length; i++) {
      const p = state.pairs[i];
      const who = p.moveSide === "L" ? "Spoiler left" : "Spoiler right";
      lines.push(`${i + 1}) L${p.l}  ↔  R${p.r}   (${who})`);
    }
    ui.mapping.textContent = lines.join("\n");
  }

  function syncUI() {
    ui.nodes.value = String(state.n);
    ui.density.value = String(Math.round(state.p * 100));
    ui.rounds.value = String(state.k);
    ui.labels.checked = state.showLabels;
    ui.editMode.checked = state.editMode;

    ui.nodesVal.textContent = String(state.n);
    ui.densityVal.textContent = state.p.toFixed(2);
    ui.roundsVal.textContent = String(state.k);

    ui.undo.disabled = state.pairs.length === 0;

    setStatus();
    setMapping();
  }

  let needsDraw = true;
  function invalidate() {
    needsDraw = true;
  }

  function resizeCanvas() {
    const rect = ui.canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    ui.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    ui.canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    const ctx = ui.canvas.getContext("2d");
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    invalidate();
  }

  function tick() {
    if (needsDraw) {
      needsDraw = false;
      const rect = ui.canvas.getBoundingClientRect();
      render(rect.width, rect.height);
    }
    requestAnimationFrame(tick);
  }

  /** @param {PointerEvent} ev */
  function onPointerMove(ev) {
    if (!lastLayout) return;
    const rect = ui.canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;

    const isLeft = x < lastLayout.left.x + lastLayout.left.w;
    const isRight = x > lastLayout.right.x;
    let hover = null;
    if (isLeft) {
      const idx = pickNode(x, y, lastLayout.Lpts, lastLayout.hitR);
      if (idx >= 0) hover = { side: "L", idx };
    } else if (isRight) {
      const idx = pickNode(x, y, lastLayout.Rpts, lastLayout.hitR);
      if (idx >= 0) hover = { side: "R", idx };
    }

    const changed =
      (!hover && state.hover) ||
      (hover && (!state.hover || hover.side !== state.hover.side || hover.idx !== state.hover.idx));
    if (changed) {
      state.hover = hover;
      invalidate();
    }
  }

  /** @param {PointerEvent} ev */
  function onPointerLeave() {
    if (state.hover) {
      state.hover = null;
      invalidate();
    }
  }

  /** @param {PointerEvent} ev */
  function onClick(ev) {
    if (!lastLayout) return;
    const rect = ui.canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const isLeft = x < lastLayout.left.x + lastLayout.left.w;
    const isRight = x > lastLayout.right.x;
    if (!isLeft && !isRight) return;
    const side = isLeft ? "L" : "R";
    const idx = isLeft
      ? pickNode(x, y, lastLayout.Lpts, lastLayout.hitR)
      : pickNode(x, y, lastLayout.Rpts, lastLayout.hitR);
    if (idx < 0) return;

    if (state.editMode) {
      if (!state.pendingEdgePick) {
        state.pendingEdgePick = { side, idx };
        state.message = `${side}${idx} selected. Pick another node in the same graph.`;
      } else {
        const a = state.pendingEdgePick;
        if (a.side !== side) {
          state.pendingEdgePick = { side, idx };
          state.message = `${side}${idx} selected. Pick another node in the same graph.`;
        } else if (a.idx === idx) {
          state.pendingEdgePick = null;
          state.message = "Edge pick cleared.";
        } else {
          const g = side === "L" ? state.L : state.R;
          toggleEdge(g, a.idx, idx);
          state.pendingEdgePick = null;
          state.alive = checkPartialIso();
          state.message = state.alive ? "Edge toggled." : "Edge toggled. The mapping is now broken.";
        }
      }
      syncUI();
      invalidate();
      return;
    }

    playMove(side, idx);
    syncUI();
    invalidate();
  }

  function wire() {
    ui.nodes.addEventListener("input", () => {
      state.n = Number(ui.nodes.value);
      ui.nodesVal.textContent = String(state.n);
    });
    ui.nodes.addEventListener("change", () => {
      state.n = Number(ui.nodes.value);
      newPair();
      syncUI();
      resizeCanvas();
    });

    ui.density.addEventListener("input", () => {
      state.p = Number(ui.density.value) / 100;
      ui.densityVal.textContent = state.p.toFixed(2);
    });
    ui.density.addEventListener("change", () => {
      state.p = Number(ui.density.value) / 100;
      newPair();
      syncUI();
      resizeCanvas();
    });

    ui.rounds.addEventListener("input", () => {
      state.k = Number(ui.rounds.value);
      ui.roundsVal.textContent = String(state.k);
      ui.undo.disabled = state.pairs.length === 0;
      setStatus();
      setMapping();
    });
    ui.rounds.addEventListener("change", () => {
      state.k = Number(ui.rounds.value);
      restartRounds();
      syncUI();
      invalidate();
    });

    ui.newGame.addEventListener("click", () => {
      newPair();
      syncUI();
      invalidate();
    });
    ui.restart.addEventListener("click", () => {
      restartRounds();
      syncUI();
      invalidate();
    });
    ui.undo.addEventListener("click", () => {
      undoMove();
      syncUI();
      invalidate();
    });

    ui.labels.addEventListener("change", () => {
      state.showLabels = ui.labels.checked;
      syncUI();
      invalidate();
    });

    ui.editMode.addEventListener("change", () => {
      state.editMode = ui.editMode.checked;
      state.pendingEdgePick = null;
      state.message = state.editMode ? "Edit edges is on." : "Play mode is on.";
      syncUI();
      invalidate();
    });

    ui.canvas.addEventListener("pointermove", onPointerMove);
    ui.canvas.addEventListener("pointerleave", onPointerLeave);
    ui.canvas.addEventListener("click", onClick);

    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => resizeCanvas());
      ro.observe(ui.canvas);
    }
    window.addEventListener("resize", resizeCanvas, { passive: true });
  }

  function init() {
    state.n = Number(ui.nodes.value);
    state.p = Number(ui.density.value) / 100;
    state.k = Number(ui.rounds.value);
    state.showLabels = ui.labels.checked;
    state.editMode = ui.editMode.checked;

    newPair();
    syncUI();
    wire();
    resizeCanvas();
    tick();
  }

  init();
})();
