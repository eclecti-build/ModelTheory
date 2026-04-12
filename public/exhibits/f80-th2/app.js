(() => {
  const canvas = document.getElementById("canvas");
  const ctx = canvas.getContext("2d", { alpha: true });

  const ui = {
    addNodeBtn: document.getElementById("addNodeBtn"),
    clearBtn: document.getElementById("clearBtn"),
    moveModeBtn: document.getElementById("moveModeBtn"),
    edgeModeBtn: document.getElementById("edgeModeBtn"),
    predModeBtn: document.getElementById("predModeBtn"),
    universeSize: document.getElementById("universeSize"),
    factsR: document.getElementById("factsR"),
    factsP: document.getElementById("factsP"),
    factsSentences: document.getElementById("factsSentences"),
    hint: document.getElementById("hint"),
  };

  const Mode = Object.freeze({
    MOVE: "move",
    EDGE: "edge",
    PRED: "pred",
  });

  const state = {
    mode: Mode.MOVE,
    nodes: [],
    edges: new Set(), // "a->b"
    nextId: 1,
    selectedId: null,
    drag: null, // {id, dx, dy}
    edgeFrom: null,
    hoverId: null,
    needsRender: true,
  };

  function edgeKey(a, b) {
    return `${a}->${b}`;
  }

  function hasEdge(a, b) {
    return state.edges.has(edgeKey(a, b));
  }

  function toggleEdge(a, b) {
    const k = edgeKey(a, b);
    if (state.edges.has(k)) state.edges.delete(k);
    else state.edges.add(k);
  }

  function getNode(id) {
    return state.nodes.find((n) => n.id === id) || null;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function randBetween(a, b) {
    return a + Math.random() * (b - a);
  }

  function setMode(mode) {
    state.mode = mode;
    state.edgeFrom = null;
    state.drag = null;
    for (const btn of [ui.moveModeBtn, ui.edgeModeBtn, ui.predModeBtn]) {
      btn.classList.remove("isActive");
    }
    if (mode === Mode.MOVE) ui.moveModeBtn.classList.add("isActive");
    if (mode === Mode.EDGE) ui.edgeModeBtn.classList.add("isActive");
    if (mode === Mode.PRED) ui.predModeBtn.classList.add("isActive");
    updateHint();
    requestRender();
  }

  function requestRender() {
    state.needsRender = true;
  }

  function updateHint() {
    const n = state.nodes.length;
    const base = `Universe size: ${n}. `;
    if (n === 0) {
      ui.hint.textContent = "Add a few elements to start. Then try edges and predicate P.";
      return;
    }
    if (state.mode === Mode.MOVE) {
      ui.hint.textContent = base + "Move mode. Drag elements. Click to select.";
      return;
    }
    if (state.mode === Mode.EDGE) {
      if (state.edgeFrom == null) {
        ui.hint.textContent = base + "Edge mode. Click a source element for R.";
      } else {
        ui.hint.textContent = base + `Edge mode. Now click a target to toggle R(${state.edgeFrom}, y).`;
      }
      return;
    }
    ui.hint.textContent = base + "Toggle P mode. Click an element to add or remove it from P.";
  }

  function resizeCanvas() {
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      requestRender();
    }
  }

  function addNode(x = null, y = null) {
    const rect = canvas.getBoundingClientRect();
    const px = x == null ? randBetween(0.2, 0.8) * rect.width : x;
    const py = y == null ? randBetween(0.25, 0.75) * rect.height : y;
    const id = state.nextId++;
    state.nodes.push({
      id,
      x: px,
      y: py,
      inP: false,
    });
    state.selectedId = id;
    updateAll();
  }

  function clearAll() {
    state.nodes = [];
    state.edges = new Set();
    state.nextId = 1;
    state.selectedId = null;
    state.edgeFrom = null;
    state.hoverId = null;
    updateAll();
  }

  function nodeAt(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const n of state.nodes) {
      const dx = n.x - x;
      const dy = n.y - y;
      const d = Math.hypot(dx, dy);
      if (d < 18 && d < bestD) {
        best = n;
        bestD = d;
      }
    }
    return best;
  }

  function canvasPointFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    return { x, y };
  }

  function onPointerDown(e) {
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = canvasPointFromEvent(e);
    const n = nodeAt(x, y);
    if (!n) {
      state.selectedId = null;
      state.edgeFrom = null;
      updateHint();
      requestRender();
      return;
    }
    state.selectedId = n.id;

    if (state.mode === Mode.MOVE) {
      state.drag = { id: n.id, dx: n.x - x, dy: n.y - y };
      requestRender();
      return;
    }

    if (state.mode === Mode.PRED) {
      n.inP = !n.inP;
      updateAll();
      return;
    }

    if (state.mode === Mode.EDGE) {
      if (state.edgeFrom == null) {
        state.edgeFrom = n.id;
        updateHint();
        requestRender();
      } else {
        const a = state.edgeFrom;
        const b = n.id;
        toggleEdge(a, b);
        state.edgeFrom = null;
        updateAll();
      }
    }
  }

  function onPointerMove(e) {
    const { x, y } = canvasPointFromEvent(e);
    const n = nodeAt(x, y);
    const newHover = n ? n.id : null;
    if (newHover !== state.hoverId) {
      state.hoverId = newHover;
      requestRender();
    }

    if (!state.drag) return;
    const dn = getNode(state.drag.id);
    if (!dn) return;
    const rect = canvas.getBoundingClientRect();
    dn.x = clamp(x + state.drag.dx, 18, rect.width - 18);
    dn.y = clamp(y + state.drag.dy, 18, rect.height - 18);
    requestRender();
  }

  function onPointerUp(e) {
    canvas.releasePointerCapture(e.pointerId);
    if (state.drag) {
      state.drag = null;
      updateAll();
    }
  }

  function countEdges() {
    return state.edges.size;
  }

  function computeProps() {
    const ids = state.nodes.map((n) => n.id);
    const n = ids.length;
    const idSet = new Set(ids);
    const edges = state.edges;

    // Clean edges that reference missing nodes.
    let cleaned = false;
    for (const k of Array.from(edges)) {
      const parts = k.split("->");
      const a = Number(parts[0]);
      const b = Number(parts[1]);
      if (!idSet.has(a) || !idSet.has(b)) {
        edges.delete(k);
        cleaned = true;
      }
    }
    if (cleaned) requestRender();

    const isReflexive = ids.every((a) => hasEdge(a, a));
    const isIrreflexive = ids.every((a) => !hasEdge(a, a));

    let symmetric = true;
    let antisymmetric = true;
    for (const k of edges) {
      const [aS, bS] = k.split("->");
      const a = Number(aS);
      const b = Number(bS);
      if (!hasEdge(b, a)) symmetric = false;
      if (a !== b && hasEdge(b, a)) antisymmetric = false;
      if (!symmetric && !antisymmetric) break;
    }

    // Transitive check: O(n^3) but n is tiny.
    let transitive = true;
    for (const a of ids) {
      for (const b of ids) {
        if (!hasEdge(a, b)) continue;
        for (const c of ids) {
          if (hasEdge(b, c) && !hasEdge(a, c)) {
            transitive = false;
            break;
          }
        }
        if (!transitive) break;
      }
      if (!transitive) break;
    }

    let total = true;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = ids[i];
        const b = ids[j];
        if (!hasEdge(a, b) && !hasEdge(b, a)) {
          total = false;
          break;
        }
      }
      if (!total) break;
    }

    const equivalence = isReflexive && symmetric && transitive;
    const partialOrder = isReflexive && antisymmetric && transitive;

    const pCount = state.nodes.filter((x) => x.inP).length;
    const pEmpty = pCount === 0;
    const pAll = pCount === n && n > 0;

    // Mini sentences
    const everyHasOut = ids.every((a) => ids.some((b) => hasEdge(a, b)));
    const everyHasIn = ids.every((a) => ids.some((b) => hasEdge(b, a)));
    const pClosedOut = ids.every((a) => {
      const na = getNode(a);
      if (!na || !na.inP) return true;
      return ids.every((b) => (!hasEdge(a, b) ? true : getNode(b)?.inP === true));
    });
    const existsFixedPoint = ids.some((a) => hasEdge(a, a));
    const existsP = state.nodes.some((x) => x.inP);
    const pHasWitness = ids.every((a) => {
      const na = getNode(a);
      if (!na || !na.inP) return true;
      return ids.some((b) => hasEdge(a, b) && getNode(b)?.inP === true);
    });

    return {
      size: n,
      edgeCount: countEdges(),
      R: {
        isReflexive,
        isIrreflexive,
        symmetric,
        antisymmetric,
        transitive,
        total,
        equivalence,
        partialOrder,
      },
      P: {
        count: pCount,
        empty: pEmpty,
        all: pAll,
      },
      S: {
        everyHasOut,
        everyHasIn,
        pClosedOut,
        existsFixedPoint,
        existsP,
        pHasWitness,
      },
    };
  }

  function badgeClass(ok, kind = "okbad") {
    if (kind === "okbad") return ok ? "badge ok" : "badge bad";
    if (kind === "warn") return ok ? "badge ok" : "badge warn";
    return ok ? "badge ok" : "badge bad";
  }

  function renderFacts(listEl, items) {
    listEl.innerHTML = "";
    for (const it of items) {
      const li = document.createElement("li");
      li.className = "fact";

      const badge = document.createElement("span");
      badge.className = it.badgeClass;
      badge.textContent = it.badgeText;

      const text = document.createElement("div");
      text.className = "factText";
      text.textContent = it.text;

      li.appendChild(badge);
      li.appendChild(text);
      listEl.appendChild(li);
    }
  }

  function updatePanels() {
    const props = computeProps();
    ui.universeSize.textContent = String(props.size);

    const rItems = [
      {
        badgeText: props.R.isReflexive ? "YES" : "NO",
        badgeClass: badgeClass(props.R.isReflexive),
        text: "R is reflexive.",
      },
      {
        badgeText: props.R.symmetric ? "YES" : "NO",
        badgeClass: badgeClass(props.R.symmetric),
        text: "R is symmetric.",
      },
      {
        badgeText: props.R.transitive ? "YES" : "NO",
        badgeClass: badgeClass(props.R.transitive, "warn"),
        text: "R is transitive.",
      },
      {
        badgeText: props.R.antisymmetric ? "YES" : "NO",
        badgeClass: badgeClass(props.R.antisymmetric),
        text: "R is antisymmetric.",
      },
      {
        badgeText: props.R.total ? "YES" : "NO",
        badgeClass: badgeClass(props.R.total, "warn"),
        text: "R is total on distinct elements.",
      },
      {
        badgeText: props.R.equivalence ? "EQ" : "NO",
        badgeClass: badgeClass(props.R.equivalence, "warn"),
        text: "R is an equivalence relation.",
      },
      {
        badgeText: props.R.partialOrder ? "PO" : "NO",
        badgeClass: badgeClass(props.R.partialOrder, "warn"),
        text: "R is a partial order.",
      },
    ];

    const pItems = [
      {
        badgeText: props.P.count === 0 ? "0" : String(props.P.count),
        badgeClass: props.P.count === 0 ? "badge warn" : "badge ok",
        text: "Number of elements in P.",
      },
      {
        badgeText: props.P.empty ? "YES" : "NO",
        badgeClass: badgeClass(props.P.empty, "warn"),
        text: "P is empty.",
      },
      {
        badgeText: props.P.all ? "YES" : "NO",
        badgeClass: badgeClass(props.P.all, "warn"),
        text: "P is all elements (when the universe is non-empty).",
      },
    ];

    const sItems = [
      {
        badgeText: props.S.everyHasOut ? "YES" : "NO",
        badgeClass: badgeClass(props.S.everyHasOut, "warn"),
        text: "For every x, there exists y with R(x, y).",
      },
      {
        badgeText: props.S.everyHasIn ? "YES" : "NO",
        badgeClass: badgeClass(props.S.everyHasIn, "warn"),
        text: "For every x, there exists y with R(y, x).",
      },
      {
        badgeText: props.S.pClosedOut ? "YES" : "NO",
        badgeClass: badgeClass(props.S.pClosedOut, "warn"),
        text: "P is closed under outgoing R edges.",
      },
      {
        badgeText: props.S.existsFixedPoint ? "YES" : "NO",
        badgeClass: badgeClass(props.S.existsFixedPoint),
        text: "There exists x with R(x, x).",
      },
      {
        badgeText: props.S.existsP ? "YES" : "NO",
        badgeClass: badgeClass(props.S.existsP),
        text: "There exists x in P.",
      },
      {
        badgeText: props.S.pHasWitness ? "YES" : "NO",
        badgeClass: badgeClass(props.S.pHasWitness, "warn"),
        text: "For every x in P, there exists y in P with R(x, y).",
      },
    ];

    renderFacts(ui.factsR, rItems);
    renderFacts(ui.factsP, pItems);
    renderFacts(ui.factsSentences, sItems);
  }

  function updateAll() {
    updateHint();
    updatePanels();
    requestRender();
  }

  function drawArrow(x1, y1, x2, y2, color, width = 2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len;
    const uy = dy / len;
    const padA = 18;
    const padB = 20;
    const sx = x1 + ux * padA;
    const sy = y1 + uy * padA;
    const ex = x2 - ux * padB;
    const ey = y2 - uy * padB;

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const head = 9;
    const angle = Math.atan2(dy, dx);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - head * Math.cos(angle - 0.45), ey - head * Math.sin(angle - 0.45));
    ctx.lineTo(ex - head * Math.cos(angle + 0.45), ey - head * Math.sin(angle + 0.45));
    ctx.closePath();
    ctx.fill();
  }

  function draw() {
    if (!state.needsRender) return;
    state.needsRender = false;

    resizeCanvas();
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    ctx.clearRect(0, 0, w, h);

    // Edges
    const edgeColor = "rgba(233,238,255,.28)";
    const edgeColorHot = "rgba(124,92,255,.65)";
    for (const k of state.edges) {
      const [aS, bS] = k.split("->");
      const a = Number(aS);
      const b = Number(bS);
      const na = getNode(a);
      const nb = getNode(b);
      if (!na || !nb) continue;
      const hot = state.mode === Mode.EDGE && state.edgeFrom === a;
      drawArrow(na.x, na.y, nb.x, nb.y, hot ? edgeColorHot : edgeColor, hot ? 2.5 : 2);
    }

    // Ghost edge in EDGE mode
    if (state.mode === Mode.EDGE && state.edgeFrom != null && state.hoverId != null && state.hoverId !== state.edgeFrom) {
      const a = getNode(state.edgeFrom);
      const b = getNode(state.hoverId);
      if (a && b) drawArrow(a.x, a.y, b.x, b.y, "rgba(124,92,255,.35)", 2);
    }

    // Nodes
    for (const n of state.nodes) {
      const isSel = n.id === state.selectedId;
      const isHover = n.id === state.hoverId;
      const inP = n.inP;

      const base = inP ? "rgba(64,211,156,.18)" : "rgba(255,255,255,.06)";
      const border = inP ? "rgba(64,211,156,.65)" : "rgba(255,255,255,.18)";
      const glow = isSel ? "rgba(124,92,255,.45)" : isHover ? "rgba(255,255,255,.18)" : "rgba(0,0,0,0)";

      ctx.beginPath();
      ctx.fillStyle = base;
      ctx.arc(n.x, n.y, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = isSel ? 2.5 : 1.5;
      ctx.strokeStyle = isSel ? "rgba(124,92,255,.85)" : border;
      ctx.stroke();

      if (glow !== "rgba(0,0,0,0)") {
        ctx.beginPath();
        ctx.strokeStyle = glow;
        ctx.lineWidth = 8;
        ctx.arc(n.x, n.y, 18, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Label
      ctx.fillStyle = "rgba(233,238,255,.92)";
      ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(n.id), n.x, n.y + 0.5);
    }

    // Bottom info
    ctx.fillStyle = "rgba(233,238,255,.14)";
    ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    const m = state.mode === Mode.MOVE ? "Move" : state.mode === Mode.EDGE ? "Edge R" : "Toggle P";
    ctx.fillText(`Mode: ${m}  |  Edges: ${countEdges()}  |  P: ${state.nodes.filter((x) => x.inP).length}`, 14, h - 14);
  }

  function loop() {
    draw();
    requestAnimationFrame(loop);
  }

  // UI wiring
  ui.addNodeBtn.addEventListener("click", () => addNode());
  ui.clearBtn.addEventListener("click", () => clearAll());
  ui.moveModeBtn.addEventListener("click", () => setMode(Mode.MOVE));
  ui.edgeModeBtn.addEventListener("click", () => setMode(Mode.EDGE));
  ui.predModeBtn.addEventListener("click", () => setMode(Mode.PRED));

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);

  window.addEventListener("resize", () => {
    resizeCanvas();
    requestRender();
  });

  // Seed with something small.
  function seed() {
    addNode();
    addNode();
    addNode();
    const ids = state.nodes.map((n) => n.id);
    if (ids.length >= 3) {
      toggleEdge(ids[0], ids[0]);
      toggleEdge(ids[1], ids[1]);
      toggleEdge(ids[2], ids[2]);
      toggleEdge(ids[0], ids[1]);
      toggleEdge(ids[1], ids[0]);
      state.nodes[0].inP = true;
      state.nodes[2].inP = true;
    }
    updateAll();
  }

  resizeCanvas();
  setMode(Mode.MOVE);
  seed();
  loop();
})();
