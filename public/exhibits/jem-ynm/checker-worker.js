const KEYWORDS = new Set(["forall", "exists", "and", "or", "not"]);

function isAlpha(ch) {
  return /[A-Za-z_]/.test(ch);
}

function isAlnum(ch) {
  return /[A-Za-z0-9_]/.test(ch);
}

function tokenize(input) {
  const s = String(input || "");
  const out = [];
  let i = 0;

  const push = (type, value) => out.push({ type, value });

  while (i < s.length) {
    const ch = s[i];
    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
      i++;
      continue;
    }
    if (ch === "(" || ch === ")" || ch === "," || ch === ".") {
      push(ch, ch);
      i++;
      continue;
    }
    if (ch === "!" || ch === "~" || ch === "&" || ch === "|" || ch === "=") {
      push(ch, ch);
      i++;
      continue;
    }
    if (s.startsWith("<->", i)) {
      push("<->", "<->");
      i += 3;
      continue;
    }
    if (s.startsWith("->", i)) {
      push("->", "->");
      i += 2;
      continue;
    }
    if (ch === "∀") {
      push("forall", "forall");
      i++;
      continue;
    }
    if (ch === "∃") {
      push("exists", "exists");
      i++;
      continue;
    }
    if (isAlpha(ch)) {
      let j = i + 1;
      while (j < s.length && isAlnum(s[j])) j++;
      const ident = s.slice(i, j);
      const low = ident.toLowerCase();
      if (KEYWORDS.has(low)) push(low, low);
      else push("ident", ident);
      i = j;
      continue;
    }
    throw new Error(`Unexpected character "${ch}" at ${i + 1}`);
  }
  push("eof", "");
  return out;
}

function Parser(tokens) {
  this.tokens = tokens;
  this.i = 0;
}

Parser.prototype.peek = function () {
  return this.tokens[this.i] || { type: "eof", value: "" };
};

Parser.prototype.eat = function (type) {
  const t = this.peek();
  if (t.type !== type) throw new Error(`Expected ${type} but got ${t.type}`);
  this.i++;
  return t;
};

Parser.prototype.maybe = function (type) {
  const t = this.peek();
  if (t.type === type) {
    this.i++;
    return t;
  }
  return null;
};

Parser.prototype.parse = function () {
  const f = this.parseIff();
  if (this.peek().type !== "eof") throw new Error(`Unexpected token ${this.peek().type}`);
  return f;
};

Parser.prototype.parseIff = function () {
  let left = this.parseImp();
  while (this.maybe("<->")) {
    const right = this.parseImp();
    left = { type: "iff", left, right };
  }
  return left;
};

Parser.prototype.parseImp = function () {
  let left = this.parseOr();
  while (this.maybe("->")) {
    const right = this.parseOr();
    left = { type: "imp", left, right };
  }
  return left;
};

Parser.prototype.parseOr = function () {
  let left = this.parseAnd();
  while (true) {
    if (this.maybe("|") || this.maybe("or")) {
      const right = this.parseAnd();
      left = { type: "or", left, right };
      continue;
    }
    break;
  }
  return left;
};

Parser.prototype.parseAnd = function () {
  let left = this.parseUnary();
  while (true) {
    if (this.maybe("&") || this.maybe("and")) {
      const right = this.parseUnary();
      left = { type: "and", left, right };
      continue;
    }
    break;
  }
  return left;
};

Parser.prototype.parseUnary = function () {
  if (this.maybe("!") || this.maybe("~") || this.maybe("not")) {
    return { type: "not", inner: this.parseUnary() };
  }

  if (this.peek().type === "forall" || this.peek().type === "exists") {
    const q = this.peek().type;
    this.i++;
    const vars = [];
    const first = this.eat("ident").value;
    vars.push(first);
    while (this.maybe(",")) vars.push(this.eat("ident").value);
    this.maybe(".");
    const body = this.parseUnary();
    return { type: q, vars, body };
  }

  return this.parseAtom();
};

Parser.prototype.parseAtom = function () {
  if (this.maybe("(")) {
    const f = this.parseIff();
    this.eat(")");
    return f;
  }

  const a = this.eat("ident").value;
  if (this.maybe("=")) {
    const b = this.eat("ident").value;
    return { type: "eq", a, b };
  }

  if (this.maybe("(")) {
    const args = [];
    if (this.peek().type !== ")") {
      args.push(this.eat("ident").value);
      while (this.maybe(",")) args.push(this.eat("ident").value);
    }
    this.eat(")");
    return { type: "pred", name: a, args };
  }

  throw new Error(`Expected "=" or "(" after identifier "${a}"`);
};

function freeVars(ast) {
  const free = new Set();

  function walk(node, bound) {
    switch (node.type) {
      case "eq": {
        if (!bound.has(node.a)) free.add(node.a);
        if (!bound.has(node.b)) free.add(node.b);
        return;
      }
      case "pred": {
        for (const v of node.args) if (!bound.has(v)) free.add(v);
        return;
      }
      case "not":
        walk(node.inner, bound);
        return;
      case "and":
      case "or":
      case "imp":
      case "iff":
        walk(node.left, bound);
        walk(node.right, bound);
        return;
      case "forall":
      case "exists": {
        const nb = new Set(bound);
        for (const v of node.vars) nb.add(v);
        walk(node.body, nb);
        return;
      }
      default:
        throw new Error(`Unknown node type ${node.type}`);
    }
  }

  walk(ast, new Set());
  return Array.from(free).sort();
}

function evalFormula(ast, struct, env) {
  const n = struct.n;
  const E = struct.E;
  const P = struct.P;

  const cloneEnv = (e) => {
    const out = {};
    for (const k in e) out[k] = e[k];
    return out;
  };

  const getVar = (v) => {
    if (!(v in env)) throw new Error(`Unbound variable "${v}"`);
    const val = env[v];
    if (val < 0 || val >= n) throw new Error(`Bad value for "${v}"`);
    return val;
  };

  const evalNode = (node) => {
    switch (node.type) {
      case "eq": {
        const a = getVar(node.a);
        const b = getVar(node.b);
        return { val: a === b, cert: cloneEnv(env) };
      }
      case "pred": {
        const name = String(node.name);
        if (name === "E") {
          if (node.args.length !== 2) throw new Error("E expects 2 args");
          const x = getVar(node.args[0]);
          const y = getVar(node.args[1]);
          return { val: !!E[x * n + y], cert: cloneEnv(env) };
        }
        if (name === "P") {
          if (node.args.length !== 1) throw new Error("P expects 1 arg");
          const x = getVar(node.args[0]);
          return { val: !!P[x], cert: cloneEnv(env) };
        }
        throw new Error(`Unknown predicate "${name}". Use E(x,y) or P(x).`);
      }
      case "not": {
        const r = evalNode(node.inner);
        return { val: !r.val, cert: r.cert };
      }
      case "and": {
        const a = evalNode(node.left);
        if (!a.val) return a;
        const b = evalNode(node.right);
        if (!b.val) return b;
        return { val: true, cert: b.cert };
      }
      case "or": {
        const a = evalNode(node.left);
        if (a.val) return a;
        return evalNode(node.right);
      }
      case "imp": {
        const a = evalNode(node.left);
        if (!a.val) return { val: true, cert: a.cert };
        return evalNode(node.right);
      }
      case "iff": {
        const a = evalNode(node.left);
        const b = evalNode(node.right);
        const v = a.val === b.val;
        return { val: v, cert: v ? b.cert : b.cert };
      }
      case "exists": {
        const saved = cloneEnv(env);
        for (const v of node.vars) delete env[v];
        const vars = node.vars.slice();

        function loopVar(idx) {
          if (idx >= vars.length) {
            const r = evalNode(node.body);
            return r.val ? r : null;
          }
          const name = vars[idx];
          for (let a = 0; a < n; a++) {
            env[name] = a;
            const r = loopVar(idx + 1);
            if (r) return r;
          }
          return null;
        }

        const found = loopVar(0);
        const result = found ? { val: true, cert: cloneEnv(env) } : { val: false, cert: saved };
        for (const k in env) delete env[k];
        for (const k in saved) env[k] = saved[k];
        return result;
      }
      case "forall": {
        const saved = cloneEnv(env);
        for (const v of node.vars) delete env[v];
        const vars = node.vars.slice();

        function loopVar(idx) {
          if (idx >= vars.length) {
            const r = evalNode(node.body);
            return r.val ? null : r;
          }
          const name = vars[idx];
          for (let a = 0; a < n; a++) {
            env[name] = a;
            const bad = loopVar(idx + 1);
            if (bad) return bad;
          }
          return null;
        }

        const bad = loopVar(0);
        const result = bad ? { val: false, cert: cloneEnv(env) } : { val: true, cert: saved };
        for (const k in env) delete env[k];
        for (const k in saved) env[k] = saved[k];
        return result;
      }
      default:
        throw new Error(`Unknown node type ${node.type}`);
    }
  };

  return evalNode(ast);
}

function randomStructure(n, edgeP, predP) {
  const E = new Array(n * n);
  const P = new Array(n);
  for (let i = 0; i < n * n; i++) E[i] = Math.random() * 100 < edgeP ? 1 : 0;
  for (let i = 0; i < n; i++) P[i] = Math.random() * 100 < predP ? 1 : 0;
  return { n, E, P };
}

function safeParse(formula) {
  const tokens = tokenize(formula);
  const p = new Parser(tokens);
  return p.parse();
}

self.onmessage = (ev) => {
  const msg = ev.data || {};
  try {
    if (msg.type === "eval") {
      const ast = safeParse(msg.formula || "");
      const fv = freeVars(ast);
      if (fv.length) {
        self.postMessage({ type: "result", ok: false, error: `Free variables: ${fv.join(", ")}` });
        return;
      }
      const st = msg.structure;
      const env = {};
      const r = evalFormula(ast, st, env);
      self.postMessage({
        type: "result",
        ok: true,
        value: !!r.val,
        cert: r.cert || {},
      });
      return;
    }

    if (msg.type === "search") {
      const want = !!msg.want;
      const ast = safeParse(msg.formula || "");
      const fv = freeVars(ast);
      if (fv.length) {
        self.postMessage({ type: "searchResult", ok: false, error: `Free variables: ${fv.join(", ")}` });
        return;
      }
      const params = msg.params || {};
      const n = Math.max(2, Math.min(9, params.n | 0));
      const edgeP = Math.max(0, Math.min(100, params.edgeP | 0));
      const predP = Math.max(0, Math.min(100, params.predP | 0));
      const tries = Math.max(1, Math.min(2000, params.tries | 0 || 400));

      for (let t = 0; t < tries; t++) {
        const st = randomStructure(n, edgeP, predP);
        const env = {};
        const r = evalFormula(ast, st, env);
        if (!!r.val === want) {
          self.postMessage({
            type: "searchResult",
            ok: true,
            found: true,
            structure: st,
            value: !!r.val,
            cert: r.cert || {},
            tried: t + 1,
          });
          return;
        }
      }

      self.postMessage({
        type: "searchResult",
        ok: true,
        found: false,
        tried: tries,
      });
      return;
    }

    self.postMessage({ type: "error", ok: false, error: "Unknown message type" });
  } catch (e) {
    const err = e && e.message ? e.message : String(e);
    self.postMessage({ type: msg.type === "search" ? "searchResult" : "result", ok: false, error: err });
  }
};

