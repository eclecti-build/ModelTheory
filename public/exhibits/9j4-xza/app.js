(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = (x) => (typeof x === "number" ? String(x) : String(x));

  const el = {
    canvas: /** @type {HTMLCanvasElement} */ ($("#c")),
    status: $("#status"),
    hint: $("#hint"),
    result: $("#result"),
    formula: /** @type {HTMLTextAreaElement} */ ($("#formula")),
    run: /** @type {HTMLButtonElement} */ ($("#run")),
    clear: /** @type {HTMLButtonElement} */ ($("#clear")),
    reset: /** @type {HTMLButtonElement} */ ($("#reset")),
    example1: /** @type {HTMLButtonElement} */ ($("#example1")),
    export: /** @type {HTMLButtonElement} */ ($("#export")),
    constA: /** @type {HTMLSelectElement} */ ($("#const-a")),
    constB: /** @type {HTMLSelectElement} */ ($("#const-b")),
    unaryGroup: $("#unaryGroup"),
    modeNodes: /** @type {HTMLButtonElement} */ ($("#mode-nodes")),
    modeUnary: /** @type {HTMLButtonElement} */ ($("#mode-unary")),
    modeEdges: /** @type {HTMLButtonElement} */ ($("#mode-edges")),
    predP: /** @type {HTMLButtonElement} */ ($("#pred-P")),
    predQ: /** @type {HTMLButtonElement} */ ($("#pred-Q")),
    predR: /** @type {HTMLButtonElement} */ ($("#pred-R")),
  };

  const ctx = el.canvas.getContext("2d", { alpha: true });
  if (!ctx) throw new Error("Canvas 2D context missing.");

  /** @typedef {{id:number,x:number,y:number,P:boolean,Q:boolean,R:boolean}} Node */
  /** @typedef {{from:number,to:number}} Edge */

  /** @type {{nodes: Node[], edges: Edge[], consts: {a: number|null, b: number|null}}} */
  let model = {
    nodes: [],
    edges: [],
    consts: { a: null, b: null },
  };

  const storageKey = "small-model-lab:v1";

  function loadModel() {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return false;
      if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) return false;

      model.nodes = parsed.nodes
        .filter((n) => n && typeof n.id === "number")
        .map((n) => ({
          id: n.id,
          x: typeof n.x === "number" ? n.x : 100,
          y: typeof n.y === "number" ? n.y : 100,
          P: !!n.P,
          Q: !!n.Q,
          R: !!n.R,
        }));
      model.edges = parsed.edges
        .filter((e) => e && typeof e.from === "number" && typeof e.to === "number")
        .map((e) => ({ from: e.from, to: e.to }));
      model.consts = {
        a: typeof parsed.consts?.a === "number" ? parsed.consts.a : null,
        b: typeof parsed.consts?.b === "number" ? parsed.consts.b : null,
      };
      sanitize();
      return true;
    } catch {
      return false;
    }
  }

  function saveModel() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(model));
    } catch {
      /* ignore */
    }
  }

  function sanitize() {
    const ids = new Set(model.nodes.map((n) => n.id));
    model.edges = model.edges.filter((e) => ids.has(e.from) && ids.has(e.to));
    model.edges = dedupeEdges(model.edges);
    if (model.consts.a != null && !ids.has(model.consts.a)) model.consts.a = null;
    if (model.consts.b != null && !ids.has(model.consts.b)) model.consts.b = null;
  }

  function dedupeEdges(edges) {
    const seen = new Set();
    /** @type {Edge[]} */
    const out = [];
    for (const e of edges) {
      const k = `${e.from}->${e.to}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(e);
    }
    return out;
  }

  const palette = {
    P: "#64b5ff",
    Q: "#ffd166",
    R: "#c77dff",
    edge: "rgba(255,255,255,.55)",
    edgeHi: "rgba(255,255,255,.85)",
    node: "rgba(255,255,255,.16)",
    nodeHi: "rgba(255,255,255,.26)",
    text: "rgba(255,255,255,.86)",
    muted: "rgba(255,255,255,.60)",
  };

  const ui = {
    mode: /** @type {"nodes"|"unary"|"edges"} */ ("nodes"),
    unaryPred: /** @type {"P"|"Q"|"R"} */ ("P"),
    hoverId: /** @type {number|null} */ (null),
    dragId: /** @type {number|null} */ (null),
    dragOff: { x: 0, y: 0 },
    edgeFrom: /** @type {number|null} */ (null),
  };

  function setMode(mode) {
    ui.mode = mode;
    for (const [m, btn] of [
      ["nodes", el.modeNodes],
      ["unary", el.modeUnary],
      ["edges", el.modeEdges],
    ]) {
      btn.classList.toggle("isOn", m === mode);
    }
    el.unaryGroup.hidden = mode !== "unary";
    ui.edgeFrom = null;
    updateHint();
    draw();
  }

  function setUnaryPred(pred) {
    ui.unaryPred = pred;
    el.predP.classList.toggle("isOn", pred === "P");
    el.predQ.classList.toggle("isOn", pred === "Q");
    el.predR.classList.toggle("isOn", pred === "R");
    updateHint();
    draw();
  }

  function updateHint() {
    const parts = [];
    if (ui.mode === "nodes") {
      parts.push("Click to add. Drag to move. Alt-click deletes.");
    } else if (ui.mode === "unary") {
      parts.push(`Click nodes to toggle ${ui.unaryPred}.`);
    } else {
      parts.push("Click two nodes to toggle E(x,y). Shift makes it two-way.");
    }
    el.hint.textContent = parts.join(" ");
  }

  function updateStatus() {
    const n = model.nodes.length;
    const m = model.edges.length;
    const a = model.consts.a == null ? "∅" : `#${model.consts.a}`;
    const b = model.consts.b == null ? "∅" : `#${model.consts.b}`;
    el.status.textContent = `${n} node${n === 1 ? "" : "s"}, ${m} edge${m === 1 ? "" : "s"}. a=${a}, b=${b}.`;
  }

  function nextId() {
    let id = 0;
    const used = new Set(model.nodes.map((n) => n.id));
    while (used.has(id)) id++;
    return id;
  }

  function getCanvasPoint(evt) {
    const rect = el.canvas.getBoundingClientRect();
    const x = ((evt.clientX - rect.left) / rect.width) * el.canvas.width;
    const y = ((evt.clientY - rect.top) / rect.height) * el.canvas.height;
    return { x, y };
  }

  function hitNode(x, y) {
    const r = 18;
    for (let i = model.nodes.length - 1; i >= 0; i--) {
      const n = model.nodes[i];
      const dx = x - n.x;
      const dy = y - n.y;
      if (dx * dx + dy * dy <= r * r) return n.id;
    }
    return null;
  }

  function toggleEdge(from, to) {
    const idx = model.edges.findIndex((e) => e.from === from && e.to === to);
    if (idx >= 0) model.edges.splice(idx, 1);
    else model.edges.push({ from, to });
    model.edges = dedupeEdges(model.edges);
  }

  function deleteNode(id) {
    const idx = model.nodes.findIndex((n) => n.id === id);
    if (idx < 0) return;
    model.nodes.splice(idx, 1);
    sanitize();
    saveModel();
    syncConstSelectors();
    updateStatus();
    draw();
  }

  function syncConstSelectors() {
    const ids = model.nodes.map((n) => n.id).sort((a, b) => a - b);
    const mkOpt = (value, label) => {
      const o = document.createElement("option");
      o.value = value;
      o.textContent = label;
      return o;
    };
    const rebuild = (sel, current) => {
      sel.innerHTML = "";
      sel.appendChild(mkOpt("", "∅"));
      for (const id of ids) sel.appendChild(mkOpt(String(id), `#${id}`));
      sel.value = current == null ? "" : String(current);
    };
    rebuild(el.constA, model.consts.a);
    rebuild(el.constB, model.consts.b);
  }

  function setConst(name, value) {
    model.consts[name] = value;
    saveModel();
    updateStatus();
    draw();
  }

  // Drawing
  function draw() {
    const w = el.canvas.width;
    const h = el.canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Soft grid
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = "rgba(255,255,255,.07)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
      ctx.stroke();
    }
    ctx.restore();

    // Edges
    for (const e of model.edges) {
      const a = model.nodes.find((n) => n.id === e.from);
      const b = model.nodes.find((n) => n.id === e.to);
      if (!a || !b) continue;
      drawArrow(a.x, a.y, b.x, b.y, e.from === ui.edgeFrom ? palette.edgeHi : palette.edge);
    }

    // Nodes
    for (const n of model.nodes) {
      const isHover = ui.hoverId === n.id;
      const isA = model.consts.a === n.id;
      const isB = model.consts.b === n.id;
      const ring = isA || isB;

      ctx.save();
      ctx.translate(n.x, n.y);

      // base
      ctx.fillStyle = isHover ? palette.nodeHi : palette.node;
      roundCircle(0, 0, 18);
      ctx.fill();

      // predicate rings
      const rings = [];
      if (n.P) rings.push({ c: palette.P });
      if (n.Q) rings.push({ c: palette.Q });
      if (n.R) rings.push({ c: palette.R });
      let rr = 19.5;
      for (const r of rings) {
        ctx.strokeStyle = r.c;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, rr, 0, Math.PI * 2);
        ctx.stroke();
        rr += 3.6;
      }

      // constants marker
      if (ring) {
        ctx.strokeStyle = "rgba(255,255,255,.82)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, rr + 1.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // label
      ctx.fillStyle = palette.text;
      ctx.font = "800 12px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`#${n.id}`, 0, 0);

      // a/b badges
      if (isA || isB) {
        ctx.font = `800 11px ${getComputedStyle(document.documentElement).fontFamily}`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        const s = `${isA ? "a" : ""}${isA && isB ? "," : ""}${isB ? "b" : ""}`;
        ctx.fillStyle = "rgba(0,0,0,.55)";
        ctx.fillRect(12, -22, 26, 16);
        ctx.fillStyle = "rgba(255,255,255,.92)";
        ctx.fillText(s, 14, -21);
      }

      ctx.restore();
    }

    // Edge selection hint
    if (ui.mode === "edges" && ui.edgeFrom != null) {
      const n = model.nodes.find((x) => x.id === ui.edgeFrom);
      if (n) {
        ctx.save();
        ctx.strokeStyle = "rgba(255,255,255,.35)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(n.x, n.y, 30, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function roundCircle(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }

  function drawArrow(x1, y1, x2, y2, color) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const d = Math.hypot(dx, dy);
    if (d < 1) return;
    const r = 20;
    const sx = x1 + (dx / d) * r;
    const sy = y1 + (dy / d) * r;
    const tx = x2 - (dx / d) * r;
    const ty = y2 - (dy / d) * r;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    const ang = Math.atan2(ty - sy, tx - sx);
    const ah = 9;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - ah * Math.cos(ang - 0.45), ty - ah * Math.sin(ang - 0.45));
    ctx.lineTo(tx - ah * Math.cos(ang + 0.45), ty - ah * Math.sin(ang + 0.45));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Parser + evaluator (small FO fragment)

  function tokenize(input) {
    const s = input.trim();
    /** @type {{t:string,v:string}[]} */
    const out = [];
    let i = 0;
    const isAlpha = (c) => /[A-Za-z_]/.test(c);
    const isAlnum = (c) => /[A-Za-z0-9_]/.test(c);

    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) {
        i++;
        continue;
      }
      if (c === "(" || c === ")" || c === "," || c === ".") {
        out.push({ t: c, v: c });
        i++;
        continue;
      }
      if (c === "=") {
        out.push({ t: "=", v: "=" });
        i++;
        continue;
      }
      if (c === "-" && s[i + 1] === ">") {
        out.push({ t: "->", v: "->" });
        i += 2;
        continue;
      }
      if (c === "<" && s.slice(i, i + 3) === "<->") {
        out.push({ t: "<->", v: "<->" });
        i += 3;
        continue;
      }
      if (isAlpha(c)) {
        let j = i + 1;
        while (j < s.length && isAlnum(s[j])) j++;
        const w = s.slice(i, j);
        const wl = w.toLowerCase();
        if (wl === "forall" || wl === "exists" || wl === "and" || wl === "or" || wl === "not" || wl === "true" || wl === "false") {
          out.push({ t: wl, v: w });
        } else {
          out.push({ t: "id", v: w });
        }
        i = j;
        continue;
      }
      throw new Error(`Unexpected character: ${c}`);
    }
    out.push({ t: "eof", v: "" });
    return out;
  }

  function parseFormula(input) {
    const toks = tokenize(input);
    let p = 0;
    const peek = () => toks[p];
    const eat = (t) => {
      if (peek().t !== t) throw new Error(`Expected '${t}', got '${peek().v || peek().t}'`);
      return toks[p++];
    };

    const parseTerm = () => {
      const tk = peek();
      if (tk.t === "id") {
        const name = eat("id").v;
        return { k: "term", name };
      }
      throw new Error(`Expected term, got '${tk.v || tk.t}'`);
    };

    const parseAtom = () => {
      const tk = peek();
      if (tk.t === "(") {
        eat("(");
        const f = parseIff();
        eat(")");
        return f;
      }
      if (tk.t === "forall" || tk.t === "exists") {
        const q = eat(tk.t).t;
        const v = eat("id").v;
        eat(".");
        const body = parseIff();
        return { k: "quant", q, v, body };
      }
      if (tk.t === "true" || tk.t === "false") {
        eat(tk.t);
        return { k: "bool", v: tk.t === "true" };
      }
      if (tk.t === "id") {
        const name = eat("id").v;
        if (peek().t === "(") {
          eat("(");
          const terms = [];
          if (peek().t !== ")") {
            terms.push(parseTerm());
            while (peek().t === ",") {
              eat(",");
              terms.push(parseTerm());
            }
          }
          eat(")");
          return { k: "pred", name, terms };
        }
        // allow bare id as term in equality
        const left = { k: "term", name };
        if (peek().t === "=") {
          eat("=");
          const right = parseTerm();
          return { k: "eq", left, right };
        }
        throw new Error(`Bare identifier '${name}' is not a formula. Try P(${name}) or ${name} = a.`);
      }
      // equality starting with term is supported via id branch above
      throw new Error(`Expected formula atom, got '${tk.v || tk.t}'`);
    };

    const parseNot = () => {
      if (peek().t === "not") {
        eat("not");
        return { k: "not", x: parseNot() };
      }
      return parseAtom();
    };

    const parseAnd = () => {
      let left = parseNot();
      while (peek().t === "and") {
        eat("and");
        left = { k: "and", a: left, b: parseNot() };
      }
      return left;
    };

    const parseOr = () => {
      let left = parseAnd();
      while (peek().t === "or") {
        eat("or");
        left = { k: "or", a: left, b: parseAnd() };
      }
      return left;
    };

    const parseImp = () => {
      let left = parseOr();
      while (peek().t === "->") {
        eat("->");
        left = { k: "imp", a: left, b: parseOr() };
      }
      return left;
    };

    const parseIff = () => {
      let left = parseImp();
      while (peek().t === "<->") {
        eat("<->");
        left = { k: "iff", a: left, b: parseImp() };
      }
      return left;
    };

    const ast = parseIff();
    if (peek().t !== "eof") throw new Error(`Unexpected token '${peek().v || peek().t}'`);
    return ast;
  }

  function evaluate(ast) {
    // Build interpretation
    const U = model.nodes.map((n) => n.id);
    const unary = {
      P: new Set(model.nodes.filter((n) => n.P).map((n) => n.id)),
      Q: new Set(model.nodes.filter((n) => n.Q).map((n) => n.id)),
      R: new Set(model.nodes.filter((n) => n.R).map((n) => n.id)),
    };
    const edges = new Set(model.edges.map((e) => `${e.from},${e.to}`));
    const consts = { a: model.consts.a, b: model.consts.b };

    const env = new Map();
    const vars = new Set(["x", "y", "z"]);

    const termVal = (t) => {
      const name = t.name;
      if (name === "a" || name === "b") {
        const v = consts[name];
        if (v == null) throw new Error(`Constant '${name}' is unset.`);
        return v;
      }
      if (!vars.has(name)) throw new Error(`Unknown term '${name}'. Use x, y, z, a, b.`);
      if (!env.has(name)) throw new Error(`Variable '${name}' is unbound.`);
      return env.get(name);
    };

    /** @returns {{ok:boolean, witness?:Record<string,number>}} */
    const evalRec = (node) => {
      switch (node.k) {
        case "bool":
          return { ok: !!node.v };
        case "not": {
          const r = evalRec(node.x);
          return { ok: !r.ok };
        }
        case "and": {
          const ra = evalRec(node.a);
          if (!ra.ok) return { ok: false };
          const rb = evalRec(node.b);
          if (!rb.ok) return { ok: false };
          return { ok: true, witness: ra.witness || rb.witness ? { ...(ra.witness || {}), ...(rb.witness || {}) } : undefined };
        }
        case "or": {
          const ra = evalRec(node.a);
          if (ra.ok) return ra;
          return evalRec(node.b);
        }
        case "imp": {
          const ra = evalRec(node.a);
          if (!ra.ok) return { ok: true };
          return evalRec(node.b);
        }
        case "iff": {
          const ra = evalRec(node.a);
          const rb = evalRec(node.b);
          return { ok: ra.ok === rb.ok };
        }
        case "eq": {
          const l = termVal(node.left);
          const r = termVal(node.right);
          return { ok: l === r };
        }
        case "pred": {
          const name = node.name;
          if (!["P", "Q", "R", "E"].includes(name)) throw new Error(`Unknown predicate '${name}'. Use P, Q, R, E.`);
          if (name === "E") {
            if (node.terms.length !== 2) throw new Error("E expects 2 arguments.");
            const a = termVal(node.terms[0]);
            const b = termVal(node.terms[1]);
            return { ok: edges.has(`${a},${b}`) };
          }
          if (node.terms.length !== 1) throw new Error(`${name} expects 1 argument.`);
          const x = termVal(node.terms[0]);
          return { ok: unary[name].has(x) };
        }
        case "quant": {
          const v = node.v;
          if (!vars.has(v)) throw new Error(`Quantifier variable must be x, y, or z. Got '${v}'.`);
          const prev = env.has(v) ? env.get(v) : undefined;
          const hadPrev = env.has(v);

          if (node.q === "forall") {
            for (const u of U) {
              env.set(v, u);
              const r = evalRec(node.body);
              if (!r.ok) {
                if (hadPrev) env.set(v, prev);
                else env.delete(v);
                return { ok: false };
              }
            }
            if (hadPrev) env.set(v, prev);
            else env.delete(v);
            return { ok: true };
          }

          // exists
          for (const u of U) {
            env.set(v, u);
            const r = evalRec(node.body);
            if (r.ok) {
              const wit = { ...(r.witness || {}) };
              wit[v] = u;
              if (hadPrev) env.set(v, prev);
              else env.delete(v);
              return { ok: true, witness: wit };
            }
          }
          if (hadPrev) env.set(v, prev);
          else env.delete(v);
          return { ok: false };
        }
        default:
          throw new Error("Bad AST node.");
      }
    };

    const r = evalRec(ast);
    return r;
  }

  function renderResult({ ok, witness }, elapsedMs) {
    if (model.nodes.length === 0) {
      el.result.innerHTML = `<span class="warn">No nodes yet.</span> Add at least one node before evaluating.`;
      return;
    }
    const base = ok
      ? `<span class="ok">True</span>`
      : `<span class="no">False</span>`;
    const t = `<span class="mono">${fmt(elapsedMs.toFixed(2))}ms</span>`;

    if (ok && witness && Object.keys(witness).length) {
      const pairs = Object.entries(witness)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k} = #${v}`)
        .join(", ");
      el.result.innerHTML = `<strong>${base}</strong> in this structure. Time ${t}. Witness: <span class="mono">${pairs}</span>.`;
      return;
    }
    el.result.innerHTML = `<strong>${base}</strong> in this structure. Time ${t}.`;
  }

  function renderError(err) {
    const msg = (err && typeof err.message === "string") ? err.message : String(err);
    el.result.innerHTML = `<span class="no">Error</span> <span class="mono">${escapeHtml(msg)}</span>`;
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // Events
  el.modeNodes.addEventListener("click", () => setMode("nodes"));
  el.modeUnary.addEventListener("click", () => setMode("unary"));
  el.modeEdges.addEventListener("click", () => setMode("edges"));
  el.predP.addEventListener("click", () => setUnaryPred("P"));
  el.predQ.addEventListener("click", () => setUnaryPred("Q"));
  el.predR.addEventListener("click", () => setUnaryPred("R"));

  el.constA.addEventListener("change", () => setConst("a", el.constA.value === "" ? null : Number(el.constA.value)));
  el.constB.addEventListener("change", () => setConst("b", el.constB.value === "" ? null : Number(el.constB.value)));

  el.clear.addEventListener("click", () => {
    el.formula.value = "";
    el.formula.focus();
  });

  el.run.addEventListener("click", () => {
    try {
      const text = el.formula.value.trim();
      if (!text) {
        el.result.innerHTML = `<span class="warn">No formula yet.</span> Type something, then press Evaluate.`;
        return;
      }
      const ast = parseFormula(text);
      const t0 = performance.now();
      const r = evaluate(ast);
      const t1 = performance.now();
      renderResult(r, t1 - t0);
    } catch (e) {
      renderError(e);
    }
  });

  // Token chips
  for (const btn of document.querySelectorAll("[data-insert]")) {
    btn.addEventListener("click", () => {
      const ins = btn.getAttribute("data-insert") || "";
      const ta = el.formula;
      const start = ta.selectionStart ?? ta.value.length;
      const end = ta.selectionEnd ?? ta.value.length;
      ta.value = ta.value.slice(0, start) + ins + ta.value.slice(end);
      const pos = start + ins.length;
      ta.selectionStart = ta.selectionEnd = pos;
      ta.focus();
    });
  }

  // Example formula buttons
  for (const b of document.querySelectorAll(".example")) {
    b.addEventListener("click", () => {
      const f = b.getAttribute("data-f") || "";
      el.formula.value = f;
      el.formula.focus();
    });
  }

  el.export.addEventListener("click", async () => {
    const payload = JSON.stringify(model, null, 2);
    try {
      await navigator.clipboard.writeText(payload);
      el.result.innerHTML = `<span class="ok">Copied</span> model JSON to clipboard.`;
    } catch {
      // Fallback: put in textarea
      el.formula.value = payload;
      el.result.innerHTML = `<span class="warn">Clipboard blocked.</span> Model JSON is in the textarea.`;
    }
  });

  el.reset.addEventListener("click", () => {
    model = { nodes: [], edges: [], consts: { a: null, b: null } };
    ui.edgeFrom = null;
    ui.dragId = null;
    ui.hoverId = null;
    saveModel();
    syncConstSelectors();
    updateStatus();
    draw();
    el.result.innerHTML = `<span class="warn">Reset.</span> The structure is empty.`;
  });

  el.example1.addEventListener("click", () => {
    // A small 4-node toy structure
    model = {
      nodes: [
        { id: 0, x: 220, y: 170, P: true, Q: false, R: false },
        { id: 1, x: 430, y: 120, P: false, Q: true, R: false },
        { id: 2, x: 560, y: 280, P: true, Q: false, R: true },
        { id: 3, x: 310, y: 320, P: false, Q: false, R: true },
      ],
      edges: [
        { from: 0, to: 1 },
        { from: 1, to: 2 },
        { from: 2, to: 1 },
        { from: 2, to: 3 },
        { from: 3, to: 0 },
      ],
      consts: { a: 2, b: 1 },
    };
    sanitize();
    saveModel();
    syncConstSelectors();
    updateStatus();
    draw();
    el.formula.value = "exists x. P(x) and exists y. E(x,y) and Q(y)";
    el.result.innerHTML = `<span class="ok">Loaded</span> a small example model.`;
  });

  el.canvas.addEventListener("mousemove", (evt) => {
    const { x, y } = getCanvasPoint(evt);
    ui.hoverId = hitNode(x, y);
    if (ui.dragId != null) {
      const n = model.nodes.find((z) => z.id === ui.dragId);
      if (n) {
        n.x = clamp(x - ui.dragOff.x, 24, el.canvas.width - 24);
        n.y = clamp(y - ui.dragOff.y, 24, el.canvas.height - 24);
        saveModel();
      }
    }
    draw();
  });

  el.canvas.addEventListener("mouseleave", () => {
    ui.hoverId = null;
    draw();
  });

  el.canvas.addEventListener("mousedown", (evt) => {
    const { x, y } = getCanvasPoint(evt);
    const id = hitNode(x, y);
    if (id != null && ui.mode === "nodes") {
      if (evt.altKey) {
        deleteNode(id);
        return;
      }
      const n = model.nodes.find((z) => z.id === id);
      if (!n) return;
      ui.dragId = id;
      ui.dragOff = { x: x - n.x, y: y - n.y };
      draw();
    }
  });

  window.addEventListener("mouseup", () => {
    if (ui.dragId != null) {
      ui.dragId = null;
      saveModel();
      updateStatus();
      draw();
    }
  });

  el.canvas.addEventListener("click", (evt) => {
    const { x, y } = getCanvasPoint(evt);
    const id = hitNode(x, y);

    // Alt-click delete even outside mousedown (for trackpads)
    if (id != null && evt.altKey) {
      deleteNode(id);
      return;
    }

    if (ui.mode === "nodes") {
      if (id != null) return; // click on node is drag selection, no add
      const nid = nextId();
      model.nodes.push({ id: nid, x, y, P: false, Q: false, R: false });
      if (model.consts.a == null) model.consts.a = nid;
      else if (model.consts.b == null && model.consts.a !== nid) model.consts.b = nid;
      sanitize();
      saveModel();
      syncConstSelectors();
      updateStatus();
      draw();
      return;
    }

    if (ui.mode === "unary") {
      if (id == null) return;
      const n = model.nodes.find((z) => z.id === id);
      if (!n) return;
      n[ui.unaryPred] = !n[ui.unaryPred];
      saveModel();
      updateStatus();
      draw();
      return;
    }

    // edges
    if (ui.mode === "edges") {
      if (id == null) {
        ui.edgeFrom = null;
        draw();
        return;
      }
      if (ui.edgeFrom == null) {
        ui.edgeFrom = id;
        draw();
        return;
      }
      const from = ui.edgeFrom;
      const to = id;
      toggleEdge(from, to);
      if (evt.shiftKey) toggleEdge(to, from);
      ui.edgeFrom = null;
      saveModel();
      updateStatus();
      draw();
    }
  });

  // Boot
  const hadSaved = loadModel();
  if (!hadSaved) {
    el.result.innerHTML = `<span class="warn">Start by clicking the canvas.</span> Then try an example formula.`;
  } else {
    el.result.innerHTML = `<span class="ok">Restored</span> your last structure from this browser.`;
  }
  updateHint();
  syncConstSelectors();
  updateStatus();
  setMode("nodes");
  draw();
})();
