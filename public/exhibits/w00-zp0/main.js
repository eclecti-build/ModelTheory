(() => {
  "use strict";

  const $ = (id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing element: ${id}`);
    return el;
  };

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  function makeAdj(n) {
    const adj = Array.from({ length: n }, () => Array(n).fill(false));
    return adj;
  }

  function clearAdj(adj) {
    const n = adj.length;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) adj[i][j] = false;
    }
  }

  function randomizeAdj(adj, p, rng) {
    const n = adj.length;
    for (let i = 0; i < n; i++) {
      adj[i][i] = false;
      for (let j = i + 1; j < n; j++) {
        const e = rng() < p;
        adj[i][j] = e;
        adj[j][i] = e;
      }
    }
  }

  function toggleEdge(adj, i, j) {
    if (i === j) return;
    const v = !adj[i][j];
    adj[i][j] = v;
    adj[j][i] = v;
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

  function hashSeed() {
    const s = `${Date.now()}-${Math.random()}`;
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function fitCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: rect.width, h: rect.height, dpr };
  }

  function circleLayout(n, w, h) {
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.max(40, Math.min(w, h) * 0.34);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
    return pts;
  }

  function nearestNode(pts, x, y, maxDist) {
    let best = -1;
    let bestD2 = maxDist * maxDist;
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  }

  function fmtNode(i) {
    return String.fromCharCode(97 + i);
  }

  const state = {
    n: 8,
    k: 5,
    p: 0.3,
    seed: hashSeed(),
    rng: mulberry32(hashSeed()),
    A: makeAdj(8),
    B: makeAdj(8),
    editA: false,
    editB: false,
    editPickA: null,
    editPickB: null,
    phase: "idle", // idle | spoiler | duplicator | done
    round: 0,
    spoilerPick: null, // { side: 'A'|'B', node }
    pairs: [], // {a, b, spoilerSide, spoilerNode, dupNode}
    winner: null, // 'spoiler'|'duplicator'
    autoDup: false,
  };

  const ui = {
    nodes: $("nodes"),
    rounds: $("rounds"),
    prob: $("prob"),
    randomBoth: $("randomBoth"),
    clearBoth: $("clearBoth"),
    start: $("start"),
    undo: $("undo"),
    autoDup: $("autoDup"),
    editA: $("editA"),
    editB: $("editB"),
    randomA: $("randomA"),
    randomB: $("randomB"),
    clearA: $("clearA"),
    clearB: $("clearB"),
    canvasA: $("canvasA"),
    canvasB: $("canvasB"),
    hintA: $("hintA"),
    hintB: $("hintB"),
    statusLine: $("statusLine"),
    subLine: $("subLine"),
    pill: $("pill"),
    movesList: $("movesList"),
    helpLine: $("helpLine"),
  };

  function setSize(n) {
    state.n = n;
    state.A = makeAdj(n);
    state.B = makeAdj(n);
    state.editPickA = null;
    state.editPickB = null;
    resetMatch(false);
    renderAll();
  }

  function setRounds(k) {
    state.k = k;
    resetMatch(false);
    renderAll();
  }

  function setProb(p) {
    state.p = p;
  }

  function randomize(which) {
    const rng = mulberry32((state.seed + hashSeed()) >>> 0);
    if (which === "A" || which === "both") randomizeAdj(state.A, state.p, rng);
    if (which === "B" || which === "both") randomizeAdj(state.B, state.p, rng);
    state.editPickA = null;
    state.editPickB = null;
    resetMatch(false);
    renderAll();
  }

  function clear(which) {
    if (which === "A" || which === "both") clearAdj(state.A);
    if (which === "B" || which === "both") clearAdj(state.B);
    state.editPickA = null;
    state.editPickB = null;
    resetMatch(false);
    renderAll();
  }

  function resetMatch(hard) {
    state.phase = hard ? "spoiler" : "idle";
    state.round = 0;
    state.spoilerPick = null;
    state.pairs = [];
    state.winner = null;
  }

  function nodeUsed(side, node) {
    if (side === "A") return state.pairs.some((p) => p.a === node);
    return state.pairs.some((p) => p.b === node);
  }

  function mappingHolds(adjA, adjB, pairs) {
    for (let i = 0; i < pairs.length; i++) {
      for (let j = 0; j < pairs.length; j++) {
        const ai = pairs[i].a;
        const aj = pairs[j].a;
        const bi = pairs[i].b;
        const bj = pairs[j].b;
        if (adjA[ai][aj] !== adjB[bi][bj]) return false;
      }
    }
    return true;
  }

  function stepSpoiler(side, node) {
    if (state.phase !== "spoiler") return;
    if (nodeUsed(side, node)) {
      bumpHelp("That node is already used in the mapping.");
      return;
    }
    state.spoilerPick = { side, node };
    state.phase = "duplicator";
    bumpHelp(`Duplicator: pick a node in Graph ${side === "A" ? "B" : "A"}.`);
    renderAll();
    if (state.autoDup) {
      window.setTimeout(() => {
        if (state.phase !== "duplicator" || !state.spoilerPick) return;
        const choice = suggestDuplicatorMove(state.spoilerPick.side, state.spoilerPick.node);
        if (choice != null) stepDuplicator(state.spoilerPick.side === "A" ? "B" : "A", choice);
      }, 220);
    }
  }

  function stepDuplicator(side, node) {
    if (state.phase !== "duplicator" || !state.spoilerPick) return;
    const other = state.spoilerPick.side;
    if (side === other) return;
    if (nodeUsed(side, node)) {
      bumpHelp("That node is already used in the mapping.");
      return;
    }
    const a = other === "A" ? state.spoilerPick.node : node;
    const b = other === "A" ? node : state.spoilerPick.node;

    state.pairs.push({
      a,
      b,
      spoilerSide: other,
      spoilerNode: state.spoilerPick.node,
      dupNode: node,
    });

    const ok = mappingHolds(state.A, state.B, state.pairs);
    if (!ok) {
      state.phase = "done";
      state.winner = "spoiler";
      state.spoilerPick = null;
      bumpHelp("Mismatch found. Spoiler wins.");
      renderAll();
      return;
    }

    state.round += 1;
    state.spoilerPick = null;
    if (state.round >= state.k) {
      state.phase = "done";
      state.winner = "duplicator";
      bumpHelp("Mapping survived all rounds. Duplicator wins.");
      renderAll();
      return;
    }

    state.phase = "spoiler";
    bumpHelp("Spoiler: pick a node in either graph.");
    renderAll();
  }

  function suggestDuplicatorMove(spoilerSide, spoilerNode) {
    const targetSide = spoilerSide === "A" ? "B" : "A";
    const candidates = [];
    for (let i = 0; i < state.n; i++) {
      if (!nodeUsed(targetSide, i)) candidates.push(i);
    }
    if (candidates.length === 0) return null;

    const adjS = spoilerSide === "A" ? state.A : state.B;
    const adjT = spoilerSide === "A" ? state.B : state.A;

    const mapped = state.pairs.map((p) => ({
      s: spoilerSide === "A" ? p.a : p.b,
      t: spoilerSide === "A" ? p.b : p.a,
    }));

    function scoreCandidate(tNode) {
      let mismatch = 0;
      let match = 0;
      for (const m of mapped) {
        const sEdge = adjS[spoilerNode][m.s];
        const tEdge = adjT[tNode][m.t];
        if (sEdge === tEdge) match += 1;
        else mismatch += 2;
      }
      return { mismatch, match };
    }

    let best = candidates[0];
    let bestScore = scoreCandidate(best);
    for (let idx = 1; idx < candidates.length; idx++) {
      const c = candidates[idx];
      const sc = scoreCandidate(c);
      if (sc.mismatch < bestScore.mismatch) {
        best = c;
        bestScore = sc;
      } else if (sc.mismatch === bestScore.mismatch && sc.match > bestScore.match) {
        best = c;
        bestScore = sc;
      }
    }
    return best;
  }

  function undo() {
    if (state.phase === "idle") return;
    if (state.pairs.length === 0 && state.phase !== "duplicator") {
      resetMatch(false);
      renderAll();
      return;
    }
    if (state.phase === "duplicator" && state.spoilerPick) {
      state.spoilerPick = null;
      state.phase = "spoiler";
      bumpHelp("Spoiler: pick a node in either graph.");
      renderAll();
      return;
    }
    if (state.pairs.length > 0) {
      state.pairs.pop();
      state.round = Math.max(0, state.round - 1);
      state.spoilerPick = null;
      state.winner = null;
      state.phase = "spoiler";
      bumpHelp("Spoiler: pick a node in either graph.");
      renderAll();
    }
  }

  let helpTimeout = null;
  function bumpHelp(text) {
    ui.helpLine.textContent = text;
    if (helpTimeout) window.clearTimeout(helpTimeout);
    helpTimeout = window.setTimeout(() => {
      ui.helpLine.textContent = "";
    }, 3600);
  }

  function statusText() {
    if (state.phase === "idle") {
      return {
        pill: "Not started",
        line: "Build graphs, then start a match.",
        sub: "Spoiler moves first after you start.",
      };
    }
    if (state.phase === "done") {
      const who = state.winner === "spoiler" ? "Spoiler wins" : "Duplicator wins";
      return {
        pill: "Finished",
        line: who,
        sub: state.winner === "spoiler"
          ? "A mismatch appeared in the chosen nodes."
          : "Adjacency stayed consistent for every chosen pair.",
      };
    }
    const r = state.round + 1;
    const base = `Round ${r} of ${state.k}.`;
    if (state.phase === "spoiler") {
      return { pill: "Playing", line: `${base} Spoiler to move.`, sub: "Pick a node in either graph." };
    }
    return {
      pill: "Playing",
      line: `${base} Duplicator to move.`,
      sub: `Answer in Graph ${state.spoilerPick && state.spoilerPick.side === "A" ? "B" : "A"}.`,
    };
  }

  function moveList() {
    ui.movesList.textContent = "";
    for (let i = 0; i < state.pairs.length; i++) {
      const p = state.pairs[i];
      const li = document.createElement("li");
      const pickSide = p.spoilerSide;
      const sGraph = pickSide;
      const tGraph = pickSide === "A" ? "B" : "A";
      const sNode = fmtNode(p.spoilerNode);
      const tNode = fmtNode(p.dupNode);
      const aNode = fmtNode(p.a);
      const bNode = fmtNode(p.b);
      li.textContent = `Spoiler: ${sGraph}.${sNode}, Duplicator: ${tGraph}.${tNode}  (map A.${aNode} ↔ B.${bNode})`;
      ui.movesList.appendChild(li);
    }
  }

  function drawGraph(canvas, side) {
    const adj = side === "A" ? state.A : state.B;
    const fit = fitCanvas(canvas);
    const { ctx, w, h } = fit;
    ctx.clearRect(0, 0, w, h);

    const n = state.n;
    const pts = circleLayout(n, w, h);
    const rNode = Math.max(10, Math.min(16, Math.min(w, h) * 0.03));

    const used = new Set((side === "A" ? state.pairs.map((p) => p.a) : state.pairs.map((p) => p.b)));

    let spoilerHere = null;
    if (state.spoilerPick && state.spoilerPick.side === side) spoilerHere = state.spoilerPick.node;

    const highlightOther = new Set();
    if (state.spoilerPick && state.phase === "duplicator" && state.spoilerPick.side !== side) {
      for (const p of state.pairs) {
        const idx = side === "A" ? p.a : p.b;
        highlightOther.add(idx);
      }
    }

    ctx.save();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!adj[i][j]) continue;
        const a = pts[i];
        const b = pts[j];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.restore();

    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const isUsed = used.has(i);
      const isSpoiler = spoilerHere === i;
      const isEditPick = (side === "A" ? state.editPickA : state.editPickB) === i;

      let fill = "rgba(255,255,255,0.08)";
      let stroke = "rgba(255,255,255,0.25)";
      if (isUsed) {
        fill = "rgba(130,240,200,0.16)";
        stroke = "rgba(130,240,200,0.55)";
      }
      if (highlightOther.has(i)) {
        fill = "rgba(140,200,255,0.12)";
        stroke = "rgba(140,200,255,0.45)";
      }
      if (isEditPick) {
        fill = "rgba(255,210,140,0.16)";
        stroke = "rgba(255,210,140,0.65)";
      }
      if (isSpoiler) {
        fill = "rgba(255,140,200,0.18)";
        stroke = "rgba(255,140,200,0.75)";
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, rNode, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = stroke;
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,0.88)";
      ctx.font = `600 ${Math.max(12, Math.floor(rNode * 0.9))}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(fmtNode(i), p.x, p.y + 0.5);
    }

    return { pts, rNode };
  }

  const renderCache = {
    A: { pts: [], rNode: 14 },
    B: { pts: [], rNode: 14 },
  };

  function renderAll() {
    renderCache.A = drawGraph(ui.canvasA, "A");
    renderCache.B = drawGraph(ui.canvasB, "B");

    ui.editA.checked = state.editA;
    ui.editB.checked = state.editB;
    ui.autoDup.checked = state.autoDup;

    ui.hintA.textContent = hintFor("A");
    ui.hintB.textContent = hintFor("B");

    const st = statusText();
    ui.pill.textContent = st.pill;
    ui.statusLine.textContent = st.line;
    ui.subLine.textContent = st.sub;
    moveList();
  }

  function hintFor(side) {
    const edit = side === "A" ? state.editA : state.editB;
    const pick = side === "A" ? state.editPickA : state.editPickB;
    if (edit) {
      if (pick == null) return "Edit mode: click a node, then another node to toggle an edge.";
      return `Edit mode: selected ${fmtNode(pick)}. Click a second node to toggle the edge.`;
    }
    if (state.phase === "idle") return "Not in a match. Edit edges or randomize, then start.";
    if (state.phase === "done") return "Match finished. You can undo or start again.";
    if (state.phase === "spoiler") return "Spoiler can play here.";
    if (state.phase === "duplicator") {
      if (state.spoilerPick && state.spoilerPick.side === side) return "Waiting for Duplicator on the other graph.";
      return "Duplicator can play here.";
    }
    return "";
  }

  function onCanvasClick(side, ev) {
    const canvas = side === "A" ? ui.canvasA : ui.canvasB;
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const cache = side === "A" ? renderCache.A : renderCache.B;
    const maxDist = Math.max(26, cache.rNode * 2.2);
    const i = nearestNode(cache.pts, x, y, maxDist);
    if (i < 0) return;

    const edit = side === "A" ? state.editA : state.editB;
    if (edit) {
      const cur = side === "A" ? state.editPickA : state.editPickB;
      if (cur == null) {
        if (side === "A") state.editPickA = i;
        else state.editPickB = i;
        renderAll();
        return;
      }
      if (cur === i) {
        if (side === "A") state.editPickA = null;
        else state.editPickB = null;
        renderAll();
        return;
      }
      const adj = side === "A" ? state.A : state.B;
      toggleEdge(adj, cur, i);
      if (side === "A") state.editPickA = null;
      else state.editPickB = null;
      resetMatch(false);
      renderAll();
      return;
    }

    if (state.phase === "idle") return;
    if (state.phase === "done") return;
    if (state.phase === "spoiler") stepSpoiler(side, i);
    else if (state.phase === "duplicator") stepDuplicator(side, i);
  }

  function startMatch() {
    state.editPickA = null;
    state.editPickB = null;
    state.phase = "spoiler";
    state.round = 0;
    state.spoilerPick = null;
    state.pairs = [];
    state.winner = null;
    bumpHelp("Spoiler: pick a node in either graph.");
    renderAll();
  }

  function bind() {
    ui.nodes.addEventListener("change", () => {
      const n = clamp(parseInt(ui.nodes.value, 10) || 8, 2, 14);
      ui.nodes.value = String(n);
      setSize(n);
    });
    ui.rounds.addEventListener("change", () => {
      const k = clamp(parseInt(ui.rounds.value, 10) || 5, 1, 10);
      ui.rounds.value = String(k);
      setRounds(k);
    });
    ui.prob.addEventListener("change", () => {
      const p = clamp(parseFloat(ui.prob.value) || 0.3, 0, 1);
      ui.prob.value = p.toFixed(2);
      setProb(p);
    });

    ui.randomBoth.addEventListener("click", () => randomize("both"));
    ui.clearBoth.addEventListener("click", () => clear("both"));
    ui.randomA.addEventListener("click", () => randomize("A"));
    ui.randomB.addEventListener("click", () => randomize("B"));
    ui.clearA.addEventListener("click", () => clear("A"));
    ui.clearB.addEventListener("click", () => clear("B"));
    ui.start.addEventListener("click", () => startMatch());
    ui.undo.addEventListener("click", () => undo());

    ui.autoDup.addEventListener("change", () => {
      state.autoDup = !!ui.autoDup.checked;
    });

    ui.editA.addEventListener("change", () => {
      state.editA = !!ui.editA.checked;
      state.editPickA = null;
      resetMatch(false);
      renderAll();
    });
    ui.editB.addEventListener("change", () => {
      state.editB = !!ui.editB.checked;
      state.editPickB = null;
      resetMatch(false);
      renderAll();
    });

    ui.canvasA.addEventListener("click", (ev) => onCanvasClick("A", ev));
    ui.canvasB.addEventListener("click", (ev) => onCanvasClick("B", ev));

    window.addEventListener("resize", () => renderAll());
  }

  function init() {
    ui.nodes.value = String(state.n);
    ui.rounds.value = String(state.k);
    ui.prob.value = state.p.toFixed(2);
    bind();
    randomize("both");
    renderAll();
  }

  init();
})();

