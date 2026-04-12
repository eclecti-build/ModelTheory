/* Finite Worlds: small structure editor + FO sentence checker (finite domain). */

const $ = (id) => document.getElementById(id);

const canvas = $("world");
const statusEl = $("status");
const sizeSlider = $("size");
const sizeVal = $("sizeVal");
const presetSel = $("preset");
const formulaEl = $("formula");
const checkBtn = $("check");
const formatBtn = $("format");
const explainEl = $("explain");
const badgeEl = $("truthBadge");
const runtimeEl = $("runtime");
const clearBtn = $("clear");
const randomizeBtn = $("randomize");
const clearEdgesBtn = $("clearEdges");
const clearMarksBtn = $("clearMarks");
const setEdgeSourceBtn = $("setEdgeSource");
const clearEdgeSourceBtn = $("clearEdgeSource");

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function nowMs() {
  return performance.now();
}

function letters(i) {
  const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  if (i < alpha.length) return alpha[i];
  return alpha[i % alpha.length] + String(Math.floor(i / alpha.length));
}

function fmtMs(ms) {
  if (ms < 1) return "<1 ms";
  if (ms < 1000) return `${ms.toFixed(1)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

function setBadge(kind, text) {
  badgeEl.className = "badge " + kind;
  badgeEl.textContent = text;
}

function setStatus(text) {
  statusEl.textContent = text;
}

function escapeText(s) {
  return String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
}

// --------------------------
// World model + editor
// --------------------------

const world = {
  n: 6,
  nodes: [],
  P: [],
  Q: [],
  R: [],
};

let selected = -1;
let dragging = { on: false, idx: -1, ox: 0, oy: 0, startX: 0, startY: 0, moved: false, lastEnd: 0 };
let edgeSource = -1;

function allocWorld(n) {
  world.n = n;
  world.nodes = Array.from({ length: n }, () => ({ x: 0, y: 0 }));
  world.P = Array.from({ length: n }, () => false);
  world.Q = Array.from({ length: n }, () => false);
  world.R = Array.from({ length: n }, () => Array.from({ length: n }, () => false));

  const { w, h } = getCanvasSize();
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.32;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2 - Math.PI / 2;
    world.nodes[i].x = cx + Math.cos(t) * r;
    world.nodes[i].y = cy + Math.sin(t) * r;
  }
  selected = -1;
  edgeSource = -1;
  setStatus("Ready.");
}

function clearWorld() {
  for (let i = 0; i < world.n; i++) {
    world.P[i] = false;
    world.Q[i] = false;
    for (let j = 0; j < world.n; j++) world.R[i][j] = false;
  }
  edgeSource = -1;
  selected = -1;
  setStatus("Cleared.");
}

function clearEdges() {
  for (let i = 0; i < world.n; i++) {
    for (let j = 0; j < world.n; j++) world.R[i][j] = false;
  }
  edgeSource = -1;
  setStatus("Edges cleared.");
}

function clearMarks() {
  for (let i = 0; i < world.n; i++) {
    world.P[i] = false;
    world.Q[i] = false;
  }
  setStatus("P and Q cleared.");
}

function randomizeWorld() {
  // Moderate density so the picture stays readable.
  for (let i = 0; i < world.n; i++) {
    world.P[i] = Math.random() < 0.4;
    world.Q[i] = Math.random() < 0.35;
    for (let j = 0; j < world.n; j++) {
      world.R[i][j] = Math.random() < 0.22;
    }
  }
  edgeSource = -1;
  setStatus("Randomized.");
}

function toggleEdge(i, j) {
  if (i < 0 || j < 0) return;
  world.R[i][j] = !world.R[i][j];
}

function getCanvasSize() {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(200, Math.floor(rect.width));
  const h = Math.max(240, Math.floor(rect.height));
  return { w, h };
}

function resizeCanvas() {
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const { w, h } = getCanvasSize();
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function hitTest(x, y) {
  const r = nodeRadius();
  for (let i = world.n - 1; i >= 0; i--) {
    const dx = x - world.nodes[i].x;
    const dy = y - world.nodes[i].y;
    if (dx * dx + dy * dy <= r * r) return i;
  }
  return -1;
}

function nodeRadius() {
  const { w, h } = getCanvasSize();
  const base = Math.min(w, h);
  return clamp(base * 0.045, 16, 26);
}

function draw() {
  const ctx = canvas.getContext("2d");
  const { w, h } = getCanvasSize();
  ctx.clearRect(0, 0, w, h);

  // Background glow grid
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = "rgba(120,150,255,.08)";
  const step = 44;
  for (let x = 0; x <= w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
    ctx.stroke();
  }
  ctx.restore();

  // Edges
  const r = nodeRadius();
  for (let i = 0; i < world.n; i++) {
    for (let j = 0; j < world.n; j++) {
      if (!world.R[i][j]) continue;
      drawArrow(ctx, world.nodes[i], world.nodes[j], r, i === edgeSource ? 0.95 : 0.65);
    }
  }

  // Nodes
  for (let i = 0; i < world.n; i++) {
    drawNode(ctx, i, r);
  }

  // Edge source highlight
  if (edgeSource >= 0) {
    const p = world.nodes[edgeSource];
    ctx.save();
    ctx.strokeStyle = "rgba(255,204,0,.9)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawArrow(ctx, a, b, r, alpha) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  const startX = a.x + ux * (r + 2);
  const startY = a.y + uy * (r + 2);
  const endX = b.x - ux * (r + 7);
  const endY = b.y - uy * (r + 7);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = "rgba(255, 204, 0, .75)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.lineTo(endX, endY);
  ctx.stroke();

  // Arrow head
  const head = 8;
  const leftX = endX - ux * head - uy * (head * 0.7);
  const leftY = endY - uy * head + ux * (head * 0.7);
  const rightX = endX - ux * head + uy * (head * 0.7);
  const rightY = endY - uy * head - ux * (head * 0.7);
  ctx.fillStyle = "rgba(255, 204, 0, .85)";
  ctx.beginPath();
  ctx.moveTo(endX, endY);
  ctx.lineTo(leftX, leftY);
  ctx.lineTo(rightX, rightY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawNode(ctx, i, r) {
  const p = world.nodes[i];
  const isSel = i === selected;
  const hasP = world.P[i];
  const hasQ = world.Q[i];

  const glow = isSel ? 0.75 : 0.35;

  ctx.save();
  ctx.shadowColor = "rgba(124,92,255,.45)";
  ctx.shadowBlur = (hasP ? 22 : 8) * glow;
  if (hasQ) {
    ctx.shadowColor = "rgba(34,193,195,.42)";
    ctx.shadowBlur = Math.max(ctx.shadowBlur, 18 * glow);
  }

  const grad = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, r * 0.2, p.x, p.y, r);
  const baseA = hasP ? "rgba(124,92,255,.65)" : "rgba(255,255,255,.12)";
  const baseB = hasQ ? "rgba(34,193,195,.50)" : "rgba(255,255,255,.06)";
  grad.addColorStop(0, "rgba(255,255,255,.22)");
  grad.addColorStop(0.45, baseA);
  grad.addColorStop(1, baseB);

  ctx.fillStyle = grad;
  ctx.strokeStyle = isSel ? "rgba(234,240,255,.75)" : "rgba(255,255,255,.18)";
  ctx.lineWidth = isSel ? 2.3 : 1.2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Label
  ctx.shadowBlur = 0;
  ctx.fillStyle = "rgba(234,240,255,.92)";
  ctx.font = `700 ${Math.floor(r * 0.95)}px ui-monospace, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(letters(i), p.x, p.y + 0.5);

  // Marks
  const marks = [];
  if (hasP) marks.push("P");
  if (hasQ) marks.push("Q");
  if (marks.length) {
    ctx.font = `650 ${Math.floor(r * 0.55)}px ui-monospace, monospace`;
    ctx.fillStyle = "rgba(234,240,255,.85)";
    ctx.fillText(marks.join(""), p.x, p.y + r * 1.12);
  }
  ctx.restore();
}

function canvasPos(ev) {
  const rect = canvas.getBoundingClientRect();
  return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
}

canvas.addEventListener("contextmenu", (ev) => {
  ev.preventDefault();
});

canvas.addEventListener("pointerdown", (ev) => {
  const { x, y } = canvasPos(ev);
  const idx = hitTest(x, y);
  if (idx < 0) return;

  canvas.setPointerCapture(ev.pointerId);
  dragging.on = true;
  dragging.idx = idx;
  dragging.ox = x - world.nodes[idx].x;
  dragging.oy = y - world.nodes[idx].y;
  dragging.startX = x;
  dragging.startY = y;
  dragging.moved = false;
  selected = idx;
  draw();
});

canvas.addEventListener("pointermove", (ev) => {
  if (!dragging.on) return;
  const { x, y } = canvasPos(ev);
  const idx = dragging.idx;
  if (idx < 0) return;
  const dx = x - dragging.startX;
  const dy = y - dragging.startY;
  if (!dragging.moved && (dx * dx + dy * dy) > 36) dragging.moved = true;
  world.nodes[idx].x = x - dragging.ox;
  world.nodes[idx].y = y - dragging.oy;
  draw();
});

canvas.addEventListener("pointerup", (ev) => {
  if (!dragging.on) return;
  dragging.on = false;
  if (dragging.moved) dragging.lastEnd = nowMs();
  dragging.idx = -1;
});

canvas.addEventListener("click", (ev) => {
  // Ignore click right after a drag
  if (nowMs() - dragging.lastEnd < 220) return;
  const { x, y } = canvasPos(ev);
  const idx = hitTest(x, y);
  if (idx < 0) return;

  if (ev.shiftKey) {
    if (edgeSource < 0) {
      edgeSource = idx;
      setStatus(`Edge source set to ${letters(edgeSource)}. Shift click a target to toggle R.`);
    } else {
      toggleEdge(edgeSource, idx);
      setStatus(`Toggled R(${letters(edgeSource)}, ${letters(idx)}).`);
    }
    selected = idx;
    draw();
    return;
  }

  if (ev.button === 0) {
    world.P[idx] = !world.P[idx];
    selected = idx;
    setStatus(`Toggled P(${letters(idx)}).`);
    draw();
  }
});

canvas.addEventListener("mousedown", (ev) => {
  // Right click toggles Q
  if (ev.button !== 2) return;
  const { x, y } = canvasPos(ev);
  const idx = hitTest(x, y);
  if (idx < 0) return;
  world.Q[idx] = !world.Q[idx];
  selected = idx;
  setStatus(`Toggled Q(${letters(idx)}).`);
  draw();
});

// --------------------------
// Parser
// --------------------------

function tokenize(input) {
  const s = input;
  const toks = [];
  let i = 0;

  const push = (type, value) => toks.push({ type, value });
  const isSpace = (c) => c === " " || c === "\t" || c === "\n" || c === "\r";
  const isAlpha = (c) => /[A-Za-z]/.test(c);
  const isAlnum = (c) => /[A-Za-z0-9_]/.test(c);

  while (i < s.length) {
    const c = s[i];
    if (isSpace(c)) {
      i++;
      continue;
    }

    // Multi-char operators
    if (s.startsWith("<->", i)) {
      push("op", "<->");
      i += 3;
      continue;
    }
    if (s.startsWith("->", i)) {
      push("op", "->");
      i += 2;
      continue;
    }

    // Single-char operators and punctuation
    if ("()=,.:".includes(c)) {
      push("punc", c);
      i++;
      continue;
    }
    if ("~&|".includes(c)) {
      push("op", c);
      i++;
      continue;
    }
    if (c === "¬") {
      push("op", "~");
      i++;
      continue;
    }
    if (c === "∧") {
      push("op", "&");
      i++;
      continue;
    }
    if (c === "∨") {
      push("op", "|");
      i++;
      continue;
    }
    if (c === "∀") {
      push("kw", "forall");
      i++;
      continue;
    }
    if (c === "∃") {
      push("kw", "exists");
      i++;
      continue;
    }
    if (c === "⊤") {
      push("kw", "true");
      i++;
      continue;
    }
    if (c === "⊥") {
      push("kw", "false");
      i++;
      continue;
    }

    // Words
    if (isAlpha(c)) {
      let j = i + 1;
      while (j < s.length && isAlnum(s[j])) j++;
      const w = s.slice(i, j);
      const wl = w.toLowerCase();
      if (wl === "forall" || wl === "exists" || wl === "true" || wl === "false") {
        push("kw", wl);
      } else if (wl === "and") {
        push("op", "&");
      } else if (wl === "or") {
        push("op", "|");
      } else if (wl === "not") {
        push("op", "~");
      } else {
        push("id", w);
      }
      i = j;
      continue;
    }

    throw new Error(`Unexpected character: ${JSON.stringify(c)}`);
  }

  push("eof", "");
  return toks;
}

function parseFormula(input) {
  const toks = tokenize(input);
  let pos = 0;
  const peek = () => toks[pos];
  const take = () => toks[pos++];
  const expect = (type, value) => {
    const t = take();
    if (t.type !== type || (value != null && t.value !== value)) {
      const got = t.type === "eof" ? "end of input" : `${t.type} ${JSON.stringify(t.value)}`;
      const want = value == null ? type : `${type} ${JSON.stringify(value)}`;
      throw new Error(`Expected ${want}, got ${got}.`);
    }
    return t;
  };

  const parseIff = () => {
    let left = parseImpl();
    while (peek().type === "op" && peek().value === "<->") {
      take();
      const right = parseImpl();
      left = { kind: "iff", left, right };
    }
    return left;
  };

  const parseImpl = () => {
    let left = parseOr();
    while (peek().type === "op" && peek().value === "->") {
      take();
      const right = parseOr();
      left = { kind: "impl", left, right };
    }
    return left;
  };

  const parseOr = () => {
    let left = parseAnd();
    while (peek().type === "op" && peek().value === "|") {
      take();
      const right = parseAnd();
      left = { kind: "or", left, right };
    }
    return left;
  };

  const parseAnd = () => {
    let left = parseNot();
    while (peek().type === "op" && peek().value === "&") {
      take();
      const right = parseNot();
      left = { kind: "and", left, right };
    }
    return left;
  };

  const parseNot = () => {
    const t = peek();
    if (t.type === "op" && t.value === "~") {
      take();
      return { kind: "not", inner: parseNot() };
    }
    if (t.type === "kw" && (t.value === "forall" || t.value === "exists")) {
      const q = take().value;
      const v = expect("id").value;
      const p = peek();
      if (p.type === "punc" && (p.value === "." || p.value === ":")) take();
      return { kind: "quant", q, v, body: parseNot() };
    }
    return parseAtom();
  };

  const parseAtom = () => {
    const t = peek();
    if (t.type === "punc" && t.value === "(") {
      take();
      const inner = parseIff();
      expect("punc", ")");
      return inner;
    }
    if (t.type === "kw" && (t.value === "true" || t.value === "false")) {
      take();
      return { kind: "const", value: t.value === "true" };
    }
    if (t.type === "id") {
      // Predicate application or variable (for equality)
      const id = take().value;
      if (peek().type === "punc" && peek().value === "(") {
        take();
        const args = [];
        if (!(peek().type === "punc" && peek().value === ")")) {
          args.push(expect("id").value);
          while (peek().type === "punc" && peek().value === ",") {
            take();
            args.push(expect("id").value);
          }
        }
        expect("punc", ")");
        return { kind: "pred", name: id, args };
      }
      if (peek().type === "punc" && peek().value === "=") {
        take();
        const right = expect("id").value;
        return { kind: "eq", left: id, right };
      }
      // Bare variable is not a formula
      throw new Error(`Unexpected bare variable ${JSON.stringify(id)}. Use predicates like P(${id}) or an equality.`);
    }
    throw new Error(`Unexpected token ${t.type} ${JSON.stringify(t.value)}.`);
  };

  const ast = parseIff();
  expect("eof");
  return ast;
}

function freeVars(ast) {
  const free = new Set();
  const go = (node, bound) => {
    switch (node.kind) {
      case "const":
        return;
      case "pred":
        for (const a of node.args) if (!bound.has(a)) free.add(a);
        return;
      case "eq":
        if (!bound.has(node.left)) free.add(node.left);
        if (!bound.has(node.right)) free.add(node.right);
        return;
      case "not":
        go(node.inner, bound);
        return;
      case "and":
      case "or":
      case "impl":
      case "iff":
        go(node.left, bound);
        go(node.right, bound);
        return;
      case "quant": {
        const b2 = new Set(bound);
        b2.add(node.v);
        go(node.body, b2);
        return;
      }
      default:
        throw new Error("Unknown AST node.");
    }
  };
  go(ast, new Set());
  return [...free].sort();
}

function formatAst(ast) {
  const par = (s) => `(${s})`;
  const fmt = (node, prec = 0) => {
    switch (node.kind) {
      case "const":
        return node.value ? "true" : "false";
      case "pred":
        return `${node.name}(${node.args.join(",")})`;
      case "eq":
        return `${node.left} = ${node.right}`;
      case "not": {
        const inner = fmt(node.inner, 5);
        return `~${inner}`;
      }
      case "quant": {
        const q = node.q === "forall" ? "forall" : "exists";
        const body = fmt(node.body, 4);
        return `${q} ${node.v}. ${body}`;
      }
      case "and": {
        const s = `${fmt(node.left, 3)} & ${fmt(node.right, 3)}`;
        return prec > 3 ? par(s) : s;
      }
      case "or": {
        const s = `${fmt(node.left, 2)} | ${fmt(node.right, 2)}`;
        return prec > 2 ? par(s) : s;
      }
      case "impl": {
        const s = `${fmt(node.left, 1)} -> ${fmt(node.right, 1)}`;
        return prec > 1 ? par(s) : s;
      }
      case "iff": {
        const s = `${fmt(node.left, 0)} <-> ${fmt(node.right, 0)}`;
        return prec > 0 ? par(s) : s;
      }
      default:
        return "<?>"; // unreachable
    }
  };
  return fmt(ast);
}

// --------------------------
// Evaluation with short trace
// --------------------------

function interpPred(name, args, env) {
  const n = name.toUpperCase();
  if (n === "P") {
    if (args.length !== 1) throw new Error("P expects one argument.");
    const x = env[args[0]];
    if (x == null) throw new Error(`Unbound variable ${args[0]}.`);
    return world.P[x];
  }
  if (n === "Q") {
    if (args.length !== 1) throw new Error("Q expects one argument.");
    const x = env[args[0]];
    if (x == null) throw new Error(`Unbound variable ${args[0]}.`);
    return world.Q[x];
  }
  if (n === "R") {
    if (args.length !== 2) throw new Error("R expects two arguments.");
    const a = env[args[0]];
    const b = env[args[1]];
    if (a == null) throw new Error(`Unbound variable ${args[0]}.`);
    if (b == null) throw new Error(`Unbound variable ${args[1]}.`);
    return !!world.R[a][b];
  }
  throw new Error(`Unknown predicate ${JSON.stringify(name)}. Use P, Q, or R.`);
}

function evalTrace(ast, env, depth = 0) {
  const indent = "  ".repeat(depth);
  switch (ast.kind) {
    case "const":
      return { value: ast.value, trace: `${indent}${ast.value ? "true" : "false"}\n` };
    case "pred": {
      const v = interpPred(ast.name, ast.args, env);
      const showArgs = ast.args.map((a) => `${a}=${letters(env[a])}`).join(", ");
      return { value: v, trace: `${indent}${ast.name}(${ast.args.join(",")})  [${showArgs}]  => ${v}\n` };
    }
    case "eq": {
      const a = env[ast.left];
      const b = env[ast.right];
      if (a == null || b == null) throw new Error("Unbound variable in equality.");
      const v = a === b;
      return {
        value: v,
        trace: `${indent}${ast.left} = ${ast.right}  [${letters(a)} = ${letters(b)}]  => ${v}\n`,
      };
    }
    case "not": {
      const inner = evalTrace(ast.inner, env, depth + 1);
      return { value: !inner.value, trace: `${indent}~\n${inner.trace}${indent}=> ${!inner.value}\n` };
    }
    case "and": {
      const L = evalTrace(ast.left, env, depth + 1);
      if (!L.value) return { value: false, trace: `${indent}&\n${L.trace}${indent}=> false (left)\n` };
      const R = evalTrace(ast.right, env, depth + 1);
      return { value: L.value && R.value, trace: `${indent}&\n${L.trace}${R.trace}${indent}=> ${L.value && R.value}\n` };
    }
    case "or": {
      const L = evalTrace(ast.left, env, depth + 1);
      if (L.value) return { value: true, trace: `${indent}|\n${L.trace}${indent}=> true (left)\n` };
      const R = evalTrace(ast.right, env, depth + 1);
      return { value: L.value || R.value, trace: `${indent}|\n${L.trace}${R.trace}${indent}=> ${L.value || R.value}\n` };
    }
    case "impl": {
      const L = evalTrace(ast.left, env, depth + 1);
      if (!L.value) return { value: true, trace: `${indent}->\n${L.trace}${indent}=> true (vacuous)\n` };
      const R = evalTrace(ast.right, env, depth + 1);
      return { value: (!L.value) || R.value, trace: `${indent}->\n${L.trace}${R.trace}${indent}=> ${R.value}\n` };
    }
    case "iff": {
      const L = evalTrace(ast.left, env, depth + 1);
      const R = evalTrace(ast.right, env, depth + 1);
      const v = L.value === R.value;
      return { value: v, trace: `${indent}<->\n${L.trace}${R.trace}${indent}=> ${v}\n` };
    }
    case "quant": {
      const q = ast.q;
      if (q === "forall") {
        for (let a = 0; a < world.n; a++) {
          env[ast.v] = a;
          const inner = evalTrace(ast.body, env, depth + 1);
          if (!inner.value) {
            return {
              value: false,
              trace: `${indent}forall ${ast.v}.\n${indent}counterexample: ${ast.v}=${letters(a)}\n${inner.trace}${indent}=> false\n`,
            };
          }
        }
        return { value: true, trace: `${indent}forall ${ast.v}.\n${indent}checked all ${world.n}\n${indent}=> true\n` };
      }
      if (q === "exists") {
        for (let a = 0; a < world.n; a++) {
          env[ast.v] = a;
          const inner = evalTrace(ast.body, env, depth + 1);
          if (inner.value) {
            return {
              value: true,
              trace: `${indent}exists ${ast.v}.\n${indent}witness: ${ast.v}=${letters(a)}\n${inner.trace}${indent}=> true\n`,
            };
          }
        }
        return { value: false, trace: `${indent}exists ${ast.v}.\n${indent}no witness in ${world.n}\n${indent}=> false\n` };
      }
      throw new Error("Unknown quantifier.");
    }
    default:
      throw new Error("Unknown AST node.");
  }
}

function checkSentence(input) {
  const start = nowMs();
  const ast = parseFormula(input);
  const fv = freeVars(ast);
  if (fv.length) throw new Error(`Free variables: ${fv.join(", ")}. This expects a closed sentence.`);
  const env = Object.create(null);
  const out = evalTrace(ast, env, 0);
  const end = nowMs();
  return { ast, value: out.value, trace: out.trace, ms: end - start };
}

// --------------------------
// Presets
// --------------------------

const PRESETS = [
  {
    name: "Total R-outgoing",
    f: "forall x. exists y. R(x,y)",
    hint: "Everyone points to someone.",
  },
  {
    name: "No self loops",
    f: "forall x. ~R(x,x)",
    hint: "Nothing points to itself.",
  },
  {
    name: "Some P and some Q",
    f: "exists x. P(x) & exists y. Q(y)",
    hint: "At least one P, and at least one Q.",
  },
  {
    name: "All P are Q",
    f: "forall x. (P(x) -> Q(x))",
    hint: "P subset of Q.",
  },
  {
    name: "R respects P",
    f: "forall x. forall y. (R(x,y) & P(x) -> P(y))",
    hint: "P flows along edges.",
  },
  {
    name: "A tiny cycle exists",
    f: "exists x. exists y. (R(x,y) & R(y,x) & ~(x = y))",
    hint: "A 2-cycle somewhere.",
  },
];

function loadPresets() {
  presetSel.innerHTML = "";
  for (const p of PRESETS) {
    const opt = document.createElement("option");
    opt.value = p.f;
    opt.textContent = p.name;
    presetSel.appendChild(opt);
  }
  presetSel.addEventListener("change", () => {
    const f = presetSel.value;
    formulaEl.value = f;
    const chosen = PRESETS.find((x) => x.f === f);
    setStatus(chosen ? chosen.hint : "Example loaded.");
  });
  formulaEl.value = PRESETS[0].f;
}

// --------------------------
// Wiring
// --------------------------

function refreshSizeUI() {
  sizeVal.textContent = String(world.n);
}

function applyCheck() {
  runtimeEl.textContent = "";
  explainEl.textContent = "";
  setBadge("neutral", "Checking...");

  try {
    const input = formulaEl.value.trim();
    if (!input) throw new Error("Type a sentence first.");
    const res = checkSentence(input);
    runtimeEl.textContent = fmtMs(res.ms);
    if (res.value) {
      setBadge("good", "True here");
      setStatus("Sentence holds in this world.");
    } else {
      setBadge("bad", "False here");
      setStatus("Sentence fails in this world.");
    }
    explainEl.textContent = res.trace;
  } catch (e) {
    setBadge("bad", "Error");
    runtimeEl.textContent = "";
    setStatus("Could not check.");
    explainEl.textContent = String(e && e.message ? e.message : e);
  }
}

function applyFormat() {
  try {
    const input = formulaEl.value.trim();
    if (!input) return;
    const ast = parseFormula(input);
    formulaEl.value = formatAst(ast);
    setStatus("Formatted.");
  } catch (e) {
    setStatus("Could not format.");
  }
}

checkBtn.addEventListener("click", applyCheck);
formatBtn.addEventListener("click", applyFormat);
formulaEl.addEventListener("keydown", (ev) => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter") {
    ev.preventDefault();
    applyCheck();
  }
});

sizeSlider.addEventListener("input", () => {
  const n = parseInt(sizeSlider.value, 10);
  sizeVal.textContent = String(n);
});

sizeSlider.addEventListener("change", () => {
  const n = parseInt(sizeSlider.value, 10);
  allocWorld(n);
  refreshSizeUI();
  draw();
});

randomizeBtn.addEventListener("click", () => {
  randomizeWorld();
  draw();
});

clearBtn.addEventListener("click", () => {
  clearWorld();
  draw();
});

clearEdgesBtn.addEventListener("click", () => {
  clearEdges();
  draw();
});

clearMarksBtn.addEventListener("click", () => {
  clearMarks();
  draw();
});

setEdgeSourceBtn.addEventListener("click", () => {
  if (selected < 0) {
    setStatus("Select a node first, then set it as edge source.");
    return;
  }
  edgeSource = selected;
  setStatus(`Edge source set to ${letters(edgeSource)}. Shift click a target to toggle R.`);
  draw();
});

clearEdgeSourceBtn.addEventListener("click", () => {
  edgeSource = -1;
  setStatus("Edge source cleared.");
  draw();
});

function animate() {
  draw();
  requestAnimationFrame(animate);
}

function init() {
  resizeCanvas();
  allocWorld(world.n);
  refreshSizeUI();
  loadPresets();
  setBadge("neutral", "Not checked");
  explainEl.textContent =
    "Pick an example, or type your own.\n\nTip: Ctrl+Enter checks.\n";
  setStatus("Left click toggles P. Right click toggles Q. Shift click toggles R.");
  requestAnimationFrame(animate);
}

window.addEventListener("resize", () => {
  resizeCanvas();
  // Keep nodes inside bounds
  const { w, h } = getCanvasSize();
  const pad = nodeRadius() + 10;
  for (const nd of world.nodes) {
    nd.x = clamp(nd.x, pad, w - pad);
    nd.y = clamp(nd.y, pad, h - pad);
  }
});

init();
