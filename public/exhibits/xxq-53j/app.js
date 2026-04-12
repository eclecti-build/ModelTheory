(() => {
  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#viz");
  const ctx = canvas.getContext("2d", { alpha: true, desynchronized: true });
  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

  const els = {
    nRange: $("#nRange"),
    nOut: $("#nOut"),
    pRow: $("#pRow"),
    rGridWrap: $("#rGridWrap"),
    formulas: $("#formulas"),
    results: $("#results"),
    score: $("#score"),
    randomBtn: $("#randomBtn"),
    resetBtn: $("#resetBtn"),
    clearPBtn: $("#clearPBtn"),
    clearRBtn: $("#clearRBtn"),
    examplesBtn: $("#examplesBtn"),
  };

  const LS_KEY = "xxq-53j:finite-model:v2";

  const state = {
    w: 0,
    h: 0,
    t: 0,
    n: 4,
    P: [],
    R: [],
    draggingFrom: null,
    pointer: { x: 0, y: 0, down: false },
    nodes: [],
    evalCache: { lines: [], results: [] },
    vibe: { target: 0.4, cur: 0.4 },
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function rand01() {
    return Math.random();
  }

  function randBool(p = 0.5) {
    return rand01() < p;
  }

  function initModel(n) {
    state.n = n;
    state.P = Array.from({ length: n }, () => false);
    state.R = Array.from({ length: n * n }, () => false);
    state.nodes = Array.from({ length: n }, () => ({ x: 0, y: 0, r: 12 }));
  }

  function idx(i, j) {
    return i * state.n + j;
  }

  function setR(i, j, v) {
    state.R[idx(i, j)] = !!v;
  }

  function toggleR(i, j) {
    setR(i, j, !state.R[idx(i, j)]);
  }

  function toggleP(i) {
    state.P[i] = !state.P[i];
  }

  function clearP() {
    state.P.fill(false);
  }

  function clearR() {
    state.R.fill(false);
  }

  function randomize() {
    for (let i = 0; i < state.n; i++) state.P[i] = randBool(0.45);
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        const p = i === j ? 0.18 : 0.28;
        setR(i, j, randBool(p));
      }
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    state.w = rect.width;
    state.h = rect.height;
    canvas.width = Math.floor(rect.width * DPR);
    canvas.height = Math.floor(rect.height * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function save() {
    const payload = {
      n: state.n,
      P: state.P,
      R: state.R,
      formulas: els.formulas.value,
    };
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(payload));
    } catch {
      /* ignore */
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return false;
      const v = JSON.parse(raw);
      if (!v || typeof v.n !== "number" || !Array.isArray(v.P) || !Array.isArray(v.R)) return false;
      const n = clamp(Math.floor(v.n), 2, 8);
      initModel(n);
      for (let i = 0; i < state.n; i++) state.P[i] = !!v.P[i];
      for (let k = 0; k < state.n * state.n; k++) state.R[k] = !!v.R[k];
      if (typeof v.formulas === "string") els.formulas.value = v.formulas;
      return true;
    } catch {
      return false;
    }
  }

  function setN(n) {
    const nn = clamp(Math.floor(n), 2, 8);
    initModel(nn);
    els.nRange.value = String(nn);
    els.nOut.value = String(nn);
    rebuildUI();
    evaluateAll();
    save();
  }

  function buildPRow() {
    els.pRow.innerHTML = "";
    for (let i = 0; i < state.n; i++) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chipBtn" + (state.P[i] ? " on" : "");
      b.setAttribute("aria-pressed", state.P[i] ? "true" : "false");
      b.dataset.i = String(i);
      b.innerHTML = `<span class="pill" aria-hidden="true"></span><span class="mono">${i}</span>`;
      b.addEventListener("click", () => {
        toggleP(i);
        rebuildUI({ pOnly: true });
        evaluateAll();
        save();
      });
      els.pRow.appendChild(b);
    }
  }

  function buildRGrid() {
    els.rGridWrap.innerHTML = "";
    const grid = document.createElement("div");
    grid.className = "matrix";
    grid.style.gridTemplateColumns = `repeat(${state.n + 1}, 34px)`;

    const corner = document.createElement("div");
    corner.className = "hdr";
    corner.textContent = "R";
    grid.appendChild(corner);

    for (let j = 0; j < state.n; j++) {
      const h = document.createElement("div");
      h.className = "hdr mono";
      h.textContent = String(j);
      grid.appendChild(h);
    }

    for (let i = 0; i < state.n; i++) {
      const h = document.createElement("div");
      h.className = "hdr mono";
      h.textContent = String(i);
      grid.appendChild(h);

      for (let j = 0; j < state.n; j++) {
        const c = document.createElement("button");
        c.type = "button";
        c.className = "cell" + (state.R[idx(i, j)] ? " on" : "");
        c.setAttribute("aria-pressed", state.R[idx(i, j)] ? "true" : "false");
        c.dataset.i = String(i);
        c.dataset.j = String(j);
        c.addEventListener("click", () => {
          toggleR(i, j);
          rebuildUI({ rOnly: true });
          evaluateAll();
          save();
        });
        grid.appendChild(c);
      }
    }

    els.rGridWrap.appendChild(grid);
  }

  function rebuildUI(opts = {}) {
    if (!opts.rOnly) buildPRow();
    if (!opts.pOnly) buildRGrid();
    els.nOut.value = String(state.n);
  }

  // --- Parsing ---
  function tokenize(input) {
    const s = input;
    let i = 0;
    const out = [];
    const push = (type, value, at) => out.push({ type, value, at });

    const isSpace = (c) => c === " " || c === "\n" || c === "\t" || c === "\r";
    const isAlpha = (c) => (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") || c === "_";
    const isAlnum = (c) => isAlpha(c) || (c >= "0" && c <= "9");

    while (i < s.length) {
      const c = s[i];
      if (isSpace(c)) {
        i++;
        continue;
      }
      const at = i;

      if (c === "-" && s[i + 1] === ">") {
        push("op", "->", at);
        i += 2;
        continue;
      }
      if (c === "&") {
        push("op", "&", at);
        i++;
        continue;
      }
      if (c === "|") {
        push("op", "|", at);
        i++;
        continue;
      }
      if (c === "!") {
        push("op", "!", at);
        i++;
        continue;
      }
      if (c === "=") {
        push("op", "=", at);
        i++;
        continue;
      }
      if (c === "(" || c === ")" || c === "," || c === ".") {
        push("punc", c, at);
        i++;
        continue;
      }
      if (c === "∀") {
        push("kw", "forall", at);
        i++;
        continue;
      }
      if (c === "∃") {
        push("kw", "exists", at);
        i++;
        continue;
      }
      if (isAlpha(c)) {
        let j = i + 1;
        while (j < s.length && isAlnum(s[j])) j++;
        const w = s.slice(i, j);
        const wl = w.toLowerCase();
        if (wl === "forall" || wl === "exists" || wl === "and" || wl === "or" || wl === "not") {
          push("kw", wl, at);
        } else if (wl === "true" || wl === "false") {
          push("const", wl, at);
        } else {
          push("id", w, at);
        }
        i = j;
        continue;
      }
      throw new Error(`Unexpected character "${c}" at ${at + 1}`);
    }
    return out;
  }

  function parseFormula(input) {
    const toks = tokenize(input);
    let p = 0;
    const peek = () => toks[p] || null;
    const eat = () => toks[p++] || null;
    const expect = (type, value = null) => {
      const t = eat();
      if (!t || t.type !== type || (value !== null && t.value !== value)) {
        const got = t ? `${t.type} "${t.value}"` : "end of input";
        const want = value !== null ? `${type} "${value}"` : type;
        throw new Error(`Expected ${want}, got ${got}`);
      }
      return t;
    };

    const isKw = (v) => {
      const t = peek();
      return t && t.type === "kw" && t.value === v;
    };
    const isOp = (v) => {
      const t = peek();
      return t && t.type === "op" && t.value === v;
    };
    const isPunc = (v) => {
      const t = peek();
      return t && t.type === "punc" && t.value === v;
    };

    function parseImp() {
      let left = parseOr();
      while (isOp("->")) {
        eat();
        const right = parseImp();
        left = { type: "imp", left, right };
      }
      return left;
    }

    function parseOr() {
      let left = parseAnd();
      while (isKw("or") || isOp("|")) {
        eat();
        const right = parseAnd();
        left = { type: "or", left, right };
      }
      return left;
    }

    function parseAnd() {
      let left = parseUnary();
      while (isKw("and") || isOp("&")) {
        eat();
        const right = parseUnary();
        left = { type: "and", left, right };
      }
      return left;
    }

    function parseUnary() {
      if (isKw("not") || isOp("!")) {
        eat();
        return { type: "not", expr: parseUnary() };
      }
      if (isKw("forall") || isKw("exists")) {
        const q = eat().value;
        const v = expect("id").value;
        if (isPunc(".")) eat();
        const body = parseUnaryOrGrouped();
        return { type: q, v, body };
      }
      return parseAtom();
    }

    function parseUnaryOrGrouped() {
      if (isPunc("(")) return parseAtom();
      return parseImp();
    }

    function parseAtom() {
      if (isPunc("(")) {
        eat();
        const f = parseImp();
        expect("punc", ")");
        return f;
      }
      const t = peek();
      if (!t) throw new Error("Unexpected end of input");
      if (t.type === "const") {
        eat();
        return { type: "const", value: t.value === "true" };
      }
      if (t.type !== "id") throw new Error(`Expected identifier, got ${t.type} "${t.value}"`);

      const name = eat().value;
      if (isPunc("(")) {
        eat();
        const args = [];
        if (!isPunc(")")) {
          args.push(expect("id").value);
          while (isPunc(",")) {
            eat();
            args.push(expect("id").value);
          }
        }
        expect("punc", ")");
        return { type: "pred", name, args };
      }
      if (isOp("=")) {
        eat();
        const rhs = expect("id").value;
        return { type: "eq", left: name, right: rhs };
      }
      throw new Error(`Expected "(...)" or "= ..." after "${name}"`);
    }

    const ast = parseImp();
    if (p !== toks.length) {
      const t = toks[p];
      throw new Error(`Unexpected token "${t.value}"`);
    }
    return ast;
  }

  function freeVars(ast) {
    const free = new Set();
    function walk(node, bound) {
      switch (node.type) {
        case "const":
          return;
        case "pred":
          for (const a of node.args) if (!bound.has(a)) free.add(a);
          return;
        case "eq":
          if (!bound.has(node.left)) free.add(node.left);
          if (!bound.has(node.right)) free.add(node.right);
          return;
        case "not":
          walk(node.expr, bound);
          return;
        case "and":
        case "or":
        case "imp":
          walk(node.left, bound);
          walk(node.right, bound);
          return;
        case "forall":
        case "exists": {
          const nb = new Set(bound);
          nb.add(node.v);
          walk(node.body, nb);
          return;
        }
        default:
          throw new Error(`Unknown AST node "${node.type}"`);
      }
    }
    walk(ast, new Set());
    return Array.from(free).sort();
  }

  function evalFormula(ast, env) {
    const n = state.n;
    switch (ast.type) {
      case "const":
        return ast.value;
      case "pred": {
        const name = ast.name;
        if (name === "P") {
          if (ast.args.length !== 1) throw new Error("P expects 1 argument");
          const x = env[ast.args[0]];
          if (x == null) throw new Error(`Unbound variable "${ast.args[0]}"`);
          return !!state.P[x];
        }
        if (name === "R") {
          if (ast.args.length !== 2) throw new Error("R expects 2 arguments");
          const a = env[ast.args[0]];
          const b = env[ast.args[1]];
          if (a == null) throw new Error(`Unbound variable "${ast.args[0]}"`);
          if (b == null) throw new Error(`Unbound variable "${ast.args[1]}"`);
          return !!state.R[a * n + b];
        }
        throw new Error(`Unknown predicate "${name}" (use P or R)`);
      }
      case "eq": {
        const a = env[ast.left];
        const b = env[ast.right];
        if (a == null) throw new Error(`Unbound variable "${ast.left}"`);
        if (b == null) throw new Error(`Unbound variable "${ast.right}"`);
        return a === b;
      }
      case "not":
        return !evalFormula(ast.expr, env);
      case "and": {
        const l = evalFormula(ast.left, env);
        return l ? evalFormula(ast.right, env) : false;
      }
      case "or": {
        const l = evalFormula(ast.left, env);
        return l ? true : evalFormula(ast.right, env);
      }
      case "imp": {
        const l = evalFormula(ast.left, env);
        return !l ? true : evalFormula(ast.right, env);
      }
      case "forall": {
        for (let i = 0; i < n; i++) {
          env[ast.v] = i;
          if (!evalFormula(ast.body, env)) return false;
        }
        return true;
      }
      case "exists": {
        for (let i = 0; i < n; i++) {
          env[ast.v] = i;
          if (evalFormula(ast.body, env)) return true;
        }
        return false;
      }
      default:
        throw new Error(`Unknown AST node "${ast.type}"`);
    }
  }

  function splitLines(s) {
    return s
      .split(/\r?\n/g)
      .map((x) => x.trim())
      .filter((x) => x.length > 0 && !x.startsWith("#"));
  }

  function evaluateAll() {
    const lines = splitLines(els.formulas.value);
    const res = [];

    let ok = 0;
    for (const line of lines) {
      try {
        const ast = parseFormula(line);
        const fv = freeVars(ast);
        if (fv.length) {
          res.push({ kind: "err", line, msg: `Free variables: ${fv.join(", ")}` });
          continue;
        }
        const env = Object.create(null);
        const v = evalFormula(ast, env);
        res.push({ kind: v ? "true" : "false", line, msg: v ? "true" : "false" });
        if (v) ok++;
      } catch (e) {
        res.push({ kind: "err", line, msg: e instanceof Error ? e.message : String(e) });
      }
    }

    const total = lines.length;
    els.score.textContent = `${ok}/${total} true`;
    state.vibe.target = total === 0 ? 0.4 : clamp(ok / total, 0.05, 0.95);

    renderResults(res);
    state.evalCache = { lines, results: res };
  }

  function badge(kind) {
    const label = kind === "true" ? "true" : kind === "false" ? "false" : "error";
    const cls = kind === "true" ? "true" : kind === "false" ? "false" : "err";
    return `<span class="badge ${cls}"><span class="pip" aria-hidden="true"></span>${label}</span>`;
  }

  function renderResults(items) {
    els.results.innerHTML = "";
    for (const it of items) {
      const li = document.createElement("li");
      li.className = "resRow";
      li.innerHTML = `
        <div class="resTop">
          <div class="line mono">${escapeHtml(it.line)}</div>
          ${badge(it.kind)}
        </div>
        <div class="msg">${escapeHtml(it.msg)}</div>
      `;
      els.results.appendChild(li);
    }
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => {
      if (c === "&") return "&amp;";
      if (c === "<") return "&lt;";
      if (c === ">") return "&gt;";
      if (c === '"') return "&quot;";
      return "&#39;";
    });
  }

  // --- Canvas viz ---
  function layoutNodes() {
    const n = state.n;
    const cx = state.w * 0.5;
    const cy = state.h * 0.5;
    const rBase = Math.max(110, Math.min(state.w, state.h) * 0.34);
    const nodeR = clamp(Math.min(state.w, state.h) * 0.028, 10, 16);

    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const breathe = 1 + Math.sin(state.t * 0.0012 + i * 1.7) * 0.015;
      const rx = rBase * breathe;
      const x = cx + Math.cos(a) * rx;
      const y = cy + Math.sin(a) * rx;
      state.nodes[i].x = x;
      state.nodes[i].y = y;
      state.nodes[i].r = nodeR;
    }
  }

  function drawBackground() {
    const v = state.vibe.cur;
    const g = ctx.createRadialGradient(state.w * 0.35, state.h * 0.25, 40, state.w * 0.5, state.h * 0.5, Math.max(state.w, state.h));
    const a1 = 0.05 + v * 0.18;
    const a2 = 0.04 + (1 - v) * 0.16;
    g.addColorStop(0, `rgba(120,225,255,${a1})`);
    g.addColorStop(0.5, `rgba(176,126,255,${a2})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = "#0a0d14";
    ctx.fillRect(0, 0, state.w, state.h);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, state.w, state.h);
  }

  function drawArrow(x1, y1, x2, y2, color, alpha) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) return;
    const ux = dx / d;
    const uy = dy / d;

    const pad = 18;
    const sx = x1 + ux * pad;
    const sy = y1 + uy * pad;
    const ex = x2 - ux * pad;
    const ey = y2 - uy * pad;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";

    ctx.beginPath();
    const bend = 0.18;
    const mx = (sx + ex) * 0.5;
    const my = (sy + ey) * 0.5;
    const nx = -uy;
    const ny = ux;
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(mx + nx * d * bend, my + ny * d * bend, ex, ey);
    ctx.stroke();

    const ah = 9;
    const aw = 7;
    const ax = ex;
    const ay = ey;
    const bx = ax - ux * ah + (-uy) * aw;
    const by = ay - uy * ah + ux * aw;
    const cxp = ax - ux * ah - (-uy) * aw;
    const cyp = ay - uy * ah - ux * aw;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.lineTo(cxp, cyp);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawEdges() {
    const n = state.n;
    const v = state.vibe.cur;
    const cOn = `rgba(120,225,255,${0.18 + v * 0.22})`;
    const cLoop = `rgba(176,126,255,${0.18 + (1 - v) * 0.22})`;

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!state.R[idx(i, j)]) continue;
        const a = state.nodes[i];
        const b = state.nodes[j];
        if (i === j) {
          ctx.save();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = cLoop;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(a.x + 16, a.y - 16, 14, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else {
          drawArrow(a.x, a.y, b.x, b.y, cOn, 1);
        }
      }
    }
  }

  function drawNodes() {
    for (let i = 0; i < state.n; i++) {
      const n = state.nodes[i];
      const on = state.P[i];

      ctx.save();
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r + 7, 0, Math.PI * 2);
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = on ? "rgba(124,255,201,1)" : "rgba(234,240,255,1)";
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = on ? "rgba(124,255,201,0.96)" : "rgba(234,240,255,0.86)";
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(10,13,20,0.95)";
      ctx.fillText(String(i), n.x, n.y);
      ctx.restore();
    }
  }

  function hitNode(x, y) {
    for (let i = 0; i < state.n; i++) {
      const n = state.nodes[i];
      const d = Math.hypot(x - n.x, y - n.y);
      if (d <= n.r + 8) return i;
    }
    return null;
  }

  function frame(t) {
    state.t = t;
    state.vibe.cur += (state.vibe.target - state.vibe.cur) * 0.04;
    layoutNodes();
    drawBackground();
    drawEdges();
    drawNodes();
    requestAnimationFrame(frame);
  }

  // --- Pointer interaction on canvas ---
  function pointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (rect.width ? state.w / rect.width : 1),
      y: (e.clientY - rect.top) * (rect.height ? state.h / rect.height : 1),
    };
  }

  function onPointerDown(e) {
    const p = pointerPos(e);
    state.pointer = { x: p.x, y: p.y, down: true };
    const h = hitNode(p.x, p.y);
    state.draggingFrom = h;
  }

  function onPointerMove(e) {
    const p = pointerPos(e);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
  }

  function onPointerUp(e) {
    const p = pointerPos(e);
    state.pointer.down = false;
    const from = state.draggingFrom;
    state.draggingFrom = null;
    if (from == null) return;
    const to = hitNode(p.x, p.y);
    if (to == null) return;
    if (to === from) {
      toggleP(from);
      rebuildUI({ pOnly: true });
    } else {
      toggleR(from, to);
      rebuildUI({ rOnly: true });
    }
    evaluateAll();
    save();
  }

  function installHandlers() {
    els.nRange.addEventListener("input", () => setN(Number(els.nRange.value)));
    els.formulas.addEventListener("input", () => {
      evaluateAll();
      save();
    });

    els.randomBtn.addEventListener("click", () => {
      randomize();
      rebuildUI();
      evaluateAll();
      save();
    });
    els.resetBtn.addEventListener("click", () => {
      initModel(state.n);
      rebuildUI();
      evaluateAll();
      save();
    });
    els.clearPBtn.addEventListener("click", () => {
      clearP();
      rebuildUI({ pOnly: true });
      evaluateAll();
      save();
    });
    els.clearRBtn.addEventListener("click", () => {
      clearR();
      rebuildUI({ rOnly: true });
      evaluateAll();
      save();
    });
    els.examplesBtn.addEventListener("click", () => {
      els.formulas.value = [
        "# closed formulas only (no free variables)",
        "forall x. exists y. R(x,y)",
        "exists x. forall y. R(x,y)",
        "forall x. (P(x) -> exists y. (R(x,y) and P(y)))",
        "exists x. (P(x) and forall y. (P(y) -> y=x))",
      ].join("\n");
      evaluateAll();
      save();
    });

    canvas.addEventListener("pointerdown", onPointerDown, { passive: true });
    canvas.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("resize", () => resize(), { passive: true });
  }

  function init() {
    initModel(state.n);
    const loaded = load();
    els.nRange.value = String(state.n);
    els.nOut.value = String(state.n);

    if (!loaded) {
      els.formulas.value = [
        "# edit the model on the left",
        "# then try sentences here",
        "forall x. exists y. R(x,y)",
        "exists x. forall y. R(x,y)",
      ].join("\n");
    }

    rebuildUI();
    evaluateAll();
    installHandlers();

    resize();
    requestAnimationFrame(frame);
  }

  init();
})();
