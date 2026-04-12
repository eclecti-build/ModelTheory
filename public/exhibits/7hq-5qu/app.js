(() => {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";
  const svgA = document.getElementById("svgA");
  const svgB = document.getElementById("svgB");
  const invA = document.getElementById("invA");
  const invB = document.getElementById("invB");
  const statusEl = document.getElementById("status");
  const logEl = document.getElementById("log");
  const scoreEl = document.getElementById("score");

  const btnNew = document.getElementById("btnNew");
  const btnUndo = document.getElementById("btnUndo");
  const btnReveal = document.getElementById("btnReveal");
  const roundsInput = document.getElementById("rounds");
  const roundsLabel = document.getElementById("roundsLabel");
  const showAll = document.getElementById("showAll");

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  }

  function shuffle(arr, rnd) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function edgeKey(i, j) {
    return `${i},${j}`;
  }

  function makeGraph(n, rnd) {
    const red = new Set();
    const blue = new Set();

    const pR = 0.18;
    const pB = 0.14;

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        if (rnd() < pR) red.add(edgeKey(i, j));
        if (rnd() < pB) blue.add(edgeKey(i, j));
      }
    }

    return { n, red, blue };
  }

  function permuteGraph(g, perm) {
    const red = new Set();
    const blue = new Set();
    for (const k of g.red) {
      const [i, j] = k.split(",").map((x) => parseInt(x, 10));
      red.add(edgeKey(perm[i], perm[j]));
    }
    for (const k of g.blue) {
      const [i, j] = k.split(",").map((x) => parseInt(x, 10));
      blue.add(edgeKey(perm[i], perm[j]));
    }
    return { n: g.n, red, blue };
  }

  function toggleRandomRedEdge(g, rnd) {
    const n = g.n;
    const i = Math.floor(rnd() * n);
    let j = Math.floor(rnd() * (n - 1));
    if (j >= i) j++;
    const k = edgeKey(i, j);
    if (g.red.has(k)) g.red.delete(k);
    else g.red.add(k);
    return { i, j, kind: "red" };
  }

  function countEdges(set) {
    return set.size;
  }

  function outDeg(set, n) {
    const d = Array(n).fill(0);
    for (const k of set) {
      const [i] = k.split(",").map((x) => parseInt(x, 10));
      d[i]++;
    }
    return d;
  }

  function inDeg(set, n) {
    const d = Array(n).fill(0);
    for (const k of set) {
      const [, j] = k.split(",").map((x) => parseInt(x, 10));
      d[j]++;
    }
    return d;
  }

  function invString(g) {
    const rOut = outDeg(g.red, g.n);
    const bOut = outDeg(g.blue, g.n);
    const rIn = inDeg(g.red, g.n);
    const bIn = inDeg(g.blue, g.n);
    const fmt = (a) => a.slice().sort((x, y) => x - y).join(",");
    return `red ${countEdges(g.red)}  blue ${countEdges(g.blue)}  out(${fmt(rOut)})`;
  }

  function hasEdge(g, kind, i, j) {
    const set = kind === "red" ? g.red : g.blue;
    return set.has(edgeKey(i, j));
  }

  function pickBestResponse({ gA, gB, fromPick, pairs, usedOther, rnd }) {
    // Pairs: array of {a,b} mapping (A index <-> B index).
    // fromPick is either in A or B. We choose a node in the other town.
    const otherN = fromPick.side === "A" ? gB.n : gA.n;
    const candidates = [];
    for (let x = 0; x < otherN; x++) {
      if (usedOther.has(x)) continue;
      candidates.push(x);
    }
    if (!candidates.length) candidates.push(Math.floor(rnd() * otherN));

    let best = candidates[0];
    let bestScore = Infinity;

    for (const cand of candidates) {
      const aNew = fromPick.side === "A" ? fromPick.node : cand;
      const bNew = fromPick.side === "A" ? cand : fromPick.node;

      let mismatches = 0;
      for (const p of pairs) {
        const aOld = p.a;
        const bOld = p.b;
        for (const kind of ["red", "blue"]) {
          if (hasEdge(gA, kind, aNew, aOld) !== hasEdge(gB, kind, bNew, bOld)) mismatches++;
          if (hasEdge(gA, kind, aOld, aNew) !== hasEdge(gB, kind, bOld, bNew)) mismatches++;
        }
      }

      if (mismatches < bestScore) {
        bestScore = mismatches;
        best = cand;
      }
    }

    return { node: best, mismatches: bestScore };
  }

  function checkPartialIso(gA, gB, pairs) {
    // returns null if OK, else witness
    for (let i = 0; i < pairs.length; i++) {
      for (let j = 0; j < pairs.length; j++) {
        const a1 = pairs[i].a;
        const a2 = pairs[j].a;
        const b1 = pairs[i].b;
        const b2 = pairs[j].b;
        for (const kind of ["red", "blue"]) {
          const eA = hasEdge(gA, kind, a1, a2);
          const eB = hasEdge(gB, kind, b1, b2);
          if (eA !== eB) {
            return { i, j, kind, dir: "forward", a1, a2, b1, b2, eA, eB };
          }
        }
      }
    }
    return null;
  }

  function layout(n) {
    const pts = [];
    const R = 88;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2 - Math.PI / 2;
      pts.push({ x: Math.cos(t) * R, y: Math.sin(t) * R });
    }
    return pts;
  }

  function quadPath(a, b, bend) {
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = (-dy / len) * bend;
    const ny = (dx / len) * bend;
    const cx = mx + nx;
    const cy = my + ny;
    return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} Q ${cx.toFixed(2)} ${cy.toFixed(
      2
    )} ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
  }

  function renderGraph({ svg, g, picks, focus, showAllEdges, badNodes }) {
    svg.replaceChildren();
    const pts = layout(g.n);

    const edgesG = svgEl("g");
    const nodesG = svgEl("g");

    const shouldShowEdge = (i, j) => {
      if (showAllEdges) return true;
      if (focus == null) return false;
      return i === focus || j === focus || picks.has(i) || picks.has(j);
    };

    function addEdges(kind, set, cls) {
      for (const k of set) {
        const [i, j] = k.split(",").map((x) => parseInt(x, 10));
        if (!shouldShowEdge(i, j)) continue;
        const a = pts[i];
        const b = pts[j];
        const bend = i < j ? 18 : -18;
        const p = svgEl("path", {
          d: quadPath(a, b, bend),
          class: `edge ${cls}`,
          "data-i": i,
          "data-j": j,
          "data-kind": kind,
        });
        p.style.strokeWidth = showAllEdges ? "1.6" : "2.0";
        edgesG.appendChild(p);
      }
    }

    addEdges("red", g.red, "red");
    addEdges("blue", g.blue, "blue");
    svg.appendChild(edgesG);
    svg.appendChild(nodesG);

    for (let i = 0; i < g.n; i++) {
      const p = pts[i];
      const grp = svgEl("g", { class: "node", "data-node": i, tabindex: "0" });
      const isPickA = picks.has(i) && picks.get(i) === "pickA";
      const isPickB = picks.has(i) && picks.get(i) === "pickB";
      const isBad = badNodes.has(i);
      if (isPickA) grp.classList.add("pickA");
      if (isPickB) grp.classList.add("pickB");
      if (isBad) grp.classList.add("bad");

      const c = svgEl("circle", { cx: p.x, cy: p.y, r: 15.8 });
      const t = svgEl("text", { x: p.x, y: p.y });
      t.textContent = String(i + 1);
      grp.appendChild(c);
      grp.appendChild(t);
      nodesG.appendChild(grp);
    }

    // hover effects
    svg.onpointermove = (e) => {
      const target = e.target.closest?.(".node");
      for (const n of svg.querySelectorAll(".node.hover")) n.classList.remove("hover");
      if (target) target.classList.add("hover");
    };
    svg.onpointerleave = () => {
      for (const n of svg.querySelectorAll(".node.hover")) n.classList.remove("hover");
    };
  }

  const game = {
    seed: 0,
    rnd: null,
    gA: null,
    gB: null,
    diff: null,
    maxRounds: 7,
    over: false,
    pairs: [], // array of {a,b, by: "you" | "me", side: "A"|"B"}
    lastPick: null, // {side, node} pending response
  };

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function clearLog() {
    logEl.replaceChildren();
  }

  function addLogLine(text) {
    const li = document.createElement("li");
    li.textContent = text;
    logEl.appendChild(li);
  }

  function updateScore() {
    const r = game.pairs.length;
    scoreEl.textContent = `round ${r} / ${game.maxRounds}`;
  }

  function picksMapFor(side) {
    const m = new Map(); // node -> class
    for (const p of game.pairs) {
      if (side === "A") m.set(p.a, "pickA");
      if (side === "B") m.set(p.b, "pickB");
    }
    return m;
  }

  function usedSetFor(side) {
    const s = new Set();
    for (const p of game.pairs) s.add(side === "A" ? p.a : p.b);
    return s;
  }

  function refresh(bad = null) {
    const picksA = picksMapFor("A");
    const picksB = picksMapFor("B");
    const showEdges = showAll.checked;
    const focusA = game.lastPick?.side === "A" ? game.lastPick.node : null;
    const focusB = game.lastPick?.side === "B" ? game.lastPick.node : null;

    const badA = new Set();
    const badB = new Set();
    if (bad) {
      badA.add(bad.a1);
      badA.add(bad.a2);
      badB.add(bad.b1);
      badB.add(bad.b2);
    }

    renderGraph({
      svg: svgA,
      g: game.gA,
      picks: picksA,
      focus: focusA,
      showAllEdges: showEdges,
      badNodes: badA,
    });
    renderGraph({
      svg: svgB,
      g: game.gB,
      picks: picksB,
      focus: focusB,
      showAllEdges: showEdges,
      badNodes: badB,
    });
    updateScore();
  }

  function newGame() {
    const seed = (Math.random() * 1e9) | 0;
    game.seed = seed;
    game.rnd = mulberry32(seed);
    game.maxRounds = parseInt(roundsInput.value, 10);
    game.over = false;
    game.pairs = [];
    game.lastPick = null;

    const n = 12;
    const base = makeGraph(n, game.rnd);
    const perm = shuffle(
      Array.from({ length: n }, (_, i) => i),
      game.rnd
    );
    const twin = permuteGraph(base, perm);
    const diff = toggleRandomRedEdge(twin, game.rnd); // guaranteed edge-count mismatch

    game.gA = base;
    game.gB = twin;
    game.diff = diff;

    invA.textContent = `${n} nodes`;
    invB.textContent = `${n} nodes`;

    clearLog();
    updateScore();
    setStatus("Click any node in either town to start.");
    refresh();
  }

  function endGame(text) {
    game.over = true;
    setStatus(text);
  }

  function doMove(side, node) {
    if (game.over) return;
    if (!game.lastPick) {
      game.lastPick = { side, node };
      setStatus(`You picked ${label(side, node)}. Now I reply.`);
      refresh();
      window.setTimeout(() => reply(), 130);
      return;
    }
  }

  function label(side, node) {
    return `${side}#${node + 1}`;
  }

  function reply() {
    if (!game.lastPick || game.over) return;
    const from = game.lastPick;

    const usedOther = usedSetFor(from.side === "A" ? "B" : "A");
    const usedFrom = usedSetFor(from.side);
    if (usedFrom.has(from.node)) {
      setStatus(`You already used ${label(from.side, from.node)}. Pick a new node.`);
      game.lastPick = null;
      refresh();
      return;
    }

    const pairs = game.pairs.map((p) => ({ a: p.a, b: p.b }));
    const best = pickBestResponse({
      gA: game.gA,
      gB: game.gB,
      fromPick: from,
      pairs,
      usedOther,
      rnd: game.rnd,
    });

    let a, b;
    if (from.side === "A") {
      a = from.node;
      b = best.node;
    } else {
      a = best.node;
      b = from.node;
    }

    game.pairs.push({ a, b, by: "me", side: from.side });
    addLogLine(`${game.pairs.length}. you: ${label(from.side, from.node)}  me: ${label(from.side === "A" ? "B" : "A", best.node)}`);

    const witness = checkPartialIso(game.gA, game.gB, game.pairs);
    game.lastPick = null;
    if (witness) {
      refresh(witness);
      endGame(
        `You win. The mapping breaks on a ${witness.kind} edge between A#${witness.a1 + 1} and A#${witness.a2 + 1}.`
      );
      addLogLine("Mismatch found. Game over.");
      return;
    }

    if (game.pairs.length >= game.maxRounds) {
      refresh();
      endGame("I win. You ran out of rounds.");
      addLogLine("No mismatch forced within the round limit.");
      return;
    }

    refresh();
    setStatus("Your turn. Click any unused node in either town.");
  }

  function undo() {
    if (game.over) {
      game.over = false;
    }
    if (game.pairs.length === 0) {
      game.lastPick = null;
      setStatus("Nothing to undo.");
      refresh();
      return;
    }
    game.pairs.pop();
    while (logEl.lastChild) logEl.removeChild(logEl.lastChild);
    game.lastPick = null;
    setStatus("Undid the last round. Keep going.");
    refresh();
  }

  function reveal() {
    if (!game.gA || !game.gB) return;
    const d = game.diff;
    const msg = `One red edge was toggled in Town B at B#${d.i + 1} -> B#${d.j + 1}.`;
    addLogLine(`reveal: ${msg}`);
    setStatus(msg);
    refresh();
  }

  function wire(svg, side) {
    svg.addEventListener("click", (e) => {
      const nodeEl = e.target.closest?.(".node");
      if (!nodeEl) return;
      const node = parseInt(nodeEl.getAttribute("data-node"), 10);
      doMove(side, node);
    });

    svg.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const nodeEl = e.target.closest?.(".node");
      if (!nodeEl) return;
      e.preventDefault();
      const node = parseInt(nodeEl.getAttribute("data-node"), 10);
      doMove(side, node);
    });
  }

  btnNew.addEventListener("click", newGame);
  btnUndo.addEventListener("click", undo);
  btnReveal.addEventListener("click", reveal);

  roundsInput.addEventListener("input", () => {
    roundsLabel.textContent = roundsInput.value;
  });
  roundsInput.addEventListener("change", () => {
    game.maxRounds = parseInt(roundsInput.value, 10);
    updateScore();
  });
  showAll.addEventListener("change", () => refresh());

  wire(svgA, "A");
  wire(svgB, "B");
  roundsLabel.textContent = roundsInput.value;
  newGame();
})();

