(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

  const els = {
    canvas: /** @type {HTMLCanvasElement} */ ($("#board")),
    nodes: /** @type {HTMLInputElement} */ ($("#nodes")),
    density: /** @type {HTMLInputElement} */ ($("#density")),
    rounds: /** @type {HTMLInputElement} */ ($("#rounds")),
    nodesOut: /** @type {HTMLOutputElement} */ ($("#nodesOut")),
    densityOut: /** @type {HTMLOutputElement} */ ($("#densityOut")),
    roundsOut: /** @type {HTMLOutputElement} */ ($("#roundsOut")),
    manualDup: /** @type {HTMLInputElement} */ ($("#manualDup")),
    newGraphs: /** @type {HTMLButtonElement} */ ($("#newGraphs")),
    restart: /** @type {HTMLButtonElement} */ ($("#restart")),
    undo: /** @type {HTMLButtonElement} */ ($("#undo")),
    phaseBadge: $("#phaseBadge"),
    roundNow: $("#roundNow"),
    roundMax: $("#roundMax"),
    message: $("#message"),
    pairsList: /** @type {HTMLOListElement} */ ($("#pairsList")),
  };
  const canvasWrap = /** @type {HTMLElement} */ (els.canvas.parentElement);

  /** @type {number[]} */
  const pebbleColors = [
    0x8ce6ff, 0xd1a7ff, 0x75f2b4, 0xffd27a, 0xff6b7a, 0x9aa8ff, 0x7af0e5, 0xf7a0d7, 0xb0ff7a,
    0xffb07a, 0x7ab0ff, 0xe3ff7a,
  ];

  function hex(n, a = 1) {
    const s = (n >>> 0).toString(16).padStart(6, "0");
    return `rgba(${parseInt(s.slice(0, 2), 16)},${parseInt(s.slice(2, 4), 16)},${parseInt(
      s.slice(4, 6),
      16,
    )},${a})`;
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function randInt(n) {
    return Math.floor(Math.random() * n);
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = randInt(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function formatDensity(x) {
    return (Math.round(x * 100) / 100).toFixed(2).replace(/\.00$/, ".0");
  }

  function nowIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${dd}`;
  }

  /**
   * @param {number} n
   * @param {number} p
   */
  function randomGraph(n, p) {
    /** @type {boolean[][]} */
    const adj = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const e = Math.random() < p;
        adj[i][j] = e;
        adj[j][i] = e;
      }
    }
    return { n, adj };
  }

  function degree(g, i) {
    let d = 0;
    for (let j = 0; j < g.n; j++) d += g.adj[i][j] ? 1 : 0;
    return d;
  }

  /**
   * @param {{n:number,adj:boolean[][]}} g
   * @param {number} i
   * @param {number} j
   */
  function edge(g, i, j) {
    return g.adj[i][j];
  }

  /**
   * @typedef {{side:'L'|'R', node:number}} Pick
   * @typedef {{a:number, b:number}} Pair
   * @typedef {{ok:true} | {ok:false, reason:string, witness?:{i:number,j:number, type:'eq'|'edge'}}} Check
   */

  /**
   * @param {{n:number,adj:boolean[][]}} L
   * @param {{n:number,adj:boolean[][]}} R
   * @param {Pair[]} pairs
   * @returns {Check}
   */
  function checkPartialIso(L, R, pairs) {
    const k = pairs.length;
    for (let i = 0; i < k; i++) {
      for (let j = i + 1; j < k; j++) {
        const eqL = pairs[i].a === pairs[j].a;
        const eqR = pairs[i].b === pairs[j].b;
        if (eqL !== eqR) {
          return {
            ok: false,
            reason: `Equality mismatch between pebbles ${i + 1} and ${j + 1}.`,
            witness: { i, j, type: "eq" },
          };
        }
        const eL = edge(L, pairs[i].a, pairs[j].a);
        const eR = edge(R, pairs[i].b, pairs[j].b);
        if (eL !== eR) {
          return {
            ok: false,
            reason: `Edge mismatch between pebbles ${i + 1} and ${j + 1}.`,
            witness: { i, j, type: "edge" },
          };
        }
      }
    }
    return { ok: true };
  }

  /**
   * @param {{n:number,adj:boolean[][]}} L
   * @param {{n:number,adj:boolean[][]}} R
   * @param {Pair[]} pairs
   * @param {Pick} spoilerPick
   * @param {number} dupNode
   */
  function pairsWithMove(L, R, pairs, spoilerPick, dupNode) {
    if (spoilerPick.side === "L") {
      return pairs.concat([{ a: spoilerPick.node, b: dupNode }]);
    }
    return pairs.concat([{ a: dupNode, b: spoilerPick.node }]);
  }

  /**
   * @param {{n:number,adj:boolean[][]}} L
   * @param {{n:number,adj:boolean[][]}} R
   * @param {Pair[]} pairs
   * @param {Pick} spoilerPick
   * @returns {{ok:true, choice:number, note:string} | {ok:false, note:string}}
   */
  function duplicatorBestReply(L, R, pairs, spoilerPick) {
    const targetSide = spoilerPick.side === "L" ? "R" : "L";
    const Gsrc = spoilerPick.side === "L" ? L : R;
    const Gtgt = spoilerPick.side === "L" ? R : L;
    const srcDeg = degree(Gsrc, spoilerPick.node);

    /** @type {number[]} */
    const candidates = Array.from({ length: Gtgt.n }, (_, i) => i);
    shuffle(candidates);

    let best = -1;
    let bestScore = -Infinity;

    for (const c of candidates) {
      const nextPairs = pairsWithMove(L, R, pairs, spoilerPick, c);
      const chk = checkPartialIso(L, R, nextPairs);
      if (!chk.ok) continue;

      const tgtDeg = degree(Gtgt, c);
      const degScore = -Math.abs(srcDeg - tgtDeg);
      const diversity = -countOccurrences(nextPairs, spoilerPick.side === "L" ? "b" : "a", c) * 0.25;
      const lookahead = approxLookahead(L, R, nextPairs) * 0.06;
      const score = degScore + diversity + lookahead;

      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }

    if (best === -1) return { ok: false, note: "No legal reply. Spoiler wins." };
    return { ok: true, choice: best, note: targetSide === "R" ? "Replied on right." : "Replied on left." };
  }

  /**
   * @param {Pair[]} pairs
   * @param {'a'|'b'} key
   * @param {number} value
   */
  function countOccurrences(pairs, key, value) {
    let c = 0;
    for (const p of pairs) if (p[key] === value) c++;
    return c;
  }

  /**
   * Roughly estimate how many legal replies exist from here.
   * Higher is better for Duplicator.
   * @param {{n:number,adj:boolean[][]}} L
   * @param {{n:number,adj:boolean[][]}} R
   * @param {Pair[]} pairs
   */
  function approxLookahead(L, R, pairs) {
    const n = Math.min(L.n, R.n);
    if (n > 12) return 0;
    let total = 0;
    const tries = Math.min(n, 10);
    const sampleL = shuffle(Array.from({ length: L.n }, (_, i) => i)).slice(0, tries);
    const sampleR = shuffle(Array.from({ length: R.n }, (_, i) => i)).slice(0, tries);

    for (const a of sampleL) total += countLegalReplies(L, R, pairs, { side: "L", node: a }, R.n);
    for (const b of sampleR) total += countLegalReplies(L, R, pairs, { side: "R", node: b }, L.n);
    return total / (2 * tries);
  }

  /**
   * @param {{n:number,adj:boolean[][]}} L
   * @param {{n:number,adj:boolean[][]}} R
   * @param {Pair[]} pairs
   * @param {Pick} pick
   * @param {number} tgtN
   */
  function countLegalReplies(L, R, pairs, pick, tgtN) {
    let c = 0;
    for (let x = 0; x < tgtN; x++) {
      const nextPairs = pairsWithMove(L, R, pairs, pick, x);
      if (checkPartialIso(L, R, nextPairs).ok) c++;
    }
    return c;
  }

  /** @typedef {{L:{n:number,adj:boolean[][]}, R:{n:number,adj:boolean[][]}, maxRounds:number, round:number, pairs:Pair[], phase:'spoiler'|'dup', pendingPick:Pick|null, over:boolean, overText:string}} State */

  /** @type {State} */
  const state = {
    L: randomGraph(8, 0.35),
    R: randomGraph(8, 0.35),
    maxRounds: 6,
    round: 0,
    pairs: [],
    phase: "spoiler",
    pendingPick: null,
    over: false,
    overText: "",
  };

  const view = {
    dpr: 1,
    w: 0,
    h: 0,
    layout: {
      left: { cx: 0, cy: 0, r: 0, pts: /** @type {{x:number,y:number}[]} */ ([]), hit: /** @type {{x:number,y:number,r:number}[]} */ ([]) },
      right: { cx: 0, cy: 0, r: 0, pts: /** @type {{x:number,y:number}[]} */ ([]), hit: /** @type {{x:number,y:number,r:number}[]} */ ([]) },
    },
    hover: /** @type {null | {side:'L'|'R', node:number}} */ (null),
    lastWitness: /** @type {null | {i:number,j:number,type:'eq'|'edge'}} */ (null),
  };

  function loadPrefs() {
    try {
      const raw = localStorage.getItem("n2k-quu:prefs");
      if (!raw) return;
      const p = JSON.parse(raw);
      if (typeof p.nodes === "number") els.nodes.value = String(clamp(p.nodes, 4, 12));
      if (typeof p.density === "number") els.density.value = String(clamp(p.density, 0, 1));
      if (typeof p.rounds === "number") els.rounds.value = String(clamp(p.rounds, 1, 12));
      if (typeof p.manualDup === "boolean") els.manualDup.checked = p.manualDup;
    } catch {
      // ignore
    }
  }

  function savePrefs() {
    const p = {
      nodes: Number(els.nodes.value),
      density: Number(els.density.value),
      rounds: Number(els.rounds.value),
      manualDup: !!els.manualDup.checked,
      savedAt: nowIso(),
    };
    try {
      localStorage.setItem("n2k-quu:prefs", JSON.stringify(p));
    } catch {
      // ignore
    }
  }

  function syncOutputs() {
    els.nodesOut.value = els.nodes.value;
    els.densityOut.value = formatDensity(Number(els.density.value));
    els.roundsOut.value = els.rounds.value;
    $("#roundMax").textContent = String(state.maxRounds);
  }

  function resetGame(keepGraphs) {
    state.maxRounds = Number(els.rounds.value);
    state.round = 0;
    state.pairs = [];
    state.phase = "spoiler";
    state.pendingPick = null;
    state.over = false;
    state.overText = "";
    view.lastWitness = null;
    if (!keepGraphs) {
      const n = Number(els.nodes.value);
      const p = Number(els.density.value);
      state.L = randomGraph(n, p);
      state.R = randomGraph(n, p);
    }
    updateUI();
    draw();
  }

  function setBadge(text, kind) {
    els.phaseBadge.textContent = text;
    const el = els.phaseBadge;
    el.style.borderColor = "rgba(255,255,255,0.16)";
    el.style.background = "rgba(255,255,255,0.07)";
    el.style.color = "rgba(255,255,255,0.92)";
    if (kind === "good") {
      el.style.borderColor = "rgba(117,242,180,0.35)";
      el.style.background = "rgba(117,242,180,0.12)";
      el.style.color = "rgba(220,255,240,0.95)";
    } else if (kind === "bad") {
      el.style.borderColor = "rgba(255,107,122,0.38)";
      el.style.background = "rgba(255,107,122,0.12)";
      el.style.color = "rgba(255,230,235,0.96)";
    } else if (kind === "warn") {
      el.style.borderColor = "rgba(255,210,122,0.40)";
      el.style.background = "rgba(255,210,122,0.12)";
      el.style.color = "rgba(255,248,230,0.96)";
    }
  }

  function updateUI() {
    syncOutputs();
    els.undo.disabled = state.pairs.length === 0 || state.over;
    $("#roundNow").textContent = String(state.round);
    $("#roundMax").textContent = String(state.maxRounds);

    els.pairsList.innerHTML = "";
    state.pairs.forEach((p, idx) => {
      const li = document.createElement("li");
      const k = document.createElement("span");
      k.className = "k";
      k.textContent = String(idx + 1);
      li.appendChild(k);
      li.appendChild(document.createTextNode(`L${p.a + 1} \u2194 R${p.b + 1}`));
      els.pairsList.appendChild(li);
    });

    if (state.over) {
      setBadge(state.overText, state.overText.includes("Duplicator") ? "good" : "bad");
      els.message.textContent = "Restart to try again. You can also regenerate graphs.";
      return;
    }

    if (state.phase === "spoiler") {
      setBadge("Your move", "warn");
      els.message.textContent = "Pick a node on either side. That is Spoiler’s choice.";
    } else {
      setBadge(els.manualDup.checked ? "Reply needed" : "Replying", "warn");
      els.message.textContent = els.manualDup.checked
        ? "Now pick a reply node on the other side. It must preserve the current match."
        : "Duplicator is choosing a reply.";
    }
  }

  function finishRound(pairsAfter, chk, witness) {
    state.pairs = pairsAfter;
    state.round = state.pairs.length;
    state.pendingPick = null;
    state.phase = "spoiler";
    view.lastWitness = witness ?? null;
    if (!chk.ok) {
      state.over = true;
      state.overText = "Spoiler wins";
      setBadge("Spoiler wins", "bad");
      els.message.textContent = chk.reason;
    } else if (state.round >= state.maxRounds) {
      state.over = true;
      state.overText = "Duplicator wins";
      setBadge("Duplicator wins", "good");
      els.message.textContent = "All rounds survived. The pebbled parts stayed in sync.";
    } else {
      updateUI();
    }
    draw();
  }

  function onSpoilerPick(pick) {
    if (state.over || state.phase !== "spoiler") return;
    state.pendingPick = pick;
    state.phase = "dup";
    updateUI();
    draw();

    if (!els.manualDup.checked) {
      window.setTimeout(() => {
        if (state.over || state.phase !== "dup" || !state.pendingPick) return;
        const reply = duplicatorBestReply(state.L, state.R, state.pairs, state.pendingPick);
        if (!reply.ok) {
          state.over = true;
          state.overText = "Spoiler wins";
          setBadge("Spoiler wins", "bad");
          els.message.textContent = reply.note;
          state.pendingPick = null;
          state.phase = "spoiler";
          draw();
          return;
        }
        const pairsAfter = pairsWithMove(state.L, state.R, state.pairs, state.pendingPick, reply.choice);
        const chk = checkPartialIso(state.L, state.R, pairsAfter);
        finishRound(pairsAfter, chk, chk.ok ? null : chk.witness);
      }, 180);
    }
  }

  function onDuplicatorPick(node) {
    if (state.over || state.phase !== "dup" || !state.pendingPick) return;
    const wantSide = state.pendingPick.side === "L" ? "R" : "L";
    const pick = view.hover;
    if (!pick || pick.side !== wantSide) return;

    const pairsAfter = pairsWithMove(state.L, state.R, state.pairs, state.pendingPick, node);
    const chk = checkPartialIso(state.L, state.R, pairsAfter);
    finishRound(pairsAfter, chk, chk.ok ? null : chk.witness);
  }

  function undo() {
    if (state.pairs.length === 0 || state.over) return;
    state.pairs = state.pairs.slice(0, -1);
    state.round = state.pairs.length;
    state.phase = "spoiler";
    state.pendingPick = null;
    state.over = false;
    state.overText = "";
    view.lastWitness = null;
    updateUI();
    draw();
  }

  function resize() {
    const rect = canvasWrap.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    view.dpr = dpr;
    view.w = Math.max(2, Math.floor(rect.width * dpr));
    view.h = Math.max(2, Math.floor(rect.height * dpr));
    els.canvas.width = view.w;
    els.canvas.height = view.h;
    computeLayout();
    draw();
  }

  function computeLayout() {
    const n = state.L.n;
    const dpr = view.dpr;
    const pad = 22 * dpr;
    const w = view.w;
    const h = view.h;
    const cy = h * 0.52;
    const half = w / 2;
    const leftCx = half * 0.5;
    const rightCx = half * 1.5;
    const rr = Math.max(60 * dpr, Math.min(h, half) * 0.36);

    view.layout.left.cx = leftCx;
    view.layout.left.cy = cy;
    view.layout.left.r = rr;

    view.layout.right.cx = rightCx;
    view.layout.right.cy = cy;
    view.layout.right.r = rr;

    const nodeR = clamp(rr / (n <= 6 ? 7 : 9), 8 * dpr, 16 * dpr);
    const spread = rr - nodeR - pad * 0.1;

    view.layout.left.pts = circlePoints(n, leftCx, cy, spread);
    view.layout.right.pts = circlePoints(n, rightCx, cy, spread);
    view.layout.left.hit = view.layout.left.pts.map((p) => ({ x: p.x, y: p.y, r: nodeR }));
    view.layout.right.hit = view.layout.right.pts.map((p) => ({ x: p.x, y: p.y, r: nodeR }));
  }

  function circlePoints(n, cx, cy, r) {
    /** @type {{x:number,y:number}[]} */
    const pts = [];
    const a0 = -Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const t = a0 + (i * Math.PI * 2) / n;
      pts.push({ x: cx + Math.cos(t) * r, y: cy + Math.sin(t) * r });
    }
    return pts;
  }

  function pickAt(x, y) {
    const dpr = view.dpr;
    const px = x * dpr;
    const py = y * dpr;

    for (let i = 0; i < state.L.n; i++) {
      const h = view.layout.left.hit[i];
      if (dist2(px, py, h.x, h.y) <= h.r * h.r) return { side: "L", node: i };
    }
    for (let i = 0; i < state.R.n; i++) {
      const h = view.layout.right.hit[i];
      if (dist2(px, py, h.x, h.y) <= h.r * h.r) return { side: "R", node: i };
    }
    return null;
  }

  function dist2(x1, y1, x2, y2) {
    const dx = x1 - x2;
    const dy = y1 - y2;
    return dx * dx + dy * dy;
  }

  function draw() {
    const ctx = els.canvas.getContext("2d");
    if (!ctx) return;
    const w = view.w;
    const h = view.h;
    ctx.clearRect(0, 0, w, h);

    // Background sheen
    const g = ctx.createRadialGradient(w * 0.25, h * 0.15, 20, w * 0.25, h * 0.15, w);
    g.addColorStop(0, "rgba(140,230,255,0.06)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const g2 = ctx.createRadialGradient(w * 0.85, h * 0.2, 20, w * 0.85, h * 0.2, w);
    g2.addColorStop(0, "rgba(209,167,255,0.06)");
    g2.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    drawGraph(ctx, state.L, view.layout.left, "L");
    drawGraph(ctx, state.R, view.layout.right, "R");

    // Center divider
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1 * view.dpr;
    ctx.setLineDash([6 * view.dpr, 10 * view.dpr]);
    ctx.beginPath();
    ctx.moveTo(w / 2, 18 * view.dpr);
    ctx.lineTo(w / 2, h - 18 * view.dpr);
    ctx.stroke();
    ctx.restore();

    // Pending pick highlight
    if (state.phase === "dup" && state.pendingPick) {
      highlightPending(ctx, state.pendingPick);
      highlightAllowedSide(ctx, state.pendingPick.side === "L" ? "R" : "L");
    }

    // Witness highlight
    if (view.lastWitness && state.pairs.length >= 2) {
      highlightWitness(ctx, view.lastWitness);
    }

    // Hover ring
    if (view.hover && !state.over) {
      const p = view.hover.side === "L" ? view.layout.left.pts[view.hover.node] : view.layout.right.pts[view.hover.node];
      const r = (view.hover.side === "L" ? view.layout.left.hit[view.hover.node].r : view.layout.right.hit[view.hover.node].r) + 7 * view.dpr;
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 2 * view.dpr;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawTopLabels(ctx);
  }

  function drawTopLabels(ctx) {
    const dpr = view.dpr;
    ctx.save();
    ctx.font = `${12 * dpr}px Inter, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";

    ctx.fillStyle = "rgba(140,230,255,0.92)";
    ctx.fillText("Left", view.layout.left.cx, 14 * dpr);
    ctx.fillStyle = "rgba(209,167,255,0.92)";
    ctx.fillText("Right", view.layout.right.cx, 14 * dpr);
    ctx.restore();
  }

  function drawGraph(ctx, g, layout, side) {
    const dpr = view.dpr;
    const pts = layout.pts;
    const nodeR = layout.hit[0]?.r ?? 12 * dpr;

    // Edges
    ctx.save();
    ctx.lineWidth = 1.2 * dpr;
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    for (let i = 0; i < g.n; i++) {
      for (let j = i + 1; j < g.n; j++) {
        if (!g.adj[i][j]) continue;
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[j].x, pts[j].y);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Nodes
    for (let i = 0; i < g.n; i++) {
      const p = pts[i];
      const isHover = view.hover && view.hover.side === side && view.hover.node === i;
      const base = side === "L" ? "rgba(140,230,255,0.20)" : "rgba(209,167,255,0.20)";
      const stroke = side === "L" ? "rgba(140,230,255,0.55)" : "rgba(209,167,255,0.55)";

      ctx.save();
      ctx.fillStyle = base;
      ctx.strokeStyle = isHover ? "rgba(255,255,255,0.40)" : stroke;
      ctx.lineWidth = 1.6 * dpr;
      ctx.beginPath();
      ctx.arc(p.x, p.y, nodeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Label
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.font = `${12 * dpr}px Inter, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), p.x, p.y + 0.4 * dpr);
      ctx.restore();
    }

    // Pebble rings
    for (let t = 0; t < state.pairs.length; t++) {
      const pair = state.pairs[t];
      const node = side === "L" ? pair.a : pair.b;
      const p = pts[node];
      const c = pebbleColors[t % pebbleColors.length];
      const ring = nodeR + 4.8 * dpr + (t % 3) * 2.6 * dpr;
      ctx.save();
      ctx.strokeStyle = hex(c, 0.95);
      ctx.lineWidth = 2.4 * dpr;
      ctx.beginPath();
      ctx.arc(p.x, p.y, ring, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function highlightPending(ctx, pick) {
    const dpr = view.dpr;
    const pts = pick.side === "L" ? view.layout.left.pts : view.layout.right.pts;
    const hit = pick.side === "L" ? view.layout.left.hit : view.layout.right.hit;
    const p = pts[pick.node];
    const r = hit[pick.node].r + 10 * dpr;
    ctx.save();
    ctx.strokeStyle = "rgba(255,210,122,0.65)";
    ctx.lineWidth = 3 * dpr;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function highlightAllowedSide(ctx, side) {
    const dpr = view.dpr;
    const layout = side === "L" ? view.layout.left : view.layout.right;
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    ctx.arc(layout.cx, layout.cy, layout.r + 26 * dpr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function highlightWitness(ctx, witness) {
    const dpr = view.dpr;
    const a = state.pairs[witness.i];
    const b = state.pairs[witness.j];
    const pL1 = view.layout.left.pts[a.a];
    const pL2 = view.layout.left.pts[b.a];
    const pR1 = view.layout.right.pts[a.b];
    const pR2 = view.layout.right.pts[b.b];

    ctx.save();
    ctx.lineWidth = 3 * dpr;
    ctx.strokeStyle = witness.type === "edge" ? "rgba(255,107,122,0.55)" : "rgba(255,107,122,0.38)";
    ctx.setLineDash([6 * dpr, 8 * dpr]);

    ctx.beginPath();
    ctx.moveTo(pL1.x, pL1.y);
    ctx.lineTo(pL2.x, pL2.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(pR1.x, pR1.y);
    ctx.lineTo(pR2.x, pR2.y);
    ctx.stroke();

    ctx.restore();
  }

  function onPointerMove(ev) {
    const rect = els.canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const p = pickAt(x, y);
    const changed =
      (p && (!view.hover || p.side !== view.hover.side || p.node !== view.hover.node)) || (!p && view.hover);
    view.hover = p;
    if (changed) draw();
  }

  function onPointerLeave() {
    if (view.hover) {
      view.hover = null;
      draw();
    }
  }

  function onClick(ev) {
    if (state.over) return;
    const rect = els.canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const p = pickAt(x, y);
    if (!p) return;

    if (state.phase === "spoiler") {
      onSpoilerPick(p);
      return;
    }

    if (state.phase === "dup" && state.pendingPick && els.manualDup.checked) {
      const wantSide = state.pendingPick.side === "L" ? "R" : "L";
      if (p.side !== wantSide) return;
      onDuplicatorPick(p.node);
    }
  }

  function wire() {
    const ro = new ResizeObserver(() => resize());
    ro.observe(canvasWrap);

    els.canvas.addEventListener("pointermove", onPointerMove);
    els.canvas.addEventListener("pointerleave", onPointerLeave);
    els.canvas.addEventListener("click", onClick);

    const onSlider = () => {
      savePrefs();
      syncOutputs();
    };

    els.nodes.addEventListener("input", onSlider);
    els.density.addEventListener("input", onSlider);
    els.rounds.addEventListener("input", () => {
      savePrefs();
      state.maxRounds = Number(els.rounds.value);
      updateUI();
    });
    els.manualDup.addEventListener("change", () => {
      savePrefs();
      updateUI();
      draw();
    });

    els.newGraphs.addEventListener("click", () => {
      savePrefs();
      resetGame(false);
    });
    els.restart.addEventListener("click", () => resetGame(true));
    els.undo.addEventListener("click", () => undo());
  }

  function init() {
    loadPrefs();
    syncOutputs();
    resetGame(false);
    wire();
  }

  init();
})();
