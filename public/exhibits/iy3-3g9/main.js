(() => {
  "use strict";

  const STORAGE_KEY = "modeltheory.exhibit.iy3-3g9.v1";
  const MAX_ASSIGNMENTS_TO_LIST = 24;
  const MAX_FULL_ENUM = 25000;

  const $ = (sel) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error(`Missing element: ${sel}`);
    return el;
  };

  const els = {
    universeSize: $("#universeSize"),
    universeSizeValue: $("#universeSizeValue"),
    predicateP: $("#predicateP"),
    functionF: $("#functionF"),
    relationR: $("#relationR"),
    facts: $("#facts"),
    exampleSelect: $("#exampleSelect"),
    formulaInput: $("#formulaInput"),
    btnCheck: $("#btnCheck"),
    resultBadge: $("#resultBadge"),
    resultBody: $("#resultBody"),
    btnRandomize: $("#btnRandomize"),
    btnReset: $("#btnReset"),
    btnClearR: $("#btnClearR"),
    btnMakeEq: $("#btnMakeEq"),
    btnMakePO: $("#btnMakePO"),
    canvas: $("#viz"),
  };

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const choice = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const times = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

  function emptyR(n) {
    return times(n, () => times(n, () => false));
  }

  function defaultState() {
    const n = 5;
    return {
      n,
      P: times(n, () => false),
      f: times(n, (i) => i),
      R: emptyR(n),
    };
  }

  function sanitizeState(raw) {
    const s = defaultState();
    if (!raw || typeof raw !== "object") return s;
    const n = clamp(Number(raw.n || s.n) | 0, 1, 9);
    s.n = n;
    s.P = times(n, (i) => Boolean(raw.P && raw.P[i]));
    s.f = times(n, (i) => {
      const v = Number(raw.f && raw.f[i]);
      return Number.isFinite(v) ? clamp(v | 0, 0, n - 1) : i;
    });
    s.R = times(n, (i) =>
      times(n, (j) => Boolean(raw.R && raw.R[i] && raw.R[i][j]))
    );
    return s;
  }

  function loadState() {
    try {
      const txt = localStorage.getItem(STORAGE_KEY);
      if (!txt) return defaultState();
      return sanitizeState(JSON.parse(txt));
    } catch {
      return defaultState();
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }

  let state = loadState();

  const examples = [
    {
      name: "R is reflexive",
      f: "forall x. R(x,x)",
    },
    {
      name: "R is symmetric",
      f: "forall x. forall y. (R(x,y) -> R(y,x))",
    },
    {
      name: "R is transitive",
      f: "forall x. forall y. forall z. ((R(x,y) and R(y,z)) -> R(x,z))",
    },
    {
      name: "P is closed under f",
      f: "forall x. (P(x) -> P(f(x)))",
    },
    {
      name: "There is a fixed point of f",
      f: "exists x. f(x)=x",
    },
    {
      name: "R has a maximal element",
      f: "exists x. forall y. R(y,x)",
    },
    {
      name: "Every element has an R-successor",
      f: "forall x. exists y. R(x,y)",
    },
    {
      name: "P is nonempty and not everything",
      f: "(exists x. P(x)) and (exists x. not P(x))",
    },
    {
      name: "R is a partial order",
      f: "forall x. R(x,x) and (forall x. forall y. ((R(x,y) and R(y,x)) -> x=y)) and (forall x. forall y. forall z. ((R(x,y) and R(y,z)) -> R(x,z)))",
    },
  ];

  function setBadge(kind, text) {
    els.resultBadge.className = "badge";
    if (kind) els.resultBadge.classList.add(kind);
    els.resultBadge.textContent = text;
  }

  function setResult(text) {
    els.resultBody.textContent = text;
  }

  function resizeStateTo(n) {
    n = clamp(n | 0, 1, 9);
    const old = state;
    const next = {
      n,
      P: times(n, (i) => (i < old.n ? old.P[i] : false)),
      f: times(n, (i) => {
        if (i < old.n) return clamp(old.f[i] | 0, 0, n - 1);
        return i;
      }),
      R: times(n, (i) =>
        times(n, (j) => (i < old.n && j < old.n ? !!old.R[i][j] : false))
      ),
    };
    state = next;
  }

  function renderUniverseControls() {
    els.universeSize.value = String(state.n);
    els.universeSizeValue.textContent = String(state.n);
  }

  function renderPredicate() {
    els.predicateP.innerHTML = "";
    for (let i = 0; i < state.n; i++) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip" + (state.P[i] ? " on" : "");
      b.textContent = String(i);
      b.setAttribute("aria-pressed", state.P[i] ? "true" : "false");
      b.title = state.P[i] ? "In P" : "Not in P";
      b.addEventListener("click", () => {
        state.P[i] = !state.P[i];
        saveState(state);
        renderPredicate();
        requestViz();
      });
      els.predicateP.appendChild(b);
    }
  }

  function renderFunction() {
    els.functionF.innerHTML = "";
    for (let x = 0; x < state.n; x++) {
      const row = document.createElement("div");
      row.className = "fRow";
      const key = document.createElement("div");
      key.className = "fKey";
      key.textContent = `f(${x})`;
      const seg = document.createElement("div");
      seg.className = "seg";
      for (let y = 0; y < state.n; y++) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "segBtn" + (state.f[x] === y ? " on" : "");
        b.textContent = String(y);
        b.setAttribute("aria-pressed", state.f[x] === y ? "true" : "false");
        b.addEventListener("click", () => {
          state.f[x] = y;
          saveState(state);
          renderFunction();
          requestViz();
        });
        seg.appendChild(b);
      }
      row.appendChild(key);
      row.appendChild(seg);
      els.functionF.appendChild(row);
    }
  }

  function renderRelation() {
    els.relationR.innerHTML = "";
    const grid = document.createElement("div");
    grid.className = "matrix";
    grid.style.gridTemplateColumns = `34px repeat(${state.n}, 32px)`;
    grid.style.gridTemplateRows = `34px repeat(${state.n}, 32px)`;

    const tl = document.createElement("div");
    tl.className = "mHead";
    tl.textContent = "";
    grid.appendChild(tl);

    for (let j = 0; j < state.n; j++) {
      const h = document.createElement("div");
      h.className = "mHead";
      h.textContent = String(j);
      h.title = "y";
      grid.appendChild(h);
    }

    for (let i = 0; i < state.n; i++) {
      const h = document.createElement("div");
      h.className = "mHead";
      h.textContent = String(i);
      h.title = "x";
      grid.appendChild(h);

      for (let j = 0; j < state.n; j++) {
        const c = document.createElement("div");
        c.className = "mCell" + (state.R[i][j] ? " on" : "");
        c.dataset.x = String(i);
        c.dataset.y = String(j);
        c.setAttribute("role", "button");
        c.setAttribute("tabindex", "0");
        c.setAttribute("aria-pressed", state.R[i][j] ? "true" : "false");
        c.title = `R(${i},${j})`;
        const toggle = () => {
          state.R[i][j] = !state.R[i][j];
          saveState(state);
          renderRelation();
          renderFacts();
          requestViz();
        };
        c.addEventListener("click", toggle);
        c.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle();
          }
        });
        grid.appendChild(c);
      }
    }

    els.relationR.appendChild(grid);
  }

  function relProps() {
    const n = state.n;
    const R = state.R;
    let reflexive = true;
    let irreflexive = true;
    let symmetric = true;
    let antisymmetric = true;
    let transitive = true;
    let total = true;

    for (let i = 0; i < n; i++) {
      if (!R[i][i]) reflexive = false;
      if (R[i][i]) irreflexive = false;
    }

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (R[i][j] !== R[j][i]) symmetric = false;
        if (i !== j && R[i][j] && R[j][i]) antisymmetric = false;
        if (i !== j && !(R[i][j] || R[j][i])) total = false;
      }
    }

    outer: for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!R[i][j]) continue;
        for (let k = 0; k < n; k++) {
          if (R[j][k] && !R[i][k]) {
            transitive = false;
            break outer;
          }
        }
      }
    }

    const equivalence = reflexive && symmetric && transitive;
    const partialOrder = reflexive && antisymmetric && transitive;

    return {
      reflexive,
      irreflexive,
      symmetric,
      antisymmetric,
      transitive,
      total,
      equivalence,
      partialOrder,
    };
  }

  function renderFacts() {
    const p = relProps();
    const items = [
      ["reflexive", p.reflexive],
      ["irreflexive", p.irreflexive],
      ["symmetric", p.symmetric],
      ["antisymmetric", p.antisymmetric],
      ["transitive", p.transitive],
      ["total", p.total],
      ["equivalence", p.equivalence],
      ["partial order", p.partialOrder],
    ];
    els.facts.innerHTML = "";
    for (const [name, val] of items) {
      const box = document.createElement("div");
      box.className = "fact";
      const n = document.createElement("div");
      n.className = "factName";
      n.textContent = name;
      const v = document.createElement("div");
      v.className = "factVal " + (val ? "good" : "bad");
      v.textContent = val ? "yes" : "no";
      box.appendChild(n);
      box.appendChild(v);
      els.facts.appendChild(box);
    }
  }

  // ----- Tokenizer / parser

  function tokenize(input) {
    const s = String(input || "");
    const tokens = [];
    let i = 0;
    const isAlpha = (c) => /[A-Za-z_]/.test(c);
    const isAlnum = (c) => /[A-Za-z0-9_]/.test(c);

    const push = (type, value, pos) => tokens.push({ type, value, pos });

    while (i < s.length) {
      const c = s[i];
      if (c === " " || c === "\n" || c === "\t" || c === "\r") {
        i++;
        continue;
      }
      const pos = i;
      if (c === "(" || c === ")" || c === "," || c === "." || c === "=") {
        push(c, c, pos);
        i++;
        continue;
      }
      if (s.startsWith("<->", i)) {
        push("op", "<->", pos);
        i += 3;
        continue;
      }
      if (s.startsWith("->", i)) {
        push("op", "->", pos);
        i += 2;
        continue;
      }
      if (isAlpha(c)) {
        let j = i + 1;
        while (j < s.length && isAlnum(s[j])) j++;
        const word = s.slice(i, j);
        const w = word.toLowerCase();
        const keywords = new Set([
          "forall",
          "exists",
          "and",
          "or",
          "not",
        ]);
        if (keywords.has(w)) push("kw", w, pos);
        else push("id", word, pos);
        i = j;
        continue;
      }
      throw new ParseError(`Unexpected character "${c}"`, pos, s);
    }
    push("eof", "", s.length);
    return tokens;
  }

  class ParseError extends Error {
    constructor(message, pos, src) {
      super(message);
      this.name = "ParseError";
      this.pos = pos;
      this.src = src;
    }
  }

  function Parser(tokens, src) {
    let k = 0;
    const peek = () => tokens[k];
    const at = (type, value) => {
      const t = peek();
      if (!t) return false;
      if (value !== undefined) return t.type === type && t.value === value;
      return t.type === type;
    };
    const eat = (type, value) => {
      const t = peek();
      if (value !== undefined) {
        if (t.type !== type || t.value !== value)
          throw new ParseError(
            `Expected "${value}"`,
            t.pos ?? src.length,
            src
          );
      } else if (t.type !== type) {
        throw new ParseError(`Expected ${type}`, t.pos ?? src.length, src);
      }
      k++;
      return t;
    };

    const isKw = (w) => at("kw", w);
    const isOp = (op) => at("op", op);

    const parseFormula = () => parseIff();

    const parseIff = () => {
      let node = parseImp();
      while (isOp("<->")) {
        eat("op", "<->");
        node = { type: "iff", a: node, b: parseImp() };
      }
      return node;
    };

    const parseImp = () => {
      let node = parseOr();
      while (isOp("->")) {
        eat("op", "->");
        node = { type: "imp", a: node, b: parseOr() };
      }
      return node;
    };

    const parseOr = () => {
      let node = parseAnd();
      while (isKw("or")) {
        eat("kw", "or");
        node = { type: "or", a: node, b: parseAnd() };
      }
      return node;
    };

    const parseAnd = () => {
      let node = parseNot();
      while (isKw("and")) {
        eat("kw", "and");
        node = { type: "and", a: node, b: parseNot() };
      }
      return node;
    };

    const parseNot = () => {
      if (isKw("not")) {
        eat("kw", "not");
        return { type: "not", a: parseNot() };
      }
      return parseQuantOrAtom();
    };

    const parseQuantOrAtom = () => {
      if (isKw("forall") || isKw("exists")) return parseQuant();
      if (at("(")) {
        eat("(");
        const inner = parseFormula();
        eat(")");
        return inner;
      }
      return parseAtom();
    };

    const parseVarList = () => {
      const vars = [];
      while (at("id")) {
        vars.push(eat("id").value);
        if (at(",")) eat(",");
      }
      if (vars.length === 0) {
        const t = peek();
        throw new ParseError("Expected a variable name", t.pos, src);
      }
      return vars;
    };

    const parseQuant = () => {
      const q = eat("kw").value;
      const vars = parseVarList();
      eat(".");
      const body = parseFormula();
      return { type: q, vars, body };
    };

    const parseAtom = () => {
      const t = peek();
      if (at("id")) {
        const name = eat("id").value;
        if (name === "P" || name === "p") {
          eat("(");
          const term = parseTerm();
          eat(")");
          return { type: "atom", kind: "P", term };
        }
        if (name === "R" || name === "r") {
          eat("(");
          const left = parseTerm();
          eat(",");
          const right = parseTerm();
          eat(")");
          return { type: "atom", kind: "R", left, right };
        }

        // if we got here, "name" is a term start (variable or f)
        k--; // put it back to re-parse as term
        const left = parseTerm();
        eat("=");
        const right = parseTerm();
        return { type: "eq", left, right };
      }
      throw new ParseError("Expected an atom", t.pos, src);
    };

    const parseTerm = () => {
      const t = peek();
      if (at("id")) {
        const name = eat("id").value;
        if (name === "f" || name === "F") {
          eat("(");
          const arg = parseTerm();
          eat(")");
          return { type: "f", arg };
        }
        return { type: "var", name };
      }
      throw new ParseError("Expected a term", t.pos, src);
    };

    const parseTop = () => {
      const node = parseFormula();
      if (!at("eof")) {
        const t = peek();
        throw new ParseError("Unexpected trailing input", t.pos, src);
      }
      return node;
    };

    return { parseTop };
  }

  function freeVars(node, bound) {
    bound = bound || new Set();
    const out = new Set();
    const add = (x) => out.add(x);
    const merge = (s) => s.forEach((x) => out.add(x));

    const fvTerm = (t) => {
      if (t.type === "var") {
        if (!bound.has(t.name)) add(t.name);
        return;
      }
      if (t.type === "f") return fvTerm(t.arg);
    };

    const fv = (n) => {
      if (!n) return;
      switch (n.type) {
        case "forall":
        case "exists": {
          const nextBound = new Set(bound);
          for (const v of n.vars) nextBound.add(v);
          merge(freeVars(n.body, nextBound));
          return;
        }
        case "not":
          merge(freeVars(n.a, bound));
          return;
        case "and":
        case "or":
        case "imp":
        case "iff":
          merge(freeVars(n.a, bound));
          merge(freeVars(n.b, bound));
          return;
        case "atom":
          if (n.kind === "P") fvTerm(n.term);
          else {
            fvTerm(n.left);
            fvTerm(n.right);
          }
          return;
        case "eq":
          fvTerm(n.left);
          fvTerm(n.right);
          return;
        default:
          return;
      }
    };

    fv(node);
    return out;
  }

  function evalTerm(term, env) {
    if (term.type === "var") {
      if (!(term.name in env)) {
        throw new Error(`Unbound variable "${term.name}"`);
      }
      return env[term.name];
    }
    if (term.type === "f") {
      const x = evalTerm(term.arg, env);
      return state.f[x];
    }
    throw new Error("Bad term");
  }

  function evalFormula(node, env) {
    switch (node.type) {
      case "forall": {
        const vars = node.vars || [];
        const rec = (idx, e) => {
          if (idx >= vars.length) return evalFormula(node.body, e);
          const v = vars[idx];
          for (let a = 0; a < state.n; a++) {
            if (!rec(idx + 1, { ...e, [v]: a })) return false;
          }
          return true;
        };
        return rec(0, env);
      }
      case "exists": {
        const vars = node.vars || [];
        const rec = (idx, e) => {
          if (idx >= vars.length) return evalFormula(node.body, e);
          const v = vars[idx];
          for (let a = 0; a < state.n; a++) {
            if (rec(idx + 1, { ...e, [v]: a })) return true;
          }
          return false;
        };
        return rec(0, env);
      }
      case "not":
        return !evalFormula(node.a, env);
      case "and":
        return evalFormula(node.a, env) && evalFormula(node.b, env);
      case "or":
        return evalFormula(node.a, env) || evalFormula(node.b, env);
      case "imp":
        return !evalFormula(node.a, env) || evalFormula(node.b, env);
      case "iff":
        return evalFormula(node.a, env) === evalFormula(node.b, env);
      case "atom":
        if (node.kind === "P") {
          const x = evalTerm(node.term, env);
          return !!state.P[x];
        } else {
          const x = evalTerm(node.left, env);
          const y = evalTerm(node.right, env);
          return !!state.R[x][y];
        }
      case "eq": {
        const a = evalTerm(node.left, env);
        const b = evalTerm(node.right, env);
        return a === b;
      }
      default:
        throw new Error("Bad formula");
    }
  }

  function countAllAssignments(vars, ast) {
    const n = state.n;
    const k = vars.length;
    let total = 0;
    let sat = 0;
    const witnesses = [];

    const rec = (idx, env) => {
      if (idx === k) {
        total++;
        const ok = evalFormula(ast, env);
        if (ok) {
          sat++;
          if (witnesses.length < MAX_ASSIGNMENTS_TO_LIST) {
            witnesses.push({ ...env });
          }
        }
        return;
      }
      const v = vars[idx];
      for (let a = 0; a < n; a++) {
        rec(idx + 1, { ...env, [v]: a });
      }
    };

    rec(0, {});
    return { total, sat, witnesses };
  }

  function checkFormula() {
    const src = String(els.formulaInput.value || "").trim();
    if (!src) {
      setBadge("warn", "Empty");
      setResult("Type a formula, then press Check.");
      return;
    }

    let ast;
    try {
      const tokens = tokenize(src);
      ast = Parser(tokens, src).parseTop();
    } catch (e) {
      if (e && e.name === "ParseError") {
        const caret = " ".repeat(Math.max(0, e.pos)) + "^";
        setBadge("bad", "Parse error");
        setResult(`${e.message}\n\n${src}\n${caret}`);
        return;
      }
      setBadge("bad", "Error");
      setResult(String(e && e.message ? e.message : e));
      return;
    }

    const fv = Array.from(freeVars(ast)).sort();
    const approxTotal = Math.pow(state.n, fv.length);
    try {
      if (fv.length === 0) {
        const ok = evalFormula(ast, {});
        setBadge(ok ? "good" : "bad", ok ? "True" : "False");
        setResult(
          ok
            ? "The sentence holds in your structure."
            : "The sentence fails in your structure."
        );
        return;
      }

      if (approxTotal <= MAX_FULL_ENUM) {
        const { total, sat, witnesses } = countAllAssignments(fv, ast);
        const pct = total ? Math.round((sat / total) * 1000) / 10 : 0;
        setBadge(sat > 0 ? "warn" : "bad", `Free vars: ${fv.join(", ")}`);
        const lines = [];
        lines.push(`Free variables: ${fv.join(", ")}`);
        lines.push(`Satisfying assignments: ${sat} / ${total} (${pct}%)`);
        if (witnesses.length > 0) {
          lines.push("");
          lines.push("Some satisfying assignments:");
          for (const w of witnesses) {
            const parts = fv.map((v) => `${v}=${w[v]}`);
            lines.push(`  { ${parts.join(", ")} }`);
          }
        } else {
          lines.push("");
          lines.push("No assignment to the free variables makes this true.");
        }
        setResult(lines.join("\n"));
      } else {
        // sampling mode
        const S = 2500;
        let sat = 0;
        const witnesses = [];
        for (let s = 0; s < S; s++) {
          const env = {};
          for (const v of fv) env[v] = Math.floor(Math.random() * state.n);
          const ok = evalFormula(ast, env);
          if (ok) {
            sat++;
            if (witnesses.length < MAX_ASSIGNMENTS_TO_LIST) witnesses.push(env);
          }
        }
        const pct = Math.round((sat / S) * 1000) / 10;
        setBadge("warn", `Free vars: ${fv.join(", ")}`);
        const lines = [];
        lines.push(`Free variables: ${fv.join(", ")}`);
        lines.push(
          `Too many assignments to fully enumerate (${approxTotal}). Sampling ${S} random assignments instead.`
        );
        lines.push(`Sample satisfaction rate: about ${pct}%`);
        if (witnesses.length > 0) {
          lines.push("");
          lines.push("Some satisfying assignments from the sample:");
          for (const w of witnesses) {
            const parts = fv.map((v) => `${v}=${w[v]}`);
            lines.push(`  { ${parts.join(", ")} }`);
          }
        }
        setResult(lines.join("\n"));
      }
    } catch (e) {
      setBadge("bad", "Eval error");
      setResult(String(e && e.message ? e.message : e));
    }
  }

  // ----- Structured generators

  function clearR() {
    state.R = emptyR(state.n);
  }

  function makeEquivalenceLike() {
    const n = state.n;
    const classes = times(n, () => Math.floor(Math.random() * Math.max(1, n / 2)));
    const R = emptyR(n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        R[i][j] = classes[i] === classes[j];
      }
    }
    state.R = R;
  }

  function makeOrderLike() {
    const n = state.n;
    const perm = times(n, (i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = perm[i];
      perm[i] = perm[j];
      perm[j] = tmp;
    }
    const pos = new Array(n);
    for (let i = 0; i < n; i++) pos[perm[i]] = i;
    const R = emptyR(n);
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        R[a][b] = pos[a] <= pos[b];
      }
    }
    state.R = R;
  }

  function randomizeAll() {
    const n = state.n;
    state.P = times(n, () => Math.random() < 0.45);
    state.f = times(n, () => Math.floor(Math.random() * n));
    const density = 0.22 + Math.random() * 0.18;
    state.R = times(n, (i) =>
      times(n, (j) => (i === j ? Math.random() < 0.6 : Math.random() < density))
    );
  }

  // ----- Canvas viz

  const ctx = els.canvas.getContext("2d", { alpha: true });
  const motionOk =
    !window.matchMedia ||
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let vizNeedsRender = true;
  let vizW = 1200;
  let vizH = 800;
  let dpr = 1;
  let t0 = performance.now();

  function resizeCanvas() {
    const rect = els.canvas.getBoundingClientRect();
    dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    vizW = Math.max(320, Math.floor(rect.width * dpr));
    vizH = Math.max(240, Math.floor(rect.height * dpr));
    els.canvas.width = vizW;
    els.canvas.height = vizH;
    vizNeedsRender = true;
  }

  const ro = new ResizeObserver(() => resizeCanvas());
  ro.observe(els.canvas);
  window.addEventListener("resize", () => resizeCanvas());

  function requestViz() {
    vizNeedsRender = true;
  }

  function drawArrow(x0, y0, x1, y1, color, width, head) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const L = Math.hypot(dx, dy) || 1;
    const ux = dx / L;
    const uy = dy / L;

    const hx = x1 - ux * head;
    const hy = y1 - uy * head;

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(hx, hy);
    ctx.stroke();

    const ax = -uy;
    const ay = ux;
    const s = head * 0.55;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(hx + ax * s, hy + ay * s);
    ctx.lineTo(hx - ax * s, hy - ay * s);
    ctx.closePath();
    ctx.fill();
  }

  function renderViz(now) {
    if (!ctx) return;
    if (!vizNeedsRender && !motionOk) return;
    if (!vizNeedsRender && motionOk && now - t0 < 28) return;

    t0 = now;
    vizNeedsRender = false;

    const n = state.n;
    const w = vizW;
    const h = vizH;

    ctx.clearRect(0, 0, w, h);
    const grad = ctx.createRadialGradient(
      w * 0.35,
      h * 0.25,
      Math.min(w, h) * 0.05,
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.7
    );
    grad.addColorStop(0, "rgba(141, 240, 255, 0.08)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const radius = Math.min(w, h) * 0.33;

    const pulse = motionOk ? 0.5 + 0.5 * Math.sin(now * 0.0012) : 0.5;

    const pts = times(n, (i) => {
      const a = (i / Math.max(1, n)) * Math.PI * 2 - Math.PI / 2;
      const r = radius * (0.94 + 0.02 * Math.sin(i * 1.7 + now * 0.001));
      return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
    });

    // Relation R
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!state.R[i][j]) continue;
        const a = pts[i];
        const b = pts[j];
        if (i === j) {
          const loopR = 10 * dpr;
          ctx.strokeStyle = `rgba(141, 240, 255, ${0.22 + 0.08 * pulse})`;
          ctx.lineWidth = 2 * dpr;
          ctx.beginPath();
          ctx.arc(a.x, a.y - 14 * dpr, loopR, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          const both = state.R[j][i];
          ctx.strokeStyle = both
            ? `rgba(141, 240, 255, ${0.22 + 0.12 * pulse})`
            : `rgba(141, 240, 255, ${0.16 + 0.08 * pulse})`;
          ctx.lineWidth = (both ? 2.3 : 1.4) * dpr;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    // Function f arrows
    for (let i = 0; i < n; i++) {
      const j = state.f[i];
      const a = pts[i];
      const b = pts[j];
      const color = `rgba(209, 167, 255, ${0.42 + 0.18 * pulse})`;
      if (i === j) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2 * dpr;
        ctx.beginPath();
        ctx.arc(a.x + 12 * dpr, a.y + 6 * dpr, 10 * dpr, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const nx = -(b.y - a.y);
        const ny = b.x - a.x;
        const nl = Math.hypot(nx, ny) || 1;
        const bend = (14 + 10 * Math.sin((i + 1) * 1.1)) * dpr;
        const qx = mx + (nx / nl) * bend;
        const qy = my + (ny / nl) * bend;

        ctx.strokeStyle = `rgba(209, 167, 255, ${0.28 + 0.14 * pulse})`;
        ctx.lineWidth = 2.2 * dpr;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(qx, qy, b.x, b.y);
        ctx.stroke();

        // Arrow head
        const t = 0.92;
        const px =
          (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * qx + t * t * b.x;
        const py =
          (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * qy + t * t * b.y;
        const tx =
          2 * (1 - t) * (qx - a.x) + 2 * t * (b.x - qx);
        const ty =
          2 * (1 - t) * (qy - a.y) + 2 * t * (b.y - qy);
        const L = Math.hypot(tx, ty) || 1;
        drawArrow(px - (tx / L) * 12 * dpr, py - (ty / L) * 12 * dpr, px, py, color, 0, 8 * dpr);
      }
    }

    // Nodes
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const inP = !!state.P[i];
      const r = 16 * dpr;
      ctx.save();
      if (inP) {
        ctx.shadowColor = "rgba(116, 255, 178, 0.55)";
        ctx.shadowBlur = 18 * dpr;
      } else {
        ctx.shadowColor = "rgba(0,0,0,0)";
        ctx.shadowBlur = 0;
      }
      ctx.fillStyle = inP
        ? "rgba(116, 255, 178, 0.18)"
        : "rgba(255, 255, 255, 0.08)";
      ctx.strokeStyle = inP
        ? "rgba(116, 255, 178, 0.65)"
        : "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = "rgba(255,255,255,0.86)";
      ctx.font = `${12 * dpr}px ${getComputedStyle(document.body).fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), p.x, p.y + 0.5 * dpr);
    }
  }

  function tick(now) {
    renderViz(now);
    requestAnimationFrame(tick);
  }

  // ----- init and events

  function renderAll() {
    renderUniverseControls();
    renderPredicate();
    renderFunction();
    renderRelation();
    renderFacts();
    requestViz();
  }

  function initExamples() {
    for (const ex of examples) {
      const opt = document.createElement("option");
      opt.value = ex.f;
      opt.textContent = ex.name;
      els.exampleSelect.appendChild(opt);
    }
    els.exampleSelect.addEventListener("change", () => {
      const v = String(els.exampleSelect.value || "");
      if (!v) return;
      els.formulaInput.value = v;
      setBadge(null, "Waiting");
      setResult("");
    });
  }

  els.universeSize.addEventListener("input", () => {
    const n = clamp(Number(els.universeSize.value) | 0, 1, 9);
    resizeStateTo(n);
    saveState(state);
    renderAll();
    setBadge(null, "Waiting");
    setResult("");
  });

  els.btnCheck.addEventListener("click", () => checkFormula());
  els.formulaInput.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      checkFormula();
    }
  });

  els.btnRandomize.addEventListener("click", () => {
    randomizeAll();
    saveState(state);
    renderAll();
    setBadge("warn", "Randomized");
    setResult("Structure randomized. Now try an example formula.");
  });

  els.btnReset.addEventListener("click", () => {
    state = defaultState();
    saveState(state);
    renderAll();
    setBadge(null, "Waiting");
    setResult("Reset to a simple default structure.");
  });

  els.btnClearR.addEventListener("click", () => {
    clearR();
    saveState(state);
    renderRelation();
    renderFacts();
    requestViz();
  });

  els.btnMakeEq.addEventListener("click", () => {
    makeEquivalenceLike();
    saveState(state);
    renderRelation();
    renderFacts();
    requestViz();
  });

  els.btnMakePO.addEventListener("click", () => {
    makeOrderLike();
    saveState(state);
    renderRelation();
    renderFacts();
    requestViz();
  });

  // initial paint
  initExamples();
  renderAll();
  setBadge(null, "Waiting");
  setResult(
    "Tip: press Ctrl+Enter (or Cmd+Enter) inside the input to check the formula."
  );
  resizeCanvas();
  requestAnimationFrame(tick);
})();
