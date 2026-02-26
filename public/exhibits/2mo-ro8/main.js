(() => {
  const $ = (id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing element #${id}`);
    return el;
  };

  const canvas = $("c");
  const toolPred = $("toolPred");
  const toolRel = $("toolRel");
  const size = $("size");
  const sizeVal = $("sizeVal");
  const randomizeBtn = $("randomize");
  const resetBtn = $("reset");
  const hintBody = $("hintBody");

  const universeLabel = $("universeLabel");
  const pLabel = $("pLabel");
  const qLabel = $("qLabel");
  const rLabel = $("rLabel");
  const formulaList = $("formulaList");

  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  const dpr = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const dist2 = (ax, ay, bx, by) => {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  };

  const palette = {
    bg: "#070712",
    text: "#e8e8ed",
    muted: "#8a8aa0",
    dim: "#5a5a72",
    border: "rgba(140,140,170,0.18)",
    edge: "rgba(160,160,200,0.28)",
    edgeHot: "rgba(133,217,255,0.65)",
    node: "rgba(255,255,255,0.06)",
    nodeStroke: "rgba(255,255,255,0.14)",
    accent: "#85d9ff",
    accent2: "#b7ffb0",
    danger: "#ff8ca0",
  };

  const letters = "abcdefghijklmnopqrstuvwxyz".split("");

  const state = {
    tool: /** @type {"pred"|"rel"} */ ("pred"),
    n: 6,
    nodes: /** @type {{x:number,y:number,p:boolean,q:boolean}[]} */ ([]),
    edges: /** @type {boolean[][]} */ ([]),
    edgeSource: /** @type {number|null} */ (null),
    pointer: {
      id: /** @type {number|null} */ (null),
      downNode: /** @type {number|null} */ (null),
      downX: 0,
      downY: 0,
      startX: 0,
      startY: 0,
      moved: false,
    },
    view: {
      w: 0,
      h: 0,
      radius: 18,
    },
    dirty: true,
  };

  const implication = (a, b) => !a || b;
  const eqv = (a, b) => (a && b) || (!a && !b);

  const forAll = (fn) => {
    for (let x = 0; x < state.n; x++) if (!fn(x)) return false;
    return true;
  };
  const exists = (fn) => {
    for (let x = 0; x < state.n; x++) if (fn(x)) return true;
    return false;
  };
  const forAll2 = (fn) => {
    for (let x = 0; x < state.n; x++) {
      for (let y = 0; y < state.n; y++) {
        if (!fn(x, y)) return false;
      }
    }
    return true;
  };
  const exists2 = (fn) => {
    for (let x = 0; x < state.n; x++) {
      for (let y = 0; y < state.n; y++) {
        if (fn(x, y)) return true;
      }
    }
    return false;
  };

  const P = (x) => state.nodes[x]?.p === true;
  const Q = (x) => state.nodes[x]?.q === true;
  const R = (x, y) => state.edges[x]?.[y] === true;

  const formulas = [
    {
      text: "∀x (P(x) ∨ Q(x))",
      why: "Every element has at least one label.",
      eval: () => forAll((x) => P(x) || Q(x)),
    },
    {
      text: "∃x (P(x) ∧ ¬Q(x))",
      why: "Some element is P but not Q.",
      eval: () => exists((x) => P(x) && !Q(x)),
    },
    {
      text: "∀x ∃y R(x,y)",
      why: "Every element points to something.",
      eval: () => forAll((x) => exists((y) => R(x, y))),
    },
    {
      text: "∃x ∀y R(x,y)",
      why: "Some element points to everything.",
      eval: () => exists((x) => forAll((y) => R(x, y))),
    },
    {
      text: "∀x∀y (R(x,y) → (P(x) → Q(y)))",
      why: "Edges preserve a label implication: P on the left forces Q on the right.",
      eval: () =>
        forAll2((x, y) => implication(R(x, y), implication(P(x), Q(y)))),
    },
    {
      text: "∃x∃y (R(x,y) ∧ R(y,x))",
      why: "There is a two-way connection (a directed 2-cycle).",
      eval: () => exists2((x, y) => x !== y && R(x, y) && R(y, x)),
    },
    {
      text: "∀x (P(x) → ∃y (R(x,y) ∧ P(y)))",
      why: "Every P element can reach another P element in one step.",
      eval: () => forAll((x) => implication(P(x), exists((y) => R(x, y) && P(y)))),
    },
    {
      text: "∀x∀y (R(x,y) ↔ R(y,x))",
      why: "The relation is symmetric.",
      eval: () => forAll2((x, y) => eqv(R(x, y), R(y, x))),
    },
  ];

  const formulaViews = formulas.map(() => ({
    pill: /** @type {HTMLSpanElement|null} */ (null),
    why: /** @type {HTMLDivElement|null} */ (null),
  }));

  function buildFormulaList() {
    formulaList.innerHTML = "";
    formulas.forEach((f, i) => {
      const li = document.createElement("li");
      li.className = "formula";

      const top = document.createElement("div");
      top.className = "formulaTop";

      const text = document.createElement("div");
      text.className = "formulaText mono";
      text.textContent = f.text;

      const pill = document.createElement("span");
      pill.className = "pill mono";
      pill.textContent = "…";

      const why = document.createElement("div");
      why.className = "why";
      why.textContent = f.why;

      top.appendChild(text);
      top.appendChild(pill);
      li.appendChild(top);
      li.appendChild(why);
      formulaList.appendChild(li);

      formulaViews[i].pill = pill;
      formulaViews[i].why = why;
    });
  }

  function setTool(next) {
    state.tool = next;
    state.edgeSource = null;
    toolPred.classList.toggle("active", next === "pred");
    toolRel.classList.toggle("active", next === "rel");
    updateHint();
    state.dirty = true;
    requestDraw();
  }

  function updateHint() {
    if (state.tool === "pred") {
      hintBody.innerHTML =
        "<div><span class='mono'>Predicates</span> tool:</div>" +
        "<div>Click a point to toggle <span class='mono'>P</span>.</div>" +
        "<div>Shift-click a point to toggle <span class='mono'>Q</span>.</div>" +
        "<div>Drag points to rearrange the picture.</div>";
      return;
    }
    hintBody.innerHTML =
      "<div><span class='mono'>Relation</span> tool:</div>" +
      "<div>Click a point to pick the source.</div>" +
      "<div>Click another point to toggle an arrow.</div>" +
      "<div>Click empty space to clear the source.</div>" +
      "<div>Drag points to rearrange the picture.</div>";
  }

  function makeEmptyEdges(n) {
    const e = [];
    for (let i = 0; i < n; i++) {
      const row = new Array(n).fill(false);
      e.push(row);
    }
    return e;
  }

  function layoutNodes(n) {
    const { w, h } = state.view;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = Math.max(60, Math.min(w, h) * 0.34);
    const start = -Math.PI / 2;
    const nodes = [];
    for (let i = 0; i < n; i++) {
      const t = start + (i * Math.PI * 2) / n;
      nodes.push({
        x: cx + Math.cos(t) * r,
        y: cy + Math.sin(t) * r,
        p: false,
        q: false,
      });
    }
    return nodes;
  }

  function setSize(nextN) {
    const n = clamp(nextN, 3, 10);
    state.n = n;
    state.edges = makeEmptyEdges(n);
    state.nodes = layoutNodes(n);
    state.edgeSource = null;
    state.dirty = true;
    updateAllUI();
    requestDraw();
  }

  function resetStructure() {
    for (const node of state.nodes) {
      node.p = false;
      node.q = false;
    }
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) state.edges[i][j] = false;
    }
    state.edgeSource = null;
    state.dirty = true;
    updateAllUI();
    requestDraw();
  }

  function randomizeStructure() {
    for (const node of state.nodes) {
      node.p = Math.random() < 0.35;
      node.q = Math.random() < 0.35;
    }
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        if (i === j) {
          state.edges[i][j] = false;
          continue;
        }
        state.edges[i][j] = Math.random() < 0.18;
      }
    }
    state.edgeSource = null;
    state.dirty = true;
    updateAllUI();
    requestDraw();
  }

  function setP(i, v) {
    state.nodes[i].p = v;
    state.dirty = true;
  }

  function setQ(i, v) {
    state.nodes[i].q = v;
    state.dirty = true;
  }

  function toggleEdge(i, j) {
    if (i === j) return;
    state.edges[i][j] = !state.edges[i][j];
    state.dirty = true;
  }

  function universeName(i) {
    if (i < letters.length) return letters[i];
    return `x${i}`;
  }

  function formatSet(maskFn) {
    const items = [];
    for (let i = 0; i < state.n; i++) if (maskFn(i)) items.push(universeName(i));
    return `{${items.join(", ")}}`;
  }

  function formatRelationPairs(limit = 18) {
    const pairs = [];
    let total = 0;
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        if (state.edges[i][j]) {
          total++;
          if (pairs.length < limit) pairs.push(`(${universeName(i)},${universeName(j)})`);
        }
      }
    }
    if (total === 0) return "∅";
    if (pairs.length === total) return `{${pairs.join(", ")}}`;
    return `{${pairs.join(", ")}, …}  (${total} pairs)`;
  }

  function updateStructureLabels() {
    universeLabel.textContent = `{${Array.from({ length: state.n }, (_, i) => universeName(i)).join(", ")}}`;
    pLabel.textContent = formatSet((i) => state.nodes[i].p);
    qLabel.textContent = formatSet((i) => state.nodes[i].q);
    rLabel.textContent = formatRelationPairs();
  }

  function updateFormulaLabels() {
    formulas.forEach((f, i) => {
      const val = !!f.eval();
      const pill = formulaViews[i].pill;
      if (!pill) return;
      pill.textContent = val ? "true" : "false";
      pill.classList.toggle("true", val);
      pill.classList.toggle("false", !val);
    });
  }

  function updateAllUI() {
    updateStructureLabels();
    updateFormulaLabels();
  }

  function resizeCanvasToStage() {
    const rect = canvas.getBoundingClientRect();
    const px = dpr();
    const w = Math.max(1, Math.floor(rect.width * px));
    const h = Math.max(1, Math.floor(rect.height * px));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    state.view.w = w;
    state.view.h = h;
    state.view.radius = clamp(Math.min(w, h) / 18, 14, 22);
  }

  function canvasPosFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const px = dpr();
    return {
      x: (e.clientX - rect.left) * px,
      y: (e.clientY - rect.top) * px,
    };
  }

  function hitTestNode(x, y) {
    const r = state.view.radius;
    const rr = r * r;
    for (let i = state.nodes.length - 1; i >= 0; i--) {
      const n = state.nodes[i];
      if (dist2(x, y, n.x, n.y) <= rr) return i;
    }
    return null;
  }

  function drawArrow(ax, ay, bx, by, color, width) {
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;

    const ux = dx / len;
    const uy = dy / len;

    const pad = state.view.radius + 2;
    const sx = ax + ux * pad;
    const sy = ay + uy * pad;
    const ex = bx - ux * pad;
    const ey = by - uy * pad;

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const ah = clamp(10 * dpr(), 10, 16);
    const aw = ah * 0.62;
    const tx = ex;
    const ty = ey;
    const lx = tx - ux * ah - uy * aw;
    const ly = ty - uy * ah + ux * aw;
    const rx = tx - ux * ah + uy * aw;
    const ry = ty - uy * ah - ux * aw;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(lx, ly);
    ctx.lineTo(rx, ry);
    ctx.closePath();
    ctx.fill();
  }

  function draw() {
    if (!state.view.w || !state.view.h) return;
    ctx.clearRect(0, 0, state.view.w, state.view.h);

    const px = dpr();

    // subtle grid
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.035)";
    const step = 28 * px;
    for (let x = (state.view.w % step) * 0.5; x < state.view.w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, state.view.h);
      ctx.stroke();
    }
    for (let y = (state.view.h % step) * 0.5; y < state.view.h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(state.view.w, y);
      ctx.stroke();
    }

    // edges
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        if (!state.edges[i][j]) continue;
        if (i === j) continue;
        const a = state.nodes[i];
        const b = state.nodes[j];
        const hot = state.tool === "rel" && state.edgeSource === i;
        drawArrow(a.x, a.y, b.x, b.y, hot ? palette.edgeHot : palette.edge, hot ? 2.2 * px : 1.6 * px);
      }
    }

    // nodes
    for (let i = 0; i < state.n; i++) {
      const n = state.nodes[i];
      const r = state.view.radius;
      const both = n.p && n.q;
      let fill = palette.node;
      if (both) {
        const g = ctx.createLinearGradient(n.x - r, n.y - r, n.x + r, n.y + r);
        g.addColorStop(0, "rgba(133,217,255,0.55)");
        g.addColorStop(1, "rgba(183,255,176,0.50)");
        fill = g;
      } else if (n.p) {
        fill = "rgba(133,217,255,0.38)";
      } else if (n.q) {
        fill = "rgba(183,255,176,0.34)";
      }

      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = 1.5 * px;
      ctx.strokeStyle = palette.nodeStroke;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.stroke();

      if (state.tool === "rel" && state.edgeSource === i) {
        ctx.lineWidth = 2.5 * px;
        ctx.strokeStyle = "rgba(133,217,255,0.75)";
        ctx.beginPath();
        ctx.arc(n.x, n.y, r + 3 * px, 0, Math.PI * 2);
        ctx.stroke();
      }

      const label = universeName(i);
      ctx.fillStyle = palette.text;
      ctx.font = `${Math.floor(12 * px)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, n.x, n.y + 0.5 * px);
    }
  }

  let raf = 0;
  function requestDraw() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (state.dirty) {
        updateAllUI();
        state.dirty = false;
      }
      draw();
    });
  }

  function onPointerDown(e) {
    if (state.pointer.id !== null) return;
    const pos = canvasPosFromEvent(e);
    const idx = hitTestNode(pos.x, pos.y);

    state.pointer.id = e.pointerId;
    state.pointer.downNode = idx;
    state.pointer.downX = pos.x;
    state.pointer.downY = pos.y;
    state.pointer.startX = pos.x;
    state.pointer.startY = pos.y;
    state.pointer.moved = false;
    canvas.setPointerCapture(e.pointerId);

    if (idx === null && state.tool === "rel") {
      state.edgeSource = null;
      requestDraw();
    }
  }

  function onPointerMove(e) {
    if (state.pointer.id !== e.pointerId) return;
    if (state.pointer.downNode === null) return;

    const pos = canvasPosFromEvent(e);
    const i = state.pointer.downNode;
    const n = state.nodes[i];

    const move2 = dist2(pos.x, pos.y, state.pointer.startX, state.pointer.startY);
    if (!state.pointer.moved && move2 > (5 * dpr()) ** 2) state.pointer.moved = true;

    if (state.pointer.moved) {
      n.x = clamp(pos.x, state.view.radius + 2, state.view.w - state.view.radius - 2);
      n.y = clamp(pos.y, state.view.radius + 2, state.view.h - state.view.radius - 2);
      requestDraw();
    }
  }

  function onPointerUp(e) {
    if (state.pointer.id !== e.pointerId) return;

    const idx = state.pointer.downNode;
    const moved = state.pointer.moved;

    state.pointer.id = null;
    state.pointer.downNode = null;
    state.pointer.moved = false;

    if (idx === null) return;
    if (moved) return;

    if (state.tool === "pred") {
      if (e.shiftKey) setQ(idx, !Q(idx));
      else setP(idx, !P(idx));
      requestDraw();
      return;
    }

    if (state.tool === "rel") {
      if (state.edgeSource === null) {
        state.edgeSource = idx;
        requestDraw();
        return;
      }
      toggleEdge(state.edgeSource, idx);
      state.edgeSource = idx;
      requestDraw();
    }
  }

  function onPointerCancel(e) {
    if (state.pointer.id !== e.pointerId) return;
    state.pointer.id = null;
    state.pointer.downNode = null;
    state.pointer.moved = false;
  }

  function attachEvents() {
    toolPred.addEventListener("click", () => setTool("pred"));
    toolRel.addEventListener("click", () => setTool("rel"));

    size.addEventListener("input", () => {
      sizeVal.textContent = String(size.value);
    });
    size.addEventListener("change", () => {
      setSize(parseInt(size.value, 10));
    });

    randomizeBtn.addEventListener("click", randomizeStructure);
    resetBtn.addEventListener("click", resetStructure);

    window.addEventListener("keydown", (e) => {
      if (e.key === "1") setTool("pred");
      if (e.key === "2") setTool("rel");
      if (e.key === "Escape") {
        state.edgeSource = null;
        requestDraw();
      }
    });

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerCancel);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  function boot() {
    buildFormulaList();
    attachEvents();
    updateHint();

    const ro = new ResizeObserver(() => {
      resizeCanvasToStage();
      // keep a stable layout when resizing a lot
      if (state.nodes.length !== state.n) state.nodes = layoutNodes(state.n);
      requestDraw();
    });
    ro.observe(canvas);

    size.value = String(state.n);
    sizeVal.textContent = String(state.n);

    resizeCanvasToStage();
    state.edges = makeEmptyEdges(state.n);
    state.nodes = layoutNodes(state.n);
    updateAllUI();
    requestDraw();
  }

  boot();
})();

