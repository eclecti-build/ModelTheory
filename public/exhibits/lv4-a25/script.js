(() => {
  "use strict";

  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const fmtMs = (ms) => (ms < 1 ? "<1ms" : `${ms.toFixed(1)}ms`);
  const choice = (arr) => arr[(Math.random() * arr.length) | 0];

  const canvas = /** @type {HTMLCanvasElement} */ ($("canvas"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));

  const nRange = /** @type {HTMLInputElement} */ ($("nRange"));
  const nValue = $("nValue");
  const edgeDensity = /** @type {HTMLInputElement} */ ($("edgeDensity"));
  const edgeDensityValue = $("edgeDensityValue");
  const pDensity = /** @type {HTMLInputElement} */ ($("pDensity"));
  const pDensityValue = $("pDensityValue");
  const hudHint = $("hudHint");

  const formulaInput = /** @type {HTMLTextAreaElement} */ ($("formulaInput"));
  const evalBtn = /** @type {HTMLButtonElement} */ ($("evalBtn"));
  const presetBtn = /** @type {HTMLButtonElement} */ ($("presetBtn"));
  const helpBtn = /** @type {HTMLButtonElement} */ ($("helpBtn"));
  const randomizeBtn = /** @type {HTMLButtonElement} */ ($("randomizeBtn"));
  const clearBtn = /** @type {HTMLButtonElement} */ ($("clearBtn"));

  const status = $("status");
  const resultBadge = $("resultBadge");
  const resultLine = $("resultLine");
  const resultSub = $("resultSub");
  const assignmentMini = $("assignmentMini");

  const presetGrid = $("presetGrid");

  const dialog = /** @type {HTMLDialogElement} */ ($("dialog"));
  const dialogTitle = $("dialogTitle");
  const dialogBody = $("dialogBody");

  /** @type {{n:number, E:boolean[][], P:boolean[]}} */
  let structure = makeStructure(Number(nRange.value));

  /** @type {{x:number,y:number}[]} */
  let nodePos = [];

  let selectedSource = -1;
  let cached = { text: "", ast: null, freeVars: /** @type {string[]} */ ([]), err: "" };
  let lastEval = { ok: false, summary: "", detail: "", badge: "?", badgeClass: "" };
  let rafPending = false;

  const PRESETS = [
    { title: "Out-neighbor", f: "forall x. exists y. E(x,y)" },
    { title: "In-neighbor", f: "forall x. exists y. E(y,x)" },
    { title: "No self loops", f: "forall x. !E(x,x)" },
    { title: "Some fixed point", f: "exists x. E(x,x)" },
    { title: "P is nonempty", f: "exists x. P(x)" },
    { title: "P is everything", f: "forall x. P(x)" },
    { title: "P has an edge inside", f: "exists x. exists y. (P(x) & P(y) & E(x,y))" },
    { title: "Antisymmetric", f: "forall x. forall y. ((E(x,y) & E(y,x)) -> x=y)" },
    { title: "A 3-cycle exists", f: "exists x. exists y. exists z. (E(x,y) & E(y,z) & E(z,x) & !(x=y) & !(y=z) & !(x=z))" },
    { title: "Free vars demo", f: "E(x,y) & P(x)" },
  ];

  function makeStructure(n) {
    const E = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    const P = Array.from({ length: n }, () => false);
    return { n, E, P };
  }

  function setStatus(text, kind = "") {
    status.textContent = text;
    status.className = `status${kind ? ` ${kind}` : ""}`;
  }

  function setResult(badge, badgeClass, line, sub, detail) {
    resultBadge.textContent = badge;
    resultBadge.className = `badge${badgeClass ? ` ${badgeClass}` : ""}`;
    resultLine.textContent = line;
    resultSub.textContent = sub || "";
    assignmentMini.textContent = detail || "";
  }

  function openDialog(title, bodyHtml) {
    dialogTitle.textContent = title;
    dialogBody.innerHTML = bodyHtml;
    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      setStatus(`${title}: ${dialogBody.textContent || ""}`.slice(0, 220), "error");
    }
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (ch) => {
      if (ch === "&") return "&amp;";
      if (ch === "<") return "&lt;";
      if (ch === ">") return "&gt;";
      if (ch === '"') return "&quot;";
      return "&#39;";
    });
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function layoutNodes() {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const cx = w * 0.5;
    const cy = h * 0.48;
    const r = Math.min(w, h) * 0.32;
    nodePos = [];
    for (let i = 0; i < structure.n; i++) {
      const a = (i / structure.n) * Math.PI * 2 - Math.PI / 2;
      nodePos.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
  }

  function edgeAt(x, y) {
    const radius = Math.min(canvas.getBoundingClientRect().width, canvas.getBoundingClientRect().height) * 0.04;
    for (let i = 0; i < nodePos.length; i++) {
      const dx = x - nodePos[i].x;
      const dy = y - nodePos[i].y;
      if (dx * dx + dy * dy <= radius * radius) return i;
    }
    return -1;
  }

  function drawArrow(x1, y1, x2, y2, color, alpha) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const head = 8;
    const pad = 18;
    const sx = x1 + ux * pad;
    const sy = y1 + uy * pad;
    const ex = x2 - ux * pad;
    const ey = y2 - uy * pad;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - ux * head - uy * (head * 0.6), ey - uy * head + ux * (head * 0.6));
    ctx.lineTo(ex - ux * head + uy * (head * 0.6), ey - uy * head - ux * (head * 0.6));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawLoop(x, y, color, alpha) {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x + 16, y - 14, 13, 0.2, Math.PI * 1.75);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 28, y - 23);
    ctx.lineTo(x + 36, y - 16);
    ctx.lineTo(x + 26, y - 13);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function draw() {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;

    ctx.fillStyle = "#0b0d14";
    ctx.fillRect(0, 0, w, h);

    const g1 = ctx.createRadialGradient(w * 0.28, h * 0.2, 10, w * 0.28, h * 0.2, Math.max(w, h) * 0.9);
    g1.addColorStop(0, "rgba(138,162,255,0.12)");
    g1.addColorStop(1, "rgba(138,162,255,0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    const g2 = ctx.createRadialGradient(w * 0.72, h * 0.78, 10, w * 0.72, h * 0.78, Math.max(w, h) * 0.9);
    g2.addColorStop(0, "rgba(200,255,138,0.08)");
    g2.addColorStop(1, "rgba(200,255,138,0)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    // Edges
    for (let i = 0; i < structure.n; i++) {
      for (let j = 0; j < structure.n; j++) {
        if (!structure.E[i][j]) continue;
        const a = nodePos[i];
        const b = nodePos[j];
        const isLoop = i === j;
        const base = isLoop ? "rgba(232,236,255,0.7)" : "rgba(232,236,255,0.6)";
        const tint = structure.P[i] && structure.P[j] ? "rgba(48,227,161,0.75)" : base;
        if (isLoop) drawLoop(a.x, a.y, tint, 0.95);
        else drawArrow(a.x, a.y, b.x, b.y, tint, 0.85);
      }
    }

    // Nodes
    const radius = Math.min(w, h) * 0.04;
    for (let i = 0; i < structure.n; i++) {
      const p = nodePos[i];
      const isSel = i === selectedSource;
      const inP = structure.P[i];

      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = inP ? "rgba(48,227,161,0.16)" : "rgba(255,255,255,0.08)";
      ctx.fill();

      ctx.lineWidth = isSel ? 2.2 : 1.2;
      ctx.strokeStyle = isSel
        ? "rgba(138,162,255,0.9)"
        : inP
          ? "rgba(48,227,161,0.55)"
          : "rgba(255,255,255,0.18)";
      ctx.stroke();

      ctx.fillStyle = "rgba(232,236,255,0.9)";
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, Courier New, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), p.x, p.y);
    }

    // Legend
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "rgba(232,236,255,0.82)";
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, Courier New, monospace";
    const legend = [
      "E(x,y): directed edge",
      "P(x): marked node (Shift-click)",
      selectedSource >= 0 ? `source = ${selectedSource}` : "source = none",
    ];
    const pad = 14;
    const x0 = pad;
    const y0 = pad;
    for (let i = 0; i < legend.length; i++) ctx.fillText(legend[i], x0, y0 + i * 16);
  }

  function scheduleDraw() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      resizeCanvas();
      layoutNodes();
      draw();
    });
  }

  function randomizeStructure() {
    const ed = Number(edgeDensity.value) / 100;
    const pd = Number(pDensity.value) / 100;
    for (let i = 0; i < structure.n; i++) {
      structure.P[i] = Math.random() < pd;
      for (let j = 0; j < structure.n; j++) {
        structure.E[i][j] = Math.random() < ed;
      }
    }
  }

  function clearStructure() {
    for (let i = 0; i < structure.n; i++) {
      structure.P[i] = false;
      for (let j = 0; j < structure.n; j++) structure.E[i][j] = false;
    }
  }

  function resizeStructure(newN) {
    const old = structure;
    structure = makeStructure(newN);
    for (let i = 0; i < Math.min(old.n, newN); i++) {
      structure.P[i] = old.P[i];
      for (let j = 0; j < Math.min(old.n, newN); j++) structure.E[i][j] = old.E[i][j];
    }
    selectedSource = -1;
  }

  // Parsing and evaluation
  class Tokenizer {
    /** @param {string} s */
    constructor(s) {
      this.s = s;
      this.i = 0;
      /** @type {{type:string, value:any, pos:number}[]} */
      this.buf = [];
    }
    eof() {
      return this.i >= this.s.length;
    }
    peek() {
      if (this.buf.length) return this.buf[0];
      const t = this.nextToken();
      this.buf.push(t);
      return t;
    }
    take() {
      if (this.buf.length) return this.buf.shift();
      return this.nextToken();
    }
    /** @param {string} type @param {any} value */
    tok(type, value, pos) {
      return { type, value, pos };
    }
    nextToken() {
      const s = this.s;
      while (!this.eof() && /\s/.test(s[this.i])) this.i++;
      const pos = this.i;
      if (this.eof()) return this.tok("eof", null, pos);

      const ch = s[this.i];
      const two = s.slice(this.i, this.i + 2);

      if (two === "->") {
        this.i += 2;
        return this.tok("sym", "->", pos);
      }
      if (ch === "→") {
        this.i += 1;
        return this.tok("sym", "->", pos);
      }
      if (ch === "∀") {
        this.i += 1;
        return this.tok("kw", "forall", pos);
      }
      if (ch === "∃") {
        this.i += 1;
        return this.tok("kw", "exists", pos);
      }

      const symMap = {
        "(": "(",
        ")": ")",
        ",": ",",
        ".": ".",
        "&": "&",
        "∧": "&",
        "|": "|",
        "∨": "|",
        "!": "!",
        "~": "!",
        "¬": "!",
        "=": "=",
      };
      if (symMap[ch]) {
        this.i += 1;
        return this.tok("sym", symMap[ch], pos);
      }

      if (/[0-9]/.test(ch)) {
        let j = this.i;
        while (j < s.length && /[0-9]/.test(s[j])) j++;
        const n = Number(s.slice(this.i, j));
        this.i = j;
        return this.tok("num", n, pos);
      }

      if (/[A-Za-z_]/.test(ch)) {
        let j = this.i;
        while (j < s.length && /[A-Za-z0-9_]/.test(s[j])) j++;
        const raw = s.slice(this.i, j);
        this.i = j;
        const low = raw.toLowerCase();
        if (low === "forall" || low === "exists" || low === "true" || low === "false") {
          return this.tok("kw", low, pos);
        }
        return this.tok("id", raw, pos);
      }

      this.i += 1;
      return this.tok("bad", ch, pos);
    }
  }

  /**
   * AST nodes:
   * - {k:'bool', v:boolean}
   * - {k:'not', a:AST}
   * - {k:'and'|'or'|'imp', a:AST, b:AST}
   * - {k:'quant', q:'forall'|'exists', vars:string[], body:AST}
   * - {k:'pred', name:string, args:Term[]}
   * - {k:'eq', a:Term, b:Term}
   * Term:
   * - {t:'var', name:string}
   * - {t:'const', value:number}
   */

  /** @param {Tokenizer} tz */
  function parseFormula(tz) {
    const ast = parseImp(tz);
    const t = tz.peek();
    if (t.type !== "eof") throw parseErr(t, `Unexpected token "${t.value ?? t.type}"`);
    return ast;
  }

  function parseImp(tz) {
    let left = parseOr(tz);
    const t = tz.peek();
    if (t.type === "sym" && t.value === "->") {
      tz.take();
      const right = parseImp(tz);
      return { k: "imp", a: left, b: right };
    }
    return left;
  }

  function parseOr(tz) {
    let node = parseAnd(tz);
    while (true) {
      const t = tz.peek();
      if (t.type === "sym" && t.value === "|") {
        tz.take();
        const rhs = parseAnd(tz);
        node = { k: "or", a: node, b: rhs };
      } else {
        break;
      }
    }
    return node;
  }

  function parseAnd(tz) {
    let node = parseNot(tz);
    while (true) {
      const t = tz.peek();
      if (t.type === "sym" && t.value === "&") {
        tz.take();
        const rhs = parseNot(tz);
        node = { k: "and", a: node, b: rhs };
      } else {
        break;
      }
    }
    return node;
  }

  function parseNot(tz) {
    const t = tz.peek();
    if (t.type === "sym" && t.value === "!") {
      tz.take();
      return { k: "not", a: parseNot(tz) };
    }
    if (t.type === "kw" && (t.value === "forall" || t.value === "exists")) {
      return parseQuant(tz);
    }
    return parseAtom(tz);
  }

  function parseQuant(tz) {
    const t = tz.take();
    const q = t.value;
    /** @type {string[]} */
    const vars = [];
    while (true) {
      const v = tz.peek();
      if (v.type !== "id") throw parseErr(v, "Expected a variable name after quantifier");
      vars.push(String(tz.take().value));
      const c = tz.peek();
      if (c.type === "sym" && c.value === ",") {
        tz.take();
        continue;
      }
      break;
    }
    const dot = tz.peek();
    if (!(dot.type === "sym" && dot.value === ".")) throw parseErr(dot, 'Expected "." after quantifier variables');
    tz.take();
    const body = parseImp(tz);
    return { k: "quant", q, vars, body };
  }

  function parseAtom(tz) {
    const t = tz.peek();
    if (t.type === "sym" && t.value === "(") {
      tz.take();
      const inner = parseImp(tz);
      const r = tz.peek();
      if (!(r.type === "sym" && r.value === ")")) throw parseErr(r, 'Expected ")"');
      tz.take();
      return inner;
    }
    if (t.type === "kw" && (t.value === "true" || t.value === "false")) {
      tz.take();
      return { k: "bool", v: t.value === "true" };
    }
    if (t.type === "id") {
      // predicate or equality starting with variable-like identifier
      const idTok = tz.take();
      const after = tz.peek();
      if (after.type === "sym" && after.value === "(") {
        // predicate
        tz.take();
        /** @type {any[]} */
        const args = [];
        const nxt = tz.peek();
        if (!(nxt.type === "sym" && nxt.value === ")")) {
          while (true) {
            args.push(parseTerm(tz));
            const c = tz.peek();
            if (c.type === "sym" && c.value === ",") {
              tz.take();
              continue;
            }
            break;
          }
        }
        const close = tz.peek();
        if (!(close.type === "sym" && close.value === ")")) throw parseErr(close, 'Expected ")" after arguments');
        tz.take();
        return { k: "pred", name: String(idTok.value), args };
      }
      // treat as term, then maybe equality
      const leftTerm = { t: "var", name: String(idTok.value) };
      const eq = tz.peek();
      if (eq.type === "sym" && eq.value === "=") {
        tz.take();
        const rightTerm = parseTerm(tz);
        return { k: "eq", a: leftTerm, b: rightTerm };
      }
      // A bare identifier is not a formula in this tiny language
      throw parseErr(eq, `Unexpected identifier "${leftTerm.name}". Use predicates like E(x,y) or P(x).`);
    }
    if (t.type === "num") {
      // allow numeric equality like 0=1
      const leftTerm = parseTerm(tz);
      const eq = tz.peek();
      if (eq.type === "sym" && eq.value === "=") {
        tz.take();
        const rightTerm = parseTerm(tz);
        return { k: "eq", a: leftTerm, b: rightTerm };
      }
      throw parseErr(eq, "A number must appear inside a predicate or an equality");
    }
    if (t.type === "bad") throw parseErr(t, `Bad character "${t.value}"`);
    throw parseErr(t, "Expected a formula");
  }

  function parseTerm(tz) {
    const t = tz.peek();
    if (t.type === "id") {
      tz.take();
      return { t: "var", name: String(t.value) };
    }
    if (t.type === "num") {
      tz.take();
      return { t: "const", value: Number(t.value) };
    }
    throw parseErr(t, "Expected a term (variable or number)");
  }

  function parseErr(tok, msg) {
    const e = new Error(msg);
    // @ts-ignore
    e.pos = tok?.pos ?? 0;
    // @ts-ignore
    e.token = tok;
    return e;
  }

  /** @param {any} ast */
  function collectFreeVars(ast) {
    /** @type {Set<string>} */
    const free = new Set();
    /** @type {Set<string>} */
    const bound = new Set();

    const walkTerm = (t) => {
      if (!t) return;
      if (t.t === "var") {
        if (!bound.has(t.name)) free.add(t.name);
      }
    };

    const walk = (n) => {
      if (!n) return;
      if (n.k === "quant") {
        const pushed = [];
        for (const v of n.vars) {
          if (!bound.has(v)) pushed.push(v);
          bound.add(v);
        }
        walk(n.body);
        for (const v of pushed) bound.delete(v);
        return;
      }
      if (n.k === "pred") {
        for (const a of n.args) walkTerm(a);
        return;
      }
      if (n.k === "eq") {
        walkTerm(n.a);
        walkTerm(n.b);
        return;
      }
      if (n.k === "not") return walk(n.a);
      if (n.k === "and" || n.k === "or" || n.k === "imp") {
        walk(n.a);
        walk(n.b);
        return;
      }
      if (n.k === "bool") return;
    };

    walk(ast);
    return Array.from(free).sort();
  }

  /** @param {any} t @param {Record<string, number>} env */
  function evalTerm(t, env) {
    if (t.t === "const") return t.value;
    if (t.t === "var") {
      if (!(t.name in env)) throw new Error(`Unbound variable "${t.name}"`);
      return env[t.name];
    }
    throw new Error("Unknown term");
  }

  /** @param {any} ast @param {Record<string, number>} env */
  function evalAst(ast, env) {
    switch (ast.k) {
      case "bool":
        return ast.v;
      case "not":
        return !evalAst(ast.a, env);
      case "and":
        return evalAst(ast.a, env) && evalAst(ast.b, env);
      case "or":
        return evalAst(ast.a, env) || evalAst(ast.b, env);
      case "imp":
        return !evalAst(ast.a, env) || evalAst(ast.b, env);
      case "eq": {
        const a = evalTerm(ast.a, env);
        const b = evalTerm(ast.b, env);
        return a === b;
      }
      case "pred": {
        const name = String(ast.name);
        const up = name.toUpperCase();
        if (up === "E") {
          if (ast.args.length !== 2) throw new Error("E expects 2 arguments");
          const a = evalTerm(ast.args[0], env);
          const b = evalTerm(ast.args[1], env);
          if (!Number.isInteger(a) || !Number.isInteger(b)) throw new Error("E arguments must be integers");
          if (a < 0 || a >= structure.n || b < 0 || b >= structure.n) return false;
          return !!structure.E[a][b];
        }
        if (up === "P") {
          if (ast.args.length !== 1) throw new Error("P expects 1 argument");
          const a = evalTerm(ast.args[0], env);
          if (!Number.isInteger(a)) throw new Error("P argument must be an integer");
          if (a < 0 || a >= structure.n) return false;
          return !!structure.P[a];
        }
        throw new Error(`Unknown predicate "${name}". Use E(x,y) and P(x).`);
      }
      case "quant": {
        const q = ast.q;
        const vars = ast.vars;
        const body = ast.body;
        if (!vars.length) return evalAst(body, env);
        const go = (idx) => {
          if (idx >= vars.length) return evalAst(body, env);
          const v = vars[idx];
          if (q === "forall") {
            for (let a = 0; a < structure.n; a++) {
              env[v] = a;
              if (!go(idx + 1)) return false;
            }
            return true;
          }
          for (let a = 0; a < structure.n; a++) {
            env[v] = a;
            if (go(idx + 1)) return true;
          }
          return false;
        };
        const out = go(0);
        for (const v of vars) delete env[v];
        return out;
      }
      default:
        throw new Error("Unknown AST node");
    }
  }

  function enumerateAssignments(vars, cap) {
    const n = structure.n;
    const total = Math.pow(n, vars.length);
    if (!Number.isFinite(total) || total <= 0) return { mode: "none", total: 0, iter: () => [] };
    if (vars.length === 0) return { mode: "none", total: 1, iter: () => [/** @type {Record<string, number>} */ ({})] };

    const exact = total <= cap;
    if (exact) {
      const iter = () => {
        /** @type {Record<string, number>[]} */
        const out = [];
        const digits = Array.from({ length: vars.length }, () => 0);
        for (let k = 0; k < total; k++) {
          /** @type {Record<string, number>} */
          const env = {};
          for (let i = 0; i < vars.length; i++) env[vars[i]] = digits[i];
          out.push(env);
          for (let i = vars.length - 1; i >= 0; i--) {
            digits[i]++;
            if (digits[i] < n) break;
            digits[i] = 0;
          }
        }
        return out;
      };
      return { mode: "exact", total, iter };
    }

    const sampleCount = clamp(Math.floor(cap), 200, cap);
    const iter = () => {
      /** @type {Record<string, number>[]} */
      const out = [];
      for (let k = 0; k < sampleCount; k++) {
        /** @type {Record<string, number>} */
        const env = {};
        for (const v of vars) env[v] = (Math.random() * n) | 0;
        out.push(env);
      }
      return out;
    };
    return { mode: "sample", total, iter };
  }

  function parseCached() {
    const text = formulaInput.value.trim();
    if (text === cached.text && cached.ast) return cached;
    cached = { text, ast: null, freeVars: [], err: "" };
    if (!text) {
      cached.err = "Type a formula first.";
      return cached;
    }
    try {
      const tz = new Tokenizer(text);
      const ast = parseFormula(tz);
      const freeVars = collectFreeVars(ast);
      cached.ast = ast;
      cached.freeVars = freeVars;
      cached.err = "";
      return cached;
    } catch (e) {
      const err = /** @type {any} */ (e);
      const pos = typeof err.pos === "number" ? err.pos : 0;
      const caret = " ".repeat(clamp(pos, 0, Math.max(0, text.length))) + "^";
      cached.err = `${err.message}\n${text}\n${caret}`;
      return cached;
    }
  }

  function evaluateNow() {
    const t0 = performance.now();
    const parsed = parseCached();
    if (!parsed.ast) {
      setStatus(parsed.err || "Parse error.", "error");
      setResult("!", "warn", "Parse error", "Fix the formula, then evaluate again.", parsed.err || "");
      lastEval = { ok: false, summary: "", detail: "", badge: "!", badgeClass: "warn" };
      return;
    }

    try {
      setStatus("", "");
      const free = parsed.freeVars;
      if (free.length === 0) {
        const env = {};
        const val = evalAst(parsed.ast, env);
        const t1 = performance.now();
        const badge = val ? "T" : "F";
        const badgeClass = val ? "good" : "bad";
        const line = val ? "True in this structure." : "False in this structure.";
        const sub = `n=${structure.n}, time ${fmtMs(t1 - t0)}`;
        setResult(badge, badgeClass, line, sub, "");
        lastEval = { ok: true, summary: line, detail: "", badge, badgeClass };
        return;
      }

      const cap = 5000;
      const enumd = enumerateAssignments(free, cap);
      const envs = enumd.iter();
      let sat = 0;
      /** @type {Record<string, number>[]} */
      const examples = [];
      for (const env0 of envs) {
        const env = { ...env0 };
        const val = evalAst(parsed.ast, env);
        if (val) {
          sat++;
          if (examples.length < 6) examples.push(env0);
        }
      }

      const t1 = performance.now();
      const denom = enumd.mode === "exact" ? enumd.total : envs.length;
      const ratio = denom > 0 ? sat / denom : 0;
      const approx = enumd.mode === "sample";
      const line = approx
        ? `About ${(ratio * 100).toFixed(1)}% of sampled assignments satisfy it.`
        : `${sat} of ${denom} assignments satisfy it.`;

      const badge = ratio > 0.5 ? "✓" : ratio === 0 ? "0" : "·";
      const badgeClass = ratio === 0 ? "bad" : ratio > 0.5 ? "good" : "";

      const sub = `${free.join(", ")} free, n=${structure.n}, ${approx ? `sample ${denom}` : `exact ${denom}`}, time ${fmtMs(
        t1 - t0,
      )}`;

      let detail = "";
      if (examples.length) {
        detail += "Examples:\n";
        for (const ex of examples) {
          const parts = free.map((v) => `${v}=${ex[v]}`).join(", ");
          detail += `{ ${parts} }\n`;
        }
      } else {
        detail = "No satisfying assignment found in this check.";
      }

      if (enumd.mode === "sample") detail += "\nSampling is on because the full space is large.";
      setResult(badge, badgeClass, line, sub, detail.trim());
      lastEval = { ok: true, summary: line, detail, badge, badgeClass };
    } catch (e) {
      const t1 = performance.now();
      const msg = e instanceof Error ? e.message : String(e);
      setStatus(msg, "error");
      setResult("!", "warn", "Evaluation error", `time ${fmtMs(t1 - t0)}`, msg);
      lastEval = { ok: false, summary: "", detail: msg, badge: "!", badgeClass: "warn" };
    }
  }

  function autoEvalMaybe() {
    // Debounced by animation frame via scheduleDraw, keep eval cheap.
    const parsed = parseCached();
    if (!parsed.ast) return;
    evaluateNow();
  }

  // UI wiring
  function renderPresets() {
    presetGrid.innerHTML = "";
    for (const p of PRESETS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "preset";
      b.innerHTML = `<div class="presetTitle">${escapeHtml(p.title)}</div><div class="presetFormula">${escapeHtml(
        p.f,
      )}</div>`;
      b.addEventListener("click", () => {
        formulaInput.value = p.f;
        cached.text = "";
        evaluateNow();
      });
      presetGrid.appendChild(b);
    }
  }

  function updateHudLabels() {
    nValue.textContent = String(structure.n);
    edgeDensityValue.textContent = `${edgeDensity.value}%`;
    pDensityValue.textContent = `${pDensity.value}%`;
  }

  function setHint(text) {
    hudHint.textContent = text;
  }

  function onCanvasPointer(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    const hit = edgeAt(x, y);
    if (hit < 0) {
      selectedSource = -1;
      setHint("Ready.");
      scheduleDraw();
      return;
    }

    if (ev.shiftKey) {
      structure.P[hit] = !structure.P[hit];
      setHint(structure.P[hit] ? `P(${hit}) is now true.` : `P(${hit}) is now false.`);
      scheduleDraw();
      autoEvalMaybe();
      return;
    }

    if (selectedSource < 0) {
      selectedSource = hit;
      setHint(`Source set to ${hit}. Click a target node to toggle E(${hit}, target).`);
      scheduleDraw();
      return;
    }

    const i = selectedSource;
    const j = hit;
    structure.E[i][j] = !structure.E[i][j];
    setHint(structure.E[i][j] ? `Added E(${i},${j}).` : `Removed E(${i},${j}).`);
    scheduleDraw();
    autoEvalMaybe();
  }

  function init() {
    renderPresets();
    updateHudLabels();

    randomizeStructure();
    scheduleDraw();
    evaluateNow();

    window.addEventListener("resize", () => scheduleDraw(), { passive: true });
    canvas.addEventListener("pointerdown", onCanvasPointer, { passive: true });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        selectedSource = -1;
        setHint("Selection cleared.");
        scheduleDraw();
      }
    });

    nRange.addEventListener("input", () => {
      const newN = Number(nRange.value);
      resizeStructure(newN);
      updateHudLabels();
      scheduleDraw();
      autoEvalMaybe();
    });

    edgeDensity.addEventListener("input", () => updateHudLabels());
    pDensity.addEventListener("input", () => updateHudLabels());

    randomizeBtn.addEventListener("click", () => {
      randomizeStructure();
      selectedSource = -1;
      setHint("Randomized.");
      scheduleDraw();
      autoEvalMaybe();
    });

    clearBtn.addEventListener("click", () => {
      clearStructure();
      selectedSource = -1;
      setHint("Cleared.");
      scheduleDraw();
      autoEvalMaybe();
    });

    evalBtn.addEventListener("click", () => evaluateNow());
    formulaInput.addEventListener("input", () => {
      cached.text = "";
      setStatus("", "");
    });

    presetBtn.addEventListener("click", () => {
      const body = `
        <div style="margin-bottom:10px">Click a preset on the right, or paste it into the formula box.</div>
        <div class="mono" style="white-space:pre-wrap;line-height:1.35">
E(x,y) is the edge relation.\nP(x) is the marked set.\nNumbers like 0 and 1 are allowed as constants.\n
Example:\nforall x. (P(x) -> exists y. (P(y) & E(x,y)))
        </div>
      `;
      openDialog("Presets", body);
    });

    helpBtn.addEventListener("click", () => {
      const body = `
        <div class="mono" style="white-space:pre-wrap;line-height:1.4">
Tokens:\n  forall x.  exists y.  !  &  |  ->  ( )  ,  =\n
Predicates:\n  E(x,y)   directed edge\n  P(x)     marked node\n
Notes:\n  You can write "forall x,y. ..." and "exists x,y. ...".\n  Free variables are allowed. The tool counts satisfying assignments.\n  If the assignment space is huge, it samples.\n
Canvas controls:\n  Click a node, then click another to toggle E(source,target).\n  Shift-click a node to toggle P(node).\n  Escape clears the current source.\n        </div>
      `;
      openDialog("Syntax", body);
    });

    dialog.addEventListener("click", (ev) => {
      if (ev.target === dialog) dialog.close();
    });
  }

  init();
})();
