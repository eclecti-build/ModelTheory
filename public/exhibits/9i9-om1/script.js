/* eslint-disable no-use-before-define */

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function choice(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function uniqPairs(pairs) {
  const key = (i, j) => `${i},${j}`;
  const seen = new Set();
  const out = [];
  for (const [i, j] of pairs) {
    const k = key(i, j);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push([i, j]);
  }
  return out;
}

function letters(n) {
  const base = "abcdefghijklmnopqrstuvwxyz";
  const out = [];
  for (let i = 0; i < n; i++) out.push(base[i] || String(i + 1));
  return out;
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return function rand() {
    t += 0x6d2b79f5;
    let x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function makeWorld(opts) {
  const n = opts.n;
  const directed = opts.directed;
  const loops = opts.loops;
  const forceSym = opts.forceSym;
  const edgeP = clamp(opts.edgeDensity / 100, 0, 1);
  const pP = clamp(opts.pDensity / 100, 0, 1);

  const rng = mulberry32((Date.now() ^ (n * 99991)) >>> 0);
  const R = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (!loops && i === j) continue;
      if (!directed && j < i) continue;
      if (rng() < edgeP) {
        R[i][j] = true;
        if (!directed || forceSym) R[j][i] = true;
      }
    }
  }
  if (!loops) {
    for (let i = 0; i < n; i++) R[i][i] = false;
  }
  if (!directed) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j && !loops) continue;
        if (R[i][j] !== R[j][i]) R[i][j] = R[j][i] = R[i][j] || R[j][i];
      }
    }
  }

  const P = Array.from({ length: n }, () => rng() < pP);
  return { n, R, P, directed, loops, forceSym };
}

function countEdges(world) {
  const { n, R, directed } = world;
  let c = 0;
  if (directed) {
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (R[i][j]) c++;
    return c;
  }
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) if (R[i][j] || R[j][i]) c++;
  return c;
}

function forAll(n, fn) {
  for (let i = 0; i < n; i++) if (!fn(i)) return false;
  return true;
}

function exists(n, fn) {
  for (let i = 0; i < n; i++) if (fn(i)) return true;
  return false;
}

function witnessesForSentence(sentence, world) {
  const ctx = makeEvalContext(world);
  return sentence.eval(ctx);
}

function makeEvalContext(world) {
  const { n, R, P } = world;
  const nodes = [...Array(n).keys()];
  const hasEdge = (a, b) => !!R[a][b];
  const hasP = (a) => !!P[a];

  return {
    n,
    nodes,
    R: hasEdge,
    P: hasP,
    world,
  };
}

function formatWitness(w, labels) {
  const parts = [];
  if (w.assign) {
    const keys = Object.keys(w.assign);
    if (keys.length) {
      const pairs = keys
        .sort()
        .map((k) => `${k}=${labels[w.assign[k]] ?? w.assign[k]}`);
      parts.push(pairs.join(", "));
    }
  }
  if (w.note) parts.push(w.note);
  return parts.filter(Boolean).join(". ");
}

function scoreWitness(w, pinned) {
  if (pinned == null) return 0;
  const a = w.assign || {};
  if ("x" in a && a.x === pinned) return 3;
  if ("a" in a && a.a === pinned) return 2;
  if ("y" in a && a.y === pinned) return 1;
  return 0;
}

function sentenceBank() {
  return [
    {
      id: "s1",
      logic: "∃x P(x)",
      plain: "Some element has property P.",
      eval: (ctx) => {
        const wins = [];
        for (const x of ctx.nodes) {
          if (ctx.P(x)) wins.push({ kind: "witness", assign: { x }, nodes: [x], edges: [], note: "P(x) holds" });
        }
        if (wins.length) return { truth: true, items: wins };
        return {
          truth: false,
          items: [{ kind: "counterexample", assign: {}, nodes: [], edges: [], note: "No element has P" }],
        };
      },
    },
    {
      id: "s2",
      logic: "∀x ∃y R(x,y)",
      plain: "Every element points to something.",
      eval: (ctx) => {
        const counter = [];
        const picks = [];
        for (const x of ctx.nodes) {
          const ys = ctx.nodes.filter((y) => ctx.R(x, y));
          if (!ys.length) {
            counter.push({ kind: "counterexample", assign: { x }, nodes: [x], edges: [], note: "x has no outgoing edge" });
          } else {
            const y = ys[0];
            picks.push([x, y]);
          }
        }
        if (counter.length) return { truth: false, items: counter };
        return {
          truth: true,
          items: [
            {
              kind: "witness",
              assign: {},
              nodes: [],
              edges: picks,
              note: "One choice of y for each x",
            },
          ],
        };
      },
    },
    {
      id: "s3",
      logic: "∃x ∀y (y≠x → R(x,y))",
      plain: "Some element points to everyone else.",
      eval: (ctx) => {
        const wins = [];
        for (const x of ctx.nodes) {
          const ok = forAll(ctx.n, (y) => (y === x ? true : ctx.R(x, y)));
          if (!ok) continue;
          const edges = ctx.nodes.filter((y) => y !== x).map((y) => [x, y]);
          wins.push({ kind: "witness", assign: { x }, nodes: [x], edges, note: "x reaches all other y" });
        }
        if (wins.length) return { truth: true, items: wins };

        const items = [];
        for (const x of ctx.nodes) {
          const miss = ctx.nodes.find((y) => y !== x && !ctx.R(x, y));
          if (miss != null) {
            items.push({
              kind: "counterexample",
              assign: { x, y: miss },
              nodes: [x, miss],
              edges: [],
              note: "x misses some other y",
            });
          }
        }
        return { truth: false, items };
      },
    },
    {
      id: "s4",
      logic: "∃x∃y (x≠y ∧ R(x,y) ∧ R(y,x))",
      plain: "Two different elements point to each other.",
      eval: (ctx) => {
        const wins = [];
        for (const x of ctx.nodes) {
          for (const y of ctx.nodes) {
            if (x === y) continue;
            if (ctx.R(x, y) && ctx.R(y, x)) {
              wins.push({ kind: "witness", assign: { x, y }, nodes: [x, y], edges: [[x, y], [y, x]], note: "mutual edge" });
            }
          }
        }
        if (wins.length) return { truth: true, items: wins };
        return {
          truth: false,
          items: [{ kind: "counterexample", assign: {}, nodes: [], edges: [], note: "No mutual pair exists" }],
        };
      },
    },
    {
      id: "s5",
      logic: "∀x ¬R(x,x)",
      plain: "No element points to itself.",
      eval: (ctx) => {
        const counter = [];
        for (const x of ctx.nodes) {
          if (ctx.R(x, x)) {
            counter.push({ kind: "counterexample", assign: { x }, nodes: [x], edges: [[x, x]], note: "a loop exists" });
          }
        }
        if (counter.length) return { truth: false, items: counter };
        return { truth: true, items: [{ kind: "witness", assign: {}, nodes: [], edges: [], note: "No loops found" }] };
      },
    },
    {
      id: "s6",
      logic: "∃x∃y∃z (all distinct ∧ R(x,y) ∧ R(y,z) ∧ R(z,x))",
      plain: "There is a directed 3-cycle.",
      eval: (ctx) => {
        const wins = [];
        for (const x of ctx.nodes) {
          for (const y of ctx.nodes) {
            if (y === x) continue;
            if (!ctx.R(x, y)) continue;
            for (const z of ctx.nodes) {
              if (z === x || z === y) continue;
              if (ctx.R(y, z) && ctx.R(z, x)) {
                wins.push({
                  kind: "witness",
                  assign: { x, y, z },
                  nodes: [x, y, z],
                  edges: [[x, y], [y, z], [z, x]],
                  note: "cycle edges",
                });
              }
            }
          }
        }
        if (wins.length) return { truth: true, items: wins };
        return { truth: false, items: [{ kind: "counterexample", assign: {}, nodes: [], edges: [], note: "No 3-cycle exists" }] };
      },
    },
    {
      id: "s7",
      logic: "∀x (P(x) → ∃y (P(y) ∧ R(x,y)))",
      plain: "Every P element points to a P element.",
      eval: (ctx) => {
        const counter = [];
        const picks = [];
        for (const x of ctx.nodes) {
          if (!ctx.P(x)) continue;
          const ys = ctx.nodes.filter((y) => ctx.P(y) && ctx.R(x, y));
          if (!ys.length) {
            counter.push({
              kind: "counterexample",
              assign: { x },
              nodes: [x],
              edges: [],
              note: "x has P but no R edge to any P",
            });
          } else {
            picks.push([x, ys[0]]);
          }
        }
        if (counter.length) return { truth: false, items: counter };
        return {
          truth: true,
          items: [
            {
              kind: "witness",
              assign: {},
              nodes: [],
              edges: picks,
              note: picks.length ? "A choice of P target for each P source" : "Vacuously true (no P elements)",
            },
          ],
        };
      },
    },
    {
      id: "s8",
      logic: "∃x (P(x) ∧ ∀y (P(y) → R(x,y)))",
      plain: "Some P element points to every P element.",
      eval: (ctx) => {
        const pNodes = ctx.nodes.filter((x) => ctx.P(x));
        const wins = [];
        for (const x of pNodes) {
          const ok = pNodes.every((y) => ctx.R(x, y));
          if (!ok) continue;
          const edges = pNodes.map((y) => [x, y]);
          wins.push({ kind: "witness", assign: { x }, nodes: [x], edges, note: "x reaches all P(y)" });
        }
        if (wins.length) return { truth: true, items: wins };
        if (!pNodes.length) {
          return {
            truth: false,
            items: [{ kind: "counterexample", assign: {}, nodes: [], edges: [], note: "There are no P elements" }],
          };
        }
        const items = [];
        for (const x of pNodes) {
          const miss = pNodes.find((y) => !ctx.R(x, y));
          if (miss != null) {
            items.push({
              kind: "counterexample",
              assign: { x, y: miss },
              nodes: [x, miss],
              edges: [],
              note: "x fails to reach some P(y)",
            });
          }
        }
        return { truth: false, items };
      },
    },
  ];
}

function $(id) {
  return document.getElementById(id);
}

const els = {
  canvas: $("worldCanvas"),
  sizeRange: $("sizeRange"),
  edgeRange: $("edgeRange"),
  pRange: $("pRange"),
  sizeOut: $("sizeOut"),
  edgeOut: $("edgeOut"),
  pOut: $("pOut"),
  directedChk: $("directedChk"),
  loopsChk: $("loopsChk"),
  symmetricChk: $("symmetricChk"),
  randomizeBtn: $("randomizeBtn"),
  resetBtn: $("resetBtn"),
  sentenceList: $("sentenceList"),
  truthBadge: $("truthBadge"),
  resultTitle: $("resultTitle"),
  resultBody: $("resultBody"),
  nextWitnessBtn: $("nextWitnessBtn"),
  clearHighlightBtn: $("clearHighlightBtn"),
  stagePills: $("stagePills"),
  stageNote: $("stageNote"),
};

const state = {
  world: null,
  labels: [],
  selectedSentenceId: null,
  selectedItems: [],
  selectedTruth: null,
  selectedIndex: 0,
  highlight: { nodes: new Set(), edges: [] },
  pinned: null,
  geom: { w: 0, h: 0, pos: [] },
};

const defaults = {
  n: 7,
  edgeDensity: 28,
  pDensity: 42,
  directed: true,
  loops: false,
  forceSym: false,
};

function readControls() {
  const n = Number(els.sizeRange.value);
  const edgeDensity = Number(els.edgeRange.value);
  const pDensity = Number(els.pRange.value);
  const directed = !!els.directedChk.checked;
  const loops = !!els.loopsChk.checked;
  const forceSym = !directed ? true : !!els.symmetricChk.checked;
  return { n, edgeDensity, pDensity, directed, loops, forceSym };
}

function syncOutputs() {
  els.sizeOut.textContent = String(els.sizeRange.value);
  els.edgeOut.textContent = `${els.edgeRange.value}%`;
  els.pOut.textContent = `${els.pRange.value}%`;
  els.symmetricChk.disabled = !els.directedChk.checked;
}

function setControls(v) {
  els.sizeRange.value = String(v.n);
  els.edgeRange.value = String(v.edgeDensity);
  els.pRange.value = String(v.pDensity);
  els.directedChk.checked = !!v.directed;
  els.loopsChk.checked = !!v.loops;
  els.symmetricChk.checked = !!v.forceSym;
  syncOutputs();
}

function rebuildWorld({ keepSentence } = { keepSentence: true }) {
  const opts = readControls();
  state.world = makeWorld(opts);
  state.labels = letters(state.world.n);
  if (!keepSentence) state.selectedSentenceId = null;
  computeGeometry();
  evaluateSelected();
  draw();
  renderStagePills();
}

function renderStagePills() {
  const w = state.world;
  if (!w) return;
  const pills = [];
  pills.push(`n=${w.n}`);
  pills.push(`edges=${countEdges(w)}`);
  pills.push(w.directed ? "directed" : "undirected");
  pills.push(w.loops ? "loops on" : "loops off");
  if (w.directed) pills.push(w.forceSym ? "symmetric" : "not symmetric");
  if (state.pinned != null) pills.push(`pinned=${state.labels[state.pinned]}`);

  els.stagePills.innerHTML = "";
  for (const t of pills) {
    const d = document.createElement("div");
    d.className = "pill";
    d.textContent = t;
    els.stagePills.appendChild(d);
  }
}

function computeGeometry() {
  const wrap = els.canvas.parentElement;
  const rect = wrap.getBoundingClientRect();
  const w = Math.max(200, Math.floor(rect.width));
  const h = Math.max(200, Math.floor(rect.height));
  state.geom.w = w;
  state.geom.h = h;

  const n = state.world ? state.world.n : 0;
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.max(60, Math.min(w, h) * 0.33);

  const pos = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    pos.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  state.geom.pos = pos;
}

function setupCanvas() {
  const c = els.canvas;
  const wrap = c.parentElement;

  const ro = new ResizeObserver(() => {
    computeGeometry();
    draw();
  });
  ro.observe(wrap);

  c.addEventListener("pointerdown", (ev) => {
    const rect = c.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;
    const hit = hitTest(px, py);
    if (hit == null) return;
    if (ev.shiftKey) state.pinned = null;
    else state.pinned = hit;
    renderStagePills();
    evaluateSelected();
    draw();
  });
}

function setHighlight(nodes, edges) {
  state.highlight.nodes = new Set(nodes || []);
  state.highlight.edges = uniqPairs(edges || []);
}

function clearHighlight() {
  setHighlight([], []);
  draw();
}

function renderSentenceList() {
  const bank = sentenceBank();
  els.sentenceList.innerHTML = "";
  for (const s of bank) {
    const item = document.createElement("div");
    item.className = "sentence";
    item.setAttribute("role", "option");
    item.tabIndex = 0;
    item.dataset.sid = s.id;
    item.setAttribute("aria-selected", "false");

    const logic = document.createElement("div");
    logic.className = "s-logic";
    logic.textContent = s.logic;

    const plain = document.createElement("div");
    plain.className = "s-plain";
    plain.textContent = s.plain;

    item.appendChild(logic);
    item.appendChild(plain);

    item.addEventListener("click", () => selectSentence(s.id));
    item.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        selectSentence(s.id);
      }
    });

    els.sentenceList.appendChild(item);
  }
}

function selectSentence(id) {
  state.selectedSentenceId = id;
  state.selectedIndex = 0;
  evaluateSelected();
  updateSentenceSelectionUI();
  draw();
}

function updateSentenceSelectionUI() {
  const nodes = [...els.sentenceList.querySelectorAll(".sentence")];
  for (const n of nodes) {
    const sel = n.dataset.sid === state.selectedSentenceId;
    n.setAttribute("aria-selected", sel ? "true" : "false");
  }
}

function setTruthBadge(truth) {
  els.truthBadge.classList.remove("true", "false");
  if (truth === true) {
    els.truthBadge.textContent = "T";
    els.truthBadge.classList.add("true");
  } else if (truth === false) {
    els.truthBadge.textContent = "F";
    els.truthBadge.classList.add("false");
  } else {
    els.truthBadge.textContent = "?";
  }
}

function evaluateSelected() {
  const w = state.world;
  if (!w) return;
  const bank = sentenceBank();
  const sentence = bank.find((s) => s.id === state.selectedSentenceId);
  if (!sentence) {
    setTruthBadge(null);
    els.resultTitle.textContent = "Pick a sentence";
    els.resultBody.textContent = "The checker will show a witness when the sentence is true, or a counterexample when it is false.";
    els.nextWitnessBtn.disabled = true;
    setHighlight([], []);
    return;
  }

  const res = witnessesForSentence(sentence, w);
  const items = res.items || [];
  const truth = !!res.truth;

  items.sort((a, b) => scoreWitness(b, state.pinned) - scoreWitness(a, state.pinned));

  state.selectedItems = items;
  state.selectedTruth = truth;
  state.selectedIndex = clamp(state.selectedIndex, 0, Math.max(0, items.length - 1));

  setTruthBadge(truth);
  els.resultTitle.textContent = sentence.plain;

  const shown = items[state.selectedIndex] || null;
  if (!shown) {
    els.resultBody.textContent = "No details available.";
    setHighlight([], []);
    els.nextWitnessBtn.disabled = true;
    return;
  }

  const kindText = truth ? "Witness" : "Counterexample";
  const suffix = items.length > 1 ? ` (${state.selectedIndex + 1}/${items.length})` : "";
  const desc = formatWitness(shown, state.labels);

  els.resultBody.textContent = `${kindText}${suffix}. ${desc}`;
  setHighlight(shown.nodes || [], shown.edges || []);
  els.nextWitnessBtn.disabled = items.length <= 1;
}

function nextWitness() {
  if (!state.selectedItems.length) return;
  state.selectedIndex = (state.selectedIndex + 1) % state.selectedItems.length;
  evaluateSelected();
  draw();
}

function hitTest(px, py) {
  const pos = state.geom.pos;
  if (!pos.length) return null;
  const r = nodeRadius();
  let best = null;
  let bestD = Infinity;
  for (let i = 0; i < pos.length; i++) {
    const dx = px - pos[i].x;
    const dy = py - pos[i].y;
    const d = Math.hypot(dx, dy);
    if (d < r * 1.15 && d < bestD) {
      best = i;
      bestD = d;
    }
  }
  return best;
}

function nodeRadius() {
  const n = state.world ? state.world.n : 1;
  return clamp(Math.min(state.geom.w, state.geom.h) / (n + 10), 14, 22);
}

function draw() {
  const c = els.canvas;
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const w = state.geom.w;
  const h = state.geom.h;
  c.width = Math.floor(w * dpr);
  c.height = Math.floor(h * dpr);
  const g = c.getContext("2d");
  if (!g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);

  g.clearRect(0, 0, w, h);
  const world = state.world;
  if (!world) return;

  const pos = state.geom.pos;
  const r = nodeRadius();

  drawEdges(g, world, pos);
  drawNodes(g, world, pos, r);
}

function drawEdges(g, world, pos) {
  const { n, R, directed } = world;

  g.lineCap = "round";
  g.lineJoin = "round";

  const base = "rgba(255,255,255,0.18)";
  const hi = "rgba(94,234,212,0.95)";

  const hiSet = new Set(state.highlight.edges.map(([a, b]) => `${a},${b}`));

  if (!directed) {
    for (let i = 0; i < n; i++) {
      for (let j = i; j < n; j++) {
        const on = R[i][j] || R[j][i];
        if (!on) continue;
        const isHi = hiSet.has(`${i},${j}`) || hiSet.has(`${j},${i}`);
        g.strokeStyle = isHi ? hi : base;
        g.lineWidth = isHi ? 3.2 : 1.6;
        drawLine(g, pos[i], pos[j]);
      }
    }
    return;
  }

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (!R[i][j]) continue;
      const isHi = hiSet.has(`${i},${j}`);
      g.strokeStyle = isHi ? hi : base;
      g.lineWidth = isHi ? 3.2 : 1.4;
      if (i === j) {
        drawLoop(g, pos[i], 14, isHi);
      } else {
        drawArrow(g, pos[i], pos[j], isHi);
      }
    }
  }
}

function drawLine(g, a, b) {
  g.beginPath();
  g.moveTo(a.x, a.y);
  g.lineTo(b.x, b.y);
  g.stroke();
}

function drawLoop(g, p, rad, isHi) {
  const x = p.x;
  const y = p.y;
  const rr = rad + (isHi ? 2 : 0);
  g.beginPath();
  g.arc(x + rr * 0.75, y - rr * 0.75, rr, 0, Math.PI * 2);
  g.stroke();
}

function drawArrow(g, a, b, isHi) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;

  const shrink = 18;
  const ax = a.x + ux * shrink;
  const ay = a.y + uy * shrink;
  const bx = b.x - ux * shrink;
  const by = b.y - uy * shrink;

  g.beginPath();
  g.moveTo(ax, ay);
  g.lineTo(bx, by);
  g.stroke();

  const head = isHi ? 10 : 9;
  const angle = Math.atan2(by - ay, bx - ax);
  const a1 = angle + Math.PI * 0.78;
  const a2 = angle - Math.PI * 0.78;
  g.beginPath();
  g.moveTo(bx, by);
  g.lineTo(bx + Math.cos(a1) * head, by + Math.sin(a1) * head);
  g.moveTo(bx, by);
  g.lineTo(bx + Math.cos(a2) * head, by + Math.sin(a2) * head);
  g.stroke();
}

function drawNodes(g, world, pos, r) {
  const { n, P } = world;
  const hiNodes = state.highlight.nodes;

  for (let i = 0; i < n; i++) {
    const p = pos[i];
    const isP = !!P[i];
    const isHi = hiNodes.has(i);
    const isPinned = state.pinned === i;

    const baseFill = isP ? "rgba(255,204,92,0.9)" : "rgba(255,255,255,0.16)";
    const baseStroke = isP ? "rgba(255,204,92,0.42)" : "rgba(255,255,255,0.22)";

    g.beginPath();
    g.arc(p.x, p.y, r, 0, Math.PI * 2);
    g.fillStyle = baseFill;
    g.fill();
    g.lineWidth = 1.2;
    g.strokeStyle = baseStroke;
    g.stroke();

    if (isHi) {
      g.beginPath();
      g.arc(p.x, p.y, r + 6, 0, Math.PI * 2);
      g.lineWidth = 3.2;
      g.strokeStyle = "rgba(94,234,212,0.95)";
      g.stroke();
    }
    if (isPinned) {
      g.beginPath();
      g.arc(p.x, p.y, r + 10, 0, Math.PI * 2);
      g.lineWidth = 2.2;
      g.strokeStyle = "rgba(167,139,250,0.85)";
      g.stroke();
    }

    const label = state.labels[i] ?? String(i + 1);
    g.font = `700 ${Math.max(12, r - 4)}px ui-sans-serif, system-ui`;
    g.fillStyle = "rgba(0,0,0,0.78)";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(label, p.x, p.y + 0.5);
  }
}

function wireControls() {
  const onAny = () => {
    syncOutputs();
    rebuildWorld({ keepSentence: true });
  };
  els.sizeRange.addEventListener("input", onAny);
  els.edgeRange.addEventListener("input", onAny);
  els.pRange.addEventListener("input", onAny);
  els.directedChk.addEventListener("change", onAny);
  els.loopsChk.addEventListener("change", onAny);
  els.symmetricChk.addEventListener("change", onAny);

  els.randomizeBtn.addEventListener("click", () => rebuildWorld({ keepSentence: true }));
  els.resetBtn.addEventListener("click", () => {
    state.pinned = null;
    setControls(defaults);
    rebuildWorld({ keepSentence: false });
    updateSentenceSelectionUI();
  });

  els.nextWitnessBtn.addEventListener("click", () => nextWitness());
  els.clearHighlightBtn.addEventListener("click", () => {
    clearHighlight();
  });
}

function boot() {
  setControls(defaults);
  syncOutputs();
  renderSentenceList();
  setupCanvas();
  wireControls();
  rebuildWorld({ keepSentence: false });
}

boot();
