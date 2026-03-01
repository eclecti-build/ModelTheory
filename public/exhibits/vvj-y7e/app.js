(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
  const byId = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

  const els = {
    n: /** @type {HTMLInputElement} */ (byId("n")),
    nOut: byId("nOut"),
    p: /** @type {HTMLInputElement} */ (byId("p")),
    pOut: byId("pOut"),
    k: /** @type {HTMLInputElement} */ (byId("k")),
    kOut: byId("kOut"),
    seed: /** @type {HTMLInputElement} */ (byId("seed")),
    randomSeed: /** @type {HTMLButtonElement} */ (byId("randomSeed")),
    regenerate: /** @type {HTMLButtonElement} */ (byId("regenerate")),
    resetGame: /** @type {HTMLButtonElement} */ (byId("resetGame")),
    labels: /** @type {HTMLInputElement} */ (byId("labels")),
    hints: /** @type {HTMLInputElement} */ (byId("hints")),
    statusLine: byId("statusLine"),
    statusMeta: byId("statusMeta"),
    hintA: byId("hintA"),
    hintB: byId("hintB"),
    canvasA: /** @type {HTMLCanvasElement} */ (byId("canvasA")),
    canvasB: /** @type {HTMLCanvasElement} */ (byId("canvasB")),
    moveLog: /** @type {HTMLOListElement} */ (byId("moveLog")),
    clearLog: /** @type {HTMLButtonElement} */ (byId("clearLog")),
  };

  const STORAGE_KEY = "vvj-y7e:ef-game:v1";

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const round2 = (x) => Math.round(x * 100) / 100;
  const fmt = (x) => (Number.isFinite(x) ? String(x) : "0");

  function hashStringToUint32(str) {
    // FNV-1a 32-bit
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randomSeedString() {
    const c = typeof globalThis !== "undefined" ? globalThis.crypto : null;
    const x = c && typeof c.getRandomValues === "function" ? c.getRandomValues(new Uint32Array(1))[0] : (Math.random() * 2 ** 32) >>> 0;
    return String(x);
  }

  function seedToRng(seedStr) {
    const s = (seedStr || "").trim();
    if (!s) return mulberry32(hashStringToUint32(randomSeedString()));
    return mulberry32(hashStringToUint32(s));
  }

  function makeUndirectedAdj(n, p, rng) {
    /** @type {boolean[][]} */
    const adj = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const e = rng() < p;
        adj[i][j] = e;
        adj[j][i] = e;
      }
    }
    return adj;
  }

  function countEdges(adj) {
    let m = 0;
    for (let i = 0; i < adj.length; i++) {
      for (let j = i + 1; j < adj.length; j++) if (adj[i][j]) m++;
    }
    return m;
  }

  function positionsOnRing(n, w, h, rng) {
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.max(30, Math.min(w, h) * 0.35);
    const jitter = Math.min(w, h) * 0.018;
    const rot = rng() * Math.PI * 2;
    return Array.from({ length: n }, (_, i) => {
      const t = rot + (i / n) * Math.PI * 2;
      const jx = (rng() - 0.5) * 2 * jitter;
      const jy = (rng() - 0.5) * 2 * jitter;
      return { x: cx + Math.cos(t) * r + jx, y: cy + Math.sin(t) * r + jy };
    });
  }

  const palette = [
    "#7cf7d3",
    "#a4c8ff",
    "#ffd07a",
    "#ff8fb1",
    "#c0a4ff",
    "#9bff9b",
    "#ffb86b",
    "#7aa7ff",
    "#66ffd7",
    "#ff6b9a",
    "#c9ff7a",
    "#8ff0ff",
  ];

  function colorForPair(idx) {
    return palette[idx % palette.length];
  }

  function isPartialIsomorphism(adjA, adjB, mapAtoB) {
    const n = mapAtoB.length;
    for (let i = 0; i < n; i++) {
      const bi = mapAtoB[i];
      if (bi < 0) continue;
      for (let j = i + 1; j < n; j++) {
        const bj = mapAtoB[j];
        if (bj < 0) continue;
        if (adjA[i][j] !== adjB[bi][bj]) return false;
      }
    }
    return true;
  }

  function mappedCount(mapAtoB) {
    let c = 0;
    for (const v of mapAtoB) if (v >= 0) c++;
    return c;
  }

  function deepCopyMaps(mapAtoB, mapBtoA) {
    return { mapAtoB: mapAtoB.slice(), mapBtoA: mapBtoA.slice() };
  }

  function mappingKey(mapAtoB) {
    // Compact stable key for memoization
    return mapAtoB.join(",");
  }

  function legalResponsesForPick(adjA, adjB, mapAtoB, mapBtoA, pickSide, pickIdx) {
    const n = mapAtoB.length;
    /** @type {number[]} */
    const responses = [];

    if (pickSide === "A") {
      const forced = mapAtoB[pickIdx];
      if (forced >= 0) return [forced];
      for (let b = 0; b < n; b++) {
        if (mapBtoA[b] >= 0) continue;
        const next = deepCopyMaps(mapAtoB, mapBtoA);
        next.mapAtoB[pickIdx] = b;
        next.mapBtoA[b] = pickIdx;
        if (isPartialIsomorphism(adjA, adjB, next.mapAtoB)) responses.push(b);
      }
      return responses;
    }

    // pickSide === "B"
    const forcedA = mapBtoA[pickIdx];
    if (forcedA >= 0) return [forcedA];
    for (let a = 0; a < n; a++) {
      if (mapAtoB[a] >= 0) continue;
      const next = deepCopyMaps(mapAtoB, mapBtoA);
      next.mapAtoB[a] = pickIdx;
      next.mapBtoA[pickIdx] = a;
      if (isPartialIsomorphism(adjA, adjB, next.mapAtoB)) responses.push(a);
    }
    return responses;
  }

  function applyMove(adjA, adjB, mapAtoB, mapBtoA, pickSide, pickIdx, responseIdx) {
    const next = deepCopyMaps(mapAtoB, mapBtoA);
    if (pickSide === "A") {
      next.mapAtoB[pickIdx] = responseIdx;
      next.mapBtoA[responseIdx] = pickIdx;
    } else {
      next.mapAtoB[responseIdx] = pickIdx;
      next.mapBtoA[pickIdx] = responseIdx;
    }
    const ok = isPartialIsomorphism(adjA, adjB, next.mapAtoB);
    return { ok, next };
  }

  function spoilerCanForceWin(adjA, adjB, mapAtoB, mapBtoA, roundsLeft, memo) {
    if (roundsLeft <= 0) return false;
    if (!isPartialIsomorphism(adjA, adjB, mapAtoB)) return true;

    const n = mapAtoB.length;
    const remaining = n - mappedCount(mapAtoB);
    if (remaining <= 0) return false;

    const key = `${roundsLeft}|${mappingKey(mapAtoB)}`;
    if (memo.has(key)) return memo.get(key);

    // Spoiler only benefits from choosing new elements.
    /** @type {number[]} */
    const unmappedA = [];
    /** @type {number[]} */
    const unmappedB = [];
    for (let i = 0; i < n; i++) {
      if (mapAtoB[i] < 0) unmappedA.push(i);
      if (mapBtoA[i] < 0) unmappedB.push(i);
    }

    // Heuristic ordering: try high-degree first for sharper constraints.
    const degA = unmappedA.map((i) => [i, adjA[i].reduce((s, v) => s + (v ? 1 : 0), 0)]);
    const degB = unmappedB.map((i) => [i, adjB[i].reduce((s, v) => s + (v ? 1 : 0), 0)]);
    degA.sort((a, b) => b[1] - a[1]);
    degB.sort((a, b) => b[1] - a[1]);

    const picks = [
      ...degA.map(([i]) => ({ side: "A", idx: i })),
      ...degB.map(([i]) => ({ side: "B", idx: i })),
    ];

    for (const pick of picks) {
      const responses = legalResponsesForPick(adjA, adjB, mapAtoB, mapBtoA, pick.side, pick.idx);
      if (responses.length === 0) {
        memo.set(key, true);
        return true;
      }

      let allLeadToWin = true;
      for (const r of responses) {
        const { next } = applyMove(adjA, adjB, mapAtoB, mapBtoA, pick.side, pick.idx, r);
        const win = spoilerCanForceWin(adjA, adjB, next.mapAtoB, next.mapBtoA, roundsLeft - 1, memo);
        if (!win) {
          allLeadToWin = false;
          break;
        }
      }
      if (allLeadToWin) {
        memo.set(key, true);
        return true;
      }
    }

    memo.set(key, false);
    return false;
  }

  function chooseDuplicatorResponse(adjA, adjB, mapAtoB, mapBtoA, pickSide, pickIdx, roundsLeft, searchDepth) {
    const legal = legalResponsesForPick(adjA, adjB, mapAtoB, mapBtoA, pickSide, pickIdx);
    if (legal.length === 0) return { response: null, legalCount: 0, forced: false };

    const forced = (pickSide === "A" && mapAtoB[pickIdx] >= 0) || (pickSide === "B" && mapBtoA[pickIdx] >= 0);
    if (forced) return { response: legal[0], legalCount: legal.length, forced: true };

    // Fast preference: keep options open (more unmapped remains is fixed, so use "future legal moves" proxy).
    let best = legal[0];
    let bestScore = -Infinity;

    // Depth limited: if spoiler can force win soon, avoid it.
    const depth = clamp(searchDepth, 0, roundsLeft);
    const memo = new Map();

    for (const r of legal) {
      const { ok, next } = applyMove(adjA, adjB, mapAtoB, mapBtoA, pickSide, pickIdx, r);
      if (!ok) continue;

      let doomed = false;
      if (depth >= 2) {
        doomed = spoilerCanForceWin(adjA, adjB, next.mapAtoB, next.mapBtoA, Math.min(roundsLeft - 1, depth - 1), memo);
      }

      // Score: prefer not doomed, then maximize number of legal replies against a couple of plausible spoiler picks.
      let score = 0;
      if (!doomed) score += 1e6;

      // Cheap local robustness: sample up to 3 spoiler picks in A and B among unmapped.
      const n = mapAtoB.length;
      const unmappedA = [];
      const unmappedB = [];
      for (let i = 0; i < n; i++) {
        if (next.mapAtoB[i] < 0) unmappedA.push(i);
        if (next.mapBtoA[i] < 0) unmappedB.push(i);
      }

      const sampleA = unmappedA.slice(0, 3);
      const sampleB = unmappedB.slice(0, 3);

      for (const a of sampleA) {
        const cnt = legalResponsesForPick(adjA, adjB, next.mapAtoB, next.mapBtoA, "A", a).length;
        score += cnt * 10;
      }
      for (const b of sampleB) {
        const cnt = legalResponsesForPick(adjA, adjB, next.mapAtoB, next.mapBtoA, "B", b).length;
        score += cnt * 10;
      }

      // Small tie-breaker: prefer matching degrees.
      if (pickSide === "A") {
        const degA = adjA[pickIdx].reduce((s, v) => s + (v ? 1 : 0), 0);
        const degB = adjB[r].reduce((s, v) => s + (v ? 1 : 0), 0);
        score -= Math.abs(degA - degB);
      } else {
        const degB = adjB[pickIdx].reduce((s, v) => s + (v ? 1 : 0), 0);
        const degA = adjA[r].reduce((s, v) => s + (v ? 1 : 0), 0);
        score -= Math.abs(degA - degB);
      }

      if (score > bestScore) {
        bestScore = score;
        best = r;
      }
    }

    return { response: best, legalCount: legal.length, forced: false };
  }

  class Board {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {"A"|"B"} side
     */
    constructor(canvas, side) {
      this.canvas = canvas;
      this.side = side;
      this.ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
      this.dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      /** @type {{x:number,y:number}[]} */
      this.pos = [];
      this.w = 0;
      this.h = 0;
      this.nodeR = 14;
      this.hitR = 18;
      this.onPick = null;

      this.resizeObserver = null;
      if (typeof ResizeObserver !== "undefined") {
        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(canvas);
      } else {
        window.addEventListener("resize", () => this.resize(), { passive: true });
      }
      canvas.addEventListener("pointerdown", (e) => this.handlePointer(e));
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(220, Math.floor(rect.width));
      const h = Math.max(220, Math.floor(rect.height));
      this.w = w;
      this.h = h;
      this.canvas.width = Math.floor(w * this.dpr);
      this.canvas.height = Math.floor(h * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.nodeR = clamp(Math.min(w, h) * 0.04, 10, 18);
      this.hitR = this.nodeR * 1.4;
      if (state.n > 0) this.pos = positionsOnRing(state.n, w, h, seedToRng(`${effectiveSeed()}:${this.side}:layout`));
      drawAll();
    }

    handlePointer(e) {
      if (!this.onPick) return;
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      let bestIdx = -1;
      let bestD = Infinity;
      for (let i = 0; i < this.pos.length; i++) {
        const dx = x - this.pos[i].x;
        const dy = y - this.pos[i].y;
        const d = Math.hypot(dx, dy);
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0 && bestD <= this.hitR) this.onPick(bestIdx);
    }

    /**
     * @param {boolean[][]} adj
     * @param {number[]} mapThisToOther
     * @param {{pickedSide:"A"|"B"|null,pickedIdx:number|null,responseIdx:number|null,round:number|null}} last
     */
    draw(adj, mapThisToOther, last) {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.w, this.h);

      // Edges
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(255,255,255,0.10)";
      for (let i = 0; i < state.n; i++) {
        for (let j = i + 1; j < state.n; j++) {
          if (!adj[i][j]) continue;
          const a = this.pos[i];
          const b = this.pos[j];
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }

      // Nodes
      for (let i = 0; i < state.n; i++) {
        const p = this.pos[i];
        const mapped = mapThisToOther[i];
        const paired = mapped >= 0;

        const isLastPick =
          last.pickedSide === this.side && last.pickedIdx === i && last.round !== null && last.round === state.round;
        const isLastResp =
          last.pickedSide !== null &&
          last.pickedSide !== this.side &&
          last.responseIdx === i &&
          last.round !== null &&
          last.round === state.round;

        let fill = "rgba(255,255,255,0.12)";
        let ring = "rgba(255,255,255,0.22)";
        if (paired) {
          const pairIdx = state.pairs.findIndex((q) => (this.side === "A" ? q.a === i : q.b === i));
          const c = colorForPair(pairIdx >= 0 ? pairIdx : 0);
          fill = "rgba(0,0,0,0.18)";
          ring = c;
        }
        if (isLastPick) ring = "#ff5f86";
        if (isLastResp) ring = "#7cf7d3";

        ctx.beginPath();
        ctx.fillStyle = fill;
        ctx.arc(p.x, p.y, this.nodeR, 0, Math.PI * 2);
        ctx.fill();

        ctx.lineWidth = 2;
        ctx.strokeStyle = ring;
        ctx.stroke();

        if (els.labels.checked) {
          ctx.fillStyle = "rgba(255,255,255,0.9)";
          ctx.font = `${Math.floor(this.nodeR * 0.85)}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(i), p.x, p.y + 0.5);
        }

        if (paired) {
          const pairIdx = state.pairs.findIndex((q) => (this.side === "A" ? q.a === i : q.b === i));
          const tag = pairIdx >= 0 ? String(pairIdx + 1) : "";
          if (tag) {
            ctx.fillStyle = "rgba(0,0,0,0.55)";
            ctx.beginPath();
            ctx.arc(p.x + this.nodeR * 0.75, p.y - this.nodeR * 0.75, this.nodeR * 0.55, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "rgba(255,255,255,0.25)";
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = "rgba(255,255,255,0.9)";
            ctx.font = `${Math.floor(this.nodeR * 0.6)}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(tag, p.x + this.nodeR * 0.75, p.y - this.nodeR * 0.75 + 0.5);
          }
        }
      }
    }
  }

  /** @type {{n:number,p:number,k:number,seed:string,autoSeed:string,adjA:boolean[][],adjB:boolean[][],mapAtoB:number[],mapBtoA:number[],pairs:{a:number,b:number}[],round:number,over:boolean,finalMessage:string,last:{pickedSide:"A"|"B"|null,pickedIdx:number|null,responseIdx:number|null,round:number|null}}} */
  const state = {
    n: 8,
    p: 0.35,
    k: 5,
    seed: "",
    autoSeed: "",
    adjA: [],
    adjB: [],
    mapAtoB: [],
    mapBtoA: [],
    pairs: [],
    round: 0,
    over: false,
    finalMessage: "",
    last: { pickedSide: null, pickedIdx: null, responseIdx: null, round: null },
  };

  const boardA = new Board(els.canvasA, "A");
  const boardB = new Board(els.canvasB, "B");

  boardA.onPick = (idx) => handleSpoilerPick("A", idx);
  boardB.onPick = (idx) => handleSpoilerPick("B", idx);

  function effectiveSeed() {
    return state.seed || state.autoSeed || "";
  }

  function setStatus(line, metaParts) {
    els.statusLine.textContent = line;
    els.statusMeta.textContent = "";
    if (metaParts && metaParts.length) {
      els.statusMeta.innerHTML = metaParts.map((s) => `<span>${s}</span>`).join("");
    }
  }

  function logMove(html) {
    const li = document.createElement("li");
    li.innerHTML = html;
    els.moveLog.appendChild(li);
    els.moveLog.scrollTop = els.moveLog.scrollHeight;
  }

  function clearLog() {
    els.moveLog.innerHTML = "";
  }

  function resetMapping() {
    state.mapAtoB = Array.from({ length: state.n }, () => -1);
    state.mapBtoA = Array.from({ length: state.n }, () => -1);
    state.pairs = [];
    state.round = 0;
    state.over = false;
    state.finalMessage = "";
    state.last = { pickedSide: null, pickedIdx: null, responseIdx: null, round: null };
  }

  function regenerateGraphs() {
    const s = effectiveSeed();
    const rngA = seedToRng(`${s}:A`);
    const rngB = seedToRng(`${s}:B`);
    state.adjA = makeUndirectedAdj(state.n, state.p, rngA);
    state.adjB = makeUndirectedAdj(state.n, state.p, rngB);
    resetMapping();
    clearLog();
    logMove(`New graphs generated. <strong>Pick any node</strong> in A or B.`);
    updateUI();
    drawAll();
  }

  function resetGame() {
    resetMapping();
    clearLog();
    logMove(`Game reset. <strong>Pick any node</strong> in A or B.`);
    updateUI();
    drawAll();
  }

  function updateHints() {
    if (!els.hints.checked) {
      els.hintA.textContent = "";
      els.hintB.textContent = "";
      return;
    }
    const remaining = state.n - mappedCount(state.mapAtoB);
    const msg = remaining > 0 ? `Unpaired: ${remaining}` : `All paired`;
    els.hintA.textContent = msg;
    els.hintB.textContent = msg;
  }

  function updateUI() {
    const eA = countEdges(state.adjA);
    const eB = countEdges(state.adjB);
    const paired = mappedCount(state.mapAtoB);
    const remainingRounds = state.k - state.round;
    const seedLabel = state.seed ? state.seed : state.autoSeed ? `auto ${state.autoSeed}` : "(auto)";
    const baseMeta = [
      `Paired: <strong>${paired}</strong>`,
      `Round: <strong>${state.round}</strong> / ${state.k}`,
      `Edges A: <strong>${eA}</strong>`,
      `Edges B: <strong>${eB}</strong>`,
      `Seed: <strong>${seedLabel}</strong>`,
    ];

    if (state.over) {
      setStatus(state.finalMessage || "Game over. Regenerate graphs or reset game to play again.", baseMeta);
    } else if (remainingRounds <= 0) {
      setStatus("Duplicator survived all rounds. Duplicator wins.", baseMeta);
    } else {
      setStatus("Pick a node in either graph. The computer replies in the other graph.", baseMeta);
    }

    updateHints();
  }

  function drawAll() {
    if (!state.adjA.length || !state.adjB.length) return;
    boardA.draw(state.adjA, state.mapAtoB, state.last);
    // For boardB, the mapping is B->A, but we want "this to other" indexing.
    boardB.draw(state.adjB, state.mapBtoA, {
      pickedSide: state.last.pickedSide,
      pickedIdx: state.last.pickedIdx,
      responseIdx: state.last.responseIdx,
      round: state.last.round,
    });
  }

  function endGame(message) {
    state.over = true;
    state.finalMessage = message;
    updateUI();
    drawAll();
  }

  function recordPair(pickSide, pickIdx, responseIdx) {
    if (pickSide === "A") {
      if (!state.pairs.some((q) => q.a === pickIdx && q.b === responseIdx)) state.pairs.push({ a: pickIdx, b: responseIdx });
    } else {
      if (!state.pairs.some((q) => q.a === responseIdx && q.b === pickIdx)) state.pairs.push({ a: responseIdx, b: pickIdx });
    }
  }

  function handleSpoilerPick(side, idx) {
    if (state.over) return;
    if (state.round >= state.k) {
      endGame("Duplicator survived all rounds. Duplicator wins.");
      return;
    }

    const pickSide = side;
    const pickIdx = idx;
    const roundsLeft = state.k - state.round;

    const forced = (pickSide === "A" && state.mapAtoB[pickIdx] >= 0) || (pickSide === "B" && state.mapBtoA[pickIdx] >= 0);

    const searchDepth = Math.min(4, roundsLeft); // bounded
    const choice = chooseDuplicatorResponse(state.adjA, state.adjB, state.mapAtoB, state.mapBtoA, pickSide, pickIdx, roundsLeft, searchDepth);

    if (choice.response === null) {
      state.last = { pickedSide: pickSide, pickedIdx: pickIdx, responseIdx: null, round: state.round + 1 };
      logMove(
        `Round <strong>${state.round + 1}</strong>: Spoiler picked <strong>${pickSide}${pickIdx}</strong>. Duplicator has no legal reply. <strong>Spoiler wins.</strong>`
      );
      state.round += 1;
      endGame("Spoiler wins. The partial isomorphism condition cannot be maintained.");
      return;
    }

    const responseIdx = choice.response;
    const { ok, next } = applyMove(state.adjA, state.adjB, state.mapAtoB, state.mapBtoA, pickSide, pickIdx, responseIdx);

    state.round += 1;
    state.last = { pickedSide: pickSide, pickedIdx: pickIdx, responseIdx: responseIdx, round: state.round };

    if (!ok) {
      // Should not happen because we filtered legal moves, but keep the guard.
      logMove(
        `Round <strong>${state.round}</strong>: Spoiler picked <strong>${pickSide}${pickIdx}</strong>. Duplicator replied <strong>${pickSide === "A" ? "B" : "A"}${responseIdx}</strong>. Mapping breaks. <strong>Spoiler wins.</strong>`
      );
      endGame("Spoiler wins. The mapping broke.");
      return;
    }

    state.mapAtoB = next.mapAtoB;
    state.mapBtoA = next.mapBtoA;
    recordPair(pickSide, pickIdx, responseIdx);

    const otherSide = pickSide === "A" ? "B" : "A";
    const extra = els.hints.checked ? ` Legal replies were <strong>${choice.legalCount}</strong>.` : "";
    const forcedMsg = forced ? ` (forced)` : "";
    logMove(
      `Round <strong>${state.round}</strong>: Spoiler picked <strong>${pickSide}${pickIdx}</strong>. Duplicator replied <strong>${otherSide}${responseIdx}</strong>${forcedMsg}.${extra}`
    );

    if (state.round >= state.k) {
      logMove(`<strong>Duplicator survives ${state.k} rounds.</strong> Duplicator wins.`);
      endGame("Duplicator survives all rounds. Duplicator wins.");
      return;
    }

    updateUI();
    drawAll();
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const v = JSON.parse(raw);
      if (typeof v !== "object" || !v) return;
      if (typeof v.n === "number") els.n.value = String(clamp(v.n, 3, 12));
      if (typeof v.p === "number") els.p.value = String(clamp(v.p, 0, 1));
      if (typeof v.k === "number") els.k.value = String(clamp(v.k, 1, 10));
      if (typeof v.seed === "string") els.seed.value = v.seed;
      if (typeof v.labels === "boolean") els.labels.checked = v.labels;
      if (typeof v.hints === "boolean") els.hints.checked = v.hints;
    } catch {
      // ignore
    }
  }

  function saveSettings() {
    const payload = {
      n: Number(els.n.value),
      p: Number(els.p.value),
      k: Number(els.k.value),
      seed: els.seed.value.trim(),
      labels: !!els.labels.checked,
      hints: !!els.hints.checked,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function syncControlsToState() {
    state.n = Number(els.n.value);
    state.p = round2(Number(els.p.value));
    state.k = Number(els.k.value);
    state.seed = els.seed.value.trim();

    els.nOut.textContent = fmt(state.n);
    els.pOut.textContent = fmt(state.p.toFixed(2));
    els.kOut.textContent = fmt(state.k);
  }

  function wireControls() {
    const onChange = () => {
      syncControlsToState();
      saveSettings();
      regenerateGraphs();
      const s = effectiveSeed();
      boardA.pos = positionsOnRing(state.n, boardA.w, boardA.h, seedToRng(`${s}:A:layout`));
      boardB.pos = positionsOnRing(state.n, boardB.w, boardB.h, seedToRng(`${s}:B:layout`));
      drawAll();
    };

    els.n.addEventListener("input", () => {
      syncControlsToState();
      saveSettings();
      els.nOut.textContent = fmt(state.n);
    });
    els.p.addEventListener("input", () => {
      syncControlsToState();
      saveSettings();
      els.pOut.textContent = fmt(state.p.toFixed(2));
    });
    els.k.addEventListener("input", () => {
      syncControlsToState();
      saveSettings();
      els.kOut.textContent = fmt(state.k);
    });

    els.n.addEventListener("change", onChange);
    els.p.addEventListener("change", onChange);
    els.k.addEventListener("change", onChange);

    els.seed.addEventListener("change", () => {
      syncControlsToState();
      saveSettings();
      if (!state.seed && !state.autoSeed) state.autoSeed = randomSeedString();
      regenerateGraphs();
      const s = effectiveSeed();
      boardA.pos = positionsOnRing(state.n, boardA.w, boardA.h, seedToRng(`${s}:A:layout`));
      boardB.pos = positionsOnRing(state.n, boardB.w, boardB.h, seedToRng(`${s}:B:layout`));
      drawAll();
    });

    els.randomSeed.addEventListener("click", () => {
      els.seed.value = randomSeedString();
      syncControlsToState();
      saveSettings();
      regenerateGraphs();
      const s = effectiveSeed();
      boardA.pos = positionsOnRing(state.n, boardA.w, boardA.h, seedToRng(`${s}:A:layout`));
      boardB.pos = positionsOnRing(state.n, boardB.w, boardB.h, seedToRng(`${s}:B:layout`));
      drawAll();
    });

    els.regenerate.addEventListener("click", () => {
      syncControlsToState();
      saveSettings();
      regenerateGraphs();
    });

    els.resetGame.addEventListener("click", () => resetGame());
    els.clearLog.addEventListener("click", () => clearLog());

    els.labels.addEventListener("change", () => {
      saveSettings();
      drawAll();
    });

    els.hints.addEventListener("change", () => {
      saveSettings();
      updateUI();
      drawAll();
    });
  }

  function init() {
    loadSettings();
    if (!els.seed.value.trim()) els.seed.value = "";
    syncControlsToState();
    state.autoSeed = state.seed ? "" : randomSeedString();
    wireControls();

    regenerateGraphs();

    // Ensure canvases are sized at least once.
    boardA.resize();
    boardB.resize();
  }

  init();
})();
