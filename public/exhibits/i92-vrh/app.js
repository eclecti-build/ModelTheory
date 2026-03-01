(() => {
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const els = {
    canvas: $("#canvas"),
    hudHint: $("#hudHint"),
    domainSize: $("#domainSize"),
    domainSizeLabel: $("#domainSizeLabel"),
    predDensity: $("#predDensity"),
    edgeDensity: $("#edgeDensity"),
    btnRandom: $("#btnRandom"),
    btnClearR: $("#btnClearR"),
    btnClearAB: $("#btnClearAB"),
    btnReset: $("#btnReset"),
    modeA: $("#modeA"),
    modeB: $("#modeB"),
    modeR: $("#modeR"),
    formula: $("#formula"),
    btnCheck: $("#btnCheck"),
    result: $("#result"),
    errors: $("#errors"),
    assign: $("#assign"),
    assignRow: $("#assignRow"),
    btnHelp: $("#btnHelp"),
    help: $("#help"),
    btnCloseHelp: $("#btnCloseHelp"),
    helpBackdrop: $("#helpBackdrop"),
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
      t += 0x6d2b79f5;
      let x = t;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeStructure(n) {
    return {
      n,
      A: Array(n).fill(false),
      B: Array(n).fill(false),
      R: Array.from({ length: n }, () => Array(n).fill(false)),
    };
  }

  const state = {
    mode: "A",
    struct: makeStructure(6),
    edgeSource: null,
    seed: 1,
    freeVars: [],
    assignment: {},
  };

  function setMode(mode) {
    state.mode = mode;
    state.edgeSource = null;
    els.modeA.classList.toggle("is-on", mode === "A");
    els.modeB.classList.toggle("is-on", mode === "B");
    els.modeR.classList.toggle("is-on", mode === "R");
    syncHudHint();
    draw();
  }

  function syncHudHint() {
    if (state.mode === "A") {
      els.hudHint.textContent = "Mode A: click nodes to toggle A(x).";
      return;
    }
    if (state.mode === "B") {
      els.hudHint.textContent = "Mode B: click nodes to toggle B(x).";
      return;
    }
    if (state.mode === "R") {
      if (state.edgeSource == null) {
        els.hudHint.textContent = "Mode R: click a source node.";
      } else {
        els.hudHint.textContent = `Mode R: source is ${state.edgeSource}. Click a target node.`;
      }
    }
  }

  function resizeStructure(n) {
    n = clamp(n | 0, 2, 9);
    const old = state.struct;
    const next = makeStructure(n);
    const m = Math.min(old.n, n);
    for (let i = 0; i < m; i++) {
      next.A[i] = !!old.A[i];
      next.B[i] = !!old.B[i];
      for (let j = 0; j < m; j++) next.R[i][j] = !!old.R[i][j];
    }
    state.struct = next;
    state.edgeSource = null;
    state.assignment = {};
    els.domainSize.value = String(n);
    els.domainSizeLabel.textContent = String(n);
    syncAssignmentsUI(state.freeVars);
    draw();
  }

  function clearAB() {
    const s = state.struct;
    for (let i = 0; i < s.n; i++) {
      s.A[i] = false;
      s.B[i] = false;
    }
    draw();
  }

  function clearR() {
    const s = state.struct;
    for (let i = 0; i < s.n; i++) for (let j = 0; j < s.n; j++) s.R[i][j] = false;
    state.edgeSource = null;
    syncHudHint();
    draw();
  }

  function randomize() {
    const s = state.struct;
    const pd = clamp(parseInt(els.predDensity.value, 10) || 0, 0, 100) / 100;
    const ed = clamp(parseInt(els.edgeDensity.value, 10) || 0, 0, 100) / 100;

    state.seed = (state.seed + 1) >>> 0;
    const rnd = mulberry32(state.seed);

    for (let i = 0; i < s.n; i++) {
      s.A[i] = rnd() < pd;
      s.B[i] = rnd() < pd;
    }
    for (let i = 0; i < s.n; i++) {
      for (let j = 0; j < s.n; j++) {
        s.R[i][j] = rnd() < ed;
      }
    }
    state.edgeSource = null;
    syncHudHint();
    draw();
  }

  function resetAll() {
    state.seed = 1;
    els.predDensity.value = "35";
    els.edgeDensity.value = "25";
    resizeStructure(6);
    randomize();
    els.formula.value = "forall x. exists y. (R(x,y) and (A(y) or B(y)))";
    clearOutput();
  }

  function clearOutput() {
    els.result.innerHTML = "";
    els.errors.textContent = "";
  }

  // Canvas
  const ctx = els.canvas.getContext("2d");
  const hit = {
    nodes: [],
    r: 18,
    w: 0,
    h: 0,
    dpr: 1,
  };

  function resizeCanvasToCSS() {
    const rect = els.canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    hit.dpr = dpr;
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (els.canvas.width !== w || els.canvas.height !== h) {
      els.canvas.width = w;
      els.canvas.height = h;
    }
    hit.w = w;
    hit.h = h;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
    computeNodeLayout();
  }

  function computeNodeLayout() {
    const s = state.struct;
    const rect = els.canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const n = s.n;
    const cx = w / 2;
    const cy = h / 2;
    const R = Math.min(w, h) * 0.34;
    const baseR = Math.min(26, Math.max(14, Math.min(w, h) / (n + 2)));
    hit.r = baseR;
    hit.nodes = [];

    const phase = -Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const a = phase + (i * Math.PI * 2) / n;
      const x = cx + Math.cos(a) * R;
      const y = cy + Math.sin(a) * R;
      hit.nodes.push({ x, y });
    }
  }

  function canvasPoint(evt) {
    const rect = els.canvas.getBoundingClientRect();
    return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
  }

  function nearestNode(pt) {
    let best = { idx: -1, d2: Infinity };
    for (let i = 0; i < hit.nodes.length; i++) {
      const p = hit.nodes[i];
      const dx = pt.x - p.x;
      const dy = pt.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < best.d2) best = { idx: i, d2 };
    }
    if (best.idx < 0) return -1;
    if (best.d2 <= (hit.r + 6) * (hit.r + 6)) return best.idx;
    return -1;
  }

  function drawArrow(x1, y1, x2, y2, color, alpha) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return;
    const ux = dx / len;
    const uy = dy / len;
    const off = hit.r * 0.95;
    const sx = x1 + ux * off;
    const sy = y1 + uy * off;
    const ex = x2 - ux * off;
    const ey = y2 - uy * off;

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const head = 8;
    const hx = ex - ux * head;
    const hy = ey - uy * head;
    const px = -uy;
    const py = ux;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(hx + px * 4.5, hy + py * 4.5);
    ctx.lineTo(hx - px * 4.5, hy - py * 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawLoop(x, y, color, alpha) {
    const r = hit.r * 0.92;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(x + r * 0.9, y - r * 0.9, r * 0.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function draw() {
    resizeCanvasToCSS();
    const s = state.struct;
    const rect = els.canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;

    ctx.clearRect(0, 0, w, h);

    // background grid glow
    ctx.globalAlpha = 1;
    const g = ctx.createRadialGradient(w * 0.25, h * 0.15, 0, w * 0.25, h * 0.15, Math.max(w, h));
    g.addColorStop(0, "rgba(167,139,250,.12)");
    g.addColorStop(0.45, "rgba(45,212,191,.08)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // edges
    for (let i = 0; i < s.n; i++) {
      for (let j = 0; j < s.n; j++) {
        if (!s.R[i][j]) continue;
        const p1 = hit.nodes[i];
        const p2 = hit.nodes[j];
        if (i === j) drawLoop(p1.x, p1.y, "rgba(167,139,250,.95)", 0.8);
        else drawArrow(p1.x, p1.y, p2.x, p2.y, "rgba(167,139,250,.92)", 0.62);
      }
    }

    // highlight for R mode
    if (state.mode === "R" && state.edgeSource != null) {
      const p = hit.nodes[state.edgeSource];
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "rgba(251,191,36,.85)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, hit.r + 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // nodes
    for (let i = 0; i < s.n; i++) {
      const p = hit.nodes[i];
      const r = hit.r;
      const a = s.A[i];
      const b = s.B[i];

      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(2,6,23,.65)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 1.3, 0, Math.PI * 2);
      ctx.fill();

      const ring = ctx.createRadialGradient(p.x, p.y, r * 0.2, p.x, p.y, r + 4);
      ring.addColorStop(0, "rgba(255,255,255,.08)");
      ring.addColorStop(0.55, "rgba(255,255,255,.02)");
      ring.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = ring;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(17,24,39,.85)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();

      if (a || b) {
        const glowA = a ? "rgba(45,212,191,.55)" : "rgba(0,0,0,0)";
        const glowB = b ? "rgba(251,113,133,.52)" : "rgba(0,0,0,0)";
        const ga = ctx.createRadialGradient(p.x - r * 0.25, p.y - r * 0.25, r * 0.1, p.x, p.y, r);
        ga.addColorStop(0, glowA);
        ga.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = ga;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();

        const gb = ctx.createRadialGradient(p.x + r * 0.25, p.y + r * 0.15, r * 0.1, p.x, p.y, r);
        gb.addColorStop(0, glowB);
        gb.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gb;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();

        // small caps
        if (a) {
          ctx.fillStyle = "rgba(45,212,191,.95)";
          ctx.beginPath();
          ctx.arc(p.x - r * 0.48, p.y + r * 0.46, 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
        if (b) {
          ctx.fillStyle = "rgba(251,113,133,.95)";
          ctx.beginPath();
          ctx.arc(p.x + r * 0.48, p.y + r * 0.46, 3.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.strokeStyle = "rgba(255,255,255,.14)";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.stroke();

      // label
      ctx.fillStyle = "rgba(229,231,235,.92)";
      ctx.font = `700 ${Math.max(12, r * 0.72)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), p.x, p.y + 0.5);
    }
  }

  // Tokenizer + parser for a tiny FO fragment
  function normalizeInput(src) {
    return src
      .replaceAll("∀", "forall ")
      .replaceAll("∃", "exists ")
      .replaceAll("∧", " and ")
      .replaceAll("∨", " or ")
      .replaceAll("¬", " not ")
      .replaceAll("→", " -> ")
      .replaceAll("↔", " <-> ")
      .replaceAll("≠", " != ");
  }

  function tokenize(src) {
    const s = normalizeInput(src);
    const tokens = [];
    let i = 0;

    const isSpace = (c) => c === " " || c === "\n" || c === "\t" || c === "\r";
    const isLetter = (c) => (c >= "a" && c <= "z") || (c >= "A" && c <= "Z");
    const isIdChar = (c) => isLetter(c) || (c >= "0" && c <= "9") || c === "_";

    const push = (type, value, pos) => tokens.push({ type, value, pos });
    const peek = (n = 0) => s[i + n] ?? "";

    while (i < s.length) {
      const c = peek();
      if (isSpace(c)) {
        i++;
        continue;
      }

      const two = c + peek(1);
      const three = two + peek(2);

      if (three === "<->") {
        push("IFF", "<->", i);
        i += 3;
        continue;
      }
      if (three === "<=>") {
        push("IFF", "<=>", i);
        i += 3;
        continue;
      }
      if (two === "->" || two === "=>") {
        push("ARROW", two, i);
        i += 2;
        continue;
      }
      if (two === "!=") {
        push("NEQ", "!=", i);
        i += 2;
        continue;
      }

      if (c === "(") {
        push("LPAREN", c, i++);
        continue;
      }
      if (c === ")") {
        push("RPAREN", c, i++);
        continue;
      }
      if (c === ",") {
        push("COMMA", c, i++);
        continue;
      }
      if (c === ".") {
        push("DOT", c, i++);
        continue;
      }
      if (c === ":") {
        push("COLON", c, i++);
        continue;
      }
      if (c === "=") {
        push("EQ", c, i++);
        continue;
      }

      if (isLetter(c)) {
        const start = i;
        i++;
        while (i < s.length && isIdChar(peek())) i++;
        const raw = s.slice(start, i);
        const low = raw.toLowerCase();
        if (low === "forall" || low === "all") push("FORALL", raw, start);
        else if (low === "exists" || low === "some") push("EXISTS", raw, start);
        else if (low === "and") push("AND", raw, start);
        else if (low === "or") push("OR", raw, start);
        else if (low === "not") push("NOT", raw, start);
        else if (low === "true") push("TRUE", raw, start);
        else if (low === "false") push("FALSE", raw, start);
        else push("ID", raw, start);
        continue;
      }

      throw new Error(`Unexpected character "${c}" at position ${i}.`);
    }

    tokens.push({ type: "EOF", value: "", pos: s.length });
    return tokens;
  }

  function parse(src) {
    const tokens = tokenize(src);
    let k = 0;

    const cur = () => tokens[k];
    const eat = (type) => {
      if (cur().type !== type) {
        throw new Error(`Expected ${type}, got ${cur().type} at position ${cur().pos}.`);
      }
      return tokens[k++];
    };
    const maybe = (type) => (cur().type === type ? tokens[k++] : null);

    const expectVar = () => {
      const t = eat("ID");
      const v = t.value;
      if (v !== "x" && v !== "y" && v !== "z") {
        throw new Error(`Only variables x, y, z are supported (got "${v}").`);
      }
      return v;
    };

    const parseIff = () => {
      let left = parseImp();
      while (cur().type === "IFF") {
        eat("IFF");
        const right = parseImp();
        left = { type: "iff", left, right };
      }
      return left;
    };

    const parseImp = () => {
      let left = parseOr();
      if (cur().type === "ARROW") {
        eat("ARROW");
        const right = parseImp();
        return { type: "imp", left, right };
      }
      return left;
    };

    const parseOr = () => {
      let left = parseAnd();
      while (cur().type === "OR") {
        eat("OR");
        const right = parseAnd();
        left = { type: "or", left, right };
      }
      return left;
    };

    const parseAnd = () => {
      let left = parseUnary();
      while (cur().type === "AND") {
        eat("AND");
        const right = parseUnary();
        left = { type: "and", left, right };
      }
      return left;
    };

    const parseUnary = () => {
      if (cur().type === "NOT") {
        eat("NOT");
        return { type: "not", expr: parseUnary() };
      }

      if (cur().type === "FORALL" || cur().type === "EXISTS") {
        const q = cur().type === "FORALL" ? "forall" : "exists";
        eat(cur().type);
        const v = expectVar();
        maybe("DOT") || maybe("COLON");
        const body = parseIff();
        return { type: q, var: v, body };
      }

      if (cur().type === "LPAREN") {
        eat("LPAREN");
        const e = parseIff();
        eat("RPAREN");
        return e;
      }

      return parseAtom();
    };

    const parseAtom = () => {
      if (cur().type === "TRUE") {
        eat("TRUE");
        return { type: "bool", value: true };
      }
      if (cur().type === "FALSE") {
        eat("FALSE");
        return { type: "bool", value: false };
      }

      if (cur().type !== "ID") {
        throw new Error(`Expected an atom at position ${cur().pos}.`);
      }

      const t = eat("ID");
      const name = t.value;

      // A(x), B(x), R(x,y)
      if (name === "A" || name === "B") {
        let v;
        if (maybe("LPAREN")) {
          v = expectVar();
          eat("RPAREN");
        } else if (cur().type === "ID") {
          v = expectVar();
        } else {
          throw new Error(`Predicate ${name} expects one variable.`);
        }
        return { type: "pred", name, var: v };
      }

      if (name === "R") {
        maybe("LPAREN") || (() => {
          throw new Error(`Relation R expects "(x,y)".`);
        })();
        const v1 = expectVar();
        eat("COMMA");
        const v2 = expectVar();
        eat("RPAREN");
        return { type: "rel", left: v1, right: v2 };
      }

      // x = y, x != y
      if (name === "x" || name === "y" || name === "z") {
        if (cur().type === "EQ") {
          eat("EQ");
          const v2 = expectVar();
          return { type: "eq", left: name, right: v2 };
        }
        if (cur().type === "NEQ") {
          eat("NEQ");
          const v2 = expectVar();
          return { type: "neq", left: name, right: v2 };
        }
        throw new Error(`A bare variable "${name}" is not a formula. Try "A(${name})" or "${name} = ${name}".`);
      }

      throw new Error(`Unknown symbol "${name}". Use A, B, R, or variables x,y,z.`);
    };

    const ast = parseIff();
    if (cur().type !== "EOF") {
      throw new Error(`Unexpected token ${cur().type} at position ${cur().pos}.`);
    }
    return ast;
  }

  function evalAst(ast, env, struct) {
    switch (ast.type) {
      case "bool":
        return ast.value;
      case "pred": {
        const i = env[ast.var];
        if (i == null) throw new Error(`Variable ${ast.var} is unassigned.`);
        return ast.name === "A" ? !!struct.A[i] : !!struct.B[i];
      }
      case "rel": {
        const i = env[ast.left];
        const j = env[ast.right];
        if (i == null || j == null) throw new Error(`Variables ${ast.left}, ${ast.right} must be assigned for R.`);
        return !!struct.R[i][j];
      }
      case "eq": {
        const i = env[ast.left];
        const j = env[ast.right];
        if (i == null || j == null) throw new Error(`Variables ${ast.left}, ${ast.right} must be assigned for equality.`);
        return i === j;
      }
      case "neq": {
        const i = env[ast.left];
        const j = env[ast.right];
        if (i == null || j == null) throw new Error(`Variables ${ast.left}, ${ast.right} must be assigned for inequality.`);
        return i !== j;
      }
      case "not":
        return !evalAst(ast.expr, env, struct);
      case "and":
        return evalAst(ast.left, env, struct) && evalAst(ast.right, env, struct);
      case "or":
        return evalAst(ast.left, env, struct) || evalAst(ast.right, env, struct);
      case "imp": {
        const a = evalAst(ast.left, env, struct);
        if (!a) return true;
        return evalAst(ast.right, env, struct);
      }
      case "iff": {
        const a = evalAst(ast.left, env, struct);
        const b = evalAst(ast.right, env, struct);
        return a === b;
      }
      case "forall": {
        const prev = env[ast.var];
        for (let i = 0; i < struct.n; i++) {
          env[ast.var] = i;
          if (!evalAst(ast.body, env, struct)) {
            if (prev == null) delete env[ast.var];
            else env[ast.var] = prev;
            return false;
          }
        }
        if (prev == null) delete env[ast.var];
        else env[ast.var] = prev;
        return true;
      }
      case "exists": {
        const prev = env[ast.var];
        for (let i = 0; i < struct.n; i++) {
          env[ast.var] = i;
          if (evalAst(ast.body, env, struct)) {
            if (prev == null) delete env[ast.var];
            else env[ast.var] = prev;
            return true;
          }
        }
        if (prev == null) delete env[ast.var];
        else env[ast.var] = prev;
        return false;
      }
      default:
        throw new Error(`Unknown AST node type "${ast.type}".`);
    }
  }

  function collectFreeVars(ast) {
    const free = new Set();
    const bound = new Set();

    const walk = (node) => {
      switch (node.type) {
        case "pred":
          if (!bound.has(node.var)) free.add(node.var);
          return;
        case "rel":
          if (!bound.has(node.left)) free.add(node.left);
          if (!bound.has(node.right)) free.add(node.right);
          return;
        case "eq":
        case "neq":
          if (!bound.has(node.left)) free.add(node.left);
          if (!bound.has(node.right)) free.add(node.right);
          return;
        case "not":
          walk(node.expr);
          return;
        case "and":
        case "or":
        case "imp":
        case "iff":
          walk(node.left);
          walk(node.right);
          return;
        case "forall":
        case "exists": {
          const v = node.var;
          const had = bound.has(v);
          bound.add(v);
          walk(node.body);
          if (!had) bound.delete(v);
          return;
        }
        case "bool":
          return;
        default:
          return;
      }
    };

    walk(ast);
    return Array.from(free).sort();
  }

  function enumerateAssignments(vars, n, cb) {
    const env = {};
    const rec = (idx) => {
      if (idx >= vars.length) return cb(env);
      const v = vars[idx];
      for (let i = 0; i < n; i++) {
        env[v] = i;
        const r = rec(idx + 1);
        if (r === false) return false;
      }
      return true;
    };
    rec(0);
  }

  function cloneEnv(env, vars) {
    const out = {};
    for (const v of vars) out[v] = env[v];
    return out;
  }

  function envToString(env, vars) {
    if (vars.length === 0) return "(no free vars)";
    return vars.map((v) => `${v}=${env[v]}`).join(", ");
  }

  function syncAssignmentsUI(freeVars) {
    state.freeVars = freeVars;
    const n = state.struct.n;
    els.assignRow.innerHTML = "";

    if (freeVars.length === 0) {
      els.assign.classList.remove("is-on");
      return;
    }
    els.assign.classList.add("is-on");

    for (const v of freeVars) {
      const wrap = document.createElement("div");
      wrap.className = "assignItem";
      const lab = document.createElement("label");
      lab.textContent = v;
      lab.setAttribute("for", `assign_${v}`);

      const sel = document.createElement("select");
      sel.id = `assign_${v}`;
      for (let i = 0; i < n; i++) {
        const opt = document.createElement("option");
        opt.value = String(i);
        opt.textContent = String(i);
        sel.appendChild(opt);
      }

      const cur = state.assignment[v];
      const val = cur == null ? 0 : clamp(cur | 0, 0, n - 1);
      sel.value = String(val);
      state.assignment[v] = val;

      sel.addEventListener("change", () => {
        state.assignment[v] = clamp(parseInt(sel.value, 10) || 0, 0, n - 1);
        runCheck({ keepErrors: true });
      });

      wrap.appendChild(lab);
      wrap.appendChild(sel);
      els.assignRow.appendChild(wrap);
    }
  }

  function renderResult({ value, ms, freeVars, underEnv, exists, forall }) {
    const root = document.createElement("div");
    root.className = "stack";

    const card1 = document.createElement("div");
    card1.className = "card";
    const row = document.createElement("div");
    row.className = "row";
    const left = document.createElement("div");
    left.innerHTML = `<div class="small">Evaluation</div><div class="mono">${freeVars.length ? "Under assignment: " + underEnv : "Closed formula"}</div>`;
    const badge = document.createElement("span");
    badge.className = "badge " + (value ? "good" : "bad");
    badge.textContent = value ? "TRUE" : "FALSE";
    row.appendChild(left);
    row.appendChild(badge);
    card1.appendChild(row);

    const meta = document.createElement("div");
    meta.className = "small";
    meta.textContent = `Time: ${ms.toFixed(2)} ms`;
    card1.appendChild(meta);
    root.appendChild(card1);

    if (freeVars.length) {
      const card2 = document.createElement("div");
      card2.className = "card";

      const title = document.createElement("div");
      title.className = "small";
      title.textContent = "Search over free variables";
      card2.appendChild(title);

      const lines = document.createElement("div");
      lines.className = "mono";
      const parts = [];
      parts.push(`Exists an assignment: ${exists.ok ? "yes" : "no"}`);
      if (exists.env) parts.push(`  witness: ${envToString(exists.env, freeVars)}`);
      parts.push(`For all assignments: ${forall.ok ? "yes" : "no"}`);
      if (forall.env) parts.push(`  counterexample: ${envToString(forall.env, freeVars)}`);
      lines.textContent = parts.join("\n");
      card2.appendChild(lines);
      root.appendChild(card2);
    }

    els.result.innerHTML = "";
    els.result.appendChild(root);
  }

  function runCheck({ keepErrors } = { keepErrors: false }) {
    if (!keepErrors) clearOutput();
    const src = els.formula.value.trim();
    if (!src) {
      els.errors.textContent = "Enter a formula to check.";
      return;
    }

    let ast;
    try {
      ast = parse(src);
    } catch (e) {
      els.errors.textContent = String(e && e.message ? e.message : e);
      els.result.innerHTML = "";
      syncAssignmentsUI([]);
      return;
    }

    const freeVars = collectFreeVars(ast);
    syncAssignmentsUI(freeVars);

    const t0 = performance.now();
    const env = {};
    for (const v of freeVars) env[v] = clamp(state.assignment[v] | 0, 0, state.struct.n - 1);

    let value = false;
    try {
      value = !!evalAst(ast, env, state.struct);
    } catch (e) {
      els.errors.textContent = String(e && e.message ? e.message : e);
      els.result.innerHTML = "";
      return;
    }
    const t1 = performance.now();

    const underEnv = freeVars.length ? envToString(env, freeVars) : "";

    const exists = { ok: false, env: null };
    const forall = { ok: true, env: null };

    if (freeVars.length) {
      exists.ok = false;
      forall.ok = true;

      enumerateAssignments(freeVars, state.struct.n, (cand) => {
        const local = { ...cand };
        const ok = !!evalAst(ast, local, state.struct);
        if (ok && !exists.ok) {
          exists.ok = true;
          exists.env = cloneEnv(cand, freeVars);
        }
        if (!ok && forall.ok) {
          forall.ok = false;
          forall.env = cloneEnv(cand, freeVars);
        }
        if (exists.ok && !forall.ok) return false;
        return true;
      });
    }

    renderResult({
      value,
      ms: t1 - t0,
      freeVars,
      underEnv,
      exists,
      forall,
    });
  }

  // events
  els.modeA.addEventListener("click", () => setMode("A"));
  els.modeB.addEventListener("click", () => setMode("B"));
  els.modeR.addEventListener("click", () => setMode("R"));

  els.domainSize.addEventListener("input", () => {
    const n = clamp(parseInt(els.domainSize.value, 10) || 2, 2, 9);
    els.domainSizeLabel.textContent = String(n);
  });
  els.domainSize.addEventListener("change", () => {
    resizeStructure(parseInt(els.domainSize.value, 10) || 6);
    runCheck({ keepErrors: true });
  });

  els.btnRandom.addEventListener("click", () => {
    randomize();
    runCheck({ keepErrors: true });
  });
  els.btnClearR.addEventListener("click", () => {
    clearR();
    runCheck({ keepErrors: true });
  });
  els.btnClearAB.addEventListener("click", () => {
    clearAB();
    runCheck({ keepErrors: true });
  });
  els.btnReset.addEventListener("click", () => resetAll());
  els.btnCheck.addEventListener("click", () => runCheck());

  $$(".chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ex = btn.getAttribute("data-example") || "";
      els.formula.value = ex;
      runCheck();
    });
  });

  function openHelp() {
    els.help.classList.add("is-on");
    els.help.setAttribute("aria-hidden", "false");
  }
  function closeHelp() {
    els.help.classList.remove("is-on");
    els.help.setAttribute("aria-hidden", "true");
  }
  els.btnHelp.addEventListener("click", openHelp);
  els.btnCloseHelp.addEventListener("click", closeHelp);
  els.helpBackdrop.addEventListener("click", closeHelp);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeHelp();
  });

  els.canvas.addEventListener("click", (evt) => {
    const pt = canvasPoint(evt);
    const idx = nearestNode(pt);
    if (idx < 0) return;
    const s = state.struct;

    if (state.mode === "A") {
      s.A[idx] = !s.A[idx];
      draw();
      runCheck({ keepErrors: true });
      return;
    }
    if (state.mode === "B") {
      s.B[idx] = !s.B[idx];
      draw();
      runCheck({ keepErrors: true });
      return;
    }
    if (state.mode === "R") {
      if (state.edgeSource == null) {
        state.edgeSource = idx;
        syncHudHint();
        draw();
        return;
      }
      const i = state.edgeSource;
      const j = idx;
      s.R[i][j] = !s.R[i][j];
      state.edgeSource = null;
      syncHudHint();
      draw();
      runCheck({ keepErrors: true });
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT" || e.target.tagName === "SELECT")) {
      return;
    }
    if (e.key === "1") setMode("A");
    if (e.key === "2") setMode("B");
    if (e.key === "3") setMode("R");
    if (e.key.toLowerCase() === "r") {
      randomize();
      runCheck({ keepErrors: true });
    }
    if (e.key.toLowerCase() === "c") {
      clearR();
      runCheck({ keepErrors: true });
    }
  });

  // boot
  function boot() {
    els.domainSizeLabel.textContent = els.domainSize.value;
    setMode("A");
    resetAll();
    draw();
    runCheck({ keepErrors: true });
  }

  let ro = null;
  if ("ResizeObserver" in window) {
    ro = new ResizeObserver(() => draw());
    ro.observe(els.canvas);
  } else {
    window.addEventListener("resize", () => draw());
  }

  boot();
})();
