(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const el = {
    n: $("#n"),
    p: $("#p"),
    nOut: $("#nOut"),
    pOut: $("#pOut"),
    seed: $("#seed"),
    randomSeed: $("#randomSeed"),
    regen: $("#regen"),
    symmetric: $("#symmetric"),
    irreflexive: $("#irreflexive"),
    showMatrix: $("#showMatrix"),
    matrixWrap: $("#matrixWrap"),
    matrix: $("#matrix"),
    sentences: $("#sentences"),
    statsLine: $("#statsLine"),
    selection: $("#selection"),
    canvas: $("#c"),
    fit: $("#fit"),
    shuffleLayout: $("#shuffleLayout"),
  };

  const STORAGE_KEY = "mt:22l-l93:v1";

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function parseSeed(s) {
    const t = String(s ?? "").trim();
    if (!t) return null;
    const m = t.match(/^-?\d+$/);
    if (!m) return null;
    const n = Number(t);
    if (!Number.isFinite(n)) return null;
    return n | 0;
  }

  function makeSeed() {
    const a = (Math.random() * 0x7fffffff) | 0;
    const b = ((performance.now() * 1000) | 0) ^ (Date.now() | 0);
    return (a ^ b) | 0;
  }

  function mulberry32(seed) {
    let a = seed | 0;
    return function rand() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== "object") return null;
      return obj;
    } catch {
      return null;
    }
  }

  const view = {
    panX: 0,
    panY: 0,
    zoom: 1,
    dragging: false,
    dragStart: { x: 0, y: 0, panX: 0, panY: 0 },
  };

  const state = {
    n: 12,
    p: 0.28,
    seed: makeSeed(),
    symmetric: false,
    irreflexive: false,
    showMatrix: false,
    layoutSalt: 0,
    selectedSentenceId: null,
    selectedNode: null,
    selectedCell: null, // {i,j}
    rel: [],
    pos: [],
    stats: { edges: 0, loops: 0 },
    evals: [],
  };

  function applyLoadedState(obj) {
    if (!obj) return;
    if (Number.isFinite(obj.n)) state.n = clamp(obj.n | 0, 3, 30);
    if (Number.isFinite(obj.p)) state.p = clamp(Number(obj.p), 0, 1);
    if (Number.isFinite(obj.seed)) state.seed = obj.seed | 0;
    state.symmetric = !!obj.symmetric;
    state.irreflexive = !!obj.irreflexive;
    state.showMatrix = !!obj.showMatrix;
    if (Number.isFinite(obj.layoutSalt)) state.layoutSalt = obj.layoutSalt | 0;
    if (typeof obj.selectedSentenceId === "string") state.selectedSentenceId = obj.selectedSentenceId;
  }

  applyLoadedState(loadState());

  function syncControlsFromState() {
    el.n.value = String(state.n);
    el.p.value = String(state.p);
    el.symmetric.checked = state.symmetric;
    el.irreflexive.checked = state.irreflexive;
    el.showMatrix.checked = state.showMatrix;
    el.seed.value = String(state.seed);
    el.nOut.textContent = String(state.n);
    el.pOut.textContent = state.p.toFixed(2);
    el.matrixWrap.hidden = !state.showMatrix;
  }

  function syncStateFromControls() {
    state.n = clamp(Number(el.n.value) | 0, 3, 30);
    state.p = clamp(Number(el.p.value), 0, 1);
    state.symmetric = !!el.symmetric.checked;
    state.irreflexive = !!el.irreflexive.checked;
    state.showMatrix = !!el.showMatrix.checked;
    const ps = parseSeed(el.seed.value);
    if (ps !== null) state.seed = ps;
    el.nOut.textContent = String(state.n);
    el.pOut.textContent = state.p.toFixed(2);
    el.matrixWrap.hidden = !state.showMatrix;
  }

  function genRelation() {
    const n = state.n;
    const p = state.p;
    const rand = mulberry32(state.seed);
    const rel = Array.from({ length: n }, () => Array.from({ length: n }, () => false));

    let edges = 0;
    let loops = 0;

    if (state.symmetric) {
      for (let i = 0; i < n; i++) {
        for (let j = i; j < n; j++) {
          if (i === j) {
            const on = state.irreflexive ? false : rand() < p * 0.45;
            rel[i][i] = on;
            if (on) {
              edges++;
              loops++;
            }
          } else {
            const on = rand() < p;
            rel[i][j] = on;
            rel[j][i] = on;
            if (on) edges += 2;
          }
        }
      }
    } else {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i === j) {
            const on = state.irreflexive ? false : rand() < p * 0.35;
            rel[i][i] = on;
            if (on) {
              edges++;
              loops++;
            }
          } else {
            const on = rand() < p;
            rel[i][j] = on;
            if (on) edges++;
          }
        }
      }
    }

    state.rel = rel;
    state.stats = { edges, loops };
  }

  function genLayout() {
    const n = state.n;
    const seed = (state.seed ^ state.layoutSalt ^ 0x51e2d9b) | 0;
    const rand = mulberry32(seed);

    const pos = Array.from({ length: n }, (_, i) => {
      const a = (2 * Math.PI * i) / n + (rand() - 0.5) * (0.6 / Math.max(6, n));
      const r = 0.9 + (rand() - 0.5) * 0.12;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r };
    });

    state.pos = pos;
  }

  function hasEdge(i, j) {
    return !!(state.rel[i] && state.rel[i][j]);
  }

  function evaluateSentences() {
    const n = state.n;
    const rel = state.rel;

    const outDeg = Array.from({ length: n }, () => 0);
    const inDeg = Array.from({ length: n }, () => 0);
    const loops = Array.from({ length: n }, (_, i) => !!rel[i][i]);

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (rel[i][j]) {
          outDeg[i]++;
          inDeg[j]++;
        }
      }
    }

    function existsX_forallY_Rxy() {
      const witnesses = [];
      for (let x = 0; x < n; x++) {
        let ok = true;
        for (let y = 0; y < n; y++) {
          if (!rel[x][y]) {
            ok = false;
            break;
          }
        }
        if (ok) witnesses.push(x);
      }
      return {
        truth: witnesses.length > 0,
        witnesses,
        counterexamples: [],
      };
    }

    function forallX_existsY_Rxy() {
      const counterexamples = [];
      for (let x = 0; x < n; x++) {
        let ok = false;
        for (let y = 0; y < n; y++) {
          if (rel[x][y]) {
            ok = true;
            break;
          }
        }
        if (!ok) counterexamples.push(x);
      }
      return {
        truth: counterexamples.length === 0,
        witnesses: [],
        counterexamples,
      };
    }

    function forallX_existsY_notEq_and_Rxy() {
      const counterexamples = [];
      for (let x = 0; x < n; x++) {
        let ok = false;
        for (let y = 0; y < n; y++) {
          if (x !== y && rel[x][y]) {
            ok = true;
            break;
          }
        }
        if (!ok) counterexamples.push(x);
      }
      return {
        truth: counterexamples.length === 0,
        witnesses: [],
        counterexamples,
      };
    }

    function existsAsymEdge() {
      const pairs = [];
      for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
          if (x === y) continue;
          if (rel[x][y] && !rel[y][x]) pairs.push([x, y]);
        }
      }
      const witnesses = Array.from(new Set(pairs.flat()));
      return { truth: pairs.length > 0, witnesses, counterexamples: [], pairs };
    }

    function symmetricSentence() {
      const badPairs = [];
      for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
          if (rel[x][y] && !rel[y][x]) badPairs.push([x, y]);
        }
      }
      const counterexamples = Array.from(new Set(badPairs.flat()));
      return { truth: badPairs.length === 0, witnesses: [], counterexamples, pairs: badPairs };
    }

    function existsX_forallY_Ryx() {
      const witnesses = [];
      for (let x = 0; x < n; x++) {
        let ok = true;
        for (let y = 0; y < n; y++) {
          if (!rel[y][x]) {
            ok = false;
            break;
          }
        }
        if (ok) witnesses.push(x);
      }
      return { truth: witnesses.length > 0, witnesses, counterexamples: [] };
    }

    function existsLoop() {
      const witnesses = [];
      for (let x = 0; x < n; x++) if (loops[x]) witnesses.push(x);
      return { truth: witnesses.length > 0, witnesses, counterexamples: [] };
    }

    function irreflexiveSentence() {
      const counterexamples = [];
      for (let x = 0; x < n; x++) if (loops[x]) counterexamples.push(x);
      return { truth: counterexamples.length === 0, witnesses: [], counterexamples };
    }

    const defs = [
      {
        id: "ex_forall_out",
        formula: "∃x ∀y R(x,y)",
        desc: "A single point points to everything.",
        eval: existsX_forallY_Rxy,
      },
      {
        id: "forall_exists_out",
        formula: "∀x ∃y R(x,y)",
        desc: "Everyone points to something (maybe itself).",
        eval: forallX_existsY_Rxy,
      },
      {
        id: "forall_exists_out_neq",
        formula: "∀x ∃y (x≠y ∧ R(x,y))",
        desc: "Everyone points to someone else.",
        eval: forallX_existsY_notEq_and_Rxy,
      },
      {
        id: "ex_asym_edge",
        formula: "∃x∃y (x≠y ∧ R(x,y) ∧ ¬R(y,x))",
        desc: "There is a one way edge.",
        eval: existsAsymEdge,
      },
      {
        id: "sym",
        formula: "∀x∀y (R(x,y) → R(y,x))",
        desc: "R is symmetric.",
        eval: symmetricSentence,
      },
      {
        id: "ex_forall_in",
        formula: "∃x ∀y R(y,x)",
        desc: "A single point is pointed to by everything.",
        eval: existsX_forallY_Ryx,
      },
      {
        id: "ex_loop",
        formula: "∃x R(x,x)",
        desc: "There is a self loop.",
        eval: existsLoop,
      },
      {
        id: "irref",
        formula: "∀x ¬R(x,x)",
        desc: "No self loops.",
        eval: irreflexiveSentence,
      },
    ];

    const evals = defs.map((d) => {
      const r = d.eval();
      return {
        id: d.id,
        formula: d.formula,
        desc: d.desc,
        truth: !!r.truth,
        witnesses: r.witnesses || [],
        counterexamples: r.counterexamples || [],
        pairs: r.pairs || [],
      };
    });

    // Small extra stats, used for selection text.
    state._deg = { outDeg, inDeg, loops };
    state.evals = evals;

    if (!state.selectedSentenceId || !evals.some((e) => e.id === state.selectedSentenceId)) {
      state.selectedSentenceId = evals[0]?.id ?? null;
    }
  }

  function renderSentences() {
    el.sentences.innerHTML = "";
    for (const s of state.evals) {
      const li = document.createElement("li");
      li.className = "sent" + (s.id === state.selectedSentenceId ? " active" : "");
      li.tabIndex = 0;
      li.setAttribute("role", "button");
      li.setAttribute("aria-label", `${s.formula}, ${s.truth ? "true" : "false"}`);

      const row = document.createElement("div");
      row.className = "sentRow";

      const f = document.createElement("div");
      f.className = "sentFormula";
      f.textContent = s.formula;

      const b = document.createElement("div");
      b.className = "badge " + (s.truth ? "good" : "bad");
      b.textContent = s.truth ? "true" : "false";

      row.appendChild(f);
      row.appendChild(b);

      const d = document.createElement("div");
      d.className = "sentDesc";
      d.textContent = s.desc;

      li.appendChild(row);
      li.appendChild(d);

      const activate = () => {
        state.selectedSentenceId = s.id;
        saveState(snapshotForSave());
        renderSentences();
        renderSelectionText();
        draw();
      };
      li.addEventListener("click", activate);
      li.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          activate();
        }
      });

      el.sentences.appendChild(li);
    }
  }

  function snapshotForSave() {
    return {
      n: state.n,
      p: state.p,
      seed: state.seed,
      symmetric: state.symmetric,
      irreflexive: state.irreflexive,
      showMatrix: state.showMatrix,
      layoutSalt: state.layoutSalt,
      selectedSentenceId: state.selectedSentenceId,
    };
  }

  function buildMatrix() {
    const n = state.n;
    const grid = el.matrix;
    grid.innerHTML = "";
    grid.style.gridTemplateColumns = `repeat(${n}, var(--cell))`;
    grid.style.gridTemplateRows = `repeat(${n}, var(--cell))`;

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const cell = document.createElement("div");
        cell.className = "cell" + (hasEdge(i, j) ? " on" : "") + (i === j ? " diag" : "");
        cell.setAttribute("role", "gridcell");
        cell.title = `R(${i},${j}) = ${hasEdge(i, j) ? "true" : "false"}`;
        cell.dataset.i = String(i);
        cell.dataset.j = String(j);
        cell.addEventListener("click", () => {
          state.selectedCell = { i, j };
          state.selectedNode = i;
          renderSelectionText();
          highlightMatrixSelection();
          draw();
        });
        grid.appendChild(cell);
      }
    }

    highlightMatrixSelection();
  }

  function highlightMatrixSelection() {
    const sc = state.selectedCell;
    const nodes = el.matrix.children;
    for (let k = 0; k < nodes.length; k++) {
      nodes[k].classList.remove("sel");
    }
    if (!sc) return;
    const n = state.n;
    const idx = sc.i * n + sc.j;
    const node = nodes[idx];
    if (node) node.classList.add("sel");
  }

  function selectedSentence() {
    return state.evals.find((e) => e.id === state.selectedSentenceId) || null;
  }

  function renderSelectionText() {
    const n = state.n;
    const s = selectedSentence();
    const lines = [];

    if (state.selectedNode === null || state.selectedNode === undefined) {
      lines.push("Click a node to inspect it.");
    } else {
      const x = state.selectedNode | 0;
      const out = state._deg.outDeg[x];
      const inc = state._deg.inDeg[x];
      const loop = state._deg.loops[x] ? "yes" : "no";
      lines.push(`Node ${x}: out=${out}, in=${inc}, loop=${loop}.`);
    }

    if (state.selectedCell) {
      const { i, j } = state.selectedCell;
      const v = hasEdge(i, j) ? "true" : "false";
      lines.push(`Cell R(${i},${j}) is ${v}.`);
    }

    if (s) {
      if (s.truth) {
        if (s.witnesses.length) {
          const show = s.witnesses.slice(0, 6).join(", ");
          const more = s.witnesses.length > 6 ? ` (+${s.witnesses.length - 6} more)` : "";
          lines.push(`For "${s.formula}", witnesses include {${show}}${more}.`);
        } else {
          lines.push(`"${s.formula}" is true.`);
        }
      } else {
        if (s.counterexamples.length) {
          const show = s.counterexamples.slice(0, 6).join(", ");
          const more = s.counterexamples.length > 6 ? ` (+${s.counterexamples.length - 6} more)` : "";
          lines.push(`For "${s.formula}", counterexamples include {${show}}${more}.`);
        } else if (s.pairs && s.pairs.length) {
          const [a, b] = s.pairs[0];
          lines.push(`"${s.formula}" is false. Example: (${a},${b}).`);
        } else {
          lines.push(`"${s.formula}" is false.`);
        }
      }
    }

    el.selection.textContent = lines.join(" ");
    el.statsLine.textContent = `n=${n}, edges=${state.stats.edges}, loops=${state.stats.loops}, p=${state.p.toFixed(2)}`;
  }

  const ctx = el.canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const DPR = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  function resizeCanvas() {
    const rect = el.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * DPR));
    const h = Math.max(1, Math.floor(rect.height * DPR));
    if (el.canvas.width !== w || el.canvas.height !== h) {
      el.canvas.width = w;
      el.canvas.height = h;
    }
  }

  function worldToScreen(x, y) {
    const w = el.canvas.width;
    const h = el.canvas.height;
    return {
      x: w * 0.5 + (x * view.zoom + view.panX) * (w * 0.42),
      y: h * 0.5 + (y * view.zoom + view.panY) * (h * 0.42),
    };
  }

  function screenToWorld(px, py) {
    const w = el.canvas.width;
    const h = el.canvas.height;
    return {
      x: ((px - w * 0.5) / (w * 0.42) - view.panX) / view.zoom,
      y: ((py - h * 0.5) / (h * 0.42) - view.panY) / view.zoom,
    };
  }

  function fitView() {
    view.panX = 0;
    view.panY = 0;
    view.zoom = 1;
  }

  function nodeRadius() {
    const n = state.n;
    const base = 11 - (n - 10) * 0.22;
    return clamp(base, 5.5, 12.5) * DPR;
  }

  function colorForNode(i) {
    const s = selectedSentence();
    if (!s) return "rgba(255,255,255,0.86)";
    if (s.witnesses && s.witnesses.includes(i)) return "rgba(101,214,166,0.95)";
    if (s.counterexamples && s.counterexamples.includes(i)) return "rgba(255,107,134,0.95)";
    return "rgba(255,255,255,0.86)";
  }

  function drawArrow(x1, y1, x2, y2, col, alpha, width) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return;
    const ux = dx / len;
    const uy = dy / len;
    const r = nodeRadius() * 0.95;
    const sx = x1 + ux * r;
    const sy = y1 + uy * r;
    const tx = x2 - ux * r;
    const ty = y2 - uy * r;

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = col;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    const ah = clamp(7 * DPR, 6 * DPR, 11 * DPR);
    const aw = ah * 0.62;
    const px = -uy;
    const py = ux;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - ux * ah + px * aw, ty - uy * ah + py * aw);
    ctx.lineTo(tx - ux * ah - px * aw, ty - uy * ah - py * aw);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawLoop(x, y, col, alpha) {
    const r = nodeRadius() * 0.85;
    const rr = r * 1.2;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(1, 1.15 * DPR);
    ctx.beginPath();
    ctx.arc(x + r * 0.9, y - r * 0.9, rr, 0.1, Math.PI * 1.65);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function draw() {
    resizeCanvas();
    const w = el.canvas.width;
    const h = el.canvas.height;

    ctx.fillStyle = "#0b0d12";
    ctx.fillRect(0, 0, w, h);

    const n = state.n;
    const points = state.pos.map((p) => worldToScreen(p.x, p.y));
    const r = nodeRadius();

    const edgeCount = state.stats.edges;
    const arrows = n <= 14 && edgeCount <= 180 && !state.symmetric;
    const baseAlpha = clamp(0.08 + 24 / Math.max(50, edgeCount + 30), 0.08, 0.32);
    const lineW = Math.max(1, (arrows ? 1.3 : 1.05) * DPR);

    // Edges
    if (state.symmetric) {
      ctx.strokeStyle = "rgba(137,180,255,0.60)";
      ctx.lineWidth = lineW;
      ctx.globalAlpha = baseAlpha;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (!hasEdge(i, j)) continue;
          const a = points[i];
          const b = points[j];
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    } else {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (!hasEdge(i, j)) continue;
          const a = points[i];
          const b = points[j];
          if (i === j) continue;
          const col = "rgba(137,180,255,0.85)";
          if (arrows) {
            drawArrow(a.x, a.y, b.x, b.y, col, baseAlpha, lineW);
          } else {
            ctx.globalAlpha = baseAlpha;
            ctx.strokeStyle = col;
            ctx.lineWidth = lineW;
            ctx.beginPath();
            ctx.moveTo(a.x + (b.y - a.y) * 0.02, a.y - (b.x - a.x) * 0.02);
            ctx.lineTo(b.x - (b.y - a.y) * 0.02, b.y + (b.x - a.x) * 0.02);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
        }
      }
    }

    // Loops
    for (let i = 0; i < n; i++) {
      if (hasEdge(i, i)) drawLoop(points[i].x, points[i].y, "rgba(255,211,111,0.92)", 0.55);
    }

    // Highlight selected sentence pairs (first few), if present
    const s = selectedSentence();
    if (s && s.pairs && s.pairs.length) {
      const pairs = s.pairs.slice(0, 42);
      ctx.strokeStyle = "rgba(255,107,134,0.95)";
      ctx.lineWidth = Math.max(1, 1.55 * DPR);
      ctx.globalAlpha = 0.55;
      for (const [i, j] of pairs) {
        if (i === j) continue;
        const a = points[i];
        const b = points[j];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Nodes
    for (let i = 0; i < n; i++) {
      const p = points[i];
      const isSel = state.selectedNode === i;
      const col = colorForNode(i);

      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(p.x, p.y, r - 0.35 * DPR, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.95;
      ctx.fill();
      ctx.globalAlpha = 1;

      if (isSel) {
        ctx.strokeStyle = "rgba(255,255,255,0.92)";
        ctx.lineWidth = Math.max(1, 2.2 * DPR);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 2.2 * DPR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Labels
      ctx.font = `${Math.max(11, 12.5 - (n - 12) * 0.18) * DPR}px ${getComputedStyle(document.documentElement).getPropertyValue("--mono") || "monospace"}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(0,0,0,0.66)";
      ctx.fillText(String(i), p.x + 0.6 * DPR, p.y + 0.8 * DPR);
      ctx.fillStyle = "rgba(255,255,255,0.94)";
      ctx.fillText(String(i), p.x, p.y);
    }
  }

  function nodeAtCanvas(px, py) {
    const n = state.n;
    const points = state.pos.map((p) => worldToScreen(p.x, p.y));
    const r = nodeRadius() + 3.5 * DPR;
    for (let i = 0; i < n; i++) {
      const dx = px - points[i].x;
      const dy = py - points[i].y;
      if (dx * dx + dy * dy <= r * r) return i;
    }
    return null;
  }

  function regenerate({ keepLayout } = { keepLayout: true }) {
    syncStateFromControls();
    if (!keepLayout) state.layoutSalt = (state.layoutSalt + 1) | 0;
    genRelation();
    genLayout();
    evaluateSentences();
    renderSentences();
    if (state.showMatrix) buildMatrix();
    renderSelectionText();
    saveState(snapshotForSave());
    draw();
  }

  // Canvas interaction: pan and zoom, node selection
  el.canvas.addEventListener("pointerdown", (ev) => {
    el.canvas.setPointerCapture(ev.pointerId);
    view.dragging = true;
    view.dragStart.x = ev.clientX;
    view.dragStart.y = ev.clientY;
    view.dragStart.panX = view.panX;
    view.dragStart.panY = view.panY;
  });

  el.canvas.addEventListener("pointermove", (ev) => {
    if (!view.dragging) return;
    const rect = el.canvas.getBoundingClientRect();
    const dx = (ev.clientX - view.dragStart.x) / rect.width;
    const dy = (ev.clientY - view.dragStart.y) / rect.height;
    view.panX = view.dragStart.panX + dx * 1.55;
    view.panY = view.dragStart.panY + dy * 1.55;
    draw();
  });

  el.canvas.addEventListener("pointerup", (ev) => {
    const moved = Math.hypot(ev.clientX - view.dragStart.x, ev.clientY - view.dragStart.y) > 4;
    view.dragging = false;
    if (moved) return;

    const rect = el.canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) * DPR;
    const y = (ev.clientY - rect.top) * DPR;
    const hit = nodeAtCanvas(x, y);
    if (hit !== null) {
      state.selectedNode = hit;
      state.selectedCell = null;
      renderSelectionText();
      highlightMatrixSelection();
      draw();
      return;
    }
    state.selectedNode = null;
    state.selectedCell = null;
    renderSelectionText();
    highlightMatrixSelection();
    draw();
  });

  el.canvas.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    const delta = -ev.deltaY;
    const zoomFactor = Math.exp(delta * 0.0012);
    const next = clamp(view.zoom * zoomFactor, 0.55, 2.8);

    const rect = el.canvas.getBoundingClientRect();
    const px = (ev.clientX - rect.left) * DPR;
    const py = (ev.clientY - rect.top) * DPR;
    const w = el.canvas.width;
    const h = el.canvas.height;
    const scaleX = w * 0.42;
    const scaleY = h * 0.42;
    const world = screenToWorld(px, py);
    view.zoom = next;

    const sx = (px - w * 0.5) / scaleX;
    const sy = (py - h * 0.5) / scaleY;
    view.panX = sx - world.x * view.zoom;
    view.panY = sy - world.y * view.zoom;
    draw();
  }, { passive: false });

  // Controls
  el.n.addEventListener("input", () => {
    syncStateFromControls();
    saveState(snapshotForSave());
    regenerate({ keepLayout: false });
  });
  el.p.addEventListener("input", () => {
    syncStateFromControls();
    saveState(snapshotForSave());
    regenerate({ keepLayout: true });
  });
  el.symmetric.addEventListener("change", () => regenerate({ keepLayout: true }));
  el.irreflexive.addEventListener("change", () => regenerate({ keepLayout: true }));
  el.showMatrix.addEventListener("change", () => {
    syncStateFromControls();
    saveState(snapshotForSave());
    if (state.showMatrix) buildMatrix();
    renderSelectionText();
    draw();
  });

  el.randomSeed.addEventListener("click", () => {
    state.seed = makeSeed();
    el.seed.value = String(state.seed);
    regenerate({ keepLayout: false });
  });

  el.regen.addEventListener("click", () => {
    const ps = parseSeed(el.seed.value);
    if (ps === null) {
      state.seed = makeSeed();
      el.seed.value = String(state.seed);
    }
    regenerate({ keepLayout: true });
  });

  el.seed.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      regenerate({ keepLayout: true });
    }
  });

  el.fit.addEventListener("click", () => {
    fitView();
    draw();
  });

  el.shuffleLayout.addEventListener("click", () => {
    state.layoutSalt = (state.layoutSalt + 1) | 0;
    saveState(snapshotForSave());
    genLayout();
    draw();
  });

  window.addEventListener("resize", () => draw());

  // Init
  syncControlsFromState();
  fitView();
  regenerate({ keepLayout: true });
})();
