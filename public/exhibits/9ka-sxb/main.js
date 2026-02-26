(() => {
  "use strict";

  const $ = (sel) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error(`Missing element: ${sel}`);
    return el;
  };

  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  const statusEl = $("#status");

  const roleSel = $("#roleSel");
  const roundsInp = $("#roundsInp");
  const sizeInp = $("#sizeInp");
  const densInp = $("#densInp");
  const seedInp = $("#seedInp");

  const newBtn = $("#newBtn");
  const restartBtn = $("#restartBtn");
  const undoBtn = $("#undoBtn");
  const helpBtn = $("#helpBtn");
  const helpBox = $("#help");

  const LS_KEY = "mt:9ka-sxb:settings:v1";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function hashStringToU32(str) {
    // FNV-1a-ish
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hsl(h, s, l, a = 1) {
    return `hsla(${h} ${s}% ${l}% / ${a})`;
  }

  function formatNode(side, idx) {
    return `${side}${idx + 1}`;
  }

  function nowSeedString() {
    const t = Date.now().toString(36);
    const r = Math.floor(Math.random() * 1e9).toString(36);
    return `${t}-${r}`;
  }

  function safeParseJSON(str) {
    try {
      return JSON.parse(str);
    } catch {
      return null;
    }
  }

  function loadSettings() {
    const raw = localStorage.getItem(LS_KEY);
    const v = raw ? safeParseJSON(raw) : null;
    const s = {
      role: "duplicator",
      rounds: 6,
      size: 10,
      density: 0.25,
      seed: "",
      ...((v && typeof v === "object") ? v : {}),
    };
    s.role = s.role === "spoiler" ? "spoiler" : "duplicator";
    s.rounds = clamp(Number(s.rounds || 6), 1, 12);
    s.size = clamp(Number(s.size || 10), 6, 22);
    s.density = clamp(Number(s.density || 0.25), 0.05, 0.7);
    s.seed = typeof s.seed === "string" ? s.seed : "";
    return s;
  }

  function saveSettings(s) {
    localStorage.setItem(
      LS_KEY,
      JSON.stringify({
        role: s.role,
        rounds: s.rounds,
        size: s.size,
        density: s.density,
        seed: s.seed,
      })
    );
  }

  function makeGraph(n, p, rng) {
    const adj = Array.from({ length: n }, () => new Uint8Array(n));
    const deg = new Uint16Array(n);

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rng() < p) {
          adj[i][j] = 1;
          adj[j][i] = 1;
          deg[i]++;
          deg[j]++;
        }
      }
    }

    const layout = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const jr = (rng() * 2 - 1) * 0.1;
      const ja = (rng() * 2 - 1) * (Math.PI * 2) * (0.02 + rng() * 0.02);
      return { a: a + ja, r: 1 + jr, x: 0, y: 0 };
    });

    return { n, adj, deg, layout };
  }

  function paletteColor(i, k) {
    const t = k <= 1 ? 0 : i / (k - 1);
    const hue = lerp(200, 320, t);
    return {
      ring: hsl(hue, 85, 65, 0.95),
      glow: hsl(hue, 90, 60, 0.22),
      line: hsl(hue, 90, 72, 0.35),
    };
  }

  const state = {
    settings: loadSettings(),
    seedBase: "",
    seedHash: 0,
    rngLeft: null,
    rngRight: null,
    left: null,
    right: null,
    pebbles: [], // [{l, r}]
    usedL: new Set(),
    usedR: new Set(),
    hover: { side: null, node: -1 },
    pending: null, // { side: "L"|"R", node: number } when waiting for response
    game: { done: false, result: null }, // result: "win"|"lose" from player's view
    dims: { w: 0, h: 0, dpr: 1, playTop: 0, playH: 0 },
  };

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function syncUIFromSettings() {
    roleSel.value = state.settings.role;
    roundsInp.value = String(state.settings.rounds);
    sizeInp.value = String(state.settings.size);
    densInp.value = String(state.settings.density);
    seedInp.value = state.settings.seed;
  }

  function readSettingsFromUI() {
    const s = state.settings;
    s.role = roleSel.value === "spoiler" ? "spoiler" : "duplicator";
    s.rounds = clamp(Number(roundsInp.value || 6), 1, 12);
    s.size = clamp(Number(sizeInp.value || 10), 6, 22);
    s.density = clamp(Number(densInp.value || 0.25), 0.05, 0.7);
    s.seed = String(seedInp.value || "");
    saveSettings(s);
  }

  function computePlayArea() {
    const rect = $("#ui").getBoundingClientRect();
    const w = state.dims.w;
    const h = state.dims.h;
    const top = clamp(rect.bottom + 14, 0, h * 0.45);
    const playTop = top;
    const playH = Math.max(200, h - playTop - 10);
    state.dims.playTop = playTop;
    state.dims.playH = playH;
    return { w, h, playTop, playH };
  }

  function relayoutGraph(g, cx, cy, radius) {
    for (const p of g.layout) {
      p.x = cx + Math.cos(p.a) * radius * p.r;
      p.y = cy + Math.sin(p.a) * radius * p.r;
    }
  }

  function relayout() {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const w = Math.max(320, Math.floor(canvas.clientWidth));
    const h = Math.max(320, Math.floor(canvas.clientHeight));

    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    state.dims.w = w;
    state.dims.h = h;
    state.dims.dpr = dpr;

    const { playTop, playH } = computePlayArea();
    const cy = playTop + playH * 0.55;
    const leftCx = w * 0.28;
    const rightCx = w * 0.72;
    const radius = Math.min(w * 0.22, playH * 0.36);

    if (state.left && state.right) {
      relayoutGraph(state.left, leftCx, cy, radius);
      relayoutGraph(state.right, rightCx, cy, radius);
    }
  }

  function generateGraphs(seedBase) {
    const s = state.settings;
    const seedL = hashStringToU32(`${seedBase}:L:${s.size}:${s.density}`);
    const seedR = hashStringToU32(`${seedBase}:R:${s.size}:${s.density}`);
    const rngL = mulberry32(seedL);
    const rngR = mulberry32(seedR);
    state.seedBase = seedBase;
    state.seedHash = hashStringToU32(seedBase);
    state.rngLeft = rngL;
    state.rngRight = rngR;
    state.left = makeGraph(s.size, s.density, rngL);
    state.right = makeGraph(s.size, s.density, rngR);
    relayout();
  }

  function resetGame(keepGraphs = true) {
    state.pebbles = [];
    state.usedL = new Set();
    state.usedR = new Set();
    state.hover = { side: null, node: -1 };
    state.pending = null;
    state.game = { done: false, result: null };
    undoBtn.disabled = true;

    if (!keepGraphs) {
      let base = state.settings.seed.trim();
      if (!base) base = nowSeedString();
      state.settings.seed = base;
      seedInp.value = base;
      saveSettings(state.settings);
      generateGraphs(base);
    } else {
      relayout();
    }

    if (state.settings.role === "duplicator") {
      const move = aiChooseSpoilerMove();
      state.pending = move;
      setStatus(
        `Round 1/${state.settings.rounds}. Computer chose ${move.side === "L" ? "left" : "right"} ${formatNode(
          move.side,
          move.node
        )}. Your turn.`
      );
    } else {
      setStatus(`Round 1/${state.settings.rounds}. Your turn. Pick a node on either side.`);
    }
  }

  function currentRoundIndex() {
    return state.pebbles.length; // 0-based
  }

  function scoreResponsePenalty(spoilSide, spoilNode, respNode) {
    const L = state.left;
    const R = state.right;
    const pairs = state.pebbles;

    let mismatch = 0;
    if (spoilSide === "L") {
      for (let i = 0; i < pairs.length; i++) {
        const { l, r } = pairs[i];
        if (L.adj[spoilNode][l] !== R.adj[respNode][r]) mismatch++;
      }
      mismatch *= 1000;
      mismatch += Math.abs(L.deg[spoilNode] - R.deg[respNode]) * 0.7;
    } else {
      for (let i = 0; i < pairs.length; i++) {
        const { l, r } = pairs[i];
        if (R.adj[spoilNode][r] !== L.adj[respNode][l]) mismatch++;
      }
      mismatch *= 1000;
      mismatch += Math.abs(R.deg[spoilNode] - L.deg[respNode]) * 0.7;
    }

    return mismatch;
  }

  function bestDuplicatorResponse(spoilSide, spoilNode) {
    const n = state.settings.size;
    let best = { node: -1, penalty: Infinity };
    if (spoilSide === "L") {
      for (let r = 0; r < n; r++) {
        if (state.usedR.has(r)) continue;
        const pen = scoreResponsePenalty("L", spoilNode, r);
        if (pen < best.penalty) best = { node: r, penalty: pen };
      }
    } else {
      for (let l = 0; l < n; l++) {
        if (state.usedL.has(l)) continue;
        const pen = scoreResponsePenalty("R", spoilNode, l);
        if (pen < best.penalty) best = { node: l, penalty: pen };
      }
    }
    return best;
  }

  function aiChooseSpoilerMove() {
    const n = state.settings.size;
    const candidates = [];

    for (let l = 0; l < n; l++) {
      if (!state.usedL.has(l)) candidates.push({ side: "L", node: l });
    }
    for (let r = 0; r < n; r++) {
      if (!state.usedR.has(r)) candidates.push({ side: "R", node: r });
    }

    let best = null;
    let bestScore = -Infinity;
    for (const c of candidates) {
      const resp = bestDuplicatorResponse(c.side, c.node);
      // Spoiler wants to maximize the minimum achievable penalty.
      const base = resp.penalty;
      const spice =
        c.side === "L"
          ? state.left.deg[c.node] * 0.05
          : state.right.deg[c.node] * 0.05;
      const score = base + spice;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }

    // Fallback should never trigger.
    return best || { side: "L", node: 0 };
  }

  function checkPartialIsomorphism(pairs) {
    const L = state.left;
    const R = state.right;
    for (let i = 0; i < pairs.length; i++) {
      for (let j = i + 1; j < pairs.length; j++) {
        const li = pairs[i].l;
        const lj = pairs[j].l;
        const ri = pairs[i].r;
        const rj = pairs[j].r;
        if (L.adj[li][lj] !== R.adj[ri][rj]) return false;
      }
    }
    return true;
  }

  function finish(result) {
    state.game.done = true;
    state.game.result = result; // "win" | "lose"
    state.pending = null;
    const rounds = state.settings.rounds;
    const played = state.pebbles.length;
    if (result === "win") {
      setStatus(`Done. You win in ${played}/${rounds} rounds. Press N for a new duel.`);
    } else {
      setStatus(`Done. You lose in ${played}/${rounds} rounds. Press N for a new duel.`);
    }
  }

  function addPairFromSpoil(spoilSide, spoilNode, respNode) {
    const pair =
      spoilSide === "L"
        ? { l: spoilNode, r: respNode, spoilSide: "L" }
        : { l: respNode, r: spoilNode, spoilSide: "R" };

    state.pebbles.push(pair);
    state.usedL.add(pair.l);
    state.usedR.add(pair.r);
    undoBtn.disabled = state.pebbles.length === 0;

    const ok = checkPartialIsomorphism(state.pebbles);
    return ok;
  }

  function proceedAfterRound() {
    const k = state.settings.rounds;
    const r = state.pebbles.length;
    if (r >= k) {
      if (state.settings.role === "duplicator") {
        finish("win");
      } else {
        finish("lose");
      }
      return;
    }

    const next = r + 1;
    if (state.settings.role === "duplicator") {
      const move = aiChooseSpoilerMove();
      state.pending = move;
      setStatus(
        `Round ${next}/${k}. Computer chose ${move.side === "L" ? "left" : "right"} ${formatNode(
          move.side,
          move.node
        )}. Your turn.`
      );
    } else {
      setStatus(`Round ${next}/${k}. Your turn. Pick a node on either side.`);
    }
  }

  function undo() {
    if (state.pebbles.length === 0) return;
    if (state.game.done) {
      state.game.done = false;
      state.game.result = null;
    }

    const last = state.pebbles.pop();
    state.usedL.delete(last.l);
    state.usedR.delete(last.r);
    undoBtn.disabled = state.pebbles.length === 0;

    const k = state.settings.rounds;
    const next = state.pebbles.length + 1;

    state.pending = null;
    if (state.settings.role === "duplicator") {
      const move = aiChooseSpoilerMove();
      state.pending = move;
      setStatus(
        `Round ${next}/${k}. Computer chose ${move.side === "L" ? "left" : "right"} ${formatNode(
          move.side,
          move.node
        )}. Your turn.`
      );
    } else {
      setStatus(`Round ${next}/${k}. Your turn. Pick a node on either side.`);
    }
  }

  function findNodeAt(x, y) {
    const nodeR = 13;
    const hits = [];
    for (let i = 0; i < state.left.n; i++) {
      const p = state.left.layout[i];
      const d = Math.hypot(x - p.x, y - p.y);
      if (d <= nodeR + 6) hits.push({ side: "L", node: i, d });
    }
    for (let i = 0; i < state.right.n; i++) {
      const p = state.right.layout[i];
      const d = Math.hypot(x - p.x, y - p.y);
      if (d <= nodeR + 6) hits.push({ side: "R", node: i, d });
    }
    hits.sort((a, b) => a.d - b.d);
    return hits[0] || null;
  }

  function canPick(side, node) {
    if (state.game.done) return false;
    if (side === "L") return !state.usedL.has(node);
    return !state.usedR.has(node);
  }

  function clickNode(hit) {
    if (!hit) return;
    if (!canPick(hit.side, hit.node)) return;

    const k = state.settings.rounds;
    const r = state.pebbles.length;
    if (r >= k) return;

    if (state.settings.role === "duplicator") {
      // Waiting for response to AI spoiler move.
      if (!state.pending) return;
      const { side: spoilSide, node: spoilNode } = state.pending;
      if (hit.side === spoilSide) return; // must respond on the other side

      const ok = addPairFromSpoil(spoilSide, spoilNode, hit.node);
      state.pending = null;

      if (!ok) {
        finish("lose");
        return;
      }

      proceedAfterRound();
      return;
    }

    // Player is Spoiler, choose any side/node, AI responds.
    const spoilSide = hit.side;
    const spoilNode = hit.node;
    const resp = bestDuplicatorResponse(spoilSide, spoilNode);

    if (resp.node < 0 || !Number.isFinite(resp.penalty)) {
      finish("win");
      return;
    }

    const ok = addPairFromSpoil(spoilSide, spoilNode, resp.node);
    if (!ok) {
      finish("win");
      return;
    }

    proceedAfterRound();
  }

  function draw() {
    const w = state.dims.w;
    const h = state.dims.h;

    ctx.clearRect(0, 0, w, h);
    ctx.save();

    // Soft vignette
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(0, 0, w, h);

    const midX = w * 0.5;
    const midY = state.dims.playTop + state.dims.playH * 0.55;
    const sepW = 3;
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fillRect(midX - sepW / 2, state.dims.playTop + 10, sepW, state.dims.playH - 20);

    const nodeR = 13;
    const edgeAlpha = 0.14;

    const hover = state.hover;
    const hoverSide = hover.side;
    const hoverNode = hover.node;

    const pending = state.pending;
    const t = performance.now() / 1000;

    function drawGraph(g, side, hueBase) {
      // Edges
      ctx.lineWidth = 1;
      for (let i = 0; i < g.n; i++) {
        const pi = g.layout[i];
        for (let j = i + 1; j < g.n; j++) {
          if (!g.adj[i][j]) continue;
          const pj = g.layout[j];
          const isHoverEdge =
            (hoverSide === side && (hoverNode === i || hoverNode === j)) ||
            false;
          const alpha = isHoverEdge ? 0.32 : edgeAlpha;
          ctx.strokeStyle = hsl(hueBase, 70, 70, alpha);
          ctx.beginPath();
          ctx.moveTo(pi.x, pi.y);
          ctx.lineTo(pj.x, pj.y);
          ctx.stroke();
        }
      }

      // Nodes
      for (let i = 0; i < g.n; i++) {
        const p = g.layout[i];
        const isHover = hoverSide === side && hoverNode === i;
        const isUsed = side === "L" ? state.usedL.has(i) : state.usedR.has(i);
        const baseFill = isUsed ? hsl(hueBase, 50, 42, 0.95) : hsl(hueBase, 55, 52, 0.95);
        const stroke = isHover ? hsl(hueBase, 90, 80, 0.95) : hsl(hueBase, 70, 75, 0.45);
        const rr = isHover ? nodeR + 1.5 : nodeR;

        ctx.fillStyle = baseFill;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Label
        ctx.fillStyle = "rgba(255,255,255,0.88)";
        ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(i + 1), p.x, p.y + 0.5);
      }

      // Pending spoiler ring
      if (pending && pending.side === side) {
        const p = g.layout[pending.node];
        const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
        ctx.strokeStyle = hsl(52, 95, 72, 0.95);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, nodeR + 10 + pulse * 3, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    drawGraph(state.left, "L", 205);
    drawGraph(state.right, "R", 320);

    // Pair lines and pebble rings
    for (let i = 0; i < state.pebbles.length; i++) {
      const { l, r } = state.pebbles[i];
      const cl = state.left.layout[l];
      const cr = state.right.layout[r];
      const col = paletteColor(i, state.settings.rounds);

      ctx.strokeStyle = col.line;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cl.x, cl.y);
      ctx.lineTo(cr.x, cr.y);
      ctx.stroke();

      // Soft glow
      ctx.strokeStyle = col.glow;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(cl.x, cl.y);
      ctx.lineTo(cr.x, cr.y);
      ctx.stroke();

      // Rings
      ctx.lineWidth = 3;
      ctx.strokeStyle = col.ring;
      ctx.beginPath();
      ctx.arc(cl.x, cl.y, nodeR + 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cr.x, cr.y, nodeR + 7, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Side labels
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("LEFT", w * 0.28, state.dims.playTop + 12);
    ctx.fillText("RIGHT", w * 0.72, state.dims.playTop + 12);

    // Result overlay
    if (state.game.done) {
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fillRect(0, 0, w, h);

      const msg = state.game.result === "win" ? "You win" : "You lose";
      let sub = "";
      if (state.settings.role === "duplicator") {
        sub =
          state.game.result === "win"
            ? "No mismatch appeared among the pebbles."
            : "A mismatch appeared. Edge patterns disagreed.";
      } else {
        sub =
          state.game.result === "win"
            ? "A mismatch was forced."
            : "Duplicator held on until the end.";
      }
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "600 28px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial";
      ctx.fillText(msg, midX, midY - 18);
      ctx.font = "13px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial";
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.fillText(sub, midX, midY + 12);
    }

    ctx.restore();
    requestAnimationFrame(draw);
  }

  function onPointerMove(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const hit = findNodeAt(x, y);
    if (!hit) {
      state.hover.side = null;
      state.hover.node = -1;
      canvas.style.cursor = "default";
      return;
    }
    state.hover.side = hit.side;
    state.hover.node = hit.node;
    canvas.style.cursor = canPick(hit.side, hit.node) ? "pointer" : "not-allowed";
  }

  function onPointerDown(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const hit = findNodeAt(x, y);
    clickNode(hit);
  }

  function toggleHelp() {
    const open = !helpBox.hidden;
    helpBox.hidden = open;
    helpBtn.setAttribute("aria-expanded", String(!open));
    relayout();
  }

  function swapRole() {
    roleSel.value = roleSel.value === "spoiler" ? "duplicator" : "spoiler";
    readSettingsFromUI();
    resetGame(true);
  }

  function bindUI() {
    newBtn.addEventListener("click", () => {
      readSettingsFromUI();
      resetGame(false);
    });
    restartBtn.addEventListener("click", () => {
      readSettingsFromUI();
      resetGame(true);
    });
    undoBtn.addEventListener("click", () => undo());
    helpBtn.addEventListener("click", () => toggleHelp());

    roleSel.addEventListener("change", () => {
      readSettingsFromUI();
      resetGame(true);
    });
    roundsInp.addEventListener("change", () => {
      readSettingsFromUI();
      resetGame(true);
    });
    sizeInp.addEventListener("change", () => {
      readSettingsFromUI();
      resetGame(false);
    });
    densInp.addEventListener("change", () => {
      readSettingsFromUI();
      resetGame(false);
    });
    seedInp.addEventListener("change", () => {
      readSettingsFromUI();
      resetGame(false);
    });

    window.addEventListener("resize", () => relayout());

    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerdown", onPointerDown);

    window.addEventListener("keydown", (e) => {
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        readSettingsFromUI();
        resetGame(false);
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        readSettingsFromUI();
        resetGame(true);
      } else if (e.key === "u" || e.key === "U") {
        e.preventDefault();
        undo();
      } else if (e.key === "s" || e.key === "S") {
        e.preventDefault();
        swapRole();
      } else if (e.key === "h" || e.key === "H") {
        e.preventDefault();
        toggleHelp();
      }
    });
  }

  function init() {
    syncUIFromSettings();
    bindUI();

    // Ensure we have a seed, but do not force it into the input unless needed.
    if (!state.settings.seed.trim()) {
      state.settings.seed = nowSeedString();
      seedInp.value = state.settings.seed;
      saveSettings(state.settings);
    }

    generateGraphs(state.settings.seed.trim());
    resetGame(true);
    requestAnimationFrame(draw);
  }

  init();
})();

