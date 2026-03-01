(() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $("canvas");
  const ctx = canvas.getContext("2d", { alpha: true });

  const elSeed = $("seed");
  const elNew = $("newGraphs");
  const elReset = $("resetGame");
  const elUndo = $("undo");
  const elN = $("n");
  const elP = $("p");
  const elPOut = $("pOut");
  const elColors = $("colors");
  const elK = $("k");
  const elHints = $("showHints");
  const elStatus = $("status");
  const elLog = $("log");

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const toInt = (v, fallback) => {
    const n = Number.parseInt(String(v).trim(), 10);
    return Number.isFinite(n) ? n : fallback;
  };

  function seedFromText(t) {
    const s = String(t ?? "").trim();
    if (s === "") return null;
    const asNum = Number.parseInt(s, 10);
    if (Number.isFinite(asNum)) return asNum >>> 0;
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function randomSeed() {
    try {
      const u = new Uint32Array(1);
      crypto.getRandomValues(u);
      return u[0] >>> 0;
    } catch {
      return (Date.now() >>> 0) ^ ((performance.now() * 1000) >>> 0);
    }
  }

  function makeRng(seed) {
    let x = (seed >>> 0) || 1;
    return () => {
      x ^= (x << 13) >>> 0;
      x ^= (x >>> 17) >>> 0;
      x ^= (x << 5) >>> 0;
      return (x >>> 0) / 4294967296;
    };
  }

  function makeGraph(n, p, colors, rng) {
    const adj = Array.from({ length: n }, () => Array(n).fill(false));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const e = rng() < p;
        adj[i][j] = e;
        adj[j][i] = e;
      }
    }
    const color = new Array(n);
    for (let i = 0; i < n; i++) color[i] = Math.floor(rng() * colors);
    return { n, adj, color };
  }

  const palette = [
    "#7cf7d4",
    "#ffd37a",
    "#ff6b7a",
    "#9a8cff",
  ];

  function layoutPositions(n, cx, cy, r) {
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      out[i] = { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
    }
    return out;
  }

  function dist2(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  }

  function pickNode(pos, x, y, hitR) {
    let best = { idx: -1, d2: Infinity };
    const r2 = hitR * hitR;
    for (let i = 0; i < pos.length; i++) {
      const d = dist2(pos[i].x, pos[i].y, x, y);
      if (d <= r2 && d < best.d2) best = { idx: i, d2: d };
    }
    return best.idx;
  }

  function usedOnSide(pairs, side) {
    const set = new Set();
    for (const pr of pairs) set.add(side === "A" ? pr.a : pr.b);
    return set;
  }

  function preserves(pairs, move) {
    const { side, i, j } = move;
    for (const pr of pairs) {
      const ai = pr.a;
      const bi = pr.b;
      const a1 = side === "A" ? i : ai;
      const b1 = side === "A" ? j : bi;
      const a2 = side === "A" ? ai : j;
      const b2 = side === "A" ? bi : i;
      if (gA.color[a1] !== gB.color[b1]) return false;
      if (gA.adj[a1][a2] !== gB.adj[b1][b2]) return false;
    }
    return true;
  }

  function legalReplies(side, nodeIdx, pairs) {
    const target = side === "A" ? "B" : "A";
    const used = usedOnSide(pairs, target);
    const res = [];
    const nT = target === "A" ? gA.n : gB.n;
    for (let j = 0; j < nT; j++) {
      if (used.has(j)) continue;
      if (side === "A") {
        if (gA.color[nodeIdx] !== gB.color[j]) continue;
        if (!preserves(pairs, { side: "A", i: nodeIdx, j })) continue;
      } else {
        if (gB.color[nodeIdx] !== gA.color[j]) continue;
        if (!preserves(pairs, { side: "B", i: nodeIdx, j })) continue;
      }
      res.push(j);
    }
    return res;
  }

  function scoreReply(side, pickedIdx, replyIdx, pairs) {
    const pairs2 =
      side === "A"
        ? pairs.concat([{ a: pickedIdx, b: replyIdx }])
        : pairs.concat([{ a: replyIdx, b: pickedIdx }]);

    const usedA = usedOnSide(pairs2, "A");
    const usedB = usedOnSide(pairs2, "B");
    let minA = Infinity;
    let minB = Infinity;

    for (let i = 0; i < gA.n; i++) {
      if (usedA.has(i)) continue;
      const c = legalReplies("A", i, pairs2).length;
      minA = Math.min(minA, c);
    }
    for (let i = 0; i < gB.n; i++) {
      if (usedB.has(i)) continue;
      const c = legalReplies("B", i, pairs2).length;
      minB = Math.min(minB, c);
    }

    if (minA === Infinity) minA = 999;
    if (minB === Infinity) minB = 999;

    const bottleneck = Math.min(minA, minB);
    const total = minA + minB;
    return bottleneck * 1000 + total;
  }

  function chooseReply(side, pickedIdx, pairs, rng) {
    const replies = legalReplies(side, pickedIdx, pairs);
    if (replies.length === 0) return { reply: -1, replies };
    let best = -1;
    let bestScore = -Infinity;
    for (const r of replies) {
      const sc = scoreReply(side, pickedIdx, r, pairs);
      if (sc > bestScore) {
        bestScore = sc;
        best = r;
      } else if (sc === bestScore && rng() < 0.33) {
        best = r;
      }
    }
    return { reply: best, replies };
  }

  function fmtNode(side, idx) {
    return `${side}${idx}`;
  }

  function setStatus(msg) {
    elStatus.textContent = msg;
  }

  function pushLog(msg) {
    log.push(msg);
    renderLog();
  }

  function renderLog() {
    elLog.innerHTML = "";
    for (const m of log) {
      const li = document.createElement("li");
      li.textContent = m;
      elLog.appendChild(li);
    }
    elLog.scrollTop = elLog.scrollHeight;
  }

  function snapshot() {
    return {
      pairs: pairs.map((p) => ({ a: p.a, b: p.b })),
      log: log.slice(),
      ended,
      winner,
    };
  }

  function restore(snap) {
    pairs = snap.pairs.map((p) => ({ a: p.a, b: p.b }));
    log = snap.log.slice();
    ended = snap.ended;
    winner = snap.winner;
    hover = null;
    hints = null;
    updateStatusLine();
    renderLog();
    elUndo.disabled = history.length === 0;
  }

  function updateStatusLine() {
    const r = pairs.length + 1;
    const k = settings.k;
    if (ended) {
      if (winner === "A") setStatus(`Spoiler wins in round ${r}.`);
      else if (winner === "B") setStatus(`Duplicator survives ${k} rounds.`);
      else setStatus(`Game over.`);
      return;
    }
    setStatus(`Round ${r} of ${k}. Your move.`);
  }

  function playMove(side, idx) {
    if (ended) return;
    if (pairs.length >= settings.k) return;

    const usedSelf = usedOnSide(pairs, side);
    if (usedSelf.has(idx)) {
      pushLog(`That node is already paired. Pick a fresh node.`);
      return;
    }

    const { reply, replies } = chooseReply(side, idx, pairs, rngGame);
    if (replies.length === 0) {
      history.push(snapshot());
      elUndo.disabled = false;
      pushLog(
        `Round ${pairs.length + 1}: Spoiler picked ${fmtNode(side, idx)}. No legal reply.`
      );
      ended = true;
      winner = "A";
      updateStatusLine();
      return;
    }

    history.push(snapshot());
    elUndo.disabled = false;

    const otherSide = side === "A" ? "B" : "A";
    const pair =
      side === "A" ? { a: idx, b: reply } : { a: reply, b: idx };
    pairs.push(pair);
    pushLog(
      `Round ${pairs.length}: Spoiler picked ${fmtNode(side, idx)}. Duplicator replied ${fmtNode(
        otherSide,
        reply
      )}. Legal replies: ${replies.length}.`
    );

    if (pairs.length >= settings.k) {
      ended = true;
      winner = "B";
      updateStatusLine();
      return;
    }

    updateStatusLine();
  }

  function resizeCanvas() {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(320, Math.floor(rect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    viewport = { w, h, dpr };
    recomputeLayout();
  }

  function recomputeLayout() {
    const { w, h } = viewport;
    const pad = 22;
    const cxA = w * 0.28;
    const cxB = w * 0.72;
    const cy = h * 0.52;
    const r = clamp(Math.min(w, h) * 0.26, 78, Math.min(w, h) * 0.34);
    posA = layoutPositions(gA.n, cxA, cy, r);
    posB = layoutPositions(gB.n, cxB, cy, r);
    hitR = clamp(r / (gA.n <= 4 ? 4.0 : 5.0), 14, 22);
    safe = { pad };
  }

  function draw() {
    const { w, h } = viewport;
    ctx.clearRect(0, 0, w, h);

    const midX = w / 2;
    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(midX, 14);
    ctx.lineTo(midX, h - 14);
    ctx.stroke();
    ctx.restore();

    drawGraph("A", gA, posA);
    drawGraph("B", gB, posB);

    if (hints && elHints.checked) drawHints();
    if (hover) drawHover();
    drawPairs();

    requestAnimationFrame(draw);
  }

  function drawGraph(side, g, pos) {
    ctx.save();

    ctx.globalAlpha = 0.42;
    ctx.strokeStyle = side === "A" ? "rgba(124,247,212,0.30)" : "rgba(255,211,122,0.28)";
    ctx.lineWidth = 1;
    for (let i = 0; i < g.n; i++) {
      for (let j = i + 1; j < g.n; j++) {
        if (!g.adj[i][j]) continue;
        ctx.beginPath();
        ctx.moveTo(pos[i].x, pos[i].y);
        ctx.lineTo(pos[j].x, pos[j].y);
        ctx.stroke();
      }
    }

    for (let i = 0; i < g.n; i++) {
      const c = palette[g.color[i] % palette.length];
      ctx.globalAlpha = 0.98;
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(pos[i].x, pos[i].y, hitR, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = "rgba(0,0,0,0.55)";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.globalAlpha = 0.92;
      ctx.fillStyle = "rgba(0,0,0,0.75)";
      ctx.font = `600 ${Math.max(11, Math.floor(hitR * 0.75))}px ${getComputedStyle(document.body).fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), pos[i].x, pos[i].y + 0.5);
    }

    ctx.restore();
  }

  function drawPairs() {
    if (pairs.length === 0) return;
    ctx.save();
    ctx.font = `700 12px ${getComputedStyle(document.body).fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let t = 0; t < pairs.length; t++) {
      const pr = pairs[t];
      const a = posA[pr.a];
      const b = posB[pr.b];

      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      const ring = hitR + 4;
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(a.x, a.y, ring, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(b.x, b.y, ring, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 0.95;
      ctx.fillStyle = "rgba(0,0,0,0.62)";
      ctx.beginPath();
      ctx.arc(a.x + ring * 0.78, a.y - ring * 0.78, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(b.x + ring * 0.78, b.y - ring * 0.78, 10, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.95;
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.fillText(String(t + 1), a.x + ring * 0.78, a.y - ring * 0.78);
      ctx.fillText(String(t + 1), b.x + ring * 0.78, b.y - ring * 0.78);
    }

    ctx.restore();
  }

  function drawHover() {
    const { side, idx } = hover;
    const p = side === "A" ? posA[idx] : posB[idx];
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = "rgba(255,255,255,0.92)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, hitR + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawHints() {
    if (!hints) return;
    const { targetSide, nodes } = hints;
    const pos = targetSide === "A" ? posA : posB;
    ctx.save();
    for (const idx of nodes) {
      const p = pos[idx];
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = targetSide === "A" ? "rgba(124,247,212,0.9)" : "rgba(255,211,122,0.9)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, hitR + 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function updateHintsFromHover() {
    hints = null;
    if (!elHints.checked) return;
    if (!hover) return;
    if (ended) return;
    if (pairs.length >= settings.k) return;
    const used = usedOnSide(pairs, hover.side);
    if (used.has(hover.idx)) return;
    const replies = legalReplies(hover.side, hover.idx, pairs);
    const targetSide = hover.side === "A" ? "B" : "A";
    hints = { targetSide, nodes: replies };
  }

  function onPointerMove(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const a = pickNode(posA, x, y, hitR + 8);
    const b = pickNode(posB, x, y, hitR + 8);
    let next = null;
    if (a !== -1 && b !== -1) {
      const dA = dist2(posA[a].x, posA[a].y, x, y);
      const dB = dist2(posB[b].x, posB[b].y, x, y);
      next = dA <= dB ? { side: "A", idx: a } : { side: "B", idx: b };
    } else if (a !== -1) next = { side: "A", idx: a };
    else if (b !== -1) next = { side: "B", idx: b };
    hover = next;
    updateHintsFromHover();
  }

  function onPointerLeave() {
    hover = null;
    hints = null;
  }

  function onClick(ev) {
    if (ended) return;
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const a = pickNode(posA, x, y, hitR + 10);
    const b = pickNode(posB, x, y, hitR + 10);
    if (a === -1 && b === -1) return;
    if (a !== -1 && b !== -1) {
      const dA = dist2(posA[a].x, posA[a].y, x, y);
      const dB = dist2(posB[b].x, posB[b].y, x, y);
      if (dA <= dB) playMove("A", a);
      else playMove("B", b);
    } else if (a !== -1) playMove("A", a);
    else playMove("B", b);
    updateHintsFromHover();
  }

  function resetGameOnly() {
    pairs = [];
    log = [];
    history = [];
    ended = false;
    winner = null;
    elUndo.disabled = true;
    pushLog(`New game. Click a node to start.`);
    updateStatusLine();
  }

  function regenerateGraphs(newSeed) {
    const seed = newSeed >>> 0;
    const n = clamp(toInt(elN.value, 7), 3, 10);
    const p = clamp(toInt(elP.value, 35), 0, 100) / 100;
    const colors = clamp(toInt(elColors.value, 2), 1, 4);
    const k = clamp(toInt(elK.value, 5), 1, 12);
    settings = { n, p, colors, k };

    const rngA = makeRng(seed ^ 0xA5A5A5A5);
    const rngB = makeRng((seed + 1) ^ 0x5A5A5A5A);
    gA = makeGraph(n, p, colors, rngA);
    gB = makeGraph(n, p, colors, rngB);
    rngGame = makeRng(seed ^ 0x9E3779B9);

    elSeed.value = String(seed);
    elPOut.textContent = `${Math.round(settings.p * 100)}%`;
    resizeCanvas();
    resetGameOnly();
    pushLog(`Seed ${seed}. A and B are random graphs with colors.`);
  }

  function initSeed() {
    const s = seedFromText(elSeed.value);
    return s == null ? randomSeed() : s;
  }

  let viewport = { w: 0, h: 0, dpr: 1 };
  let safe = { pad: 22 };
  let hitR = 18;
  let settings = { n: 7, p: 0.35, colors: 2, k: 5 };

  let gA = null;
  let gB = null;
  let posA = [];
  let posB = [];

  let pairs = [];
  let log = [];
  let history = [];
  let ended = false;
  let winner = null;
  let hover = null;
  let hints = null;

  let rngGame = makeRng(1);

  elPOut.textContent = `${toInt(elP.value, 35)}%`;
  elP.addEventListener("input", () => {
    elPOut.textContent = `${toInt(elP.value, 35)}%`;
  });

  elNew.addEventListener("click", () => {
    const s = seedFromText(elSeed.value);
    const seed = s == null ? randomSeed() : s;
    regenerateGraphs(seed);
  });

  elReset.addEventListener("click", () => {
    resetGameOnly();
  });

  elUndo.addEventListener("click", () => {
    if (history.length === 0) return;
    const snap = history.pop();
    restore(snap);
  });

  elHints.addEventListener("change", () => {
    updateHintsFromHover();
  });

  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerleave", onPointerLeave);
  canvas.addEventListener("click", onClick);
  window.addEventListener("resize", resizeCanvas);

  const seed0 = initSeed();
  regenerateGraphs(seed0);
  updateStatusLine();
  requestAnimationFrame(draw);
})();
