(() => {
  const $ = (s) => document.querySelector(s);

  const nInput = $("#n");
  const nVal = $("#nVal");
  const predP = $("#predP");
  const matrix = $("#matrix");
  const formulaEl = $("#formula");
  const statusEl = $("#status");
  const detailEl = $("#detail");
  const checkBtn = $("#check");
  const formatBtn = $("#format");
  const randomizeBtn = $("#randomize");
  const clearBtn = $("#clear");

  const VAR_RE = /^[a-z]$/;

  const state = {
    n: 4,
    P: [],
    R: [],
  };

  function initState(n) {
    state.n = n;
    state.P = Array.from({ length: n }, () => false);
    state.R = Array.from({ length: n }, () =>
      Array.from({ length: n }, () => false),
    );
  }

  function showStatus(kind, text) {
    statusEl.className = "status " + kind;
    statusEl.textContent = text;
  }

  function showDetail(text) {
    detailEl.textContent = text || "";
  }

  function renderP() {
    predP.innerHTML = "";
    for (let i = 0; i < state.n; i++) {
      const id = `p_${i}`;
      const label = document.createElement("label");
      label.className = "chip";
      label.htmlFor = id;
      label.innerHTML = `<input id="${id}" type="checkbox" /> <span class="mono">P(${i})</span>`;
      const input = label.querySelector("input");
      input.checked = !!state.P[i];
      input.addEventListener("change", () => {
        state.P[i] = input.checked;
        queueCheck();
      });
      predP.appendChild(label);
    }
  }

  function renderR() {
    matrix.innerHTML = "";

    const grid = document.createElement("div");
    grid.className = "mGrid";
    grid.style.gridTemplateColumns = `repeat(${state.n + 1}, max-content)`;

    const head = (t) => {
      const d = document.createElement("div");
      d.className = "mHead";
      d.textContent = t;
      return d;
    };

    grid.appendChild(head(""));
    for (let j = 0; j < state.n; j++) grid.appendChild(head(String(j)));

    for (let i = 0; i < state.n; i++) {
      grid.appendChild(head(String(i)));
      for (let j = 0; j < state.n; j++) {
        const cell = document.createElement("label");
        cell.className = "mCell";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = !!state.R[i][j];
        cb.title = `R(${i},${j})`;
        cb.addEventListener("change", () => {
          state.R[i][j] = cb.checked;
          queueCheck();
        });
        cell.appendChild(cb);
        grid.appendChild(cell);
      }
    }

    matrix.appendChild(grid);
  }

  function renderAll() {
    nVal.textContent = String(state.n);
    renderP();
    renderR();
  }

  function randBool(p = 0.5) {
    return Math.random() < p;
  }

  function randomize() {
    for (let i = 0; i < state.n; i++) state.P[i] = randBool(0.45);
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        state.R[i][j] = randBool(0.35);
      }
    }
    renderAll();
    queueCheck(true);
  }

  function clearAll() {
    for (let i = 0; i < state.n; i++) state.P[i] = false;
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) state.R[i][j] = false;
    }
    renderAll();
    queueCheck(true);
  }

  function tokenize(input) {
    const tokens = [];
    let i = 0;
    const push = (type, value, pos) => tokens.push({ type, value, pos });

    while (i < input.length) {
      const c = input[i];
      if (/\s/.test(c)) {
        i++;
        continue;
      }

      if (c === "(" || c === ")" || c === ":" || c === "," || c === "=") {
        push("sym", c, i);
        i++;
        continue;
      }

      if (c === "-" && input[i + 1] === ">") {
        push("sym", "->", i);
        i += 2;
        continue;
      }

      const m = /^[A-Za-z]+/.exec(input.slice(i));
      if (m) {
        const raw = m[0];
        const w = raw.toLowerCase();
        const pos = i;
        i += raw.length;
        if (["forall", "exists", "and", "or", "not", "true", "false"].includes(w)) {
          push("kw", w, pos);
        } else {
          push("id", raw, pos);
        }
        continue;
      }

      const one = input[i];
      if (VAR_RE.test(one)) {
        push("var", one, i);
        i++;
        continue;
      }

      throw new Error(`Unexpected character "${c}" at ${i + 1}`);
    }

    push("eof", "", input.length);
    return tokens;
  }

  function parse(text) {
    const tokens = tokenize(text);
    let k = 0;

    const peek = () => tokens[k];
    const take = () => tokens[k++];
    const want = (type, value) => {
      const t = peek();
      if (t.type !== type || (value != null && t.value !== value)) {
        const got = t.type === "eof" ? "end of input" : `"${t.value}"`;
        const exp = value != null ? `"${value}"` : type;
        throw new Error(`Expected ${exp}, got ${got} at ${t.pos + 1}`);
      }
      return take();
    };

    const parseFormula = () => parseImp();

    const parseImp = () => {
      let left = parseOr();
      if (peek().type === "sym" && peek().value === "->") {
        take();
        const right = parseImp();
        left = { kind: "imp", left, right };
      }
      return left;
    };

    const parseOr = () => {
      let node = parseAnd();
      while (peek().type === "kw" && peek().value === "or") {
        take();
        node = { kind: "or", left: node, right: parseAnd() };
      }
      return node;
    };

    const parseAnd = () => {
      let node = parseUnary();
      while (peek().type === "kw" && peek().value === "and") {
        take();
        node = { kind: "and", left: node, right: parseUnary() };
      }
      return node;
    };

    const parseUnary = () => {
      const t = peek();

      if (t.type === "kw" && t.value === "not") {
        take();
        return { kind: "not", body: parseUnary() };
      }

      if (t.type === "kw" && (t.value === "forall" || t.value === "exists")) {
        const q = take().value;
        const vTok = take();
        const v = vTok.value;
        if (!VAR_RE.test(v)) throw new Error(`Expected a variable at ${vTok.pos + 1}`);
        want("sym", ":");
        return { kind: q, v, body: parseUnary() };
      }

      if (t.type === "sym" && t.value === "(") {
        take();
        const node = parseFormula();
        want("sym", ")");
        return node;
      }

      return parseAtom();
    };

    const parseAtom = () => {
      const t = peek();

      if (t.type === "kw" && (t.value === "true" || t.value === "false")) {
        return { kind: "bool", value: take().value === "true" };
      }

      if (t.type === "id" && (t.value === "P" || t.value === "p")) {
        take();
        want("sym", "(");
        const vTok = take();
        if (!VAR_RE.test(vTok.value)) throw new Error(`Expected a variable at ${vTok.pos + 1}`);
        want("sym", ")");
        return { kind: "predP", v: vTok.value };
      }

      if (t.type === "id" && (t.value === "R" || t.value === "r")) {
        take();
        want("sym", "(");
        const aTok = take();
        if (!VAR_RE.test(aTok.value)) throw new Error(`Expected a variable at ${aTok.pos + 1}`);
        want("sym", ",");
        const bTok = take();
        if (!VAR_RE.test(bTok.value)) throw new Error(`Expected a variable at ${bTok.pos + 1}`);
        want("sym", ")");
        return { kind: "relR", a: aTok.value, b: bTok.value };
      }

      const a = take();
      if (!VAR_RE.test(a.value)) throw new Error(`Expected a variable at ${a.pos + 1}`);
      want("sym", "=");
      const b = take();
      if (!VAR_RE.test(b.value)) throw new Error(`Expected a variable at ${b.pos + 1}`);
      return { kind: "eq", a: a.value, b: b.value };
    };

    const ast = parseFormula();
    want("eof");
    return ast;
  }

  function fmt(ast) {
    const par = (s) => `(${s})`;
    const f = (n, prec = 0) => {
      switch (n.kind) {
        case "bool":
          return n.value ? "true" : "false";
        case "predP":
          return `P(${n.v})`;
        case "relR":
          return `R(${n.a},${n.b})`;
        case "eq":
          return `${n.a}=${n.b}`;
        case "not": {
          const inner = f(n.body, 4);
          return `not ${inner}`;
        }
        case "forall":
        case "exists":
          return `${n.kind} ${n.v}: ${f(n.body, 4)}`;
        case "and": {
          const s = `${f(n.left, 3)} and ${f(n.right, 3)}`;
          return prec > 3 ? par(s) : s;
        }
        case "or": {
          const s = `${f(n.left, 2)} or ${f(n.right, 2)}`;
          return prec > 2 ? par(s) : s;
        }
        case "imp": {
          const s = `${f(n.left, 1)} -> ${f(n.right, 1)}`;
          return prec > 1 ? par(s) : s;
        }
        default:
          return "true";
      }
    };
    return f(ast, 0);
  }

  function evalNode(ast, env) {
    const get = (v) => {
      if (!(v in env)) throw new Error(`Unbound variable "${v}"`);
      return env[v];
    };

    const makeEnvStr = (e) =>
      Object.keys(e)
        .sort()
        .map((k) => `${k}=${e[k]}`)
        .join(", ");

    switch (ast.kind) {
      case "bool":
        return { val: ast.value };
      case "predP": {
        const i = get(ast.v);
        return { val: !!state.P[i] };
      }
      case "relR": {
        const i = get(ast.a);
        const j = get(ast.b);
        return { val: !!state.R[i][j] };
      }
      case "eq": {
        return { val: get(ast.a) === get(ast.b) };
      }
      case "not": {
        const r = evalNode(ast.body, env);
        return { val: !r.val, witnessEnv: r.counterEnv, counterEnv: r.witnessEnv };
      }
      case "and": {
        const l = evalNode(ast.left, env);
        if (!l.val) return { val: false, counterEnv: l.counterEnv || env };
        const r = evalNode(ast.right, env);
        if (!r.val) return { val: false, counterEnv: r.counterEnv || env };
        return { val: true, witnessEnv: r.witnessEnv || l.witnessEnv || env };
      }
      case "or": {
        const l = evalNode(ast.left, env);
        if (l.val) return { val: true, witnessEnv: l.witnessEnv || env };
        const r = evalNode(ast.right, env);
        if (r.val) return { val: true, witnessEnv: r.witnessEnv || env };
        return { val: false, counterEnv: r.counterEnv || l.counterEnv || env };
      }
      case "imp": {
        const l = evalNode(ast.left, env);
        if (!l.val) return { val: true, witnessEnv: env };
        const r = evalNode(ast.right, env);
        if (!r.val) return { val: false, counterEnv: r.counterEnv || env };
        return { val: true, witnessEnv: r.witnessEnv || env };
      }
      case "exists": {
        for (let i = 0; i < state.n; i++) {
          const env2 = { ...env, [ast.v]: i };
          const r = evalNode(ast.body, env2);
          if (r.val) return { val: true, witnessEnv: r.witnessEnv || env2 };
        }
        return { val: false, counterEnv: env };
      }
      case "forall": {
        for (let i = 0; i < state.n; i++) {
          const env2 = { ...env, [ast.v]: i };
          const r = evalNode(ast.body, env2);
          if (!r.val)
            return {
              val: false,
              counterEnv: r.counterEnv || env2,
              counterText: makeEnvStr(r.counterEnv || env2),
            };
        }
        return { val: true, witnessEnv: env };
      }
      default:
        return { val: false, counterEnv: env };
    }
  }

  let checkTimer = null;
  function queueCheck(force) {
    if (force) {
      if (checkTimer) clearTimeout(checkTimer);
      checkTimer = null;
      runCheck();
      return;
    }
    if (checkTimer) return;
    checkTimer = setTimeout(() => {
      checkTimer = null;
      runCheck();
    }, 150);
  }

  function runCheck() {
    const text = formulaEl.value.trim();
    if (!text) {
      showStatus("bad", "Type a formula.");
      showDetail("");
      return;
    }

    let ast;
    try {
      ast = parse(text);
    } catch (e) {
      showStatus("bad", String(e.message || e));
      showDetail("");
      return;
    }

    let res;
    try {
      res = evalNode(ast, {});
    } catch (e) {
      showStatus("bad", String(e.message || e));
      showDetail("");
      return;
    }

    if (res.val) {
      showStatus("ok", "True in this structure.");
      showDetail(res.witnessEnv ? `Witness: ${JSON.stringify(res.witnessEnv)}` : "");
    } else {
      showStatus("bad", "False in this structure.");
      showDetail(res.counterEnv ? `Counterexample: ${JSON.stringify(res.counterEnv)}` : "");
    }
  }

  function setFormula(text) {
    formulaEl.value = text;
    queueCheck(true);
  }

  nInput.addEventListener("input", () => {
    const n = Number(nInput.value || 1);
    initState(n);
    renderAll();
    queueCheck(true);
  });

  formulaEl.addEventListener("input", () => queueCheck(false));
  checkBtn.addEventListener("click", () => queueCheck(true));
  formatBtn.addEventListener("click", () => {
    try {
      const ast = parse(formulaEl.value);
      formulaEl.value = fmt(ast);
      queueCheck(true);
    } catch (e) {
      showStatus("bad", String(e.message || e));
      showDetail("");
    }
  });

  randomizeBtn.addEventListener("click", randomize);
  clearBtn.addEventListener("click", clearAll);

  document.querySelectorAll(".ex").forEach((b) => {
    b.addEventListener("click", () => setFormula(b.getAttribute("data-ex") || ""));
  });

  initState(state.n);
  renderAll();
  queueCheck(true);
})();
