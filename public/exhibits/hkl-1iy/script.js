(() => {
  "use strict";

  const els = {
    size: document.getElementById("size"),
    sizeValue: document.getElementById("sizeValue"),
    preset: document.getElementById("preset"),
    clear: document.getElementById("clear"),
    invert: document.getElementById("invert"),
    shuffle: document.getElementById("shuffle"),
    matrix: document.getElementById("matrix"),
    props: document.getElementById("props"),
    summary: document.getElementById("summary"),
    graph: document.getElementById("graph"),
    edgeCount: document.getElementById("edgeCount"),
    stateBox: document.getElementById("stateBox"),
    copyState: document.getElementById("copyState"),
    loadState: document.getElementById("loadState"),
    shareHint: document.getElementById("shareHint"),
  };

  const STORAGE_KEY = "hkl-1iy.relationLab.v1";
  const MAX_N = 10;
  const MIN_N = 2;

  /** @type {{n:number, labels:string[], adj:boolean[][]}} */
  let state = makeEmptyState(5);

  function makeEmptyState(n) {
    const labels = defaultLabels(n);
    const adj = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    return { n, labels, adj };
  }

  function defaultLabels(n) {
    const base = "abcdefghijklmnopqrstuvwxyz";
    if (n <= base.length) return base.slice(0, n).split("");
    return Array.from({ length: n }, (_, i) => `x${i + 1}`);
  }

  function clampInt(x, lo, hi) {
    const v = Math.round(Number(x));
    if (!Number.isFinite(v)) return lo;
    return Math.max(lo, Math.min(hi, v));
  }

  function toJSON() {
    const edges = [];
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        if (state.adj[i][j]) edges.push([i, j]);
      }
    }
    return {
      n: state.n,
      labels: state.labels.slice(),
      edges,
    };
  }

  function fromJSON(obj) {
    const n = clampInt(obj?.n, MIN_N, MAX_N);
    const labels = Array.isArray(obj?.labels) ? obj.labels.slice(0, n).map(String) : defaultLabels(n);
    while (labels.length < n) labels.push(defaultLabels(n)[labels.length]);
    const next = makeEmptyState(n);
    next.labels = labels;
    const edges = Array.isArray(obj?.edges) ? obj.edges : [];
    for (const e of edges) {
      const i = clampInt(e?.[0], 0, n - 1);
      const j = clampInt(e?.[1], 0, n - 1);
      next.adj[i][j] = true;
    }
    return next;
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toJSON()));
    } catch {
      // ignore
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      state = fromJSON(JSON.parse(raw));
      return true;
    } catch {
      return false;
    }
  }

  function setHint(msg) {
    els.shareHint.textContent = msg;
    if (!msg) return;
    window.setTimeout(() => {
      if (els.shareHint.textContent === msg) els.shareHint.textContent = "";
    }, 1600);
  }

  function setN(n) {
    const nn = clampInt(n, MIN_N, MAX_N);
    if (nn === state.n) return;

    const next = makeEmptyState(nn);
    const keep = Math.min(state.n, nn);
    for (let i = 0; i < keep; i++) {
      for (let j = 0; j < keep; j++) {
        next.adj[i][j] = !!state.adj[i][j];
      }
    }
    next.labels = defaultLabels(nn);
    for (let i = 0; i < keep; i++) next.labels[i] = String(state.labels[i] ?? next.labels[i]);
    state = next;
    els.preset.value = "custom";
    syncUI();
  }

  function applyPreset(kind) {
    const n = state.n;
    const next = makeEmptyState(n);
    next.labels = state.labels.slice();

    const randBool = (p) => Math.random() < p;
    const setEdge = (i, j, v) => {
      next.adj[i][j] = !!v;
    };

    if (kind === "empty") {
      // nothing
    } else if (kind === "complete") {
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) setEdge(i, j, true);
    } else if (kind === "randomSparse") {
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) setEdge(i, j, randBool(0.14));
    } else if (kind === "randomDense") {
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) setEdge(i, j, randBool(0.55));
    } else if (kind === "cycle") {
      for (let i = 0; i < n; i++) setEdge(i, (i + 1) % n, true);
    } else if (kind === "totalOrder") {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) setEdge(i, j, i <= j);
      }
    } else if (kind === "equivalence") {
      const sizes = [];
      let remaining = n;
      while (remaining > 0) {
        const block = Math.max(1, Math.min(remaining, 1 + Math.floor(Math.random() * Math.min(3, remaining))));
        sizes.push(block);
        remaining -= block;
      }
      let idx = 0;
      for (const b of sizes) {
        for (let i = idx; i < idx + b; i++) {
          for (let j = idx; j < idx + b; j++) setEdge(i, j, true);
        }
        idx += b;
      }
    } else {
      return;
    }

    state = next;
    syncUI();
  }

  function invertAll() {
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) state.adj[i][j] = !state.adj[i][j];
    }
    els.preset.value = "custom";
    syncUI();
  }

  function clearAll() {
    for (let i = 0; i < state.n; i++) for (let j = 0; j < state.n; j++) state.adj[i][j] = false;
    els.preset.value = "custom";
    syncUI();
  }

  function shuffleLabels() {
    const labels = state.labels.slice();
    for (let i = labels.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [labels[i], labels[j]] = [labels[j], labels[i]];
    }
    state.labels = labels;
    syncUI();
  }

  function countEdges(adj) {
    let c = 0;
    for (let i = 0; i < state.n; i++) for (let j = 0; j < state.n; j++) if (adj[i][j]) c++;
    return c;
  }

  function computeProps() {
    const n = state.n;
    const R = state.adj;

    const diagTrue = () => {
      for (let i = 0; i < n; i++) if (!R[i][i]) return false;
      return true;
    };
    const diagFalse = () => {
      for (let i = 0; i < n; i++) if (R[i][i]) return false;
      return true;
    };
    const symmetric = () => {
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (R[i][j] !== R[j][i]) return false;
      return true;
    };
    const antisymmetric = () => {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i !== j && R[i][j] && R[j][i]) return false;
        }
      }
      return true;
    };
    const transitive = () => {
      for (let a = 0; a < n; a++) {
        for (let b = 0; b < n; b++) {
          if (!R[a][b]) continue;
          for (let c = 0; c < n; c++) {
            if (R[b][c] && !R[a][c]) return false;
          }
        }
      }
      return true;
    };
    const connex = () => {
      for (let a = 0; a < n; a++) {
        for (let b = 0; b < n; b++) {
          if (a === b) continue;
          if (!R[a][b] && !R[b][a]) return false;
        }
      }
      return true;
    };
    const hasCycle = () => {
      const color = Array.from({ length: n }, () => 0); // 0,1,2
      const dfs = (v) => {
        color[v] = 1;
        for (let u = 0; u < n; u++) {
          if (!R[v][u]) continue;
          if (color[u] === 1) return true;
          if (color[u] === 0 && dfs(u)) return true;
        }
        color[v] = 2;
        return false;
      };
      for (let i = 0; i < n; i++) {
        if (color[i] === 0 && dfs(i)) return true;
      }
      return false;
    };

    const reflexive = diagTrue();
    const irreflexive = diagFalse();
    const sym = symmetric();
    const antisym = antisymmetric();
    const trans = transitive();
    const total = connex();
    const cycle = hasCycle();

    const equivalence = reflexive && sym && trans;
    const partialOrder = reflexive && antisym && trans;
    const strictOrder = irreflexive && trans;

    return {
      edgeCount: countEdges(R),
      reflexive,
      irreflexive,
      symmetric: sym,
      antisymmetric: antisym,
      transitive: trans,
      total,
      hasCycle: cycle,
      equivalence,
      partialOrder,
      strictOrder,
    };
  }

  function propRow({ name, ok, kind, text }) {
    const wrap = document.createElement("div");
    wrap.className = "prop";
    const badge = document.createElement("div");
    badge.className = `badge ${kind}`;
    badge.textContent = ok ? "yes" : "no";
    const content = document.createElement("div");
    const t = document.createElement("div");
    t.className = "propTitle";
    t.textContent = name;
    const p = document.createElement("p");
    p.className = "propText";
    p.textContent = text;
    content.appendChild(t);
    content.appendChild(p);
    wrap.appendChild(badge);
    wrap.appendChild(content);
    return wrap;
  }

  function renderProps() {
    const p = computeProps();
    els.edgeCount.textContent = `${p.edgeCount} edge${p.edgeCount === 1 ? "" : "s"}`;

    els.props.innerHTML = "";
    const rows = [
      {
        name: "Reflexive",
        ok: p.reflexive,
        kind: p.reflexive ? "good" : "bad",
        text: "Every element points to itself.",
      },
      {
        name: "Irreflexive",
        ok: p.irreflexive,
        kind: p.irreflexive ? "good" : "warn",
        text: "No element points to itself.",
      },
      {
        name: "Symmetric",
        ok: p.symmetric,
        kind: p.symmetric ? "good" : "bad",
        text: "Whenever a points to b, b points to a.",
      },
      {
        name: "Antisymmetric",
        ok: p.antisymmetric,
        kind: p.antisymmetric ? "good" : "bad",
        text: "Two different elements cannot point to each other both ways.",
      },
      {
        name: "Transitive",
        ok: p.transitive,
        kind: p.transitive ? "good" : "bad",
        text: "If a points to b and b points to c, then a points to c.",
      },
      {
        name: "Total (connex)",
        ok: p.total,
        kind: p.total ? "good" : "warn",
        text: "Any two different elements are comparable in at least one direction.",
      },
      {
        name: "Has a directed cycle",
        ok: p.hasCycle,
        kind: p.hasCycle ? "warn" : "good",
        text: p.hasCycle ? "You can follow arrows and come back." : "No directed cycles found.",
      },
      {
        name: "Equivalence relation",
        ok: p.equivalence,
        kind: p.equivalence ? "good" : "warn",
        text: "Reflexive, symmetric, and transitive.",
      },
      {
        name: "Partial order",
        ok: p.partialOrder,
        kind: p.partialOrder ? "good" : "warn",
        text: "Reflexive, antisymmetric, and transitive.",
      },
      {
        name: "Strict order",
        ok: p.strictOrder,
        kind: p.strictOrder ? "good" : "warn",
        text: "Irreflexive and transitive.",
      },
    ];

    for (const r of rows) els.props.appendChild(propRow(r));

    els.summary.textContent = makeSummary(p);
  }

  function makeSummary(p) {
    const parts = [];
    parts.push(`Size ${state.n}.`);
    parts.push(`${p.edgeCount} edge${p.edgeCount === 1 ? "" : "s"}.`);

    if (p.equivalence) parts.push("This looks like grouping into classes.");
    else if (p.partialOrder && p.total) parts.push("This is a total order, up to ties.");
    else if (p.partialOrder) parts.push("This is a partial order.");
    else if (p.symmetric && p.irreflexive) parts.push("This looks like a simple graph without loops.");
    else if (p.hasCycle && p.antisymmetric) parts.push("There is a cycle, but not a two way pair.");
    else if (p.hasCycle) parts.push("Cycles exist.");

    if (!p.transitive && p.edgeCount > 0) parts.push("Transitivity is the easiest one to break.");
    if (p.total && !p.antisymmetric) parts.push("Total plus symmetry can get noisy fast.");

    return parts.join(" ");
  }

  function buildMatrix() {
    const n = state.n;
    const gridCols = n + 1;
    els.matrix.style.gridTemplateColumns = `repeat(${gridCols}, 34px)`;
    els.matrix.innerHTML = "";

    const frag = document.createDocumentFragment();
    const addHead = (txt) => {
      const d = document.createElement("div");
      d.className = "head";
      d.textContent = txt;
      frag.appendChild(d);
    };
    const addCell = (i, j) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cell";
      b.dataset.i = String(i);
      b.dataset.j = String(j);
      b.setAttribute("role", "gridcell");
      b.setAttribute("aria-label", `${state.labels[i]} relates to ${state.labels[j]}`);
      if (i === j) b.classList.add("diag");
      b.addEventListener("click", () => {
        state.adj[i][j] = !state.adj[i][j];
        els.preset.value = "custom";
        syncUI();
      });
      frag.appendChild(b);
    };

    addHead(" ");
    for (let j = 0; j < n; j++) addHead(state.labels[j]);
    for (let i = 0; i < n; i++) {
      addHead(state.labels[i]);
      for (let j = 0; j < n; j++) addCell(i, j);
    }
    els.matrix.appendChild(frag);
  }

  function paintMatrix() {
    const buttons = els.matrix.querySelectorAll(".cell");
    for (const b of buttons) {
      const i = Number(b.dataset.i);
      const j = Number(b.dataset.j);
      const on = !!state.adj[i][j];
      b.classList.toggle("on", on);
      b.textContent = on ? "1" : "0";
    }
  }

  function syncStateBox() {
    els.stateBox.value = JSON.stringify(toJSON());
  }

  const ctx = els.graph.getContext("2d");
  let lastCanvasSize = { w: 0, h: 0, dpr: 1 };

  function resizeCanvasToDisplaySize() {
    const rect = els.graph.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const w = Math.max(240, Math.floor(rect.width));
    const h = Math.max(220, Math.floor(rect.height));
    const pxW = Math.floor(w * dpr);
    const pxH = Math.floor(h * dpr);

    if (els.graph.width !== pxW || els.graph.height !== pxH) {
      els.graph.width = pxW;
      els.graph.height = pxH;
      lastCanvasSize = { w, h, dpr };
    }
  }

  function drawArrowhead(x, y, angle, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-size, size * 0.62);
    ctx.lineTo(-size, -size * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawGraph() {
    if (!ctx) return;
    resizeCanvasToDisplaySize();

    const { w, h, dpr } = lastCanvasSize;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, w, h);

    const n = state.n;
    const pad = 18;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.max(70, Math.min(w, h) * 0.36);
    const nodeR = Math.max(10, Math.min(16, r * 0.12));

    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n - Math.PI / 2;
      pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }

    // backdrop
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // edges
    ctx.save();
    ctx.strokeStyle = "rgba(140, 200, 255, .92)";
    ctx.fillStyle = "rgba(140, 200, 255, .92)";
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const drawn = new Set();
    const key = (i, j) => `${i}->${j}`;
    const has = (i, j) => !!state.adj[i][j];

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!has(i, j)) continue;
        if (drawn.has(key(i, j))) continue;
        drawn.add(key(i, j));

        const a = pts[i];
        const b = pts[j];
        if (i === j) {
          const loopR = nodeR * 1.1;
          const angle = Math.atan2(a.y - cy, a.x - cx);
          const lx = a.x + (nodeR + 6) * Math.cos(angle);
          const ly = a.y + (nodeR + 6) * Math.sin(angle);
          ctx.beginPath();
          ctx.arc(lx, ly, loopR, angle - 1.6, angle + 1.6);
          ctx.stroke();
          drawArrowhead(
            lx + loopR * Math.cos(angle + 1.6),
            ly + loopR * Math.sin(angle + 1.6),
            angle + 1.6 + Math.PI / 2,
            7
          );
          continue;
        }

        const both = has(i, j) && has(j, i);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / dist;
        const uy = dy / dist;

        const startX = a.x + ux * (nodeR + 2);
        const startY = a.y + uy * (nodeR + 2);
        const endX = b.x - ux * (nodeR + 8);
        const endY = b.y - uy * (nodeR + 8);

        const mx = (startX + endX) / 2;
        const my = (startY + endY) / 2;
        const nx = -uy;
        const ny = ux;
        const bend = both ? 18 : 8;
        const dir = both ? (i < j ? 1 : -1) : 1;
        const cx1 = mx + nx * bend * dir;
        const cy1 = my + ny * bend * dir;

        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.quadraticCurveTo(cx1, cy1, endX, endY);
        ctx.stroke();

        const ang = Math.atan2(endY - cy1, endX - cx1);
        drawArrowhead(endX, endY, ang, 8);
      }
    }
    ctx.restore();

    // nodes
    ctx.save();
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      ctx.beginPath();
      ctx.fillStyle = "rgba(10, 12, 18, .88)";
      ctx.strokeStyle = "rgba(255,255,255,.18)";
      ctx.lineWidth = 1.2;
      ctx.arc(p.x, p.y, nodeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,.92)";
      ctx.font = `${Math.max(10, Math.round(nodeR * 0.9))}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(state.labels[i], p.x, p.y + 0.5);
    }
    ctx.restore();

    // border
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,.08)";
    ctx.lineWidth = 1;
    ctx.strokeRect(pad / 2, pad / 2, w - pad, h - pad);
    ctx.restore();
  }

  function syncUI() {
    els.size.value = String(state.n);
    els.sizeValue.textContent = String(state.n);
    buildMatrix();
    paintMatrix();
    renderProps();
    drawGraph();
    syncStateBox();
    save();
  }

  function wire() {
    els.size.addEventListener("input", (e) => setN(e.target.value));
    els.preset.addEventListener("change", (e) => {
      const v = String(e.target.value);
      if (v === "custom") return;
      applyPreset(v);
    });
    els.clear.addEventListener("click", clearAll);
    els.invert.addEventListener("click", invertAll);
    els.shuffle.addEventListener("click", shuffleLabels);

    els.copyState.addEventListener("click", async () => {
      syncStateBox();
      try {
        await navigator.clipboard.writeText(els.stateBox.value);
        setHint("Copied.");
      } catch {
        els.stateBox.focus();
        els.stateBox.select();
        setHint("Select and copy.");
      }
    });

    els.loadState.addEventListener("click", () => {
      try {
        const obj = JSON.parse(els.stateBox.value);
        state = fromJSON(obj);
        els.preset.value = "custom";
        syncUI();
        setHint("Loaded.");
      } catch {
        setHint("That did not parse as JSON.");
      }
    });

    const ro = new ResizeObserver(() => drawGraph());
    ro.observe(els.graph);
    window.addEventListener("resize", () => drawGraph(), { passive: true });
  }

  (function init() {
    wire();
    const loaded = load();
    if (loaded) {
      els.preset.value = "custom";
      syncUI();
      return;
    }
    syncUI();
  })();
})();
