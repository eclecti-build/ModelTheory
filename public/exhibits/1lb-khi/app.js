(() => {
  const canvas = document.getElementById("worldCanvas");
  const statusEl = document.getElementById("status");
  const formulaEl = document.getElementById("formula");
  const formulaOutEl = document.getElementById("formulaOut");
  const worldNameEl = document.getElementById("worldName");
  const checksEl = document.getElementById("checks");
  const resetBtn = document.getElementById("resetBtn");

  const atoms = ["p", "q", "r"];

  /** @type {{x:number,y:number}[]} */
  let worlds = [];
  /** @type {Record<number, Record<string, boolean>>} */
  let valuation = {};
  /** @type {Set<string>} */
  let edges = new Set(); // key: "i>j"
  let selected = 0;

  let dpr = 1;
  let w = 0;
  let h = 0;

  let dragging = null; // {idx, dx, dy}
  let shiftFrom = null;

  function keyEdge(i, j) {
    return `${i}>${j}`;
  }

  function setStatus(msg) {
    statusEl.textContent = msg || "";
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function resize() {
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    draw();
  }

  function initModel() {
    worlds = [
      { x: 0.28, y: 0.45 },
      { x: 0.55, y: 0.28 },
      { x: 0.72, y: 0.62 },
    ];
    valuation = {
      0: { p: true, q: false, r: false },
      1: { p: false, q: true, r: false },
      2: { p: false, q: false, r: true },
    };
    edges = new Set([keyEdge(0, 1), keyEdge(0, 2), keyEdge(1, 2)]);
    selected = 0;
    dragging = null;
    shiftFrom = null;
    refreshSidePanel();
    evaluateAndRender();
  }

  function worldToPx(pos) {
    return { x: pos.x * w, y: pos.y * h };
  }

  function pxToWorld(x, y) {
    return { x: x / w, y: y / h };
  }

  function dist2(ax, ay, bx, by) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
  }

  function hitTest(x, y) {
    const r = 18;
    const rr = r * r;
    for (let i = worlds.length - 1; i >= 0; i--) {
      const p = worldToPx(worlds[i]);
      if (dist2(x, y, p.x, p.y) <= rr) return i;
    }
    return -1;
  }

  function drawArrow(ctx, x1, y1, x2, y2, color, alpha) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 8) return;

    const ux = dx / len;
    const uy = dy / len;
    const pad = 22;
    const sx = x1 + ux * pad;
    const sy = y1 + uy * pad;
    const ex = x2 - ux * pad;
    const ey = y2 - uy * pad;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const head = 10;
    const leftx = ex - ux * head - uy * (head * 0.55);
    const lefty = ey - uy * head + ux * (head * 0.55);
    const rightx = ex - ux * head + uy * (head * 0.55);
    const righty = ey - uy * head - ux * (head * 0.55);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(leftx, lefty);
    ctx.lineTo(rightx, righty);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function draw() {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const results = latestEval?.perWorld ?? null;

    // Edges
    for (const e of edges) {
      const [aStr, bStr] = e.split(">");
      const a = Number(aStr);
      const b = Number(bStr);
      const pa = worldToPx(worlds[a]);
      const pb = worldToPx(worlds[b]);

      const base = "rgba(122,169,255,0.65)";
      drawArrow(ctx, pa.x, pa.y, pb.x, pb.y, base, 0.65);
    }

    // Nodes
    for (let i = 0; i < worlds.length; i++) {
      const p = worldToPx(worlds[i]);
      const isSel = i === selected;
      const t = results ? !!results[i] : false;

      const fill = t ? "rgba(75,228,138,0.20)" : "rgba(255,75,110,0.20)";
      const ring = isSel ? "rgba(122,169,255,0.90)" : "rgba(255,255,255,0.18)";
      const ring2 = t ? "rgba(75,228,138,0.75)" : "rgba(255,75,110,0.75)";

      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();

      ctx.lineWidth = isSel ? 2.4 : 1.4;
      ctx.strokeStyle = ring;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(p.x, p.y, 18.5, 0, Math.PI * 2);
      ctx.lineWidth = 1;
      ctx.strokeStyle = ring2;
      ctx.globalAlpha = 0.35;
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(255,255,255,0.88)";
      ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`W${i}`, p.x, p.y);
      ctx.restore();
    }

    // Shift link helper
    if (shiftFrom !== null) {
      const p = worldToPx(worlds[shiftFrom]);
      ctx.save();
      ctx.setLineDash([4, 6]);
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function tokenise(input) {
    const s = input.trim();
    /** @type {{type:string, value?:string}[]} */
    const toks = [];
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }
      if (ch === "(" || ch === ")") {
        toks.push({ type: ch });
        i++;
        continue;
      }
      if (ch === "!") {
        toks.push({ type: "NOT" });
        i++;
        continue;
      }
      if (ch === "&") {
        toks.push({ type: "AND" });
        i++;
        continue;
      }
      if (ch === "|") {
        toks.push({ type: "OR" });
        i++;
        continue;
      }
      if (s.slice(i, i + 2) === "[]") {
        toks.push({ type: "BOX" });
        i += 2;
        continue;
      }
      if (s.slice(i, i + 2) === "<>") {
        toks.push({ type: "DIA" });
        i += 2;
        continue;
      }
      if (s.slice(i, i + 3) === "<->") {
        toks.push({ type: "IFF" });
        i += 3;
        continue;
      }
      if (s.slice(i, i + 2) === "->") {
        toks.push({ type: "IMP" });
        i += 2;
        continue;
      }
      if (/[pqr]/.test(ch)) {
        toks.push({ type: "ATOM", value: ch });
        i++;
        continue;
      }
      throw new Error(`Unexpected character "${ch}" at ${i + 1}`);
    }
    toks.push({ type: "EOF" });
    return toks;
  }

  function parseFormula(input) {
    const toks = tokenise(input);
    let k = 0;
    const peek = () => toks[k];
    const eat = (t) => {
      if (peek().type !== t) throw new Error(`Expected ${t} but found ${peek().type}`);
      k++;
    };

    // precedence: NOT/BOX/DIA > AND > OR > IMP > IFF
    const parseIff = () => {
      let left = parseImp();
      while (peek().type === "IFF") {
        eat("IFF");
        const right = parseImp();
        left = { type: "IFF", left, right };
      }
      return left;
    };

    const parseImp = () => {
      let left = parseOr();
      while (peek().type === "IMP") {
        eat("IMP");
        const right = parseOr();
        left = { type: "IMP", left, right };
      }
      return left;
    };

    const parseOr = () => {
      let left = parseAnd();
      while (peek().type === "OR") {
        eat("OR");
        const right = parseAnd();
        left = { type: "OR", left, right };
      }
      return left;
    };

    const parseAnd = () => {
      let left = parseUnary();
      while (peek().type === "AND") {
        eat("AND");
        const right = parseUnary();
        left = { type: "AND", left, right };
      }
      return left;
    };

    const parseUnary = () => {
      if (peek().type === "NOT") {
        eat("NOT");
        return { type: "NOT", inner: parseUnary() };
      }
      if (peek().type === "BOX") {
        eat("BOX");
        return { type: "BOX", inner: parseUnary() };
      }
      if (peek().type === "DIA") {
        eat("DIA");
        return { type: "DIA", inner: parseUnary() };
      }
      return parseAtom();
    };

    const parseAtom = () => {
      if (peek().type === "(") {
        eat("(");
        const inner = parseIff();
        eat(")");
        return inner;
      }
      if (peek().type === "ATOM") {
        const v = peek().value;
        eat("ATOM");
        return { type: "ATOM", name: v };
      }
      throw new Error(`Expected an atom or "(" but found ${peek().type}`);
    };

    const ast = parseIff();
    if (peek().type !== "EOF") throw new Error(`Unexpected token ${peek().type}`);
    return ast;
  }

  function successors(i) {
    const out = [];
    for (const e of edges) {
      const [aStr, bStr] = e.split(">");
      if (Number(aStr) === i) out.push(Number(bStr));
    }
    return out;
  }

  function evalAt(ast, i, memo) {
    const key = `${i}:${ast._id}`;
    if (memo.has(key)) return memo.get(key);
    let val = false;
    switch (ast.type) {
      case "ATOM":
        val = !!(valuation[i] && valuation[i][ast.name]);
        break;
      case "NOT":
        val = !evalAt(ast.inner, i, memo);
        break;
      case "AND":
        val = evalAt(ast.left, i, memo) && evalAt(ast.right, i, memo);
        break;
      case "OR":
        val = evalAt(ast.left, i, memo) || evalAt(ast.right, i, memo);
        break;
      case "IMP":
        val = !evalAt(ast.left, i, memo) || evalAt(ast.right, i, memo);
        break;
      case "IFF": {
        const a = evalAt(ast.left, i, memo);
        const b = evalAt(ast.right, i, memo);
        val = a === b;
        break;
      }
      case "BOX": {
        const succ = successors(i);
        val = succ.every((j) => evalAt(ast.inner, j, memo));
        break;
      }
      case "DIA": {
        const succ = successors(i);
        val = succ.some((j) => evalAt(ast.inner, j, memo));
        break;
      }
      default:
        val = false;
    }
    memo.set(key, val);
    return val;
  }

  function annotateIds(ast) {
    let id = 0;
    const walk = (node) => {
      node._id = id++;
      if (node.inner) walk(node.inner);
      if (node.left) walk(node.left);
      if (node.right) walk(node.right);
    };
    walk(ast);
  }

  function pretty(ast) {
    switch (ast.type) {
      case "ATOM":
        return ast.name;
      case "NOT":
        return `!${prettyWrapped(ast.inner)}`;
      case "BOX":
        return `[] ${prettyWrapped(ast.inner)}`;
      case "DIA":
        return `<> ${prettyWrapped(ast.inner)}`;
      case "AND":
        return `(${pretty(ast.left)} & ${pretty(ast.right)})`;
      case "OR":
        return `(${pretty(ast.left)} | ${pretty(ast.right)})`;
      case "IMP":
        return `(${pretty(ast.left)} -> ${pretty(ast.right)})`;
      case "IFF":
        return `(${pretty(ast.left)} <-> ${pretty(ast.right)})`;
      default:
        return "?";
    }
  }

  function prettyWrapped(ast) {
    if (ast.type === "ATOM" || ast.type === "BOX" || ast.type === "DIA" || ast.type === "NOT") return pretty(ast);
    return `(${pretty(ast)})`;
  }

  let latestEval = null; // { ast, perWorld, selectedValue }

  function evaluateAndRender() {
    const raw = formulaEl.value;
    try {
      const ast = parseFormula(raw);
      annotateIds(ast);
      const memo = new Map();
      const perWorld = worlds.map((_, i) => evalAt(ast, i, memo));
      latestEval = { ast, perWorld, selectedValue: perWorld[selected] };

      const truthSet = perWorld
        .map((v, i) => (v ? `W${i}` : null))
        .filter(Boolean)
        .join(", ");
      formulaOutEl.textContent = `Parsed: ${pretty(ast)}\nTrue at: ${truthSet || "(none)"}`;
      setStatus(`At W${selected}: ${perWorld[selected] ? "true" : "false"}`);
    } catch (e) {
      latestEval = null;
      formulaOutEl.textContent = String(e && e.message ? e.message : e);
      setStatus("Formula error");
    }
    draw();
  }

  function refreshSidePanel() {
    worldNameEl.textContent = `W${selected}`;
    checksEl.innerHTML = "";
    if (!valuation[selected]) valuation[selected] = { p: false, q: false, r: false };

    for (const a of atoms) {
      const id = `check-${a}`;
      const wrap = document.createElement("label");
      wrap.className = "check";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.id = id;
      input.checked = !!valuation[selected][a];
      input.addEventListener("change", () => {
        valuation[selected][a] = input.checked;
        evaluateAndRender();
      });
      const span = document.createElement("span");
      span.textContent = a;
      wrap.appendChild(input);
      wrap.appendChild(span);
      checksEl.appendChild(wrap);
    }
  }

  function addWorldAt(x, y) {
    const p = pxToWorld(x, y);
    const idx = worlds.length;
    worlds.push({ x: clamp(p.x, 0.06, 0.94), y: clamp(p.y, 0.08, 0.92) });
    valuation[idx] = { p: false, q: false, r: false };
    selected = idx;
    refreshSidePanel();
    evaluateAndRender();
    setStatus(`Added W${idx}`);
  }

  function toggleEdge(a, b) {
    const k = keyEdge(a, b);
    if (edges.has(k)) edges.delete(k);
    else edges.add(k);
    evaluateAndRender();
  }

  function canvasPoint(ev) {
    const rect = canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  canvas.addEventListener("mousedown", (ev) => {
    const { x, y } = canvasPoint(ev);
    const idx = hitTest(x, y);
    if (idx < 0) return;
    selected = idx;
    refreshSidePanel();
    evaluateAndRender();

    const p = worldToPx(worlds[idx]);
    dragging = { idx, dx: x - p.x, dy: y - p.y };
  });

  window.addEventListener("mousemove", (ev) => {
    if (!dragging) return;
    const { x, y } = canvasPoint(ev);
    const nx = clamp((x - dragging.dx) / w, 0.06, 0.94);
    const ny = clamp((y - dragging.dy) / h, 0.08, 0.92);
    worlds[dragging.idx] = { x: nx, y: ny };
    draw();
  });

  window.addEventListener("mouseup", () => {
    dragging = null;
  });

  canvas.addEventListener("click", (ev) => {
    const { x, y } = canvasPoint(ev);
    const idx = hitTest(x, y);
    if (idx < 0) {
      if (shiftFrom !== null) {
        shiftFrom = null;
        draw();
      }
      return;
    }

    if (!ev.shiftKey) {
      shiftFrom = null;
      return;
    }

    if (shiftFrom === null) {
      shiftFrom = idx;
      setStatus("Pick a second world to toggle an arrow");
      draw();
      return;
    }

    if (shiftFrom === idx) {
      shiftFrom = null;
      draw();
      return;
    }

    toggleEdge(shiftFrom, idx);
    setStatus(`Toggled W${shiftFrom} -> W${idx}`);
    shiftFrom = null;
    draw();
  });

  canvas.addEventListener("dblclick", (ev) => {
    const { x, y } = canvasPoint(ev);
    const idx = hitTest(x, y);
    if (idx >= 0) return;
    addWorldAt(x, y);
  });

  formulaEl.addEventListener("input", () => evaluateAndRender());

  resetBtn.addEventListener("click", () => {
    initModel();
    setStatus("Reset");
  });

  window.addEventListener("resize", resize);

  initModel();
  resize();
})();

