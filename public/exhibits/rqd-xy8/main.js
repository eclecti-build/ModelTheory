(() => {
  "use strict";

  const el = (id) => document.getElementById(id);

  const ui = {
    status: el("status"),
    n: el("n"),
    nVal: el("nVal"),
    density: el("density"),
    densityVal: el("densityVal"),
    k: el("k"),
    kVal: el("kVal"),
    seed: el("seed"),
    newSeed: el("newSeed"),
    regen: el("regen"),
    reset: el("reset"),
    moveA: el("moveA"),
    moveB: el("moveB"),
    canvasA: el("canvasA"),
    canvasB: el("canvasB"),
    hintA: el("hintA"),
    hintB: el("hintB"),
    log: el("log"),
    clearLog: el("clearLog"),
  };

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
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

  function randomSeed() {
    const now = Date.now() >>> 0;
    const jitter = (Math.random() * 0xffffffff) >>> 0;
    return (now ^ (jitter + 0x9e3779b9)) >>> 0;
  }

  function makeGraph(n, density, rng) {
    const adj = Array.from({ length: n }, () => Array(n).fill(false));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const edge = rng() < density;
        adj[i][j] = edge;
        adj[j][i] = edge;
      }
    }
    return { n, adj };
  }

  function degree(g, v) {
    let d = 0;
    for (let i = 0; i < g.n; i++) if (g.adj[v][i]) d++;
    return d;
  }

  function edge(g, u, v) {
    if (u < 0 || v < 0) return false;
    return !!g.adj[u][v];
  }

  function formatDensity(x) {
    return `${Math.round(x * 100)}%`;
  }

  function niceInt(n) {
    return Number.isFinite(n) ? String(n) : "";
  }

  const palette = [
    "#8be9fd",
    "#6ee7b7",
    "#fbbf24",
    "#fb7185",
    "#a78bfa",
    "#22c55e",
    "#60a5fa",
    "#f472b6",
  ];

  const state = {
    moveSide: "A",
    n: 8,
    density: 0.25,
    k: 4,
    seed: randomSeed(),
    rng: null,
    graphs: { A: null, B: null },
    pairs: [],
    winner: null,
    lastViolation: null,
    hover: { A: -1, B: -1 },
    layout: { A: null, B: null },
  };

  function setStatus(text, tone = "info") {
    const pill =
      tone === "good"
        ? `<span class="pill good">ok</span>`
        : tone === "bad"
          ? `<span class="pill bad">broken</span>`
          : tone === "warn"
            ? `<span class="pill warn">watch</span>`
            : "";
    ui.status.innerHTML = `<div>${escapeHtml(text)} ${pill}</div>`;
  }

  function escapeHtml(s) {
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function clearLog() {
    ui.log.innerHTML = "";
  }

  function appendLog(text, tone = null) {
    const li = document.createElement("li");
    li.textContent = text;
    if (tone === "bad") li.style.color = "rgba(251,113,133,.95)";
    if (tone === "good") li.style.color = "rgba(110,231,183,.95)";
    ui.log.appendChild(li);
    ui.log.scrollTop = ui.log.scrollHeight;
  }

  function roundIndex() {
    return state.pairs.length + 1;
  }

  function isGameOver() {
    return !!state.winner;
  }

  function resetGameOnly() {
    state.pairs = [];
    state.winner = null;
    state.lastViolation = null;
    clearLog();
    setStatus(instructionText(), "info");
    renderAll();
  }

  function regenerateGraphs() {
    state.seed = sanitizeSeed(ui.seed.value);
    state.rng = mulberry32(state.seed);
    state.graphs.A = makeGraph(state.n, state.density, state.rng);
    state.graphs.B = makeGraph(state.n, state.density, state.rng);
    resetGameOnly();
    appendLog(`seed=${state.seed} n=${state.n} density=${formatDensity(state.density)} k=${state.k}`);
  }

  function sanitizeSeed(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return randomSeed();
    return (Math.trunc(n) >>> 0) || 1;
  }

  function instructionText() {
    if (state.winner === "Spoiler") {
      return "Spoiler wins. Partial isomorphism broke.";
    }
    if (state.winner === "Duplicator") {
      return `Duplicator wins. Survived ${state.k} rounds.`;
    }
    return `Round ${roundIndex()} of ${state.k}. Move in ${state.moveSide}. Click a vertex.`;
  }

  function updateHints() {
    const a = state.moveSide === "A" && !isGameOver() ? "Your move is here." : "";
    const b = state.moveSide === "B" && !isGameOver() ? "Your move is here." : "";
    ui.hintA.textContent = a;
    ui.hintB.textContent = b;
  }

  function setMoveSide(side) {
    state.moveSide = side;
    ui.moveA.classList.toggle("isOn", side === "A");
    ui.moveB.classList.toggle("isOn", side === "B");
    updateHints();
    if (!isGameOver()) setStatus(instructionText(), "info");
    renderAll();
  }

  function checkPartialIsomorphism() {
    const A = state.graphs.A;
    const B = state.graphs.B;
    const pairs = state.pairs;
    for (let i = 0; i < pairs.length; i++) {
      for (let j = 0; j < pairs.length; j++) {
        const ai = pairs[i].a;
        const aj = pairs[j].a;
        const bi = pairs[i].b;
        const bj = pairs[j].b;

        const eqA = ai === aj;
        const eqB = bi === bj;
        if (eqA !== eqB) {
          return {
            ok: false,
            reason: `equality mismatch at pebbles ${i + 1} and ${j + 1}`,
            i,
            j,
          };
        }

        const eA = edge(A, ai, aj);
        const eB = edge(B, bi, bj);
        if (eA !== eB) {
          return {
            ok: false,
            reason: `edge mismatch between pebbles ${i + 1} and ${j + 1}`,
            i,
            j,
          };
        }
      }
    }
    return { ok: true };
  }

  function duplicatorChoose(fromSide, vChosen) {
    const A = state.graphs.A;
    const B = state.graphs.B;
    const pairs = state.pairs;
    const rng = state.rng || Math.random;

    const targetGraph = fromSide === "A" ? B : A;
    const sourceGraph = fromSide === "A" ? A : B;

    const degV = degree(sourceGraph, vChosen);

    let best = 0;
    let bestScore = Infinity;
    for (let w = 0; w < targetGraph.n; w++) {
      let score = 0;
      const degW = degree(targetGraph, w);
      score += Math.abs(degW - degV) * 0.35;

      for (let i = 0; i < pairs.length; i++) {
        const a = pairs[i].a;
        const b = pairs[i].b;
        const srcOther = fromSide === "A" ? a : b;
        const tgtOther = fromSide === "A" ? b : a;

        const eqSrc = vChosen === srcOther;
        const eqTgt = w === tgtOther;
        if (eqSrc !== eqTgt) score += 1000;

        const eSrc = edge(sourceGraph, vChosen, srcOther);
        const eTgt = edge(targetGraph, w, tgtOther);
        if (eSrc !== eTgt) score += 4.0;
      }

      score += rng() * 0.01;
      if (score < bestScore) {
        bestScore = score;
        best = w;
      }
    }
    return best;
  }

  function playMove(fromSide, vChosen) {
    if (isGameOver()) return;

    const round = roundIndex();
    const w = duplicatorChoose(fromSide, vChosen);

    if (fromSide === "A") {
      state.pairs.push({ a: vChosen, b: w });
      appendLog(`r${round}: Spoiler A:${vChosen} -> Duplicator B:${w}`);
    } else {
      state.pairs.push({ a: w, b: vChosen });
      appendLog(`r${round}: Spoiler B:${vChosen} -> Duplicator A:${w}`);
    }

    const check = checkPartialIsomorphism();
    if (!check.ok) {
      state.winner = "Spoiler";
      state.lastViolation = check;
      appendLog(`break: ${check.reason}`, "bad");
      setStatus(`${instructionText()} (${check.reason})`, "bad");
      updateHints();
      renderAll();
      return;
    }

    if (state.pairs.length >= state.k) {
      state.winner = "Duplicator";
      appendLog("survived all rounds", "good");
      setStatus(instructionText(), "good");
      updateHints();
      renderAll();
      return;
    }

    setStatus(instructionText(), "info");
    updateHints();
    renderAll();
  }

  function computeLayout(canvas, n) {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(240, Math.floor(rect.height));
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.36;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
    return { w, h, pts };
  }

  function resizeCanvas(canvas, layout) {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    canvas.width = Math.floor(layout.w * dpr);
    canvas.height = Math.floor(layout.h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function pebbleColor(idx) {
    return palette[idx % palette.length];
  }

  function drawGraph(side) {
    const canvas = side === "A" ? ui.canvasA : ui.canvasB;
    const g = state.graphs[side];
    if (!g) return;

    const layout = computeLayout(canvas, g.n);
    state.layout[side] = layout;
    const ctx = resizeCanvas(canvas, layout);

    ctx.clearRect(0, 0, layout.w, layout.h);

    const edgeStroke = "rgba(233,238,249,0.12)";
    ctx.lineWidth = 1;
    ctx.strokeStyle = edgeStroke;
    for (let i = 0; i < g.n; i++) {
      for (let j = i + 1; j < g.n; j++) {
        if (!g.adj[i][j]) continue;
        const p = layout.pts[i];
        const q = layout.pts[j];
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
    }

    const pebbled = new Map();
    for (let r = 0; r < state.pairs.length; r++) {
      const v = side === "A" ? state.pairs[r].a : state.pairs[r].b;
      if (!pebbled.has(v)) pebbled.set(v, []);
      pebbled.get(v).push(r);
    }

    const hoverV = state.hover[side];

    for (let i = 0; i < g.n; i++) {
      const p = layout.pts[i];
      const rings = pebbled.get(i) || [];
      const isHover = i === hoverV && !isGameOver();
      const baseR = Math.max(10, Math.min(layout.w, layout.h) * 0.032);

      ctx.beginPath();
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.arc(p.x, p.y, baseR + (isHover ? 2 : 0), 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = isHover ? "rgba(139,233,253,0.55)" : "rgba(233,238,249,0.18)";
      ctx.stroke();

      for (let ri = 0; ri < rings.length; ri++) {
        const r = rings[ri];
        ctx.beginPath();
        ctx.lineWidth = 3;
        ctx.strokeStyle = pebbleColor(r);
        ctx.arc(p.x, p.y, baseR + 5 + ri * 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.font = `${Math.round(baseR * 1.05)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(233,238,249,0.88)";
      ctx.fillText(String(i), p.x, p.y + 0.5);
    }

    if (isGameOver() && state.lastViolation && state.winner === "Spoiler") {
      const { i, j } = state.lastViolation;
      const a = side === "A" ? state.pairs[i].a : state.pairs[i].b;
      const b = side === "A" ? state.pairs[j].a : state.pairs[j].b;
      const p = layout.pts[a];
      const q = layout.pts[b];
      ctx.beginPath();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(251,113,133,0.55)";
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
  }

  function renderAll() {
    updateHints();
    drawGraph("A");
    drawGraph("B");
  }

  function pickVertexFromCanvas(side, evt) {
    const canvas = side === "A" ? ui.canvasA : ui.canvasB;
    const layout = state.layout[side] || computeLayout(canvas, state.n);
    const rect = canvas.getBoundingClientRect();
    const x = evt.clientX - rect.left;
    const y = evt.clientY - rect.top;
    const baseR = Math.max(10, Math.min(layout.w, layout.h) * 0.032);
    const hitR = baseR + 8;

    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < layout.pts.length; i++) {
      const p = layout.pts[i];
      const dx = x - p.x;
      const dy = y - p.y;
      const d = Math.hypot(dx, dy);
      if (d < hitR && d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function onMoveCanvas(side, evt) {
    const v = pickVertexFromCanvas(side, evt);
    if (state.hover[side] !== v) {
      state.hover[side] = v;
      renderAll();
    }
  }

  function onLeaveCanvas(side) {
    state.hover[side] = -1;
    renderAll();
  }

  function onClickCanvas(side, evt) {
    if (isGameOver()) return;
    if (state.moveSide !== side) return;
    const v = pickVertexFromCanvas(side, evt);
    if (v < 0) return;
    playMove(side, v);
  }

  function syncControlsToState() {
    ui.n.value = String(state.n);
    ui.density.value = String(state.density);
    ui.k.value = String(state.k);
    ui.seed.value = String(state.seed);
    ui.nVal.textContent = niceInt(state.n);
    ui.densityVal.textContent = formatDensity(state.density);
    ui.kVal.textContent = niceInt(state.k);
  }

  function bindUI() {
    ui.n.addEventListener("input", () => {
      state.n = Math.max(4, Math.min(14, Number(ui.n.value) | 0));
      ui.nVal.textContent = niceInt(state.n);
    });
    ui.n.addEventListener("change", () => regenerateGraphs());

    ui.density.addEventListener("input", () => {
      state.density = clamp01(Number(ui.density.value));
      ui.densityVal.textContent = formatDensity(state.density);
    });
    ui.density.addEventListener("change", () => regenerateGraphs());

    ui.k.addEventListener("input", () => {
      state.k = Math.max(1, Math.min(8, Number(ui.k.value) | 0));
      ui.kVal.textContent = niceInt(state.k);
      if (!isGameOver()) setStatus(instructionText(), "info");
    });
    ui.k.addEventListener("change", () => resetGameOnly());

    ui.seed.addEventListener("change", () => regenerateGraphs());

    ui.newSeed.addEventListener("click", () => {
      state.seed = randomSeed();
      ui.seed.value = String(state.seed);
      regenerateGraphs();
    });

    ui.regen.addEventListener("click", () => regenerateGraphs());
    ui.reset.addEventListener("click", () => resetGameOnly());
    ui.clearLog.addEventListener("click", () => clearLog());

    ui.moveA.addEventListener("click", () => setMoveSide("A"));
    ui.moveB.addEventListener("click", () => setMoveSide("B"));

    ui.canvasA.addEventListener("mousemove", (e) => onMoveCanvas("A", e));
    ui.canvasB.addEventListener("mousemove", (e) => onMoveCanvas("B", e));
    ui.canvasA.addEventListener("mouseleave", () => onLeaveCanvas("A"));
    ui.canvasB.addEventListener("mouseleave", () => onLeaveCanvas("B"));
    ui.canvasA.addEventListener("click", (e) => onClickCanvas("A", e));
    ui.canvasB.addEventListener("click", (e) => onClickCanvas("B", e));

    window.addEventListener("resize", () => renderAll());
  }

  function init() {
    state.seed = sanitizeSeed(state.seed);
    state.rng = mulberry32(state.seed);
    syncControlsToState();
    bindUI();
    regenerateGraphs();
    setMoveSide("A");
  }

  init();
})();
