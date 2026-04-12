(() => {
  const el = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const size = el("size");
  const sizeOut = el("sizeOut");
  const matrixHost = el("matrix");
  const propsHost = el("props");
  const canvas = el("canvas");
  const statusEl = el("status");

  const clearBtn = el("clearBtn");
  const randomBtn = el("randomBtn");
  const flipBtn = el("flipBtn");
  const symBtn = el("symBtn");
  const reflBtn = el("reflBtn");
  const transCloseBtn = el("transCloseBtn");
  const equivBtn = el("equivBtn");
  const orderBtn = el("orderBtn");
  const cycleBtn = el("cycleBtn");
  const selClearBtn = el("selClearBtn");

  const state = {
    n: 6,
    R: [],
    pick: null,
    nodes: [],
    dpr: 1,
    w: 0,
    h: 0,
  };

  function makeMatrix(n, fill = false) {
    const R = new Array(n);
    for (let i = 0; i < n; i++) {
      R[i] = new Array(n);
      for (let j = 0; j < n; j++) R[i][j] = !!fill;
    }
    return R;
  }

  function resizeMatrix(R, n) {
    const old = R;
    const m = makeMatrix(n, false);
    const a = Math.min(old.length, n);
    for (let i = 0; i < a; i++) {
      const b = Math.min(old[i].length, n);
      for (let j = 0; j < b; j++) m[i][j] = !!old[i][j];
    }
    return m;
  }

  function setN(n) {
    state.n = clamp(n, 2, 12);
    size.value = String(state.n);
    sizeOut.textContent = String(state.n);
    state.R = state.R.length ? resizeMatrix(state.R, state.n) : makeMatrix(state.n, false);
    if (state.pick != null && state.pick >= state.n) state.pick = null;
    buildMatrixUI();
    updateAll();
  }

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function symmetrize() {
    const { n, R } = state;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const v = !!(R[i][j] || R[j][i]);
        R[i][j] = v;
        R[j][i] = v;
      }
    }
  }

  function addAllLoops() {
    const { n, R } = state;
    for (let i = 0; i < n; i++) R[i][i] = true;
  }

  function flipAll() {
    const { n, R } = state;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) R[i][j] = !R[i][j];
  }

  function clearAll() {
    state.R = makeMatrix(state.n, false);
  }

  function randomize(p = 0.28) {
    const { n, R } = state;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        R[i][j] = Math.random() < p;
      }
    }
  }

  function transitiveClosure() {
    const { n, R } = state;
    const reach = makeMatrix(n, false);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) reach[i][j] = !!R[i][j];
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < n; i++) {
        if (!reach[i][k]) continue;
        for (let j = 0; j < n; j++) {
          if (reach[k][j]) reach[i][j] = true;
        }
      }
    }
    state.R = reach;
  }

  function presetEquivalence() {
    const { n } = state;
    clearAll();
    const blocks = [];
    let remaining = n;
    while (remaining > 0) {
      const take = Math.max(1, Math.min(remaining, 1 + Math.floor(Math.random() * 3)));
      blocks.push(take);
      remaining -= take;
    }
    let idx = 0;
    for (const sz of blocks) {
      for (let i = idx; i < idx + sz; i++) {
        for (let j = idx; j < idx + sz; j++) state.R[i][j] = true;
      }
      idx += sz;
    }
  }

  function presetPartialOrder() {
    const { n } = state;
    clearAll();
    for (let i = 0; i < n; i++) state.R[i][i] = true;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (Math.random() < 0.28) state.R[i][j] = true;
      }
    }
    transitiveClosure();
  }

  function presetCycle() {
    const { n } = state;
    clearAll();
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      state.R[i][j] = true;
    }
  }

  function countEdges() {
    const { n, R } = state;
    let c = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (R[i][j]) c++;
    return c;
  }

  function isReflexive() {
    const { n, R } = state;
    for (let i = 0; i < n; i++) if (!R[i][i]) return false;
    return true;
  }

  function isIrreflexive() {
    const { n, R } = state;
    for (let i = 0; i < n; i++) if (R[i][i]) return false;
    return true;
  }

  function isSymmetric() {
    const { n, R } = state;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (R[i][j] !== R[j][i]) return false;
      }
    }
    return true;
  }

  function isAntisymmetric() {
    const { n, R } = state;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i !== j && R[i][j] && R[j][i]) return false;
      }
    }
    return true;
  }

  function isTransitive() {
    const { n, R } = state;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!R[i][j]) continue;
        for (let k = 0; k < n; k++) {
          if (R[j][k] && !R[i][k]) return false;
        }
      }
    }
    return true;
  }

  function isTotalOnDistinct() {
    const { n, R } = state;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!(R[i][j] || R[j][i])) return false;
      }
    }
    return true;
  }

  function updatePropsUI() {
    const refl = isReflexive();
    const irrefl = isIrreflexive();
    const sym = isSymmetric();
    const antisym = isAntisymmetric();
    const trans = isTransitive();
    const total = isTotalOnDistinct();
    const eq = refl && sym && trans;
    const po = refl && antisym && trans;
    const edges = countEdges();

    const items = [
      { name: "Edges", value: String(edges), good: null },
      { name: "Reflexive", value: refl ? "yes" : "no", good: refl },
      { name: "Irreflexive", value: irrefl ? "yes" : "no", good: irrefl },
      { name: "Symmetric", value: sym ? "yes" : "no", good: sym },
      { name: "Antisymmetric", value: antisym ? "yes" : "no", good: antisym },
      { name: "Transitive", value: trans ? "yes" : "no", good: trans },
      { name: "Total (i≠j)", value: total ? "yes" : "no", good: total },
      { name: "Equivalence relation", value: eq ? "yes" : "no", good: eq },
      { name: "Partial order", value: po ? "yes" : "no", good: po },
    ];

    propsHost.innerHTML = "";
    for (const it of items) {
      const li = document.createElement("li");
      li.className = "prop";
      const name = document.createElement("div");
      name.className = "prop__name";
      name.textContent = it.name;
      const pill = document.createElement("div");
      pill.className = "pill mono";
      if (it.good === true) pill.classList.add("pill--good");
      if (it.good === false) pill.classList.add("pill--bad");
      pill.textContent = it.value;
      li.appendChild(name);
      li.appendChild(pill);
      propsHost.appendChild(li);
    }
  }

  function buildMatrixUI() {
    const n = state.n;
    matrixHost.innerHTML = "";
    const inner = document.createElement("div");
    inner.className = "matrixInner";
    inner.style.gridTemplateColumns = `repeat(${n + 1}, 26px)`;

    const blank = document.createElement("div");
    blank.className = "mLabel";
    blank.textContent = "";
    inner.appendChild(blank);

    for (let j = 0; j < n; j++) {
      const lab = document.createElement("div");
      lab.className = "mLabel mono";
      lab.textContent = String(j);
      inner.appendChild(lab);
    }

    for (let i = 0; i < n; i++) {
      const rowLab = document.createElement("div");
      rowLab.className = "mLabel mono";
      rowLab.textContent = String(i);
      inner.appendChild(rowLab);

      for (let j = 0; j < n; j++) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "cell";
        if (i === j) b.classList.add("cell--diag");
        b.dataset.i = String(i);
        b.dataset.j = String(j);
        b.setAttribute("aria-pressed", state.R[i][j] ? "true" : "false");
        b.setAttribute("aria-label", `Toggle ${i}R${j}`);
        b.addEventListener("click", () => {
          toggleEdge(i, j);
          updateAll();
        });
        inner.appendChild(b);
      }
    }

    matrixHost.appendChild(inner);
  }

  function syncMatrixUI() {
    const cells = matrixHost.querySelectorAll(".cell");
    for (const c of cells) {
      const i = Number(c.dataset.i);
      const j = Number(c.dataset.j);
      c.setAttribute("aria-pressed", state.R[i][j] ? "true" : "false");
    }
  }

  function toggleEdge(i, j) {
    state.R[i][j] = !state.R[i][j];
  }

  function computeNodes() {
    const n = state.n;
    const pad = 56;
    const cx = state.w / 2;
    const cy = state.h / 2;
    const r = Math.max(90, Math.min(cx, cy) - pad);
    const nodes = [];
    for (let i = 0; i < n; i++) {
      const a = (-Math.PI / 2) + (i * 2 * Math.PI) / n;
      nodes.push({
        i,
        x: cx + r * Math.cos(a),
        y: cy + r * Math.sin(a),
      });
    }
    state.nodes = nodes;
  }

  function canvasToLocal(evt) {
    const rect = canvas.getBoundingClientRect();
    const x = evt.clientX - rect.left;
    const y = evt.clientY - rect.top;
    return { x, y };
  }

  function pickNode(x, y) {
    const rr = 18;
    for (const n of state.nodes) {
      const dx = x - n.x;
      const dy = y - n.y;
      if (dx * dx + dy * dy <= rr * rr) return n.i;
    }
    return null;
  }

  function drawArrow(ctx, x1, y1, x2, y2, width, color, alpha) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;

    const rNode = 18;
    const sx = x1 + ux * rNode;
    const sy = y1 + uy * rNode;
    const ex = x2 - ux * rNode;
    const ey = y2 - uy * rNode;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const ah = 8;
    const aw = 6;
    const px = -uy;
    const py = ux;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - ux * ah + px * aw, ey - uy * ah + py * aw);
    ctx.lineTo(ex - ux * ah - px * aw, ey - uy * ah - py * aw);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCurvedArrow(ctx, x1, y1, x2, y2, bend, width, color, alpha) {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const cx = mx + nx * bend;
    const cy = my + ny * bend;

    const rNode = 18;
    const t = 0.92;
    const qx = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cx + t * t * x2;
    const qy = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cy + t * t * y2;
    const tx = 2 * (1 - t) * (cx - x1) + 2 * t * (x2 - cx);
    const ty = 2 * (1 - t) * (cy - y1) + 2 * t * (y2 - cy);
    const tlen = Math.hypot(tx, ty) || 1;
    const ux = tx / tlen;
    const uy = ty / tlen;

    const ex = x2 - ux * rNode;
    const ey = y2 - uy * rNode;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();

    const ah = 8;
    const aw = 6;
    const px = -uy;
    const py = ux;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - ux * ah + px * aw, ey - uy * ah + py * aw);
    ctx.lineTo(ex - ux * ah - px * aw, ey - uy * ah - py * aw);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawLoop(ctx, x, y, width, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x + 14, y - 14, 10, 0.2, 2.6);
    ctx.stroke();

    const ex = x + 14 + 10 * Math.cos(2.6);
    const ey = y - 14 + 10 * Math.sin(2.6);
    const tx = -Math.sin(2.6);
    const ty = Math.cos(2.6);
    const tlen = Math.hypot(tx, ty) || 1;
    const ux = tx / tlen;
    const uy = ty / tlen;
    const ah = 7;
    const aw = 5;
    const px = -uy;
    const py = ux;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - ux * ah + px * aw, ey - uy * ah + py * aw);
    ctx.lineTo(ex - ux * ah - px * aw, ey - uy * ah - py * aw);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function draw() {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { n, R } = state;

    ctx.clearRect(0, 0, state.w, state.h);

    const faint = "rgba(255,255,255,0.18)";
    const strong = "rgba(126,231,135,0.78)";
    const alt = "rgba(100,170,255,0.62)";
    const warn = "rgba(255,204,102,0.75)";

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!R[i][j]) continue;
        const a = state.nodes[i];
        const b = state.nodes[j];
        if (!a || !b) continue;

        if (i === j) {
          const c = state.pick === i ? warn : strong;
          drawLoop(ctx, a.x, a.y, 2, c, 0.9);
          continue;
        }

        const both = R[j][i];
        const picked = state.pick === i || state.pick === j;
        const color = picked ? warn : both ? alt : strong;
        const alpha = picked ? 0.95 : 0.72;

        if (both && i < j) {
          drawCurvedArrow(ctx, a.x, a.y, b.x, b.y, 18, 2, alt, 0.62);
          drawCurvedArrow(ctx, b.x, b.y, a.x, a.y, -18, 2, alt, 0.62);
        } else if (!both) {
          drawArrow(ctx, a.x, a.y, b.x, b.y, 2, color, alpha);
        }
      }
    }

    for (const node of state.nodes) {
      const isPick = state.pick === node.i;
      ctx.save();
      ctx.fillStyle = isPick ? "rgba(255,204,102,0.18)" : "rgba(255,255,255,0.06)";
      ctx.strokeStyle = isPick ? "rgba(255,204,102,0.75)" : faint;
      ctx.lineWidth = isPick ? 2 : 1;
      ctx.beginPath();
      ctx.arc(node.x, node.y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.font = `12px ${getComputedStyle(document.documentElement).getPropertyValue("--mono")}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(node.i), node.x, node.y + 0.5);
      ctx.restore();
    }
  }

  function updateAll() {
    syncMatrixUI();
    updatePropsUI();
    computeNodes();
    draw();
    if (state.pick == null) setStatus("Click a node to pick a source.");
    else setStatus(`Source is ${state.pick}. Click a node to toggle an edge.`);
  }

  function setCanvasSize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    state.dpr = dpr;
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;

    const ctx = canvas.getContext("2d");
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.w = rect.width;
    state.h = rect.height;
    computeNodes();
    draw();
  }

  function wireEvents() {
    size.addEventListener("input", () => setN(Number(size.value)));

    clearBtn.addEventListener("click", () => {
      clearAll();
      updateAll();
    });
    randomBtn.addEventListener("click", () => {
      randomize();
      updateAll();
    });
    flipBtn.addEventListener("click", () => {
      flipAll();
      updateAll();
    });
    symBtn.addEventListener("click", () => {
      symmetrize();
      updateAll();
    });
    reflBtn.addEventListener("click", () => {
      addAllLoops();
      updateAll();
    });
    transCloseBtn.addEventListener("click", () => {
      transitiveClosure();
      updateAll();
    });
    equivBtn.addEventListener("click", () => {
      presetEquivalence();
      updateAll();
    });
    orderBtn.addEventListener("click", () => {
      presetPartialOrder();
      updateAll();
    });
    cycleBtn.addEventListener("click", () => {
      presetCycle();
      updateAll();
    });
    selClearBtn.addEventListener("click", () => {
      state.pick = null;
      updateAll();
    });

    canvas.addEventListener("pointerdown", (evt) => {
      const { x, y } = canvasToLocal(evt);
      const hit = pickNode(x, y);
      if (hit == null) return;
      if (state.pick == null) {
        state.pick = hit;
        updateAll();
        return;
      }
      toggleEdge(state.pick, hit);
      updateAll();
    });

    window.addEventListener("resize", () => setCanvasSize());
    const ro = new ResizeObserver(() => setCanvasSize());
    ro.observe(canvas);
  }

  function init() {
    state.R = makeMatrix(state.n, false);
    buildMatrixUI();
    updatePropsUI();
    wireEvents();
    setCanvasSize();
    updateAll();
  }

  init();
})();
