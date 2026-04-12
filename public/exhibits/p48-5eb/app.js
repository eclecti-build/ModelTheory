(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);

  const els = {
    size: $("#size"),
    sizeOut: $("#sizeOut"),
    density: $("#density"),
    densityOut: $("#densityOut"),
    randomize: $("#randomize"),
    clear: $("#clear"),
    mirror: $("#mirror"),
    closure: $("#closure"),
    matrix: $("#matrix"),
    graph: $("#graph"),
    toast: $("#toast"),
    edgeCount: $("#edgeCount"),
    sccCount: $("#sccCount"),
    props: {
      reflexive: $("#p_reflexive"),
      irreflexive: $("#p_irreflexive"),
      symmetric: $("#p_symmetric"),
      antisymmetric: $("#p_antisymmetric"),
      transitive: $("#p_transitive"),
      total: $("#p_total"),
      equivalence: $("#p_equivalence"),
      partialorder: $("#p_partialorder"),
    },
  };

  const STORE_KEY = "p48-5eb.relationGarden.v1";

  /** @type {{ n: number, adj: boolean[][], pos: {x:number,y:number}[] }} */
  let state = makeState(6);
  let fromNode = null;

  const drag = {
    active: false,
    idx: -1,
    dx: 0,
    dy: 0,
    pointerId: null,
  };

  const ctx = els.graph.getContext("2d", { alpha: false });

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function round2(x) {
    return Math.round(x * 100) / 100;
  }

  function toast(msg) {
    if (!msg) return;
    els.toast.textContent = msg;
    els.toast.classList.add("show");
    window.clearTimeout(toast._t);
    toast._t = window.setTimeout(() => els.toast.classList.remove("show"), 1400);
  }

  function makeState(n) {
    const adj = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    const pos = seededCircleLayout(n);
    return { n, adj, pos };
  }

  function seededCircleLayout(n) {
    const w = els.graph.clientWidth || 640;
    const h = els.graph.clientHeight || 420;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.34;
    const jitter = Math.min(w, h) * 0.03;
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2 - Math.PI / 2;
      const jx = fract(Math.sin((i + 1) * 12.9898) * 43758.5453);
      const jy = fract(Math.sin((i + 1) * 78.233) * 12345.6789);
      out.push({
        x: cx + Math.cos(t) * r + (jx - 0.5) * jitter * 2,
        y: cy + Math.sin(t) * r + (jy - 0.5) * jitter * 2,
      });
    }
    return out;
  }

  function fract(x) {
    return x - Math.floor(x);
  }

  function save() {
    const payload = {
      n: state.n,
      adj: state.adj.map((row) => row.map((v) => (v ? 1 : 0)).join("")).join("|"),
      pos: state.pos.map((p) => [round2(p.x), round2(p.y)]),
    };
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.n !== "number" || typeof parsed.adj !== "string") return false;

      const n = clamp(Math.floor(parsed.n), 2, 10);
      const rows = parsed.adj.split("|");
      if (rows.length !== n) return false;
      const adj = rows.map((r) => {
        if (typeof r !== "string" || r.length !== n) throw new Error("bad");
        return Array.from(r, (ch) => ch === "1");
      });

      const posRaw = Array.isArray(parsed.pos) ? parsed.pos : [];
      const pos = Array.from({ length: n }, (_, i) => {
        const p = posRaw[i];
        if (Array.isArray(p) && typeof p[0] === "number" && typeof p[1] === "number") {
          return { x: p[0], y: p[1] };
        }
        return null;
      });

      state = { n, adj, pos: pos.every(Boolean) ? pos : seededCircleLayout(n) };
      return true;
    } catch {
      return false;
    }
  }

  function setN(n) {
    n = clamp(Math.floor(n), 2, 10);
    const next = makeState(n);
    const min = Math.min(n, state.n);

    for (let i = 0; i < min; i++) {
      for (let j = 0; j < min; j++) next.adj[i][j] = state.adj[i][j];
      next.pos[i] = state.pos[i] || next.pos[i];
    }

    state = next;
    fromNode = null;
    renderAll();
    save();
  }

  function setEdge(i, j, v) {
    if (i < 0 || j < 0 || i >= state.n || j >= state.n) return;
    state.adj[i][j] = !!v;
  }

  function toggleEdge(i, j) {
    setEdge(i, j, !state.adj[i][j]);
  }

  function randomize(densityPct) {
    const p = clamp(densityPct, 0, 100) / 100;
    let count = 0;
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        const on = Math.random() < p;
        state.adj[i][j] = on;
        if (on) count++;
      }
    }
    fromNode = null;
    toast(`Randomized, ${count} edges`);
    renderAll();
    save();
  }

  function clearAll() {
    for (let i = 0; i < state.n; i++) for (let j = 0; j < state.n; j++) state.adj[i][j] = false;
    fromNode = null;
    toast("Cleared");
    renderAll();
    save();
  }

  function mirrorSymmetric() {
    let added = 0;
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        if (state.adj[i][j] && !state.adj[j][i]) {
          state.adj[j][i] = true;
          added++;
        }
      }
    }
    toast(added ? `Mirrored, added ${added}` : "Already symmetric");
    renderAll();
    save();
  }

  function transitiveAdd() {
    const n = state.n;
    const reach = state.adj.map((row) => row.slice());

    for (let k = 0; k < n; k++) {
      for (let i = 0; i < n; i++) {
        if (!reach[i][k]) continue;
        for (let j = 0; j < n; j++) {
          if (reach[k][j]) reach[i][j] = true;
        }
      }
    }

    let added = 0;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (reach[i][j] && !state.adj[i][j]) {
          state.adj[i][j] = true;
          added++;
        }
      }
    }

    toast(added ? `Transitive add, +${added}` : "No implied edges");
    renderAll();
    save();
  }

  function edgeCount() {
    let c = 0;
    for (let i = 0; i < state.n; i++) for (let j = 0; j < state.n; j++) if (state.adj[i][j]) c++;
    return c;
  }

  function propsOf() {
    const n = state.n;
    const A = state.adj;

    let reflexive = true;
    let irreflexive = true;
    for (let i = 0; i < n; i++) {
      reflexive = reflexive && A[i][i];
      irreflexive = irreflexive && !A[i][i];
    }

    let symmetric = true;
    let antisymmetric = true;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (A[i][j] !== A[j][i]) symmetric = false;
        if (i !== j && A[i][j] && A[j][i]) antisymmetric = false;
      }
    }

    let transitive = true;
    outer: for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!A[i][j]) continue;
        for (let k = 0; k < n; k++) {
          if (A[j][k] && !A[i][k]) {
            transitive = false;
            break outer;
          }
        }
      }
    }

    let total = true;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!A[i][j] && !A[j][i]) total = false;
      }
    }

    const equivalence = reflexive && symmetric && transitive;
    const partialorder = reflexive && antisymmetric && transitive;

    return {
      reflexive,
      irreflexive,
      symmetric,
      antisymmetric,
      transitive,
      total,
      equivalence,
      partialorder,
    };
  }

  function setPropUI(el, on) {
    if (!el) return;
    el.classList.toggle("on", !!on);
  }

  function computeSccCount() {
    const n = state.n;
    const A = state.adj;

    const order = [];
    const seen = Array.from({ length: n }, () => false);

    function dfs1(v) {
      seen[v] = true;
      for (let w = 0; w < n; w++) if (A[v][w] && !seen[w]) dfs1(w);
      order.push(v);
    }

    for (let v = 0; v < n; v++) if (!seen[v]) dfs1(v);

    const rev = Array.from({ length: n }, () => []);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (A[i][j]) rev[j].push(i);

    const comp = Array.from({ length: n }, () => -1);
    let cid = 0;

    function dfs2(v) {
      comp[v] = cid;
      for (const w of rev[v]) if (comp[w] === -1) dfs2(w);
    }

    for (let idx = order.length - 1; idx >= 0; idx--) {
      const v = order[idx];
      if (comp[v] !== -1) continue;
      dfs2(v);
      cid++;
    }

    return cid;
  }

  function renderMatrix() {
    const n = state.n;
    els.matrix.innerHTML = "";

    const grid = document.createElement("div");
    grid.className = "matrixGrid";
    grid.style.gridTemplateColumns = `34px repeat(${n}, 34px)`;
    grid.style.gridTemplateRows = `34px repeat(${n}, 34px)`;
    grid.setAttribute("role", "grid");

    const head = (txt) => {
      const d = document.createElement("div");
      d.className = "mHead";
      d.textContent = txt;
      return d;
    };

    grid.appendChild(head(""));
    for (let j = 0; j < n; j++) grid.appendChild(head(String(j + 1)));

    for (let i = 0; i < n; i++) {
      grid.appendChild(head(String(i + 1)));
      for (let j = 0; j < n; j++) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "mCell" + (state.adj[i][j] ? " on" : "");
        b.dataset.i = String(i);
        b.dataset.j = String(j);
        b.setAttribute("role", "gridcell");
        b.setAttribute("aria-label", `Toggle edge ${i + 1} to ${j + 1}`);
        b.textContent = state.adj[i][j] ? "●" : "";
        b.addEventListener("click", () => {
          toggleEdge(i, j);
          renderAll();
          save();
        });
        grid.appendChild(b);
      }
    }

    els.matrix.appendChild(grid);
  }

  function resizeCanvas() {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const w = Math.max(320, els.graph.clientWidth);
    const h = Math.max(320, els.graph.clientHeight);
    els.graph.width = Math.floor(w * dpr);
    els.graph.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function draw() {
    const w = els.graph.clientWidth;
    const h = els.graph.clientHeight;

    // background
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "#0b1020");
    g.addColorStop(1, "#0a142b");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // soft vignette
    const vg = ctx.createRadialGradient(w * 0.4, h * 0.35, 30, w * 0.4, h * 0.35, Math.max(w, h) * 0.75);
    vg.addColorStop(0, "rgba(160,255,200,0.08)");
    vg.addColorStop(0.5, "rgba(120,170,255,0.06)");
    vg.addColorStop(1, "rgba(0,0,0,0.25)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    const n = state.n;

    // edges
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!state.adj[i][j]) continue;
        drawEdge(i, j);
      }
    }

    // nodes
    for (let i = 0; i < n; i++) drawNode(i);

    // selection hint
    if (fromNode !== null) {
      const p = state.pos[fromNode];
      ctx.strokeStyle = "rgba(160,255,200,0.8)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, nodeRadius() + 6, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function nodeRadius() {
    const w = els.graph.clientWidth;
    const h = els.graph.clientHeight;
    return clamp(Math.min(w, h) * 0.045, 16, 26);
  }

  function drawNode(i) {
    const p = state.pos[i];
    const r = nodeRadius();
    const label = String(i + 1);

    const glow = ctx.createRadialGradient(p.x - r * 0.25, p.y - r * 0.25, 2, p.x, p.y, r * 2.2);
    glow.addColorStop(0, "rgba(160,255,200,0.22)");
    glow.addColorStop(0.45, "rgba(120,170,255,0.16)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 2.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.10)";
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(234,240,255,0.95)";
    ctx.font = `700 ${Math.round(r * 0.9)}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, p.x, p.y + 0.5);
  }

  function drawEdge(i, j) {
    const a = state.pos[i];
    const b = state.pos[j];
    const r = nodeRadius();

    if (i === j) {
      const loopR = r * 0.9;
      ctx.strokeStyle = "rgba(160,255,200,0.7)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(a.x + r * 0.9, a.y - r * 0.9, loopR, 0.1, Math.PI * 1.6);
      ctx.stroke();
      return;
    }

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const sx = a.x + ux * (r + 2);
    const sy = a.y + uy * (r + 2);
    const ex = b.x - ux * (r + 8);
    const ey = b.y - uy * (r + 8);

    const hasReverse = state.adj[j][i];
    const perpX = -uy;
    const perpY = ux;
    const bend = hasReverse ? 18 : 8;
    const sign = hasReverse ? (i < j ? 1 : -1) : 1;
    const cx = (sx + ex) / 2 + perpX * bend * sign;
    const cy = (sy + ey) / 2 + perpY * bend * sign;

    ctx.strokeStyle = "rgba(120,170,255,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();

    drawArrowHead(ex, ey, cx, cy);
  }

  function drawArrowHead(x, y, cx, cy) {
    const dx = x - cx;
    const dy = y - cy;
    const ang = Math.atan2(dy, dx);
    const size = 8;
    ctx.fillStyle = "rgba(120,170,255,0.75)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - Math.cos(ang - 0.5) * size, y - Math.sin(ang - 0.5) * size);
    ctx.lineTo(x - Math.cos(ang + 0.5) * size, y - Math.sin(ang + 0.5) * size);
    ctx.closePath();
    ctx.fill();
  }

  function hitNode(px, py) {
    const r = nodeRadius() + 6;
    for (let i = state.n - 1; i >= 0; i--) {
      const p = state.pos[i];
      if (Math.hypot(p.x - px, p.y - py) <= r) return i;
    }
    return -1;
  }

  function pointerPos(ev) {
    const rect = els.graph.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  function renderMeta() {
    const p = propsOf();
    setPropUI(els.props.reflexive, p.reflexive);
    setPropUI(els.props.irreflexive, p.irreflexive);
    setPropUI(els.props.symmetric, p.symmetric);
    setPropUI(els.props.antisymmetric, p.antisymmetric);
    setPropUI(els.props.transitive, p.transitive);
    setPropUI(els.props.total, p.total);
    setPropUI(els.props.equivalence, p.equivalence);
    setPropUI(els.props.partialorder, p.partialorder);

    els.edgeCount.textContent = String(edgeCount());
    els.sccCount.textContent = String(computeSccCount());
  }

  function renderAll() {
    els.sizeOut.textContent = String(state.n);
    els.densityOut.textContent = `${String(clamp(Number(els.density.value), 0, 100))}%`;
    renderMatrix();
    renderMeta();
    draw();
  }

  function bindUI() {
    els.size.addEventListener("input", () => {
      els.sizeOut.textContent = String(els.size.value);
    });
    els.size.addEventListener("change", () => setN(Number(els.size.value)));

    els.density.addEventListener("input", () => {
      els.densityOut.textContent = `${String(els.density.value)}%`;
    });

    els.randomize.addEventListener("click", () => randomize(Number(els.density.value)));
    els.clear.addEventListener("click", () => clearAll());
    els.mirror.addEventListener("click", () => mirrorSymmetric());
    els.closure.addEventListener("click", () => transitiveAdd());

    els.graph.addEventListener("pointerdown", (ev) => {
      const p = pointerPos(ev);
      const idx = hitNode(p.x, p.y);
      if (idx === -1) {
        fromNode = null;
        draw();
        return;
      }

      if (ev.shiftKey) {
        if (fromNode === null) {
          fromNode = idx;
          toast(`From ${idx + 1}, pick a target`);
          draw();
        } else {
          toggleEdge(fromNode, idx);
          toast(`Toggled ${fromNode + 1} to ${idx + 1}`);
          fromNode = null;
          renderAll();
          save();
        }
        return;
      }

      // drag
      drag.active = true;
      drag.idx = idx;
      drag.pointerId = ev.pointerId;
      els.graph.setPointerCapture(ev.pointerId);
      drag.dx = state.pos[idx].x - p.x;
      drag.dy = state.pos[idx].y - p.y;
    });

    els.graph.addEventListener("pointermove", (ev) => {
      if (!drag.active) return;
      if (drag.pointerId !== ev.pointerId) return;
      const p = pointerPos(ev);
      const i = drag.idx;
      const w = els.graph.clientWidth;
      const h = els.graph.clientHeight;
      state.pos[i].x = clamp(p.x + drag.dx, 20, w - 20);
      state.pos[i].y = clamp(p.y + drag.dy, 20, h - 20);
      draw();
    });

    function endDrag() {
      if (!drag.active) return;
      drag.active = false;
      drag.idx = -1;
      drag.pointerId = null;
      save();
    }

    els.graph.addEventListener("pointerup", endDrag);
    els.graph.addEventListener("pointercancel", endDrag);
    window.addEventListener("resize", () => {
      resizeCanvas();
      draw();
    });
  }

  function boot() {
    load();
    els.size.value = String(state.n);
    els.sizeOut.textContent = String(state.n);

    resizeCanvas();
    bindUI();
    renderAll();

    toast("Ready");
  }

  boot();
})();

