// Back and Forth - a small finite-graph game.

const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function nowSeed() {
  const a = Date.now() >>> 0;
  const b = (performance.now() * 1000) >>> 0;
  return (a ^ ((b << 13) | (b >>> 19))) >>> 0;
}

function makeUndirectedAdj(n, p, rnd) {
  const adj = new Uint8Array(n * n);
  let m = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const e = rnd() < p ? 1 : 0;
      if (e) m++;
      adj[i * n + j] = e;
      adj[j * n + i] = e;
    }
  }
  return { adj, m };
}

function circleLayout(n, w, h, rnd) {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.36;
  const pts = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const jx = (rnd() - 0.5) * 0.12;
    const jy = (rnd() - 0.5) * 0.12;
    pts[i] = {
      x: cx + Math.cos(a + jx) * r,
      y: cy + Math.sin(a + jy) * r,
    };
  }
  return pts;
}

function formatP(p) {
  return (Math.round(p * 100) / 100).toFixed(2);
}

const palette = [
  "#9AE6FF",
  "#B8FFB0",
  "#FFD99A",
  "#E1B3FF",
  "#FF9AC2",
  "#B6C4FF",
  "#9AFFD6",
  "#FFC7A6",
  "#C6FF9A",
  "#FFB39A",
  "#B0FFF5",
  "#D6A6FF",
];

function pairColor(idx) {
  return palette[idx % palette.length];
}

function makeCanvasView(canvas) {
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  const state = {
    canvas,
    ctx,
    dpr: 1,
    w: 1,
    h: 1,
    cssW: 1,
    cssH: 1,
  };

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2.5);
    state.dpr = dpr;
    state.cssW = Math.max(1, r.width);
    state.cssH = Math.max(1, r.height);
    state.w = Math.max(1, Math.floor(state.cssW * dpr));
    state.h = Math.max(1, Math.floor(state.cssH * dpr));
    canvas.width = state.w;
    canvas.height = state.h;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  resize();

  // Expose the live state object so reads reflect resizes.
  state.resize = resize;
  return state;
}

function hitTestNode(pt, nodes, x, y) {
  let best = -1;
  let bestD2 = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const dx = x - nodes[i].x;
    const dy = y - nodes[i].y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  return { idx: best, d2: bestD2 };
}

function drawGraph(view, graph, ui) {
  const { ctx } = view;
  const { n, adj, nodes } = graph;
  ctx.clearRect(0, 0, view.cssW, view.cssH);

  // Edges
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(255,255,255,.14)";
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (!adj[i * n + j]) continue;
      ctx.moveTo(nodes[i].x, nodes[i].y);
      ctx.lineTo(nodes[j].x, nodes[j].y);
    }
  }
  ctx.stroke();

  // Nodes
  const r = clamp(Math.min(view.cssW, view.cssH) / (n <= 10 ? 18 : n <= 22 ? 24 : 30), 7, 13);
  ctx.font = `600 ${clamp(r + 2, 10, 14)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (let i = 0; i < n; i++) {
    const isHint = ui.hintSet && ui.hintSet.has(i);
    const isPicked = ui.pickedNode === i;
    const mappedIdx = ui.pairIndexForNode ? ui.pairIndexForNode[i] : -1;

    let fill = "rgba(255,255,255,.06)";
    let stroke = "rgba(255,255,255,.22)";
    let ring = null;
    if (mappedIdx >= 0) {
      ring = pairColor(mappedIdx);
      fill = "rgba(255,255,255,.08)";
      stroke = "rgba(255,255,255,.28)";
    }
    if (isHint) {
      ring = "rgba(184,255,176,.92)";
      fill = "rgba(184,255,176,.10)";
      stroke = "rgba(184,255,176,.55)";
    }
    if (isPicked) {
      ring = "rgba(154,230,255,.95)";
      fill = "rgba(154,230,255,.10)";
      stroke = "rgba(154,230,255,.55)";
    }

    const { x, y } = nodes[i];
    if (ring) {
      ctx.beginPath();
      ctx.arc(x, y, r + 4, 0, Math.PI * 2);
      ctx.strokeStyle = ring;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = "rgba(234,240,255,.92)";
    ctx.fillText(String(i + 1), x, y + 0.5);
  }
}

function computePairIndices(moves, n) {
  const a = new Int16Array(n);
  const b = new Int16Array(n);
  a.fill(-1);
  b.fill(-1);
  let next = 0;
  for (const mv of moves) {
    if (!mv.addedNewPair) continue;
    const idx = next++;
    if (mv.spoilerSide === "A") {
      a[mv.spoilerNode] = idx;
      b[mv.replyNode] = idx;
    } else {
      b[mv.spoilerNode] = idx;
      a[mv.replyNode] = idx;
    }
  }
  return { a, b };
}

function buildMapsFromMoves(moves, n) {
  const mapAtoB = new Int16Array(n);
  const mapBtoA = new Int16Array(n);
  mapAtoB.fill(-1);
  mapBtoA.fill(-1);
  for (const mv of moves) {
    if (mv.spoilerSide === "A") {
      mapAtoB[mv.spoilerNode] = mv.replyNode;
      mapBtoA[mv.replyNode] = mv.spoilerNode;
    } else {
      mapBtoA[mv.spoilerNode] = mv.replyNode;
      mapAtoB[mv.replyNode] = mv.spoilerNode;
    }
  }
  return { mapAtoB, mapBtoA };
}

function sameSet(arr) {
  const s = new Set();
  for (const x of arr) s.add(x);
  return s;
}

function main() {
  const els = {
    n: /** @type {HTMLInputElement} */ ($("#n")),
    p: /** @type {HTMLInputElement} */ ($("#p")),
    k: /** @type {HTMLInputElement} */ ($("#k")),
    nVal: $("#nVal"),
    pVal: $("#pVal"),
    kVal: $("#kVal"),
    kInline: $("#kInline"),
    newGraphs: /** @type {HTMLButtonElement} */ ($("#newGraphs")),
    resetGame: /** @type {HTMLButtonElement} */ ($("#resetGame")),
    undo: /** @type {HTMLButtonElement} */ ($("#undo")),
    computerSpoiler: /** @type {HTMLButtonElement} */ ($("#computerSpoiler")),
    hints: /** @type {HTMLInputElement} */ ($("#hints")),
    metaA: $("#metaA"),
    metaB: $("#metaB"),
    canvasA: /** @type {HTMLCanvasElement} */ ($("#canvasA")),
    canvasB: /** @type {HTMLCanvasElement} */ ($("#canvasB")),
    statusLine: $("#statusLine"),
    statusSub: $("#statusSub"),
  };

  const viewA = makeCanvasView(els.canvasA);
  const viewB = makeCanvasView(els.canvasB);

  /** @type {{n:number, adj:Uint8Array, m:number, nodes:{x:number,y:number}[]}} */
  let graphA = { n: 0, adj: new Uint8Array(0), m: 0, nodes: [] };
  /** @type {{n:number, adj:Uint8Array, m:number, nodes:{x:number,y:number}[]}} */
  let graphB = { n: 0, adj: new Uint8Array(0), m: 0, nodes: [] };

  /** @type {{spoilerSide:"A"|"B", spoilerNode:number, replyNode:number, addedNewPair:boolean}[]} */
  let moves = [];

  /** @type {"spoilerPick"|"replyPick"|"over"} */
  let phase = "spoilerPick";
  /** @type {"A"|"B"|null} */
  let pendingSpoilerSide = null;
  /** @type {number} */
  let pendingSpoilerNode = -1;
  /** @type {Set<number>|null} */
  let pendingReplies = null;
  /** @type {"A"|"B"|null} */
  let pendingReplySide = null;

  const worker = new Worker("./worker.js");
  let requestId = 1;
  /** @type {Map<number, (msg:any)=>void>} */
  const inflight = new Map();

  worker.onmessage = (e) => {
    const msg = e.data;
    if (!msg || typeof msg !== "object") return;
    if (msg.type && msg.type.endsWith(":result") && typeof msg.requestId === "number") {
      const cb = inflight.get(msg.requestId);
      if (cb) {
        inflight.delete(msg.requestId);
        cb(msg);
      }
    }
    if (msg.type === "error") {
      els.statusLine.textContent = "Worker error.";
      els.statusSub.textContent = String(msg.message || "Unknown error.");
    }
  };

  function callWorker(type, payload) {
    const id = requestId++;
    return new Promise((resolve) => {
      inflight.set(id, resolve);
      worker.postMessage({ type, requestId: id, ...payload });
    });
  }

  function setStatus(line, sub) {
    els.statusLine.textContent = line;
    els.statusSub.textContent = sub || "";
  }

  function updateControlsText() {
    const n = parseInt(els.n.value, 10) || 18;
    const p = clamp((parseInt(els.p.value, 10) || 30) / 100, 0, 1);
    const k = parseInt(els.k.value, 10) || 6;
    els.nVal.textContent = String(n);
    els.pVal.textContent = formatP(p);
    els.kVal.textContent = String(k);
    els.kInline.textContent = String(k);
  }

  function updateMeta() {
    const possible = (graphA.n * (graphA.n - 1)) / 2;
    els.metaA.textContent = `${graphA.n} nodes, ${graphA.m} edges`;
    els.metaB.textContent = `${graphB.n} nodes, ${graphB.m} edges`;
    if (!possible) return;
  }

  function resetRoundState() {
    phase = "spoilerPick";
    pendingSpoilerSide = null;
    pendingSpoilerNode = -1;
    pendingReplies = null;
    pendingReplySide = null;
  }

  function currentK() {
    return parseInt(els.k.value, 10) || 6;
  }

  function roundNumber() {
    return moves.length + (phase === "replyPick" ? 1 : 0);
  }

  function render() {
    const maps = buildMapsFromMoves(moves, graphA.n);
    const pairIdx = computePairIndices(moves, graphA.n);
    const hintOn = !!els.hints.checked;
    const hintSetA = hintOn && pendingReplySide === "A" && pendingReplies ? pendingReplies : null;
    const hintSetB = hintOn && pendingReplySide === "B" && pendingReplies ? pendingReplies : null;

    const pickedA = pendingSpoilerSide === "A" ? pendingSpoilerNode : -1;
    const pickedB = pendingSpoilerSide === "B" ? pendingSpoilerNode : -1;

    drawGraph(viewA, graphA, {
      pickedNode: pickedA,
      hintSet: hintSetA,
      pairIndexForNode: pairIdx.a,
    });
    drawGraph(viewB, graphB, {
      pickedNode: pickedB,
      hintSet: hintSetB,
      pairIndexForNode: pairIdx.b,
    });

    els.undo.disabled = moves.length === 0;

    const k = currentK();
    if (phase === "over") {
      els.computerSpoiler.disabled = true;
      return;
    }
    if (phase === "spoilerPick") {
      els.computerSpoiler.disabled = false;
      setStatus(
        `Round ${moves.length + 1} of ${k}. Pick a spoiler vertex.`,
        "Click any numbered circle in either graph."
      );
      return;
    }
    // replyPick
    els.computerSpoiler.disabled = true;
    const sideName = pendingReplySide === "A" ? "left" : "right";
    const c = pendingReplies ? pendingReplies.size : 0;
    setStatus(
      `Round ${moves.length + 1} of ${k}. Reply on the ${sideName}.`,
      `Legal replies: ${c}. ${hintOn ? "Hints are on." : "Hints are off."}`
    );
  }

  async function computeLegalRepliesForPending() {
    if (pendingSpoilerSide == null || pendingSpoilerNode < 0) return;
    const { mapAtoB, mapBtoA } = buildMapsFromMoves(moves, graphA.n);
    const out = await callWorker("legalReplies", {
      spoilerSide: pendingSpoilerSide,
      spoilerNode: pendingSpoilerNode,
      mapAtoB: Array.from(mapAtoB),
      mapBtoA: Array.from(mapBtoA),
    });
    if (!out || out.type !== "legalReplies:result") return;
    pendingReplySide = out.replySide;
    pendingReplies = sameSet(out.replies || []);
  }

  function isNewPair(spoilerSide, spoilerNode, replyNode) {
    const { mapAtoB, mapBtoA } = buildMapsFromMoves(moves, graphA.n);
    if (spoilerSide === "A") {
      if (mapAtoB[spoilerNode] === replyNode) return false;
      if (mapAtoB[spoilerNode] !== -1) return false;
      if (mapBtoA[replyNode] !== -1) return false;
      return true;
    }
    if (mapBtoA[spoilerNode] === replyNode) return false;
    if (mapBtoA[spoilerNode] !== -1) return false;
    if (mapAtoB[replyNode] !== -1) return false;
    return true;
  }

  async function pickSpoiler(side, node) {
    if (phase !== "spoilerPick") return;
    if (phase === "over") return;
    pendingSpoilerSide = side;
    pendingSpoilerNode = node;
    pendingReplies = null;
    pendingReplySide = null;
    phase = "replyPick";
    await computeLegalRepliesForPending();
    // Immediate loss if no legal replies.
    if (!pendingReplies || pendingReplies.size === 0) {
      phase = "over";
      setStatus("No legal reply. Spoiler wins.", "Try lower density, or fewer rounds.");
    }
    render();
  }

  function endIfDone() {
    const k = currentK();
    if (moves.length >= k) {
      phase = "over";
      setStatus("You survived all rounds. Duplicator wins.", "Make it harder by raising rounds, nodes, or density.");
      render();
      return true;
    }
    return false;
  }

  function applyReply(node) {
    if (phase !== "replyPick") return;
    if (!pendingReplies || pendingReplySide == null || pendingSpoilerSide == null || pendingSpoilerNode < 0) return;
    if (!pendingReplies.has(node)) {
      phase = "over";
      setStatus("Illegal reply. Spoiler wins.", "Use hints, or undo and try again.");
      render();
      return;
    }
    const spoilerSide = pendingSpoilerSide;
    const spoilerNode = pendingSpoilerNode;
    const replyNode = node;
    moves = moves.concat([
      {
        spoilerSide,
        spoilerNode,
        replyNode,
        addedNewPair: isNewPair(spoilerSide, spoilerNode, replyNode),
      },
    ]);
    resetRoundState();
    if (endIfDone()) return;
    render();
  }

  function canvasPos(canvas, ev) {
    const r = canvas.getBoundingClientRect();
    const x = ev.clientX - r.left;
    const y = ev.clientY - r.top;
    return { x, y };
  }

  function onCanvasClick(side, canvas, graph, ev) {
    if (phase === "over") return;
    const { x, y } = canvasPos(canvas, ev);
    const { idx, d2 } = hitTestNode(graph.nodes, graph.nodes, x, y);
    if (idx < 0) return;
    const r = clamp(Math.min(canvas.clientWidth, canvas.clientHeight) / (graph.n <= 10 ? 18 : graph.n <= 22 ? 24 : 30), 7, 13);
    const hitR = r + 8;
    if (d2 > hitR * hitR) return;

    if (phase === "spoilerPick") {
      pickSpoiler(side, idx);
      return;
    }
    if (phase === "replyPick") {
      if (pendingReplySide !== side) return;
      applyReply(idx);
    }
  }

  async function newGraphs() {
    const n = parseInt(els.n.value, 10) || 18;
    const p = clamp((parseInt(els.p.value, 10) || 30) / 100, 0, 1);
    const seed = nowSeed();
    const rndA = mulberry32(seed ^ 0xA53A9E37);
    const rndB = mulberry32(seed ^ 0x3C1D2B71);

    const ga = makeUndirectedAdj(n, p, rndA);
    const gb = makeUndirectedAdj(n, p, rndB);
    graphA = {
      n,
      adj: ga.adj,
      m: ga.m,
      nodes: circleLayout(n, viewA.cssW, viewA.cssH, rndA),
    };
    graphB = {
      n,
      adj: gb.adj,
      m: gb.m,
      nodes: circleLayout(n, viewB.cssW, viewB.cssH, rndB),
    };

    moves = [];
    resetRoundState();
    worker.postMessage({ type: "setGraphs", n, adjA: graphA.adj, adjB: graphB.adj });
    updateMeta();
    render();
  }

  function resetGame() {
    moves = [];
    resetRoundState();
    render();
  }

  function undo() {
    if (moves.length === 0) return;
    moves = moves.slice(0, -1);
    resetRoundState();
    render();
  }

  async function computerSpoilerStep() {
    if (phase !== "spoilerPick") return;
    if (phase === "over") return;
    const { mapAtoB, mapBtoA } = buildMapsFromMoves(moves, graphA.n);
    const out = await callWorker("bestSpoilerMove", {
      mapAtoB: Array.from(mapAtoB),
      mapBtoA: Array.from(mapBtoA),
    });
    if (!out || out.type !== "bestSpoilerMove:result") return;
    const pick = out.pick;
    if (!pick) {
      phase = "over";
      setStatus("No moves.", "This should not happen. Try new graphs.");
      render();
      return;
    }
    await pickSpoiler(pick.spoilerSide, pick.v);
  }

  // Wire up.
  updateControlsText();
  els.n.addEventListener("input", () => updateControlsText());
  els.p.addEventListener("input", () => updateControlsText());
  els.k.addEventListener("input", () => updateControlsText());
  els.newGraphs.addEventListener("click", () => newGraphs());
  els.resetGame.addEventListener("click", () => resetGame());
  els.undo.addEventListener("click", () => undo());
  els.computerSpoiler.addEventListener("click", () => computerSpoilerStep());
  els.hints.addEventListener("change", () => render());

  els.canvasA.addEventListener("click", (ev) => onCanvasClick("A", els.canvasA, graphA, ev));
  els.canvasB.addEventListener("click", (ev) => onCanvasClick("B", els.canvasB, graphB, ev));

  // Keep layouts synced with resizes.
  const relayout = () => {
    if (!graphA.n) return;
    const seed = nowSeed();
    const rndA = mulberry32(seed ^ 0x1C4E93D1);
    const rndB = mulberry32(seed ^ 0xD2A3B915);
    graphA.nodes = circleLayout(graphA.n, viewA.cssW, viewA.cssH, rndA);
    graphB.nodes = circleLayout(graphB.n, viewB.cssW, viewB.cssH, rndB);
    render();
  };
  window.addEventListener("resize", () => relayout(), { passive: true });

  setStatus("Loading.", "Building graphs.");
  newGraphs().then(() => {
    setStatus(`Round 1 of ${currentK()}. Pick a spoiler vertex.`, "Click any numbered circle in either graph.");
    render();
  });
}

main();

