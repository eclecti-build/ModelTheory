(() => {
  const N = 12;
  const atoms = ["p", "q", "r"];
  const atomBit = { p: 1 << 0, q: 1 << 1, r: 1 << 2 };

  const elModel = document.getElementById("model");
  const elGrid = document.getElementById("grid");
  const elEdges = document.getElementById("edges");
  const ctx = elEdges.getContext("2d");

  const elFormula = document.getElementById("formula");
  const elStatus = document.getElementById("status");
  const elRelRing = document.getElementById("relRing");
  const elRelRandom = document.getElementById("relRandom");
  const elRelClear = document.getElementById("relClear");
  const elValRandom = document.getElementById("valRandom");

  let from = null;
  let val = new Uint8Array(N);
  let rel = new Uint8Array(N * N);

  const worlds = [];
  const labels = (() => {
    const rows = ["A", "B", "C", "D"];
    const cols = ["1", "2", "3"];
    const out = [];
    for (let i = 0; i < N; i++) out.push(`${rows[(i / 3) | 0]}${cols[i % 3]}`);
    return out;
  })();

  function ix(a, b) {
    return a * N + b;
  }

  function setEdge(a, b, on) {
    if (a === b) return;
    rel[ix(a, b)] = on ? 1 : 0;
  }

  function toggleEdge(a, b) {
    if (a === b) return;
    rel[ix(a, b)] = rel[ix(a, b)] ? 0 : 1;
  }

  function countEdges() {
    let c = 0;
    for (let i = 0; i < rel.length; i++) c += rel[i];
    return c;
  }

  function successors(w) {
    const out = [];
    const base = w * N;
    for (let v = 0; v < N; v++) if (rel[base + v]) out.push(v);
    return out;
  }

  function shuffleTruth() {
    for (let i = 0; i < N; i++) val[i] = (Math.random() * 8) | 0;
  }

  function clearEdges() {
    rel.fill(0);
  }

  function ringEdges() {
    rel.fill(0);
    for (let i = 0; i < N; i++) setEdge(i, (i + 1) % N, true);
  }

  function randomEdges() {
    rel.fill(0);
    for (let a = 0; a < N; a++) {
      for (let b = 0; b < N; b++) {
        if (a === b) continue;
        if (Math.random() < 0.14) setEdge(a, b, true);
      }
    }
  }

  function makeWorld(i) {
    const w = document.createElement("div");
    w.className = "world";
    w.tabIndex = 0;
    w.setAttribute("role", "button");
    w.setAttribute("data-i", String(i));

    const head = document.createElement("div");
    head.className = "whead";

    const name = document.createElement("div");
    name.className = "wname";
    name.textContent = labels[i];

    const meta = document.createElement("div");
    meta.className = "wmeta";
    meta.textContent = "click to link";

    head.append(name, meta);

    const atomRow = document.createElement("div");
    atomRow.className = "atoms";

    for (const a of atoms) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "atom";
      b.textContent = a;
      b.setAttribute("data-atom", a);
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        const bit = atomBit[a];
        val[i] = val[i] ^ bit;
        renderAll();
      });
      atomRow.appendChild(b);
    }

    w.addEventListener("click", (e) => {
      if (e.target && e.target.closest && e.target.closest(".atom")) return;
      if (from === null) {
        from = i;
      } else {
        toggleEdge(from, i);
        from = null;
      }
      renderAll();
    });

    w.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        w.click();
      }
      if (e.key === "Escape") {
        from = null;
        renderAll();
      }
    });

    w.append(head, atomRow);
    elGrid.appendChild(w);
    return w;
  }

  function resizeCanvas() {
    const r = elModel.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    elEdges.width = Math.max(1, Math.floor(r.width * dpr));
    elEdges.height = Math.max(1, Math.floor(r.height * dpr));
    drawEdges();
  }

  function centers() {
    const m = elModel.getBoundingClientRect();
    const dpr = elEdges.width / Math.max(1, m.width);
    const out = [];
    for (let i = 0; i < N; i++) {
      const r = worlds[i].getBoundingClientRect();
      const cx = (r.left - m.left + r.width / 2) * dpr;
      const cy = (r.top - m.top + r.height / 2) * dpr;
      const rad = (Math.min(r.width, r.height) * 0.42) * dpr;
      out.push({ x: cx, y: cy, r: rad });
    }
    return out;
  }

  function drawArrow(x1, y1, x2, y2, color, width) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;

    const head = Math.max(7, Math.min(12, width * 3));
    const hx = x2 - ux * head;
    const hy = y2 - uy * head;

    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(hx, hy);
    ctx.stroke();

    const angle = Math.PI / 7;
    const rx1 = Math.cos(angle) * ux - Math.sin(angle) * uy;
    const ry1 = Math.sin(angle) * ux + Math.cos(angle) * uy;
    const rx2 = Math.cos(-angle) * ux - Math.sin(-angle) * uy;
    const ry2 = Math.sin(-angle) * ux + Math.cos(-angle) * uy;

    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - rx1 * head, y2 - ry1 * head);
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - rx2 * head, y2 - ry2 * head);
    ctx.stroke();
  }

  function drawEdges() {
    ctx.clearRect(0, 0, elEdges.width, elEdges.height);
    const cs = centers();

    for (let a = 0; a < N; a++) {
      for (let b = 0; b < N; b++) {
        if (!rel[ix(a, b)]) continue;

        const A = cs[a];
        const B = cs[b];
        const dx = B.x - A.x;
        const dy = B.y - A.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;

        const pad = Math.max(10, Math.min(A.r, B.r));
        const x1 = A.x + ux * pad;
        const y1 = A.y + uy * pad;
        const x2 = B.x - ux * pad;
        const y2 = B.y - uy * pad;

        const nearFrom = from !== null && a === from;
        const color = nearFrom ? "rgba(163,231,255,0.62)" : "rgba(255,255,255,0.24)";
        const width = nearFrom ? 2.2 : 1.6;

        drawArrow(x1, y1, x2, y2, color, width);
      }
    }
  }

  function tokenize(s) {
    const t = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) {
        i++;
        continue;
      }
      const two = s.slice(i, i + 2);
      if (two === "[]" || two === "<>") {
        t.push({ k: two, pos: i });
        i += 2;
        continue;
      }
      const three = s.slice(i, i + 2);
      if (s.slice(i, i + 2) === "->") {
        t.push({ k: "->", pos: i });
        i += 2;
        continue;
      }
      if (c === "!" || c === "&" || c === "|" || c === "(" || c === ")") {
        t.push({ k: c, pos: i });
        i++;
        continue;
      }
      if (/[pqrTF]/.test(c)) {
        t.push({ k: "id", v: c, pos: i });
        i++;
        continue;
      }
      throw new Error(`Unexpected "${c}" at ${i + 1}`);
    }
    t.push({ k: "eof", pos: s.length });
    return t;
  }

  let nodeId = 1;
  function node(k, obj) {
    return { k, id: nodeId++, ...obj };
  }

  function parse(s) {
    nodeId = 1;
    const tokens = tokenize(s);
    let p = 0;
    function cur() {
      return tokens[p];
    }
    function eat(k) {
      const c = cur();
      if (c.k !== k) throw new Error(`Expected ${k} at ${c.pos + 1}`);
      p++;
      return c;
    }

    function parseImp() {
      let left = parseOr();
      if (cur().k === "->") {
        eat("->");
        const right = parseImp();
        return node("imp", { left, right });
      }
      return left;
    }

    function parseOr() {
      let left = parseAnd();
      while (cur().k === "|") {
        eat("|");
        const right = parseAnd();
        left = node("or", { left, right });
      }
      return left;
    }

    function parseAnd() {
      let left = parseUnary();
      while (cur().k === "&") {
        eat("&");
        const right = parseUnary();
        left = node("and", { left, right });
      }
      return left;
    }

    function parseUnary() {
      const c = cur();
      if (c.k === "!") {
        eat("!");
        return node("not", { inner: parseUnary() });
      }
      if (c.k === "[]") {
        eat("[]");
        return node("box", { inner: parseUnary() });
      }
      if (c.k === "<>") {
        eat("<>");
        return node("dia", { inner: parseUnary() });
      }
      return parseAtom();
    }

    function parseAtom() {
      const c = cur();
      if (c.k === "(") {
        eat("(");
        const inner = parseImp();
        eat(")");
        return inner;
      }
      if (c.k === "id") {
        eat("id");
        if (c.v === "T") return node("const", { v: true });
        if (c.v === "F") return node("const", { v: false });
        return node("atom", { name: c.v });
      }
      throw new Error(`Expected an atom at ${c.pos + 1}`);
    }

    const ast = parseImp();
    if (cur().k !== "eof") throw new Error(`Unexpected token at ${cur().pos + 1}`);
    return ast;
  }

  function evalAst(ast, w, memo) {
    const key = ast.id * 100 + w;
    if (memo.has(key)) return memo.get(key);
    let out = false;
    switch (ast.k) {
      case "const":
        out = ast.v;
        break;
      case "atom":
        out = (val[w] & atomBit[ast.name]) !== 0;
        break;
      case "not":
        out = !evalAst(ast.inner, w, memo);
        break;
      case "and":
        out = evalAst(ast.left, w, memo) && evalAst(ast.right, w, memo);
        break;
      case "or":
        out = evalAst(ast.left, w, memo) || evalAst(ast.right, w, memo);
        break;
      case "imp":
        out = !evalAst(ast.left, w, memo) || evalAst(ast.right, w, memo);
        break;
      case "box": {
        const succ = successors(w);
        if (succ.length === 0) out = true;
        else out = succ.every((v) => evalAst(ast.inner, v, memo));
        break;
      }
      case "dia": {
        const succ = successors(w);
        out = succ.some((v) => evalAst(ast.inner, v, memo));
        break;
      }
      default:
        out = false;
    }
    memo.set(key, out);
    return out;
  }

  function renderWorld(i, sat, ok) {
    const w = worlds[i];
    w.classList.toggle("from", from === i);
    w.classList.toggle("sat", ok && sat);
    w.classList.toggle("unsat", ok && !sat);
    for (const b of w.querySelectorAll(".atom")) {
      const a = b.getAttribute("data-atom");
      b.classList.toggle("on", (val[i] & atomBit[a]) !== 0);
      b.setAttribute("aria-pressed", (val[i] & atomBit[a]) ? "true" : "false");
    }
  }

  function renderAll() {
    const formulaText = elFormula.value;
    let ast = null;
    let ok = true;
    let msg = "";

    try {
      ast = parse(formulaText);
    } catch (e) {
      ok = false;
      msg = String(e && e.message ? e.message : e);
    }

    let holds = 0;
    if (ok) {
      const memo = new Map();
      for (let i = 0; i < N; i++) {
        const sat = evalAst(ast, i, memo);
        if (sat) holds++;
        renderWorld(i, sat, true);
      }
      msg = `Holds in ${holds}/${N} worlds. ${countEdges()} edges. ${from === null ? "Click a world to start linking." : "Pick a target world."}`;
    } else {
      for (let i = 0; i < N; i++) renderWorld(i, false, false);
      msg = `Parse error: ${msg}`;
    }

    elStatus.textContent = msg;
    drawEdges();
  }

  function wirePresets() {
    for (const b of document.querySelectorAll("[data-preset]")) {
      b.addEventListener("click", () => {
        elFormula.value = b.getAttribute("data-preset") || "";
        from = null;
        renderAll();
      });
    }
  }

  function init() {
    for (let i = 0; i < N; i++) worlds.push(makeWorld(i));
    shuffleTruth();
    ringEdges();
    wirePresets();

    elFormula.addEventListener("input", () => {
      from = null;
      renderAll();
    });

    elRelRing.addEventListener("click", () => {
      from = null;
      ringEdges();
      renderAll();
    });
    elRelRandom.addEventListener("click", () => {
      from = null;
      randomEdges();
      renderAll();
    });
    elRelClear.addEventListener("click", () => {
      from = null;
      clearEdges();
      renderAll();
    });
    elValRandom.addEventListener("click", () => {
      from = null;
      shuffleTruth();
      renderAll();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        from = null;
        renderAll();
      }
    });

    const ro = new ResizeObserver(() => resizeCanvas());
    ro.observe(elModel);
    ro.observe(document.body);
    resizeCanvas();
    renderAll();
  }

  init();
})();

