(() => {
  const NS = "http://www.w3.org/2000/svg";
  const $ = (sel) => document.querySelector(sel);

  const svgA = $("#svgA");
  const svgB = $("#svgB");
  const modePill = $("#modePill");
  const mapPill = $("#mapPill");
  const confPill = $("#confPill");
  const logEl = $("#log");

  const newTwinBtn = $("#newTwin");
  const newCousinBtn = $("#newCousin");
  const hintBtn = $("#hint");
  const resetBtn = $("#reset");
  const labelsEl = $("#labels");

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

  function randInt(rng, a, b) {
    return a + Math.floor(rng() * (b - a + 1));
  }

  function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  function makeGraph(n) {
    const adj = new Array(n).fill(0).map(() => new Array(n).fill(false));
    return { n, adj };
  }

  function addEdge(g, i, j) {
    if (i === j) return;
    g.adj[i][j] = true;
    g.adj[j][i] = true;
  }

  function hasEdge(g, i, j) {
    return g.adj[i][j] === true;
  }

  function edgeCount(g) {
    let m = 0;
    for (let i = 0; i < g.n; i++) for (let j = i + 1; j < g.n; j++) if (g.adj[i][j]) m++;
    return m;
  }

  function degrees(g) {
    const d = new Array(g.n).fill(0);
    for (let i = 0; i < g.n; i++) {
      let c = 0;
      for (let j = 0; j < g.n; j++) if (g.adj[i][j]) c++;
      d[i] = c;
    }
    return d;
  }

  function degreeMultisetKey(g) {
    return degrees(g).slice().sort((a, b) => a - b).join(",");
  }

  function isConnected(g) {
    const seen = new Array(g.n).fill(false);
    const q = [0];
    seen[0] = true;
    while (q.length) {
      const v = q.pop();
      for (let u = 0; u < g.n; u++) {
        if (!seen[u] && g.adj[v][u]) {
          seen[u] = true;
          q.push(u);
        }
      }
    }
    return seen.every(Boolean);
  }

  function genConnectedGraph(n, extraEdgeProb, rng) {
    const g = makeGraph(n);

    // Random tree first.
    const order = new Array(n).fill(0).map((_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    for (let i = 1; i < n; i++) {
      const a = order[i];
      const b = order[randInt(rng, 0, i - 1)];
      addEdge(g, a, b);
    }

    // Extra edges.
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (g.adj[i][j]) continue;
        if (rng() < extraEdgeProb) addEdge(g, i, j);
      }
    }

    return g;
  }

  function permuteGraph(g, perm) {
    const h = makeGraph(g.n);
    for (let i = 0; i < g.n; i++) {
      for (let j = i + 1; j < g.n; j++) {
        if (g.adj[i][j]) addEdge(h, perm[i], perm[j]);
      }
    }
    return h;
  }

  function randomPermutation(n, rng) {
    const p = new Array(n).fill(0).map((_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [p[i], p[j]] = [p[j], p[i]];
    }
    return p;
  }

  function initialPositions(n, w, h, rng) {
    const pts = new Array(n).fill(0).map(() => ({
      x: w * (0.18 + rng() * 0.64),
      y: h * (0.18 + rng() * 0.64),
      vx: 0,
      vy: 0,
    }));
    return pts;
  }

  function layoutForce(g, rng) {
    const w = 1000;
    const h = 700;
    const pts = initialPositions(g.n, w, h, rng);
    const kRep = 1200;
    const kSpring = 0.0036;
    const springLen = 180;

    for (let iter = 0; iter < 220; iter++) {
      for (let i = 0; i < g.n; i++) {
        pts[i].vx *= 0.86;
        pts[i].vy *= 0.86;
      }

      // Repulsion.
      for (let i = 0; i < g.n; i++) {
        for (let j = i + 1; j < g.n; j++) {
          const a = pts[i];
          const b = pts[j];
          let dx = a.x - b.x;
          let dy = a.y - b.y;
          const d2 = dx * dx + dy * dy + 40;
          const inv = 1 / d2;
          const f = kRep * inv;
          dx *= f;
          dy *= f;
          a.vx += dx;
          a.vy += dy;
          b.vx -= dx;
          b.vy -= dy;
        }
      }

      // Springs on edges.
      for (let i = 0; i < g.n; i++) {
        for (let j = i + 1; j < g.n; j++) {
          if (!g.adj[i][j]) continue;
          const a = pts[i];
          const b = pts[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
          const stretch = d - springLen;
          const f = stretch * kSpring;
          const fx = (dx / d) * f;
          const fy = (dy / d) * f;
          a.vx += fx;
          a.vy += fy;
          b.vx -= fx;
          b.vy -= fy;
        }
      }

      // Centering and integrate.
      for (let i = 0; i < g.n; i++) {
        const p = pts[i];
        const cx = w * 0.5;
        const cy = h * 0.5;
        p.vx += (cx - p.x) * 0.0008;
        p.vy += (cy - p.y) * 0.0008;
        p.x += p.vx;
        p.y += p.vy;
        p.x = Math.max(60, Math.min(w - 60, p.x));
        p.y = Math.max(60, Math.min(h - 60, p.y));
      }
    }

    return pts.map((p) => ({ x: p.x, y: p.y }));
  }

  function clearSvg(svg) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
  }

  function el(name, attrs = {}) {
    const e = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    return e;
  }

  function renderGraph(svg, g, pos, side, opts) {
    clearSvg(svg);

    const root = el("g");
    svg.appendChild(root);

    // Edges
    const eg = el("g", { class: "edges" });
    root.appendChild(eg);
    for (let i = 0; i < g.n; i++) {
      for (let j = i + 1; j < g.n; j++) {
        if (!g.adj[i][j]) continue;
        const a = pos[i];
        const b = pos[j];
        const line = el("line", {
          class: "edge",
          x1: a.x,
          y1: a.y,
          x2: b.x,
          y2: b.y,
        });
        line.dataset.i = String(i);
        line.dataset.j = String(j);
        eg.appendChild(line);
      }
    }

    // Nodes
    const ng = el("g", { class: "nodes" });
    root.appendChild(ng);
    for (let i = 0; i < g.n; i++) {
      const p = pos[i];
      const grp = el("g", { class: "node", transform: `translate(${p.x},${p.y})` });
      grp.dataset.side = side;
      grp.dataset.idx = String(i);

      const c = el("circle", { r: 22 });
      const t = el("text", { "text-anchor": "middle", "dominant-baseline": "central", y: 1 });
      t.textContent = opts.showLabels ? String(i) : "";
      grp.appendChild(c);
      grp.appendChild(t);
      ng.appendChild(grp);
    }
  }

  function setLog(msg) {
    logEl.textContent = msg;
    window.clearTimeout(setLog._t);
    setLog._t = window.setTimeout(() => {
      if (logEl.textContent === msg) logEl.textContent = "";
    }, 2400);
  }

  const app = {
    mode: "twin",
    seed: Math.floor(Math.random() * 1e9),
    gA: null,
    gB: null,
    posA: null,
    posB: null,
    selected: null, // { side: 'A'|'B', idx }
    mapAtoB: new Map(),
    mapBtoA: new Map(),
    history: [],
    conflicts: new Set(), // node keys like 'A:3'
    hints: new Set(),
    showLabels: false,
  };

  function nodeKey(side, idx) {
    return `${side}:${idx}`;
  }

  function updatePills() {
    const n = app.gA ? app.gA.n : 0;
    modePill.textContent = `Mode: ${app.mode}`;
    mapPill.textContent = `Mapped: ${app.mapAtoB.size}/${n}`;
    confPill.textContent = `Conflicts: ${app.conflicts.size}`;
  }

  function eachNode(svg, fn) {
    svg.querySelectorAll(".node").forEach(fn);
  }

  function clearMarks() {
    app.conflicts.clear();
    app.hints.clear();
  }

  function markNodes() {
    const sel = app.selected ? nodeKey(app.selected.side, app.selected.idx) : null;

    function apply(svg, side) {
      eachNode(svg, (n) => {
        const idx = Number(n.dataset.idx);
        const k = nodeKey(side, idx);
        n.classList.toggle("selected", sel === k);
        n.classList.toggle("mapped", side === "A" ? app.mapAtoB.has(idx) : app.mapBtoA.has(idx));
        n.classList.toggle("conflict", app.conflicts.has(k));
        n.classList.toggle("hint", app.hints.has(k));
        n.classList.toggle("hiddenLabel", !app.showLabels);
        const t = n.querySelector("text");
        if (t) t.textContent = app.showLabels ? String(idx) : "";
      });
    }

    apply(svgA, "A");
    apply(svgB, "B");
  }

  function computeConflicts() {
    app.conflicts.clear();
    const entries = Array.from(app.mapAtoB.entries());
    for (let x = 0; x < entries.length; x++) {
      const [a1, b1] = entries[x];
      for (let y = x + 1; y < entries.length; y++) {
        const [a2, b2] = entries[y];
        const eA = hasEdge(app.gA, a1, a2);
        const eB = hasEdge(app.gB, b1, b2);
        if (eA !== eB) {
          app.conflicts.add(nodeKey("A", a1));
          app.conflicts.add(nodeKey("A", a2));
          app.conflicts.add(nodeKey("B", b1));
          app.conflicts.add(nodeKey("B", b2));
        }
      }
    }
  }

  function resetMap() {
    app.mapAtoB.clear();
    app.mapBtoA.clear();
    app.history = [];
    app.selected = null;
    clearMarks();
    updatePills();
    markNodes();
    setLog("Mapping reset.");
  }

  function unmapA(aIdx) {
    const bIdx = app.mapAtoB.get(aIdx);
    if (bIdx === undefined) return false;
    app.mapAtoB.delete(aIdx);
    app.mapBtoA.delete(bIdx);
    return true;
  }

  function unmapB(bIdx) {
    const aIdx = app.mapBtoA.get(bIdx);
    if (aIdx === undefined) return false;
    app.mapBtoA.delete(bIdx);
    app.mapAtoB.delete(aIdx);
    return true;
  }

  function addMapping(aIdx, bIdx) {
    if (aIdx === bIdx && app.mode === "twin") {
      // Not a rule. Just a nudge for the usual mistaken assumption.
    }

    if (app.mapAtoB.has(aIdx) || app.mapBtoA.has(bIdx)) {
      setLog("That node is already mapped. Undo it first.");
      return;
    }
    app.mapAtoB.set(aIdx, bIdx);
    app.mapBtoA.set(bIdx, aIdx);
    app.history.push([aIdx, bIdx]);
    app.selected = null;
    app.hints.clear();
    computeConflicts();
    updatePills();
    markNodes();

    if (app.mapAtoB.size === app.gA.n && app.conflicts.size === 0) {
      setLog("No conflicts. Full map. If you are in twin mode, you found an isomorphism.");
    } else if (app.conflicts.size === 0) {
      setLog("Mapped. No conflicts so far.");
    } else {
      setLog("Mapped, but something does not match. Pink nodes are in conflict.");
    }
  }

  function clickNode(side, idx) {
    // Clicking a mapped node toggles unmap.
    if (side === "A" && app.mapAtoB.has(idx)) {
      unmapA(idx);
      computeConflicts();
      updatePills();
      markNodes();
      setLog("Unmapped.");
      return;
    }
    if (side === "B" && app.mapBtoA.has(idx)) {
      unmapB(idx);
      computeConflicts();
      updatePills();
      markNodes();
      setLog("Unmapped.");
      return;
    }

    if (!app.selected) {
      app.selected = { side, idx };
      markNodes();
      setLog(`Selected ${side}${idx}. Now pick a node on the other side.`);
      return;
    }

    if (app.selected.side === side) {
      app.selected = { side, idx };
      markNodes();
      setLog(`Selected ${side}${idx}. Now pick a node on the other side.`);
      return;
    }

    const aIdx = side === "A" ? idx : app.selected.idx;
    const bIdx = side === "B" ? idx : app.selected.idx;
    addMapping(aIdx, bIdx);
  }

  function attachHandlers(svg, side) {
    if (svg.dataset.g3oNmqHandlersAttached === "true") return;
    svg.dataset.g3oNmqHandlersAttached = "true";
    svg.addEventListener("click", (e) => {
      const g = e.target.closest(".node");
      if (!g) return;
      const idx = Number(g.dataset.idx);
      clickNode(side, idx);
    });
  }

  function candidatesFor(aIdx) {
    const out = [];
    for (let b = 0; b < app.gB.n; b++) {
      if (app.mapBtoA.has(b)) continue;
      out.push(b);
    }
    const degA = degrees(app.gA);
    const degB = degrees(app.gB);
    return out.filter((b) => degB[b] === degA[aIdx]);
  }

  function compatibleWithMap(aIdx, bIdx) {
    for (const [a2, b2] of app.mapAtoB.entries()) {
      const eA = hasEdge(app.gA, aIdx, a2);
      const eB = hasEdge(app.gB, bIdx, b2);
      if (eA !== eB) return false;
    }
    return true;
  }

  function hint() {
    app.hints.clear();
    const n = app.gA.n;
    const unmappedA = [];
    for (let a = 0; a < n; a++) if (!app.mapAtoB.has(a)) unmappedA.push(a);
    if (unmappedA.length === 0) {
      setLog("No hint. Everything is mapped.");
      markNodes();
      return;
    }

    // Prefer nodes that are constrained by current mapping (neighbors of mapped nodes).
    const constrained = unmappedA.filter((a) => {
      for (const [a2] of app.mapAtoB.entries()) if (hasEdge(app.gA, a, a2)) return true;
      return false;
    });
    const aPick = constrained.length ? constrained[0] : unmappedA[0];

    const cands = candidatesFor(aPick).filter((b) => compatibleWithMap(aPick, b));
    app.hints.add(nodeKey("A", aPick));
    cands.slice(0, 4).forEach((b) => app.hints.add(nodeKey("B", b)));
    markNodes();

    if (cands.length === 0) {
      setLog("Hint: the yellow node has no compatible partner under your current map.");
    } else if (cands.length === 1) {
      setLog("Hint: the yellow node has one compatible partner. It is highlighted.");
    } else {
      setLog(`Hint: the yellow node has ${cands.length} compatible partners. A few are highlighted.`);
    }
  }

  function newTwin() {
    app.mode = "twin";
    app.seed = Math.floor(Math.random() * 1e9);
    const rng = mulberry32(app.seed);
    const n = 12;
    const gA = genConnectedGraph(n, 0.23 + rng() * 0.08, rng);
    const perm = randomPermutation(n, rng);
    const gB = permuteGraph(gA, perm);
    const posA = layoutForce(gA, mulberry32(app.seed ^ 0xa5a5a5a5));
    const posB = layoutForce(gB, mulberry32(app.seed ^ 0x5a5a5a5a));
    app.gA = gA;
    app.gB = gB;
    app.posA = posA;
    app.posB = posB;
    resetMap();
    renderGraph(svgA, gA, posA, "A", { showLabels: app.showLabels });
    renderGraph(svgB, gB, posB, "B", { showLabels: app.showLabels });
    attachHandlers(svgA, "A");
    attachHandlers(svgB, "B");
    updatePills();
    markNodes();
    setLog("New twin: B is a shuffled copy of A.");
  }

  function newCousin() {
    app.mode = "cousin";
    app.seed = Math.floor(Math.random() * 1e9);
    const rng = mulberry32(app.seed);
    const n = 12;

    // Try to generate a graph with a matching degree multiset, but different edges.
    const base = genConnectedGraph(n, 0.24 + rng() * 0.1, rng);
    const key = degreeMultisetKey(base);

    let other = null;
    for (let tries = 0; tries < 120; tries++) {
      const g = genConnectedGraph(n, 0.24 + rng() * 0.1, rng);
      if (!isConnected(g)) continue;
      if (degreeMultisetKey(g) !== key) continue;
      if (edgeCount(g) !== edgeCount(base)) continue;

      // Very rough "not obviously identical" check.
      let same = true;
      for (let i = 0; i < n && same; i++) for (let j = i + 1; j < n && same; j++) if (g.adj[i][j] !== base.adj[i][j]) same = false;
      if (!same) {
        other = g;
        break;
      }
    }

    if (!other) other = genConnectedGraph(n, 0.28, rng);

    const posA = layoutForce(base, mulberry32(app.seed ^ 0x11111111));
    const posB = layoutForce(other, mulberry32(app.seed ^ 0x22222222));

    app.gA = base;
    app.gB = other;
    app.posA = posA;
    app.posB = posB;
    resetMap();
    renderGraph(svgA, base, posA, "A", { showLabels: app.showLabels });
    renderGraph(svgB, other, posB, "B", { showLabels: app.showLabels });
    attachHandlers(svgA, "A");
    attachHandlers(svgB, "B");
    updatePills();
    markNodes();
    setLog("New cousin: same degrees, maybe not isomorphic.");
  }

  function undo() {
    const last = app.history.pop();
    if (!last) {
      setLog("Nothing to undo.");
      return;
    }
    const [a, b] = last;
    app.mapAtoB.delete(a);
    app.mapBtoA.delete(b);
    app.selected = null;
    app.hints.clear();
    computeConflicts();
    updatePills();
    markNodes();
    setLog("Undone.");
  }

  newTwinBtn.addEventListener("click", newTwin);
  newCousinBtn.addEventListener("click", newCousin);
  hintBtn.addEventListener("click", hint);
  resetBtn.addEventListener("click", resetMap);

  labelsEl.addEventListener("change", () => {
    app.showLabels = labelsEl.checked;
    markNodes();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      undo();
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "h") hint();
    if (k === "n") newTwin();
    if (k === "m") newCousin();
  });

  // Init
  labelsEl.checked = false;
  newTwin();
})();

