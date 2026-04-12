(() => {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const $ = (id) => document.getElementById(id);

  const els = {
    size: $("size"),
    sizeVal: $("sizeVal"),
    btnReset: $("btnReset"),
    btnExample: $("btnExample"),
    btnClearP: $("btnClearP"),
    btnClearR: $("btnClearR"),
    modePredicate: $("modePredicate"),
    modeEdge: $("modeEdge"),
    modeA: $("modeA"),
    modeB: $("modeB"),
    modeHint: $("modeHint"),
    sentences: $("sentences"),
    svg: $("svg"),
    pCount: $("pCount"),
    rCount: $("rCount"),
    statusline: $("statusline"),
    canvasWrap: $("canvasWrap"),
  };

  /** @type {{n:number, P:Set<number>, R:boolean[][], a:(number|null), b:(number|null), mode:string, pendingSource:(number|null)}} */
  const state = {
    n: 5,
    P: new Set(),
    R: makeMatrix(5, false),
    a: 0,
    b: 1,
    mode: "predicate",
    pendingSource: null,
  };

  function makeMatrix(n, fill) {
    return Array.from({ length: n }, () => Array.from({ length: n }, () => fill));
  }

  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }

  function setMode(mode) {
    state.mode = mode;
    state.pendingSource = null;

    const setPressed = (el, pressed) => el.setAttribute("aria-pressed", pressed ? "true" : "false");
    setPressed(els.modePredicate, mode === "predicate");
    setPressed(els.modeEdge, mode === "edge");
    setPressed(els.modeA, mode === "a");
    setPressed(els.modeB, mode === "b");

    if (mode === "predicate") els.modeHint.textContent = "Click a point to toggle membership in P.";
    if (mode === "edge") els.modeHint.textContent = "Click a source, then a target, to toggle an arrow for R.";
    if (mode === "a") els.modeHint.textContent = "Click a point to set the constant a.";
    if (mode === "b") els.modeHint.textContent = "Click a point to set the constant b.";

    render();
    flashStatus(modeStatusText());
  }

  function modeStatusText() {
    if (state.mode === "predicate") return "Mode: toggle P.";
    if (state.mode === "edge") return "Mode: toggle R. Pick source then target.";
    if (state.mode === "a") return "Mode: set a.";
    if (state.mode === "b") return "Mode: set b.";
    return "Mode: unknown.";
  }

  function flashStatus(msg) {
    els.statusline.textContent = msg;
  }

  function setSize(newN) {
    const oldN = state.n;
    const n = clamp(newN, 1, 9);
    state.n = n;
    els.size.value = String(n);
    els.sizeVal.textContent = String(n);

    if (n !== oldN) {
      const newP = new Set();
      for (const x of state.P) if (x < n) newP.add(x);
      state.P = newP;

      const newR = makeMatrix(n, false);
      for (let i = 0; i < Math.min(oldN, n); i++) {
        for (let j = 0; j < Math.min(oldN, n); j++) {
          newR[i][j] = state.R[i][j];
        }
      }
      state.R = newR;

      if (state.a != null && state.a >= n) state.a = null;
      if (state.b != null && state.b >= n) state.b = null;
      if (state.pendingSource != null && state.pendingSource >= n) state.pendingSource = null;
    }
    render();
  }

  function resetAll() {
    state.P = new Set();
    state.R = makeMatrix(state.n, false);
    state.a = state.n >= 1 ? 0 : null;
    state.b = state.n >= 2 ? 1 : null;
    state.pendingSource = null;
    setMode("predicate");
    flashStatus("Reset complete.");
    render();
  }

  function loadExample() {
    // A small example that has a cycle and a predicate witness.
    const n = state.n;
    state.P = new Set();
    for (let i = 0; i < n; i++) if (i % 2 === 0) state.P.add(i);
    state.R = makeMatrix(n, false);
    for (let i = 0; i < n; i++) state.R[i][(i + 1) % n] = true;
    if (n >= 1) state.R[0][0] = true;
    state.a = n >= 1 ? 0 : null;
    state.b = n >= 2 ? 1 : null;
    state.pendingSource = null;
    flashStatus("Loaded an example. Try flipping a few arrows.");
    render();
  }

  function clearP() {
    state.P = new Set();
    flashStatus("Cleared P.");
    render();
  }

  function clearR() {
    state.R = makeMatrix(state.n, false);
    state.pendingSource = null;
    flashStatus("Cleared R.");
    render();
  }

  function toggleP(x) {
    if (state.P.has(x)) state.P.delete(x);
    else state.P.add(x);
  }

  function toggleR(i, j) {
    state.R[i][j] = !state.R[i][j];
  }

  function onNodeClick(x) {
    if (state.mode === "predicate") {
      toggleP(x);
      flashStatus(state.P.has(x) ? `Added ${nameOf(x)} to P.` : `Removed ${nameOf(x)} from P.`);
      render();
      return;
    }

    if (state.mode === "a") {
      state.a = x;
      flashStatus(`Set a = ${nameOf(x)}.`);
      render();
      return;
    }

    if (state.mode === "b") {
      state.b = x;
      flashStatus(`Set b = ${nameOf(x)}.`);
      render();
      return;
    }

    if (state.mode === "edge") {
      if (state.pendingSource == null) {
        state.pendingSource = x;
        flashStatus(`Source set to ${nameOf(x)}. Pick a target.`);
        render();
        return;
      }
      const src = state.pendingSource;
      const tgt = x;
      toggleR(src, tgt);
      const on = state.R[src][tgt];
      state.pendingSource = null;
      flashStatus(on ? `Added R(${nameOf(src)}, ${nameOf(tgt)}).` : `Removed R(${nameOf(src)}, ${nameOf(tgt)}).`);
      render();
      return;
    }
  }

  function nameOf(i) {
    // Nice labels: 0..8 -> 1..9
    return String(i + 1);
  }

  function countEdges() {
    let c = 0;
    for (let i = 0; i < state.n; i++) for (let j = 0; j < state.n; j++) if (state.R[i][j]) c++;
    return c;
  }

  function sentenceDefs() {
    const needsA = state.a == null;
    const needsB = state.b == null;
    return [
      {
        id: "existsP",
        formula: "∃x P(x)",
        eval: () => exists((x) => state.P.has(x)),
        detail: (r) => (r.ok ? `Witness: ${nameOf(r.witness)} is in P.` : "No element is in P."),
      },
      {
        id: "forallP",
        formula: "∀x P(x)",
        eval: () => forall((x) => state.P.has(x)),
        detail: (r) => (r.ok ? "Every element is in P." : `Counterexample: ${nameOf(r.counter)} is not in P.`),
      },
      {
        id: "forallExistsOut",
        formula: "∀x ∃y R(x, y)",
        eval: () => forall((x) => exists((y) => state.R[x][y]).ok, "inner"),
        detail: (r) =>
          r.ok ? "Every element has an outgoing arrow." : `Counterexample: ${nameOf(r.counter)} has no outgoing arrow.`,
      },
      {
        id: "existsBoss",
        formula: "∃x ∀y R(x, y)",
        eval: () =>
          exists((x) => {
            const rr = forall((y) => state.R[x][y], "inner");
            return rr.ok;
          }),
        detail: (r) =>
          r.ok
            ? `Witness: ${nameOf(r.witness)} points to every element.`
            : "No element points to every element.",
      },
      {
        id: "irreflexive",
        formula: "∀x ¬R(x, x)",
        eval: () => forall((x) => !state.R[x][x]),
        detail: (r) => (r.ok ? "There are no self-loops." : `Counterexample: ${nameOf(r.counter)} has a self-loop.`),
      },
      {
        id: "hasLoop",
        formula: "∃x R(x, x)",
        eval: () => exists((x) => state.R[x][x]),
        detail: (r) => (r.ok ? `Witness: ${nameOf(r.witness)} has a self-loop.` : "No element has a self-loop."),
      },
      {
        id: "pointsToP",
        formula: "∀x ∃y (R(x, y) ∧ P(y))",
        eval: () =>
          forall((x) => exists((y) => state.R[x][y] && state.P.has(y)).ok, "inner"),
        detail: (r) =>
          r.ok
            ? "Every element points to some element in P."
            : `Counterexample: ${nameOf(r.counter)} does not point to any element in P.`,
      },
      {
        id: "Pa",
        formula: "P(a)",
        eval: () => (needsA ? NA("Set a first.") : atomP(state.a)),
        detail: (r) => r.detail,
      },
      {
        id: "Rab",
        formula: "R(a, b)",
        eval: () => (needsA || needsB ? NA("Set a and b first.") : atomR(state.a, state.b)),
        detail: (r) => r.detail,
      },
    ];
  }

  function OK(witness = null) {
    return { ok: true, witness, counter: null, na: false, detail: "" };
  }
  function NO(counter = null) {
    return { ok: false, witness: null, counter, na: false, detail: "" };
  }
  function NA(msg) {
    return { ok: false, witness: null, counter: null, na: true, detail: msg };
  }

  function exists(pred) {
    for (let x = 0; x < state.n; x++) {
      if (pred(x)) return OK(x);
    }
    return NO(null);
  }

  function forall(pred) {
    for (let x = 0; x < state.n; x++) {
      if (!pred(x)) return NO(x);
    }
    return OK(null);
  }

  function atomP(x) {
    const ok = state.P.has(x);
    return {
      ok,
      witness: ok ? x : null,
      counter: ok ? null : x,
      na: false,
      detail: ok ? `${nameOf(x)} is in P.` : `${nameOf(x)} is not in P.`,
    };
  }

  function atomR(i, j) {
    const ok = state.R[i][j];
    return {
      ok,
      witness: ok ? i : null,
      counter: ok ? null : i,
      na: false,
      detail: ok ? `There is an arrow from ${nameOf(i)} to ${nameOf(j)}.` : `No arrow from ${nameOf(i)} to ${nameOf(j)}.`,
    };
  }

  function computeLayout() {
    const rect = els.canvasWrap.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width - 24));
    const h = Math.max(320, Math.floor(rect.height - 24));

    const cx = w / 2;
    const cy = h / 2;
    const r = Math.max(90, Math.min(w, h) * 0.34);
    const pts = [];
    for (let i = 0; i < state.n; i++) {
      const t = (Math.PI * 2 * i) / state.n - Math.PI / 2;
      pts.push({ x: cx + r * Math.cos(t), y: cy + r * Math.sin(t) });
    }
    return { w, h, pts };
  }

  function clearSvg(svg) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
  }

  function svgEl(name) {
    return document.createElementNS(SVG_NS, name);
  }

  function setAttrs(el, attrs) {
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  }

  function render() {
    const { w, h, pts } = computeLayout();

    setAttrs(els.svg, { viewBox: `0 0 ${w} ${h}` });
    clearSvg(els.svg);

    const defs = svgEl("defs");
    const marker = svgEl("marker");
    setAttrs(marker, {
      id: "arrow",
      viewBox: "0 0 10 10",
      refX: "10",
      refY: "5",
      markerWidth: "7",
      markerHeight: "7",
      orient: "auto-start-reverse",
    });
    const arrowPath = svgEl("path");
    setAttrs(arrowPath, {
      d: "M 0 0 L 10 5 L 0 10 z",
      fill: "rgba(127,180,255,.75)",
    });
    marker.appendChild(arrowPath);
    defs.appendChild(marker);
    els.svg.appendChild(defs);

    // Edges.
    const edgesG = svgEl("g");
    els.svg.appendChild(edgesG);

    const nodeRadius = 16;
    const pad = nodeRadius + 6;

    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        if (!state.R[i][j]) continue;
        const a = pts[i];
        const b = pts[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        const x1 = a.x + ux * pad;
        const y1 = a.y + uy * pad;
        const x2 = b.x - ux * pad;
        const y2 = b.y - uy * pad;

        const path = svgEl("path");
        const self = i === j;
        if (self) {
          // Simple self-loop arc.
          const loopR = 22;
          const lx = a.x + nodeRadius * 0.8;
          const ly = a.y - nodeRadius * 1.3;
          const d = `M ${a.x + nodeRadius} ${a.y} C ${lx + loopR} ${ly} ${lx} ${ly + loopR} ${a.x} ${a.y - nodeRadius}`;
          setAttrs(path, { d, class: "edge", "marker-end": "url(#arrow)" });
        } else {
          setAttrs(path, { d: `M ${x1} ${y1} L ${x2} ${y2}`, class: "edge", "marker-end": "url(#arrow)" });
        }
        edgesG.appendChild(path);
      }
    }

    // Nodes.
    const nodesG = svgEl("g");
    els.svg.appendChild(nodesG);

    for (let i = 0; i < state.n; i++) {
      const g = svgEl("g");
      const classes = ["node"];
      if (state.P.has(i)) classes.push("p");
      if (state.pendingSource === i) classes.push("source");
      setAttrs(g, { class: classes.join(" "), tabindex: "0", role: "button", "aria-label": `Element ${nameOf(i)}` });

      const c = svgEl("circle");
      setAttrs(c, { cx: pts[i].x, cy: pts[i].y, r: nodeRadius });
      g.appendChild(c);

      const t = svgEl("text");
      setAttrs(t, { x: pts[i].x, y: pts[i].y + 4, "text-anchor": "middle" });
      t.textContent = nameOf(i);
      g.appendChild(t);

      const showBadge = (label, color, idx) => {
        const bg = svgEl("circle");
        const bx = pts[i].x + nodeRadius * 0.78;
        const by = pts[i].y - nodeRadius * 0.78 + idx * 14;
        setAttrs(bg, { cx: bx, cy: by, r: 8, fill: color, class: "badge" });

        const tx = svgEl("text");
        setAttrs(tx, { x: bx, y: by + 3.6, "text-anchor": "middle", class: "badge" });
        tx.textContent = label;

        nodesG.appendChild(bg);
        nodesG.appendChild(tx);
      };

      if (state.a === i) showBadge("a", "rgba(255,211,138,.95)", 0);
      if (state.b === i) showBadge("b", "rgba(255,154,193,.92)", state.a === i ? 1 : 0);

      g.addEventListener("click", () => onNodeClick(i));
      g.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          onNodeClick(i);
        }
      });

      nodesG.appendChild(g);
    }

    // Stats.
    els.pCount.textContent = String(state.P.size);
    els.rCount.textContent = String(countEdges());

    renderSentences();
  }

  function renderSentences() {
    const defs = sentenceDefs();
    els.sentences.textContent = "";

    for (const s of defs) {
      const r = s.eval();
      const wrap = document.createElement("div");
      wrap.className = "sentence";

      const head = document.createElement("div");
      head.className = "sentence-head";

      const formula = document.createElement("div");
      formula.className = "formula";
      formula.textContent = s.formula;

      const truth = document.createElement("div");
      truth.className = "truth " + (r.na ? "na" : r.ok ? "true" : "false");
      truth.textContent = r.na ? "n/a" : r.ok ? "true" : "false";

      head.appendChild(formula);
      head.appendChild(truth);

      const detail = document.createElement("div");
      detail.className = "detail";
      if (r.na) detail.textContent = r.detail || "Needs a value.";
      else detail.textContent = s.detail(r);

      wrap.appendChild(head);
      wrap.appendChild(detail);
      els.sentences.appendChild(wrap);
    }
  }

  function wire() {
    els.size.addEventListener("input", () => setSize(Number(els.size.value)));

    els.btnReset.addEventListener("click", resetAll);
    els.btnExample.addEventListener("click", loadExample);
    els.btnClearP.addEventListener("click", clearP);
    els.btnClearR.addEventListener("click", clearR);

    els.modePredicate.addEventListener("click", () => setMode("predicate"));
    els.modeEdge.addEventListener("click", () => setMode("edge"));
    els.modeA.addEventListener("click", () => setMode("a"));
    els.modeB.addEventListener("click", () => setMode("b"));

    window.addEventListener("resize", () => render());
  }

  function init() {
    els.size.value = String(state.n);
    els.sizeVal.textContent = String(state.n);
    flashStatus("Tip: start by toggling P, then add a few arrows in R.");
    wire();
    render();
  }

  init();
})();
