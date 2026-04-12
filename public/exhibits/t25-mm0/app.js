(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const svg = $("#svg");
  const gEdges = $("#edges");
  const gNodes = $("#nodes");
  const gLabels = $("#labels");
  const stage = $("#stage");
  const statusEl = $("#status");

  const input = $("#input");
  const out = $("#out");
  const mini = $("#mini");

  const btnCheck = $("#check");
  const btnReset = $("#reset");
  const help = $("#help");
  const helpBtn = $("#helpBtn");
  const closeHelp = $("#closeHelp");

  const tools = $$(".tool");

  const view = { w: 1000, h: 700 };

  const state = {
    tool: "add",
    nodes: [],
    edges: new Set(), // "a>b"
    nextId: 1,
    edgeFrom: null,
    drag: null,
    proof: null, // {kind, assign}
    hotEdge: null,
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

  function setStatus(msg) {
    statusEl.textContent = msg;
  }

  function setTool(name) {
    state.tool = name;
    state.edgeFrom = null;
    state.hotEdge = null;
    tools.forEach((b) => b.setAttribute("aria-pressed", b.dataset.tool === name ? "true" : "false"));
    const tips = {
      add: "Add: click empty space.",
      move: "Move: drag nodes.",
      p: "Toggle P: click a node.",
      q: "Toggle Q: click a node.",
      r: "Edge R: click source, then target.",
      del: "Delete: click a node.",
    };
    setStatus(tips[name] || "");
    render();
  }

  function resetWorld() {
    state.nodes = [];
    state.edges = new Set();
    state.nextId = 1;
    state.edgeFrom = null;
    state.proof = null;
    state.hotEdge = null;
    setTool("add");
    out.innerHTML = "";
    mini.textContent = "";
    setStatus("Add: click empty space.");
    render();
  }

  function addNode(x, y) {
    const id = state.nextId++;
    state.nodes.push({ id, x, y, P: false, Q: false });
    return id;
  }

  function delNode(id) {
    state.nodes = state.nodes.filter((n) => n.id !== id);
    const next = new Set();
    for (const e of state.edges) {
      const [a, b] = e.split(">").map(Number);
      if (a !== id && b !== id) next.add(e);
    }
    state.edges = next;
    if (state.edgeFrom === id) state.edgeFrom = null;
    if (state.proof) {
      const kept = {};
      for (const [k, v] of Object.entries(state.proof.assign)) {
        if (v !== id) kept[k] = v;
      }
      state.proof.assign = kept;
    }
  }

  function togglePred(id, which) {
    const n = state.nodes.find((x) => x.id === id);
    if (!n) return;
    n[which] = !n[which];
  }

  function addEdge(a, b) {
    if (a === b) {
      state.edges.add(`${a}>${b}`);
      return;
    }
    state.edges.add(`${a}>${b}`);
  }

  function delEdge(a, b) {
    state.edges.delete(`${a}>${b}`);
  }

  function svgPointFromEvent(e) {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const m = svg.getScreenCTM();
    const inv = m ? m.inverse() : null;
    const p = inv ? pt.matrixTransform(inv) : { x: 0, y: 0 };
    return { x: clamp(p.x, 0, view.w), y: clamp(p.y, 0, view.h) };
  }

  function hitNodeAt(x, y) {
    for (let i = state.nodes.length - 1; i >= 0; i--) {
      const n = state.nodes[i];
      if (dist(x, y, n.x, n.y) <= 22) return n.id;
    }
    return null;
  }

  function render() {
    gEdges.replaceChildren();
    gNodes.replaceChildren();
    gLabels.replaceChildren();

    const nodesById = new Map(state.nodes.map((n) => [n.id, n]));

    const edgeEls = [];
    for (const e of state.edges) {
      const [a, b] = e.split(">").map(Number);
      const A = nodesById.get(a);
      const B = nodesById.get(b);
      if (!A || !B) continue;

      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const d = Math.hypot(dx, dy) || 1;
      const ux = dx / d;
      const uy = dy / d;
      const offA = 22;
      const offB = 26;
      const x1 = A.x + ux * offA;
      const y1 = A.y + uy * offA;
      const x2 = B.x - ux * offB;
      const y2 = B.y - uy * offB;

      if (a === b) {
        const r = 24;
        const dPath = `M ${A.x + 10} ${A.y - 20} C ${A.x + r} ${A.y - r} ${A.x + r} ${A.y + r} ${A.x + 10} ${
          A.y + 20
        }`;
        path.setAttribute("d", dPath);
      } else {
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        const bend = 0.18;
        const nx = -uy;
        const ny = ux;
        const cx = mx + nx * (d * bend);
        const cy = my + ny * (d * bend);
        path.setAttribute("d", `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`);
      }

      if (state.tool === "r" && state.edgeFrom != null) {
        const from = state.edgeFrom;
        if (from !== a) path.classList.add("dim");
      }
      if (state.hotEdge === e) path.classList.add("hot");

      edgeEls.push({ e, path, a, b });
      gEdges.appendChild(path);
    }

    for (const n of state.nodes) {
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.classList.add("node");
      g.dataset.id = String(n.id);

      const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      c.setAttribute("cx", String(n.x));
      c.setAttribute("cy", String(n.y));
      c.setAttribute("r", "18");
      if (n.P) c.classList.add("p");
      if (n.Q) c.classList.add("q");
      if (state.tool === "r" && state.edgeFrom === n.id) c.classList.add("sel");

      const t = document.createElementNS("http://www.w3.org/2000/svg", "text");
      t.setAttribute("x", String(n.x));
      t.setAttribute("y", String(n.y + 5));
      t.setAttribute("text-anchor", "middle");
      t.textContent = String(n.id);

      g.appendChild(c);
      gNodes.appendChild(g);
      gLabels.appendChild(t);
    }

    if (state.proof?.assign) {
      const grouped = new Map();
      for (const [v, id] of Object.entries(state.proof.assign)) {
        if (!grouped.has(id)) grouped.set(id, []);
        grouped.get(id).push(v);
      }
      for (const [id, vars] of grouped.entries()) {
        const n = nodesById.get(Number(id));
        if (!n) continue;
        vars.sort();
        const badge = document.createElementNS("http://www.w3.org/2000/svg", "text");
        badge.setAttribute("x", String(n.x));
        badge.setAttribute("y", String(n.y - 26));
        badge.setAttribute("text-anchor", "middle");
        badge.textContent = vars.join(",");
        badge.classList.add("badge");
        gLabels.appendChild(badge);
      }
    }
  }

  function onPointerDown(e) {
    const p = svgPointFromEvent(e);
    const hit = hitNodeAt(p.x, p.y);

    if (state.tool === "move") {
      if (hit != null) {
        const n = state.nodes.find((x) => x.id === hit);
        if (!n) return;
        state.drag = { id: hit, dx: n.x - p.x, dy: n.y - p.y };
      }
      return;
    }

    if (state.tool === "add") {
      if (hit == null) {
        addNode(p.x, p.y);
        state.proof = null;
        render();
      }
      return;
    }

    if (hit == null) return;

    if (state.tool === "p") {
      togglePred(hit, "P");
      state.proof = null;
      render();
      return;
    }
    if (state.tool === "q") {
      togglePred(hit, "Q");
      state.proof = null;
      render();
      return;
    }
    if (state.tool === "del") {
      delNode(hit);
      state.proof = null;
      render();
      return;
    }
    if (state.tool === "r") {
      if (state.edgeFrom == null) {
        state.edgeFrom = hit;
        setStatus("Edge R: choose a target.");
        render();
      } else {
        const a = state.edgeFrom;
        const b = hit;
        const key = `${a}>${b}`;
        if (state.edges.has(key)) delEdge(a, b);
        else addEdge(a, b);
        state.edgeFrom = null;
        setStatus("Edge R: click source, then target.");
        state.proof = null;
        render();
      }
    }
  }

  function onPointerMove(e) {
    if (!state.drag) return;
    const p = svgPointFromEvent(e);
    const n = state.nodes.find((x) => x.id === state.drag.id);
    if (!n) return;
    n.x = clamp(p.x + state.drag.dx, 22, view.w - 22);
    n.y = clamp(p.y + state.drag.dy, 22, view.h - 22);
    render();
  }

  function onPointerUp() {
    state.drag = null;
  }

  svg.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);

  tools.forEach((b) => b.addEventListener("click", () => setTool(b.dataset.tool)));
  btnReset.addEventListener("click", resetWorld);

  helpBtn.addEventListener("click", () => {
    const open = help.hidden;
    help.hidden = !open;
    helpBtn.setAttribute("aria-pressed", open ? "true" : "false");
  });
  closeHelp.addEventListener("click", () => {
    help.hidden = true;
    helpBtn.setAttribute("aria-pressed", "false");
  });
  help.addEventListener("click", (e) => {
    if (e.target === help) {
      help.hidden = true;
      helpBtn.setAttribute("aria-pressed", "false");
    }
  });

  $$(".chip").forEach((b) =>
    b.addEventListener("click", () => {
      const text = b.dataset.insert || "";
      const el = input;
      const [a, c] = [el.selectionStart || 0, el.selectionEnd || 0];
      const v = el.value;
      el.value = v.slice(0, a) + text + v.slice(c);
      const next = a + text.length;
      el.focus();
      el.setSelectionRange(next, next);
    }),
  );

  $$(".ex").forEach((b) =>
    b.addEventListener("click", () => {
      input.value = b.dataset.example || "";
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }),
  );

  // ---- Parsing and evaluation ----

  function normalize(s) {
    return s
      .replaceAll("∀", "forall")
      .replaceAll("∃", "exists")
      .replaceAll("¬", "!")
      .replaceAll("∧", "&")
      .replaceAll("∨", "|")
      .replaceAll("→", "->")
      .replace(/\bAND\b/gi, "&")
      .replace(/\bOR\b/gi, "|")
      .replace(/\bNOT\b/gi, "!")
      .trim();
  }

  function tokenize(s) {
    const src = normalize(s);
    const toks = [];
    let i = 0;
    const isAlpha = (ch) => /[A-Za-z_]/.test(ch);
    const isAlnum = (ch) => /[A-Za-z0-9_]/.test(ch);

    while (i < src.length) {
      const ch = src[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }
      if (ch === "-" && src[i + 1] === ">") {
        toks.push({ t: "op", v: "->" });
        i += 2;
        continue;
      }
      if ("().,=&|!".includes(ch)) {
        toks.push({ t: "sym", v: ch });
        i++;
        continue;
      }
      if (isAlpha(ch)) {
        let j = i + 1;
        while (j < src.length && isAlnum(src[j])) j++;
        const w = src.slice(i, j);
        toks.push({ t: "id", v: w });
        i = j;
        continue;
      }
      throw new Error(`Unexpected character: ${JSON.stringify(ch)}`);
    }
    return toks;
  }

  function parse(inputStr) {
    const toks = tokenize(inputStr);
    let k = 0;
    const peek = () => toks[k] || null;
    const eat = () => toks[k++] || null;
    const want = (type, val) => {
      const p = peek();
      if (!p || p.t !== type || (val != null && p.v !== val)) {
        const got = p ? `${p.t}(${p.v})` : "end";
        throw new Error(`Expected ${type}${val != null ? `(${val})` : ""}, got ${got}`);
      }
      return eat();
    };

    const isKw = (w) => w === "forall" || w === "exists";

    function parseFormula() {
      return parseImp();
    }

    function parseImp() {
      let left = parseOr();
      while (true) {
        const p = peek();
        if (p && ((p.t === "op" && p.v === "->") || (p.t === "id" && p.v === "implies"))) {
          eat();
          const right = parseImp();
          left = { type: "bin", op: "->", left, right };
          continue;
        }
        break;
      }
      return left;
    }

    function parseOr() {
      let left = parseAnd();
      while (true) {
        const p = peek();
        if (p && ((p.t === "sym" && p.v === "|") || (p.t === "id" && p.v === "or"))) {
          eat();
          const right = parseAnd();
          left = { type: "bin", op: "|", left, right };
          continue;
        }
        break;
      }
      return left;
    }

    function parseAnd() {
      let left = parseUnary();
      while (true) {
        const p = peek();
        if (p && ((p.t === "sym" && p.v === "&") || (p.t === "id" && p.v === "and"))) {
          eat();
          const right = parseUnary();
          left = { type: "bin", op: "&", left, right };
          continue;
        }
        break;
      }
      return left;
    }

    function parseUnary() {
      const p = peek();
      if (p && p.t === "sym" && p.v === "!") {
        eat();
        return { type: "not", expr: parseUnary() };
      }
      if (p && p.t === "id" && isKw(p.v)) {
        const q = eat().v;
        const vTok = want("id");
        const v = vTok.v;
        want("sym", ".");
        const body = parseUnary(); // tight binding after quantifier
        return { type: "quant", q, v, body };
      }
      if (p && p.t === "sym" && p.v === "(") {
        eat();
        const inner = parseFormula();
        want("sym", ")");
        return inner;
      }
      return parseAtom();
    }

    function parseVar() {
      const t = want("id");
      return t.v;
    }

    function parseAtom() {
      const p = peek();
      if (!p) throw new Error("Unexpected end of input.");
      if (p.t === "id") {
        const id = eat().v;
        if (peek() && peek().t === "sym" && peek().v === "(") {
          want("sym", "(");
          const args = [];
          if (peek() && !(peek().t === "sym" && peek().v === ")")) {
            args.push(parseVar());
            while (peek() && peek().t === "sym" && peek().v === ",") {
              eat();
              args.push(parseVar());
            }
          }
          want("sym", ")");
          return { type: "atom", name: id, args };
        }
        if (peek() && peek().t === "sym" && peek().v === "=") {
          eat();
          const right = parseVar();
          return { type: "eq", left: id, right };
        }
        throw new Error(`Unexpected identifier: ${id}. Try P(x), Q(x), R(x,y), or a quantifier.`);
      }
      throw new Error(`Unexpected token: ${p.t}(${p.v})`);
    }

    const ast = parseFormula();
    if (k !== toks.length) {
      const p = peek();
      throw new Error(`Extra input near: ${p ? p.v : "end"}`);
    }
    return ast;
  }

  function freeVars(ast) {
    const free = new Set();
    const walk = (node, bound) => {
      if (!node) return;
      if (node.type === "quant") {
        const b2 = new Set(bound);
        b2.add(node.v);
        walk(node.body, b2);
        return;
      }
      if (node.type === "not") return walk(node.expr, bound);
      if (node.type === "bin") {
        walk(node.left, bound);
        walk(node.right, bound);
        return;
      }
      if (node.type === "eq") {
        if (!bound.has(node.left)) free.add(node.left);
        if (!bound.has(node.right)) free.add(node.right);
        return;
      }
      if (node.type === "atom") {
        for (const a of node.args) if (!bound.has(a)) free.add(a);
        return;
      }
    };
    walk(ast, new Set());
    return Array.from(free).sort();
  }

  function evalWithProof(ast, env, struct) {
    const domain = struct.nodes.map((n) => n.id);
    const get = (v) => env[v];

    const merge = (a, b) => {
      const out = { ...a };
      for (const [k, v] of Object.entries(b || {})) {
        if (out[k] == null) out[k] = v;
      }
      return out;
    };

    const res = (value, proof) => ({ value, proof: proof || null });

    if (ast.type === "atom") {
      const name = ast.name;
      const args = ast.args || [];
      if (name === "P" && args.length === 1) {
        const id = get(args[0]);
        const n = struct.nodesById.get(id);
        return res(Boolean(n && n.P));
      }
      if (name === "Q" && args.length === 1) {
        const id = get(args[0]);
        const n = struct.nodesById.get(id);
        return res(Boolean(n && n.Q));
      }
      if (name === "R" && args.length === 2) {
        const a = get(args[0]);
        const b = get(args[1]);
        return res(struct.edges.has(`${a}>${b}`));
      }
      throw new Error(`Unknown predicate or arity: ${name}(${args.join(",")})`);
    }

    if (ast.type === "eq") {
      const a = get(ast.left);
      const b = get(ast.right);
      return res(a === b);
    }

    if (ast.type === "not") {
      const r = evalWithProof(ast.expr, env, struct);
      return res(!r.value, r.proof);
    }

    if (ast.type === "bin") {
      const op = ast.op;
      if (op === "&") {
        const L = evalWithProof(ast.left, env, struct);
        if (!L.value) return res(false, L.proof);
        const R = evalWithProof(ast.right, env, struct);
        if (!R.value) return res(false, R.proof);
        return res(true, { kind: "witness", assign: merge(L.proof?.assign || {}, R.proof?.assign || {}) });
      }
      if (op === "|") {
        const L = evalWithProof(ast.left, env, struct);
        if (L.value) return res(true, L.proof);
        const R = evalWithProof(ast.right, env, struct);
        if (R.value) return res(true, R.proof);
        return res(false, null);
      }
      if (op === "->") {
        const L = evalWithProof(ast.left, env, struct);
        if (!L.value) return res(true, null);
        const R = evalWithProof(ast.right, env, struct);
        if (R.value) return res(true, R.proof);
        return res(false, R.proof);
      }
      throw new Error(`Unknown operator: ${op}`);
    }

    if (ast.type === "quant") {
      const q = ast.q;
      const v = ast.v;

      if (q === "forall") {
        for (const id of domain) {
          env[v] = id;
          const inner = evalWithProof(ast.body, env, struct);
          if (!inner.value) {
            const assign = { ...(inner.proof?.assign || {}), [v]: id };
            return res(false, { kind: "counterexample", assign });
          }
        }
        return res(true, null);
      }
      if (q === "exists") {
        for (const id of domain) {
          env[v] = id;
          const inner = evalWithProof(ast.body, env, struct);
          if (inner.value) {
            const assign = { ...(inner.proof?.assign || {}), [v]: id };
            return res(true, { kind: "witness", assign });
          }
        }
        return res(false, null);
      }
      throw new Error(`Unknown quantifier: ${q}`);
    }

    throw new Error("Unknown AST node.");
  }

  function formatAssign(assign) {
    const ks = Object.keys(assign || {}).sort();
    if (!ks.length) return "";
    return ks.map((k) => `${k}=${assign[k]}`).join(", ");
  }

  function check() {
    const raw = input.value;
    const struct = {
      nodes: state.nodes,
      nodesById: new Map(state.nodes.map((n) => [n.id, n])),
      edges: state.edges,
    };

    state.proof = null;
    state.hotEdge = null;
    render();

    if (!raw.trim()) {
      out.innerHTML = `<span class="warn">Write a sentence first.</span>`;
      mini.textContent = "";
      return;
    }

    if (struct.nodes.length === 0) {
      mini.textContent = "Domain is empty.";
    } else {
      mini.textContent = `Domain size: ${struct.nodes.length}`;
    }

    let ast;
    try {
      ast = parse(raw);
    } catch (e) {
      out.innerHTML = `<span class="bad">Parse error.</span> <span class="mono">${escapeHtml(String(e.message || e))}</span>`;
      return;
    }

    const fv = freeVars(ast);
    if (fv.length) {
      out.innerHTML = `<span class="warn">Free variables:</span> <span class="mono">${fv.join(", ")}</span>. Bind them with <span class="mono">forall</span> or <span class="mono">exists</span>.`;
      return;
    }

    const env = Object.create(null);
    let r;
    try {
      r = evalWithProof(ast, env, struct);
    } catch (e) {
      out.innerHTML = `<span class="bad">Evaluation error.</span> <span class="mono">${escapeHtml(String(e.message || e))}</span>`;
      return;
    }

    const value = r.value;
    if (value) {
      if (r.proof?.kind === "witness") {
        state.proof = r.proof;
        out.innerHTML = `<span class="ok">True.</span> Witness: <span class="mono">${escapeHtml(formatAssign(r.proof.assign))}</span>.`;
      } else {
        out.innerHTML = `<span class="ok">True.</span>`;
      }
    } else {
      if (r.proof?.kind === "counterexample") {
        state.proof = r.proof;
        out.innerHTML = `<span class="bad">False.</span> Counterexample: <span class="mono">${escapeHtml(formatAssign(r.proof.assign))}</span>.`;
      } else {
        out.innerHTML = `<span class="bad">False.</span>`;
      }
    }
    render();
  }

  function escapeHtml(s) {
    return s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  }

  btnCheck.addEventListener("click", check);
  input.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") check();
  });

  // Seed a small structure so examples have something to do.
  function seed() {
    const a = addNode(260, 280);
    const b = addNode(520, 210);
    const c = addNode(620, 460);
    state.nodes.find((n) => n.id === b).P = true;
    state.nodes.find((n) => n.id === c).Q = true;
    addEdge(a, b);
    addEdge(b, c);
    addEdge(c, a);
  }

  seed();
  setTool("add");
  render();
})();
