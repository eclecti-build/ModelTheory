(() => {
  "use strict";

  const MAX_N = 12;
  const MIN_N = 2;
  const DEFAULT_N = 7;
  const STORAGE_KEY = "vem-4z2.relation-tank.v1";

  /** @type {HTMLCanvasElement} */
  const canvas = document.getElementById("c");
  /** @type {HTMLFormElement} */
  const axiomsForm = document.getElementById("axioms");
  const metaEl = document.getElementById("meta");
  const kindEl = document.getElementById("kind");
  const hintEl = document.getElementById("hint");

  const btnAdd = document.getElementById("add");
  const btnRemove = document.getElementById("remove");
  const btnShuffle = document.getElementById("shuffle");
  const btnClear = document.getElementById("clear");
  const btnStep = document.getElementById("step");

  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const state = loadState() ?? makeDefaultState();

  let cssW = 0;
  let cssH = 0;
  let dpr = 1;

  let pointerDown = false;
  let draggingIdx = -1;
  let dragOffset = { x: 0, y: 0 };
  let selectedIdx = -1;
  let lastActionMs = performance.now();
  let animT = 0;

  const ro = new ResizeObserver(() => {
    resizeCanvas();
    clampAll();
    lastActionMs = performance.now();
  });
  ro.observe(canvas);

  wireUI();
  resizeCanvas();
  clampAll();
  renderMeta();
  updateKind();
  requestAnimationFrame(tick);

  function wireUI() {
    for (const el of axiomsForm.elements) {
      if (el instanceof HTMLInputElement && el.type === "checkbox") {
        el.checked = !!state.axioms[el.name];
        el.addEventListener("change", () => {
          state.axioms[el.name] = el.checked;
          lastActionMs = performance.now();
          updateKind();
          renderMeta();
          saveStateDebounced();
        });
      }
    }

    btnAdd.addEventListener("click", () => {
      if (state.n >= MAX_N) return;
      addNode();
      selectedIdx = -1;
      lastActionMs = performance.now();
      updateKind();
      renderMeta();
      saveStateDebounced();
    });

    btnRemove.addEventListener("click", () => {
      if (state.n <= MIN_N) return;
      removeNode();
      selectedIdx = Math.min(selectedIdx, state.n - 1);
      lastActionMs = performance.now();
      updateKind();
      renderMeta();
      saveStateDebounced();
    });

    btnShuffle.addEventListener("click", () => {
      randomizeEdges();
      lastActionMs = performance.now();
      renderMeta();
      saveStateDebounced();
    });

    btnClear.addEventListener("click", () => {
      clearEdges();
      lastActionMs = performance.now();
      renderMeta();
      saveStateDebounced();
    });

    btnStep.addEventListener("click", () => {
      const before = snapshotBoolEdges();
      nudgeOnce();
      const after = snapshotBoolEdges();
      const changes = diffCount(before, after);
      state.lastNudge = { at: Date.now(), changes };
      lastActionMs = performance.now();
      renderMeta();
      saveStateDebounced();
    });

    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      pointerDown = true;
      const p = clientToWorld(e.clientX, e.clientY);
      const hit = hitNode(p.x, p.y);
      if (hit !== -1) {
        const n = state.nodes[hit];
        draggingIdx = hit;
        dragOffset.x = n.x - p.x;
        dragOffset.y = n.y - p.y;
      } else {
        draggingIdx = -1;
      }
      lastActionMs = performance.now();
      updateHint();
    });

    canvas.addEventListener("pointermove", (e) => {
      const p = clientToWorld(e.clientX, e.clientY);
      if (pointerDown && draggingIdx !== -1) {
        const n = state.nodes[draggingIdx];
        n.x = p.x + dragOffset.x;
        n.y = p.y + dragOffset.y;
        clampNode(n);
        lastActionMs = performance.now();
        updateHint();
        renderMeta();
        saveStateDebounced();
      } else {
        const hit = hitNode(p.x, p.y);
        canvas.style.cursor = hit === -1 ? "default" : "grab";
      }
    });

    canvas.addEventListener("pointerup", (e) => {
      pointerDown = false;
      if (draggingIdx !== -1) {
        draggingIdx = -1;
        lastActionMs = performance.now();
        updateHint();
        return;
      }
      const p = clientToWorld(e.clientX, e.clientY);
      const hit = hitNode(p.x, p.y);
      if (hit !== -1) {
        clickNode(hit);
      } else {
        selectedIdx = -1;
        lastActionMs = performance.now();
        updateHint();
      }
      saveStateDebounced();
    });

    canvas.addEventListener("pointercancel", () => {
      pointerDown = false;
      draggingIdx = -1;
      updateHint();
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        selectedIdx = -1;
        lastActionMs = performance.now();
        updateHint();
      }
      if (e.key === " " || e.key === "Enter") {
        const active = document.activeElement;
        if (active && active.tagName === "BUTTON") return;
      }
    });

    updateHint();
  }

  function updateHint() {
    const idle = performance.now() - lastActionMs > 12000;
    const base =
      "Drag dots. Click a dot to pick it. Then click another dot to toggle an arrow.";
    const pick =
      selectedIdx === -1
        ? base
        : `Picked dot ${labelOf(selectedIdx)}. Click another dot to toggle ${labelOf(
            selectedIdx
          )} → ?`;
    hintEl.textContent = idle ? pick : pick;
  }

  function clickNode(i) {
    if (selectedIdx === -1) {
      selectedIdx = i;
      lastActionMs = performance.now();
      updateHint();
      return;
    }
    if (selectedIdx === i) {
      selectedIdx = -1;
      lastActionMs = performance.now();
      updateHint();
      return;
    }
    toggleEdge(selectedIdx, i);
    selectedIdx = i;
    lastActionMs = performance.now();
    renderMeta();
    updateHint();
  }

  function toggleEdge(i, j) {
    const v = state.a[i][j];
    state.a[i][j] = v > 0.5 ? 0.1 : 0.9;
  }

  function resizeCanvas() {
    const r = canvas.getBoundingClientRect();
    cssW = Math.max(1, r.width);
    cssH = Math.max(1, r.height);
    dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function clientToWorld(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const x = (clientX - r.left) / Math.max(1, r.width);
    const y = (clientY - r.top) / Math.max(1, r.height);
    return { x, y };
  }

  function hitNode(nx, ny) {
    const px = nx * cssW;
    const py = ny * cssH;
    const radius = nodeRadiusPx();
    for (let i = state.n - 1; i >= 0; i--) {
      const n = state.nodes[i];
      const dx = n.x * cssW - px;
      const dy = n.y * cssH - py;
      if (dx * dx + dy * dy <= radius * radius) return i;
    }
    return -1;
  }

  function nodeRadiusPx() {
    const base = Math.min(cssW, cssH);
    return Math.max(10, Math.min(18, base * 0.022));
  }

  function clampNode(n) {
    const pad = 0.06;
    n.x = Math.min(1 - pad, Math.max(pad, n.x));
    n.y = Math.min(1 - pad, Math.max(pad, n.y));
  }

  function clampAll() {
    for (const n of state.nodes) clampNode(n);
  }

  function makeDefaultState() {
    const n = DEFAULT_N;
    const nodes = [];
    for (let i = 0; i < n; i++) {
      const a = (i / Math.max(1, n)) * Math.PI * 2;
      nodes.push({
        x: 0.5 + 0.28 * Math.cos(a) + (Math.random() - 0.5) * 0.04,
        y: 0.52 + 0.22 * Math.sin(a) + (Math.random() - 0.5) * 0.04,
      });
    }
    const a = makeMatrix(n, 0.08);
    for (let i = 0; i < n; i++) a[i][i] = 0.9;
    return {
      n,
      nodes,
      a,
      axioms: {
        reflexive: true,
        symmetric: false,
        transitive: false,
        antisymmetric: false,
        total: false,
      },
      lastNudge: null,
      seed: Math.floor(Math.random() * 1e9),
    };
  }

  function makeMatrix(n, density = 0.2) {
    const m = [];
    for (let i = 0; i < n; i++) {
      const row = new Array(n);
      for (let j = 0; j < n; j++) {
        if (i === j) row[j] = 0.2;
        else row[j] = Math.random() < density ? 0.85 : 0.08;
      }
      m.push(row);
    }
    return m;
  }

  function addNode() {
    const n0 = state.n;
    const n1 = n0 + 1;
    state.n = n1;
    state.nodes.push({
      x: 0.5 + (Math.random() - 0.5) * 0.22,
      y: 0.5 + (Math.random() - 0.5) * 0.22,
    });
    const newA = [];
    for (let i = 0; i < n1; i++) {
      const row = new Array(n1).fill(0.08);
      newA.push(row);
    }
    for (let i = 0; i < n0; i++) {
      for (let j = 0; j < n0; j++) newA[i][j] = state.a[i][j];
    }
    newA[n1 - 1][n1 - 1] = 0.9;
    state.a = newA;
  }

  function removeNode() {
    const n0 = state.n;
    const n1 = n0 - 1;
    state.n = n1;
    state.nodes.pop();
    const newA = [];
    for (let i = 0; i < n1; i++) {
      newA.push(state.a[i].slice(0, n1));
    }
    state.a = newA;
  }

  function randomizeEdges() {
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        if (i === j) {
          state.a[i][j] = state.axioms.reflexive ? 0.9 : 0.2;
          continue;
        }
        state.a[i][j] = Math.random() < 0.22 ? 0.88 : 0.06;
      }
    }
    if (state.axioms.total) applyTotalDirection(0.45);
  }

  function clearEdges() {
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) state.a[i][j] = i === j ? 0.2 : 0.06;
    }
    if (state.axioms.reflexive) {
      for (let i = 0; i < state.n; i++) state.a[i][i] = 0.9;
    }
  }

  function tick(ts) {
    animT = ts * 0.001;
    draw();
    requestAnimationFrame(tick);
  }

  function draw() {
    const w = cssW;
    const h = cssH;
    const bg0 = "#0b1020";
    ctx.fillStyle = bg0;
    ctx.fillRect(0, 0, w, h);

    drawGrid(w, h);
    drawEdges(w, h);
    drawNodes(w, h);
  }

  function drawGrid(w, h) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(255,255,255,0.06)");
    g.addColorStop(1, "rgba(255,255,255,0.03)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = "rgba(121,208,255,0.18)";
    ctx.lineWidth = 1;
    const step = Math.max(28, Math.min(52, Math.min(w, h) / 12));
    for (let x = step; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEdges(w, h) {
    const r = nodeRadiusPx();
    const n = state.n;
    const pulse = 0.5 + 0.5 * Math.sin(animT * 0.9);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const v = state.a[i][j];
        if (i === j) continue;
        if (v <= 0.5) continue;
        const a = state.nodes[i];
        const b = state.nodes[j];
        const ax = a.x * w;
        const ay = a.y * h;
        const bx = b.x * w;
        const by = b.y * h;
        const dx = bx - ax;
        const dy = by - ay;
        const dist = Math.hypot(dx, dy);
        if (dist < 1) continue;
        const ux = dx / dist;
        const uy = dy / dist;
        const sx = ax + ux * (r + 2);
        const sy = ay + uy * (r + 2);
        const ex = bx - ux * (r + 4);
        const ey = by - uy * (r + 4);

        const alpha = Math.max(0.22, Math.min(0.82, 0.18 + v * 0.75));
        const warm = selectedIdx === i || selectedIdx === j;
        ctx.strokeStyle = warm
          ? `rgba(121,208,255,${alpha})`
          : `rgba(255,255,255,${alpha * 0.7})`;
        ctx.lineWidth = warm ? 2 : 1.6;

        const bend = (i + j) % 2 === 0 ? 1 : -1;
        const k = Math.min(80, Math.max(18, dist * 0.12));
        const cx = (sx + ex) * 0.5 + (-uy * k) * bend;
        const cy = (sy + ey) * 0.5 + (ux * k) * bend;

        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(cx, cy, ex, ey);
        ctx.stroke();

        drawArrowHead(ex, ey, ux, uy, warm ? 8.8 : 8.2, warm ? 6.2 : 5.8, pulse);
      }
    }
  }

  function drawArrowHead(x, y, ux, uy, len, width, pulse) {
    const px = -uy;
    const py = ux;
    const tipx = x;
    const tipy = y;
    const backx = x - ux * len;
    const backy = y - uy * len;
    const leftx = backx + px * width;
    const lefty = backy + py * width;
    const rightx = backx - px * width;
    const righty = backy - py * width;
    ctx.fillStyle = `rgba(121,208,255,${0.22 + 0.26 * pulse})`;
    ctx.beginPath();
    ctx.moveTo(tipx, tipy);
    ctx.lineTo(leftx, lefty);
    ctx.lineTo(rightx, righty);
    ctx.closePath();
    ctx.fill();
  }

  function drawNodes(w, h) {
    const r = nodeRadiusPx();
    const n = state.n;
    for (let i = 0; i < n; i++) {
      const p = state.nodes[i];
      const x = p.x * w;
      const y = p.y * h;
      const isSel = i === selectedIdx;
      const isDrag = i === draggingIdx;
      const glow = isSel ? 1 : isDrag ? 0.75 : 0.2;

      ctx.save();
      ctx.shadowColor = `rgba(121,208,255,${0.22 + glow * 0.38})`;
      ctx.shadowBlur = 18 + glow * 22;
      ctx.fillStyle = isSel ? "rgba(121,208,255,0.92)" : "rgba(255,255,255,0.86)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = isSel
        ? "rgba(255,255,255,0.92)"
        : "rgba(255,255,255,0.35)";
      ctx.lineWidth = isSel ? 2.2 : 1.2;
      ctx.beginPath();
      ctx.arc(x, y, r + 0.3, 0, Math.PI * 2);
      ctx.stroke();

      const label = labelOf(i);
      ctx.fillStyle = "rgba(0,0,0,0.66)";
      ctx.font = `700 ${Math.max(12, Math.min(14, r))}px ui-sans-serif, system-ui`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, x + 0.5, y + 0.5);
    }
  }

  function labelOf(i) {
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    if (i < letters.length) return letters[i];
    return String(i + 1);
  }

  function snapshotBoolEdges() {
    const n = state.n;
    const out = [];
    for (let i = 0; i < n; i++) {
      const row = new Array(n);
      for (let j = 0; j < n; j++) row[j] = state.a[i][j] > 0.5;
      out.push(row);
    }
    return out;
  }

  function diffCount(a0, a1) {
    let c = 0;
    for (let i = 0; i < a0.length; i++) {
      for (let j = 0; j < a0.length; j++) if (a0[i][j] !== a1[i][j]) c++;
    }
    return c;
  }

  function nudgeOnce() {
    const { reflexive, symmetric, transitive, antisymmetric, total } = state.axioms;
    const n = state.n;
    const a = state.a;

    if (reflexive) {
      for (let i = 0; i < n; i++) a[i][i] = lerp(a[i][i], 1, 0.8);
    }

    if (total) {
      applyTotalDirection(0.6);
    }

    if (symmetric) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const m = 0.5 * (a[i][j] + a[j][i]);
          a[i][j] = lerp(a[i][j], m, 0.85);
          a[j][i] = lerp(a[j][i], m, 0.85);
        }
      }
    }

    if (antisymmetric) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const x = a[i][j];
          const y = a[j][i];
          if (x > 0.55 && y > 0.55) {
            if (x >= y) {
              a[j][i] = lerp(y, 0.05, 0.85);
            } else {
              a[i][j] = lerp(x, 0.05, 0.85);
            }
          }
        }
      }
    }

    if (transitive && n <= MAX_N) {
      // Fuzzy closure: a[i][j] >= max_k a[i][k]*a[k][j]
      const next = [];
      for (let i = 0; i < n; i++) next.push(a[i].slice());
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          let best = next[i][j];
          for (let k = 0; k < n; k++) {
            if (k === i || k === j) continue;
            const v = a[i][k] * a[k][j];
            if (v > best) best = v;
          }
          next[i][j] = best;
        }
      }
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) a[i][j] = lerp(a[i][j], next[i][j], 0.65);
      }
    }

    if (!reflexive) {
      // Gently relax diagonal.
      for (let i = 0; i < n; i++) a[i][i] = lerp(a[i][i], 0.2, 0.25);
    }
  }

  function applyTotalDirection(strength) {
    const n = state.n;
    const a = state.a;
    const xs = state.nodes.map((p, idx) => ({ idx, x: p.x, y: p.y }));
    xs.sort((p, q) => (p.x === q.x ? p.y - q.y : p.x - q.x));
    const rank = new Array(n);
    for (let r = 0; r < xs.length; r++) rank[xs[r].idx] = r;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const ri = rank[i];
        const rj = rank[j];
        if (ri === rj) continue;
        const left = ri < rj ? i : j;
        const right = ri < rj ? j : i;
        a[left][right] = Math.max(a[left][right], 0.75);
        a[right][left] = lerp(a[right][left], 0.08, strength);
      }
    }
  }

  function updateKind() {
    const ax = state.axioms;
    let tag = "Just a relation.";
    if (ax.reflexive && ax.symmetric && ax.transitive) {
      tag = "Looks like an equivalence relation.";
    } else if (ax.reflexive && ax.transitive && ax.antisymmetric && ax.total) {
      tag = "Looks like a total order.";
    } else if (ax.reflexive && ax.transitive && ax.antisymmetric) {
      tag = "Looks like a partial order.";
    } else if (ax.symmetric && !ax.reflexive && !ax.transitive) {
      tag = "Looks like a symmetric relation.";
    } else if (ax.total && !ax.antisymmetric) {
      tag = "Everything is comparable, but ties can happen.";
    }
    kindEl.textContent = tag;
  }

  function renderMeta() {
    const n = state.n;
    const density = edgeDensity();
    const dText = `${Math.round(density * 100)}% arrows`;
    const sel =
      selectedIdx === -1 ? "No dot picked." : `Picked: ${labelOf(selectedIdx)}.`;
    const last =
      state.lastNudge && typeof state.lastNudge.changes === "number"
        ? `Last nudge changed ${state.lastNudge.changes} entries.`
        : "Press “Nudge toward axioms” to edit the relation.";

    metaEl.textContent = `${n} dots. ${dText}. ${sel} ${last}`;
  }

  function edgeDensity() {
    const n = state.n;
    let on = 0;
    let tot = 0;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        tot++;
        if (state.a[i][j] > 0.5) on++;
      }
    }
    return tot === 0 ? 0 : on / tot;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // Storage
  let saveTimer = 0;
  function saveStateDebounced() {
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveTimer = 0;
      try {
        const payload = {
          n: state.n,
          nodes: state.nodes,
          a: state.a,
          axioms: state.axioms,
          lastNudge: state.lastNudge,
          seed: state.seed,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // ignore
      }
    }, 120);
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const v = JSON.parse(raw);
      if (!v || typeof v !== "object") return null;
      if (typeof v.n !== "number" || !Array.isArray(v.nodes) || !Array.isArray(v.a))
        return null;
      const n = Math.max(MIN_N, Math.min(MAX_N, Math.floor(v.n)));
      const nodes = v.nodes.slice(0, n).map((p) => ({
        x: typeof p.x === "number" ? p.x : 0.5,
        y: typeof p.y === "number" ? p.y : 0.5,
      }));
      while (nodes.length < n) nodes.push({ x: 0.5, y: 0.5 });
      const a = [];
      for (let i = 0; i < n; i++) {
        const row = new Array(n).fill(0.08);
        const src = Array.isArray(v.a[i]) ? v.a[i] : [];
        for (let j = 0; j < n; j++) {
          const x = src[j];
          row[j] = typeof x === "number" ? clamp01(x) : 0.08;
        }
        a.push(row);
      }
      const axioms = {
        reflexive: !!v.axioms?.reflexive,
        symmetric: !!v.axioms?.symmetric,
        transitive: !!v.axioms?.transitive,
        antisymmetric: !!v.axioms?.antisymmetric,
        total: !!v.axioms?.total,
      };
      return {
        n,
        nodes,
        a,
        axioms,
        lastNudge: v.lastNudge ?? null,
        seed: typeof v.seed === "number" ? v.seed : Math.floor(Math.random() * 1e9),
      };
    } catch {
      return null;
    }
  }

  function clamp01(x) {
    return Math.min(1, Math.max(0, x));
  }
})();

