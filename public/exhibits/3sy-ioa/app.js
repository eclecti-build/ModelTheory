(() => {
  const $ = (sel) => document.querySelector(sel);

  const sizeEl = $("#size");
  const sizeValueEl = $("#sizeValue");
  const seedViewEl = $("#seedView");
  const matrixWrap = $("#matrixWrap");
  const factsEl = $("#facts");
  const canvas = $("#canvas");
  const canvasWrap = $("#canvasWrap");
  const canvasFallback = $("#canvasFallback");

  const btnRandomize = $("#randomize");
  const btnClear = $("#clear");
  const btnMakeSymmetric = $("#makeSymmetric");
  const btnMakeReflexive = $("#makeReflexive");
  const btnToggleAllP = $("#toggleAllP");
  const btnShuffleLabels = $("#shuffleLabels");

  const state = {
    n: 5,
    seed: 0,
    labels: [],
    P: [],
    R: [],
  };

  function clampInt(x, lo, hi) {
    const v = Math.floor(Number(x));
    if (Number.isNaN(v)) return lo;
    return Math.max(lo, Math.min(hi, v));
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function initLabels(n) {
    const base = "abcdefghijklmnopqrstuvwxyz";
    const labels = [];
    for (let i = 0; i < n; i++) labels.push(base[i] || String(i + 1));
    return labels;
  }

  function initStructure(n) {
    state.n = n;
    state.labels = initLabels(n);
    state.P = Array.from({ length: n }, () => false);
    state.R = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
  }

  function setSeed(seed) {
    state.seed = seed >>> 0;
    seedViewEl.textContent = String(state.seed);
  }

  function randomize() {
    const rng = mulberry32(state.seed);
    for (let i = 0; i < state.n; i++) {
      state.P[i] = rng() < 0.38;
    }
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        state.R[i][j] = rng() < (i === j ? 0.25 : 0.18);
      }
    }
  }

  function clearAll() {
    state.P.fill(false);
    for (let i = 0; i < state.n; i++) state.R[i].fill(false);
  }

  function makeSymmetric() {
    for (let i = 0; i < state.n; i++) {
      for (let j = i + 1; j < state.n; j++) {
        const v = state.R[i][j] || state.R[j][i];
        state.R[i][j] = v;
        state.R[j][i] = v;
      }
    }
  }

  function makeReflexive() {
    for (let i = 0; i < state.n; i++) state.R[i][i] = true;
  }

  function toggleAllP() {
    const onCount = state.P.reduce((a, b) => a + (b ? 1 : 0), 0);
    const next = onCount <= state.n / 2;
    state.P.fill(next);
  }

  function shuffleLabels() {
    const rng = mulberry32(state.seed ^ 0x9e3779b9);
    for (let i = state.labels.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [state.labels[i], state.labels[j]] = [state.labels[j], state.labels[i]];
    }
  }

  function renderMatrix() {
    const n = state.n;
    const cols = n + 1;
    const grid = document.createElement("div");
    grid.className = "matrixGrid";
    grid.style.gridTemplateColumns = `repeat(${cols}, 34px)`;

    const mkHdr = (text, title) => {
      const d = document.createElement("div");
      d.className = "hdr mono";
      d.textContent = text;
      if (title) d.title = title;
      return d;
    };

    const mkCell = (i, j) => {
      const d = document.createElement("div");
      d.className = "cell mono";
      d.dataset.i = String(i);
      d.dataset.j = String(j);
      d.setAttribute("role", "button");
      d.setAttribute("tabindex", "0");
      d.setAttribute("aria-label", `Toggle R(${state.labels[i]},${state.labels[j]})`);
      if (i === j) d.classList.add("diag");
      d.textContent = "·";
      return d;
    };

    grid.appendChild(mkHdr("", "row i, column j"));
    for (let j = 0; j < n; j++) grid.appendChild(mkHdr(state.labels[j], `j = ${state.labels[j]}`));

    for (let i = 0; i < n; i++) {
      grid.appendChild(mkHdr(state.labels[i], `i = ${state.labels[i]}`));
      for (let j = 0; j < n; j++) grid.appendChild(mkCell(i, j));
    }

    matrixWrap.innerHTML = "";
    matrixWrap.appendChild(grid);
    syncMatrixCells();
  }

  function syncMatrixCells() {
    const cells = matrixWrap.querySelectorAll(".cell");
    for (const c of cells) {
      const i = Number(c.dataset.i);
      const j = Number(c.dataset.j);
      const on = state.R[i][j];
      c.classList.toggle("on", on);
      c.textContent = on ? "1" : "·";
    }
  }

  function dist(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.hypot(dx, dy);
  }

  function resizeCanvasToDisplaySize() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const rect = canvasWrap.getBoundingClientRect();
    const w = Math.max(260, Math.floor(rect.width));
    const h = Math.max(240, Math.floor(rect.height));
    const cw = Math.floor(w * dpr);
    const ch = Math.floor(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    }
    return { w, h, dpr };
  }

  function nodeLayout(w, h) {
    const n = state.n;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.36;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (-Math.PI / 2) + (i * 2 * Math.PI) / n;
      pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
    return pts;
  }

  function draw() {
    if (!canvas.getContext) {
      canvasFallback.hidden = false;
      return;
    }
    canvasFallback.hidden = true;

    const ctx = canvas.getContext("2d");
    const { w, h, dpr } = resizeCanvasToDisplaySize();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = "rgba(0,0,0,.14)";
    ctx.fillRect(0, 0, w, h);

    const pts = nodeLayout(w, h);

    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        if (!state.R[i][j]) continue;
        drawEdge(ctx, pts[i], pts[j], i === j, i, j);
      }
    }

    for (let i = 0; i < state.n; i++) {
      drawNode(ctx, pts[i], state.labels[i], state.P[i]);
    }

    canvas._nodes = pts;
  }

  function drawNode(ctx, p, label, inP) {
    const r = 15;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, 2 * Math.PI);
    ctx.fillStyle = inP ? "rgba(124,247,194,.92)" : "rgba(255,255,255,.10)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = inP ? "rgba(124,247,194,.65)" : "rgba(255,255,255,.18)";
    ctx.stroke();

    ctx.font = "600 14px IBM Plex Mono, ui-monospace, monospace";
    ctx.fillStyle = inP ? "rgba(0,0,0,.92)" : "rgba(232,236,255,.96)";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, p.x, p.y);
  }

  function drawEdge(ctx, a, b, selfLoop, i, j) {
    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(119,167,255,.78)";
    ctx.fillStyle = "rgba(119,167,255,.90)";

    if (selfLoop) {
      const r = 18;
      ctx.beginPath();
      ctx.arc(a.x + 11, a.y - 11, r, 0.2 * Math.PI, 1.65 * Math.PI);
      ctx.stroke();
      const tip = { x: a.x + 11 + r * Math.cos(1.65 * Math.PI), y: a.y - 11 + r * Math.sin(1.65 * Math.PI) };
      drawArrowHead(ctx, tip, { x: tip.x + 1, y: tip.y - 1 });
      ctx.restore();
      return;
    }

    const d = dist(a, b);
    if (d < 1) return;
    const pad = 18;
    const t1 = pad / d;
    const t2 = (d - pad) / d;
    const p1 = { x: a.x + (b.x - a.x) * t1, y: a.y + (b.y - a.y) * t1 };
    const p2 = { x: a.x + (b.x - a.x) * t2, y: a.y + (b.y - a.y) * t2 };

    const bow = Math.min(22, Math.max(10, d * 0.06));
    const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    const nx = -(p2.y - p1.y) / d;
    const ny = (p2.x - p1.x) / d;

    const hasReverse = i !== j && state.R[j]?.[i];
    const sign = hasReverse ? (i < j ? 1 : -1) : 0;
    const cp = { x: mid.x + nx * bow * sign, y: mid.y + ny * bow * sign };

    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.quadraticCurveTo(cp.x, cp.y, p2.x, p2.y);
    ctx.stroke();

    const tt = 0.92;
    const q = quadPoint(p1, cp, p2, tt);
    const dq = quadDeriv(p1, cp, p2, tt);
    drawArrowHead(ctx, q, { x: q.x + dq.x, y: q.y + dq.y });
    ctx.restore();
  }

  function quadPoint(p0, p1, p2, t) {
    const u = 1 - t;
    return {
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
    };
  }

  function quadDeriv(p0, p1, p2, t) {
    return {
      x: 2 * (1 - t) * (p1.x - p0.x) + 2 * t * (p2.x - p1.x),
      y: 2 * (1 - t) * (p1.y - p0.y) + 2 * t * (p2.y - p1.y),
    };
  }

  function drawArrowHead(ctx, tip, dirPoint) {
    const dx = dirPoint.x - tip.x;
    const dy = dirPoint.y - tip.y;
    const ang = Math.atan2(dy, dx);
    const len = 8;
    const a1 = ang + Math.PI * 0.82;
    const a2 = ang - Math.PI * 0.82;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(tip.x + len * Math.cos(a1), tip.y + len * Math.sin(a1));
    ctx.lineTo(tip.x + len * Math.cos(a2), tip.y + len * Math.sin(a2));
    ctx.closePath();
    ctx.fill();
  }

  function evalFacts() {
    const n = state.n;
    const P = state.P;
    const R = state.R;
    const L = state.labels;

    const some = (pred) => {
      for (let i = 0; i < n; i++) if (pred(i)) return { ok: true, i };
      return { ok: false, i: -1 };
    };
    const every = (pred) => {
      for (let i = 0; i < n; i++) if (!pred(i)) return { ok: false, i };
      return { ok: true, i: -1 };
    };

    const facts = [];

    // 1) ∀x ∃y R(x,y)
    {
      const bad = every((x) => {
        for (let y = 0; y < n; y++) if (R[x][y]) return true;
        return false;
      });
      facts.push({
        name: "Outgoing for all",
        formula: "For every x, there exists y with R(x,y).",
        ok: bad.ok,
        witness: bad.ok ? "" : `fails at x = ${L[bad.i]}`,
      });
    }

    // 2) ∀x R(x,x)
    {
      const res = every((x) => R[x][x]);
      facts.push({
        name: "Reflexive",
        formula: "For every x, R(x,x).",
        ok: res.ok,
        witness: res.ok ? "" : `missing at x = ${L[res.i]}`,
      });
    }

    // 3) ∃x ∀y R(x,y)
    {
      const res = some((x) => {
        for (let y = 0; y < n; y++) if (!R[x][y]) return false;
        return true;
      });
      facts.push({
        name: "A universal source",
        formula: "There exists x such that for every y, R(x,y).",
        ok: res.ok,
        witness: res.ok ? `x = ${L[res.i]}` : "no such x",
      });
    }

    // 4) ∀x (P(x) → ∃y (P(y) ∧ R(x,y)))
    {
      const res = every((x) => {
        if (!P[x]) return true;
        for (let y = 0; y < n; y++) if (P[y] && R[x][y]) return true;
        return false;
      });
      facts.push({
        name: "P points to P",
        formula: "For every x, if P(x) then there exists y with P(y) and R(x,y).",
        ok: res.ok,
        witness: res.ok ? "" : `fails at x = ${L[res.i]} with P(x)`,
      });
    }

    // 5) ∃x P(x)
    {
      const res = some((x) => P[x]);
      facts.push({
        name: "P is non-empty",
        formula: "There exists x with P(x).",
        ok: res.ok,
        witness: res.ok ? `x = ${L[res.i]}` : "P is empty",
      });
    }

    // 6) ∀x∀y (R(x,y) → R(y,x))
    {
      let ok = true;
      let wx = -1;
      let wy = -1;
      for (let x = 0; x < n && ok; x++) {
        for (let y = 0; y < n; y++) {
          if (R[x][y] && !R[y][x]) {
            ok = false;
            wx = x;
            wy = y;
            break;
          }
        }
      }
      facts.push({
        name: "Symmetric",
        formula: "For every x,y, if R(x,y) then R(y,x).",
        ok,
        witness: ok ? "" : `counterexample: ${L[wx]} to ${L[wy]}`,
      });
    }

    // 7) ∃x ∀y R(y,x)
    {
      const res = some((x) => {
        for (let y = 0; y < n; y++) if (!R[y][x]) return false;
        return true;
      });
      facts.push({
        name: "A universal sink",
        formula: "There exists x such that for every y, R(y,x).",
        ok: res.ok,
        witness: res.ok ? `x = ${L[res.i]}` : "no such x",
      });
    }

    // 8) ∀x (P(x) ↔ R(x,x))
    {
      let ok = true;
      let wx = -1;
      for (let x = 0; x < n; x++) {
        if (!!P[x] !== !!R[x][x]) {
          ok = false;
          wx = x;
          break;
        }
      }
      facts.push({
        name: "P matches the diagonal",
        formula: "For every x, P(x) holds exactly when R(x,x) holds.",
        ok,
        witness: ok ? "" : `fails at x = ${L[wx]}`,
      });
    }

    renderFacts(facts);
  }

  function renderFacts(facts) {
    factsEl.innerHTML = "";
    for (const f of facts) {
      const row = document.createElement("div");
      row.className = "fact";
      row.setAttribute("role", "listitem");

      const left = document.createElement("div");
      left.className = "factLeft";

      const name = document.createElement("div");
      name.className = "factName";
      name.textContent = f.name;

      const body = document.createElement("div");
      body.className = "factBody";
      body.textContent = f.formula;

      left.appendChild(name);
      left.appendChild(body);

      const right = document.createElement("div");
      right.className = "factRight";

      const badge = document.createElement("div");
      badge.className = `badge ${f.ok ? "ok" : "no"}`;
      badge.textContent = f.ok ? "TRUE" : "FALSE";

      const wit = document.createElement("div");
      wit.className = "witness mono";
      wit.textContent = f.witness || "";

      right.appendChild(badge);
      right.appendChild(wit);

      row.appendChild(left);
      row.appendChild(right);
      factsEl.appendChild(row);
    }
  }

  function pickNodeAt(x, y) {
    const rect = canvas.getBoundingClientRect();
    const px = x - rect.left;
    const py = y - rect.top;
    const pts = canvas._nodes || [];
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const d = Math.hypot(px - pts[i].x, py - pts[i].y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (bestD <= 18) return best;
    return -1;
  }

  function rerenderAll() {
    sizeValueEl.textContent = String(state.n);
    syncMatrixCells();
    draw();
    evalFacts();
  }

  function rebuildAll() {
    renderMatrix();
    rerenderAll();
  }

  function onMatrixToggle(i, j) {
    state.R[i][j] = !state.R[i][j];
    rerenderAll();
  }

  function wireEvents() {
    sizeEl.addEventListener("input", () => {
      const n = clampInt(sizeEl.value, 2, 9);
      if (n === state.n) return;
      initStructure(n);
      setSeed(state.seed);
      rebuildAll();
    });

    btnRandomize.addEventListener("click", () => {
      setSeed((state.seed + 1) >>> 0);
      randomize();
      rerenderAll();
    });

    btnClear.addEventListener("click", () => {
      clearAll();
      rerenderAll();
    });

    btnMakeSymmetric.addEventListener("click", () => {
      makeSymmetric();
      rerenderAll();
    });

    btnMakeReflexive.addEventListener("click", () => {
      makeReflexive();
      rerenderAll();
    });

    btnToggleAllP.addEventListener("click", () => {
      toggleAllP();
      rerenderAll();
    });

    btnShuffleLabels.addEventListener("click", () => {
      shuffleLabels();
      rebuildAll();
    });

    matrixWrap.addEventListener("click", (e) => {
      const t = e.target;
      if (!(t instanceof HTMLElement)) return;
      if (!t.classList.contains("cell")) return;
      const i = Number(t.dataset.i);
      const j = Number(t.dataset.j);
      if (!Number.isFinite(i) || !Number.isFinite(j)) return;
      onMatrixToggle(i, j);
    });

    matrixWrap.addEventListener("keydown", (e) => {
      const t = e.target;
      if (!(t instanceof HTMLElement)) return;
      if (!t.classList.contains("cell")) return;
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      const i = Number(t.dataset.i);
      const j = Number(t.dataset.j);
      onMatrixToggle(i, j);
    });

    canvas.addEventListener("click", (e) => {
      const idx = pickNodeAt(e.clientX, e.clientY);
      if (idx < 0) return;
      state.P[idx] = !state.P[idx];
      rerenderAll();
    });

    const ro = new ResizeObserver(() => {
      draw();
    });
    ro.observe(canvasWrap);
    window.addEventListener("resize", draw, { passive: true });
  }

  function boot() {
    initStructure(5);
    setSeed(0);
    randomize();
    renderMatrix();
    wireEvents();
    rerenderAll();
  }

  boot();
})();
