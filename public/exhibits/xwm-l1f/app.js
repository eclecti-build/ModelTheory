(() => {
  "use strict";

  /** @typedef {{n:number, adj:boolean[][], pos:{x:number,y:number}[]}} Graph */
  /** @typedef {{a:number[], b:number[]}} Pebbles */

  const canvasA = /** @type {HTMLCanvasElement} */ (document.getElementById("canvasA"));
  const canvasB = /** @type {HTMLCanvasElement} */ (document.getElementById("canvasB"));
  const ctxA = canvasA.getContext("2d");
  const ctxB = canvasB.getContext("2d");
  if (!ctxA || !ctxB) return;

  const roundsRange = /** @type {HTMLInputElement} */ (document.getElementById("rounds"));
  const roundsLabel = document.getElementById("roundsLabel");
  const sizeARange = /** @type {HTMLInputElement} */ (document.getElementById("sizeA"));
  const sizeALabel = document.getElementById("sizeALabel");
  const sizeBRange = /** @type {HTMLInputElement} */ (document.getElementById("sizeB"));
  const sizeBLabel = document.getElementById("sizeBLabel");

  const btnNewA = document.getElementById("newA");
  const btnNewB = document.getElementById("newB");
  const btnClone = document.getElementById("clone");
  const btnPreset = document.getElementById("preset");
  const btnReset = document.getElementById("reset");

  const hintA = document.getElementById("hintA");
  const hintB = document.getElementById("hintB");
  const roundNow = document.getElementById("roundNow");
  const statusText = document.getElementById("statusText");
  const pairsEl = document.getElementById("pairs");

  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

  const COLORS = [
    "#7cf0ff",
    "#ffb86b",
    "#73ffb1",
    "#c9a7ff",
    "#ff5c88",
    "#a8ff6b",
  ];

  /** @type {Graph} */
  let GA = makeRandomGraph(8, 0.26);
  /** @type {Graph} */
  let GB = makeRandomGraph(8, 0.26);

  /** @type {Pebbles} */
  let pebbles = { a: [], b: [] };
  let maxRounds = 4;
  let finished = false;

  // preset cycling
  const presets = [
    { name: "Path vs cycle (same size)", build: () => {
      const n = 8;
      GA = makePath(n);
      GB = makeCycle(n);
    }},
    { name: "Two cliques vs one clique (same size)", build: () => {
      const n = 8;
      GA = makeTwoCliques(n, 4, 4);
      GB = makeClique(n);
    }},
    { name: "Star vs matching (same size)", build: () => {
      const n = 8;
      GA = makeStar(n);
      GB = makeMatching(n);
    }},
    { name: "Clone then flip one edge", build: () => {
      GA = makeRandomGraph(9, 0.25);
      GB = cloneGraph(GA);
      nudgeGraph(GB, 1);
    }},
  ];
  let presetIdx = 0;

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rand01() { return Math.random(); }

  function makeEmptyGraph(n) {
    const adj = new Array(n).fill(0).map(() => new Array(n).fill(false));
    const pos = new Array(n).fill(0).map(() => ({ x: 0, y: 0 }));
    return { n, adj, pos };
  }

  /** Undirected, loop-free random graph. */
  function makeRandomGraph(n, p) {
    const g = makeEmptyGraph(n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const on = rand01() < p;
        g.adj[i][j] = on;
        g.adj[j][i] = on;
      }
    }
    return g;
  }

  function cloneGraph(g) {
    const h = makeEmptyGraph(g.n);
    for (let i = 0; i < g.n; i++) {
      for (let j = 0; j < g.n; j++) h.adj[i][j] = g.adj[i][j];
    }
    return h;
  }

  function nudgeGraph(g, flips) {
    for (let k = 0; k < flips; k++) {
      const i = (Math.random() * g.n) | 0;
      let j = (Math.random() * g.n) | 0;
      if (i === j) j = (j + 1) % g.n;
      const a = Math.min(i, j), b = Math.max(i, j);
      g.adj[a][b] = !g.adj[a][b];
      g.adj[b][a] = g.adj[a][b];
    }
  }

  function makePath(n) {
    const g = makeEmptyGraph(n);
    for (let i = 0; i < n - 1; i++) {
      g.adj[i][i + 1] = true;
      g.adj[i + 1][i] = true;
    }
    return g;
  }

  function makeCycle(n) {
    const g = makePath(n);
    g.adj[0][n - 1] = true;
    g.adj[n - 1][0] = true;
    return g;
  }

  function makeClique(n) {
    const g = makeEmptyGraph(n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        g.adj[i][j] = true;
        g.adj[j][i] = true;
      }
    }
    return g;
  }

  function makeTwoCliques(n, aSize, bSize) {
    const g = makeEmptyGraph(n);
    const a = aSize;
    const b = bSize;
    for (let i = 0; i < a; i++) for (let j = i + 1; j < a; j++) g.adj[i][j] = g.adj[j][i] = true;
    for (let i = a; i < a + b; i++) for (let j = i + 1; j < a + b; j++) g.adj[i][j] = g.adj[j][i] = true;
    return g;
  }

  function makeStar(n) {
    const g = makeEmptyGraph(n);
    for (let i = 1; i < n; i++) g.adj[0][i] = g.adj[i][0] = true;
    return g;
  }

  function makeMatching(n) {
    const g = makeEmptyGraph(n);
    for (let i = 0; i + 1 < n; i += 2) {
      g.adj[i][i + 1] = true;
      g.adj[i + 1][i] = true;
    }
    return g;
  }

  function layoutCircle(g, canvas) {
    const r = canvas.getBoundingClientRect();
    const w = Math.max(320, r.width);
    const h = Math.max(260, r.height);
    const cx = w * 0.5;
    const cy = h * 0.52;
    const rad = Math.min(w, h) * 0.34;
    for (let i = 0; i < g.n; i++) {
      const a = (i / g.n) * Math.PI * 2 - Math.PI / 2;
      g.pos[i] = { x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad };
    }
  }

  function resizeCanvas(canvas, ctx) {
    const r = canvas.getBoundingClientRect();
    const w = Math.max(320, r.width);
    const h = Math.max(260, r.height);
    canvas.width = Math.floor(w * DPR);
    canvas.height = Math.floor(h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function drawGraph(ctx, canvas, g, sideName) {
    const r = canvas.getBoundingClientRect();
    const w = r.width, h = r.height;
    ctx.clearRect(0, 0, w, h);

    // faint background specks
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = sideName === "A" ? "rgba(124,240,255,.18)" : "rgba(255,184,107,.15)";
    for (let i = 0; i < 90; i++) ctx.fillRect(rand01() * w, rand01() * h, 1, 1);
    ctx.restore();

    // edges
    ctx.save();
    for (let i = 0; i < g.n; i++) {
      for (let j = i + 1; j < g.n; j++) {
        if (!g.adj[i][j]) continue;
        const pi = g.pos[i], pj = g.pos[j];
        ctx.strokeStyle = "rgba(255,255,255,.18)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(pi.x, pi.y);
        ctx.lineTo(pj.x, pj.y);
        ctx.stroke();
      }
    }
    ctx.restore();

    // nodes
    for (let i = 0; i < g.n; i++) {
      const p = g.pos[i];
      const idx = sideName === "A" ? pebbles.a.indexOf(i) : pebbles.b.indexOf(i);
      const hasPebble = idx !== -1;
      const color = hasPebble ? COLORS[idx % COLORS.length] : null;

      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,.10)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.18)";
      ctx.lineWidth = 1.4;
      ctx.stroke();

      if (hasPebble && color) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 22, 0, Math.PI * 2);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }

      ctx.fillStyle = "rgba(255,255,255,.92)";
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), p.x, p.y);
      ctx.restore();
    }

    // warning banner if finished
    if (finished) {
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = "rgba(0,0,0,.45)";
      ctx.fillRect(10, 10, w - 20, 30);
      ctx.strokeStyle = "rgba(255,255,255,.10)";
      ctx.strokeRect(10, 10, w - 20, 30);
      ctx.fillStyle = "rgba(255,255,255,.85)";
      ctx.font = "12px ui-sans-serif, system-ui, Segoe UI, Roboto, Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Game over. Reset to play again.", w / 2, 25);
      ctx.restore();
    }
  }

  function drawAll() {
    resizeCanvas(canvasA, ctxA);
    resizeCanvas(canvasB, ctxB);
    layoutCircle(GA, canvasA);
    layoutCircle(GB, canvasB);
    drawGraph(ctxA, canvasA, GA, "A");
    drawGraph(ctxB, canvasB, GB, "B");
  }

  function nearestNode(g, canvas, x, y) {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < g.n; i++) {
      const dx = g.pos[i].x - x;
      const dy = g.pos[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return bestD <= 19 * 19 ? best : -1;
  }

  function partialIsoOK(G1, G2, p) {
    const t = p.a.length;
    for (let i = 0; i < t; i++) {
      for (let j = 0; j < t; j++) {
        const eq1 = p.a[i] === p.a[j];
        const eq2 = p.b[i] === p.b[j];
        if (eq1 !== eq2) return false;
        const e1 = G1.adj[p.a[i]][p.a[j]];
        const e2 = G2.adj[p.b[i]][p.b[j]];
        if (e1 !== e2) return false;
      }
    }
    return true;
  }

  function pairsText() {
    if (pebbles.a.length === 0) return "(none yet)";
    const lines = [];
    for (let i = 0; i < pebbles.a.length; i++) {
      const c = COLORS[i % COLORS.length];
      lines.push(`r${i + 1}: A${pebbles.a[i]}  ↔  B${pebbles.b[i]}   ${c}`);
    }
    return lines.join("\n");
  }

  function setStatus(msg) {
    statusText.textContent = msg;
    pairsEl.textContent = pairsText();
    roundNow.textContent = `${Math.min(pebbles.a.length + 1, maxRounds)} / ${maxRounds}`;
  }

  function resetGame() {
    pebbles = { a: [], b: [] };
    finished = false;
    setStatus("Pick a node in A or B.");
    drawAll();
  }

  function winSpoiler(reason) {
    finished = true;
    setStatus(`Spoiler wins. ${reason}`);
    drawAll();
  }

  function winDuplicator() {
    finished = true;
    setStatus("Duplicator survives all rounds. Duplicator wins.");
    drawAll();
  }

  function addPebblePair(aNode, bNode) {
    pebbles = { a: pebbles.a.concat([aNode]), b: pebbles.b.concat([bNode]) };
  }

  // Duplicator search with memo and time budget
  /** @type {Map<string, boolean>} */
  let memo = new Map();
  let searchDeadline = 0;

  function keyFor(p, left) {
    return `${left}|${p.a.join(",")}|${p.b.join(",")}`;
  }

  function dupWins(p, left) {
    if (performance.now() > searchDeadline) return null;
    if (!partialIsoOK(GA, GB, p)) return false;
    if (left === 0) return true;
    const k = keyFor(p, left);
    if (memo.has(k)) return memo.get(k);

    // Spoiler chooses a side and a node
    // Duplicator must be able to answer every choice
    for (let moveSide = 0; moveSide < 2; moveSide++) {
      const Gs = moveSide === 0 ? GA : GB;
      const Gr = moveSide === 0 ? GB : GA;
      for (let v = 0; v < Gs.n; v++) {
        let canAnswer = false;
        for (let u = 0; u < Gr.n; u++) {
          const p2 = moveSide === 0
            ? { a: p.a.concat([v]), b: p.b.concat([u]) }
            : { a: p.a.concat([u]), b: p.b.concat([v]) };
          if (!partialIsoOK(GA, GB, p2)) continue;
          const rec = dupWins(p2, left - 1);
          if (rec === null) return null;
          if (rec) { canAnswer = true; break; }
        }
        if (!canAnswer) {
          memo.set(k, false);
          return false;
        }
      }
    }

    memo.set(k, true);
    return true;
  }

  function chooseResponseForUserMove(fromSide, v) {
    // fromSide: "A" means user picked in A so AI responds in B
    const leftAfter = maxRounds - (pebbles.a.length + 1);
    memo = new Map();
    searchDeadline = performance.now() + 35;

    const candidates = [];
    if (fromSide === "A") {
      for (let u = 0; u < GB.n; u++) candidates.push({ a: v, b: u });
    } else {
      for (let u = 0; u < GA.n; u++) candidates.push({ a: u, b: v });
    }

    // try for a winning reply first
    for (const c of candidates) {
      const p2 = { a: pebbles.a.concat([c.a]), b: pebbles.b.concat([c.b]) };
      if (!partialIsoOK(GA, GB, p2)) continue;
      const rec = dupWins(p2, leftAfter);
      if (rec === true) return c;
      if (rec === null) break;
    }

    // fallback: any reply that does not lose immediately
    for (const c of candidates) {
      const p2 = { a: pebbles.a.concat([c.a]), b: pebbles.b.concat([c.b]) };
      if (partialIsoOK(GA, GB, p2)) return c;
    }
    return candidates[0];
  }

  function applyMove(fromSide, v) {
    if (finished) return;
    if (pebbles.a.length >= maxRounds) return;

    const r = pebbles.a.length + 1;
    setStatus(`Round ${r}. Thinking...`);

    // Let the UI paint before deeper search.
    requestAnimationFrame(() => {
      const reply = chooseResponseForUserMove(fromSide, v);
      addPebblePair(reply.a, reply.b);

      if (!partialIsoOK(GA, GB, pebbles)) {
        winSpoiler("The pebbled pattern does not match.");
        return;
      }

      const msg = fromSide === "A"
        ? `You played A${v}. Duplicator replied B${reply.b}.`
        : `You played B${v}. Duplicator replied A${reply.a}.`;
      setStatus(msg);
      drawAll();

      if (pebbles.a.length >= maxRounds && !finished) {
        winDuplicator();
      }
    });
  }

  function onCanvasClick(side, ev) {
    const canvas = side === "A" ? canvasA : canvasB;
    const g = side === "A" ? GA : GB;
    const r = canvas.getBoundingClientRect();
    const x = ev.clientX - r.left;
    const y = ev.clientY - r.top;
    const hit = nearestNode(g, canvas, x, y);
    if (hit === -1) return;
    applyMove(side, hit);
  }

  function setRounds(v) {
    maxRounds = v;
    roundsLabel.textContent = String(v);
    resetGame();
  }
  function setSizeA(v) {
    sizeALabel.textContent = String(v);
    GA = makeRandomGraph(v, 0.26);
    resetGame();
  }
  function setSizeB(v) {
    sizeBLabel.textContent = String(v);
    GB = makeRandomGraph(v, 0.26);
    resetGame();
  }

  function applyPreset() {
    const p = presets[presetIdx % presets.length];
    presetIdx++;
    p.build();
    sizeARange.value = String(GA.n);
    sizeALabel.textContent = String(GA.n);
    sizeBRange.value = String(GB.n);
    sizeBLabel.textContent = String(GB.n);
    setStatus(`Preset: ${p.name}. Pick a node in A or B.`);
    pebbles = { a: [], b: [] };
    finished = false;
    drawAll();
  }

  function cloneAndNudge() {
    GB = cloneGraph(GA);
    nudgeGraph(GB, 2);
    sizeBRange.value = String(GB.n);
    sizeBLabel.textContent = String(GB.n);
    resetGame();
    setStatus("Cloned A into B, then nudged B. Pick a node.");
  }

  function init() {
    roundsLabel.textContent = roundsRange.value;
    sizeALabel.textContent = sizeARange.value;
    sizeBLabel.textContent = sizeBRange.value;
    maxRounds = parseInt(roundsRange.value, 10);

    canvasA.addEventListener("pointerdown", (ev) => onCanvasClick("A", ev));
    canvasB.addEventListener("pointerdown", (ev) => onCanvasClick("B", ev));
    window.addEventListener("resize", () => drawAll());

    roundsRange.addEventListener("input", () => setRounds(parseInt(roundsRange.value, 10)));
    sizeARange.addEventListener("input", () => setSizeA(parseInt(sizeARange.value, 10)));
    sizeBRange.addEventListener("input", () => setSizeB(parseInt(sizeBRange.value, 10)));

    btnNewA.addEventListener("click", () => { GA = makeRandomGraph(GA.n, 0.26); resetGame(); });
    btnNewB.addEventListener("click", () => { GB = makeRandomGraph(GB.n, 0.26); resetGame(); });
    btnClone.addEventListener("click", () => cloneAndNudge());
    btnPreset.addEventListener("click", () => applyPreset());
    btnReset.addEventListener("click", () => resetGame());

    hintA.textContent = "Click a node to play your move in A.";
    hintB.textContent = "Click a node to play your move in B.";
    resetGame();
    drawAll();
  }

  init();
})();

