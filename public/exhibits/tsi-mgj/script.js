(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
  const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: true }));

  const ui = {
    newBtn: /** @type {HTMLButtonElement} */ ($("#new")),
    resetBtn: /** @type {HTMLButtonElement} */ ($("#reset")),
    kRounds: /** @type {HTMLInputElement} */ ($("#kRounds")),
    kRoundsV: $("#kRoundsV"),
    nSize: /** @type {HTMLInputElement} */ ($("#nSize")),
    nSizeV: $("#nSizeV"),
    pEdge: /** @type {HTMLInputElement} */ ($("#pEdge")),
    pEdgeV: $("#pEdgeV"),
    labels: /** @type {HTMLInputElement} */ ($("#labels")),
    status: $("#status"),
  };

  const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  const TAU = Math.PI * 2;

  /** @param {number} a */
  const clamp01 = (a) => Math.max(0, Math.min(1, a));

  /** @param {number} n */
  const randInt = (n) => Math.floor(Math.random() * n);

  /** @param {number} a @param {number} b */
  const rand = (a, b) => a + Math.random() * (b - a);

  /** @param {string} s */
  const setStatus = (s) => {
    ui.status.textContent = s;
  };

  /** @typedef {{ n: number, adj: boolean[][] }} Graph */
  /** @typedef {{ x: number, y: number }} Vec */

  /** @param {number} n @param {number} p */
  function makeRandomGraph(n, p) {
    /** @type {boolean[][]} */
    const adj = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (Math.random() < p) {
          adj[i][j] = true;
          adj[j][i] = true;
        }
      }
    }
    return { n, adj };
  }

  /** @param {Graph} g @param {Vec} center @param {number} radius */
  function layoutCircle(g, center, radius) {
    /** @type {Vec[]} */
    const pts = [];
    const jitter = radius * 0.085;
    for (let i = 0; i < g.n; i++) {
      const t = (i / g.n) * TAU - Math.PI / 2;
      const r = radius + rand(-jitter, jitter);
      pts.push({
        x: center.x + Math.cos(t) * r,
        y: center.y + Math.sin(t) * r,
      });
    }
    return pts;
  }

  /**
   * @param {Graph} gA
   * @param {Graph} gB
   * @param {Int16Array} mapAtoB
   */
  function isPartialIsomorphism(gA, gB, mapAtoB) {
    const n = mapAtoB.length;
    // injection
    /** @type {Set<number>} */
    const seen = new Set();
    for (let i = 0; i < n; i++) {
      const bi = mapAtoB[i];
      if (bi < 0) continue;
      if (seen.has(bi)) return false;
      seen.add(bi);
    }
    for (let i = 0; i < n; i++) {
      const bi = mapAtoB[i];
      if (bi < 0) continue;
      for (let j = 0; j < n; j++) {
        const bj = mapAtoB[j];
        if (bj < 0) continue;
        if (gA.adj[i][j] !== gB.adj[bi][bj]) return false;
      }
    }
    return true;
  }

  /**
   * @param {Graph} gA
   * @param {Graph} gB
   * @param {Int16Array} mapAtoB
   * @param {Int16Array} mapBtoA
   * @param {"A"|"B"} fromSide
   * @param {number} fromIdx
   * @returns {{ forced: boolean, toIdx: number, ok: boolean }}
   */
  function forcedReply(gA, gB, mapAtoB, mapBtoA, fromSide, fromIdx) {
    if (fromSide === "A") {
      const mapped = mapAtoB[fromIdx];
      if (mapped >= 0) return { forced: true, toIdx: mapped, ok: true };
      return { forced: false, toIdx: -1, ok: true };
    }
    const mapped = mapBtoA[fromIdx];
    if (mapped >= 0) return { forced: true, toIdx: mapped, ok: true };
    return { forced: false, toIdx: -1, ok: true };
  }

  /**
   * Checks whether adding a new pair keeps the mapping consistent.
   * @param {Graph} gA
   * @param {Graph} gB
   * @param {Int16Array} mapAtoB
   * @param {number} aIdx
   * @param {number} bIdx
   */
  function canExtend(gA, gB, mapAtoB, aIdx, bIdx) {
    const n = mapAtoB.length;
    for (let i = 0; i < n; i++) {
      if (mapAtoB[i] === bIdx && i !== aIdx) return false;
    }
    const next = new Int16Array(mapAtoB);
    next[aIdx] = bIdx;
    return isPartialIsomorphism(gA, gB, next);
  }

  /**
   * @param {Graph} gA
   * @param {Graph} gB
   * @param {Int16Array} mapAtoB
   * @param {Int16Array} mapBtoA
   * @param {"A"|"B"} spoilerSide
   * @param {number} spoilerIdx
   * @returns {{ ok: boolean, aIdx: number, bIdx: number, reason?: string, replyIdx?: number }}
   */
  function chooseDuplicatorReply(gA, gB, mapAtoB, mapBtoA, spoilerSide, spoilerIdx) {
    // Forced when the chosen node is already pebbled.
    const forced = forcedReply(gA, gB, mapAtoB, mapBtoA, spoilerSide, spoilerIdx);
    if (forced.forced) {
      if (spoilerSide === "A") return { ok: true, aIdx: spoilerIdx, bIdx: forced.toIdx, replyIdx: forced.toIdx };
      return { ok: true, aIdx: forced.toIdx, bIdx: spoilerIdx, replyIdx: forced.toIdx };
    }

    // Otherwise we pick a fresh vertex on the other side.
    let aChosen = -1;
    let bChosen = -1;
    if (spoilerSide === "A") {
      aChosen = spoilerIdx;
    } else {
      bChosen = spoilerIdx;
    }

    /** @type {number[]} */
    const candidates = [];
    const n = mapAtoB.length;
    if (spoilerSide === "A") {
      for (let b = 0; b < n; b++) if (mapBtoA[b] < 0) candidates.push(b);
    } else {
      for (let a = 0; a < n; a++) if (mapAtoB[a] < 0) candidates.push(a);
    }

    if (candidates.length === 0) {
      return { ok: false, aIdx: -1, bIdx: -1, reason: "No unused vertices left to answer." };
    }

    /** @param {Int16Array} mAtoB @param {Int16Array} mBtoA */
    const scoreState = (mAtoB, mBtoA) => {
      // Count how many spoiler clicks next have at least one legal reply.
      let okMoves = 0;
      for (let s = 0; s < 2; s++) {
        const side = s === 0 ? "A" : "B";
        for (let i = 0; i < n; i++) {
          if (side === "A" && mAtoB[i] >= 0) {
            okMoves++;
            continue;
          }
          if (side === "B" && mBtoA[i] >= 0) {
            okMoves++;
            continue;
          }
          // Need a fresh answer.
          let has = false;
          if (side === "A") {
            for (let b = 0; b < n; b++) {
              if (mBtoA[b] >= 0) continue;
              if (!canExtend(gA, gB, mAtoB, i, b)) continue;
              has = true;
              break;
            }
          } else {
            for (let a = 0; a < n; a++) {
              if (mAtoB[a] >= 0) continue;
              if (!canExtend(gA, gB, mAtoB, a, i)) continue;
              has = true;
              break;
            }
          }
          if (has) okMoves++;
        }
      }
      return okMoves;
    };

    /** @type {{ pick: number, score: number }[]} */
    const scored = [];
    for (const cand of candidates) {
      if (spoilerSide === "A") {
        if (!canExtend(gA, gB, mapAtoB, aChosen, cand)) continue;
        const nextA = new Int16Array(mapAtoB);
        const nextB = new Int16Array(mapBtoA);
        nextA[aChosen] = cand;
        nextB[cand] = aChosen;
        scored.push({ pick: cand, score: scoreState(nextA, nextB) });
      } else {
        if (!canExtend(gA, gB, mapAtoB, cand, bChosen)) continue;
        const nextA = new Int16Array(mapAtoB);
        const nextB = new Int16Array(mapBtoA);
        nextA[cand] = bChosen;
        nextB[bChosen] = cand;
        scored.push({ pick: cand, score: scoreState(nextA, nextB) });
      }
    }

    if (scored.length === 0) {
      return { ok: false, aIdx: -1, bIdx: -1, reason: "No reply preserves adjacency for the pebbled nodes." };
    }

    scored.sort((x, y) => y.score - x.score);
    const best = scored[0].score;
    const bestCands = scored.filter((s) => s.score === best);
    const chosen = bestCands[randInt(bestCands.length)].pick;

    if (spoilerSide === "A") {
      return { ok: true, aIdx: aChosen, bIdx: chosen, replyIdx: chosen };
    }
    return { ok: true, aIdx: chosen, bIdx: bChosen, replyIdx: chosen };
  }

  /** @typedef {{ gA: Graph, gB: Graph, ptsA: Vec[], ptsB: Vec[], mapAtoB: Int16Array, mapBtoA: Int16Array, round: number, k: number, spoilerLast?: { side:"A"|"B", idx:number }, dupLast?: { side:"A"|"B", idx:number }, outcome: "playing"|"spoiler"|"duplicator" }} Game */

  /** @type {Game} */
  const game = {
    gA: makeRandomGraph(8, 0.30),
    gB: makeRandomGraph(8, 0.30),
    ptsA: [],
    ptsB: [],
    mapAtoB: new Int16Array(8).fill(-1),
    mapBtoA: new Int16Array(8).fill(-1),
    round: 0,
    k: 5,
    outcome: "playing",
  };

  const view = {
    w: 0,
    h: 0,
    dpr: 1,
    t0: performance.now(),
    showLabels: true,
    edgeP: 0.3,
  };

  function syncSliders() {
    ui.kRoundsV.textContent = String(game.k);
    ui.nSizeV.textContent = String(game.gA.n);
    ui.pEdgeV.textContent = view.edgeP.toFixed(2);
  }

  function resize() {
    const dpr = DPR();
    const w = Math.floor(window.innerWidth);
    const h = Math.floor(window.innerHeight);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    view.w = w;
    view.h = h;
    view.dpr = dpr;

    const pad = Math.max(70, Math.min(110, Math.min(w, h) * 0.12));
    const left = { x: w * 0.28, y: h * 0.46 };
    const right = { x: w * 0.72, y: h * 0.46 };
    const r = Math.max(70, Math.min((Math.min(w, h) - pad) * 0.33, 210));
    game.ptsA = layoutCircle(game.gA, left, r);
    game.ptsB = layoutCircle(game.gB, right, r);
  }

  function newGraphs(n, p) {
    game.gA = makeRandomGraph(n, p);
    game.gB = makeRandomGraph(n, p);
    game.mapAtoB = new Int16Array(n).fill(-1);
    game.mapBtoA = new Int16Array(n).fill(-1);
    game.round = 0;
    game.outcome = "playing";
    game.spoilerLast = undefined;
    game.dupLast = undefined;
    resize();
    setStatus(`Round 1 of ${game.k}. Your move: pick a node in A or B.`);
  }

  function resetGame() {
    const n = game.gA.n;
    game.mapAtoB = new Int16Array(n).fill(-1);
    game.mapBtoA = new Int16Array(n).fill(-1);
    game.round = 0;
    game.outcome = "playing";
    game.spoilerLast = undefined;
    game.dupLast = undefined;
    setStatus(`Round 1 of ${game.k}. Your move: pick a node in A or B.`);
  }

  /**
   * @param {number} x
   * @param {number} y
   * @returns {{ side: "A"|"B", idx: number } | null}
   */
  function hitTest(x, y) {
    const r = 16;
    let best = null;
    let bestD2 = Infinity;
    for (let i = 0; i < game.ptsA.length; i++) {
      const p = game.ptsA[i];
      const dx = x - p.x;
      const dy = y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < r * r && d2 < bestD2) {
        bestD2 = d2;
        best = { side: "A", idx: i };
      }
    }
    for (let i = 0; i < game.ptsB.length; i++) {
      const p = game.ptsB[i];
      const dx = x - p.x;
      const dy = y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < r * r && d2 < bestD2) {
        bestD2 = d2;
        best = { side: "B", idx: i };
      }
    }
    return best;
  }

  /**
   * @param {"A"|"B"} spoilerSide
   * @param {number} spoilerIdx
   */
  function playRound(spoilerSide, spoilerIdx) {
    if (game.outcome !== "playing") return;
    const n = game.gA.n;
    if (spoilerIdx < 0 || spoilerIdx >= n) return;

    game.spoilerLast = { side: spoilerSide, idx: spoilerIdx };
    game.dupLast = undefined;

    const reply = chooseDuplicatorReply(game.gA, game.gB, game.mapAtoB, game.mapBtoA, spoilerSide, spoilerIdx);
    if (!reply.ok) {
      game.outcome = "spoiler";
      setStatus(`You win. Duplicator cannot answer. ${reply.reason || ""}`.trim());
      return;
    }

    // Apply mapping update.
    const nextA = new Int16Array(game.mapAtoB);
    const nextB = new Int16Array(game.mapBtoA);
    nextA[reply.aIdx] = reply.bIdx;
    nextB[reply.bIdx] = reply.aIdx;

    if (!isPartialIsomorphism(game.gA, game.gB, nextA)) {
      // Defensive. This should not happen.
      game.outcome = "spoiler";
      setStatus("You win. A mismatch was forced.");
      return;
    }

    game.mapAtoB = nextA;
    game.mapBtoA = nextB;
    game.dupLast = spoilerSide === "A" ? { side: "B", idx: reply.bIdx } : { side: "A", idx: reply.aIdx };

    game.round++;
    if (game.round >= game.k) {
      game.outcome = "duplicator";
      setStatus(`Duplicator wins. ${game.k} rounds survived.`);
      return;
    }
    setStatus(`Round ${game.round + 1} of ${game.k}. Your move: pick a node in A or B.`);
  }

  function draw(now) {
    const t = (now - view.t0) / 1000;
    const dpr = view.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, view.w, view.h);

    // Soft haze.
    const haze = ctx.createRadialGradient(view.w * 0.5, view.h * 0.35, 40, view.w * 0.5, view.h * 0.35, Math.max(view.w, view.h) * 0.75);
    haze.addColorStop(0, "rgba(124,240,255,0.06)");
    haze.addColorStop(0.5, "rgba(255,124,200,0.04)");
    haze.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, view.w, view.h);

    // Divider label.
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(view.w * 0.5, 0);
    ctx.lineTo(view.w * 0.5, view.h);
    ctx.stroke();
    ctx.restore();

    // Graphs
    drawGraph(game.gA, game.ptsA, "A", t);
    drawGraph(game.gB, game.ptsB, "B", t);

    // Mapping lines
    drawMappings(t);
  }

  /**
   * @param {Graph} g
   * @param {Vec[]} pts
   * @param {"A"|"B"} side
   * @param {number} t
   */
  function drawGraph(g, pts, side, t) {
    const accent = side === "A" ? "rgba(124,240,255," : "rgba(255,124,200,";
    const edgeAlpha = 0.16;
    const n = g.n;

    // Edges
    ctx.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!g.adj[i][j]) continue;
        const a = pts[i];
        const b = pts[j];
        const pulse = 0.04 * Math.sin(t * 1.3 + (i + j) * 0.9);
        ctx.strokeStyle = `${accent}${clamp01(edgeAlpha + pulse)})`;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    // Nodes
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const isSpoiler = game.spoilerLast && game.spoilerLast.side === side && game.spoilerLast.idx === i;
      const isDup = game.dupLast && game.dupLast.side === side && game.dupLast.idx === i;

      const mapped =
        side === "A" ? game.mapAtoB[i] >= 0 : game.mapBtoA[i] >= 0;

      const baseR = 10.5;
      const wobble = 0.9 * Math.sin(t * 2.2 + i * 1.1);
      const r = baseR + wobble * 0.35;

      // Outer glow
      ctx.save();
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 26);
      const a0 = mapped ? 0.14 : 0.08;
      glow.addColorStop(0, `${accent}${a0})`);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 26, 0, TAU);
      ctx.fill();
      ctx.restore();

      // Node body
      ctx.fillStyle = mapped ? "rgba(10,10,28,0.95)" : "rgba(8,8,22,0.92)";
      ctx.strokeStyle = mapped ? `${accent}0.78)` : `${accent}0.42)`;
      ctx.lineWidth = mapped ? 1.6 : 1.2;

      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fill();
      ctx.stroke();

      // Highlight for last moves
      if (isSpoiler || isDup) {
        ctx.save();
        ctx.lineWidth = 2.3;
        const col = isSpoiler ? "rgba(255, 209, 102, 0.92)" : "rgba(124, 255, 170, 0.92)";
        ctx.strokeStyle = col;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 5.2 + 1.2 * Math.sin(t * 5 + i), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      if (view.showLabels) {
        ctx.save();
        ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono','Courier New', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "rgba(232,232,237,0.92)";
        ctx.fillText(String(i + 1), p.x, p.y + 0.5);
        ctx.restore();
      }
    }

    // Side label
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono','Courier New', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(232,232,237,0.8)";
    const cx = side === "A" ? view.w * 0.28 : view.w * 0.72;
    const cy = view.h * 0.13;
    ctx.fillText(side === "A" ? "Structure A" : "Structure B", cx, cy);
    ctx.restore();
  }

  function drawMappings(t) {
    const n = game.gA.n;
    const mix = 0.55 + 0.08 * Math.sin(t * 1.7);
    ctx.save();
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = 0.65;
    for (let a = 0; a < n; a++) {
      const b = game.mapAtoB[a];
      if (b < 0) continue;
      const pA = game.ptsA[a];
      const pB = game.ptsB[b];
      const grad = ctx.createLinearGradient(pA.x, pA.y, pB.x, pB.y);
      grad.addColorStop(0, `rgba(124,240,255,${mix})`);
      grad.addColorStop(1, `rgba(255,124,200,${mix})`);
      ctx.strokeStyle = grad;
      ctx.beginPath();
      const mx = (pA.x + pB.x) * 0.5;
      const my = (pA.y + pB.y) * 0.5 - 20;
      ctx.moveTo(pA.x, pA.y);
      ctx.quadraticCurveTo(mx, my, pB.x, pB.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function onPointer(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hit = hitTest(x, y);
    if (!hit) return;
    playRound(hit.side, hit.idx);
  }

  function init() {
    view.edgeP = parseFloat(ui.pEdge.value);
    game.k = parseInt(ui.kRounds.value, 10);
    view.showLabels = ui.labels.checked;

    ui.kRounds.addEventListener("input", () => {
      game.k = parseInt(ui.kRounds.value, 10);
      ui.kRoundsV.textContent = String(game.k);
      if (game.outcome === "playing") {
        setStatus(`Round ${Math.min(game.round + 1, game.k)} of ${game.k}. Your move: pick a node in A or B.`);
      }
    });

    ui.nSize.addEventListener("input", () => {
      ui.nSizeV.textContent = ui.nSize.value;
    });

    ui.pEdge.addEventListener("input", () => {
      view.edgeP = parseFloat(ui.pEdge.value);
      ui.pEdgeV.textContent = view.edgeP.toFixed(2);
    });

    ui.labels.addEventListener("change", () => {
      view.showLabels = ui.labels.checked;
    });

    ui.newBtn.addEventListener("click", () => {
      const n = parseInt(ui.nSize.value, 10);
      const p = parseFloat(ui.pEdge.value);
      newGraphs(n, p);
      syncSliders();
    });

    ui.resetBtn.addEventListener("click", () => {
      resetGame();
    });

    window.addEventListener("resize", resize, { passive: true });
    canvas.addEventListener("pointerdown", onPointer, { passive: true });

    window.addEventListener("keydown", (e) => {
      if (e.key === "n" || e.key === "N") ui.newBtn.click();
      if (e.key === "r" || e.key === "R") ui.resetBtn.click();
      if (e.key === "l" || e.key === "L") {
        ui.labels.checked = !ui.labels.checked;
        view.showLabels = ui.labels.checked;
      }
    });

    resize();
    syncSliders();
    setStatus(`Round 1 of ${game.k}. Your move: pick a node in A or B.`);
    requestAnimationFrame(loop);
  }

  /** @param {number} now */
  function loop(now) {
    draw(now);
    requestAnimationFrame(loop);
  }

  init();
})();
