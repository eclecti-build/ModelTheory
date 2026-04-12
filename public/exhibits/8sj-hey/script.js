/* Version 2: Back-and-Forth */
(() => {
  const $ = (id) => document.getElementById(id);

  const els = {
    pair: $("pair"),
    moves: $("moves"),
    newGame: $("newGame"),
    reset: $("reset"),
    left: $("left"),
    right: $("right"),
    wires: $("wires"),
    msg: $("msg"),
    movesLeft: $("movesLeft"),
    degreeInfo: $("degreeInfo"),
  };

  const PALETTE = ["#7aa2ff", "#ff7ad1", "#7affc6", "#ffd37a", "#c07aff", "#7ad7ff"];

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash32(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function adjGet(adj, n, i, j) {
    return adj[i * n + j] === 1;
  }

  function adjSet(adj, n, i, j, v) {
    adj[i * n + j] = v ? 1 : 0;
  }

  function makeGraph(n, edges) {
    const adj = new Uint8Array(n * n);
    for (const [u, v] of edges) {
      if (u === v) continue;
      adjSet(adj, n, u, v, true);
      adjSet(adj, n, v, u, true);
    }
    const deg = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let d = 0;
      for (let j = 0; j < n; j++) d += adjGet(adj, n, i, j) ? 1 : 0;
      deg[i] = d;
    }
    return { n, adj, edges, deg };
  }

  function cycle(n) {
    const edges = [];
    for (let i = 0; i < n; i++) edges.push([i, (i + 1) % n]);
    return makeGraph(n, edges);
  }

  function path(n) {
    const edges = [];
    for (let i = 0; i < n - 1; i++) edges.push([i, i + 1]);
    return makeGraph(n, edges);
  }

  function disjointTriangles() {
    // n = 6
    const edges = [
      [0, 1],
      [1, 2],
      [2, 0],
      [3, 4],
      [4, 5],
      [5, 3],
    ];
    return makeGraph(6, edges);
  }

  function randomGraph(n, p, rng) {
    const edges = [];
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rng() < p) edges.push([i, j]);
      }
    }
    return makeGraph(n, edges);
  }

  function degreeMultiset(g) {
    return [...g.deg].sort((a, b) => a - b);
  }

  function sameDegreesButDifferent() {
    // C6 vs 2*K3, both 2-regular, triangle exists only on the right
    const left = cycle(6);
    const right = disjointTriangles();
    return { left, right };
  }

  function endpointsGiveItAway() {
    // P6 vs C6, endpoints exist only on the left
    const left = path(6);
    const right = cycle(6);
    return { left, right };
  }

  function randomVsRandom(seed) {
    const rng = mulberry32(seed);
    const n = 7;
    const pA = 0.28 + rng() * 0.16;
    const pB = 0.28 + rng() * 0.16;
    const left = randomGraph(n, pA, rng);
    const right = randomGraph(n, pB, rng);
    return { left, right };
  }

  function isConsistent(gA, gB, mapAtoB, mappedAs) {
    const n = gA.n;
    for (let i = 0; i < mappedAs.length; i++) {
      const a1 = mappedAs[i];
      const b1 = mapAtoB[a1];
      for (let j = i + 1; j < mappedAs.length; j++) {
        const a2 = mappedAs[j];
        const b2 = mapAtoB[a2];
        const eA = adjGet(gA.adj, n, a1, a2);
        const eB = adjGet(gB.adj, n, b1, b2);
        if (eA !== eB) return false;
      }
    }
    return true;
  }

  function encodeState(roundsLeft, mapAtoB, mapBtoA) {
    return `${roundsLeft}|A:${mapAtoB.join(",")}|B:${mapBtoA.join(",")}`;
  }

  function makeSolver(gA, gB) {
    const n = gA.n;
    const memo = new Map();

    function value(roundsLeft, mapAtoB, mapBtoA, mappedAs, mappedBs) {
      if (roundsLeft <= 0) return 0;
      const key = encodeState(roundsLeft, mapAtoB, mapBtoA);
      const got = memo.get(key);
      if (got != null) return got;

      let worstForDup = Infinity;

      const spoilerMoves = [];
      for (let a = 0; a < n; a++) if (mapAtoB[a] === -1) spoilerMoves.push({ side: "A", i: a });
      for (let b = 0; b < n; b++) if (mapBtoA[b] === -1) spoilerMoves.push({ side: "B", i: b });

      if (spoilerMoves.length === 0) {
        memo.set(key, 0);
        return 0;
      }

      for (const mv of spoilerMoves) {
        let bestForDup = 0;
        if (mv.side === "A") {
          const a = mv.i;
          for (let b = 0; b < n; b++) {
            if (mapBtoA[b] !== -1) continue;
            const nextAtoB = mapAtoB.slice();
            const nextBtoA = mapBtoA.slice();
            nextAtoB[a] = b;
            nextBtoA[b] = a;
            const nextMappedAs = mappedAs.concat([a]);
            const nextMappedBs = mappedBs.concat([b]);
            if (!isConsistent(gA, gB, nextAtoB, nextMappedAs)) continue;
            const sc = 1 + value(roundsLeft - 1, nextAtoB, nextBtoA, nextMappedAs, nextMappedBs);
            if (sc > bestForDup) bestForDup = sc;
            if (bestForDup === roundsLeft) break;
          }
        } else {
          const b = mv.i;
          for (let a = 0; a < n; a++) {
            if (mapAtoB[a] !== -1) continue;
            const nextAtoB = mapAtoB.slice();
            const nextBtoA = mapBtoA.slice();
            nextAtoB[a] = b;
            nextBtoA[b] = a;
            const nextMappedAs = mappedAs.concat([a]);
            const nextMappedBs = mappedBs.concat([b]);
            if (!isConsistent(gA, gB, nextAtoB, nextMappedAs)) continue;
            const sc = 1 + value(roundsLeft - 1, nextAtoB, nextBtoA, nextMappedAs, nextMappedBs);
            if (sc > bestForDup) bestForDup = sc;
            if (bestForDup === roundsLeft) break;
          }
        }

        if (bestForDup < worstForDup) worstForDup = bestForDup;
        if (worstForDup === 0) break;
      }

      const v = Number.isFinite(worstForDup) ? worstForDup : 0;
      memo.set(key, v);
      return v;
    }

    function bestResponseForMove(roundsLeft, side, idx, mapAtoB, mapBtoA, mappedAs, mappedBs) {
      let best = null;
      let bestScore = -1;

      if (side === "A") {
        const a = idx;
        for (let b = 0; b < n; b++) {
          if (mapBtoA[b] !== -1) continue;
          const nextAtoB = mapAtoB.slice();
          const nextBtoA = mapBtoA.slice();
          nextAtoB[a] = b;
          nextBtoA[b] = a;
          const nextMappedAs = mappedAs.concat([a]);
          const nextMappedBs = mappedBs.concat([b]);
          if (!isConsistent(gA, gB, nextAtoB, nextMappedAs)) continue;
          const sc = value(roundsLeft - 1, nextAtoB, nextBtoA, nextMappedAs, nextMappedBs);
          if (sc > bestScore) {
            bestScore = sc;
            best = { a, b, nextAtoB, nextBtoA, nextMappedAs, nextMappedBs };
          } else if (sc === bestScore && best) {
            // tie-break: degree match
            const da = gA.deg[a];
            const db = gB.deg[b];
            const cur = Math.abs(da - db);
            const prev = Math.abs(gA.deg[best.a] - gB.deg[best.b]);
            if (cur < prev) best = { a, b, nextAtoB, nextBtoA, nextMappedAs, nextMappedBs };
          }
        }
      } else {
        const b = idx;
        for (let a = 0; a < n; a++) {
          if (mapAtoB[a] !== -1) continue;
          const nextAtoB = mapAtoB.slice();
          const nextBtoA = mapBtoA.slice();
          nextAtoB[a] = b;
          nextBtoA[b] = a;
          const nextMappedAs = mappedAs.concat([a]);
          const nextMappedBs = mappedBs.concat([b]);
          if (!isConsistent(gA, gB, nextAtoB, nextMappedAs)) continue;
          const sc = value(roundsLeft - 1, nextAtoB, nextBtoA, nextMappedAs, nextMappedBs);
          if (sc > bestScore) {
            bestScore = sc;
            best = { a, b, nextAtoB, nextBtoA, nextMappedAs, nextMappedBs };
          } else if (sc === bestScore && best) {
            const da = gA.deg[a];
            const db = gB.deg[b];
            const cur = Math.abs(da - db);
            const prev = Math.abs(gA.deg[best.a] - gB.deg[best.b]);
            if (cur < prev) best = { a, b, nextAtoB, nextBtoA, nextMappedAs, nextMappedBs };
          }
        }
      }

      return { best, bestScore };
    }

    return { value, bestResponseForMove };
  }

  function svgClear(svg) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
  }

  function elNS(name) {
    return document.createElementNS("http://www.w3.org/2000/svg", name);
  }

  function layoutCircle(n) {
    const pts = [];
    const r = 130;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      pts.push({ x: r * Math.cos(a), y: r * Math.sin(a) });
    }
    return pts;
  }

  function drawGraph(svg, g, pebbleRounds, onClick) {
    svgClear(svg);
    const n = g.n;
    const w = 360;
    const h = 320;
    svg.setAttribute("viewBox", `${-w / 2} ${-h / 2} ${w} ${h}`);

    const pts = layoutCircle(n);

    // edges
    for (const [u, v] of g.edges) {
      const ln = elNS("line");
      ln.setAttribute("class", g.edges.length > 14 ? "edge edge--dim" : "edge");
      ln.setAttribute("x1", pts[u].x);
      ln.setAttribute("y1", pts[u].y);
      ln.setAttribute("x2", pts[v].x);
      ln.setAttribute("y2", pts[v].y);
      svg.appendChild(ln);
    }

    const nodeEls = new Array(n);

    // nodes
    for (let i = 0; i < n; i++) {
      const gNode = elNS("g");
      gNode.setAttribute("class", "node");
      gNode.dataset.idx = String(i);
      gNode.setAttribute("transform", `translate(${pts[i].x} ${pts[i].y})`);

      const c = elNS("circle");
      c.setAttribute("r", "15");
      gNode.appendChild(c);

      const t = elNS("text");
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("dominant-baseline", "central");
      t.textContent = String(i + 1);
      gNode.appendChild(t);

      const pr = pebbleRounds[i];
      if (pr >= 0) {
        const p = elNS("circle");
        p.setAttribute("class", "pebble");
        p.setAttribute("r", "18");
        p.setAttribute("stroke", PALETTE[pr % PALETTE.length]);
        gNode.appendChild(p);
      }

      gNode.addEventListener("click", (e) => {
        e.preventDefault();
        if (typeof onClick === "function") onClick(i);
      });

      svg.appendChild(gNode);
      nodeEls[i] = gNode;
    }

    return nodeEls;
  }

  function updateNodeEnabled(nodeEls, enabledMask) {
    for (let i = 0; i < nodeEls.length; i++) {
      const el = nodeEls[i];
      if (!el) continue;
      const enabled = enabledMask[i] === 1;
      el.classList.toggle("node--disabled", !enabled);
      el.style.pointerEvents = enabled ? "auto" : "none";
      el.style.opacity = enabled ? "1" : "0.62";
    }
  }

  function wireColor(round) {
    return PALETTE[round % PALETTE.length];
  }

  function drawWires(container, wiresSvg, leftNodes, rightNodes, mapAtoB, roundOfA) {
    svgClear(wiresSvg);
    const rect = container.getBoundingClientRect();
    wiresSvg.setAttribute("viewBox", `0 0 ${rect.width} ${rect.height}`);

    for (let a = 0; a < mapAtoB.length; a++) {
      const b = mapAtoB[a];
      if (b === -1) continue;
      const ln = elNS("line");
      const ra = leftNodes[a].getBoundingClientRect();
      const rb = rightNodes[b].getBoundingClientRect();
      const x1 = ra.left + ra.width / 2 - rect.left;
      const y1 = ra.top + ra.height / 2 - rect.top;
      const x2 = rb.left + rb.width / 2 - rect.left;
      const y2 = rb.top + rb.height / 2 - rect.top;
      const r = roundOfA[a];
      ln.setAttribute("x1", x1);
      ln.setAttribute("y1", y1);
      ln.setAttribute("x2", x2);
      ln.setAttribute("y2", y2);
      ln.setAttribute("stroke", wireColor(r >= 0 ? r : 0));
      ln.setAttribute("stroke-width", "2.2");
      ln.setAttribute("opacity", "0.72");
      ln.setAttribute("stroke-linecap", "round");
      wiresSvg.appendChild(ln);
    }
  }

  let gL = null;
  let gR = null;
  let solver = null;

  let totalMoves = 4;
  let movesUsed = 0;
  let gameOver = false;

  let mapLtoR = [];
  let mapRtoL = [];
  let pebbleL = [];
  let pebbleR = [];
  let mappedLs = [];
  let mappedRs = [];

  let leftNodes = [];
  let rightNodes = [];

  function setMsg(text) {
    els.msg.textContent = text;
  }

  function render() {
    leftNodes = drawGraph(els.left, gL, pebbleL, (i) => onUserMove("A", i));
    rightNodes = drawGraph(els.right, gR, pebbleR, (i) => onUserMove("B", i));

    const enabledL = new Uint8Array(gL.n);
    const enabledR = new Uint8Array(gR.n);
    for (let i = 0; i < gL.n; i++) enabledL[i] = mapLtoR[i] === -1 && !gameOver ? 1 : 0;
    for (let i = 0; i < gR.n; i++) enabledR[i] = mapRtoL[i] === -1 && !gameOver ? 1 : 0;
    updateNodeEnabled(leftNodes, enabledL);
    updateNodeEnabled(rightNodes, enabledR);

    const left = Math.max(0, totalMoves - movesUsed);
    els.movesLeft.textContent = `Moves left: ${left}`;

    const dL = degreeMultiset(gL).join(",");
    const dR = degreeMultiset(gR).join(",");
    els.degreeInfo.textContent = `Degrees: L [${dL}]  R [${dR}]`;

    queueWires();
  }

  let wiresQueued = false;
  function queueWires() {
    if (wiresQueued) return;
    wiresQueued = true;
    requestAnimationFrame(() => {
      wiresQueued = false;
      drawWires(els.left.closest(".stage"), els.wires, leftNodes, rightNodes, mapLtoR, pebbleL);
    });
  }

  function resetPebbles(keepGraphs = true) {
    movesUsed = 0;
    gameOver = false;
    mapLtoR = new Array(gL.n).fill(-1);
    mapRtoL = new Array(gR.n).fill(-1);
    pebbleL = new Array(gL.n).fill(-1);
    pebbleR = new Array(gR.n).fill(-1);
    mappedLs = [];
    mappedRs = [];
    setMsg("Your move. Click any unpebbled node on either side.");
    if (!keepGraphs) {
      // nothing
    }
    render();
  }

  function endGame(text) {
    gameOver = true;
    setMsg(text);
    render();
  }

  function onUserMove(side, idx) {
    if (gameOver) return;
    if (movesUsed >= totalMoves) return;

    if (side === "A" && mapLtoR[idx] !== -1) {
      setMsg("That node already has a pebble. Pick a fresh one.");
      return;
    }
    if (side === "B" && mapRtoL[idx] !== -1) {
      setMsg("That node already has a pebble. Pick a fresh one.");
      return;
    }

    const roundsLeft = totalMoves - movesUsed;
    const { best } = solver.bestResponseForMove(roundsLeft, side, idx, mapLtoR, mapRtoL, mappedLs, mappedRs);

    if (!best) {
      endGame("No legal answer. You win.");
      return;
    }

    movesUsed += 1;
    const roundIdx = movesUsed - 1;

    mapLtoR = best.nextAtoB;
    mapRtoL = best.nextBtoA;
    mappedLs = best.nextMappedAs;
    mappedRs = best.nextMappedBs;

    pebbleL[best.a] = roundIdx;
    pebbleR[best.b] = roundIdx;

    render();

    const left = totalMoves - movesUsed;
    if (left <= 0) {
      endGame("All moves answered. The other side wins.");
      return;
    }

    const youPicked = side === "A" ? `Left ${idx + 1}` : `Right ${idx + 1}`;
    const itPicked = side === "A" ? `Right ${best.b + 1}` : `Left ${best.a + 1}`;
    setMsg(`${youPicked} matched by ${itPicked}. Keep going.`);
  }

  function pickGraphs() {
    const kind = els.pair.value;
    if (kind === "degrees2") return sameDegreesButDifferent();
    if (kind === "endpoints") return endpointsGiveItAway();
    const seed = hash32(String(Date.now()) + "|" + navigator.userAgent);
    return randomVsRandom(seed);
  }

  function newGame() {
    totalMoves = clamp(parseInt(els.moves.value, 10) || 4, 1, 6);
    const { left, right } = pickGraphs();
    gL = left;
    gR = right;
    solver = makeSolver(gL, gR);
    resetPebbles(true);
  }

  function main() {
    els.moves.addEventListener("input", () => {
      totalMoves = clamp(parseInt(els.moves.value, 10) || 4, 1, 6);
      els.movesLeft.textContent = `Moves left: ${Math.max(0, totalMoves - movesUsed)}`;
    });
    els.newGame.addEventListener("click", newGame);
    els.reset.addEventListener("click", () => resetPebbles(true));
    els.pair.addEventListener("change", newGame);
    window.addEventListener("resize", () => queueWires(), { passive: true });

    newGame();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", main);
  } else {
    main();
  }
})();

