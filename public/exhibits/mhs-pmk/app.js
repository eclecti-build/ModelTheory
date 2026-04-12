const $ = (sel, el = document) => el.querySelector(sel);

function fnv1a32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function generateGraph(n, p, rng) {
  const adj = Array.from({ length: n }, () => Array(n).fill(false));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const e = rng() < p;
      adj[i][j] = e;
      adj[j][i] = e;
    }
  }
  return adj;
}

function circleLayout(n) {
  const pts = [];
  const r = 380;
  const cx = 500;
  const cy = 500;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return pts;
}

function relaxLayout(pts, adj, rng) {
  const n = pts.length;
  const pos = pts.map((p) => ({ x: p.x, y: p.y }));
  const vel = pts.map(() => ({ x: 0, y: 0 }));
  const center = { x: 500, y: 500 };

  const repK = 4200;
  const springK = 0.010;
  const springLen = 260;
  const damping = 0.86;

  for (let iter = 0; iter < 220; iter++) {
    const fx = new Array(n).fill(0);
    const fy = new Array(n).fill(0);

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = pos[i].x - pos[j].x;
        const dy = pos[i].y - pos[j].y;
        const d2 = dx * dx + dy * dy + 0.001;
        const d = Math.sqrt(d2);
        const f = repK / d2;
        const ux = dx / d;
        const uy = dy / d;
        fx[i] += ux * f;
        fy[i] += uy * f;
        fx[j] -= ux * f;
        fy[j] -= uy * f;

        if (adj[i][j]) {
          const stretch = d - springLen;
          const sf = -springK * stretch;
          fx[i] += ux * sf;
          fy[i] += uy * sf;
          fx[j] -= ux * sf;
          fy[j] -= uy * sf;
        }
      }
    }

    for (let i = 0; i < n; i++) {
      const dx = pos[i].x - center.x;
      const dy = pos[i].y - center.y;
      fx[i] += -dx * 0.010;
      fy[i] += -dy * 0.010;

      vel[i].x = (vel[i].x + fx[i] * 0.02) * damping;
      vel[i].y = (vel[i].y + fy[i] * 0.02) * damping;
      pos[i].x += vel[i].x;
      pos[i].y += vel[i].y;

      pos[i].x = clamp(pos[i].x, 70, 930);
      pos[i].y = clamp(pos[i].y, 70, 930);
    }
  }

  for (let i = 0; i < n; i++) {
    pos[i].x += (rng() - 0.5) * 6;
    pos[i].y += (rng() - 0.5) * 6;
  }

  return pos;
}

function mappingIsConsistent(adjA, adjB, mapAtoB) {
  const entries = [...mapAtoB.entries()];
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const [ai, bi] = entries[i];
      const [aj, bj] = entries[j];
      if (adjA[ai][aj] !== adjB[bi][bj]) return false;
    }
  }
  return true;
}

function canExtend(adjA, adjB, mapAtoB, mapBtoA, aNew, bNew) {
  const bExisting = mapAtoB.get(aNew);
  if (bExisting !== undefined && bExisting !== bNew) return false;
  const aExisting = mapBtoA.get(bNew);
  if (aExisting !== undefined && aExisting !== aNew) return false;

  for (const [a, b] of mapAtoB.entries()) {
    if (a === aNew && b === bNew) continue;
    if (adjA[aNew][a] !== adjB[bNew][b]) return false;
  }
  return true;
}

function countMatches(adjA, adjB, mapAtoB, mapBtoA, n) {
  const mappedA = new Set(mapAtoB.keys());
  const mappedB = new Set(mapBtoA.keys());
  const pairs = [...mapAtoB.entries()];

  function sigA(x) {
    let s = "";
    for (const [a] of pairs) s += adjA[x][a] ? "1" : "0";
    return s;
  }
  function sigB(y) {
    let s = "";
    for (const [, b] of pairs) s += adjB[y][b] ? "1" : "0";
    return s;
  }

  const freeA = [];
  const freeB = [];
  for (let i = 0; i < n; i++) {
    if (!mappedA.has(i)) freeA.push(i);
    if (!mappedB.has(i)) freeB.push(i);
  }

  const sigCountB = new Map();
  for (const b of freeB) {
    const s = sigB(b);
    sigCountB.set(s, (sigCountB.get(s) || 0) + 1);
  }

  let score = 0;
  for (const a of freeA) {
    score += sigCountB.get(sigA(a)) || 0;
  }

  const sigCountA = new Map();
  for (const a of freeA) {
    const s = sigA(a);
    sigCountA.set(s, (sigCountA.get(s) || 0) + 1);
  }
  for (const b of freeB) {
    score += sigCountA.get(sigB(b)) || 0;
  }

  return score;
}

function chooseResponse({ adjA, adjB, n, mapAtoB, mapBtoA, userSide, node, rng }) {
  if (userSide === "A") {
    const forced = mapAtoB.get(node);
    if (forced !== undefined) return { a: node, b: forced, forced: true };

    let best = null;
    let bestScore = -Infinity;
    for (let b = 0; b < n; b++) {
      if (mapBtoA.has(b)) continue;
      if (!canExtend(adjA, adjB, mapAtoB, mapBtoA, node, b)) continue;
      const tmpAtoB = new Map(mapAtoB);
      const tmpBtoA = new Map(mapBtoA);
      tmpAtoB.set(node, b);
      tmpBtoA.set(b, node);
      const s = countMatches(adjA, adjB, tmpAtoB, tmpBtoA, n) + rng() * 0.01;
      if (s > bestScore) {
        bestScore = s;
        best = b;
      }
    }
    if (best === null) return null;
    return { a: node, b: best, forced: false };
  }

  const forced = mapBtoA.get(node);
  if (forced !== undefined) return { a: forced, b: node, forced: true };

  let best = null;
  let bestScore = -Infinity;
  for (let a = 0; a < n; a++) {
    if (mapAtoB.has(a)) continue;
    if (!canExtend(adjA, adjB, mapAtoB, mapBtoA, a, node)) continue;
    const tmpAtoB = new Map(mapAtoB);
    const tmpBtoA = new Map(mapBtoA);
    tmpAtoB.set(a, node);
    tmpBtoA.set(node, a);
    const s = countMatches(adjA, adjB, tmpAtoB, tmpBtoA, n) + rng() * 0.01;
    if (s > bestScore) {
      bestScore = s;
      best = a;
    }
  }
  if (best === null) return null;
  return { a: best, b: node, forced: false };
}

function renderGraph(svg, adj, pos, opts) {
  const {
    n,
    mappedSet,
    last,
    ai,
    onPick,
  } = opts;

  svg.setAttribute("viewBox", "0 0 1000 1000");
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");

  const edges = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (adj[i][j]) edges.push([i, j]);
    }
  }

  const edgeG = document.createElementNS("http://www.w3.org/2000/svg", "g");
  edgeG.setAttribute("aria-hidden", "true");

  for (const [i, j] of edges) {
    const l = document.createElementNS("http://www.w3.org/2000/svg", "line");
    l.classList.add("edge");
    l.setAttribute("x1", pos[i].x.toFixed(2));
    l.setAttribute("y1", pos[i].y.toFixed(2));
    l.setAttribute("x2", pos[j].x.toFixed(2));
    l.setAttribute("y2", pos[j].y.toFixed(2));
    edgeG.appendChild(l);
  }

  const nodeG = document.createElementNS("http://www.w3.org/2000/svg", "g");
  for (let i = 0; i < n; i++) {
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g.classList.add("node");
    if (mappedSet.has(i)) g.classList.add("mapped");
    if (last === i) g.classList.add("last");
    if (ai === i) g.classList.add("ai");

    g.setAttribute("data-id", String(i));
    g.setAttribute("tabindex", "0");
    g.setAttribute("role", "button");
    g.setAttribute("aria-label", `Node ${i}`);

    const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    c.setAttribute("cx", pos[i].x.toFixed(2));
    c.setAttribute("cy", pos[i].y.toFixed(2));
    c.setAttribute("r", "32");
    g.appendChild(c);

    const t = document.createElementNS("http://www.w3.org/2000/svg", "text");
    t.setAttribute("x", pos[i].x.toFixed(2));
    t.setAttribute("y", pos[i].y.toFixed(2));
    t.textContent = String(i);
    g.appendChild(t);

    const click = () => onPick(i);
    g.addEventListener("click", click);
    g.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        click();
      }
    });

    nodeG.appendChild(g);
  }

  svg.replaceChildren(edgeG, nodeG);
}

function formatMapping(mapAtoB) {
  const pairs = [...mapAtoB.entries()].sort((x, y) => x[0] - y[0]);
  if (pairs.length === 0) return "(empty)";
  return pairs.map(([a, b]) => `${a}→${b}`).join("  ");
}

function main() {
  const ui = {
    nodes: $("#nodes"),
    p: $("#p"),
    pVal: $("#pVal"),
    rounds: $("#rounds"),
    seed: $("#seed"),
    newBtn: $("#new"),
    resetBtn: $("#reset"),
    undoBtn: $("#undo"),
    svgA: $("#svgA"),
    svgB: $("#svgB"),
    roundLabel: $("#roundLabel"),
    resultLabel: $("#resultLabel"),
    mapLabel: $("#mapLabel"),
    lastLabel: $("#lastLabel"),
  };

  const state = {
    n: 7,
    p: 0.35,
    maxRounds: 4,
    seedText: "20260412",
    rng: mulberry32(123),
    adjA: [],
    adjB: [],
    posA: [],
    posB: [],
    mapAtoB: new Map(),
    mapBtoA: new Map(),
    history: [],
    over: false,
    winner: null,
    last: { side: null, user: null, ai: null },
  };

  function syncControlsToState() {
    state.n = clamp(parseInt(ui.nodes.value, 10) || 7, 4, 10);
    state.p = clamp(parseFloat(ui.p.value) || 0.35, 0, 1);
    state.maxRounds = clamp(parseInt(ui.rounds.value, 10) || 4, 1, 6);
    state.seedText = (ui.seed.value || "").trim() || "0";
    ui.nodes.value = String(state.n);
    ui.p.value = String(state.p);
    ui.pVal.textContent = state.p.toFixed(2);
    ui.rounds.value = String(state.maxRounds);
    ui.seed.value = state.seedText;
  }

  function setResult(text, kind) {
    ui.resultLabel.textContent = text;
    ui.resultLabel.style.color =
      kind === "good" ? "var(--good)" : kind === "bad" ? "var(--bad)" : "var(--text)";
  }

  function updateStatus() {
    ui.roundLabel.textContent = `${state.history.length} / ${state.maxRounds}`;
    ui.mapLabel.textContent = formatMapping(state.mapAtoB);
    if (!state.last.side) ui.lastLabel.textContent = "-";
    else ui.lastLabel.textContent = `${state.last.side}: you ${state.last.user} | ai ${state.last.ai}`;

    if (!state.over) setResult("Playing", "neutral");
    else if (state.winner === "spoiler") setResult("You win", "good");
    else setResult("Computer wins", "bad");
  }

  function recomputeGraphs() {
    syncControlsToState();
    const seed = fnv1a32(state.seedText);
    state.rng = mulberry32(seed);
    const rngA = mulberry32(seed ^ 0xa53a9d1b);
    const rngB = mulberry32(seed ^ 0x5f4d3c1a);
    state.adjA = generateGraph(state.n, state.p, rngA);
    state.adjB = generateGraph(state.n, state.p, rngB);
    state.posA = relaxLayout(circleLayout(state.n), state.adjA, state.rng);
    state.posB = relaxLayout(circleLayout(state.n), state.adjB, state.rng);
    resetGame();
  }

  function resetGame() {
    state.mapAtoB = new Map();
    state.mapBtoA = new Map();
    state.history = [];
    state.over = false;
    state.winner = null;
    state.last = { side: null, user: null, ai: null };
    renderAll();
    updateStatus();
  }

  function rebuildFromHistory() {
    state.mapAtoB = new Map();
    state.mapBtoA = new Map();
    for (const h of state.history) {
      state.mapAtoB.set(h.a, h.b);
      state.mapBtoA.set(h.b, h.a);
    }
  }

  function renderAll() {
    const mappedA = new Set(state.mapAtoB.keys());
    const mappedB = new Set(state.mapBtoA.keys());

    const userPickA = state.last.side === "A" ? state.last.user : null;
    const userPickB = state.last.side === "B" ? state.last.user : null;
    const aiPickA = state.last.side === "B" ? state.last.ai : null;
    const aiPickB = state.last.side === "A" ? state.last.ai : null;

    renderGraph(ui.svgA, state.adjA, state.posA, {
      n: state.n,
      mappedSet: mappedA,
      last: userPickA,
      ai: aiPickA,
      onPick: (id) => onUserPick("A", id),
    });

    renderGraph(ui.svgB, state.adjB, state.posB, {
      n: state.n,
      mappedSet: mappedB,
      last: userPickB,
      ai: aiPickB,
      onPick: (id) => onUserPick("B", id),
    });
  }

  function endGame(winner) {
    state.over = true;
    state.winner = winner;
    renderAll();
    updateStatus();
  }

  function onUserPick(side, node) {
    if (state.over) return;
    if (state.history.length >= state.maxRounds) return;

    const res = chooseResponse({
      adjA: state.adjA,
      adjB: state.adjB,
      n: state.n,
      mapAtoB: state.mapAtoB,
      mapBtoA: state.mapBtoA,
      userSide: side,
      node,
      rng: state.rng,
    });

    if (!res) {
      state.last = { side, user: node, ai: null };
      endGame("spoiler");
      return;
    }

    if (!canExtend(state.adjA, state.adjB, state.mapAtoB, state.mapBtoA, res.a, res.b)) {
      state.last = { side, user: node, ai: side === "A" ? res.b : res.a };
      endGame("spoiler");
      return;
    }

    state.mapAtoB.set(res.a, res.b);
    state.mapBtoA.set(res.b, res.a);

    if (!mappingIsConsistent(state.adjA, state.adjB, state.mapAtoB)) {
      state.last = { side, user: node, ai: side === "A" ? res.b : res.a };
      endGame("spoiler");
      return;
    }

    state.history.push({ a: res.a, b: res.b, side, user: node, ai: side === "A" ? res.b : res.a });
    state.last = { side, user: node, ai: side === "A" ? res.b : res.a };

    if (state.history.length >= state.maxRounds) {
      endGame("duplicator");
      return;
    }

    renderAll();
    updateStatus();
  }

  ui.p.addEventListener("input", () => {
    ui.pVal.textContent = parseFloat(ui.p.value).toFixed(2);
  });
  ui.p.addEventListener("change", recomputeGraphs);

  ui.newBtn.addEventListener("click", recomputeGraphs);
  ui.resetBtn.addEventListener("click", resetGame);
  ui.undoBtn.addEventListener("click", () => {
    if (state.history.length === 0 || state.over) {
      if (state.over && state.history.length > 0) {
        state.over = false;
        state.winner = null;
      } else {
        return;
      }
    }
    state.history.pop();
    rebuildFromHistory();
    state.last = { side: null, user: null, ai: null };
    state.over = false;
    state.winner = null;
    renderAll();
    updateStatus();
  });

  ui.nodes.addEventListener("change", recomputeGraphs);
  ui.seed.addEventListener("change", recomputeGraphs);
  ui.seed.addEventListener("keydown", (e) => {
    if (e.key === "Enter") recomputeGraphs();
  });
  ui.rounds.addEventListener("change", () => {
    syncControlsToState();
    resetGame();
  });

  recomputeGraphs();
}

main();

