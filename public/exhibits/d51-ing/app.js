(() => {
  "use strict";

  const $ = (id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing element: ${id}`);
    return el;
  };

  const els = {
    canvas: $("canvas"),
    status: $("status"),
    n: $("n"),
    nOut: $("nOut"),
    randomRel: $("randomRel"),
    clearRel: $("clearRel"),
    shuffle: $("shuffle"),
    formula: $("formula"),
    formulaPretty: $("formulaPretty"),
    newRound: $("newRound"),
    resetMoves: $("resetMoves"),
    moves: $("moves"),
    turnHint: $("turnHint"),
    edgeTool: $("edgeTool"),
    result: $("result"),
    modeEdit: $("modeEdit"),
    modePick: $("modePick"),
    interactionState: $("interactionState"),
  };

  const KEY = {
    n: "d51-ing.qd.n",
    rel: "d51-ing.qd.rel",
    formula: "d51-ing.qd.formula",
    playMode: "d51-ing.qd.playMode",
    layout: "d51-ing.qd.layout",
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore
    }
  }

  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = t;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashSeed(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function dpr() {
    return Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  }

  function getCanvasSize() {
    const r = els.canvas.getBoundingClientRect();
    return { w: Math.max(1, r.width), h: Math.max(1, r.height) };
  }

  function resizeCanvas() {
    const { w, h } = getCanvasSize();
    const scale = dpr();
    els.canvas.width = Math.floor(w * scale);
    els.canvas.height = Math.floor(h * scale);
    const ctx = els.canvas.getContext("2d");
    if (!ctx) throw new Error("No 2D context");
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    return ctx;
  }

  function cssVar(name, fallback) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }

  const COLORS = () => ({
    edge: cssVar("--edge", "#7dd3fc"),
    loop: cssVar("--loop", "#a7f3d0"),
    bad: cssVar("--bad", "#fb7185"),
    good: cssVar("--good", "#34d399"),
    pick: cssVar("--pick", "#fbbf24"),
    text: cssVar("--text", "#e9eef7"),
    muted: cssVar("--muted", "#aab4c6"),
  });

  function hexToRgba(hex, a) {
    const h = hex.replace("#", "");
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${a})`;
  }

  const FORMULAS = [
    {
      id: "forall_exists_R",
      name: "∀x ∃y R(x,y)",
      pretty: "∀x ∃y R(x,y)",
      quantifiers: [
        { q: "forall", v: "x" },
        { q: "exists", v: "y" },
      ],
      predicate: (a, idx, R) => !!R[a[idx.x]][a[idx.y]],
      note: "Every x points to some y.",
    },
    {
      id: "exists_forall_R",
      name: "∃y ∀x R(x,y)",
      pretty: "∃y ∀x R(x,y)",
      quantifiers: [
        { q: "exists", v: "y" },
        { q: "forall", v: "x" },
      ],
      predicate: (a, idx, R) => !!R[a[idx.x]][a[idx.y]],
      note: "There is a y that everyone points to.",
    },
    {
      id: "exists_forall_row",
      name: "∃x ∀y R(x,y)",
      pretty: "∃x ∀y R(x,y)",
      quantifiers: [
        { q: "exists", v: "x" },
        { q: "forall", v: "y" },
      ],
      predicate: (a, idx, R) => !!R[a[idx.x]][a[idx.y]],
      note: "There is an x that points to everyone.",
    },
    {
      id: "forall_reflexive",
      name: "∀x R(x,x)",
      pretty: "∀x R(x,x)",
      quantifiers: [{ q: "forall", v: "x" }],
      predicate: (a, idx, R) => !!R[a[idx.x]][a[idx.x]],
      note: "Every node has a loop.",
    },
    {
      id: "forall_forall_sym_like",
      name: "∀x ∀y (R(x,y) → R(y,x))",
      pretty: "∀x ∀y (R(x,y) → R(y,x))",
      quantifiers: [
        { q: "forall", v: "x" },
        { q: "forall", v: "y" },
      ],
      predicate: (a, idx, R) => !R[a[idx.x]][a[idx.y]] || !!R[a[idx.y]][a[idx.x]],
      note: "Edges must have a return edge.",
    },
    {
      id: "forall_exists_nontrivial",
      name: "∀x ∃y (x≠y ∧ R(x,y))",
      pretty: "∀x ∃y (x≠y ∧ R(x,y))",
      quantifiers: [
        { q: "forall", v: "x" },
        { q: "exists", v: "y" },
      ],
      predicate: (a, idx, R) => a[idx.x] !== a[idx.y] && !!R[a[idx.x]][a[idx.y]],
      note: "Every x points outward to a different y.",
    },
  ];

  function compileFormula(f) {
    const idx = {};
    for (let i = 0; i < f.quantifiers.length; i++) idx[f.quantifiers[i].v] = i;
    return { ...f, idx };
  }

  const FORMULA_BY_ID = new Map(FORMULAS.map((f) => [f.id, compileFormula(f)]));

  function setStatus(text, tone = "muted") {
    els.status.textContent = text;
    els.status.style.color =
      tone === "good" ? "var(--good)" : tone === "bad" ? "var(--bad)" : "var(--muted)";
  }

  function setResult(text, tone = "muted") {
    els.result.textContent = text;
    els.result.style.color =
      tone === "good" ? "var(--good)" : tone === "bad" ? "var(--bad)" : "rgba(233,238,247,.92)";
  }

  function makeEmptyRel(n) {
    return Array.from({ length: n }, () => Array(n).fill(false));
  }

  function makeRandomRel(n, rng) {
    const p = 0.18 + rng() * 0.30;
    const R = makeEmptyRel(n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) R[i][j] = rng() < 0.24;
        else R[i][j] = rng() < p;
      }
    }
    return R;
  }

  function countEdges(R) {
    let c = 0;
    for (let i = 0; i < R.length; i++) for (let j = 0; j < R.length; j++) if (R[i][j]) c++;
    return c;
  }

  function layoutCircle(n, w, h, rng) {
    const cx = w / 2;
    const cy = h / 2;
    const rad = Math.min(w, h) * 0.34;
    const shift = rng() * Math.PI * 2;
    const nodes = [];
    for (let i = 0; i < n; i++) {
      const a = shift + (i / n) * Math.PI * 2;
      const j = (rng() - 0.5) * (Math.min(w, h) * 0.05);
      nodes.push({
        x: cx + Math.cos(a) * (rad + j),
        y: cy + Math.sin(a) * (rad + j),
        vx: 0,
        vy: 0,
      });
    }
    return nodes;
  }

  function stepPhysics(nodes, w, h, draggingIdx) {
    const n = nodes.length;
    const repelK = Math.min(w, h) * 0.09;
    const springK = 0.0021;
    const damp = 0.86;
    const cx = w / 2;
    const cy = h / 2;

    for (let i = 0; i < n; i++) {
      if (i === draggingIdx) continue;
      let fx = 0;
      let fy = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const dx = nodes[i].x - nodes[j].x;
        const dy = nodes[i].y - nodes[j].y;
        const d2 = dx * dx + dy * dy + 0.001;
        const f = repelK / d2;
        fx += dx * f;
        fy += dy * f;
      }
      fx += (cx - nodes[i].x) * springK;
      fy += (cy - nodes[i].y) * springK;
      nodes[i].vx = (nodes[i].vx + fx) * damp;
      nodes[i].vy = (nodes[i].vy + fy) * damp;
      nodes[i].x += nodes[i].vx;
      nodes[i].y += nodes[i].vy;
      nodes[i].x = clamp(nodes[i].x, 22, w - 22);
      nodes[i].y = clamp(nodes[i].y, 22, h - 22);
    }
  }

  function pickNode(nodes, x, y) {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const dx = nodes[i].x - x;
      const dy = nodes[i].y - y;
      if (dx * dx + dy * dy <= 18 * 18) return i;
    }
    return -1;
  }

  function drawArrow(ctx, x1, y1, x2, y2, col, alpha, width) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const sx = x1 + ux * 16;
    const sy = y1 + uy * 16;
    const ex = x2 - ux * 18;
    const ey = y2 - uy * 18;

    ctx.strokeStyle = hexToRgba(col, alpha);
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const ah = 8;
    const ang = Math.atan2(ey - sy, ex - sx);
    ctx.fillStyle = hexToRgba(col, Math.min(1, alpha + 0.15));
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - Math.cos(ang - 0.55) * ah, ey - Math.sin(ang - 0.55) * ah);
    ctx.lineTo(ex - Math.cos(ang + 0.55) * ah, ey - Math.sin(ang + 0.55) * ah);
    ctx.closePath();
    ctx.fill();
  }

  function drawCurveArrow(ctx, a, b, bend, col, alpha, width) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const px = -uy;
    const py = ux;

    const sx = a.x + ux * 16;
    const sy = a.y + uy * 16;
    const ex = b.x - ux * 18;
    const ey = b.y - uy * 18;

    const mx = (sx + ex) / 2 + px * bend;
    const my = (sy + ey) / 2 + py * bend;

    ctx.strokeStyle = hexToRgba(col, alpha);
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();

    const t = 0.92;
    const qx = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * mx + t * t * ex;
    const qy = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * my + t * t * ey;
    const qx2 = ex;
    const qy2 = ey;
    const ang = Math.atan2(qy2 - qy, qx2 - qx);

    const ah = 8;
    ctx.fillStyle = hexToRgba(col, Math.min(1, alpha + 0.15));
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - Math.cos(ang - 0.55) * ah, ey - Math.sin(ang - 0.55) * ah);
    ctx.lineTo(ex - Math.cos(ang + 0.55) * ah, ey - Math.sin(ang + 0.55) * ah);
    ctx.closePath();
    ctx.fill();
  }

  function drawLoop(ctx, node, on, col, alpha, width) {
    ctx.strokeStyle = hexToRgba(col, alpha);
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(node.x, node.y - 16, 10, 0.2, Math.PI * 1.8);
    ctx.stroke();
    if (on) {
      ctx.fillStyle = hexToRgba(col, alpha * 0.6);
      ctx.beginPath();
      ctx.arc(node.x + 10, node.y - 18, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function playTone(freq, dur, type = "sine", gain = 0.035) {
    try {
      if (!audio.ctx) return;
      const t0 = audio.ctx.currentTime;
      const o = audio.ctx.createOscillator();
      const g = audio.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(audio.ctx.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    } catch {
      // ignore
    }
  }

  const audio = {
    ctx: null,
    arm() {
      if (this.ctx) return;
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        this.ctx = null;
      }
    },
  };

  const state = {
    n: clamp(Number(load(KEY.n, 7)) || 7, 3, 10),
    R: null,
    nodes: null,
    rng: mulberry32(hashSeed(String(Date.now()))),
    ctx: null,
    dragging: -1,
    dragOffset: { x: 0, y: 0 },
    down: { x: 0, y: 0, t: 0, idx: -1 },
    edgeSource: -1,
    interaction: "edit", // edit | pick
    playMode: load(KEY.playMode, "prover"), // prover | spoiler | free
    formulaId: load(KEY.formula, "forall_exists_R"),
    round: {
      f: null,
      step: 0,
      assigned: [],
      done: false,
      winner: null, // prover | spoiler
    },
    suggested: new Set(),
  };

  function setInteraction(mode, fromAuto = false) {
    state.interaction = mode;
    els.interactionState.textContent = mode === "pick" ? "Pick" : "Edit";
    els.modeEdit.classList.toggle("on", mode === "edit");
    els.modePick.classList.toggle("on", mode === "pick");
    if (!fromAuto) save("d51-ing.qd.interaction", mode);
  }

  function ownerForQuant(q) {
    return q === "exists" ? "prover" : "spoiler";
  }

  function controllerForStep(step) {
    const f = state.round.f;
    if (!f) return "user";
    if (step >= f.quantifiers.length) return "none";
    if (state.playMode === "free") return "user";
    const owner = ownerForQuant(f.quantifiers[step].q);
    return owner === state.playMode ? "user" : "system";
  }

  function roundEnvLabel(step) {
    const f = state.round.f;
    const q = f.quantifiers[step];
    const who = ownerForQuant(q.q) === "prover" ? "Prover" : "Spoiler";
    const quant = q.q === "exists" ? "∃" : "∀";
    return `${who}: pick ${quant}${q.v}`;
  }

  function renderMoves() {
    const f = state.round.f;
    els.moves.innerHTML = "";
    if (!f) return;

    for (let i = 0; i < f.quantifiers.length; i++) {
      const q = f.quantifiers[i];
      const who = ownerForQuant(q.q) === "prover" ? "Prover" : "Spoiler";
      const quant = q.q === "exists" ? "∃" : "∀";
      const v = q.v;
      const li = document.createElement("li");
      const picked = state.round.assigned[i];
      const pickTxt = typeof picked === "number" ? `= ${picked + 1}` : "";
      li.innerHTML = `<span>${who} picks <span class="tag">${quant}${v}</span> ${pickTxt}</span>`;
      els.moves.appendChild(li);
    }

    if (state.round.done) {
      const li = document.createElement("li");
      li.innerHTML = `<span>Winner: <span class="tag">${state.round.winner}</span></span>`;
      els.moves.appendChild(li);
    }
  }

  function renderFormula() {
    const f = FORMULA_BY_ID.get(state.formulaId) || compileFormula(FORMULAS[0]);
    els.formulaPretty.textContent = `${f.pretty}\n${f.note}`;
  }

  function setN(n) {
    state.n = n;
    els.n.value = String(n);
    els.nOut.textContent = String(n);
    save(KEY.n, n);
  }

  function setFormula(id) {
    state.formulaId = id;
    save(KEY.formula, id);
    renderFormula();
    newRound();
    recomputeOutcome();
  }

  function setPlayMode(mode) {
    state.playMode = mode;
    save(KEY.playMode, mode);
    newRound();
  }

  function newRelation(random = true) {
    const rng = state.rng;
    state.R = random ? makeRandomRel(state.n, rng) : makeEmptyRel(state.n);
    save(KEY.rel, state.R);
    recomputeOutcome();
    setStatus(random ? "New relation" : "Cleared", "muted");
  }

  function rebuildLayout() {
    const { w, h } = getCanvasSize();
    const rng = state.rng;
    state.nodes = layoutCircle(state.n, w, h, rng);
    save(KEY.layout, state.nodes.map((p) => ({ x: p.x, y: p.y })));
  }

  function loadLayout() {
    const saved = load(KEY.layout, null);
    if (!saved || !Array.isArray(saved) || saved.length !== state.n) return false;
    state.nodes = saved.map((p) => ({ x: Number(p.x) || 0, y: Number(p.y) || 0, vx: 0, vy: 0 }));
    const { w, h } = getCanvasSize();
    for (const n of state.nodes) {
      n.x = clamp(n.x, 22, w - 22);
      n.y = clamp(n.y, 22, h - 22);
    }
    return true;
  }

  function clearEdgeTool() {
    state.edgeSource = -1;
    els.edgeTool.textContent = "Click a node";
  }

  function setEdgeSource(i) {
    state.edgeSource = i;
    els.edgeTool.textContent = `from ${i + 1} to ...`;
  }

  function toggleEdge(i, j) {
    state.R[i][j] = !state.R[i][j];
    save(KEY.rel, state.R);
    recomputeOutcome();
    playTone(state.R[i][j] ? 660 : 440, 0.06, "triangle", 0.03);
  }

  function toggleLoop(i) {
    state.R[i][i] = !state.R[i][i];
    save(KEY.rel, state.R);
    recomputeOutcome();
    playTone(state.R[i][i] ? 740 : 360, 0.07, "sine", 0.03);
  }

  function formulaWinFrom(step, assigned) {
    const f = state.round.f;
    const memo = new Map();
    const n = state.n;

    const keyOf = (s) => `${s}|${assigned.slice(0, s).join(",")}`;

    const win = (s) => {
      const k = keyOf(s);
      const hit = memo.get(k);
      if (typeof hit === "boolean") return hit;
      let out;
      if (s >= f.quantifiers.length) {
        out = !!f.predicate(assigned, f.idx, state.R);
      } else {
        const q = f.quantifiers[s];
        if (q.q === "exists") {
          out = false;
          for (let v = 0; v < n; v++) {
            assigned[s] = v;
            if (win(s + 1)) {
              out = true;
              break;
            }
          }
          assigned[s] = undefined;
        } else {
          out = true;
          for (let v = 0; v < n; v++) {
            assigned[s] = v;
            if (!win(s + 1)) {
              out = false;
              break;
            }
          }
          assigned[s] = undefined;
        }
      }
      memo.set(k, out);
      return out;
    };

    return win(step);
  }

  function suggestMovesForCurrentStep() {
    state.suggested.clear();
    const f = state.round.f;
    if (!f || state.round.done) return;
    const step = state.round.step;
    if (step >= f.quantifiers.length) return;

    const assigned = state.round.assigned.slice();
    const n = state.n;
    const owner = ownerForQuant(f.quantifiers[step].q);
    const targetWin = owner === "prover";

    const wins = [];
    const loses = [];
    for (let v = 0; v < n; v++) {
      assigned[step] = v;
      const proverWins = formulaWinFrom(step + 1, assigned);
      const goodForOwner = targetWin ? proverWins : !proverWins;
      (goodForOwner ? wins : loses).push(v);
    }

    const best = wins.length ? wins : loses;
    for (const v of best.slice(0, 3)) state.suggested.add(v);
  }

  function recomputeOutcome() {
    if (!state.round.f) return;
    const baseAssigned = new Array(state.round.f.quantifiers.length).fill(undefined);
    const proverWins = formulaWinFrom(0, baseAssigned);
    const edges = countEdges(state.R);
    setStatus(`edges: ${edges}`, "muted");
    setResult(proverWins ? "Prover can force a win" : "Spoiler can force a win", proverWins ? "good" : "bad");
    if (state.round.done) return;
    suggestMovesForCurrentStep();
  }

  function decideIfDone() {
    const f = state.round.f;
    if (!f) return;
    if (state.round.step < f.quantifiers.length) return;
    const ok = !!f.predicate(state.round.assigned, f.idx, state.R);
    state.round.done = true;
    state.round.winner = ok ? "prover" : "spoiler";
    setResult(ok ? "Prover wins this round" : "Spoiler wins this round", ok ? "good" : "bad");
    setStatus("Round ended", ok ? "good" : "bad");
    playTone(ok ? 784 : 220, 0.14, ok ? "sine" : "sawtooth", 0.04);
  }

  function pushPick(v) {
    const f = state.round.f;
    if (!f || state.round.done) return;
    const step = state.round.step;
    if (step >= f.quantifiers.length) return;
    state.round.assigned[step] = v;
    state.round.step++;
    renderMoves();
    decideIfDone();
    recomputeOutcome();
  }

  function chooseSystemMove() {
    const f = state.round.f;
    const step = state.round.step;
    const assigned = state.round.assigned.slice();
    const n = state.n;
    const owner = ownerForQuant(f.quantifiers[step].q);
    const wantsProverWin = owner === "prover";

    const good = [];
    const bad = [];
    for (let v = 0; v < n; v++) {
      assigned[step] = v;
      const proverWins = formulaWinFrom(step + 1, assigned);
      const goodForOwner = wantsProverWin ? proverWins : !proverWins;
      (goodForOwner ? good : bad).push(v);
    }
    const pick = (good.length ? good : bad)[0];
    return typeof pick === "number" ? pick : 0;
  }

  function advanceAuto() {
    if (state.round.done) return;
    const f = state.round.f;
    if (!f) return;
    while (!state.round.done && state.round.step < f.quantifiers.length) {
      const who = controllerForStep(state.round.step);
      if (who !== "system") break;
      const v = chooseSystemMove();
      pushPick(v);
      playTone(520, 0.05, "square", 0.02);
    }
    if (!state.round.done) {
      const who = controllerForStep(state.round.step);
      if (who === "user") {
        setInteraction("pick", true);
        els.turnHint.textContent = roundEnvLabel(state.round.step);
        setStatus("Your move", "muted");
      } else {
        setInteraction("edit", true);
        els.turnHint.textContent = "Edit edges or start a new round.";
      }
    } else {
      setInteraction("edit", true);
      els.turnHint.textContent = "Round ended. Edit edges or start a new round.";
    }
  }

  function newRound() {
    const f = FORMULA_BY_ID.get(state.formulaId) || compileFormula(FORMULAS[0]);
    state.round = {
      f,
      step: 0,
      assigned: new Array(f.quantifiers.length).fill(undefined),
      done: false,
      winner: null,
    };
    clearEdgeTool();
    renderMoves();
    renderFormula();
    recomputeOutcome();
    advanceAuto();
  }

  function resetMoves() {
    newRound();
    setStatus("Reset", "muted");
  }

  function draw(ctx) {
    const { w, h } = getCanvasSize();
    const col = COLORS();
    ctx.clearRect(0, 0, w, h);

    // edges
    const n = state.n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!state.R[i][j]) continue;
        if (i === j) continue;
        const a = state.nodes[i];
        const b = state.nodes[j];
        const both = !!state.R[j][i];
        const bend = both ? (i < j ? 14 : -14) : 0;
        if (bend === 0) drawArrow(ctx, a.x, a.y, b.x, b.y, col.edge, 0.40, 1.6);
        else drawCurveArrow(ctx, a, b, bend, col.edge, 0.48, 1.6);
      }
    }

    // loops
    for (let i = 0; i < n; i++) {
      const on = !!state.R[i][i];
      drawLoop(ctx, state.nodes[i], on, col.loop, on ? 0.55 : 0.24, 1.6);
    }

    // edge tool highlight
    if (state.edgeSource >= 0) {
      const a = state.nodes[state.edgeSource];
      ctx.strokeStyle = hexToRgba(col.pick, 0.55);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 17.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // suggestion highlight
    if (state.interaction === "pick" && state.suggested.size) {
      for (const v of state.suggested) {
        const a = state.nodes[v];
        ctx.strokeStyle = hexToRgba(col.pick, 0.34);
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(a.x, a.y, 20.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // nodes
    for (let i = 0; i < n; i++) {
      const a = state.nodes[i];
      ctx.fillStyle = "rgba(0,0,0,.32)";
      ctx.beginPath();
      ctx.arc(a.x, a.y, 14.5, 0, Math.PI * 2);
      ctx.fill();

      const isSuggested = state.interaction === "pick" && state.suggested.has(i);
      ctx.strokeStyle = isSuggested ? hexToRgba(col.pick, 0.75) : "rgba(255,255,255,.16)";
      ctx.lineWidth = isSuggested ? 2.2 : 1.2;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 14.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = col.text;
      ctx.font = "12px " + getComputedStyle(document.body).fontFamily;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), a.x, a.y + 0.5);
    }

    // corner readout
    ctx.fillStyle = "rgba(0,0,0,.18)";
    ctx.fillRect(12, h - 52, 310, 40);
    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.strokeRect(12, h - 52, 310, 40);
    ctx.fillStyle = col.muted;
    ctx.font = "12px " + getComputedStyle(document.body).fontFamily;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("Tip: pick mode shows up to three good moves.", 22, h - 43);
    ctx.fillText("In edit mode, click node then node to toggle an edge.", 22, h - 28);
  }

  function tick() {
    const { w, h } = getCanvasSize();
    stepPhysics(state.nodes, w, h, state.dragging);
    draw(state.ctx);
    requestAnimationFrame(tick);
  }

  function hookCanvas() {
    const pos = (ev) => {
      const r = els.canvas.getBoundingClientRect();
      return { x: ev.clientX - r.left, y: ev.clientY - r.top };
    };

    els.canvas.addEventListener("pointerdown", (ev) => {
      audio.arm();
      els.canvas.setPointerCapture(ev.pointerId);
      const p = pos(ev);
      const idx = pickNode(state.nodes, p.x, p.y);
      state.down = { x: p.x, y: p.y, t: performance.now(), idx };
      if (idx >= 0) {
        state.dragging = idx;
        state.dragOffset.x = state.nodes[idx].x - p.x;
        state.dragOffset.y = state.nodes[idx].y - p.y;
      }
    });

    els.canvas.addEventListener("pointermove", (ev) => {
      if (state.dragging < 0) return;
      const p = pos(ev);
      const i = state.dragging;
      state.nodes[i].x = p.x + state.dragOffset.x;
      state.nodes[i].y = p.y + state.dragOffset.y;
      state.nodes[i].vx = 0;
      state.nodes[i].vy = 0;
    });

    const stop = () => {
      if (state.dragging >= 0) {
        save(KEY.layout, state.nodes.map((p) => ({ x: p.x, y: p.y })));
      }
      state.dragging = -1;
    };

    els.canvas.addEventListener("pointerup", (ev) => {
      stop();
      const p = pos(ev);
      const dist = Math.hypot(p.x - state.down.x, p.y - state.down.y);
      const elapsed = performance.now() - state.down.t;
      if (dist > 6 || elapsed > 600) return;
      const idx = pickNode(state.nodes, p.x, p.y);
      if (idx < 0) return;

      // click action
      if (state.interaction === "pick" && controllerForStep(state.round.step) === "user") {
        pushPick(idx);
        playTone(600 + idx * 12, 0.06, "sine", 0.03);
        setInteraction("edit", true);
        advanceAuto();
        return;
      }

      // edit action
      if (state.edgeSource < 0) {
        setEdgeSource(idx);
        playTone(520, 0.04, "triangle", 0.02);
      } else {
        const i = state.edgeSource;
        toggleEdge(i, idx);
        clearEdgeTool();
      }
    });

    els.canvas.addEventListener("pointercancel", stop);
    els.canvas.addEventListener("dblclick", (ev) => {
      const p = pos(ev);
      const idx = pickNode(state.nodes, p.x, p.y);
      if (idx >= 0) toggleLoop(idx);
    });

    els.canvas.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      clearEdgeTool();
    });
  }

  function hookControls() {
    setN(state.n);

    els.n.addEventListener("input", () => {
      const v = clamp(Number(els.n.value) || 7, 3, 10);
      setN(v);
      rebuildLayout();
      newRelation(false);
      newRound();
    });

    els.randomRel.addEventListener("click", () => {
      newRelation(true);
      newRound();
    });

    els.clearRel.addEventListener("click", () => {
      newRelation(false);
      newRound();
    });

    els.shuffle.addEventListener("click", () => {
      rebuildLayout();
      setStatus("Shuffled", "muted");
    });

    els.newRound.addEventListener("click", () => {
      newRound();
    });

    els.resetMoves.addEventListener("click", () => {
      resetMoves();
    });

    els.modeEdit.addEventListener("click", () => setInteraction("edit"));
    els.modePick.addEventListener("click", () => setInteraction("pick"));

    // formula picker
    els.formula.innerHTML = "";
    for (const f of FORMULAS) {
      const opt = document.createElement("option");
      opt.value = f.id;
      opt.textContent = f.name;
      els.formula.appendChild(opt);
    }
    els.formula.value = state.formulaId;
    els.formula.addEventListener("change", () => setFormula(els.formula.value));

    // play mode picker
    const radios = Array.from(document.querySelectorAll('input[name="mode"]'));
    for (const r of radios) {
      if (r instanceof HTMLInputElement && r.value === state.playMode) r.checked = true;
      r.addEventListener("change", () => {
        if (!(r instanceof HTMLInputElement)) return;
        if (!r.checked) return;
        setPlayMode(r.value);
      });
    }
  }

  function hookResize() {
    const onResize = () => {
      state.ctx = resizeCanvas();
      const { w, h } = getCanvasSize();
      for (const n of state.nodes) {
        n.x = clamp(n.x, 22, w - 22);
        n.y = clamp(n.y, 22, h - 22);
        n.vx *= 0.2;
        n.vy *= 0.2;
      }
    };
    window.addEventListener("resize", onResize, { passive: true });
  }

  function init() {
    state.ctx = resizeCanvas();
    if (!FORMULA_BY_ID.has(state.formulaId)) {
      state.formulaId = FORMULAS[0].id;
      save(KEY.formula, state.formulaId);
    }
    const savedRel = load(KEY.rel, null);
    state.R =
      Array.isArray(savedRel) && savedRel.length === state.n ? savedRel : makeRandomRel(state.n, state.rng);
    if (!loadLayout()) rebuildLayout();

    const persistedInteraction = load("d51-ing.qd.interaction", "edit");
    setInteraction(persistedInteraction === "pick" ? "pick" : "edit", true);

    hookControls();
    hookCanvas();
    hookResize();
    renderFormula();
    newRound();
    requestAnimationFrame(tick);
  }

  init();
})();
