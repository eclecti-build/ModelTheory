/* global navigator */

(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const ui = {
    nodes: $("nodes"),
    nodesVal: $("nodesVal"),
    density: $("density"),
    densityVal: $("densityVal"),
    seed: $("seed"),
    regen: $("regen"),
    swap: $("swap"),
    rounds: $("rounds"),
    roundsVal: $("roundsVal"),
    dupMode: $("dupMode"),
    newGame: $("newGame"),
    undo: $("undo"),
    copyState: $("copyState"),
    left: $("left"),
    right: $("right"),
    status: $("status"),
    mapping: $("mapping"),
    leftMeta: $("leftMeta"),
    rightMeta: $("rightMeta"),
  };

  const COLORS = {
    text: "#e9efff",
    muted: "#9fb0d0",
    line: "rgba(233,239,255,.20)",
    edge: "rgba(159,176,208,.38)",
    edgeHot: "rgba(124,240,195,.70)",
    node: "rgba(233,239,255,.10)",
    nodeStroke: "rgba(233,239,255,.25)",
    nodeHot: "rgba(134,167,255,.23)",
    nodeHotStroke: "rgba(134,167,255,.55)",
    pebbleA: "#7cf0c3",
    pebbleB: "#86a7ff",
    danger: "#ff6b7a",
    warn: "#ffd37a",
  };

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  // Deterministic PRNG from a seed string.
  function hash32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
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

  function chance(rng, p) {
    return rng() < p;
  }

  function resizeCanvasToCSS(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2.25, window.devicePixelRatio || 1));
    const w = Math.max(260, Math.floor(rect.width));
    const h = Math.max(260, Math.floor(rect.height));
    const bw = Math.floor(w * dpr);
    const bh = Math.floor(h * dpr);
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h, dpr };
  }

  function makeGraph(n, density, rng) {
    const adj = Array.from({ length: n }, () => Array(n).fill(false));
    const p = clamp(density, 0, 1);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (chance(rng, p)) {
          adj[i][j] = true;
          adj[j][i] = true;
        }
      }
    }
    return { n, adj };
  }

  function edgeCount(g) {
    let m = 0;
    for (let i = 0; i < g.n; i++) for (let j = i + 1; j < g.n; j++) if (g.adj[i][j]) m++;
    return m;
  }

  function graphSignature(g) {
    const m = edgeCount(g);
    return `n=${g.n}, m=${m}`;
  }

  function circularLayout(n, w, h) {
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.36;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2 - Math.PI / 2;
      pts.push({
        x: cx + r * Math.cos(t),
        y: cy + r * Math.sin(t),
      });
    }
    return pts;
  }

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function nodeRadius(n, w, h) {
    const base = Math.min(w, h) * 0.035;
    const scale = clamp(12 / n, 0.75, 1.25);
    return clamp(base * scale, 9, 18);
  }

  function drawGraph(ctx, dims, g, pts, state, side) {
    const { w, h } = dims;
    ctx.clearRect(0, 0, w, h);

    // Edges.
    ctx.lineWidth = 1.4;
    for (let i = 0; i < g.n; i++) {
      for (let j = i + 1; j < g.n; j++) {
        if (!g.adj[i][j]) continue;
        const a = pts[i];
        const b = pts[j];
        ctx.strokeStyle = COLORS.edge;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    // Highlight pebbled edges between pebbled nodes.
    const pebbled = new Set(state.pairs.map((p) => (side === "L" ? p.L : p.R)));
    if (pebbled.size >= 2) {
      ctx.lineWidth = 2.4;
      for (let i = 0; i < g.n; i++) {
        for (let j = i + 1; j < g.n; j++) {
          if (!g.adj[i][j]) continue;
          if (!pebbled.has(i) || !pebbled.has(j)) continue;
          const a = pts[i];
          const b = pts[j];
          ctx.strokeStyle = COLORS.edgeHot;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    const r = nodeRadius(g.n, w, h);
    const hover = state.hover?.side === side ? state.hover.node : null;

    // Nodes.
    for (let i = 0; i < g.n; i++) {
      const p = pts[i];
      const isHover = hover === i;
      const hasPebble = state.pairs.some((pair) => (side === "L" ? pair.L === i : pair.R === i));
      const stroke = isHover ? COLORS.nodeHotStroke : COLORS.nodeStroke;
      const fill = isHover ? COLORS.nodeHot : COLORS.node;

      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (hasPebble) {
        const idx = state.pairs.findIndex((pair) => (side === "L" ? pair.L === i : pair.R === i));
        const pebCol = idx % 2 === 0 ? COLORS.pebbleA : COLORS.pebbleB;
        ctx.strokeStyle = pebCol;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 2.1, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Labels.
      ctx.fillStyle = hasPebble ? COLORS.text : COLORS.muted;
      ctx.font = `600 ${Math.max(12, Math.floor(r * 0.95))}px ui-sans-serif, system-ui`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), p.x, p.y + 0.5);
    }

    // Move prompt overlay.
    if (state.phase === "awaitingDup" && side === state.awaitingSide) {
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = "rgba(0,0,0,.22)";
      ctx.fillRect(10, 10, w - 20, 44);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "rgba(255,255,255,.12)";
      ctx.strokeRect(10, 10, w - 20, 44);
      ctx.fillStyle = COLORS.text;
      ctx.font = "700 13px ui-sans-serif, system-ui";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("Duplicator: pick a reply node", 20, 32);
      ctx.restore();
    }
  }

  function pickNodeAt(pts, x, y, r) {
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      if (dx * dx + dy * dy <= r * r) return i;
    }
    return null;
  }

  function partialIsomorphismOK(gL, gR, pairs) {
    // Injective mapping (left->right and right->left).
    const mapLtoR = new Map();
    const mapRtoL = new Map();
    for (const p of pairs) {
      if (mapLtoR.has(p.L) && mapLtoR.get(p.L) !== p.R) return false;
      if (mapRtoL.has(p.R) && mapRtoL.get(p.R) !== p.L) return false;
      mapLtoR.set(p.L, p.R);
      mapRtoL.set(p.R, p.L);
    }

    // Adjacency preservation among pebbled nodes.
    const Lnodes = [...mapLtoR.keys()];
    for (let i = 0; i < Lnodes.length; i++) {
      for (let j = i + 1; j < Lnodes.length; j++) {
        const a = Lnodes[i];
        const b = Lnodes[j];
        const fa = mapLtoR.get(a);
        const fb = mapLtoR.get(b);
        const eL = gL.adj[a][b];
        const eR = gR.adj[fa][fb];
        if (eL !== eR) return false;
      }
    }
    return true;
  }

  function formatPairs(pairs) {
    if (pairs.length === 0) return "No pebbles yet. Click a node to start.";
    const parts = pairs.map((p, i) => {
      const left = String(p.L + 1);
      const right = String(p.R + 1);
      const k = i + 1;
      return `${k}. ${left}↔${right}`;
    });
    return `Pebbles: ${parts.join("  ")}`;
  }

  function shortState({ seed, n, density, k, pairs, swap }) {
    const pairStr = pairs.map((p) => `${p.L + 1}-${p.R + 1}`).join(",");
    const d = Math.round(density * 100);
    return `e03-grq|s=${encodeURIComponent(seed)}|n=${n}|d=${d}|k=${k}|sw=${swap ? 1 : 0}|p=${pairStr}`;
  }

  function parseState(str) {
    try {
      if (!str.startsWith("e03-grq|")) return null;
      const parts = str.split("|").slice(1);
      const kv = new Map(parts.map((p) => p.split("=").map((x) => x.trim())));
      const seed = decodeURIComponent(kv.get("s") || "");
      const n = parseInt(kv.get("n") || "8", 10);
      const d = parseInt(kv.get("d") || "28", 10);
      const k = parseInt(kv.get("k") || "5", 10);
      const swap = (kv.get("sw") || "0") === "1";
      const p = kv.get("p") || "";
      const pairs = p
        ? p
            .split(",")
            .filter(Boolean)
            .map((s) => {
              const [a, b] = s.split("-").map((x) => parseInt(x, 10) - 1);
              return { L: a, R: b };
            })
        : [];
      if (!Number.isFinite(n) || !Number.isFinite(d) || !Number.isFinite(k)) return null;
      return { seed, n, d, k, pairs, swap };
    } catch {
      return null;
    }
  }

  const state = {
    seed: "20260412",
    n: 8,
    density: 0.28,
    k: 5,
    swapSides: false,
    gL: null,
    gR: null,
    ptsL: [],
    ptsR: [],
    history: [],
    pairs: [],
    round: 0,
    phase: "awaitingSpoiler", // awaitingSpoiler | awaitingDup | finished
    awaitingSide: "R",
    pendingPick: null, // { side: "L"|"R", node: number }
    hover: null, // { side, node }
    dupMode: "auto",
    lastMessage: "",
    winner: null, // "Spoiler" | "Duplicator" | null
  };

  function snapshot() {
    return JSON.stringify({
      pairs: state.pairs,
      round: state.round,
      phase: state.phase,
      awaitingSide: state.awaitingSide,
      pendingPick: state.pendingPick,
      winner: state.winner,
      lastMessage: state.lastMessage,
    });
  }

  function restoreSnap(snap) {
    const s = JSON.parse(snap);
    state.pairs = s.pairs;
    state.round = s.round;
    state.phase = s.phase;
    state.awaitingSide = s.awaitingSide;
    state.pendingPick = s.pendingPick;
    state.winner = s.winner;
    state.lastMessage = s.lastMessage;
  }

  function setStatus(msg, tone = "muted") {
    state.lastMessage = msg;
    const icon =
      tone === "danger" ? "Spoiler wins." : tone === "win" ? "Duplicator survives." : "";
    const roundInfo =
      state.phase === "finished" ? "" : `Round ${Math.min(state.round + 1, state.k)} of ${state.k}.`;
    const extra = [roundInfo, icon].filter(Boolean).join(" ");
    ui.status.textContent = [msg, extra].filter(Boolean).join(" ");
  }

  function metaText(g) {
    return graphSignature(g);
  }

  function regenGraphs() {
    const base = `${state.seed}|n=${state.n}|d=${state.density.toFixed(4)}`;
    const rngA = mulberry32(hash32(base + "|A"));
    const rngB = mulberry32(hash32(base + "|B"));
    state.gL = makeGraph(state.n, state.density, rngA);
    state.gR = makeGraph(state.n, state.density, rngB);
    ui.leftMeta.textContent = metaText(state.gL);
    ui.rightMeta.textContent = metaText(state.gR);
  }

  function computeLayouts() {
    const dimsL = resizeCanvasToCSS(ui.left);
    const dimsR = resizeCanvasToCSS(ui.right);
    state.ptsL = circularLayout(state.gL.n, dimsL.w, dimsL.h);
    state.ptsR = circularLayout(state.gR.n, dimsR.w, dimsR.h);
    // Small deterministic jitter so layouts are not identical.
    const rngL = mulberry32(hash32(`${state.seed}|layout|L|${state.n}`));
    const rngR = mulberry32(hash32(`${state.seed}|layout|R|${state.n}`));
    const jitter = (rng, p) => {
      const j = Math.min(dimsL.w, dimsL.h) * 0.018;
      return { x: p.x + (rng() - 0.5) * 2 * j, y: p.y + (rng() - 0.5) * 2 * j };
    };
    state.ptsL = state.ptsL.map((p) => jitter(rngL, p));
    state.ptsR = state.ptsR.map((p) => jitter(rngR, p));
    return { dimsL, dimsR };
  }

  function render() {
    const dimsL = resizeCanvasToCSS(ui.left);
    const dimsR = resizeCanvasToCSS(ui.right);

    // Recompute layout if canvas size changed a lot.
    if (state.ptsL.length !== state.n || state.ptsR.length !== state.n) {
      computeLayouts();
    }

    drawGraph(ui.left.getContext("2d"), dimsL, state.gL, state.ptsL, state, "L");
    drawGraph(ui.right.getContext("2d"), dimsR, state.gR, state.ptsR, state, "R");
    ui.mapping.textContent = formatPairs(state.pairs);

    ui.undo.disabled = state.history.length === 0;
    ui.swap.disabled = state.pairs.length > 0 || state.phase === "awaitingDup";
  }

  function newGame(keepGraphs = true) {
    state.history = [];
    state.pairs = [];
    state.round = 0;
    state.phase = "awaitingSpoiler";
    state.awaitingSide = "R";
    state.pendingPick = null;
    state.hover = null;
    state.winner = null;

    if (!keepGraphs) regenGraphs();
    computeLayouts();
    setStatus("Click any node to make Spoiler's move.");
    render();
  }

  function swapSides() {
    [state.gL, state.gR] = [state.gR, state.gL];
    [state.ptsL, state.ptsR] = [state.ptsR, state.ptsL];
    state.swapSides = !state.swapSides;
    ui.leftMeta.textContent = metaText(state.gL);
    ui.rightMeta.textContent = metaText(state.gR);
    setStatus("Swapped sides.");
    render();
  }

  function finish(winner, msg) {
    state.phase = "finished";
    state.winner = winner;
    if (winner === "Spoiler") setStatus(msg, "danger");
    else setStatus(msg, "win");
    render();
  }

  function applyMove(pair) {
    state.history.push(snapshot());
    state.pairs.push(pair);

    const ok = partialIsomorphismOK(state.gL, state.gR, state.pairs);
    if (!ok) {
      finish("Spoiler", "Pebbles broke adjacency or equality. Duplicator loses.");
      return;
    }

    state.round++;
    if (state.round >= state.k) {
      finish("Duplicator", "k rounds reached. Duplicator survives this play.");
      return;
    }

    state.phase = "awaitingSpoiler";
    state.pendingPick = null;
    setStatus("Good reply. Spoiler to move.");
    render();
  }

  function greedyDuplicatorReply(spoilerSide, u) {
    // spoilerSide is side where Spoiler picked. Duplicator replies on the other side.
    // Build the candidate mapping after adding the new pair.
    const candidates = [];
    const otherSide = spoilerSide === "L" ? "R" : "L";
    const gA = spoilerSide === "L" ? state.gL : state.gR;
    const gB = spoilerSide === "L" ? state.gR : state.gL;
    const usedB = new Set(
      state.pairs.map((p) => (spoilerSide === "L" ? p.R : p.L))
    );
    for (let v = 0; v < gB.n; v++) {
      if (usedB.has(v)) continue;
      const proposed = state.pairs.map((p) =>
        spoilerSide === "L" ? { L: p.L, R: p.R } : { L: p.R, R: p.L }
      );
      proposed.push({ L: spoilerSide === "L" ? u : v, R: spoilerSide === "L" ? v : u });

      // Evaluate partial isomorphism in canonical (left->right) coordinates.
      const ok = spoilerSide === "L"
        ? partialIsomorphismOK(state.gL, state.gR, proposed)
        : partialIsomorphismOK(state.gL, state.gR, proposed.map((pp) => ({ L: pp.R, R: pp.L })));
      if (!ok) continue;

      // Score: prefer matching degrees and matching adjacency to existing pebbles.
      let score = 0;
      const degU = gA.adj[u].reduce((a, b) => a + (b ? 1 : 0), 0);
      const degV = gB.adj[v].reduce((a, b) => a + (b ? 1 : 0), 0);
      score -= Math.abs(degU - degV);
      for (const p of state.pairs) {
        const a = spoilerSide === "L" ? p.L : p.R;
        const b = spoilerSide === "L" ? p.R : p.L;
        const eA = gA.adj[u][a];
        const eB = gB.adj[v][b];
        score += eA === eB ? 0.6 : -2;
      }
      candidates.push({ v, score, otherSide });
    }
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0].v;
  }

  function onSpoilerPick(side, node) {
    if (state.phase !== "awaitingSpoiler") return;
    if (state.phase === "finished") return;

    const otherSide = side === "L" ? "R" : "L";
    state.phase = "awaitingDup";
    state.awaitingSide = otherSide;
    state.pendingPick = { side, node };
    setStatus(`Spoiler picked ${side === "L" ? "left" : "right"} node ${node + 1}.`);
    render();

    if (state.dupMode === "auto") {
      const v = greedyDuplicatorReply(side, node);
      if (v == null) {
        // No legal reply exists within our injective restriction.
        finish("Spoiler", "No reply keeps a partial isomorphism. Duplicator loses.");
        return;
      }
      // Apply after a short delay so the move reads as a response.
      window.setTimeout(() => {
        if (state.phase !== "awaitingDup" || !state.pendingPick) return;
        const pick = state.pendingPick;
        const pair = pick.side === "L" ? { L: pick.node, R: v } : { L: v, R: pick.node };
        applyMove(pair);
      }, 150);
    }
  }

  function onDuplicatorPick(side, node) {
    if (state.phase !== "awaitingDup") return;
    if (state.dupMode !== "human") return;
    if (side !== state.awaitingSide) return;
    const pick = state.pendingPick;
    if (!pick) return;
    const pair = pick.side === "L" ? { L: pick.node, R: node } : { L: node, R: pick.node };
    applyMove(pair);
  }

  function undo() {
    if (state.history.length === 0) return;
    const snap = state.history.pop();
    restoreSnap(snap);
    setStatus("Undid last pebble pair.");
    render();
  }

  function attachCanvasHandlers(canvas, side) {
    const getLocal = (ev) => {
      const rect = canvas.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top, rect };
    };

    canvas.addEventListener("mousemove", (ev) => {
      const { x, y, rect } = getLocal(ev);
      const pts = side === "L" ? state.ptsL : state.ptsR;
      const r = nodeRadius(state.n, rect.width, rect.height) + 5;
      const node = pickNodeAt(pts, x, y, r);
      state.hover = node == null ? null : { side, node };
      render();
    });

    canvas.addEventListener("mouseleave", () => {
      state.hover = null;
      render();
    });

    canvas.addEventListener("click", (ev) => {
      if (state.phase === "finished") return;
      const { x, y, rect } = getLocal(ev);
      const pts = side === "L" ? state.ptsL : state.ptsR;
      const r = nodeRadius(state.n, rect.width, rect.height) + 6;
      const node = pickNodeAt(pts, x, y, r);
      if (node == null) return;
      if (state.phase === "awaitingSpoiler") onSpoilerPick(side, node);
      else if (state.phase === "awaitingDup") onDuplicatorPick(side, node);
    });
  }

  function syncUI() {
    ui.nodesVal.textContent = String(state.n);
    ui.densityVal.textContent = `${Math.round(state.density * 100)}%`;
    ui.roundsVal.textContent = String(state.k);
    ui.seed.value = state.seed;
    ui.dupMode.value = state.dupMode;
  }

  function applyFromInputs() {
    state.n = parseInt(ui.nodes.value, 10);
    state.density = parseInt(ui.density.value, 10) / 100;
    state.k = parseInt(ui.rounds.value, 10);
    state.seed = (ui.seed.value || "").trim() || "0";
    state.dupMode = ui.dupMode.value === "human" ? "human" : "auto";
  }

  function copyState() {
    const text = shortState({
      seed: state.seed,
      n: state.n,
      density: state.density,
      k: state.k,
      pairs: state.pairs,
      swap: state.swapSides,
    });
    const write = async () => {
      if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
      // Fallback.
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "true");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    };
    write()
      .then(() => setStatus("Copied a short state string."))
      .catch(() => setStatus("Could not copy. Your browser blocked it."));
  }

  function maybeLoadFromHash() {
    const raw = (window.location.hash || "").replace(/^#/, "");
    if (!raw) return false;
    const parsed = parseState(raw);
    if (!parsed) return false;
    state.seed = parsed.seed || state.seed;
    state.n = clamp(parsed.n, 4, 14);
    state.density = clamp(parsed.d / 100, 0, 1);
    state.k = clamp(parsed.k, 1, 8);
    state.swapSides = !!parsed.swap;
    ui.nodes.value = String(state.n);
    ui.density.value = String(Math.round(state.density * 100));
    ui.rounds.value = String(state.k);
    ui.seed.value = state.seed;
    regenGraphs();
    computeLayouts();
    state.pairs = (parsed.pairs || []).filter(
      (p) =>
        Number.isInteger(p.L) &&
        Number.isInteger(p.R) &&
        p.L >= 0 &&
        p.R >= 0 &&
        p.L < state.n &&
        p.R < state.n
    );
    if (state.swapSides) swapSides();
    const ok = partialIsomorphismOK(state.gL, state.gR, state.pairs);
    state.round = state.pairs.length;
    if (!ok) {
      state.phase = "finished";
      state.winner = "Spoiler";
      setStatus("Loaded state, but pebbles already break isomorphism.", "danger");
    } else if (state.round >= state.k) {
      state.phase = "finished";
      state.winner = "Duplicator";
      setStatus("Loaded state. k rounds already reached.", "win");
    } else {
      state.phase = "awaitingSpoiler";
      setStatus("Loaded state. Spoiler to move.");
    }
    render();
    return true;
  }

  function wireUI() {
    const onParamChange = () => {
      applyFromInputs();
      syncUI();
    };
    ui.nodes.addEventListener("input", () => {
      onParamChange();
      regenGraphs();
      newGame(true);
    });
    ui.density.addEventListener("input", () => {
      onParamChange();
      regenGraphs();
      newGame(true);
    });
    ui.rounds.addEventListener("input", () => {
      onParamChange();
      syncUI();
      newGame(true);
    });
    ui.seed.addEventListener("change", () => {
      onParamChange();
      regenGraphs();
      newGame(true);
    });
    ui.dupMode.addEventListener("change", () => {
      onParamChange();
      syncUI();
      if (state.phase === "awaitingDup" && state.dupMode === "auto") {
        const pick = state.pendingPick;
        if (!pick) return;
        const v = greedyDuplicatorReply(pick.side, pick.node);
        if (v == null) {
          finish("Spoiler", "No reply keeps a partial isomorphism. Duplicator loses.");
          return;
        }
        const pair = pick.side === "L" ? { L: pick.node, R: v } : { L: v, R: pick.node };
        applyMove(pair);
      }
    });

    ui.regen.addEventListener("click", () => {
      applyFromInputs();
      syncUI();
      regenGraphs();
      newGame(true);
      setStatus("Regenerated graphs. Spoiler to move.");
    });

    ui.newGame.addEventListener("click", () => {
      applyFromInputs();
      syncUI();
      newGame(true);
    });

    ui.undo.addEventListener("click", undo);
    ui.swap.addEventListener("click", () => {
      if (state.pairs.length > 0 || state.phase === "awaitingDup") return;
      swapSides();
    });
    ui.copyState.addEventListener("click", copyState);

    window.addEventListener("resize", () => {
      computeLayouts();
      render();
    });

    // Paste state string into the seed box to load it.
    ui.seed.addEventListener("paste", (ev) => {
      const txt = (ev.clipboardData || window.clipboardData)?.getData("text") || "";
      const parsed = parseState(txt.trim());
      if (!parsed) return;
      ev.preventDefault();
      window.location.hash = txt.trim();
      maybeLoadFromHash();
    });
  }

  function init() {
    ui.nodes.value = String(state.n);
    ui.density.value = String(Math.round(state.density * 100));
    ui.rounds.value = String(state.k);
    ui.seed.value = state.seed;
    ui.dupMode.value = state.dupMode;
    syncUI();
    regenGraphs();
    computeLayouts();

    attachCanvasHandlers(ui.left, "L");
    attachCanvasHandlers(ui.right, "R");
    wireUI();

    const loaded = maybeLoadFromHash();
    if (!loaded) newGame(true);
  }

  init();
})();

