/* eslint-disable no-use-before-define */

function clampInt(n, lo, hi) {
  const x = Number.isFinite(n) ? Math.floor(n) : lo;
  return Math.max(lo, Math.min(hi, x));
}

function formatEnv(env) {
  const keys = Object.keys(env).sort();
  return keys.map((k) => `${k}=${env[k]}`).join(", ");
}

function assertNever(x, msg) {
  throw new Error(msg ?? `Unexpected value: ${String(x)}`);
}

const UI = {
  size: document.getElementById("size"),
  predP: document.getElementById("predP"),
  relR: document.getElementById("relR"),
  randomize: document.getElementById("randomize"),
  clear: document.getElementById("clear"),
  preset: document.getElementById("preset"),
  formula: document.getElementById("formula"),
  evaluate: document.getElementById("evaluate"),
  format: document.getElementById("format"),
  truthBadge: document.getElementById("truthBadge"),
  resultText: document.getElementById("resultText"),
  details: document.getElementById("details"),
  error: document.getElementById("error"),
  status: document.getElementById("status"),
};

const state = {
  n: 3,
  P: [false, false, false],
  R: [
    [false, false, false],
    [false, false, false],
    [false, false, false],
  ],
};

init();

function init() {
  UI.size.addEventListener("change", () => {
    const n = clampInt(Number(UI.size.value), 2, 8);
    resizeModel(n);
    render();
    setStatus(`Domain size is ${state.n}.`);
  });

  UI.randomize.addEventListener("click", () => {
    randomizeModel();
    render();
    setStatus("Randomized P and R.");
  });

  UI.clear.addEventListener("click", () => {
    clearModel();
    render();
    setStatus("Cleared P and R.");
  });

  UI.preset.addEventListener("change", () => {
    const v = UI.preset.value.trim();
    if (v) UI.formula.value = v;
  });

  UI.evaluate.addEventListener("click", () => {
    runEvaluate();
  });

  UI.format.addEventListener("click", () => {
    try {
      const ast = parse(UI.formula.value);
      UI.formula.value = pretty(ast);
      clearError();
      setStatus("Formatted.");
    } catch (e) {
      showError(toErrString(e));
    }
  });

  UI.formula.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") runEvaluate();
  });

  render();
  setStatus("Ready.");
}

function resizeModel(n) {
  state.n = n;
  state.P = Array.from({ length: n }, (_, i) => state.P[i] ?? false);
  state.R = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (state.R[i]?.[j] ?? false) === true),
  );
}

function randomizeModel() {
  const { n } = state;
  state.P = Array.from({ length: n }, () => Math.random() < 0.5);
  state.R = Array.from({ length: n }, () => Array.from({ length: n }, () => Math.random() < 0.35));
}

function clearModel() {
  const { n } = state;
  state.P = Array.from({ length: n }, () => false);
  state.R = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
}

function render() {
  UI.size.value = String(state.n);
  renderPredicateP();
  renderRelationR();
}

function renderPredicateP() {
  UI.predP.innerHTML = "";

  for (let i = 0; i < state.n; i += 1) {
    const label = document.createElement("label");
    label.className = "pill";

    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = state.P[i] === true;
    cb.addEventListener("change", () => {
      state.P[i] = cb.checked;
      setStatus(`P(${i}) is ${state.P[i] ? "true" : "false"}.`);
    });

    const span = document.createElement("span");
    span.textContent = `P(${i})`;

    label.appendChild(cb);
    label.appendChild(span);
    UI.predP.appendChild(label);
  }
}

function renderRelationR() {
  UI.relR.innerHTML = "";

  const matrix = document.createElement("div");
  matrix.className = "matrix";
  matrix.style.setProperty("--n", String(state.n));

  const topLeft = document.createElement("div");
  topLeft.className = "cellHead";
  topLeft.textContent = "";
  matrix.appendChild(topLeft);

  for (let j = 0; j < state.n; j += 1) {
    const h = document.createElement("div");
    h.className = "cellHead";
    h.textContent = String(j);
    matrix.appendChild(h);
  }

  for (let i = 0; i < state.n; i += 1) {
    const rh = document.createElement("div");
    rh.className = "cellHead rowHead";
    rh.textContent = String(i);
    matrix.appendChild(rh);

    for (let j = 0; j < state.n; j += 1) {
      const btn = document.createElement("button");
      btn.className = "toggle";
      btn.type = "button";
      btn.setAttribute("aria-label", `R(${i},${j})`);
      btn.setAttribute("aria-pressed", state.R[i][j] ? "true" : "false");
      btn.textContent = state.R[i][j] ? "1" : "0";
      btn.addEventListener("click", () => {
        state.R[i][j] = !state.R[i][j];
        btn.setAttribute("aria-pressed", state.R[i][j] ? "true" : "false");
        btn.textContent = state.R[i][j] ? "1" : "0";
        setStatus(`R(${i},${j}) is ${state.R[i][j] ? "true" : "false"}.`);
      });
      matrix.appendChild(btn);
    }
  }

  UI.relR.appendChild(matrix);
}

function setStatus(msg) {
  UI.status.textContent = msg;
}

function setResult(truth, summary, details) {
  const badge = UI.truthBadge;
  badge.classList.remove("badgeNeutral", "badgeTrue", "badgeFalse");
  if (truth === true) {
    badge.classList.add("badgeTrue");
    badge.textContent = "True";
  } else if (truth === false) {
    badge.classList.add("badgeFalse");
    badge.textContent = "False";
  } else {
    badge.classList.add("badgeNeutral");
    badge.textContent = "Waiting";
  }

  UI.resultText.textContent = summary ?? "";
  if (details) {
    UI.details.hidden = false;
    UI.details.textContent = details;
  } else {
    UI.details.hidden = true;
    UI.details.textContent = "";
  }
}

function showError(message) {
  UI.error.hidden = false;
  UI.error.textContent = message;
}

function clearError() {
  UI.error.hidden = true;
  UI.error.textContent = "";
}

function toErrString(e) {
  if (e instanceof Error) return e.message || String(e);
  return String(e);
}

function runEvaluate() {
  const input = UI.formula.value.trim();
  if (!input) {
    setResult(null, "Type a formula and evaluate.", "");
    clearError();
    return;
  }

  try {
    const ast = parse(input);
    const out = evalWithWitness(ast, {}, state);
    clearError();

    if (out.value) {
      const det = out.witness ? `Witness:\n${formatEnv(out.witness)}\n` : "";
      setResult(true, "Holds in the current structure.", det);
    } else {
      const det = out.counterexample ? `Counterexample:\n${formatEnv(out.counterexample)}\n` : "";
      setResult(false, "Fails in the current structure.", det);
    }
  } catch (e) {
    setResult(null, "Fix the parse error and try again.", "");
    showError(toErrString(e));
  }
}

// -----------------------
// Parsing
// -----------------------

function tokenize(src) {
  const s = src;
  const tokens = [];
  let i = 0;

  const isSpace = (c) => /\s/.test(c);
  const isIdentStart = (c) => /[A-Za-z_]/.test(c);
  const isIdent = (c) => /[A-Za-z0-9_]/.test(c);

  while (i < s.length) {
    const c = s[i];
    if (isSpace(c)) {
      i += 1;
      continue;
    }

    if (c === "-" && s[i + 1] === ">") {
      tokens.push({ type: "ARROW", text: "->" });
      i += 2;
      continue;
    }

    const single = {
      "(": "LPAREN",
      ")": "RPAREN",
      ",": "COMMA",
      ".": "DOT",
      "=": "EQ",
    }[c];
    if (single) {
      tokens.push({ type: single, text: c });
      i += 1;
      continue;
    }

    if (isIdentStart(c)) {
      let j = i + 1;
      while (j < s.length && isIdent(s[j])) j += 1;
      const text = s.slice(i, j);
      const lower = text.toLowerCase();
      const kw = {
        forall: "FORALL",
        exists: "EXISTS",
        and: "AND",
        or: "OR",
        not: "NOT",
      }[lower];
      if (kw) tokens.push({ type: kw, text });
      else tokens.push({ type: "IDENT", text });
      i = j;
      continue;
    }

    throw new Error(`Unexpected character '${c}' at position ${i + 1}.`);
  }

  tokens.push({ type: "EOF", text: "" });
  return tokens;
}

function parse(src) {
  const tokens = tokenize(src);
  let p = 0;

  const peek = () => tokens[p];
  const eat = (type) => {
    const t = tokens[p];
    if (t.type !== type) {
      throw new Error(`Expected ${type} but found '${t.text || t.type}'.`);
    }
    p += 1;
    return t;
  };

  const match = (type) => peek().type === type;
  const maybe = (type) => (match(type) ? (p += 1, true) : false);

  function parseExpr() {
    return parseImp();
  }

  function parseImp() {
    let left = parseOr();
    if (maybe("ARROW")) {
      const right = parseImp();
      left = { kind: "imp", left, right };
    }
    return left;
  }

  function parseOr() {
    let left = parseAnd();
    while (maybe("OR")) {
      const right = parseAnd();
      left = { kind: "or", left, right };
    }
    return left;
  }

  function parseAnd() {
    let left = parseUnary();
    while (maybe("AND")) {
      const right = parseUnary();
      left = { kind: "and", left, right };
    }
    return left;
  }

  function parseUnary() {
    if (maybe("NOT")) return { kind: "not", inner: parseUnary() };
    if (match("FORALL") || match("EXISTS")) return parseQuant();
    if (maybe("LPAREN")) {
      const e = parseExpr();
      eat("RPAREN");
      return e;
    }
    return parseAtom();
  }

  function parseQuant() {
    const q = peek().type;
    if (q !== "FORALL" && q !== "EXISTS") assertNever(q, "Bad quantifier token.");
    p += 1;
    const v = eat("IDENT").text;
    if (!maybe("DOT")) {
      throw new Error("Quantifiers must use a dot, like 'forall x. ...'.");
    }
    const body = parseExpr();
    return { kind: q === "FORALL" ? "forall" : "exists", var: v, body };
  }

  function parseAtom() {
    const t = peek();
    if (t.type === "IDENT") {
      const name = t.text;
      p += 1;

      if (name === "P") {
        eat("LPAREN");
        const v = eat("IDENT").text;
        eat("RPAREN");
        return { kind: "P", var: v };
      }
      if (name === "R") {
        eat("LPAREN");
        const a = eat("IDENT").text;
        eat("COMMA");
        const b = eat("IDENT").text;
        eat("RPAREN");
        return { kind: "R", left: a, right: b };
      }

      // equality: x = y
      if (maybe("EQ")) {
        const rhs = eat("IDENT").text;
        return { kind: "eq", left: name, right: rhs };
      }

      throw new Error(`Unknown atom '${name}'. Use P(x), R(x,y), or x = y.`);
    }

    throw new Error(`Expected an atom but found '${t.text || t.type}'.`);
  }

  const out = parseExpr();
  if (!match("EOF")) {
    const t = peek();
    throw new Error(`Unexpected token '${t.text || t.type}' near the end.`);
  }
  return out;
}

function pretty(ast) {
  const p = (node) => {
    switch (node.kind) {
      case "P":
        return `P(${node.var})`;
      case "R":
        return `R(${node.left},${node.right})`;
      case "eq":
        return `${node.left} = ${node.right}`;
      case "not":
        return `not ${wrap(node.inner, "not")}`;
      case "and":
        return `${wrap(node.left, "and")} and ${wrap(node.right, "and")}`;
      case "or":
        return `${wrap(node.left, "or")} or ${wrap(node.right, "or")}`;
      case "imp":
        return `${wrap(node.left, "imp")} -> ${wrap(node.right, "imp")}`;
      case "forall":
        return `forall ${node.var}. ${p(node.body)}`;
      case "exists":
        return `exists ${node.var}. ${p(node.body)}`;
      default:
        assertNever(node.kind, "Unknown node kind.");
    }
  };

  const prec = (k) => {
    switch (k) {
      case "imp":
        return 1;
      case "or":
        return 2;
      case "and":
        return 3;
      case "not":
        return 4;
      case "forall":
      case "exists":
        return 4;
      case "P":
      case "R":
      case "eq":
        return 5;
      default:
        return 0;
    }
  };

  const wrap = (child, parentKind) => {
    const need = prec(child.kind) < prec(parentKind);
    return need ? `(${p(child)})` : p(child);
  };

  return p(ast);
}

// -----------------------
// Evaluation with witnesses
// -----------------------

function evalWithWitness(ast, env, model) {
  const cloneEnv = (e) => Object.assign({}, e);

  const evalNode = (node, e) => {
    switch (node.kind) {
      case "P": {
        const x = e[node.var];
        if (x === undefined) throw new Error(`Unbound variable '${node.var}'.`);
        return model.P[x] === true ? { value: true } : { value: false };
      }
      case "R": {
        const a = e[node.left];
        const b = e[node.right];
        if (a === undefined) throw new Error(`Unbound variable '${node.left}'.`);
        if (b === undefined) throw new Error(`Unbound variable '${node.right}'.`);
        return model.R[a][b] === true ? { value: true } : { value: false };
      }
      case "eq": {
        const a = e[node.left];
        const b = e[node.right];
        if (a === undefined) throw new Error(`Unbound variable '${node.left}'.`);
        if (b === undefined) throw new Error(`Unbound variable '${node.right}'.`);
        return a === b ? { value: true } : { value: false };
      }
      case "not": {
        const inner = evalNode(node.inner, e);
        if (inner.value) return { value: false, counterexample: inner.witness ?? undefined };
        return { value: true, witness: inner.counterexample ?? undefined };
      }
      case "and": {
        const l = evalNode(node.left, e);
        if (!l.value) return { value: false, counterexample: l.counterexample ?? cloneEnv(e) };
        const r = evalNode(node.right, e);
        if (!r.value) return { value: false, counterexample: r.counterexample ?? cloneEnv(e) };
        return { value: true, witness: r.witness ?? l.witness ?? cloneEnv(e) };
      }
      case "or": {
        const l = evalNode(node.left, e);
        if (l.value) return { value: true, witness: l.witness ?? cloneEnv(e) };
        const r = evalNode(node.right, e);
        if (r.value) return { value: true, witness: r.witness ?? cloneEnv(e) };
        return { value: false, counterexample: r.counterexample ?? l.counterexample ?? cloneEnv(e) };
      }
      case "imp": {
        const l = evalNode(node.left, e);
        if (!l.value) return { value: true, witness: cloneEnv(e) };
        const r = evalNode(node.right, e);
        if (r.value) return { value: true, witness: r.witness ?? cloneEnv(e) };
        return { value: false, counterexample: r.counterexample ?? cloneEnv(e) };
      }
      case "exists": {
        const { n } = model;
        for (let v = 0; v < n; v += 1) {
          const e2 = cloneEnv(e);
          e2[node.var] = v;
          const out = evalNode(node.body, e2);
          if (out.value) return { value: true, witness: out.witness ?? e2 };
        }
        return { value: false, counterexample: cloneEnv(e) };
      }
      case "forall": {
        const { n } = model;
        for (let v = 0; v < n; v += 1) {
          const e2 = cloneEnv(e);
          e2[node.var] = v;
          const out = evalNode(node.body, e2);
          if (!out.value) return { value: false, counterexample: out.counterexample ?? e2 };
        }
        return { value: true, witness: cloneEnv(e) };
      }
      default:
        assertNever(node.kind, "Unknown node kind.");
    }
  };

  return evalNode(ast, env);
}

