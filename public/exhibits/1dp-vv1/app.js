const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

function choice(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function fmtEnv(env, vars) {
  const keys = (vars && vars.length ? vars : Object.keys(env)).slice().sort();
  if (!keys.length) return "(no variables)";
  return keys.map((k) => `${k}=${env[k]}`).join(", ");
}

function shallowPick(obj, keys) {
  const out = {};
  for (const k of keys) out[k] = obj[k];
  return out;
}

class Tokenizer {
  constructor(input) {
    this.s = input;
    this.i = 0;
    this.tokens = [];
  }

  isWS(ch) {
    return ch === " " || ch === "\n" || ch === "\t" || ch === "\r";
  }

  isAlpha(ch) {
    return (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_";
  }

  isAlnum(ch) {
    return this.isAlpha(ch) || (ch >= "0" && ch <= "9");
  }

  peek(n = 0) {
    return this.s[this.i + n] ?? "";
  }

  eat(n = 1) {
    this.i += n;
  }

  push(type, value, pos) {
    this.tokens.push({ type, value, pos });
  }

  tokenize() {
    while (this.i < this.s.length) {
      const ch = this.peek();
      const pos = this.i;

      if (this.isWS(ch)) {
        this.eat();
        continue;
      }

      const two = ch + this.peek(1);
      const three = two + this.peek(2);

      if (three === "<->") {
        this.push("OP", "<->", pos);
        this.eat(3);
        continue;
      }
      if (two === "->") {
        this.push("OP", "->", pos);
        this.eat(2);
        continue;
      }
      if (two === "!=") {
        this.push("NEQ", "!=", pos);
        this.eat(2);
        continue;
      }

      if (ch === "↔") {
        this.push("OP", "<->", pos);
        this.eat();
        continue;
      }
      if (ch === "→") {
        this.push("OP", "->", pos);
        this.eat();
        continue;
      }
      if (ch === "∧") {
        this.push("OP", "and", pos);
        this.eat();
        continue;
      }
      if (ch === "∨") {
        this.push("OP", "or", pos);
        this.eat();
        continue;
      }
      if (ch === "¬") {
        this.push("OP", "not", pos);
        this.eat();
        continue;
      }
      if (ch === "∀") {
        this.push("Q", "forall", pos);
        this.eat();
        continue;
      }
      if (ch === "∃") {
        this.push("Q", "exists", pos);
        this.eat();
        continue;
      }
      if (ch === "≠") {
        this.push("NEQ", "!=", pos);
        this.eat();
        continue;
      }

      if (ch === "(" || ch === ")" || ch === "," || ch === ".") {
        this.push(ch, ch, pos);
        this.eat();
        continue;
      }
      if (ch === "=") {
        this.push("EQ", "=", pos);
        this.eat();
        continue;
      }

      if (this.isAlpha(ch)) {
        let j = this.i + 1;
        while (j < this.s.length && this.isAlnum(this.s[j])) j++;
        const raw = this.s.slice(this.i, j);
        const lower = raw.toLowerCase();

        if (lower === "forall" || lower === "exists") {
          this.push("Q", lower, pos);
        } else if (lower === "and" || lower === "or" || lower === "not") {
          this.push("OP", lower, pos);
        } else if (lower === "true" || lower === "false") {
          this.push("BOOL", lower, pos);
        } else if (raw[0] >= "a" && raw[0] <= "z") {
          this.push("VAR", raw, pos);
        } else {
          this.push("IDENT", raw, pos);
        }

        this.i = j;
        continue;
      }

      throw new Error(`Unexpected character '${ch}' at position ${pos}.`);
    }

    this.push("EOF", "", this.i);
    return this.tokens;
  }
}

class Parser {
  constructor(tokens) {
    this.t = tokens;
    this.i = 0;
  }

  peek() {
    return this.t[this.i];
  }

  eat(type, value) {
    const tok = this.peek();
    if (type && tok.type !== type) {
      throw new Error(`Expected ${type} but got ${tok.type} at position ${tok.pos}.`);
    }
    if (value && tok.value !== value) {
      throw new Error(`Expected '${value}' but got '${tok.value}' at position ${tok.pos}.`);
    }
    this.i++;
    return tok;
  }

  match(type, value) {
    const tok = this.peek();
    if (!tok) return false;
    if (type && tok.type !== type) return false;
    if (value && tok.value !== value) return false;
    return true;
  }

  parse() {
    const node = this.parseIff();
    this.eat("EOF");
    return node;
  }

  parseIff() {
    let left = this.parseImplies();
    while (this.match("OP", "<->")) {
      this.eat("OP", "<->");
      const right = this.parseImplies();
      left = { type: "bin", op: "iff", left, right };
    }
    return left;
  }

  parseImplies() {
    let left = this.parseOr();
    while (this.match("OP", "->")) {
      this.eat("OP", "->");
      const right = this.parseOr();
      left = { type: "bin", op: "implies", left, right };
    }
    return left;
  }

  parseOr() {
    let left = this.parseAnd();
    while (this.match("OP", "or")) {
      this.eat("OP", "or");
      const right = this.parseAnd();
      left = { type: "bin", op: "or", left, right };
    }
    return left;
  }

  parseAnd() {
    let left = this.parseNot();
    while (this.match("OP", "and")) {
      this.eat("OP", "and");
      const right = this.parseNot();
      left = { type: "bin", op: "and", left, right };
    }
    return left;
  }

  parseNot() {
    if (this.match("OP", "not")) {
      this.eat("OP", "not");
      return { type: "not", expr: this.parseNot() };
    }
    if (this.match("Q")) {
      return this.parseQuant();
    }
    return this.parseAtomish();
  }

  parseQuant() {
    const q = this.eat("Q").value; // forall | exists
    const vars = [];
    const first = this.eat("VAR").value;
    vars.push(first);
    while (this.match(",")) {
      this.eat(",");
      vars.push(this.eat("VAR").value);
    }
    this.eat(".");
    const body = this.parseIff();
    return { type: "quant", quant: q, vars, body };
  }

  parseAtomish() {
    if (this.match("(")) {
      this.eat("(");
      const inner = this.parseIff();
      this.eat(")");
      return inner;
    }
    if (this.match("BOOL")) {
      const v = this.eat("BOOL").value === "true";
      return { type: "bool", value: v };
    }

    const tok = this.peek();
    if (tok.type === "IDENT") {
      const name = this.eat("IDENT").value;
      this.eat("(");
      const args = [this.eat("VAR").value];
      if (this.match(",")) {
        this.eat(",");
        args.push(this.eat("VAR").value);
      }
      this.eat(")");
      return { type: "pred", name, args };
    }

    if (tok.type === "VAR") {
      const left = this.eat("VAR").value;
      if (this.match("EQ")) {
        this.eat("EQ");
        const right = this.eat("VAR").value;
        return { type: "eq", left, right, neg: false };
      }
      if (this.match("NEQ")) {
        this.eat("NEQ");
        const right = this.eat("VAR").value;
        return { type: "eq", left, right, neg: true };
      }
      throw new Error(
        `Unexpected variable '${left}' at position ${tok.pos}. Expected '=' or '!='.`
      );
    }

    throw new Error(`Unexpected token ${tok.type} at position ${tok.pos}.`);
  }
}

function formatFormula(node) {
  const prec = (n) => {
    if (!n) return 99;
    if (n.type === "quant") return 1;
    if (n.type === "bin") {
      if (n.op === "iff") return 2;
      if (n.op === "implies") return 3;
      if (n.op === "or") return 4;
      if (n.op === "and") return 5;
    }
    if (n.type === "not") return 6;
    return 99;
  };

  const par = (s, need) => (need ? `(${s})` : s);

  const go = (n, parentP = 0) => {
    if (n.type === "bool") return n.value ? "true" : "false";
    if (n.type === "pred") return `${n.name}(${n.args.join(", ")})`;
    if (n.type === "eq") return `${n.left} ${n.neg ? "!=" : "="} ${n.right}`;
    if (n.type === "not") {
      const inner = go(n.expr, prec(n));
      const need = prec(n.expr) < prec(n);
      return `not ${par(inner, need)}`;
    }
    if (n.type === "quant") {
      return `${n.quant} ${n.vars.join(", ")}. ${go(n.body, prec(n))}`;
    }
    if (n.type === "bin") {
      const p = prec(n);
      const L = go(n.left, p);
      const R = go(n.right, p + (n.op === "implies" ? -1 : 0));
      const op =
        n.op === "and"
          ? "and"
          : n.op === "or"
            ? "or"
            : n.op === "implies"
              ? "->"
              : "<->";
      const needL = prec(n.left) < p;
      const needR =
        prec(n.right) < p || (n.op === "implies" && prec(n.right) === p);
      return par(`${par(L, needL)} ${op} ${par(R, needR)}`, p < parentP);
    }
    return "";
  };

  return go(node);
}

function evalFormula(node, world, env) {
  const err = (msg) => ({ value: false, error: msg });

  const getVar = (v) => {
    if (!(v in env)) return { ok: false, val: null };
    return { ok: true, val: env[v] };
  };

  const evalAtom = (n) => {
    if (n.type === "bool") return { value: n.value };
    if (n.type === "eq") {
      const a = getVar(n.left);
      const b = getVar(n.right);
      if (!a.ok || !b.ok) return err("Unbound variable in equality.");
      const v = a.val === b.val;
      return { value: n.neg ? !v : v };
    }
    if (n.type === "pred") {
      const name = n.name;
      if (name !== "P" && name !== "Q" && name !== "R") {
        return err(`Unknown symbol '${name}'. Use P, Q, R.`);
      }
      if (name === "R") {
        if (n.args.length !== 2) return err("R expects two variables: R(x, y).");
        const a = getVar(n.args[0]);
        const b = getVar(n.args[1]);
        if (!a.ok || !b.ok) return err("Unbound variable in R(x, y).");
        return { value: world.R[a.val][b.val] === true };
      }
      if (n.args.length !== 1) return err(`${name} expects one variable: ${name}(x).`);
      const a = getVar(n.args[0]);
      if (!a.ok) return err(`Unbound variable '${n.args[0]}'.`);
      return { value: (name === "P" ? world.P : world.Q).has(a.val) };
    }
    return err("Invalid atom.");
  };

  const combineExplain = (a, b) => {
    return {
      witness: a.witness ?? b.witness,
      counterexample: a.counterexample ?? b.counterexample,
      error: a.error ?? b.error,
    };
  };

  const go = (n) => {
    if (n.type === "bool" || n.type === "pred" || n.type === "eq") return evalAtom(n);

    if (n.type === "not") {
      const r = go(n.expr);
      return { value: !r.value, ...combineExplain(r, {}) };
    }

    if (n.type === "bin") {
      const a = go(n.left);
      if (a.error) return a;

      if (n.op === "and") {
        if (!a.value) return { value: false, ...combineExplain(a, {}) };
        const b = go(n.right);
        return { value: a.value && b.value, ...combineExplain(a, b), error: b.error };
      }

      if (n.op === "or") {
        if (a.value) return { value: true, ...combineExplain(a, {}) };
        const b = go(n.right);
        return { value: a.value || b.value, ...combineExplain(a, b), error: b.error };
      }

      if (n.op === "implies") {
        if (!a.value) return { value: true };
        const b = go(n.right);
        return { value: !!b.value, ...combineExplain(a, b), error: b.error };
      }

      if (n.op === "iff") {
        const b = go(n.right);
        if (b.error) return b;
        return { value: a.value === b.value };
      }
    }

    if (n.type === "quant") {
      const vars = n.vars;
      const domain = world.n;
      const q = n.quant;

      const rec = (k) => {
        if (k >= vars.length) {
          const r = go(n.body);
          return r;
        }
        const v = vars[k];
        for (let a = 0; a < domain; a++) {
          env[v] = a;
          const r = rec(k + 1);
          if (r.error) return r;
          if (q === "exists" && r.value) {
            return { value: true, witness: shallowPick(env, vars) };
          }
          if (q === "forall" && !r.value) {
            return { value: false, counterexample: shallowPick(env, vars) };
          }
        }
        return { value: q === "forall" ? true : false };
      };

      const out = rec(0);
      for (const v of vars) delete env[v];
      return out;
    }

    return err("Invalid formula node.");
  };

  return go(node);
}

function makeWorld(n) {
  const R = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
  return {
    n,
    P: new Set(),
    Q: new Set(),
    R,
  };
}

function resizeCanvasToDisplaySize(canvas) {
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    return { w, h, dpr };
  }
  return { w, h, dpr };
}

function drawWorld(canvas, world) {
  const { w, h, dpr } = resizeCanvasToDisplaySize(canvas);
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, w, h);

  const n = world.n;
  const cx = w / 2;
  const cy = h / 2;
  const radius = Math.max(60 * dpr, Math.min(w, h) * 0.34);
  const pts = [];

  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    pts.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius]);
  }

  const arrow = (x1, y1, x2, y2, color, alpha) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    const pad = 17 * dpr;
    const sx = x1 + ux * pad;
    const sy = y1 + uy * pad;
    const ex = x2 - ux * pad;
    const ey = y2 - uy * pad;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const ah = 10 * dpr;
    const aw = 6 * dpr;
    const bx = ex - ux * ah;
    const by = ey - uy * ah;
    const px = -uy;
    const py = ux;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(bx + px * aw, by + py * aw);
    ctx.lineTo(bx - px * aw, by - py * aw);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (!world.R[i][j]) continue;
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[j];
      const self = i === j;
      if (self) continue;
      arrow(x1, y1, x2, y2, "rgba(121,198,255,.75)", 0.85);
    }
  }

  for (let i = 0; i < n; i++) {
    if (!world.R[i][i]) continue;
    const [x, y] = pts[i];
    ctx.save();
    ctx.strokeStyle = "rgba(255,211,106,.75)";
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    ctx.arc(x + 16 * dpr, y - 14 * dpr, 10 * dpr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (let i = 0; i < n; i++) {
    const [x, y] = pts[i];
    const inP = world.P.has(i);
    const inQ = world.Q.has(i);
    const fill = inP && inQ ? "rgba(255,211,106,.85)" : inP ? "rgba(121,198,255,.85)" : inQ ? "rgba(54,212,142,.85)" : "rgba(255,255,255,.16)";
    const stroke = inP && inQ ? "rgba(255,211,106,.95)" : inP ? "rgba(121,198,255,.95)" : inQ ? "rgba(54,212,142,.95)" : "rgba(255,255,255,.22)";
    ctx.save();
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    ctx.arc(x, y, 15 * dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,.92)";
    ctx.font = `${12 * dpr}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i), x, y + 0.5 * dpr);
    ctx.restore();
  }
}

function createMatrix(world, wrapEl, onToggle) {
  wrapEl.innerHTML = "";
  const table = document.createElement("table");
  table.className = "matrix";
  const thead = document.createElement("thead");
  const hr = document.createElement("tr");
  hr.appendChild(document.createElement("th"));
  for (let j = 0; j < world.n; j++) {
    const th = document.createElement("th");
    th.textContent = String(j);
    hr.appendChild(th);
  }
  thead.appendChild(hr);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  for (let i = 0; i < world.n; i++) {
    const tr = document.createElement("tr");
    const th = document.createElement("th");
    th.textContent = String(i);
    tr.appendChild(th);
    for (let j = 0; j < world.n; j++) {
      const td = document.createElement("td");
      const b = document.createElement("button");
      b.type = "button";
      b.className = "cellBtn" + (world.R[i][j] ? " on" : "") + (i === j ? " diag" : "");
      b.textContent = world.R[i][j] ? "1" : "0";
      b.setAttribute("aria-label", `Toggle R(${i}, ${j})`);
      b.dataset.i = String(i);
      b.dataset.j = String(j);
      b.addEventListener("click", () => {
        const ii = Number(b.dataset.i);
        const jj = Number(b.dataset.j);
        world.R[ii][jj] = !world.R[ii][jj];
        b.classList.toggle("on", world.R[ii][jj]);
        b.textContent = world.R[ii][jj] ? "1" : "0";
        onToggle();
      });
      td.appendChild(b);
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  wrapEl.appendChild(table);
}

function createPredicateChecks(world, el, name, onChange) {
  el.innerHTML = "";
  const set = name === "P" ? world.P : world.Q;
  for (let i = 0; i < world.n; i++) {
    const label = document.createElement("label");
    label.className = "chk";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = set.has(i);
    input.addEventListener("change", () => {
      if (input.checked) set.add(i);
      else set.delete(i);
      onChange();
    });
    const text = document.createElement("span");
    text.className = "mono";
    text.textContent = String(i);
    label.appendChild(input);
    label.appendChild(text);
    el.appendChild(label);
  }
}

function setResult(kind, text, detail) {
  const dot = document.getElementById("resultDot");
  const t = document.getElementById("resultText");
  const d = document.getElementById("resultDetail");

  dot.classList.remove("good", "bad", "warn");
  if (kind) dot.classList.add(kind);
  t.textContent = text;
  d.textContent = detail || "";
}

function safeParse(input) {
  const tok = new Tokenizer(input).tokenize();
  const ast = new Parser(tok).parse();
  return ast;
}

function main() {
  const domainSize = document.getElementById("domainSize");
  const domainBadge = document.getElementById("domainBadge");
  const predP = document.getElementById("predP");
  const predQ = document.getElementById("predQ");
  const matrixWrap = document.getElementById("matrixWrap");
  const viz = document.getElementById("viz");
  const formula = document.getElementById("formula");
  const examplesEl = document.getElementById("examples");

  let world = makeWorld(Number(domainSize.value));

  const updateBadge = () => {
    domainBadge.textContent = String(world.n);
  };

  const redraw = () => {
    updateBadge();
    drawWorld(viz, world);
  };

  const rebuild = () => {
    createPredicateChecks(world, predP, "P", redraw);
    createPredicateChecks(world, predQ, "Q", redraw);
    createMatrix(world, matrixWrap, redraw);
    redraw();
  };

  const resetWorld = (n) => {
    world = makeWorld(n);
    for (let i = 0; i < world.n; i++) {
      if (i % 3 === 0) world.P.add(i);
      if (i % 3 === 1) world.Q.add(i);
    }
    rebuild();
  };

  const randomize = () => {
    world.P.clear();
    world.Q.clear();
    for (let i = 0; i < world.n; i++) {
      if (Math.random() < 0.42) world.P.add(i);
      if (Math.random() < 0.42) world.Q.add(i);
    }
    for (let i = 0; i < world.n; i++) {
      for (let j = 0; j < world.n; j++) {
        const p = i === j ? 0.16 : 0.22;
        world.R[i][j] = Math.random() < p;
      }
    }
    rebuild();
  };

  const clear = () => {
    world.P.clear();
    world.Q.clear();
    for (let i = 0; i < world.n; i++) for (let j = 0; j < world.n; j++) world.R[i][j] = false;
    rebuild();
  };

  const doEval = () => {
    let ast;
    try {
      ast = safeParse(formula.value);
    } catch (e) {
      setResult("warn", "Parse error.", String(e.message || e));
      return;
    }

    const env = {};
    const r = evalFormula(ast, world, env);
    if (r.error) {
      setResult("warn", "Could not evaluate.", r.error);
      return;
    }
    if (r.value) {
      const detail = r.witness ? `Witness: ${fmtEnv(r.witness)}` : "";
      setResult("good", "True in this world.", detail);
    } else {
      const detail = r.counterexample ? `Counterexample: ${fmtEnv(r.counterexample)}` : "";
      setResult("bad", "False in this world.", detail);
    }
  };

  const doFormat = () => {
    try {
      const ast = safeParse(formula.value);
      formula.value = formatFormula(ast);
      setResult(null, "Formatted.", "");
    } catch (e) {
      setResult("warn", "Could not format.", String(e.message || e));
    }
  };

  domainSize.addEventListener("input", () => {
    const n = clamp(Number(domainSize.value), 1, 7);
    resetWorld(n);
    setResult(null, "World resized.", "");
  });

  document.getElementById("randomizeWorld").addEventListener("click", () => {
    randomize();
    setResult(null, "Randomized.", "");
  });
  document.getElementById("clearWorld").addEventListener("click", () => {
    clear();
    setResult(null, "Cleared.", "");
  });
  document.getElementById("evaluate").addEventListener("click", doEval);
  document.getElementById("format").addEventListener("click", doFormat);

  formula.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      doEval();
    }
  });

  const examples = [
    {
      title: "Everybody in P has an R-edge to some Q",
      code: "forall x. (P(x) -> exists y. (R(x, y) and Q(y)))",
    },
    {
      title: "There is a point that reaches itself",
      code: "exists x. R(x, x)",
    },
    {
      title: "R is antisymmetric",
      code: "forall x, y. ((R(x, y) and R(y, x)) -> x = y)",
    },
    {
      title: "P and Q overlap",
      code: "exists x. (P(x) and Q(x))",
    },
    {
      title: "R has no 2-cycles",
      code: "forall x, y. (R(x, y) -> not R(y, x))",
    },
    {
      title: "Everything is either in P or Q",
      code: "forall x. (P(x) or Q(x))",
    },
  ];

  for (const ex of examples) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ex";
    b.addEventListener("click", () => {
      formula.value = ex.code;
      doFormat();
      doEval();
    });
    const t = document.createElement("div");
    t.className = "ex__title";
    t.textContent = ex.title;
    const c = document.createElement("div");
    c.className = "ex__code";
    c.textContent = ex.code;
    b.appendChild(t);
    b.appendChild(c);
    examplesEl.appendChild(b);
  }

  resetWorld(world.n);
  redraw();
  doEval();

  const ro = new ResizeObserver(() => redraw());
  ro.observe(viz);
}

window.addEventListener("DOMContentLoaded", main);
