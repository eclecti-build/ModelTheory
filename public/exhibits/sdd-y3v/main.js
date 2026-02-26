(() => {
  "use strict";

  const $ = (id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing element #${id}`);
    return el;
  };

  const canvas = $("c");
  const ctx = canvas.getContext("2d", { alpha: false });

  const ui = {
    mode: $("mode"),
    size: $("size"),
    sizeVal: $("sizeVal"),
    density: $("density"),
    densityVal: $("densityVal"),
    axRefl: $("axRefl"),
    axSym: $("axSym"),
    axTrans: $("axTrans"),
    btnResample: $("btnResample"),
    btnClear: $("btnClear"),
    stats: $("stats"),
    panelGraph: $("panelGraph"),
    panelSentences: $("panelSentences"),
    sentList: $("sentList"),
    sentDetails: $("sentDetails"),
    btnNewSentences: $("btnNewSentences"),
    btnHelp: $("btnHelp"),
    btnCloseHelp: $("btnCloseHelp"),
    help: $("help"),
  };

  const STORAGE_KEY = "sdd-y3v:v1";

  const state = {
    n: 8,
    density: 22,
    R: new Uint8Array(8 * 8),
    axioms: { refl: false, sym: false, trans: false },
    mode: "graph",
    armed: -1,
    hover: -1,
    downAt: null,
    sentences: [],
    selectedSentence: 0,
    time: 0,
    seed: 0x12345678 >>> 0,
    dirty: false,
  };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function sym(i) {
    const letters = "abcdefghijklmnopqrstuvwxyz";
    if (i < letters.length) return letters[i];
    return `a${i}`;
  }

  function idx(i, j) {
    return i * state.n + j;
  }

  function getR(i, j) {
    return state.R[idx(i, j)] === 1;
  }

  function setR(i, j, v) {
    state.R[idx(i, j)] = v ? 1 : 0;
    state.dirty = true;
  }

  function clearR() {
    state.R.fill(0);
    state.armed = -1;
    state.dirty = true;
  }

  function randomizeR() {
    const rng = mulberry32((state.seed = (state.seed + 0x9e3779b9) >>> 0));
    const p = clamp(state.density / 100, 0, 1);
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        state.R[idx(i, j)] = rng() < p ? 1 : 0;
      }
    }
    state.armed = -1;
    state.dirty = true;
    applyAxioms();
  }

  function applyAxioms() {
    if (state.axioms.refl) {
      for (let i = 0; i < state.n; i++) state.R[idx(i, i)] = 1;
    }

    if (state.axioms.sym) {
      for (let i = 0; i < state.n; i++) {
        for (let j = i + 1; j < state.n; j++) {
          const v = state.R[idx(i, j)] | state.R[idx(j, i)];
          state.R[idx(i, j)] = v;
          state.R[idx(j, i)] = v;
        }
      }
    }

    if (state.axioms.trans) {
      // Floyd-Warshall transitive closure
      for (let k = 0; k < state.n; k++) {
        for (let i = 0; i < state.n; i++) {
          if (state.R[idx(i, k)] === 0) continue;
          for (let j = 0; j < state.n; j++) {
            if (state.R[idx(k, j)] === 0) continue;
            state.R[idx(i, j)] = 1;
          }
        }
      }
    }
  }

  function computeViolations() {
    let missingDiag = 0;
    let symMismatch = 0;
    let transViol = 0;
    let transSample = null;

    for (let i = 0; i < state.n; i++) {
      if (!getR(i, i)) missingDiag++;
    }

    for (let i = 0; i < state.n; i++) {
      for (let j = i + 1; j < state.n; j++) {
        if (getR(i, j) !== getR(j, i)) symMismatch++;
      }
    }

    for (let x = 0; x < state.n; x++) {
      for (let y = 0; y < state.n; y++) {
        if (!getR(x, y)) continue;
        for (let z = 0; z < state.n; z++) {
          if (!getR(y, z)) continue;
          if (!getR(x, z)) {
            transViol++;
            if (!transSample) transSample = { x, y, z };
          }
        }
      }
    }

    return { missingDiag, symMismatch, transViol, transSample };
  }

  function countEdges() {
    let e = 0;
    for (let i = 0; i < state.R.length; i++) e += state.R[i];
    return e;
  }

  function syncUIFromState() {
    ui.size.value = String(state.n);
    ui.sizeVal.textContent = String(state.n);

    ui.density.value = String(state.density);
    ui.densityVal.textContent = `${state.density}%`;

    ui.axRefl.checked = state.axioms.refl;
    ui.axSym.checked = state.axioms.sym;
    ui.axTrans.checked = state.axioms.trans;

    ui.mode.value = state.mode;
    setMode(state.mode);
  }

  function setMode(mode) {
    state.mode = mode === "sentences" ? "sentences" : "graph";
    const isSent = state.mode === "sentences";
    ui.panelGraph.hidden = isSent;
    ui.panelSentences.hidden = !isSent;
    ui.btnNewSentences.hidden = !isSent;
    state.dirty = true;
  }

  function resize() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
    }
  }

  function nodePositions(t) {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const cx = w * 0.6;
    const cy = h * 0.56;
    const r = Math.max(120, Math.min(w, h) * 0.34);
    const jitter = Math.min(9, r * 0.03);
    const out = [];
    for (let i = 0; i < state.n; i++) {
      const a = (i / state.n) * Math.PI * 2 - Math.PI / 2;
      const j = (Math.sin(t * 0.6 + i * 1.7) + Math.cos(t * 0.9 + i * 2.1)) * 0.5;
      out.push({
        x: cx + Math.cos(a) * (r + j * jitter),
        y: cy + Math.sin(a) * (r + j * jitter),
      });
    }
    return out;
  }

  function drawArrow(x1, y1, x2, y2, col, width, highlight) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const d = Math.hypot(dx, dy);
    if (d < 0.0001) return;
    const ux = dx / d;
    const uy = dy / d;
    const pad = 16;
    const sx = x1 + ux * pad;
    const sy = y1 + uy * pad;
    const ex = x2 - ux * pad;
    const ey = y2 - uy * pad;

    ctx.strokeStyle = col;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const ah = highlight ? 9 : 7;
    const aw = highlight ? 6 : 5;
    const px = -uy;
    const py = ux;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - ux * ah + px * aw, ey - uy * ah + py * aw);
    ctx.lineTo(ex - ux * ah - px * aw, ey - uy * ah - py * aw);
    ctx.closePath();
    ctx.fill();
  }

  function drawLoop(x, y, col, width, highlight) {
    ctx.strokeStyle = col;
    ctx.lineWidth = width;
    const rr = highlight ? 18 : 15;
    ctx.beginPath();
    ctx.arc(x + 10, y - 10, rr, Math.PI * 0.2, Math.PI * 1.7);
    ctx.stroke();
  }

  function draw() {
    resize();
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;

    ctx.fillStyle = "#070712";
    ctx.fillRect(0, 0, w, h);

    const pos = nodePositions(state.time);

    const hover = state.hover;
    const armed = state.armed;

    // edges
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        if (!getR(i, j)) continue;
        const p1 = pos[i];
        const p2 = pos[j];
        const isSelf = i === j;
        const isHot =
          (armed >= 0 && (i === armed || j === armed)) || (hover >= 0 && (i === hover || j === hover));

        const baseA = isHot ? 0.95 : 0.55;
        const col = `rgba(140, 185, 255, ${baseA})`;
        const width = isHot ? 2.1 : 1.3;

        if (isSelf) drawLoop(p1.x, p1.y, col, width, isHot);
        else drawArrow(p1.x, p1.y, p2.x, p2.y, col, width, isHot);
      }
    }

    // nodes
    for (let i = 0; i < state.n; i++) {
      const p = pos[i];
      const r = i === armed ? 15 : 13;
      const isHover = i === hover;
      ctx.fillStyle = i === armed ? "rgba(255, 210, 120, 0.92)" : "rgba(230, 230, 245, 0.88)";
      ctx.strokeStyle = isHover
        ? "rgba(120, 170, 255, 0.95)"
        : "rgba(160, 160, 220, 0.35)";
      ctx.lineWidth = isHover ? 2.5 : 1.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#0b0b16";
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sym(i), p.x, p.y + 0.2);
    }

    // small legend on canvas
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
    ctx.fillStyle = "rgba(230,230,245,0.65)";
    const ax = state.axioms;
    const aText = `axioms: ${ax.refl ? "refl" : "no-refl"}, ${ax.sym ? "sym" : "no-sym"}, ${
      ax.trans ? "trans" : "no-trans"
    }`;
    const armText = armed >= 0 ? `armed: ${sym(armed)}` : "armed: none";
    ctx.fillText(`${armText}\n${aText}`, 18, h - 44);
  }

  function pickNode(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const pos = nodePositions(state.time);
    let best = -1;
    let bd = Infinity;
    for (let i = 0; i < state.n; i++) {
      const dx = pos[i].x - x;
      const dy = pos[i].y - y;
      const d = Math.hypot(dx, dy);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    if (bd < 22) return best;
    return -1;
  }

  function onPointerMove(e) {
    if (e.pointerType === "mouse") canvas.style.cursor = "default";
    const h = pickNode(e.clientX, e.clientY);
    state.hover = h;
    if (e.pointerType === "mouse") canvas.style.cursor = h >= 0 ? "pointer" : "default";
  }

  function onPointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    state.downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
  }

  function toggleEdge(a, b, bothWays) {
    const cur = getR(a, b);
    setR(a, b, !cur);
    if (bothWays) setR(b, a, !cur);
    applyAxioms();
    rerenderSentences();
  }

  function onPointerUp(e) {
    const down = state.downAt;
    state.downAt = null;
    if (!down) return;
    const dt = performance.now() - down.t;
    const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    if (dt > 700 || dist > 18) return;

    const h = pickNode(e.clientX, e.clientY);
    if (h < 0) {
      state.armed = -1;
      return;
    }

    if (state.armed < 0) {
      state.armed = h;
      return;
    }

    toggleEdge(state.armed, h, !!e.shiftKey);
  }

  function showHelp(show) {
    ui.help.hidden = !show;
    ui.btnHelp.setAttribute("aria-expanded", show ? "true" : "false");
  }

  // Sentence machinery
  function rel(a, b) {
    return { type: "rel", a, b };
  }
  function eq(a, b) {
    return { type: "eq", a, b };
  }
  function not(x) {
    return { type: "not", x };
  }
  function and(a, b) {
    return { type: "and", a, b };
  }
  function or(a, b) {
    return { type: "or", a, b };
  }
  function imp(a, b) {
    return { type: "imp", a, b };
  }
  function forall(v, x) {
    return { type: "forall", v, x };
  }
  function exists(v, x) {
    return { type: "exists", v, x };
  }

  function pretty(n) {
    switch (n.type) {
      case "rel":
        return `R(${n.a},${n.b})`;
      case "eq":
        return `${n.a}=${n.b}`;
      case "not":
        return `¬(${pretty(n.x)})`;
      case "and":
        return `(${pretty(n.a)} ∧ ${pretty(n.b)})`;
      case "or":
        return `(${pretty(n.a)} ∨ ${pretty(n.b)})`;
      case "imp":
        return `(${pretty(n.a)} → ${pretty(n.b)})`;
      case "forall":
        return `∀${n.v} ${pretty(n.x)}`;
      case "exists":
        return `∃${n.v} ${pretty(n.x)}`;
      default:
        return "?";
    }
  }

  function evalNode(n, env) {
    switch (n.type) {
      case "rel": {
        const i = env[n.a];
        const j = env[n.b];
        const v = getR(i, j);
        const msg = `R(${sym(i)},${sym(j)}) is ${v ? "true" : "false"}`;
        return { value: v, trace: msg };
      }
      case "eq": {
        const i = env[n.a];
        const j = env[n.b];
        const v = i === j;
        const msg = `${sym(i)} ${v ? "=" : "≠"} ${sym(j)}`;
        return { value: v, trace: msg };
      }
      case "not": {
        const r = evalNode(n.x, env);
        return { value: !r.value, trace: r.trace };
      }
      case "and": {
        const ra = evalNode(n.a, env);
        if (!ra.value) return ra;
        const rb = evalNode(n.b, env);
        if (!rb.value) return rb;
        return { value: true, trace: ra.trace };
      }
      case "or": {
        const ra = evalNode(n.a, env);
        if (ra.value) return ra;
        const rb = evalNode(n.b, env);
        if (rb.value) return rb;
        return { value: false, trace: `${ra.trace}; ${rb.trace}` };
      }
      case "imp": {
        const ra = evalNode(n.a, env);
        if (!ra.value) return { value: true, trace: ra.trace };
        const rb = evalNode(n.b, env);
        if (rb.value) return rb;
        return { value: false, trace: `premise holds but ${rb.trace}` };
      }
      case "forall": {
        const prev = env[n.v];
        for (let i = 0; i < state.n; i++) {
          env[n.v] = i;
          const r = evalNode(n.x, env);
          if (!r.value) {
            if (prev === undefined) delete env[n.v];
            else env[n.v] = prev;
            return { value: false, trace: `${n.v}=${sym(i)} makes it fail: ${r.trace}` };
          }
        }
        if (prev === undefined) delete env[n.v];
        else env[n.v] = prev;
        return { value: true, trace: `checked all ${state.n} elements` };
      }
      case "exists": {
        const prev = env[n.v];
        for (let i = 0; i < state.n; i++) {
          env[n.v] = i;
          const r = evalNode(n.x, env);
          if (r.value) {
            if (prev === undefined) delete env[n.v];
            else env[n.v] = prev;
            return { value: true, trace: `${n.v}=${sym(i)} works: ${r.trace}` };
          }
        }
        if (prev === undefined) delete env[n.v];
        else env[n.v] = prev;
        return { value: false, trace: `no value for ${n.v} works` };
      }
      default:
        return { value: false, trace: "unknown node" };
    }
  }

  function baseSentencePool() {
    const x = "x",
      y = "y",
      z = "z";
    return [
      forall(x, exists(y, rel(x, y))),
      forall(x, exists(y, rel(y, x))),
      forall(x, rel(x, x)),
      exists(x, forall(y, rel(x, y))),
      exists(x, forall(y, rel(y, x))),
      forall(x, forall(y, imp(rel(x, y), rel(y, y)))),
      forall(x, forall(y, imp(rel(x, y), rel(y, x)))),
      forall(x, forall(y, forall(z, imp(and(rel(x, y), rel(y, z)), rel(x, z))))),
      exists(x, exists(y, and(and(not(eq(x, y)), rel(x, y)), not(rel(y, x))))),
      forall(x, exists(y, or(eq(x, y), rel(x, y)))),
    ];
  }

  function shuffleInPlace(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
  }

  function cloneNode(n) {
    switch (n.type) {
      case "rel":
        return rel(n.a, n.b);
      case "eq":
        return eq(n.a, n.b);
      case "not":
        return not(cloneNode(n.x));
      case "and":
        return and(cloneNode(n.a), cloneNode(n.b));
      case "or":
        return or(cloneNode(n.a), cloneNode(n.b));
      case "imp":
        return imp(cloneNode(n.a), cloneNode(n.b));
      case "forall":
        return forall(n.v, cloneNode(n.x));
      case "exists":
        return exists(n.v, cloneNode(n.x));
      default:
        return n;
    }
  }

  function maybeNegate(n, rng) {
    if (rng() < 0.22) return not(n);
    return n;
  }

  function generateSentences() {
    const rng = mulberry32((state.seed = (state.seed + 0x7f4a7c15) >>> 0));
    const pool = baseSentencePool().map((n) => maybeNegate(cloneNode(n), rng));
    shuffleInPlace(pool, rng);
    state.sentences = pool.slice(0, 8).map((node, i) => ({
      id: `s${i}`,
      node,
      text: pretty(node),
      value: null,
      trace: "",
    }));
    state.selectedSentence = 0;
  }

  function rerenderSentences() {
    if (state.mode !== "sentences") return;
    const env = Object.create(null);
    for (const s of state.sentences) {
      const r = evalNode(s.node, env);
      s.value = !!r.value;
      s.trace = r.trace || "";
    }
    renderSentenceList();
    renderSentenceDetails();
  }

  function renderSentenceList() {
    ui.sentList.innerHTML = "";
    state.sentences.forEach((s, i) => {
      const row = document.createElement("div");
      row.className = `sentRow ${i === state.selectedSentence ? "active" : ""}`;
      row.setAttribute("role", "listitem");
      row.tabIndex = 0;
      row.addEventListener("click", () => {
        state.selectedSentence = i;
        renderSentenceList();
        renderSentenceDetails();
      });
      row.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          state.selectedSentence = i;
          renderSentenceList();
          renderSentenceDetails();
        }
      });

      const dot = document.createElement("div");
      dot.className = `dot ${s.value === null ? "" : s.value ? "true" : "false"}`;
      row.appendChild(dot);

      const text = document.createElement("div");
      text.className = "sentText";
      text.textContent = s.text;
      row.appendChild(text);
      ui.sentList.appendChild(row);
    });
  }

  function renderSentenceDetails() {
    const s = state.sentences[state.selectedSentence];
    if (!s) {
      ui.sentDetails.textContent = "";
      return;
    }
    const val = s.value === null ? "?" : s.value ? "true" : "false";
    ui.sentDetails.innerHTML = "";

    const h = document.createElement("div");
    h.className = "mono";
    h.textContent = `Selected: ${val}`;
    ui.sentDetails.appendChild(h);

    const p = document.createElement("div");
    p.style.marginTop = "6px";
    p.textContent = s.trace ? `Reason: ${s.trace}` : "Reason: (no trace)";
    ui.sentDetails.appendChild(p);
  }

  function updateStatsText() {
    const e = countEdges();
    const possible = state.n * state.n;
    const v = computeViolations();
    const armed = state.armed >= 0 ? sym(state.armed) : "none";
    const bits = [];
    bits.push(`n=${state.n}`);
    bits.push(`edges ${e}/${possible}`);
    bits.push(`armed ${armed}`);
    bits.push(`violations diag:${v.missingDiag}, sym:${v.symMismatch}, trans:${v.transViol}`);
    if (v.transSample) {
      bits.push(`sample ${sym(v.transSample.x)}→${sym(v.transSample.y)}→${sym(v.transSample.z)} but no ${sym(v.transSample.x)}→${sym(v.transSample.z)}`);
    }
    ui.stats.textContent = bits.join(" | ");
  }

  let saveTimer = null;
  function scheduleSave() {
    if (!state.dirty) return;
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      if (!state.dirty) return;
      state.dirty = false;
      try {
        const payload = {
          n: state.n,
          density: state.density,
          axioms: state.axioms,
          mode: state.mode,
          armed: state.armed,
          seed: state.seed,
          R: Array.from(state.R).join(""),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // ignore storage failures
      }
    }, 250);
  }

  function tryLoad() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") return false;
      const n = Number(data.n);
      if (!Number.isFinite(n) || n < 2 || n > 16) return false;

      state.n = n | 0;
      state.density = clamp(Number(data.density) || 22, 0, 100);
      state.axioms = {
        refl: !!(data.axioms && data.axioms.refl),
        sym: !!(data.axioms && data.axioms.sym),
        trans: !!(data.axioms && data.axioms.trans),
      };
      state.mode = data.mode === "sentences" ? "sentences" : "graph";
      state.armed = Number.isFinite(Number(data.armed)) ? clamp(data.armed | 0, -1, state.n - 1) : -1;
      state.seed = (Number(data.seed) >>> 0) || state.seed;

      const Rstr = typeof data.R === "string" ? data.R : "";
      const expected = state.n * state.n;
      state.R = new Uint8Array(expected);
      if (Rstr.length === expected) {
        for (let i = 0; i < expected; i++) state.R[i] = Rstr.charCodeAt(i) === 49 ? 1 : 0;
      }
      applyAxioms();
      return true;
    } catch {
      return false;
    }
  }

  function setN(n) {
    state.n = clamp(n | 0, 2, 16);
    state.R = new Uint8Array(state.n * state.n);
    state.armed = -1;
    randomizeR();
    generateSentences();
    rerenderSentences();
    state.dirty = true;
  }

  // Wire UI
  ui.mode.addEventListener("change", () => {
    setMode(ui.mode.value);
    rerenderSentences();
    state.dirty = true;
  });

  ui.size.addEventListener("input", () => {
    const n = Number(ui.size.value) | 0;
    ui.sizeVal.textContent = String(n);
  });
  ui.size.addEventListener("change", () => {
    setN(Number(ui.size.value) | 0);
  });

  ui.density.addEventListener("input", () => {
    const d = clamp(Number(ui.density.value) || 0, 0, 100);
    ui.densityVal.textContent = `${d}%`;
  });
  ui.density.addEventListener("change", () => {
    state.density = clamp(Number(ui.density.value) || 0, 0, 100);
    randomizeR();
    rerenderSentences();
    state.dirty = true;
  });

  ui.axRefl.addEventListener("change", () => {
    state.axioms.refl = ui.axRefl.checked;
    applyAxioms();
    rerenderSentences();
    state.dirty = true;
  });
  ui.axSym.addEventListener("change", () => {
    state.axioms.sym = ui.axSym.checked;
    applyAxioms();
    rerenderSentences();
    state.dirty = true;
  });
  ui.axTrans.addEventListener("change", () => {
    state.axioms.trans = ui.axTrans.checked;
    applyAxioms();
    rerenderSentences();
    state.dirty = true;
  });

  ui.btnResample.addEventListener("click", () => {
    randomizeR();
    rerenderSentences();
  });

  ui.btnClear.addEventListener("click", () => {
    clearR();
    applyAxioms();
    rerenderSentences();
  });

  ui.btnNewSentences.addEventListener("click", () => {
    generateSentences();
    rerenderSentences();
    state.dirty = true;
  });

  ui.btnHelp.addEventListener("click", () => showHelp(true));
  ui.btnCloseHelp.addEventListener("click", () => showHelp(false));
  ui.help.addEventListener("click", (e) => {
    if (e.target && e.target.classList && e.target.classList.contains("helpBackdrop")) showHelp(false);
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") showHelp(false);
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointerup", onPointerUp);
  window.addEventListener("resize", resize);

  // Init
  const loaded = tryLoad();
  if (!loaded) {
    setN(state.n);
  } else {
    generateSentences();
  }
  syncUIFromState();
  rerenderSentences();

  let last = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    state.time += dt;

    draw();
    updateStatsText();
    scheduleSave();

    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
