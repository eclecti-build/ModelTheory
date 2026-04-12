/* eslint-disable no-inner-declarations */
(() => {
  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: true });

  const ui = {
    size: $("#size"),
    sizeVal: $("#sizeVal"),
    noise: $("#noise"),
    noiseVal: $("#noiseVal"),
    reseed: $("#reseed"),
    seed: $("#seed"),
    sentences: $("#sentences"),
  };

  const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  function xmur3(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      h ^= h >>> 16;
      return h >>> 0;
    };
  }

  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function mix(a, b, t) {
    return a + (b - a) * t;
  }

  function fmtSeed(s) {
    const n = Number(s >>> 0);
    return `seed ${n.toString(16).padStart(8, "0")}`;
  }

  const COLORS = {
    bg: "#070811",
    ink: "#e9ecff",
    line: "rgba(220,235,255,.18)",
    edge: "rgba(190,210,255,.13)",
    edge2: "rgba(190,210,255,.28)",
    p: "#7cf6c4",
    q: "#9aa7ff",
    pq: "#ffb86c",
  };

  let state = {
    n: 6,
    noise: 0.45,
    seedStr: "",
    seed: 0,
    rng: null,
    pos: [],
    P: [],
    Q: [],
    E: [],
    hover: -1,
    lastClickAt: 0,
  };

  function makeEmptyMatrix(n) {
    const m = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    return m;
  }

  function rebuildStructure({ preserveLabels = false } = {}) {
    const n = state.n;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.33;

    const oldP = preserveLabels ? state.P.slice() : null;
    const oldQ = preserveLabels ? state.Q.slice() : null;

    state.pos = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const j = (state.rng() - 0.5) * 0.08;
      const rr = r * (0.92 + 0.14 * state.rng());
      state.pos.push({
        x: cx + Math.cos(a + j) * rr,
        y: cy + Math.sin(a + j) * rr,
      });
    }

    if (!preserveLabels) {
      state.P = Array.from({ length: n }, () => state.rng() < 0.42);
      state.Q = Array.from({ length: n }, () => state.rng() < 0.42);
    } else {
      state.P = Array.from({ length: n }, (_, i) => oldP[i] ?? false);
      state.Q = Array.from({ length: n }, (_, i) => oldQ[i] ?? false);
    }

    state.E = makeEmptyMatrix(n);
    const p = clamp01(mix(0.08, 0.55, state.noise));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const bias = 0.12 * Math.sin((i + 1) * 1.7 + (j + 1) * 0.9);
        const t = state.rng() + bias;
        state.E[i][j] = t < p;
      }
    }
  }

  function reseed() {
    const s = xmur3(String(Date.now()) + Math.random())();
    state.seed = s;
    state.seedStr = fmtSeed(s);
    state.rng = mulberry32(s);
    ui.seed.textContent = state.seedStr;
    rebuildStructure({ preserveLabels: false });
    renderAll();
  }

  function resize() {
    const dpr = DPR();
    const w = Math.max(320, canvas.clientWidth);
    const h = Math.max(240, canvas.clientHeight);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rebuildStructure({ preserveLabels: true });
    renderAll();
  }

  function labelState(i) {
    const p = !!state.P[i];
    const q = !!state.Q[i];
    if (p && q) return "PQ";
    if (p) return "P";
    if (q) return "Q";
    return "";
  }

  function nodeFill(i) {
    const p = !!state.P[i];
    const q = !!state.Q[i];
    if (p && q) return COLORS.pq;
    if (p) return COLORS.p;
    if (q) return COLORS.q;
    return "rgba(233,236,255,.08)";
  }

  function draw() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);

    const n = state.n;

    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = COLORS.edge;
    ctx.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      const a = state.pos[i];
      for (let j = 0; j < n; j++) {
        if (!state.E[i][j]) continue;
        const b = state.pos[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        const pad = 14;
        const x1 = a.x + ux * pad;
        const y1 = a.y + uy * pad;
        const x2 = b.x - ux * pad;
        const y2 = b.y - uy * pad;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        const arr = 6;
        const ax = x2 - ux * arr;
        const ay = y2 - uy * arr;
        ctx.strokeStyle = COLORS.edge2;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(ax - uy * (arr * 0.55), ay + ux * (arr * 0.55));
        ctx.moveTo(x2, y2);
        ctx.lineTo(ax + uy * (arr * 0.55), ay - ux * (arr * 0.55));
        ctx.stroke();
        ctx.strokeStyle = COLORS.edge;
      }
    }
    ctx.restore();

    for (let i = 0; i < n; i++) {
      const p = state.pos[i];
      const hovered = i === state.hover;
      const rad = hovered ? 14.5 : 13;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fillStyle = nodeFill(i);
      ctx.fill();
      ctx.lineWidth = hovered ? 2 : 1;
      ctx.strokeStyle = hovered ? "rgba(233,236,255,.35)" : "rgba(233,236,255,.18)";
      ctx.stroke();

      const lab = labelState(i);
      if (lab) {
        ctx.font = "700 11px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial";
        ctx.fillStyle = "rgba(6,8,17,.9)";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(lab, p.x, p.y + 0.5);
      } else {
        ctx.font = "600 10px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial";
        ctx.fillStyle = "rgba(233,236,255,.55)";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(i + 1), p.x, p.y + 0.5);
      }
    }

    if (state.hover >= 0) {
      const i = state.hover;
      const p = state.pos[i];
      const boxW = 170;
      const boxH = 46;
      const pad = 10;
      const x = Math.min(w - boxW - 10, Math.max(10, p.x - boxW / 2));
      const y = p.y < h / 2 ? p.y + 16 : p.y - boxH - 16;
      const pLab = state.P[i] ? "P" : "not P";
      const qLab = state.Q[i] ? "Q" : "not Q";
      const out = state.E[i].reduce((acc, v) => acc + (v ? 1 : 0), 0);
      const inn = state.E.reduce((acc, row) => acc + (row[i] ? 1 : 0), 0);

      ctx.save();
      ctx.fillStyle = "rgba(10,12,30,.74)";
      ctx.strokeStyle = "rgba(220,235,255,.14)";
      ctx.lineWidth = 1;
      roundRect(ctx, x, y, boxW, boxH, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "rgba(233,236,255,.88)";
      ctx.font = "700 12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`Element ${i + 1}`, x + pad, y + 8);
      ctx.fillStyle = "rgba(233,236,255,.68)";
      ctx.font = "600 11px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial";
      ctx.fillText(`${pLab}, ${qLab}`, x + pad, y + 24);
      ctx.fillText(`out ${out}, in ${inn}`, x + pad + 92, y + 24);
      ctx.restore();
    }
  }

  function roundRect(ctx2, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx2.beginPath();
    ctx2.moveTo(x + rr, y);
    ctx2.arcTo(x + w, y, x + w, y + h, rr);
    ctx2.arcTo(x + w, y + h, x, y + h, rr);
    ctx2.arcTo(x, y + h, x, y, rr);
    ctx2.arcTo(x, y, x + w, y, rr);
    ctx2.closePath();
  }

  function sentenceRows() {
    const n = state.n;
    const P = state.P;
    const Q = state.Q;
    const E = state.E;

    const rows = [];

    function forAllX(pred) {
      for (let x = 0; x < n; x++) if (!pred(x)) return false;
      return true;
    }
    function existsX(pred) {
      for (let x = 0; x < n; x++) if (pred(x)) return true;
      return false;
    }
    function existsY(pred) {
      for (let y = 0; y < n; y++) if (pred(y)) return true;
      return false;
    }
    function forAllY(pred) {
      for (let y = 0; y < n; y++) if (!pred(y)) return false;
      return true;
    }

    const s1 = forAllX((x) => (!P[x] ? true : existsY((y) => E[x][y])));
    rows.push({
      ok: s1,
      f: "∀x (P(x) → ∃y E(x,y))",
      g: "Every P element points to something.",
    });

    const s2 = existsX((x) => forAllY((y) => (x === y ? true : E[x][y])));
    rows.push({
      ok: s2,
      f: "∃x ∀y (x=y ∨ E(x,y))",
      g: "There is an element that points to everybody else.",
    });

    const s3 = forAllX((x) => forAllY((y) => (E[x][y] ? E[y][x] : true)));
    rows.push({
      ok: s3,
      f: "∀x∀y (E(x,y) → E(y,x))",
      g: "Edges are symmetric.",
    });

    const s4 = forAllX((x) => (P[x] && !Q[x] ? false : !P[x] && Q[x] ? false : true));
    rows.push({
      ok: s4,
      f: "∀x (P(x) ↔ Q(x))",
      g: "P and Q are the same set.",
    });

    const s5 = existsX((x) => P[x] && state.E.reduce((acc, row) => acc && !row[x], true));
    rows.push({
      ok: s5,
      f: "∃x (P(x) ∧ ∀y ¬E(y,x))",
      g: "There is a P element with no incoming edges.",
    });

    const s6 = forAllX((x) => (E[x][x] ? false : true));
    rows.push({
      ok: s6,
      f: "∀x ¬E(x,x)",
      g: "No loops.",
    });

    return rows;
  }

  function renderSentences() {
    const rows = sentenceRows();
    ui.sentences.innerHTML = "";
    for (const r of rows) {
      const row = document.createElement("div");
      row.className = "row";
      row.setAttribute("role", "listitem");

      const mark = document.createElement("div");
      mark.className = `mark ${r.ok ? "good" : "bad"}`;
      mark.textContent = r.ok ? "✓" : "×";

      const f = document.createElement("div");
      f.className = "f";
      const formula = document.createElement("div");
      formula.className = "formula";
      formula.textContent = r.f;
      const gloss = document.createElement("div");
      gloss.className = "gloss";
      gloss.textContent = r.g;
      f.appendChild(formula);
      f.appendChild(gloss);

      row.appendChild(mark);
      row.appendChild(f);
      ui.sentences.appendChild(row);
    }
  }

  function renderAll() {
    draw();
    renderSentences();
  }

  function pickNode(mx, my) {
    const n = state.n;
    for (let i = 0; i < n; i++) {
      const p = state.pos[i];
      const d = Math.hypot(mx - p.x, my - p.y);
      if (d <= 16) return i;
    }
    return -1;
  }

  function cycleLabel(i) {
    const p = !!state.P[i];
    const q = !!state.Q[i];
    if (!p && !q) {
      state.P[i] = true;
      state.Q[i] = false;
      return;
    }
    if (p && !q) {
      state.P[i] = false;
      state.Q[i] = true;
      return;
    }
    if (!p && q) {
      state.P[i] = true;
      state.Q[i] = true;
      return;
    }
    state.P[i] = false;
    state.Q[i] = false;
  }

  function handlePointerMove(ev) {
    const rect = canvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;
    const h = pickNode(mx, my);
    if (h !== state.hover) {
      state.hover = h;
      renderAll();
    }
  }

  function handleClick(ev) {
    const rect = canvas.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;
    const hit = pickNode(mx, my);
    if (hit >= 0) {
      cycleLabel(hit);
      renderAll();
    } else {
      const now = performance.now();
      if (now - state.lastClickAt < 420) {
        rebuildStructure({ preserveLabels: true });
        renderAll();
      }
      state.lastClickAt = now;
    }
  }

  function syncUIFromState() {
    ui.size.value = String(state.n);
    ui.noise.value = String(Math.round(state.noise * 100));
    ui.sizeVal.textContent = String(state.n);
    ui.noiseVal.textContent = String(Math.round(state.noise * 100));
  }

  function init() {
    state.n = Number(ui.size.value) || 6;
    state.noise = (Number(ui.noise.value) || 45) / 100;
    reseed();
    syncUIFromState();

    ui.size.addEventListener("input", () => {
      state.n = Number(ui.size.value) || 6;
      ui.sizeVal.textContent = String(state.n);
      rebuildStructure({ preserveLabels: false });
      renderAll();
    });

    ui.noise.addEventListener("input", () => {
      state.noise = (Number(ui.noise.value) || 45) / 100;
      ui.noiseVal.textContent = String(Math.round(state.noise * 100));
      rebuildStructure({ preserveLabels: true });
      renderAll();
    });

    ui.reseed.addEventListener("click", reseed);

    canvas.addEventListener("pointermove", handlePointerMove);
    canvas.addEventListener("pointerleave", () => {
      state.hover = -1;
      renderAll();
    });
    canvas.addEventListener("click", handleClick);

    const ro = new ResizeObserver(() => resize());
    ro.observe(canvas);
    resize();
  }

  init();
})();
