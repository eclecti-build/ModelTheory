(() => {
  "use strict";

  const STORAGE_KEY = "aa6-84h:model";

  const $ = (sel) => document.querySelector(sel);
  const app = $("#app");
  const canvas = $("#graph");
  const ctx = canvas.getContext("2d");
  const nRange = $("#nRange");
  const nValue = $("#nValue");
  const matrixEl = $("#matrix");
  const resultsEl = $("#results");

  const btnRandom = $("#btnRandom");
  const btnClear = $("#btnClear");
  const btnCycle = $("#btnCycle");
  const btnOrder = $("#btnOrder");
  const btnComplete = $("#btnComplete");
  const btnNoLoops = $("#btnNoLoops");
  const btnLoops = $("#btnLoops");
  const btnSym = $("#btnSym");

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const deepClone = (x) => JSON.parse(JSON.stringify(x));
  const letter = (i) => String.fromCharCode("a".charCodeAt(0) + i);

  function makeMatrix(n, fill = false) {
    return Array.from({ length: n }, () => Array.from({ length: n }, () => !!fill));
  }

  function resizeMatrix(oldM, n) {
    const m = makeMatrix(n, false);
    const k = Math.min(oldM.length, n);
    for (let i = 0; i < k; i++) {
      for (let j = 0; j < k; j++) m[i][j] = !!oldM[i][j];
    }
    return m;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      if (!Number.isFinite(parsed.n)) return null;
      if (!Array.isArray(parsed.R)) return null;
      const n = clamp(Math.floor(parsed.n), 2, 9);
      let R = parsed.R;
      if (R.length !== n) R = resizeMatrix(R, n);
      return { n, R };
    } catch {
      return null;
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ n: state.n, R: state.R }));
    } catch {
      // ignore
    }
  }

  const state = (() => {
    const loaded = loadState();
    return (
      loaded || {
        n: 5,
        R: makeMatrix(5, false),
      }
    );
  })();

  const ui = {
    selected: -1,
    hoverSentence: -1,
    highlight: null, // {kind, nodes, edges}
    nodes: [], // {x,y}
    deviceScale: 1,
  };

  function setN(n) {
    const nn = clamp(Math.floor(n), 2, 9);
    if (nn === state.n) return;
    state.R = resizeMatrix(state.R, nn);
    state.n = nn;
    ui.selected = -1;
    ui.hoverSentence = -1;
    ui.highlight = null;
    saveState(state);
    renderAll();
  }

  function toggleEdge(i, j) {
    if (i < 0 || j < 0 || i >= state.n || j >= state.n) return;
    state.R[i][j] = !state.R[i][j];
    saveState(state);
    renderAll();
  }

  function setEdge(i, j, v) {
    if (i < 0 || j < 0 || i >= state.n || j >= state.n) return;
    state.R[i][j] = !!v;
  }

  function clearAll() {
    state.R = makeMatrix(state.n, false);
    saveState(state);
    renderAll();
  }

  function randomize() {
    const p = 0.26 + Math.random() * 0.08;
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        state.R[i][j] = Math.random() < p;
      }
    }
    saveState(state);
    renderAll();
  }

  function makeCycle() {
    state.R = makeMatrix(state.n, false);
    for (let i = 0; i < state.n; i++) setEdge(i, (i + 1) % state.n, true);
    saveState(state);
    renderAll();
  }

  function makeOrder() {
    state.R = makeMatrix(state.n, false);
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) setEdge(i, j, i <= j);
    }
    saveState(state);
    renderAll();
  }

  function makeComplete() {
    for (let i = 0; i < state.n; i++) for (let j = 0; j < state.n; j++) state.R[i][j] = true;
    saveState(state);
    renderAll();
  }

  function setLoops(v) {
    for (let i = 0; i < state.n; i++) state.R[i][i] = !!v;
    saveState(state);
    renderAll();
  }

  function makeSymmetric() {
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        if (state.R[i][j]) state.R[j][i] = true;
      }
    }
    saveState(state);
    renderAll();
  }

  function computeNodeLayout() {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const pad = Math.min(w, h) * 0.12;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.max(40, Math.min(w, h) / 2 - pad);
    ui.nodes = Array.from({ length: state.n }, (_, i) => {
      const t = (Math.PI * 2 * i) / state.n - Math.PI / 2;
      return { x: cx + Math.cos(t) * r, y: cy + Math.sin(t) * r };
    });
  }

  function setCanvasSize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    ui.deviceScale = dpr;
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function toDevice(p) {
    return { x: p.x * ui.deviceScale, y: p.y * ui.deviceScale };
  }

  function drawEdge(from, to, style) {
    const a = ui.nodes[from];
    const b = ui.nodes[to];
    const A = toDevice(a);
    const B = toDevice(b);
    const dpr = ui.deviceScale;

    const nodeR = 16 * dpr;
    const dx = B.x - A.x;
    const dy = B.y - A.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    if (from === to) {
      const p = A;
      const loopR = 18 * dpr;
      const ang = Math.atan2(p.y - canvas.height / 2, p.x - canvas.width / 2);
      const ox = Math.cos(ang) * (nodeR + 4 * dpr);
      const oy = Math.sin(ang) * (nodeR + 4 * dpr);
      const cx = p.x + ox;
      const cy = p.y + oy;

      ctx.save();
      ctx.strokeStyle = style.color;
      ctx.lineWidth = style.width;
      ctx.globalAlpha = style.alpha;
      ctx.beginPath();
      ctx.arc(cx, cy, loopR, 0, Math.PI * 2);
      ctx.stroke();

      const tipAng = ang + Math.PI / 6;
      const tx = cx + Math.cos(tipAng) * loopR;
      const ty = cy + Math.sin(tipAng) * loopR;
      drawArrowTip({ x: tx, y: ty }, { x: Math.cos(tipAng), y: Math.sin(tipAng) }, style);
      ctx.restore();
      return;
    }

    const hasBack = !!state.R[to][from];
    const bend = hasBack ? 14 * dpr : 0;
    const nx = -uy;
    const ny = ux;
    const mx = (A.x + B.x) / 2 + nx * bend;
    const my = (A.y + B.y) / 2 + ny * bend;

    const start = { x: A.x + ux * nodeR, y: A.y + uy * nodeR };
    const end = { x: B.x - ux * nodeR, y: B.y - uy * nodeR };

    ctx.save();
    ctx.strokeStyle = style.color;
    ctx.lineWidth = style.width;
    ctx.globalAlpha = style.alpha;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.quadraticCurveTo(mx, my, end.x, end.y);
    ctx.stroke();

    const t = 0.92;
    const q = quadPoint(start, { x: mx, y: my }, end, t);
    const dq = quadTangent(start, { x: mx, y: my }, end, t);
    const du = norm(dq);
    drawArrowTip(q, du, style);
    ctx.restore();
  }

  function quadPoint(p0, p1, p2, t) {
    const u = 1 - t;
    return {
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    };
  }

  function quadTangent(p0, p1, p2, t) {
    return {
      x: 2 * (1 - t) * (p1.x - p0.x) + 2 * t * (p2.x - p1.x),
      y: 2 * (1 - t) * (p1.y - p0.y) + 2 * t * (p2.y - p1.y),
    };
  }

  function norm(v) {
    const d = Math.hypot(v.x, v.y) || 1;
    return { x: v.x / d, y: v.y / d };
  }

  function drawArrowTip(p, dir, style) {
    const dpr = ui.deviceScale;
    const size = 9 * dpr;
    const wing = 5.5 * dpr;
    const nx = -dir.y;
    const ny = dir.x;
    const tip = { x: p.x + dir.x * size * 0.25, y: p.y + dir.y * size * 0.25 };
    const a = { x: tip.x - dir.x * size + nx * wing, y: tip.y - dir.y * size + ny * wing };
    const b = { x: tip.x - dir.x * size - nx * wing, y: tip.y - dir.y * size - ny * wing };

    ctx.save();
    ctx.fillStyle = style.color;
    ctx.globalAlpha = style.alpha;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawNodes() {
    const dpr = ui.deviceScale;
    const nodeR = 16 * dpr;

    for (let i = 0; i < state.n; i++) {
      const p = toDevice(ui.nodes[i]);
      const isSel = ui.selected === i;
      const hl = ui.highlight;
      const isHl =
        hl && Array.isArray(hl.nodes) && hl.nodes.includes(i) ? (hl.kind === "witness" ? "w" : "c") : null;

      const fill =
        isHl === "w" ? "rgba(98,230,163,.22)" : isHl === "c" ? "rgba(255,107,139,.18)" : "rgba(0,0,0,.24)";
      const stroke =
        isSel ? "rgba(120,166,255,.95)" : isHl === "w" ? "rgba(98,230,163,.95)" : isHl === "c" ? "rgba(255,107,139,.92)" : "rgba(231,238,252,.28)";

      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, nodeR, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = isSel ? 2.6 * dpr : 1.4 * dpr;
      ctx.strokeStyle = stroke;
      ctx.stroke();

      ctx.fillStyle = "rgba(231,238,252,.92)";
      ctx.font = `700 ${12 * dpr}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(letter(i), p.x, p.y + 0.5 * dpr);
      ctx.restore();
    }
  }

  function drawGraph() {
    setCanvasSize();
    computeNodeLayout();

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const base = { color: "rgba(231,238,252,.28)", width: 1.3 * ui.deviceScale, alpha: 0.9 };
    const hiW = { color: "rgba(98,230,163,.95)", width: 2.6 * ui.deviceScale, alpha: 1.0 };
    const hiC = { color: "rgba(255,107,139,.92)", width: 2.6 * ui.deviceScale, alpha: 1.0 };
    const sel = { color: "rgba(120,166,255,.92)", width: 2.1 * ui.deviceScale, alpha: 1.0 };

    const hlEdges = new Set();
    if (ui.highlight && Array.isArray(ui.highlight.edges)) {
      for (const [a, b] of ui.highlight.edges) hlEdges.add(`${a},${b}`);
    }

    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        if (!state.R[i][j]) continue;
        let style = base;
        const key = `${i},${j}`;
        if (hlEdges.has(key)) style = ui.highlight.kind === "witness" ? hiW : hiC;
        if (ui.selected >= 0 && i === ui.selected) style = sel;
        drawEdge(i, j, style);
      }
    }

    drawNodes();
  }

  function nearestNode(x, y) {
    const rect = canvas.getBoundingClientRect();
    const px = x - rect.left;
    const py = y - rect.top;
    let best = { i: -1, d: Infinity };
    for (let i = 0; i < ui.nodes.length; i++) {
      const dx = ui.nodes[i].x - px;
      const dy = ui.nodes[i].y - py;
      const d = Math.hypot(dx, dy);
      if (d < best.d) best = { i, d };
    }
    const threshold = Math.max(22, Math.min(rect.width, rect.height) * 0.055);
    return best.d <= threshold ? best.i : -1;
  }

  function matrixCellText(on) {
    return on ? "1" : "0";
  }

  function renderMatrix() {
    const n = state.n;
    const size = 34;
    const min = 42;
    const cell = clamp(Math.floor((matrixEl.clientWidth - 24) / (n + 1)), min, 64);
    const unit = Math.max(size, cell);
    matrixEl.style.gridTemplateColumns = `repeat(${n + 1}, ${unit}px)`;

    matrixEl.replaceChildren();

    const hl = ui.highlight;
    const hlEdges = new Set();
    if (hl && Array.isArray(hl.edges)) for (const [a, b] of hl.edges) hlEdges.add(`${a},${b}`);

    const corner = document.createElement("div");
    corner.className = "corner";
    corner.textContent = "R";
    matrixEl.appendChild(corner);

    for (let j = 0; j < n; j++) {
      const h = document.createElement("div");
      h.className = "hdr";
      h.textContent = letter(j);
      matrixEl.appendChild(h);
    }

    for (let i = 0; i < n; i++) {
      const h = document.createElement("div");
      h.className = "hdr";
      h.textContent = letter(i);
      matrixEl.appendChild(h);

      for (let j = 0; j < n; j++) {
        const on = !!state.R[i][j];
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cellBtn" + (on ? " on" : "");
        btn.setAttribute("aria-label", `Toggle R(${letter(i)},${letter(j)})`);
        btn.textContent = matrixCellText(on);
        btn.dataset.i = String(i);
        btn.dataset.j = String(j);

        const key = `${i},${j}`;
        if (hlEdges.has(key)) btn.classList.add(hl.kind === "witness" ? "witness" : "counter");

        btn.addEventListener("click", () => toggleEdge(i, j));
        matrixEl.appendChild(btn);
      }
    }
  }

  function forall2(n, pred) {
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        if (!pred(x, y)) return { ok: false, args: [x, y] };
      }
    }
    return { ok: true, args: null };
  }

  function forall3(n, pred) {
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        for (let z = 0; z < n; z++) {
          if (!pred(x, y, z)) return { ok: false, args: [x, y, z] };
        }
      }
    }
    return { ok: true, args: null };
  }

  function exists2(n, pred) {
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        if (pred(x, y)) return { ok: true, args: [x, y] };
      }
    }
    return { ok: false, args: null };
  }

  function exists1(n, pred) {
    for (let x = 0; x < n; x++) if (pred(x)) return { ok: true, args: [x] };
    return { ok: false, args: null };
  }

  function existsSerial(n, predY) {
    for (let x = 0; x < n; x++) {
      let found = false;
      for (let y = 0; y < n; y++) {
        if (predY(x, y)) {
          found = true;
          break;
        }
      }
      if (!found) return { ok: false, args: [x] };
    }
    return { ok: true, args: null };
  }

  function edge(i, j) {
    return !!state.R[i][j];
  }

  function evalSentences() {
    const n = state.n;

    const reflexive = () => {
      for (let x = 0; x < n; x++) if (!edge(x, x)) return counter("Missing loop", [x], []);
      return witness("All loops present", [], []);
    };

    const irreflexive = () => {
      for (let x = 0; x < n; x++) if (edge(x, x)) return counter("Has a loop", [x], [[x, x]]);
      return witness("No loops", [], []);
    };

    const symmetric = () => {
      const r = forall2(n, (x, y) => !edge(x, y) || edge(y, x));
      if (!r.ok) {
        const [x, y] = r.args;
        return counter("One-way edge", [x, y], [
          [x, y],
          [y, x],
        ]);
      }
      return witness("Every edge is mirrored", [], []);
    };

    const antisymmetric = () => {
      const r = forall2(n, (x, y) => x === y || !(edge(x, y) && edge(y, x)));
      if (!r.ok) {
        const [x, y] = r.args;
        return counter("Two-way edge between distinct nodes", [x, y], [
          [x, y],
          [y, x],
        ]);
      }
      return witness("No two-way edges between distinct nodes", [], []);
    };

    const transitive = () => {
      const r = forall3(n, (x, y, z) => !(edge(x, y) && edge(y, z)) || edge(x, z));
      if (!r.ok) {
        const [x, y, z] = r.args;
        return counter("Broken triangle", [x, y, z], [
          [x, y],
          [y, z],
          [x, z],
        ]);
      }
      return witness("All triangles close", [], []);
    };

    const serial = () => {
      const r = existsSerial(n, (x, y) => edge(x, y));
      if (!r.ok) {
        const [x] = r.args;
        return counter("A node has no outgoing edge", [x], []);
      }
      return witness("Every node points to something", [], []);
    };

    const has2cycle = () => {
      const r = exists2(n, (x, y) => x !== y && edge(x, y) && edge(y, x));
      if (!r.ok) return counter("No 2-cycle found", [], []);
      const [x, y] = r.args;
      return witness("Found a 2-cycle", [x, y], [
        [x, y],
        [y, x],
      ]);
    };

    const hasSink = () => {
      const r = exists1(n, (x) => {
        for (let y = 0; y < n; y++) if (edge(x, y)) return false;
        return true;
      });
      if (!r.ok) return counter("No sink node", [], []);
      const [x] = r.args;
      return witness("Found a sink", [x], []);
    };

    const isPartialOrder = () => {
      const a = reflexive();
      if (!a.value) return counter("Not reflexive", a.h.nodes, a.h.edges);
      const b = antisymmetric();
      if (!b.value) return counter("Not antisymmetric", b.h.nodes, b.h.edges);
      const c = transitive();
      if (!c.value) return counter("Not transitive", c.h.nodes, c.h.edges);
      return witness("Reflexive, antisymmetric, transitive", [], []);
    };

    const isEquivalence = () => {
      const a = reflexive();
      if (!a.value) return counter("Not reflexive", a.h.nodes, a.h.edges);
      const b = symmetric();
      if (!b.value) return counter("Not symmetric", b.h.nodes, b.h.edges);
      const c = transitive();
      if (!c.value) return counter("Not transitive", c.h.nodes, c.h.edges);
      return witness("Reflexive, symmetric, transitive", [], []);
    };

    const items = [
      {
        name: "Reflexive",
        formula: "∀x R(x,x)",
        run: reflexive,
        explain: "Every element relates to itself.",
      },
      {
        name: "Irreflexive",
        formula: "∀x ¬R(x,x)",
        run: irreflexive,
        explain: "No element relates to itself.",
      },
      {
        name: "Symmetric",
        formula: "∀x∀y (R(x,y) → R(y,x))",
        run: symmetric,
        explain: "Edges come in pairs.",
      },
      {
        name: "Antisymmetric",
        formula: "∀x∀y ((R(x,y) ∧ R(y,x)) → x=y)",
        run: antisymmetric,
        explain: "No two-way edges unless it is a loop.",
      },
      {
        name: "Transitive",
        formula: "∀x∀y∀z ((R(x,y) ∧ R(y,z)) → R(x,z))",
        run: transitive,
        explain: "If x points to y and y points to z, then x points to z.",
      },
      {
        name: "Serial",
        formula: "∀x ∃y R(x,y)",
        run: serial,
        explain: "Every node has at least one outgoing edge.",
      },
      {
        name: "Has a 2-cycle",
        formula: "∃x∃y (x≠y ∧ R(x,y) ∧ R(y,x))",
        run: has2cycle,
        explain: "Some distinct pair points both ways.",
      },
      {
        name: "Has a sink",
        formula: "∃x ∀y ¬R(x,y)",
        run: hasSink,
        explain: "Some node has no outgoing edges.",
      },
      {
        name: "Partial order",
        formula: "(Reflexive ∧ Antisymmetric ∧ Transitive)",
        run: isPartialOrder,
        explain: "A common way to model “≤” on a finite set.",
      },
      {
        name: "Equivalence relation",
        formula: "(Reflexive ∧ Symmetric ∧ Transitive)",
        run: isEquivalence,
        explain: "A common way to model “same kind of thing”.",
      },
    ];

    return items.map((it) => ({ ...it, out: it.run() }));
  }

  function witness(note, nodes, edges) {
    return { value: true, note, h: { kind: "witness", nodes: nodes || [], edges: edges || [] } };
  }
  function counter(note, nodes, edges) {
    return { value: false, note, h: { kind: "counter", nodes: nodes || [], edges: edges || [] } };
  }

  function renderResults() {
    const items = evalSentences();
    resultsEl.replaceChildren();

    items.forEach((it, idx) => {
      const card = document.createElement("div");
      card.className = "card";
      card.dataset.idx = String(idx);

      const top = document.createElement("div");
      top.className = "cardTop";

      const left = document.createElement("div");
      const name = document.createElement("div");
      name.className = "name";
      name.textContent = it.name;

      const formula = document.createElement("div");
      formula.className = "formula";
      formula.textContent = it.formula;
      left.appendChild(name);
      left.appendChild(formula);

      const status = document.createElement("div");
      status.className = "status " + (it.out.value ? "ok" : "bad");
      status.textContent = it.out.value ? "true" : "false";

      top.appendChild(left);
      top.appendChild(status);

      const explain = document.createElement("div");
      explain.className = "explain";

      const suffix = formatHint(it.out);
      explain.textContent = it.explain + (suffix ? " " + suffix : "");

      card.appendChild(top);
      card.appendChild(explain);

      card.addEventListener("mouseenter", () => {
        ui.hoverSentence = idx;
        ui.highlight = deepClone(it.out.h);
        renderMatrix();
        drawGraph();
      });
      card.addEventListener("mouseleave", () => {
        ui.hoverSentence = -1;
        ui.highlight = null;
        renderMatrix();
        drawGraph();
      });

      resultsEl.appendChild(card);
    });
  }

  function formatHint(out) {
    const h = out.h;
    if (!h) return "";
    const nodes = Array.isArray(h.nodes) ? h.nodes : [];
    const edges = Array.isArray(h.edges) ? h.edges : [];

    const nameNodes = (xs) => xs.map((x) => letter(x)).join(", ");
    const nameEdge = ([a, b]) => `R(${letter(a)},${letter(b)})`;

    if (out.value) {
      if (edges.length) return `Witness: ${edges.map(nameEdge).join(", ")}.`;
      if (nodes.length) return `Witness: ${nameNodes(nodes)}.`;
      return "";
    }

    if (edges.length) return `Counterexample touches: ${edges.map(nameEdge).join(", ")}.`;
    if (nodes.length) return `Counterexample: ${nameNodes(nodes)}.`;
    return out.note ? `${out.note}.` : "";
  }

  function renderAll() {
    nRange.value = String(state.n);
    nValue.textContent = String(state.n);

    renderResults();
    renderMatrix();
    drawGraph();
  }

  function onCanvasClick(ev) {
    const i = nearestNode(ev.clientX, ev.clientY);
    if (i < 0) {
      ui.selected = -1;
      renderAll();
      return;
    }
    if (ui.selected < 0) {
      ui.selected = i;
      renderAll();
      return;
    }
    const from = ui.selected;
    const to = i;
    toggleEdge(from, to);
    ui.selected = to;
    renderAll();
  }

  function onKeyDown(ev) {
    if (ev.key === "Escape") {
      ui.selected = -1;
      ui.highlight = null;
      renderAll();
      return;
    }
    if (ev.key === " " || ev.code === "Space") {
      if (ui.selected >= 0) {
        ev.preventDefault();
        toggleEdge(ui.selected, ui.selected);
      }
    }
  }

  function setup() {
    if (!app || !canvas) return;

    nRange.min = "2";
    nRange.max = "9";
    nRange.step = "1";
    nRange.value = String(state.n);
    nValue.textContent = String(state.n);

    nRange.addEventListener("input", () => setN(Number(nRange.value)));

    btnRandom.addEventListener("click", randomize);
    btnClear.addEventListener("click", clearAll);
    btnCycle.addEventListener("click", makeCycle);
    btnOrder.addEventListener("click", makeOrder);
    btnComplete.addEventListener("click", makeComplete);
    btnNoLoops.addEventListener("click", () => setLoops(false));
    btnLoops.addEventListener("click", () => setLoops(true));
    btnSym.addEventListener("click", makeSymmetric);

    canvas.addEventListener("click", onCanvasClick);
    window.addEventListener("keydown", onKeyDown);

    const ro = new ResizeObserver(() => renderAll());
    ro.observe(canvas);
    ro.observe(matrixEl);

    renderAll();
  }

  setup();
})();
