(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const el = (tag, attrs = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v);
    }
    for (const c of children) node.appendChild(c);
    return node;
  };

  const presets = [
    {
      name: "Total R",
      text: "forall x. exists y. R(x,y)",
      hint: "Every element points to something."
    },
    {
      name: "P implies Q via R",
      text: "forall x. (P(x) -> exists y. (R(x,y) and Q(y)))",
      hint: "Every P has an R-step to a Q."
    },
    {
      name: "Two-cycle",
      text: "exists x. exists y. (x!=y and R(x,y) and R(y,x))",
      hint: "There is a 2-cycle in R."
    },
    {
      name: "R is symmetric",
      text: "forall x. forall y. (R(x,y) -> R(y,x))",
      hint: "Edges come in pairs."
    },
    {
      name: "Lonely element",
      text: "exists x. (not exists y. R(x,y))",
      hint: "Someone has no outgoing edges."
    },
    {
      name: "Different marks exist",
      text: "exists x. (P(x) and not Q(x))",
      hint: "There is a P that is not a Q."
    }
  ];

  const state = {
    n: 5,
    R: [],
    P: [],
    Q: [],
    selected: null,
    tab: "graph",
    ast: null,
    parseError: null,
    lastNote: ""
  };

  function label(i) {
    return `a${i}`;
  }

  function randBool(p = 0.35) {
    return Math.random() < p;
  }

  function makeEmptyModel(n) {
    const R = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    const P = Array.from({ length: n }, () => false);
    const Q = Array.from({ length: n }, () => false);
    return { R, P, Q };
  }

  function randomizeModel(n) {
    const { R, P, Q } = makeEmptyModel(n);
    for (let i = 0; i < n; i++) {
      P[i] = randBool(0.42);
      Q[i] = randBool(0.38);
      for (let j = 0; j < n; j++) R[i][j] = randBool(i === j ? 0.20 : 0.30);
    }
    return { R, P, Q };
  }

  // Tokenizer and parser
  function tokenize(input) {
    const s = input;
    const tokens = [];
    let i = 0;
    const push = (type, value) => tokens.push({ type, value });
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }
      if (s.slice(i, i + 2) === "->") {
        push("op", "->");
        i += 2;
        continue;
      }
      if (s.slice(i, i + 2) === "!=") {
        push("op", "!=");
        i += 2;
        continue;
      }
      if (ch === "=") {
        push("op", "=");
        i++;
        continue;
      }
      if ("(),.".includes(ch)) {
        push("punc", ch);
        i++;
        continue;
      }
      if (/[A-Za-z]/.test(ch)) {
        let j = i + 1;
        while (j < s.length && /[A-Za-z0-9_]/.test(s[j])) j++;
        const word = s.slice(i, j);
        const low = word.toLowerCase();
        if (["forall", "exists", "and", "or", "not", "true", "false"].includes(low)) push("kw", low);
        else push("id", word);
        i = j;
        continue;
      }
      throw new Error(`Unexpected character "${ch}"`);
    }
    push("eof", "");
    return tokens;
  }

  function Parser(tokens) {
    this.tokens = tokens;
    this.pos = 0;
  }
  Parser.prototype.peek = function () {
    return this.tokens[this.pos];
  };
  Parser.prototype.take = function () {
    return this.tokens[this.pos++];
  };
  Parser.prototype.expect = function (type, value) {
    const t = this.peek();
    if (t.type !== type || (value != null && t.value !== value)) {
      const want = value == null ? type : `${type} "${value}"`;
      const got = t.type === "eof" ? "end of input" : `${t.type} "${t.value}"`;
      throw new Error(`Expected ${want}, got ${got}`);
    }
    return this.take();
  };

  Parser.prototype.parse = function () {
    const expr = this.parseImp();
    this.expect("eof");
    return expr;
  };

  Parser.prototype.parseImp = function () {
    let left = this.parseOr();
    if (this.peek().type === "op" && this.peek().value === "->") {
      this.take();
      const right = this.parseImp();
      return { type: "implies", left, right };
    }
    return left;
  };

  Parser.prototype.parseOr = function () {
    let node = this.parseAnd();
    while (this.peek().type === "kw" && this.peek().value === "or") {
      this.take();
      const right = this.parseAnd();
      node = { type: "or", left: node, right };
    }
    return node;
  };

  Parser.prototype.parseAnd = function () {
    let node = this.parseNot();
    while (this.peek().type === "kw" && this.peek().value === "and") {
      this.take();
      const right = this.parseNot();
      node = { type: "and", left: node, right };
    }
    return node;
  };

  Parser.prototype.parseNot = function () {
    const t = this.peek();
    if (t.type === "kw" && t.value === "not") {
      this.take();
      return { type: "not", expr: this.parseNot() };
    }
    if (t.type === "kw" && (t.value === "forall" || t.value === "exists")) return this.parseQuant();
    if (t.type === "punc" && t.value === "(") {
      this.take();
      const inner = this.parseImp();
      this.expect("punc", ")");
      return inner;
    }
    return this.parseAtom();
  };

  Parser.prototype.parseQuant = function () {
    const q = this.expect("kw").value; // forall | exists
    const vTok = this.expect("id");
    const v = vTok.value;
    if (!/^[a-z]$/.test(v)) throw new Error("Variables must be single lowercase letters");
    if (this.peek().type === "punc" && this.peek().value === ".") this.take();
    const body = this.parseNot();
    return { type: q, v, body };
  };

  Parser.prototype.parseAtom = function () {
    const t = this.peek();
    if (t.type === "kw" && (t.value === "true" || t.value === "false")) {
      this.take();
      return { type: "bool", value: t.value === "true" };
    }

    if (t.type === "id") {
      const id = this.take().value;

      if (["P", "Q", "R"].includes(id)) {
        this.expect("punc", "(");
        const a = this.expect("id").value;
        if (!/^[a-z]$/.test(a)) throw new Error("Variables must be single lowercase letters");
        if (id === "R") {
          this.expect("punc", ",");
          const b = this.expect("id").value;
          if (!/^[a-z]$/.test(b)) throw new Error("Variables must be single lowercase letters");
          this.expect("punc", ")");
          return { type: "pred2", name: "R", a, b };
        }
        this.expect("punc", ")");
        return { type: "pred1", name: id, v: a };
      }

      if (!/^[a-z]$/.test(id)) throw new Error("Atoms must be P(...), Q(...), R(...), or variable equalities");
      const opTok = this.expect("op");
      if (!["=", "!="].includes(opTok.value)) throw new Error(`Unknown operator ${opTok.value}`);
      const rhs = this.expect("id").value;
      if (!/^[a-z]$/.test(rhs)) throw new Error("Variables must be single lowercase letters");
      return { type: "eq", op: opTok.value, a: id, b: rhs };
    }

    throw new Error(`Unexpected token "${t.value || t.type}"`);
  };

  function parseFormula(text) {
    const tokens = tokenize(text);
    const p = new Parser(tokens);
    return p.parse();
  }

  function evalFormula(ast, model, env = {}) {
    switch (ast.type) {
      case "bool":
        return { value: ast.value, note: ast.value ? "" : "false" };
      case "pred1": {
        const idx = env[ast.v];
        if (idx == null) return { value: false, note: `unbound variable ${ast.v}` };
        const arr = ast.name === "P" ? model.P : model.Q;
        return { value: !!arr[idx], note: `${ast.name}(${label(idx)}) is ${arr[idx] ? "on" : "off"}` };
      }
      case "pred2": {
        const i = env[ast.a];
        const j = env[ast.b];
        if (i == null || j == null) return { value: false, note: `unbound variable` };
        const on = !!model.R[i][j];
        return { value: on, note: `R(${label(i)},${label(j)}) is ${on ? "on" : "off"}` };
      }
      case "eq": {
        const i = env[ast.a];
        const j = env[ast.b];
        if (i == null || j == null) return { value: false, note: `unbound variable` };
        const ok = ast.op === "=" ? i === j : i !== j;
        return { value: ok, note: `${ast.a}${ast.op}${ast.b} is ${ok ? "true" : "false"}` };
      }
      case "not": {
        const r = evalFormula(ast.expr, model, env);
        return { value: !r.value, note: r.note };
      }
      case "and": {
        const a = evalFormula(ast.left, model, env);
        if (!a.value) return { value: false, note: a.note };
        const b = evalFormula(ast.right, model, env);
        return { value: !!b.value, note: b.note };
      }
      case "or": {
        const a = evalFormula(ast.left, model, env);
        if (a.value) return { value: true, note: a.note };
        const b = evalFormula(ast.right, model, env);
        return { value: !!b.value, note: b.note };
      }
      case "implies": {
        const a = evalFormula(ast.left, model, env);
        if (!a.value) return { value: true, note: "antecedent is false" };
        const b = evalFormula(ast.right, model, env);
        return { value: !!b.value, note: b.note };
      }
      case "forall": {
        for (let i = 0; i < model.n; i++) {
          const next = { ...env, [ast.v]: i };
          const r = evalFormula(ast.body, model, next);
          if (!r.value) return { value: false, note: `counterexample: ${ast.v}=${label(i)}; ${r.note}` };
        }
        return { value: true, note: `checked all ${model.n} values` };
      }
      case "exists": {
        for (let i = 0; i < model.n; i++) {
          const next = { ...env, [ast.v]: i };
          const r = evalFormula(ast.body, model, next);
          if (r.value) return { value: true, note: `witness: ${ast.v}=${label(i)}; ${r.note}` };
        }
        return { value: false, note: `no witness in ${model.n} values` };
      }
      default:
        return { value: false, note: "unknown node" };
    }
  }

  // Rendering and UI
  const canvas = $("#viz");
  const ctx = canvas.getContext("2d");
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

  const pill = $("#statusPill");
  const detail = $("#statusDetail");
  const formulaInput = $("#formulaInput");
  const presetSelect = $("#presetSelect");
  const nInput = $("#nInput");

  const tabGraph = $("#tabGraph");
  const tabMatrix = $("#tabMatrix");
  const tabMarks = $("#tabMarks");
  const panelGraph = $("#panelGraph");
  const panelMatrix = $("#panelMatrix");
  const panelMarks = $("#panelMarks");
  const matrixWrap = $("#matrixWrap");
  const marksWrap = $("#marksWrap");

  function setTab(tab) {
    state.tab = tab;
    tabGraph.classList.toggle("tabOn", tab === "graph");
    tabMatrix.classList.toggle("tabOn", tab === "matrix");
    tabMarks.classList.toggle("tabOn", tab === "marks");
    panelGraph.classList.toggle("panelOn", tab === "graph");
    panelMatrix.classList.toggle("panelOn", tab === "matrix");
    panelMarks.classList.toggle("panelOn", tab === "marks");
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width));
    const h = Math.max(240, Math.floor((rect.width * 10) / 16));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    draw();
  }

  function positions(n, w, h) {
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.34;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
    return pts;
  }

  function draw() {
    const w = canvas.width;
    const h = canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const W = w / dpr;
    const H = h / dpr;
    const pts = positions(state.n, W, H);
    const rNode = Math.max(14, Math.min(20, (Math.min(W, H) * 0.05)));

    // Edges
    ctx.lineWidth = 1.6;
    for (let i = 0; i < state.n; i++) {
      for (let j = 0; j < state.n; j++) {
        if (!state.R[i][j]) continue;
        const a = pts[i];
        const b = pts[j];
        if (i === j) {
          ctx.strokeStyle = "rgba(125,211,252,.55)";
          ctx.beginPath();
          ctx.arc(a.x, a.y - rNode * 0.65, rNode * 0.65, 0, Math.PI * 2);
          ctx.stroke();
          continue;
        }
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        const x1 = a.x + ux * (rNode + 2);
        const y1 = a.y + uy * (rNode + 2);
        const x2 = b.x - ux * (rNode + 7);
        const y2 = b.y - uy * (rNode + 7);

        ctx.strokeStyle = "rgba(125,211,252,.38)";
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // arrow head
        const ah = 7;
        const px = -uy;
        const py = ux;
        ctx.fillStyle = "rgba(125,211,252,.55)";
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - ux * ah + px * (ah * 0.55), y2 - uy * ah + py * (ah * 0.55));
        ctx.lineTo(x2 - ux * ah - px * (ah * 0.55), y2 - uy * ah - py * (ah * 0.55));
        ctx.closePath();
        ctx.fill();
      }
    }

    // Nodes
    for (let i = 0; i < state.n; i++) {
      const p = pts[i];
      const sel = state.selected === i;
      const hasP = !!state.P[i];
      const hasQ = !!state.Q[i];

      ctx.fillStyle = "rgba(0,0,0,.25)";
      ctx.beginPath();
      ctx.arc(p.x, p.y + 3, rNode + 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(16,24,39,.85)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, rNode, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = sel ? "rgba(251,191,36,.85)" : "rgba(255,255,255,.20)";
      ctx.lineWidth = sel ? 2.4 : 1.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rNode, 0, Math.PI * 2);
      ctx.stroke();

      if (hasP) {
        ctx.strokeStyle = "rgba(192,132,252,.85)";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rNode + 5, 0.1, Math.PI * 1.25);
        ctx.stroke();
      }
      if (hasQ) {
        ctx.strokeStyle = "rgba(96,165,250,.85)";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rNode + 5, Math.PI * 1.28, Math.PI * 1.95);
        ctx.stroke();
      }

      ctx.fillStyle = "rgba(231,238,252,.92)";
      ctx.font = `700 ${Math.round(rNode * 0.72)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label(i), p.x, p.y);
    }
  }

  function rebuildMatrix() {
    const table = el("table", { class: "matrix" });
    const thead = el("thead");
    const trh = el("tr");
    trh.appendChild(el("th", { text: "R" }));
    for (let j = 0; j < state.n; j++) trh.appendChild(el("th", { text: label(j) }));
    thead.appendChild(trh);
    table.appendChild(thead);

    const tbody = el("tbody");
    for (let i = 0; i < state.n; i++) {
      const tr = el("tr");
      tr.appendChild(el("th", { text: label(i) }));
      for (let j = 0; j < state.n; j++) {
        const td = el("td", {
          class: state.R[i][j] ? "on" : "",
          text: state.R[i][j] ? "1" : "0",
          onclick: () => {
            state.R[i][j] = !state.R[i][j];
            state.selected = null;
            rebuildMatrix();
            draw();
            evaluateAndRender();
          }
        });
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    matrixWrap.innerHTML = "";
    matrixWrap.appendChild(table);
  }

  function rebuildMarks() {
    const mk = (name, colorClass, arr) => {
      const card = el("div", { class: "markCard" }, [
        el("div", { class: "markTitle", text: name }),
        el("div", { class: "markList" })
      ]);
      const list = card.querySelector(".markList");
      for (let i = 0; i < state.n; i++) {
        const btn = el("button", {
          class: `toggle ${colorClass} ${arr[i] ? "on" : ""}`,
          text: label(i),
          onclick: () => {
            arr[i] = !arr[i];
            rebuildMarks();
            draw();
            evaluateAndRender();
          }
        });
        list.appendChild(btn);
      }
      return card;
    };
    marksWrap.innerHTML = "";
    marksWrap.appendChild(mk("P marks", "p", state.P));
    marksWrap.appendChild(mk("Q marks", "q", state.Q));
  }

  function setStatus(kind, main, extra) {
    pill.className = "pill";
    if (kind) pill.classList.add(kind);
    pill.textContent = main;
    detail.textContent = extra || "";
  }

  function evaluateAndRender() {
    const text = formulaInput.value.trim();
    if (!text) {
      setStatus("warn", "Empty", "Type a formula or pick a preset.");
      state.ast = null;
      return;
    }
    try {
      const ast = parseFormula(text);
      state.ast = ast;
      state.parseError = null;
      const model = { n: state.n, R: state.R, P: state.P, Q: state.Q };
      const r = evalFormula(ast, model, {});
      state.lastNote = r.note || "";
      if (r.value) setStatus("good", "True in this model", r.note);
      else setStatus("bad", "False in this model", r.note);
    } catch (e) {
      state.ast = null;
      state.parseError = e instanceof Error ? e.message : String(e);
      setStatus("warn", "Parse error", state.parseError);
    }
  }

  function nearestNode(evt) {
    const rect = canvas.getBoundingClientRect();
    const x = evt.clientX - rect.left;
    const y = evt.clientY - rect.top;
    const W = rect.width;
    const H = rect.height;
    const pts = positions(state.n, W, H);
    const rNode = Math.max(14, Math.min(20, (Math.min(W, H) * 0.05)));
    let best = { i: -1, d: Infinity };
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d = Math.hypot(dx, dy);
      if (d < best.d) best = { i, d };
    }
    return best.d <= rNode + 8 ? best.i : -1;
  }

  function toggleEdge(a, b, mirror) {
    const next = !state.R[a][b];
    state.R[a][b] = next;
    if (mirror) state.R[b][a] = next;
  }

  function wireCanvas() {
    canvas.addEventListener("click", (evt) => {
      if (state.tab !== "graph") return;
      const i = nearestNode(evt);
      if (i < 0) {
        state.selected = null;
        draw();
        return;
      }
      if (state.selected == null) {
        state.selected = i;
        draw();
        return;
      }
      const a = state.selected;
      const b = i;
      toggleEdge(a, b, !!evt.shiftKey);
      state.selected = null;
      rebuildMatrix();
      draw();
      evaluateAndRender();
    });
  }

  function setModel(n, model) {
    state.n = n;
    state.R = model.R;
    state.P = model.P;
    state.Q = model.Q;
    state.selected = null;
    rebuildMatrix();
    rebuildMarks();
    resizeCanvas();
    evaluateAndRender();
  }

  function init() {
    presetSelect.innerHTML = "";
    for (const p of presets) presetSelect.appendChild(el("option", { value: p.text, text: p.name }));

    presetSelect.addEventListener("change", () => {
      formulaInput.value = presetSelect.value;
      evaluateAndRender();
    });

    nInput.addEventListener("change", () => {
      const n = Math.max(2, Math.min(9, Math.floor(Number(nInput.value) || 5)));
      nInput.value = String(n);
      setModel(n, randomizeModel(n));
    });

    $("#shuffleBtn").addEventListener("click", () => setModel(state.n, randomizeModel(state.n)));
    $("#resetBtn").addEventListener("click", () => {
      nInput.value = "5";
      presetSelect.value = presets[0].text;
      formulaInput.value = presets[0].text;
      setModel(5, randomizeModel(5));
    });

    formulaInput.addEventListener("input", () => evaluateAndRender());

    tabGraph.addEventListener("click", () => setTab("graph"));
    tabMatrix.addEventListener("click", () => setTab("matrix"));
    tabMarks.addEventListener("click", () => setTab("marks"));

    window.addEventListener("resize", () => resizeCanvas());
    wireCanvas();

    presetSelect.value = presets[0].text;
    formulaInput.value = presets[0].text;
    setTab("graph");
    setModel(5, randomizeModel(5));

    $("#panelGraph").innerHTML =
      '<div class="small">Click a node, then click another to toggle R. Hold Shift to toggle both directions.</div>';
  }

  init();
})();
