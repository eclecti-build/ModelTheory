(() => {
  "use strict";

  const svgL = document.getElementById("svgL");
  const svgR = document.getElementById("svgR");
  const verdictEl = document.getElementById("verdict");
  const witnessEl = document.getElementById("witness");
  const labA = document.getElementById("labA");
  const labB = document.getElementById("labB");
  const btnRandom = document.getElementById("random");
  const btnClearL = document.getElementById("clearL");
  const btnClearR = document.getElementById("clearR");
  const btnClearAll = document.getElementById("clearAll");

  if (!(svgL instanceof SVGSVGElement) || !(svgR instanceof SVGSVGElement)) return;
  if (!verdictEl || !witnessEl || !labA || !labB || !btnRandom || !btnClearL || !btnClearR || !btnClearAll) return;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const uid = () => Math.random().toString(16).slice(2, 10);

  const NS = "http://www.w3.org/2000/svg";
  const make = (tag, attrs = {}) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  };

  const storageKey = "fm2-12d-bisim-game-v2";

  function getBox(svg) {
    const r = svg.getBoundingClientRect();
    return { w: Math.max(1, r.width), h: Math.max(1, r.height) };
  }
  function toLocal(svg, clientX, clientY) {
    const r = svg.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    return { x, y };
  }

  function defaultGraph() {
    return { nodes: [], edges: [], start: null, nextLabel: 1 };
  }

  const state = {
    label: "a",
    L: defaultGraph(),
    R: defaultGraph(),
    pendingFrom: null, // { side, nodeId }
    dragging: null, // { side, nodeId, offX, offY }
    down: null, // { side, atX, atY, nodeId, moved }
    witness: null, // { side: "L"|"R", fromId, toId, label }
  };

  function save() {
    try {
      const payload = {
        label: state.label,
        L: state.L,
        R: state.R,
      };
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") return false;
      if (data.label === "a" || data.label === "b") state.label = data.label;
      if (data.L) state.L = sanitizeGraph(data.L);
      if (data.R) state.R = sanitizeGraph(data.R);
      return true;
    } catch {
      return false;
    }
  }

  function sanitizeGraph(g) {
    const nodes = Array.isArray(g.nodes) ? g.nodes : [];
    const edges = Array.isArray(g.edges) ? g.edges : [];
    const nodeMap = new Map();
    const cleanNodes = nodes
      .map((n) => ({
        id: String(n.id || uid()),
        x: Number(n.x) || 0,
        y: Number(n.y) || 0,
        label: String(n.label || ""),
      }))
      .filter((n) => Number.isFinite(n.x) && Number.isFinite(n.y));
    for (const n of cleanNodes) nodeMap.set(n.id, n);
    const cleanEdges = edges
      .map((e) => ({
        id: String(e.id || uid()),
        from: String(e.from || ""),
        to: String(e.to || ""),
        label: e.label === "b" ? "b" : "a",
      }))
      .filter((e) => nodeMap.has(e.from) && nodeMap.has(e.to));
    const start = g.start && nodeMap.has(String(g.start)) ? String(g.start) : (cleanNodes[0]?.id ?? null);
    const nextLabel = Number(g.nextLabel) || (cleanNodes.length + 1);
    // make labels stable and human-friendly
    const used = new Set(cleanNodes.map((n) => n.label));
    let k = 1;
    for (const n of cleanNodes) {
      if (n.label) continue;
      while (used.has(String(k))) k++;
      n.label = String(k);
      used.add(n.label);
      k++;
    }
    return { nodes: cleanNodes, edges: cleanEdges, start, nextLabel };
  }

  function resetIfEmpty() {
    if (state.L.nodes.length === 0 && state.R.nodes.length === 0) {
      randomExample();
    }
  }

  function setLabel(lab) {
    state.label = lab;
    labA.classList.toggle("on", lab === "a");
    labB.classList.toggle("on", lab === "b");
    labA.textContent = "Label: a";
    labB.textContent = "Label: b";
    save();
    recompute();
    render();
  }

  labA.addEventListener("click", () => setLabel("a"));
  labB.addEventListener("click", () => setLabel("b"));

  function graph(side) {
    return side === "L" ? state.L : state.R;
  }

  function findNode(side, id) {
    const g = graph(side);
    return g.nodes.find((n) => n.id === id) || null;
  }
  function findEdge(side, id) {
    const g = graph(side);
    return g.edges.find((e) => e.id === id) || null;
  }

  function addNode(side, x, y) {
    const g = graph(side);
    const id = uid();
    const label = String(g.nextLabel++);
    g.nodes.push({ id, x, y, label });
    if (!g.start) g.start = id;
    save();
    recompute();
    render();
  }

  function deleteNode(side, id) {
    const g = graph(side);
    g.nodes = g.nodes.filter((n) => n.id !== id);
    g.edges = g.edges.filter((e) => e.from !== id && e.to !== id);
    if (g.start === id) g.start = g.nodes[0]?.id ?? null;
    if (state.pendingFrom && state.pendingFrom.side === side && state.pendingFrom.nodeId === id) state.pendingFrom = null;
    if (state.dragging && state.dragging.side === side && state.dragging.nodeId === id) state.dragging = null;
    save();
    recompute();
    render();
  }

  function addEdge(side, from, to, label) {
    const g = graph(side);
    if (!findNode(side, from) || !findNode(side, to)) return;
    g.edges.push({ id: uid(), from, to, label });
    save();
    recompute();
    render();
  }

  function setStart(side, id) {
    const g = graph(side);
    if (!findNode(side, id)) return;
    g.start = id;
    save();
    recompute();
    render();
  }

  function clear(side) {
    const g = graph(side);
    g.nodes = [];
    g.edges = [];
    g.start = null;
    g.nextLabel = 1;
    if (state.pendingFrom?.side === side) state.pendingFrom = null;
    if (state.dragging?.side === side) state.dragging = null;
    state.witness = null;
    save();
    recompute();
    render();
  }

  btnClearL.addEventListener("click", () => clear("L"));
  btnClearR.addEventListener("click", () => clear("R"));
  btnClearAll.addEventListener("click", () => { clear("L"); clear("R"); });

  function randomExample() {
    const mk = () => defaultGraph();
    state.L = mk();
    state.R = mk();
    state.pendingFrom = null;
    state.witness = null;

    // A small pair that is often, but not always, bisimilar depending on a tweak.
    // Left: 1 -a-> 2, 1 -b-> 1, 2 -a-> 2
    // Right: 1 -a-> 2, 1 -b-> 1, 2 -a-> 2, and maybe 2 -b-> 2
    const base = (g, extraB) => {
      const n1 = { id: uid(), x: 120, y: 130, label: "1" };
      const n2 = { id: uid(), x: 280, y: 200, label: "2" };
      g.nodes.push(n1, n2);
      g.start = n1.id;
      g.nextLabel = 3;
      g.edges.push({ id: uid(), from: n1.id, to: n2.id, label: "a" });
      g.edges.push({ id: uid(), from: n1.id, to: n1.id, label: "b" });
      g.edges.push({ id: uid(), from: n2.id, to: n2.id, label: "a" });
      if (extraB) g.edges.push({ id: uid(), from: n2.id, to: n2.id, label: "b" });
    };

    base(state.L, Math.random() < 0.35);
    base(state.R, Math.random() < 0.65);

    // Spread to each panel size
    const boxL = getBox(svgL);
    const boxR = getBox(svgR);
    fitExample("L", boxL.w, boxL.h);
    fitExample("R", boxR.w, boxR.h);

    save();
    recompute();
    render();
  }

  function fitExample(side, w, h) {
    const g = graph(side);
    if (g.nodes.length < 2) return;
    const sx = clamp(w / 420, 0.7, 1.4);
    const sy = clamp(h / 320, 0.7, 1.4);
    for (const n of g.nodes) {
      n.x = clamp(n.x * sx, 30, w - 30);
      n.y = clamp(n.y * sy, 30, h - 30);
    }
  }

  btnRandom.addEventListener("click", randomExample);

  // Interaction
  function hitNode(svg, side, x, y) {
    const g = graph(side);
    let best = null;
    let bestD2 = Infinity;
    for (const n of g.nodes) {
      const d2 = (n.x - x) ** 2 + (n.y - y) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = n;
      }
    }
    const r = 18;
    if (best && bestD2 <= (r * r)) return best.id;
    return null;
  }

  function onPointerDown(svg, side, e) {
    const p = toLocal(svg, e.clientX, e.clientY);
    const nodeId = hitNode(svg, side, p.x, p.y);
    state.down = { side, atX: p.x, atY: p.y, nodeId, moved: false };
    if (nodeId) {
      const n = findNode(side, nodeId);
      if (!n) return;
      state.dragging = { side, nodeId, offX: p.x - n.x, offY: p.y - n.y };
    }
    try { svg.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  }

  function onPointerMove(svg, side, e) {
    const p = toLocal(svg, e.clientX, e.clientY);
    if (!state.down || state.down.side !== side) return;
    const dx = p.x - state.down.atX;
    const dy = p.y - state.down.atY;
    const moved = Math.hypot(dx, dy) > 3;
    if (moved) state.down.moved = true;
    if (!state.dragging || state.dragging.side !== side) return;
    if (!moved) return;
    const n = findNode(side, state.dragging.nodeId);
    if (!n) return;
    const box = getBox(svg);
    n.x = clamp(p.x - state.dragging.offX, 26, box.w - 26);
    n.y = clamp(p.y - state.dragging.offY, 26, box.h - 26);
    save();
    recompute();
    render();
  }

  function onPointerUp(svg, side, e) {
    const p = toLocal(svg, e.clientX, e.clientY);
    const down = state.down;
    state.down = null;
    state.dragging = null;
    if (!down || down.side !== side) return;

    const clickedNodeId = hitNode(svg, side, p.x, p.y);
    const clickOnNode = Boolean(clickedNodeId);
    const wasDrag = down.moved;

    if (clickOnNode && clickedNodeId) {
      if (e.shiftKey) {
        setStart(side, clickedNodeId);
        state.pendingFrom = null;
        state.witness = null;
        render();
        return;
      }
      if (wasDrag) {
        state.pendingFrom = null;
        state.witness = null;
        render();
        return;
      }

      if (state.pendingFrom && state.pendingFrom.side === side) {
        const from = state.pendingFrom.nodeId;
        const to = clickedNodeId;
        if (from && to) addEdge(side, from, to, state.label);
        state.pendingFrom = null;
        state.witness = null;
        render();
        return;
      }
      state.pendingFrom = { side, nodeId: clickedNodeId };
      state.witness = null;
      render();
      return;
    }

    if (!wasDrag) {
      addNode(side, p.x, p.y);
      state.pendingFrom = null;
      state.witness = null;
    }
  }

  function onDblClick(svg, side, e) {
    const p = toLocal(svg, e.clientX, e.clientY);
    const nodeId = hitNode(svg, side, p.x, p.y);
    if (nodeId) deleteNode(side, nodeId);
  }

  svgL.addEventListener("pointerdown", (e) => onPointerDown(svgL, "L", e));
  svgL.addEventListener("pointermove", (e) => onPointerMove(svgL, "L", e));
  svgL.addEventListener("pointerup", (e) => onPointerUp(svgL, "L", e));
  svgL.addEventListener("dblclick", (e) => onDblClick(svgL, "L", e));

  svgR.addEventListener("pointerdown", (e) => onPointerDown(svgR, "R", e));
  svgR.addEventListener("pointermove", (e) => onPointerMove(svgR, "R", e));
  svgR.addEventListener("pointerup", (e) => onPointerUp(svgR, "R", e));
  svgR.addEventListener("dblclick", (e) => onDblClick(svgR, "R", e));

  window.addEventListener("keydown", (e) => {
    if (e.key === "a" || e.key === "A") setLabel("a");
    if (e.key === "b" || e.key === "B") setLabel("b");
    if (e.key === "Escape") {
      state.pendingFrom = null;
      state.witness = null;
      render();
    }
    if (e.key === "r" || e.key === "R") randomExample();
    if (e.key === "c" || e.key === "C") { clear("L"); clear("R"); }
  });

  // Bisimulation
  function buildAdj(g) {
    const byId = new Map(g.nodes.map((n) => [n.id, n]));
    const succ = new Map();
    for (const n of g.nodes) succ.set(n.id, { a: [], b: [] });
    for (const e of g.edges) {
      if (!byId.has(e.from) || !byId.has(e.to)) continue;
      succ.get(e.from)[e.label].push(e.to);
    }
    return { byId, succ };
  }

  function computeGreatestBisim(L, R) {
    const left = buildAdj(L);
    const right = buildAdj(R);
    const Lids = [...left.byId.keys()];
    const Rids = [...right.byId.keys()];
    const rel = new Set();
    for (const l of Lids) for (const r of Rids) rel.add(l + "|" + r);

    const has = (l, r) => rel.has(l + "|" + r);
    let changed = true;
    while (changed) {
      changed = false;
      for (const key of [...rel]) {
        const [l, r] = key.split("|");
        const lsuccA = left.succ.get(l)?.a ?? [];
        const lsuccB = left.succ.get(l)?.b ?? [];
        const rsuccA = right.succ.get(r)?.a ?? [];
        const rsuccB = right.succ.get(r)?.b ?? [];

        const okLabel = (lab, lsucc, rsucc) => {
          // forth
          for (const l2 of lsucc) {
            let found = false;
            for (const r2 of rsucc) {
              if (has(l2, r2)) { found = true; break; }
            }
            if (!found) return false;
          }
          // back
          for (const r2 of rsucc) {
            let found = false;
            for (const l2 of lsucc) {
              if (has(l2, r2)) { found = true; break; }
            }
            if (!found) return false;
          }
          return true;
        };

        if (!okLabel("a", lsuccA, rsuccA) || !okLabel("b", lsuccB, rsuccB)) {
          rel.delete(key);
          changed = true;
        }
      }
    }
    return { rel, left, right };
  }

  function findWitness(L, R, relPack) {
    const { rel, left, right } = relPack;
    const sL = L.start;
    const sR = R.start;
    if (!sL || !sR) return { kind: "need-start" };
    if (L.nodes.length === 0 || R.nodes.length === 0) return { kind: "need-nodes" };
    if (rel.has(sL + "|" + sR)) return { kind: "bisim" };

    const check = (dir, lab) => {
      if (dir === "L") {
        const lsucc = left.succ.get(sL)?.[lab] ?? [];
        const rsucc = right.succ.get(sR)?.[lab] ?? [];
        for (const l2 of lsucc) {
          let ok = false;
          for (const r2 of rsucc) {
            if (rel.has(l2 + "|" + r2)) { ok = true; break; }
          }
          if (!ok) return { side: "L", label: lab, from: sL, to: l2 };
        }
      } else {
        const lsucc = left.succ.get(sL)?.[lab] ?? [];
        const rsucc = right.succ.get(sR)?.[lab] ?? [];
        for (const r2 of rsucc) {
          let ok = false;
          for (const l2 of lsucc) {
            if (rel.has(l2 + "|" + r2)) { ok = true; break; }
          }
          if (!ok) return { side: "R", label: lab, from: sR, to: r2 };
        }
      }
      return null;
    };

    return (
      check("L", "a") || check("R", "a") ||
      check("L", "b") || check("R", "b") ||
      { kind: "unknown" }
    );
  }

  let relPack = null;
  function recompute() {
    relPack = computeGreatestBisim(state.L, state.R);
    const w = findWitness(state.L, state.R, relPack);
    state.witness = null;

    if (w.kind === "need-start") {
      verdictEl.textContent = "Pick a start node on each side (Shift + click).";
      witnessEl.textContent = "Make at least one node in each panel first.";
      return;
    }
    if (w.kind === "need-nodes") {
      verdictEl.textContent = "Add nodes on both sides.";
      witnessEl.textContent = "Click empty space to add nodes, then add edges between them.";
      return;
    }
    if (w.kind === "bisim") {
      verdictEl.textContent = "Bisimilar.";
      verdictEl.style.color = "var(--good)";
      witnessEl.textContent = "From the chosen starts, each step can be matched on the other side for both labels.";
      return;
    }

    verdictEl.textContent = "Not bisimilar.";
    verdictEl.style.color = "var(--bad)";
    if (w.side && w.from && w.to) {
      state.witness = { side: w.side, fromId: w.from, toId: w.to, label: w.label };
      const fromLabel = (w.side === "L" ? findNode("L", w.from) : findNode("R", w.from))?.label ?? "?";
      const toLabel = (w.side === "L" ? findNode("L", w.to) : findNode("R", w.to))?.label ?? "?";
      const other = w.side === "L" ? "right" : "left";
      witnessEl.textContent =
        `Spoiler move: on the ${w.side === "L" ? "left" : "right"}, start ${fromLabel} can take a '${w.label}' step to ${toLabel}, but the ${other} start has no matching '${w.label}' step that stays equivalent.`;
      return;
    }

    witnessEl.textContent = "I could not find a one-step mismatch, which should not happen. Try Random to reset.";
  }

  // Rendering
  function clearSvg(svg) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
  }

  function renderSide(svg, side) {
    const g = graph(side);
    const box = getBox(svg);
    svg.setAttribute("viewBox", `0 0 ${box.w} ${box.h}`);
    clearSvg(svg);

    const defs = make("defs");
    const markerA = make("marker", { id: `arrow-${side}-a`, viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" });
    markerA.appendChild(make("path", { d: "M 0 0 L 10 5 L 0 10 z", fill: "rgba(125, 220, 255, 0.92)" }));
    const markerB = make("marker", { id: `arrow-${side}-b`, viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" });
    markerB.appendChild(make("path", { d: "M 0 0 L 10 5 L 0 10 z", fill: "rgba(255, 170, 210, 0.92)" }));
    const markerW = make("marker", { id: `arrow-${side}-w`, viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "8", markerHeight: "8", orient: "auto-start-reverse" });
    markerW.appendChild(make("path", { d: "M 0 0 L 10 5 L 0 10 z", fill: "rgba(255, 120, 140, 0.95)" }));
    defs.appendChild(markerA);
    defs.appendChild(markerB);
    defs.appendChild(markerW);
    svg.appendChild(defs);

    const grid = make("g", { opacity: "0.55" });
    const step = 40;
    for (let x = step; x < box.w; x += step) grid.appendChild(make("line", { x1: x, y1: 0, x2: x, y2: box.h, stroke: "rgba(240,245,255,0.06)", "stroke-width": "1" }));
    for (let y = step; y < box.h; y += step) grid.appendChild(make("line", { x1: 0, y1: y, x2: box.w, y2: y, stroke: "rgba(240,245,255,0.06)", "stroke-width": "1" }));
    svg.appendChild(grid);

    const edgesG = make("g");
    const nodesG = make("g");
    svg.appendChild(edgesG);
    svg.appendChild(nodesG);

    const nodeById = new Map(g.nodes.map((n) => [n.id, n]));
    const isWitnessSide = state.witness && state.witness.side === side;

    for (const e of g.edges) {
      const from = nodeById.get(e.from);
      const to = nodeById.get(e.to);
      if (!from || !to) continue;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const ux = dx / d;
      const uy = dy / d;
      const r = 18;

      let x1 = from.x + ux * r;
      let y1 = from.y + uy * r;
      let x2 = to.x - ux * r;
      let y2 = to.y - uy * r;

      let pathD = "";
      let lx = (x1 + x2) / 2;
      let ly = (y1 + y2) / 2;

      if (e.from === e.to) {
        const loop = 26;
        x1 = from.x + 0.6 * r;
        y1 = from.y - 0.9 * r;
        pathD = `M ${x1} ${y1} C ${from.x + loop} ${from.y - loop * 1.3}, ${from.x - loop} ${from.y - loop * 1.3}, ${from.x - 0.6 * r} ${from.y - 0.9 * r}`;
        lx = from.x;
        ly = from.y - loop * 1.1;
      } else {
        const bend = 14;
        const nx = -uy;
        const ny = ux;
        const cx = (x1 + x2) / 2 + nx * bend;
        const cy = (y1 + y2) / 2 + ny * bend;
        pathD = `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;
        lx = cx;
        ly = cy;
      }

      const isWitnessEdge =
        isWitnessSide &&
        state.witness &&
        e.from === state.witness.fromId &&
        e.to === state.witness.toId &&
        e.label === state.witness.label;

      const stroke = isWitnessEdge ? "rgba(255, 120, 140, 0.95)" : (e.label === "a" ? "rgba(125, 220, 255, 0.85)" : "rgba(255, 170, 210, 0.85)");
      const marker = isWitnessEdge ? `url(#arrow-${side}-w)` : `url(#arrow-${side}-${e.label})`;

      const path = make("path", {
        d: pathD,
        fill: "none",
        stroke,
        "stroke-width": isWitnessEdge ? "2.7" : "2.0",
        "stroke-linecap": "round",
        "marker-end": marker,
        opacity: isWitnessEdge ? "1" : "0.92",
      });
      edgesG.appendChild(path);

      const tag = make("text", {
        x: lx,
        y: ly,
        "text-anchor": "middle",
        "dominant-baseline": "middle",
        fill: isWitnessEdge ? "rgba(255, 120, 140, 0.98)" : "rgba(240,245,255,0.78)",
        "font-size": "12",
        "font-weight": isWitnessEdge ? "700" : "650",
      });
      tag.textContent = e.label;
      edgesG.appendChild(tag);
    }

    for (const n of g.nodes) {
      const isStart = g.start === n.id;
      const isPending = state.pendingFrom && state.pendingFrom.side === side && state.pendingFrom.nodeId === n.id;
      const isWitnessNode =
        isWitnessSide &&
        state.witness &&
        (n.id === state.witness.fromId || n.id === state.witness.toId);

      const ring = make("circle", {
        cx: n.x,
        cy: n.y,
        r: isStart ? "22" : "20",
        fill: isWitnessNode ? "rgba(255, 120, 140, 0.10)" : "rgba(10, 12, 16, 0.55)",
        stroke: isStart ? "rgba(130, 255, 200, 0.85)" : (isPending ? "rgba(240,245,255,0.65)" : "rgba(240,245,255,0.18)"),
        "stroke-width": isStart ? "2.4" : (isPending ? "2.0" : "1.2"),
      });
      nodesG.appendChild(ring);

      const txt = make("text", {
        x: n.x,
        y: n.y + 0.5,
        "text-anchor": "middle",
        "dominant-baseline": "middle",
        fill: isStart ? "rgba(130, 255, 200, 0.98)" : "rgba(240,245,255,0.92)",
        "font-size": "13",
        "font-weight": "700",
      });
      txt.textContent = n.label;
      nodesG.appendChild(txt);
    }
  }

  function render() {
    verdictEl.style.color = verdictEl.textContent.includes("Bisimilar") ? "var(--good)" : (verdictEl.textContent.includes("Not") ? "var(--bad)" : "var(--fg)");
    renderSide(svgL, "L");
    renderSide(svgR, "R");
  }

  // Boot
  const loaded = load();
  if (!loaded) randomExample();
  resetIfEmpty();
  setLabel(state.label);
  recompute();
  render();
})();
