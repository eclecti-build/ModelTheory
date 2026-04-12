(() => {
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false });

  const el = {
    random: document.getElementById("random"),
    reset: document.getElementById("reset"),
    delNode: document.getElementById("delNode"),
    clearEdges: document.getElementById("clearEdges"),
    clearAll: document.getElementById("clearAll"),
    preds: Array.from(document.querySelectorAll("button.pred")),
    formula: document.getElementById("formula"),
    check: document.getElementById("check"),
    examples: document.getElementById("examples"),
    status: document.getElementById("status"),
  };

  const state = {
    dpr: 1,
    w: 0,
    h: 0,
    t: 0,
    pointer: { x: 0, y: 0, down: false, id: null },
    drag: { active: false, nodeId: null, ox: 0, oy: 0 },
    selectedId: null,
    nextId: 1,
    sat: new Set(),
    lastAst: null,
    lastError: null,
    exampleIdx: 0,
  };

  const predColors = {
    hot: "#ff4bb8",
    cold: "#42d9ff",
    loud: "#ffd24a",
  };

  let nodes = [];
  const edges = new Set();

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function edgeKey(a, b) {
    const x = Math.min(a, b);
    const y = Math.max(a, b);
    return `${x}|${y}`;
  }

  function getNode(id) {
    return nodes.find((n) => n.id === id) || null;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    state.dpr = dpr;
    state.w = Math.max(1, Math.floor(rect.width * dpr));
    state.h = Math.max(1, Math.floor(rect.height * dpr));
    canvas.width = state.w;
    canvas.height = state.h;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
  }

  function pointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * state.dpr,
      y: (e.clientY - rect.top) * state.dpr,
    };
  }

  function hitNode(x, y) {
    const r = 16 * state.dpr;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const d = Math.hypot(n.x - x, n.y - y);
      if (d <= r) return n.id;
    }
    return null;
  }

  function addNode(x, y) {
    const id = state.nextId++;
    nodes.push({ id, x, y, p: { hot: false, cold: false, loud: false } });
    state.selectedId = id;
    recompute();
  }

  function deleteNode(id) {
    if (id == null) return;
    nodes = nodes.filter((n) => n.id !== id);
    for (const k of Array.from(edges)) {
      const [a, b] = k.split("|").map((s) => Number(s));
      if (a === id || b === id) edges.delete(k);
    }
    if (state.selectedId === id) state.selectedId = null;
    recompute();
  }

  function toggleEdge(a, b) {
    if (a == null || b == null || a === b) return;
    const k = edgeKey(a, b);
    if (edges.has(k)) edges.delete(k);
    else edges.add(k);
    recompute();
  }

  function clearAll() {
    nodes = [];
    edges.clear();
    state.selectedId = null;
    state.nextId = 1;
    state.sat.clear();
    state.lastAst = null;
    state.lastError = null;
    setStatus("Cleared.");
  }

  function clearEdges() {
    edges.clear();
    recompute();
  }

  function setStatus(msg) {
    el.status.textContent = msg || "";
  }

  function togglePred(predKey) {
    const id = state.selectedId;
    const n = getNode(id);
    if (!n) return;
    n.p[predKey] = !n.p[predKey];
    recompute();
  }

  function randomWorld() {
    clearAll();
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, rect.width) * state.dpr;
    const h = Math.max(240, rect.height) * state.dpr;
    const count = 7 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      const x = (0.18 + Math.random() * 0.64) * w;
      const y = (0.18 + Math.random() * 0.64) * h;
      addNode(x, y);
    }
    state.selectedId = nodes[0]?.id ?? null;

    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        if (Math.random() < 0.22) edges.add(edgeKey(nodes[i].id, nodes[j].id));
      }
    }
    for (const n of nodes) {
      n.p.hot = Math.random() < 0.33;
      n.p.cold = Math.random() < 0.33;
      n.p.loud = Math.random() < 0.33;
    }
    recompute();
    setStatus("Random world ready.");
  }

  const examples = [
    "exists y. (E(x,y) and Hot(y))",
    "forall y. (E(x,y) -> Cold(y))",
    "Hot(x) and not Cold(x)",
    "exists y. (E(x,y) and exists z. (E(y,z) and Loud(z)))",
    "forall y. (E(x,y) or E(y,x))",
  ];

  function lex(input) {
    const s = input;
    let i = 0;
    const out = [];
    const isAlpha = (c) => /[A-Za-z_]/.test(c);
    const isAlnum = (c) => /[A-Za-z0-9_]/.test(c);

    while (i < s.length) {
      const c = s[i];
      if (c === " " || c === "\t" || c === "\n" || c === "\r") {
        i++;
        continue;
      }
      if (c === "(") {
        out.push({ t: "lp", v: "(", p: i++ });
        continue;
      }
      if (c === ")") {
        out.push({ t: "rp", v: ")", p: i++ });
        continue;
      }
      if (c === ",") {
        out.push({ t: "comma", v: ",", p: i++ });
        continue;
      }
      if (c === ".") {
        out.push({ t: "dot", v: ".", p: i++ });
        continue;
      }
      if (c === "-" && s[i + 1] === ">") {
        out.push({ t: "impl", v: "->", p: i });
        i += 2;
        continue;
      }
      if (isAlpha(c)) {
        let j = i + 1;
        while (j < s.length && isAlnum(s[j])) j++;
        const word = s.slice(i, j);
        const w = word.toLowerCase();
        const kw =
          w === "and"
            ? "and"
            : w === "or"
              ? "or"
              : w === "not"
                ? "not"
                : w === "exists"
                  ? "exists"
                  : w === "forall"
                    ? "forall"
                    : null;
        out.push({ t: kw || "id", v: word, p: i });
        i = j;
        continue;
      }
      throw new Error(`Unexpected character "${c}" at ${i + 1}.`);
    }
    out.push({ t: "eof", v: "", p: s.length });
    return out;
  }

  function parse(input) {
    const tokens = lex(input);
    let k = 0;
    const peek = () => tokens[k];
    const take = (t) => {
      const tok = tokens[k];
      if (tok.t !== t) {
        throw new Error(`Expected ${t} at ${tok.p + 1}.`);
      }
      k++;
      return tok;
    };

    function parseExpr() {
      return parseOr();
    }

    function parseOr() {
      let left = parseAnd();
      while (peek().t === "or") {
        take("or");
        const right = parseAnd();
        left = { type: "or", left, right };
      }
      return left;
    }

    function parseAnd() {
      let left = parseUnary();
      while (peek().t === "and") {
        take("and");
        const right = parseUnary();
        left = { type: "and", left, right };
      }
      return left;
    }

    function parseUnary() {
      const tok = peek();
      if (tok.t === "not") {
        take("not");
        return { type: "not", expr: parseUnary() };
      }
      if (tok.t === "exists" || tok.t === "forall") {
        const q = take(tok.t).t;
        const v = take("id").v;
        take("dot");
        const body = parseExpr();
        return { type: "quant", q, v, body };
      }
      if (tok.t === "lp") {
        take("lp");
        const e = parseExpr();
        take("rp");
        return e;
      }
      return parseAtom();
    }

    function parseAtom() {
      const name = take("id").v;
      if (peek().t !== "lp") {
        throw new Error(`Expected "(" after ${name} at ${peek().p + 1}.`);
      }
      take("lp");
      const args = [];
      args.push(take("id").v);
      while (peek().t === "comma") {
        take("comma");
        args.push(take("id").v);
      }
      take("rp");
      return { type: "atom", name, args };
    }

    const ast = parseExpr();
    const end = peek();
    if (end.t !== "eof") {
      throw new Error(`Unexpected token at ${end.p + 1}.`);
    }
    return ast;
  }

  function evalAst(ast, env) {
    switch (ast.type) {
      case "and":
        return evalAst(ast.left, env) && evalAst(ast.right, env);
      case "or":
        return evalAst(ast.left, env) || evalAst(ast.right, env);
      case "not":
        return !evalAst(ast.expr, env);
      case "quant": {
        const varName = ast.v;
        const old = Object.prototype.hasOwnProperty.call(env, varName)
          ? env[varName]
          : undefined;
        const had = Object.prototype.hasOwnProperty.call(env, varName);
        if (ast.q === "exists") {
          for (const n of nodes) {
            env[varName] = n.id;
            if (evalAst(ast.body, env)) {
              if (had) env[varName] = old;
              else delete env[varName];
              return true;
            }
          }
          if (had) env[varName] = old;
          else delete env[varName];
          return false;
        }
        for (const n of nodes) {
          env[varName] = n.id;
          if (!evalAst(ast.body, env)) {
            if (had) env[varName] = old;
            else delete env[varName];
            return false;
          }
        }
        if (had) env[varName] = old;
        else delete env[varName];
        return true;
      }
      case "atom": {
        const pred = ast.name.toLowerCase();
        if (pred === "e") {
          if (ast.args.length !== 2) return false;
          const a = env[ast.args[0]];
          const b = env[ast.args[1]];
          if (a == null || b == null) return false;
          return edges.has(edgeKey(a, b));
        }
        if (pred === "hot" || pred === "cold" || pred === "loud") {
          if (ast.args.length !== 1) return false;
          const x = env[ast.args[0]];
          if (x == null) return false;
          const n = getNode(x);
          if (!n) return false;
          return !!n.p[pred];
        }
        return false;
      }
      default:
        return false;
    }
  }

  function rewriteImpl(ast) {
    // Minimal "->" support: rewrite A -> B to (not A) or B at parse time.
    // We do it in a second pass by parsing "impl" as a low-precedence operator.
    // To keep the parser small, we implement implication by parsing it as an atomless token chain.
    return ast;
  }

  function parseWithImplications(input) {
    // We implement "->" with the lowest precedence:
    // expr := orExpr ( "->" expr )?
    const tokens = lex(input);
    let k = 0;
    const peek = () => tokens[k];
    const take = (t) => {
      const tok = tokens[k];
      if (tok.t !== t) throw new Error(`Expected ${t} at ${tok.p + 1}.`);
      k++;
      return tok;
    };

    function parseExpr() {
      let left = parseOr();
      if (peek().t === "impl") {
        take("impl");
        const right = parseExpr();
        return { type: "or", left: { type: "not", expr: left }, right };
      }
      return left;
    }

    function parseOr() {
      let left = parseAnd();
      while (peek().t === "or") {
        take("or");
        const right = parseAnd();
        left = { type: "or", left, right };
      }
      return left;
    }

    function parseAnd() {
      let left = parseUnary();
      while (peek().t === "and") {
        take("and");
        const right = parseUnary();
        left = { type: "and", left, right };
      }
      return left;
    }

    function parseUnary() {
      const tok = peek();
      if (tok.t === "not") {
        take("not");
        return { type: "not", expr: parseUnary() };
      }
      if (tok.t === "exists" || tok.t === "forall") {
        const q = take(tok.t).t;
        const v = take("id").v;
        take("dot");
        const body = parseExpr();
        return { type: "quant", q, v, body };
      }
      if (tok.t === "lp") {
        take("lp");
        const e = parseExpr();
        take("rp");
        return e;
      }
      return parseAtom();
    }

    function parseAtom() {
      const name = take("id").v;
      if (peek().t !== "lp") throw new Error(`Expected "(" after ${name} at ${peek().p + 1}.`);
      take("lp");
      const args = [];
      args.push(take("id").v);
      while (peek().t === "comma") {
        take("comma");
        args.push(take("id").v);
      }
      take("rp");
      return { type: "atom", name, args };
    }

    const ast = parseExpr();
    const end = peek();
    if (end.t !== "eof") throw new Error(`Unexpected token at ${end.p + 1}.`);
    return ast;
  }

  function recompute() {
    state.sat.clear();
    state.lastError = null;
    if (!state.lastAst) return;
    for (const n of nodes) {
      const env = { x: n.id };
      if (evalAst(state.lastAst, env)) state.sat.add(n.id);
    }
  }

  function check() {
    const raw = (el.formula.value || "").trim();
    if (!raw) {
      state.lastAst = null;
      state.sat.clear();
      setStatus("Type a formula.");
      return;
    }
    try {
      state.lastAst = parseWithImplications(raw);
      recompute();
      setStatus(`Satisfying nodes: ${state.sat.size} / ${nodes.length}.`);
    } catch (e) {
      state.lastAst = null;
      state.sat.clear();
      state.lastError = String(e && e.message ? e.message : e);
      setStatus(state.lastError);
    }
  }

  function drawGrid() {
    const g = 36 * state.dpr;
    ctx.save();
    ctx.fillStyle = "#070811";
    ctx.fillRect(0, 0, state.w, state.h);
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = "rgba(237,240,255,0.08)";
    ctx.lineWidth = 1 * state.dpr;
    ctx.beginPath();
    const ox = (state.t * 0.008) % g;
    const oy = (state.t * 0.006) % g;
    for (let x = -g + ox; x <= state.w + g; x += g) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, state.h);
    }
    for (let y = -g + oy; y <= state.h + g; y += g) {
      ctx.moveTo(0, y);
      ctx.lineTo(state.w, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawEdges() {
    ctx.save();
    ctx.lineWidth = 1.5 * state.dpr;
    ctx.strokeStyle = "rgba(237,240,255,0.22)";
    for (const k of edges) {
      const [a, b] = k.split("|").map((s) => Number(s));
      const na = getNode(a);
      const nb = getNode(b);
      if (!na || !nb) continue;
      const aa = state.sat.has(a);
      const bb = state.sat.has(b);
      const glow = aa && bb ? 0.55 : 0.22;
      ctx.strokeStyle = `rgba(237,240,255,${glow})`;
      ctx.beginPath();
      ctx.moveTo(na.x, na.y);
      ctx.lineTo(nb.x, nb.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawNode(n) {
    const r = 14 * state.dpr;
    const sel = n.id === state.selectedId;
    const ok = state.sat.has(n.id);
    const pulse = 0.5 + 0.5 * Math.sin(state.t * 0.004 + n.id * 1.7);

    if (ok) {
      ctx.save();
      ctx.shadowColor = "rgba(120,255,170,0.55)";
      ctx.shadowBlur = (18 + pulse * 10) * state.dpr;
      ctx.strokeStyle = "rgba(120,255,170,0.95)";
      ctx.lineWidth = 2.2 * state.dpr;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r + 3.5 * state.dpr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = "rgba(10,11,24,0.95)";
    ctx.strokeStyle = sel ? "rgba(170,190,255,0.95)" : "rgba(237,240,255,0.22)";
    ctx.lineWidth = (sel ? 2.4 : 1.6) * state.dpr;
    ctx.beginPath();
    ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const ring = r + 5.2 * state.dpr;
    const seg = (Math.PI * 2) / 3;
    const baseA = -Math.PI / 2 + (pulse - 0.5) * 0.2;
    const preds = [
      ["hot", n.p.hot],
      ["cold", n.p.cold],
      ["loud", n.p.loud],
    ];
    let idx = 0;
    for (const [k, on] of preds) {
      if (!on) {
        idx++;
        continue;
      }
      ctx.save();
      ctx.strokeStyle = predColors[k];
      ctx.lineWidth = 3.2 * state.dpr;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(n.x, n.y, ring, baseA + idx * seg + 0.15, baseA + (idx + 1) * seg - 0.15);
      ctx.stroke();
      ctx.restore();
      idx++;
    }

    ctx.save();
    ctx.fillStyle = "rgba(237,240,255,0.85)";
    ctx.font = `${11 * state.dpr}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(n.id), n.x, n.y + 0.5 * state.dpr);
    ctx.restore();
  }

  function draw() {
    drawGrid();
    drawEdges();
    for (const n of nodes) drawNode(n);
  }

  function tick(ts) {
    state.t = ts;
    draw();
    requestAnimationFrame(tick);
  }

  function onDown(e) {
    const p = pointerPos(e);
    state.pointer.down = true;
    state.pointer.id = e.pointerId;
    state.pointer.x = p.x;
    state.pointer.y = p.y;

    const hit = hitNode(p.x, p.y);
    if (hit != null) {
      if (e.shiftKey && state.selectedId != null && state.selectedId !== hit) {
        toggleEdge(state.selectedId, hit);
        return;
      }
      state.selectedId = hit;
      const n = getNode(hit);
      if (n) {
        state.drag.active = true;
        state.drag.nodeId = hit;
        state.drag.ox = n.x - p.x;
        state.drag.oy = n.y - p.y;
      }
      return;
    }

    addNode(p.x, p.y);
  }

  function onMove(e) {
    const p = pointerPos(e);
    state.pointer.x = p.x;
    state.pointer.y = p.y;
    if (!state.pointer.down) return;
    if (!state.drag.active || state.drag.nodeId == null) return;
    const n = getNode(state.drag.nodeId);
    if (!n) return;
    n.x = clamp(p.x + state.drag.ox, 18 * state.dpr, state.w - 18 * state.dpr);
    n.y = clamp(p.y + state.drag.oy, 18 * state.dpr, state.h - 18 * state.dpr);
  }

  function onUp() {
    state.pointer.down = false;
    state.pointer.id = null;
    state.drag.active = false;
    state.drag.nodeId = null;
  }

  function cycleExample() {
    state.exampleIdx = (state.exampleIdx + 1) % examples.length;
    el.formula.value = examples[state.exampleIdx];
    check();
  }

  function initWorld() {
    clearAll();
    const rect = canvas.getBoundingClientRect();
    const w = rect.width * state.dpr;
    const h = rect.height * state.dpr;
    addNode(w * 0.36, h * 0.38);
    addNode(w * 0.62, h * 0.44);
    addNode(w * 0.48, h * 0.62);
    toggleEdge(1, 2);
    toggleEdge(2, 3);
    const n2 = getNode(2);
    if (n2) n2.p.hot = true;
    state.selectedId = 1;
    check();
  }

  function init() {
    resize();
    window.addEventListener("resize", () => {
      resize();
    });

    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      onDown(e);
    });
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);

    el.reset.addEventListener("click", initWorld);
    el.random.addEventListener("click", randomWorld);
    el.delNode.addEventListener("click", () => deleteNode(state.selectedId));
    el.clearEdges.addEventListener("click", clearEdges);
    el.clearAll.addEventListener("click", clearAll);
    el.check.addEventListener("click", check);
    el.examples.addEventListener("click", cycleExample);
    el.formula.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        check();
      }
    });

    for (const b of el.preds) {
      b.addEventListener("click", () => {
        const p = String(b.getAttribute("data-pred") || "").toLowerCase();
        if (p === "hot" || p === "cold" || p === "loud") togglePred(p);
      });
    }

    window.addEventListener(
      "keydown",
      (e) => {
        if (e.target && (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT")) {
          return;
        }
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          deleteNode(state.selectedId);
          return;
        }
        if (e.key === "1") togglePred("hot");
        if (e.key === "2") togglePred("cold");
        if (e.key === "3") togglePred("loud");
      },
      { passive: false },
    );

    initWorld();
    requestAnimationFrame(tick);
  }

  init();
})();
