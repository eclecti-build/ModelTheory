/* Structures in a Jar
   - Finite domain A = {0..n-1}
   - Unary predicates P, Q
   - Binary relation E (directed edges)
   - Evaluate a handful of closed first-order sentences by brute force
*/

const LS_KEY = "spj-tfk:state:v1";

/** @typedef {{ x: number, y: number, tag: 0|1|2|3 }} Node */
/** @typedef {{ n: number, nodes: Node[], E: boolean[][] }} Model */

const clamp01 = (t) => Math.min(1, Math.max(0, t));

function makeEmptyMatrix(n) {
  return Array.from({ length: n }, () => Array.from({ length: n }, () => false));
}

function makeDefaultNodes(n) {
  const nodes = [];
  const cx = 0.5;
  const cy = 0.52;
  const r = 0.33;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    nodes.push({
      x: clamp01(cx + r * Math.cos(a) * (0.92 + Math.random() * 0.08)),
      y: clamp01(cy + r * Math.sin(a) * (0.92 + Math.random() * 0.08)),
      tag: 0,
    });
  }
  return nodes;
}

function defaultModel(n) {
  return { n, nodes: makeDefaultNodes(n), E: makeEmptyMatrix(n) };
}

function resizeModel(model, nextN) {
  const prevN = model.n;
  if (nextN === prevN) return model;
  const next = defaultModel(nextN);
  const keep = Math.min(prevN, nextN);

  for (let i = 0; i < keep; i++) {
    next.nodes[i] = { ...next.nodes[i], tag: model.nodes[i].tag };
  }
  for (let i = 0; i < keep; i++) {
    for (let j = 0; j < keep; j++) next.E[i][j] = model.E[i][j];
  }
  return next;
}

function shuffledPositions(nodes) {
  const angles = nodes.map((_, i) => (i / nodes.length) * Math.PI * 2);
  for (let i = angles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [angles[i], angles[j]] = [angles[j], angles[i]];
  }
  const cx = 0.5;
  const cy = 0.52;
  const r = 0.33;
  return nodes.map((node, i) => {
    const a = angles[i] - Math.PI / 2;
    return {
      ...node,
      x: clamp01(cx + r * Math.cos(a) * (0.9 + Math.random() * 0.12)),
      y: clamp01(cy + r * Math.sin(a) * (0.9 + Math.random() * 0.12)),
    };
  });
}

function randomizeEdges(model, densityPercent) {
  const n = model.n;
  const p = clamp01(densityPercent / 100);
  const E = makeEmptyMatrix(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (Math.random() < p) E[i][j] = true;
    }
  }
  return { ...model, E };
}

function clearEdges(model) {
  return { ...model, E: makeEmptyMatrix(model.n) };
}

function saveState(model) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(model));
  } catch {
    // ignore
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.n !== "number") return null;
    if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.E)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function nodeHasP(node) {
  return node.tag === 1 || node.tag === 3;
}
function nodeHasQ(node) {
  return node.tag === 2 || node.tag === 3;
}
function toggleTag(tag) {
  // 0 none -> 1 P -> 2 Q -> 3 both -> 0
  return /** @type {0|1|2|3} */ ((tag + 1) % 4);
}

// Tiny FO evaluator
// Terms: variables only
// Atoms: Eq(x,y), E(x,y), P(x), Q(x)
// Connectives: not, and, or, imp
// Quantifiers: exists, forall

/**
 * @typedef {{ kind: "var", name: string }} Var
 * @typedef {{ kind: "eq", a: Var, b: Var }} Eq
 * @typedef {{ kind: "E", a: Var, b: Var }} RelE
 * @typedef {{ kind: "P", a: Var }} PredP
 * @typedef {{ kind: "Q", a: Var }} PredQ
 * @typedef {{ kind: "not", f: Formula }} Not
 * @typedef {{ kind: "and", fs: Formula[] }} And
 * @typedef {{ kind: "or", fs: Formula[] }} Or
 * @typedef {{ kind: "imp", a: Formula, b: Formula }} Imp
 * @typedef {{ kind: "exists", v: string, f: Formula }} Exists
 * @typedef {{ kind: "forall", v: string, f: Formula }} Forall
 * @typedef {Eq|RelE|PredP|PredQ|Not|And|Or|Imp|Exists|Forall} Formula
 */

const V = (name) => /** @type {Var} */ ({ kind: "var", name });
const EqF = (a, b) => /** @type {Eq} */ ({ kind: "eq", a: V(a), b: V(b) });
const EF = (a, b) => /** @type {RelE} */ ({ kind: "E", a: V(a), b: V(b) });
const PF = (a) => /** @type {PredP} */ ({ kind: "P", a: V(a) });
const QF = (a) => /** @type {PredQ} */ ({ kind: "Q", a: V(a) });
const NotF = (f) => /** @type {Not} */ ({ kind: "not", f });
const AndF = (...fs) => /** @type {And} */ ({ kind: "and", fs });
const OrF = (...fs) => /** @type {Or} */ ({ kind: "or", fs });
const ImpF = (a, b) => /** @type {Imp} */ ({ kind: "imp", a, b });
const ExistsF = (v, f) => /** @type {Exists} */ ({ kind: "exists", v, f });
const ForallF = (v, f) => /** @type {Forall} */ ({ kind: "forall", v, f });

function evalFormula(model, f, env) {
  const n = model.n;
  const get = (name) => env[name];

  /** @returns {{ value: boolean, witness?: Record<string, number> }} */
  const go = (node, e) => {
    switch (node.kind) {
      case "eq":
        return { value: get(node.a.name) === get(node.b.name) };
      case "E": {
        const i = get(node.a.name);
        const j = get(node.b.name);
        return { value: !!model.E[i][j] };
      }
      case "P": {
        const i = get(node.a.name);
        return { value: nodeHasP(model.nodes[i]) };
      }
      case "Q": {
        const i = get(node.a.name);
        return { value: nodeHasQ(model.nodes[i]) };
      }
      case "not": {
        const r = go(node.f, e);
        return { value: !r.value, witness: r.witness };
      }
      case "and": {
        for (const sub of node.fs) {
          const r = go(sub, e);
          if (!r.value) return { value: false, witness: r.witness };
        }
        return { value: true };
      }
      case "or": {
        let lastWitness = undefined;
        for (const sub of node.fs) {
          const r = go(sub, e);
          if (r.value) return { value: true, witness: r.witness };
          lastWitness = r.witness;
        }
        return { value: false, witness: lastWitness };
      }
      case "imp": {
        const a = go(node.a, e);
        if (!a.value) return { value: true };
        return go(node.b, e);
      }
      case "exists": {
        for (let i = 0; i < n; i++) {
          const e2 = { ...e, [node.v]: i };
          const r = go(node.f, e2);
          if (r.value) return { value: true, witness: r.witness ?? e2 };
        }
        return { value: false };
      }
      case "forall": {
        for (let i = 0; i < n; i++) {
          const e2 = { ...e, [node.v]: i };
          const r = go(node.f, e2);
          if (!r.value) return { value: false, witness: r.witness ?? e2 };
        }
        return { value: true };
      }
      default:
        return { value: false };
    }
  };

  return go(f, env);
}

function distinct3(x, y, z) {
  return AndF(NotF(EqF(x, y)), NotF(EqF(x, z)), NotF(EqF(y, z)));
}

const SENTENCES = [
  {
    id: "sink",
    name: "A node with no outgoing edges",
    body: "∃x ∀y ¬E(x,y)",
    f: ExistsF("x", ForallF("y", NotF(EF("x", "y")))),
  },
  {
    id: "total",
    name: "Everyone points to someone",
    body: "∀x ∃y E(x,y)",
    f: ForallF("x", ExistsF("y", EF("x", "y"))),
  },
  {
    id: "mutual",
    name: "A mutual pair",
    body: "∃x∃y (x≠y ∧ E(x,y) ∧ E(y,x))",
    f: ExistsF(
      "x",
      ExistsF("y", AndF(NotF(EqF("x", "y")), EF("x", "y"), EF("y", "x")))
    ),
  },
  {
    id: "irreflexive",
    name: "No self-loops",
    body: "∀x ¬E(x,x)",
    f: ForallF("x", NotF(EF("x", "x"))),
  },
  {
    id: "p_in_q",
    name: "P is contained in Q",
    body: "∀x (P(x) → Q(x))",
    f: ForallF("x", ImpF(PF("x"), QF("x"))),
  },
  {
    id: "twoP",
    name: "Exactly two P nodes",
    body: "∃x∃y (x≠y ∧ P(x) ∧ P(y) ∧ ∀z (P(z) → (z=x ∨ z=y)))",
    f: ExistsF(
      "x",
      ExistsF(
        "y",
        AndF(
          NotF(EqF("x", "y")),
          PF("x"),
          PF("y"),
          ForallF("z", ImpF(PF("z"), OrF(EqF("z", "x"), EqF("z", "y"))))
        )
      )
    ),
  },
  {
    id: "respect",
    name: "Edges from P land in Q",
    body: "∀x∀y ((E(x,y) ∧ P(x)) → Q(y))",
    f: ForallF("x", ForallF("y", ImpF(AndF(EF("x", "y"), PF("x")), QF("y")))),
  },
  {
    id: "cycle3",
    name: "A 3-cycle",
    body: "∃x∃y∃z (distinct ∧ E(x,y) ∧ E(y,z) ∧ E(z,x))",
    f: ExistsF(
      "x",
      ExistsF(
        "y",
        ExistsF("z", AndF(distinct3("x", "y", "z"), EF("x", "y"), EF("y", "z"), EF("z", "x")))
      )
    ),
  },
];

// UI and rendering

const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
const svg = /** @type {SVGSVGElement} */ ($("svg"));
const gEdges = /** @type {SVGGElement} */ ($("edges"));
const gNodes = /** @type {SVGGElement} */ ($("nodes"));
const gOverlay = /** @type {SVGGElement} */ ($("overlay"));

const size = /** @type {HTMLInputElement} */ ($("size"));
const sizeOut = /** @type {HTMLOutputElement} */ ($("sizeOut"));
const density = /** @type {HTMLInputElement} */ ($("density"));
const densityOut = /** @type {HTMLOutputElement} */ ($("densityOut"));

const btnRoll = /** @type {HTMLButtonElement} */ ($("randomizeEdges"));
const btnShuffle = /** @type {HTMLButtonElement} */ ($("randomizePositions"));
const btnClear = /** @type {HTMLButtonElement} */ ($("clearEdges"));
const btnReset = /** @type {HTMLButtonElement} */ ($("resetAll"));
const status = $("status");

const sentencesEl = $("sentences");
const matrixEl = /** @type {HTMLTableElement} */ ($("matrix"));

let model = (() => {
  const loaded = loadState();
  if (!loaded) return defaultModel(6);

  const n = Math.min(9, Math.max(2, Math.floor(loaded.n)));
  const m = defaultModel(n);

  if (Array.isArray(loaded.nodes)) {
    for (let i = 0; i < n; i++) {
      const src = loaded.nodes[i];
      if (!src || typeof src !== "object") continue;
      const x = typeof src.x === "number" ? clamp01(src.x) : m.nodes[i].x;
      const y = typeof src.y === "number" ? clamp01(src.y) : m.nodes[i].y;
      const tagNum = typeof src.tag === "number" ? Math.floor(src.tag) : 0;
      const tag = /** @type {0|1|2|3} */ (tagNum >= 0 && tagNum <= 3 ? tagNum : 0);
      m.nodes[i] = { x, y, tag };
    }
  }

  if (Array.isArray(loaded.E)) {
    for (let i = 0; i < n; i++) {
      const row = loaded.E[i];
      if (!Array.isArray(row)) continue;
      for (let j = 0; j < n; j++) m.E[i][j] = !!row[j];
    }
  }

  return m;
})();

size.value = String(model.n);
sizeOut.value = String(model.n);

let edgeFrom = /** @type {number|null} */ (null);
let drag = /** @type {{ i: number, dx: number, dy: number, moved: boolean } | null} */ (null);

function setStatus(text) {
  status.textContent = text;
}

function svgPointFromClient(clientX, clientY) {
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const ctm = svg.getScreenCTM();
  if (!ctm) return { x: 0, y: 0 };
  const p = pt.matrixTransform(ctm.inverse());
  return { x: p.x, y: p.y };
}

function toUnit(x, y) {
  const vb = svg.viewBox.baseVal;
  return { x: clamp01(x / vb.width), y: clamp01(y / vb.height) };
}

function fromUnit(u) {
  const vb = svg.viewBox.baseVal;
  return { x: u.x * vb.width, y: u.y * vb.height };
}

function nodeFillClass(tag) {
  switch (tag) {
    case 1:
      return "nodeCore--p";
    case 2:
      return "nodeCore--q";
    case 3:
      return "nodeCore--both";
    default:
      return "nodeCore--none";
  }
}

function nodeTagText(tag) {
  switch (tag) {
    case 1:
      return "P";
    case 2:
      return "Q";
    case 3:
      return "P∧Q";
    default:
      return "";
  }
}

function render() {
  renderEdges();
  renderNodes();
  renderOverlay();
  renderSentences();
  renderMatrix();
  saveState(model);
}

function renderEdges() {
  gEdges.replaceChildren();
  const n = model.n;

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (!model.E[i][j]) continue;
      const a = fromUnit(model.nodes[i]);
      const b = fromUnit(model.nodes[j]);
      if (i === j) {
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("class", edgeFrom === i ? "loop loop--selected" : "loop");
        const r = 26;
        const cx = a.x + 20;
        const cy = a.y - 25;
        path.setAttribute("d", `M ${cx - r} ${cy} a ${r} ${r} 0 1 1 ${2 * r} 0 a ${r} ${r} 0 1 1 ${-2 * r} 0`);
        gEdges.appendChild(path);
      } else {
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("class", edgeFrom === i ? "edge edge--selected" : "edge");
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        const pad = 28;
        const ax = a.x + ux * pad;
        const ay = a.y + uy * pad;
        const bx = b.x - ux * pad;
        const by = b.y - uy * pad;
        line.setAttribute("x1", String(ax));
        line.setAttribute("y1", String(ay));
        line.setAttribute("x2", String(bx));
        line.setAttribute("y2", String(by));
        gEdges.appendChild(line);
      }
    }
  }
}

function renderNodes() {
  gNodes.replaceChildren();
  const n = model.n;

  for (let i = 0; i < n; i++) {
    const pos = fromUnit(model.nodes[i]);
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g.setAttribute("class", "node");
    g.setAttribute("data-i", String(i));

    const ring = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    ring.setAttribute("class", edgeFrom === i ? "nodeRing nodeRing--armed" : "nodeRing");
    ring.setAttribute("cx", String(pos.x));
    ring.setAttribute("cy", String(pos.y));
    ring.setAttribute("r", "28");
    g.appendChild(ring);

    const core = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    core.setAttribute("class", `nodeCore ${nodeFillClass(model.nodes[i].tag)}`);
    core.setAttribute("cx", String(pos.x));
    core.setAttribute("cy", String(pos.y));
    core.setAttribute("r", "24");
    g.appendChild(core);

    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("class", "nodeText");
    label.setAttribute("x", String(pos.x));
    label.setAttribute("y", String(pos.y + 5));
    label.setAttribute("text-anchor", "middle");
    label.textContent = String(i + 1);
    g.appendChild(label);

    const tag = nodeTagText(model.nodes[i].tag);
    if (tag) {
      const t = document.createElementNS("http://www.w3.org/2000/svg", "text");
      t.setAttribute("class", "nodeTag");
      t.setAttribute("x", String(pos.x));
      t.setAttribute("y", String(pos.y - 34));
      t.setAttribute("text-anchor", "middle");
      t.textContent = tag;
      g.appendChild(t);
    }

    const hit = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    hit.setAttribute("class", "nodeHit");
    hit.setAttribute("cx", String(pos.x));
    hit.setAttribute("cy", String(pos.y));
    hit.setAttribute("r", "34");
    hit.addEventListener("pointerdown", (ev) => onNodePointerDown(ev, i));
    hit.addEventListener("click", (ev) => onNodeClick(ev, i));
    g.appendChild(hit);

    gNodes.appendChild(g);
  }
}

function renderOverlay() {
  gOverlay.replaceChildren();
  if (edgeFrom === null) return;
  const n = model.n;
  if (edgeFrom < 0 || edgeFrom >= n) return;

  const a = fromUnit(model.nodes[edgeFrom]);
  const hint = document.createElementNS("http://www.w3.org/2000/svg", "text");
  hint.setAttribute("x", String(a.x + 42));
  hint.setAttribute("y", String(a.y + 6));
  hint.setAttribute("fill", "rgba(255, 209, 102, 0.95)");
  hint.setAttribute("font-weight", "700");
  hint.setAttribute("font-size", "13");
  hint.textContent = "Pick a target";
  gOverlay.appendChild(hint);
}

function renderSentences() {
  sentencesEl.replaceChildren();
  for (const s of SENTENCES) {
    const r = evalFormula(model, s.f, {});
    const el = document.createElement("div");
    el.className = "sentence";

    const top = document.createElement("div");
    top.className = "sentence__top";

    const name = document.createElement("div");
    name.className = "sentence__name";
    name.textContent = s.name;

    const pill = document.createElement("div");
    pill.className = `pill ${r.value ? "pill--ok" : "pill--bad"}`;
    pill.textContent = r.value ? "TRUE" : "FALSE";

    top.appendChild(name);
    top.appendChild(pill);

    const body = document.createElement("div");
    body.className = "sentence__body";
    body.textContent = s.body;

    el.appendChild(top);
    el.appendChild(body);

    if (r.witness && Object.keys(r.witness).length) {
      const w = document.createElement("div");
      w.className = "sentence__witness";
      const pairs = Object.entries(r.witness)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}=${v + 1}`)
        .join(", ");
      w.textContent = r.value ? `witness: ${pairs}` : `counterexample: ${pairs}`;
      el.appendChild(w);
    }

    sentencesEl.appendChild(el);
  }
}

function renderMatrix() {
  const n = model.n;
  matrixEl.replaceChildren();

  const thead = document.createElement("thead");
  const hr = document.createElement("tr");
  const corner = document.createElement("th");
  corner.textContent = "";
  hr.appendChild(corner);
  for (let j = 0; j < n; j++) {
    const th = document.createElement("th");
    th.textContent = String(j + 1);
    hr.appendChild(th);
  }
  thead.appendChild(hr);
  matrixEl.appendChild(thead);

  const tbody = document.createElement("tbody");
  for (let i = 0; i < n; i++) {
    const tr = document.createElement("tr");
    const rowh = document.createElement("td");
    rowh.textContent = String(i + 1);
    tr.appendChild(rowh);
    for (let j = 0; j < n; j++) {
      const td = document.createElement("td");
      const on = model.E[i][j];
      td.textContent = on ? "1" : "0";
      if (on) td.classList.add("on");
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  matrixEl.appendChild(tbody);
}

function onNodeClick(ev, i) {
  if (drag?.moved) return;

  if (edgeFrom === null) {
    model.nodes[i] = { ...model.nodes[i], tag: toggleTag(model.nodes[i].tag) };
    setStatus(`Node ${i + 1} label toggled.`);
    render();
    return;
  }

  const a = edgeFrom;
  const b = i;
  model.E[a][b] = !model.E[a][b];
  setStatus(
    (model.E[a][b] ? `Added edge ${a + 1} → ${b + 1}.` : `Removed edge ${a + 1} → ${b + 1}.`) +
      ` Source stays at ${a + 1}.`
  );
  render();
}

function onNodePointerDown(ev, i) {
  ev.preventDefault();
  const p = svgPointFromClient(ev.clientX, ev.clientY);
  const u = toUnit(p.x, p.y);
  const node = model.nodes[i];
  drag = { i, dx: node.x - u.x, dy: node.y - u.y, moved: false };
  svg.setPointerCapture(ev.pointerId);
}

function onPointerMove(ev) {
  if (!drag) return;
  const p = svgPointFromClient(ev.clientX, ev.clientY);
  const u = toUnit(p.x, p.y);
  const next = { x: clamp01(u.x + drag.dx), y: clamp01(u.y + drag.dy), tag: model.nodes[drag.i].tag };

  const prev = model.nodes[drag.i];
  const dist = Math.hypot(next.x - prev.x, next.y - prev.y);
  if (dist > 0.0015) drag.moved = true;

  model.nodes[drag.i] = next;
  render();
}

function onPointerUp(ev) {
  if (!drag) return;
  svg.releasePointerCapture(ev.pointerId);
  drag = null;
}

function cancelEdgeMode() {
  if (edgeFrom !== null) {
    edgeFrom = null;
    setStatus("Edge mode cancelled.");
    render();
  }
}

svg.addEventListener("pointermove", onPointerMove);
svg.addEventListener("pointerup", onPointerUp);
svg.addEventListener("pointercancel", onPointerUp);

svg.addEventListener("click", (ev) => {
  // Click on empty background arms edge mode if we have a hovered node recently? No.
  // Keep it simple: do nothing.
  void ev;
});

document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") cancelEdgeMode();
});

function armEdgeFrom(i) {
  if (edgeFrom === i) {
    edgeFrom = null;
    setStatus("Edge mode cancelled.");
    render();
    return;
  }
  edgeFrom = i;
  setStatus(`Edge mode: source is ${i + 1}.`);
  render();
}

// Double click arms edge mode, so single click stays label toggle when not armed.
// This keeps the "click toggles label" rule intact.
gNodes.addEventListener("dblclick", (ev) => {
  const target = /** @type {HTMLElement} */ (ev.target);
  const g = target.closest?.("g.node");
  if (!g) return;
  const i = Number(g.getAttribute("data-i"));
  if (Number.isFinite(i)) armEdgeFrom(i);
});

size.addEventListener("input", () => {
  const n = Number(size.value);
  sizeOut.value = String(n);
});
size.addEventListener("change", () => {
  const n = Number(size.value);
  model = resizeModel(model, n);
  edgeFrom = null;
  setStatus(`Size set to ${n}.`);
  render();
});

density.addEventListener("input", () => {
  densityOut.value = `${density.value}%`;
});

btnRoll.addEventListener("click", () => {
  const d = Number(density.value);
  model = randomizeEdges(model, d);
  edgeFrom = null;
  setStatus(`Rolled edges at ${d}%.`);
  render();
});

btnShuffle.addEventListener("click", () => {
  model = { ...model, nodes: shuffledPositions(model.nodes) };
  setStatus("Shuffled positions.");
  render();
});

btnClear.addEventListener("click", () => {
  model = clearEdges(model);
  edgeFrom = null;
  setStatus("Edges cleared.");
  render();
});

btnReset.addEventListener("click", () => {
  model = defaultModel(Number(size.value) || 6);
  edgeFrom = null;
  setStatus("Reset to a fresh jar.");
  render();
});

// Initial density labels
densityOut.value = `${density.value}%`;

setStatus("Tip: double-click a node to set it as an edge source.");
render();

