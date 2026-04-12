(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const els = {
    nRange: $("nRange"),
    nOut: $("nOut"),
    matrixWrap: $("matrixWrap"),
    pRow: $("pRow"),
    viz: $("viz"),
    formula: $("formula"),
    checkBtn: $("checkBtn"),
    clearBtn: $("clearBtn"),
    randomBtn: $("randomBtn"),
    truthPill: $("truthPill"),
    explainPill: $("explainPill"),
    resultBox: $("resultBox"),
    freeX: $("freeX"),
    freeY: $("freeY"),
    freeZ: $("freeZ"),
    example1: $("example1"),
    example2: $("example2"),
    example3: $("example3"),
  };

  const state = {
    n: 4,
    R: [],
    P: [],
    focus: { type: null, a: null, b: null },
    lastExplain: null,
  };

  function clampInt(x, a, b) {
    const n = Number.parseInt(String(x), 10);
    if (!Number.isFinite(n)) return a;
    return Math.max(a, Math.min(b, n));
  }

  function makeStructure(n) {
    state.n = n;
    state.R = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    state.P = Array.from({ length: n }, () => false);
    state.focus = { type: null, a: null, b: null };
    state.lastExplain = null;
  }

  function clearStructure() {
    for (let i = 0; i < state.n; i++) {
      state.P[i] = false;
      for (let j = 0; j < state.n; j++) state.R[i][j] = false;
    }
    state.focus = { type: null, a: null, b: null };
    state.lastExplain = null;
  }

  function randomizeStructure() {
    const pEdge = 0.26;
    const pP = 0.34;
    for (let i = 0; i < state.n; i++) {
      state.P[i] = Math.random() < pP;
      for (let j = 0; j < state.n; j++) state.R[i][j] = Math.random() < pEdge;
    }
    state.focus = { type: null, a: null, b: null };
    state.lastExplain = null;
  }

  function setPill(pill, kind, text) {
    pill.classList.remove("good", "bad", "warn", "ghost");
    if (kind) pill.classList.add(kind);
    pill.textContent = text;
  }

  function fmtAssign(assign) {
    const keys = Object.keys(assign).sort();
    if (keys.length === 0) return "{}";
    return "{ " + keys.map((k) => `${k}=${assign[k]}`).join(", ") + " }";
  }

  function updateVarSelects() {
    const opts = [];
    for (let i = 0; i < state.n; i++) opts.push({ value: String(i), label: String(i) });

    const fill = (sel) => {
      const prev = sel.value;
      sel.innerHTML = "";
      for (const o of opts) {
        const opt = document.createElement("option");
        opt.value = o.value;
        opt.textContent = o.label;
        sel.appendChild(opt);
      }
      if (prev && Number(prev) < state.n) sel.value = prev;
    };

    fill(els.freeX);
    fill(els.freeY);
    fill(els.freeZ);
  }

  function renderMatrix() {
    const n = state.n;
    els.matrixWrap.innerHTML = "";

    const wrap = document.createElement("div");
    wrap.className = "matrix";

    const axisTop = document.createElement("div");
    axisTop.className = "axisTop";
    axisTop.style.gridTemplateColumns = `repeat(${n}, minmax(28px, 1fr))`;
    for (let j = 0; j < n; j++) {
      const lab = document.createElement("div");
      lab.className = "lab";
      lab.textContent = String(j);
      axisTop.appendChild(lab);
    }

    const rows = document.createElement("div");
    rows.className = "rows";

    for (let i = 0; i < n; i++) {
      const row = document.createElement("div");
      row.className = "rowGrid";

      const lab = document.createElement("div");
      lab.className = "lab";
      lab.textContent = String(i);

      const cells = document.createElement("div");
      cells.className = "cells";
      cells.style.gridTemplateColumns = `repeat(${n}, minmax(28px, 1fr))`;

      for (let j = 0; j < n; j++) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "cellBtn" + (state.R[i][j] ? " on" : "");
        b.setAttribute("aria-label", `Toggle R(${i},${j})`);
        b.dataset.i = String(i);
        b.dataset.j = String(j);
        if (state.focus.type === "R" && state.focus.a === i && state.focus.b === j) b.classList.add("focus");
        b.addEventListener("click", () => {
          state.R[i][j] = !state.R[i][j];
          state.focus = { type: "R", a: i, b: j };
          state.lastExplain = null;
          renderAll();
          runCheck({ quietIfParseError: true });
        });
        cells.appendChild(b);
      }

      row.appendChild(lab);
      row.appendChild(cells);
      rows.appendChild(row);
    }

    const spacer = document.createElement("div");
    spacer.style.width = "22px";

    const topRow = document.createElement("div");
    topRow.style.display = "grid";
    topRow.style.gridTemplateColumns = "22px 1fr";
    topRow.style.gap = "4px";
    topRow.appendChild(spacer);
    topRow.appendChild(axisTop);

    wrap.appendChild(topRow);
    wrap.appendChild(rows);
    els.matrixWrap.appendChild(wrap);
  }

  function renderPRow() {
    const n = state.n;
    els.pRow.innerHTML = "";
    for (let i = 0; i < n; i++) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pChip" + (state.P[i] ? " on" : "");
      if (state.focus.type === "P" && state.focus.a === i) b.classList.add("focus");
      b.textContent = `P(${i})`;
      b.setAttribute("aria-label", `Toggle P(${i})`);
      b.addEventListener("click", () => {
        state.P[i] = !state.P[i];
        state.focus = { type: "P", a: i, b: null };
        state.lastExplain = null;
        renderAll();
        runCheck({ quietIfParseError: true });
      });
      els.pRow.appendChild(b);
    }
  }

  function drawViz() {
    const c = els.viz;
    const ctx = c.getContext("2d");
    if (!ctx) return;

    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const cssW = c.clientWidth || 560;
    const cssH = Math.round(cssW * 0.75);
    c.width = Math.round(cssW * dpr);
    c.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = cssW;
    const h = cssH;

    ctx.clearRect(0, 0, w, h);

    const n = state.n;
    const cx = w * 0.5;
    const cy = h * 0.50;
    const r = Math.min(w, h) * 0.32;

    const nodes = [];
    for (let i = 0; i < n; i++) {
      const t = (Math.PI * 2 * i) / n - Math.PI / 2;
      nodes.push({ x: cx + r * Math.cos(t), y: cy + r * Math.sin(t) });
    }

    function colorEdge(on, focused) {
      if (focused) return "rgba(255,209,102,.95)";
      if (on) return "rgba(120,166,255,.75)";
      return "rgba(231,236,255,.12)";
    }

    function drawArrow(x1, y1, x2, y2, stroke) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy);
      if (dist < 1) return;

      const ux = dx / dist;
      const uy = dy / dist;
      const pad = 18;
      const ax1 = x1 + ux * pad;
      const ay1 = y1 + uy * pad;
      const ax2 = x2 - ux * pad;
      const ay2 = y2 - uy * pad;

      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ax1, ay1);
      ctx.lineTo(ax2, ay2);
      ctx.stroke();

      const ah = 9;
      const aw = 7;
      const px = -uy;
      const py = ux;
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.moveTo(ax2, ay2);
      ctx.lineTo(ax2 - ux * ah + px * aw, ay2 - uy * ah + py * aw);
      ctx.lineTo(ax2 - ux * ah - px * aw, ay2 - uy * ah - py * aw);
      ctx.closePath();
      ctx.fill();
    }

    // edges
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const on = state.R[i][j];
        const focused = state.focus.type === "R" && state.focus.a === i && state.focus.b === j;
        if (!on && !focused) continue;
        const a = nodes[i];
        const b = nodes[j];
        if (i === j) {
          ctx.strokeStyle = focused ? "rgba(255,209,102,.95)" : on ? "rgba(120,166,255,.75)" : "rgba(231,236,255,.12)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(a.x, a.y - 18, 14, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          drawArrow(a.x, a.y, b.x, b.y, colorEdge(on, focused));
        }
      }
    }

    // nodes
    for (let i = 0; i < n; i++) {
      const p = nodes[i];
      const focused = state.focus.type === "P" && state.focus.a === i;
      const fill = state.P[i] ? "rgba(61,220,151,.16)" : "rgba(15,23,48,.85)";
      const stroke = focused ? "rgba(255,209,102,.95)" : state.P[i] ? "rgba(61,220,151,.55)" : "rgba(231,236,255,.18)";

      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = focused ? "rgba(255,209,102,.95)" : "rgba(231,236,255,.92)";
      ctx.font = "600 12px " + getComputedStyle(document.documentElement).getPropertyValue("--mono");
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), p.x, p.y);
    }

    // click to toggle P
    c.onclick = (ev) => {
      const rect = c.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      for (let i = 0; i < n; i++) {
        const p = nodes[i];
        if (Math.hypot(x - p.x, y - p.y) <= 20) {
          state.P[i] = !state.P[i];
          state.focus = { type: "P", a: i, b: null };
          state.lastExplain = null;
          renderAll();
          runCheck({ quietIfParseError: true });
          break;
        }
      }
    };
  }

  function renderAll() {
    els.nOut.value = String(state.n);
    renderMatrix();
    renderPRow();
    updateVarSelects();
    drawViz();
  }

  // Parsing
  // Grammar (informal):
  //   formula := expr
  //   expr := implies
  //   implies := orExpr (("implies" | "->") implies)?
  //   orExpr := andExpr (("or" | "∨" | "v") andExpr)*
  //   andExpr := notExpr (("and" | "∧" | "&") notExpr)*
  //   notExpr := ("not" | "¬" | "!") notExpr | quant | atom | "(" expr ")"
  //   quant := ("forall" | "exists") ident "." expr
  //   atom := "R(" ident "," ident ")" | "P(" ident ")" | ident "=" ident | ident "!=" ident
  //
  // Identifiers are variables like x, y, z, u1, etc.

  function tokenize(src) {
    const s = src
      .replace(/\r\n/g, "\n")
      .replace(/\/\*[\s\S]*?\*\//g, " ")
      .replace(/\/\/.*$/gm, " ");
    const out = [];
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }

      const two = s.slice(i, i + 2);
      if (two === "->" || two === "!=") {
        out.push({ t: two, v: two, i });
        i += 2;
        continue;
      }
      const three = s.slice(i, i + 3);
      if (three === "<->") {
        out.push({ t: "<->", v: "<->", i });
        i += 3;
        continue;
      }

      if ("(),.=!:&:".includes(ch)) {
        out.push({ t: ch, v: ch, i });
        i++;
        continue;
      }

      if (/[A-Za-z_]/.test(ch)) {
        let j = i + 1;
        while (j < s.length && /[A-Za-z0-9_]/.test(s[j])) j++;
        const word = s.slice(i, j);
        out.push({ t: "word", v: word, i });
        i = j;
        continue;
      }

      // unknown char
      out.push({ t: "bad", v: ch, i });
      i++;
    }
    out.push({ t: "eof", v: "", i: s.length });
    return out;
  }

  function parseFormula(src) {
    const toks = tokenize(src);
    let k = 0;

    const peek = () => toks[k];
    const next = () => toks[k++];
    const isWord = (w) => peek().t === "word" && peek().v.toLowerCase() === w;

    function err(msg) {
      const p = peek();
      const at = p.t === "eof" ? "end" : `"${p.v}"`;
      throw new Error(`${msg} near ${at}`);
    }

    function eat(t) {
      if (peek().t === t) return next();
      err(`Expected ${t}`);
    }

    function eatWord() {
      if (peek().t !== "word") err("Expected an identifier");
      const w = next().v;
      return w;
    }

    function parseExpr() {
      return parseImplies();
    }

    function parseImplies() {
      let left = parseOr();
      while (true) {
        if (isWord("implies") || peek().t === "->") {
          next();
          const right = parseImplies(); // right associative
          left = { kind: "implies", left, right };
          continue;
        }
        if (isWord("iff") || peek().t === "<->") {
          next();
          const right = parseImplies();
          left = { kind: "iff", left, right };
          continue;
        }
        return left;
      }
    }

    function parseOr() {
      let left = parseAnd();
      while (true) {
        if (isWord("or") || peek().v === "∨" || (peek().t === "word" && peek().v.toLowerCase() === "v")) {
          next();
          const right = parseAnd();
          left = { kind: "or", left, right };
          continue;
        }
        return left;
      }
    }

    function parseAnd() {
      let left = parseNot();
      while (true) {
        if (isWord("and") || peek().v === "∧" || peek().t === "&") {
          next();
          const right = parseNot();
          left = { kind: "and", left, right };
          continue;
        }
        return left;
      }
    }

    function parseNot() {
      if (isWord("not") || peek().v === "¬" || peek().t === "!") {
        next();
        return { kind: "not", inner: parseNot() };
      }
      return parseQuantOrAtom();
    }

    function parseQuantOrAtom() {
      if (isWord("forall") || isWord("exists")) {
        const q = next().v.toLowerCase();
        const v = eatWord();
        if (peek().t === "." || peek().t === ":") next();
        else err('Expected "." after quantifier variable');
        const body = parseExpr();
        return { kind: q, v, body };
      }
      return parseAtomish();
    }

    function parseAtomish() {
      if (peek().t === "(") {
        next();
        const e = parseExpr();
        eat(")");
        return e;
      }

      if (peek().t === "word") {
        const w = peek().v;
        const lw = w.toLowerCase();
        if (lw === "r" || lw === "p") {
          next();
          eat("(");
          const a = eatWord();
          if (lw === "r") {
            eat(",");
            const b = eatWord();
            eat(")");
            return { kind: "R", a, b };
          }
          eat(")");
          return { kind: "P", a };
        }

        const a = eatWord();
        if (peek().t === "=") {
          next();
          const b = eatWord();
          return { kind: "eq", a, b, neg: false };
        }
        if (peek().t === "!=") {
          next();
          const b = eatWord();
          return { kind: "eq", a, b, neg: true };
        }
        err(`Unknown atom starting with ${a}`);
      }

      err("Expected an atom or '('");
    }

    const ast = parseExpr();
    if (peek().t !== "eof") err("Unexpected extra input");
    return ast;
  }

  function freeVars(ast, bound = new Set(), acc = new Set()) {
    const addVar = (v) => {
      if (!bound.has(v)) acc.add(v);
    };
    switch (ast.kind) {
      case "forall":
      case "exists": {
        const b2 = new Set(bound);
        b2.add(ast.v);
        freeVars(ast.body, b2, acc);
        return acc;
      }
      case "and":
      case "or":
      case "implies":
      case "iff":
        freeVars(ast.left, bound, acc);
        freeVars(ast.right, bound, acc);
        return acc;
      case "not":
        freeVars(ast.inner, bound, acc);
        return acc;
      case "R":
        addVar(ast.a);
        addVar(ast.b);
        return acc;
      case "P":
        addVar(ast.a);
        return acc;
      case "eq":
        addVar(ast.a);
        addVar(ast.b);
        return acc;
      default:
        return acc;
    }
  }

  function evalWithExplain(ast, env) {
    const n = state.n;

    const need = (v) => {
      if (!(v in env)) throw new Error(`Missing assignment for ${v}`);
      const val = env[v];
      if (!Number.isInteger(val) || val < 0 || val >= n) throw new Error(`Bad value for ${v}`);
      return val;
    };

    const mk = (value, explain) => ({ value, explain });

    switch (ast.kind) {
      case "R": {
        const a = need(ast.a);
        const b = need(ast.b);
        const value = !!state.R[a][b];
        return mk(value, {
          kind: "atom",
          text: `R(${ast.a},${ast.b}) is ${value ? "on" : "off"} under ${fmtAssign({ [ast.a]: a, [ast.b]: b })}`,
          focus: { type: "R", a, b },
        });
      }
      case "P": {
        const a = need(ast.a);
        const value = !!state.P[a];
        return mk(value, {
          kind: "atom",
          text: `P(${ast.a}) is ${value ? "true" : "false"} under ${fmtAssign({ [ast.a]: a })}`,
          focus: { type: "P", a, b: null },
        });
      }
      case "eq": {
        const a = need(ast.a);
        const b = need(ast.b);
        const base = a === b;
        const value = ast.neg ? !base : base;
        const op = ast.neg ? "!=" : "=";
        return mk(value, {
          kind: "atom",
          text: `${ast.a}${op}${ast.b} is ${value ? "true" : "false"} under ${fmtAssign({ [ast.a]: a, [ast.b]: b })}`,
          focus: null,
        });
      }
      case "not": {
        const inner = evalWithExplain(ast.inner, env);
        return mk(!inner.value, {
          kind: "not",
          text: inner.value ? "not flips true to false" : "not flips false to true",
          child: inner.explain,
        });
      }
      case "and": {
        const a = evalWithExplain(ast.left, env);
        if (!a.value) return mk(false, { kind: "and", text: "and fails on the left side", child: a.explain });
        const b = evalWithExplain(ast.right, env);
        if (!b.value) return mk(false, { kind: "and", text: "and fails on the right side", child: b.explain });
        return mk(true, { kind: "and", text: "both sides are true", children: [a.explain, b.explain] });
      }
      case "or": {
        const a = evalWithExplain(ast.left, env);
        if (a.value) return mk(true, { kind: "or", text: "or succeeds on the left side", child: a.explain });
        const b = evalWithExplain(ast.right, env);
        if (b.value) return mk(true, { kind: "or", text: "or succeeds on the right side", child: b.explain });
        return mk(false, { kind: "or", text: "both sides are false", children: [a.explain, b.explain] });
      }
      case "implies": {
        const a = evalWithExplain(ast.left, env);
        if (!a.value) return mk(true, { kind: "implies", text: "antecedent is false, so implication is true", child: a.explain });
        const b = evalWithExplain(ast.right, env);
        if (b.value) return mk(true, { kind: "implies", text: "both sides are true", children: [a.explain, b.explain] });
        return mk(false, { kind: "implies", text: "true implies false, so it fails", children: [a.explain, b.explain] });
      }
      case "iff": {
        const a = evalWithExplain(ast.left, env);
        const b = evalWithExplain(ast.right, env);
        const value = a.value === b.value;
        return mk(value, {
          kind: "iff",
          text: value ? "both sides match" : "sides differ",
          children: [a.explain, b.explain],
        });
      }
      case "exists": {
        const varName = ast.v;
        for (let x = 0; x < n; x++) {
          const env2 = { ...env, [varName]: x };
          const res = evalWithExplain(ast.body, env2);
          if (res.value) {
            return mk(true, {
              kind: "exists",
              text: `witness: ${varName}=${x}`,
              witness: { [varName]: x },
              child: res.explain,
            });
          }
        }
        // pick first to explain why it fails
        const env0 = { ...env, [varName]: 0 };
        const res0 = evalWithExplain(ast.body, env0);
        return mk(false, {
          kind: "exists",
          text: `no witness found for ${varName}`,
          child: res0.explain,
        });
      }
      case "forall": {
        const varName = ast.v;
        for (let x = 0; x < n; x++) {
          const env2 = { ...env, [varName]: x };
          const res = evalWithExplain(ast.body, env2);
          if (!res.value) {
            return mk(false, {
              kind: "forall",
              text: `counterexample: ${varName}=${x}`,
              counterexample: { [varName]: x },
              child: res.explain,
            });
          }
        }
        return mk(true, { kind: "forall", text: `checked all values for ${varName}`, child: null });
      }
      default:
        throw new Error(`Unknown AST node kind: ${ast.kind}`);
    }
  }

  function flattenExplain(ex) {
    if (!ex) return { lines: ["(no explanation)"], focus: null };
    const lines = [];
    let focus = null;

    const walk = (node, depth) => {
      const pad = "  ".repeat(depth);
      if (node.text) lines.push(pad + "- " + node.text);
      if (!focus && node.focus) focus = node.focus;
      if (node.child) walk(node.child, depth + 1);
      if (node.children) for (const c of node.children) walk(c, depth + 1);
    };

    walk(ex, 0);
    return { lines, focus };
  }

  function collectEnvForFreeVars(vars) {
    const env = {};
    const pick = (v) => {
      const low = v.toLowerCase();
      if (low === "x") return Number(els.freeX.value);
      if (low === "y") return Number(els.freeY.value);
      if (low === "z") return Number(els.freeZ.value);
      return null;
    };
    for (const v of vars) {
      const val = pick(v);
      if (val !== null) env[v] = val;
    }
    return env;
  }

  function runCheck({ quietIfParseError } = { quietIfParseError: false }) {
    const src = els.formula.value;
    let ast;
    try {
      ast = parseFormula(src);
    } catch (e) {
      setPill(els.truthPill, "warn", "Parse error");
      setPill(els.explainPill, "ghost", String(e.message || e));
      if (!quietIfParseError) els.resultBox.textContent = String(e.message || e);
      return;
    }

    const fvs = Array.from(freeVars(ast)).sort();
    const env = collectEnvForFreeVars(fvs);
    const missing = fvs.filter((v) => !(v in env));

    try {
      if (missing.length > 0) {
        setPill(els.truthPill, "warn", "Need assignments");
        setPill(els.explainPill, "ghost", `Set: ${missing.join(", ")}`);
        els.resultBox.textContent =
          `Free vars: ${fvs.length ? fvs.join(", ") : "(none)"}\n` +
          `Missing assignments: ${missing.join(", ")}\n\n` +
          `Tip: use x, y, z as free variables, or quantify everything.`;
        return;
      }

      const res = evalWithExplain(ast, env);
      const flat = flattenExplain(res.explain);

      state.lastExplain = flat;
      if (flat.focus) state.focus = flat.focus;

      setPill(els.truthPill, res.value ? "good" : "bad", res.value ? "True" : "False");
      setPill(
        els.explainPill,
        "ghost",
        flat.lines[0] ? flat.lines[0].replace(/^\- /, "") : "No explanation"
      );

      const envLine = `Env: ${fmtAssign(env)}`;
      const freeLine = `Free vars: ${fvs.length ? fvs.join(", ") : "(none)"}`;
      const out =
        `${res.value ? "TRUE" : "FALSE"}\n` +
        `${freeLine}\n` +
        `${envLine}\n\n` +
        `Explanation:\n` +
        flat.lines.join("\n");
      els.resultBox.textContent = out;
      renderAll();
    } catch (e) {
      setPill(els.truthPill, "warn", "Eval error");
      setPill(els.explainPill, "ghost", String(e.message || e));
      els.resultBox.textContent = String(e.message || e);
    }
  }

  function wireExamples() {
    els.example1.addEventListener("click", () => {
      els.formula.value = "exists x. forall y. R(x,y)";
      runCheck();
    });
    els.example2.addEventListener("click", () => {
      els.formula.value = "forall x. forall y. (R(x,y) implies R(y,x))";
      runCheck();
    });
    els.example3.addEventListener("click", () => {
      els.formula.value = "exists x. P(x)";
      runCheck();
    });

    document.querySelectorAll("[data-formula]").forEach((b) => {
      b.addEventListener("click", () => {
        els.formula.value = b.getAttribute("data-formula") || "";
        runCheck();
      });
    });
  }

  function init() {
    makeStructure(state.n);
    els.nRange.value = String(state.n);
    els.nOut.value = String(state.n);
    updateVarSelects();
    renderAll();

    els.nRange.addEventListener("input", () => {
      els.nOut.value = String(els.nRange.value);
    });
    els.nRange.addEventListener("change", () => {
      const n = clampInt(els.nRange.value, 1, 7);
      makeStructure(n);
      renderAll();
      runCheck({ quietIfParseError: true });
    });

    els.clearBtn.addEventListener("click", () => {
      clearStructure();
      renderAll();
      runCheck({ quietIfParseError: true });
    });
    els.randomBtn.addEventListener("click", () => {
      randomizeStructure();
      renderAll();
      runCheck({ quietIfParseError: true });
    });

    els.checkBtn.addEventListener("click", () => runCheck());
    els.formula.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "enter") runCheck();
    });

    [els.freeX, els.freeY, els.freeZ].forEach((sel) => sel.addEventListener("change", () => runCheck({ quietIfParseError: true })));

    window.addEventListener("resize", () => {
      drawViz();
    });

    wireExamples();
    setPill(els.truthPill, "ghost", "Ready");
    setPill(els.explainPill, "ghost", "Enter a formula and click Check");
    runCheck({ quietIfParseError: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
