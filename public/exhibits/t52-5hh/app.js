(() => {
  const elLeft = document.getElementById("left");
  const elRight = document.getElementById("right");
  const elPair = document.getElementById("pair");
  const elN = document.getElementById("n");
  const elR = document.getElementById("r");
  const elNew = document.getElementById("new");
  const elUndo = document.getElementById("undo");
  const elStatus = document.getElementById("status");
  const elRound = document.getElementById("round");
  const elRoundMax = document.getElementById("roundMax");
  const elPairs = document.getElementById("pairs");
  const elStatusCard = document.getElementById("statusCard");

  const NS = "http://www.w3.org/2000/svg";

  function clampInt(v, lo, hi) {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return lo;
    return Math.max(lo, Math.min(hi, n));
  }

  function hsl(h, s, l, a = 1) {
    return `hsla(${h} ${s}% ${l}% / ${a})`;
  }

  function pebbleColor(i) {
    const h = (210 + i * 47) % 360;
    return hsl(h, 90, 62, 1);
  }

  function makeGraph(n) {
    const g = Array.from({ length: n }, () => new Uint8Array(n));
    return g;
  }

  function addEdge(g, i, j) {
    if (i === j) return;
    g[i][j] = 1;
    g[j][i] = 1;
  }

  function hasEdge(g, i, j) {
    return g[i][j] === 1;
  }

  function degree(g, i) {
    let d = 0;
    const row = g[i];
    for (let j = 0; j < row.length; j++) d += row[j];
    return d;
  }

  function cycleGraph(n) {
    const g = makeGraph(n);
    for (let i = 0; i < n; i++) addEdge(g, i, (i + 1) % n);
    return g;
  }

  function pathGraph(n) {
    const g = makeGraph(n);
    for (let i = 0; i < n - 1; i++) addEdge(g, i, i + 1);
    return g;
  }

  function clawGraph(n) {
    const g = makeGraph(n);
    // K1,3 on vertices 0..3, rest isolated
    addEdge(g, 0, 1);
    addEdge(g, 0, 2);
    addEdge(g, 0, 3);
    return g;
  }

  function triangleGraph(n) {
    const g = makeGraph(n);
    addEdge(g, 0, 1);
    addEdge(g, 1, 2);
    addEdge(g, 2, 0);
    return g;
  }

  function twoTrianglesGraph(n) {
    const g = makeGraph(n);
    if (n >= 3) {
      addEdge(g, 0, 1);
      addEdge(g, 1, 2);
      addEdge(g, 2, 0);
    }
    if (n >= 6) {
      addEdge(g, 3, 4);
      addEdge(g, 4, 5);
      addEdge(g, 5, 3);
    } else if (n === 5) {
      // second triangle shares one vertex with isolated to keep size fixed but different feel
      addEdge(g, 2, 3);
      addEdge(g, 3, 4);
      addEdge(g, 4, 2);
    }
    return g;
  }

  function trianglePlusPathGraph(n) {
    const g = makeGraph(n);
    addEdge(g, 0, 1);
    addEdge(g, 1, 2);
    addEdge(g, 2, 0);
    const start = 3;
    for (let i = start; i < n - 1; i++) addEdge(g, i, i + 1);
    return g;
  }

  function randomGraph(n, p, rng) {
    const g = makeGraph(n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rng() < p) addEdge(g, i, j);
      }
    }
    return g;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function sameUpTo(g1, g2) {
    if (g1.length !== g2.length) return false;
    const n = g1.length;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (g1[i][j] !== g2[i][j]) return false;
      }
    }
    return true;
  }

  function buildPair(kind, n) {
    const now = Date.now();
    const rngA = mulberry32((now ^ (n * 99991)) >>> 0);
    const rngB = mulberry32((now ^ (n * 31337) ^ 0xa5a5a5a5) >>> 0);

    if (kind === "cycle_path") return [cycleGraph(n), pathGraph(n)];
    if (kind === "claw_triangle") return [clawGraph(n), triangleGraph(n)];
    if (kind === "two_triangles_triangle_path") return [twoTrianglesGraph(n), trianglePlusPathGraph(n)];
    if (kind === "random") {
      let a = randomGraph(n, 0.33, rngA);
      let b = randomGraph(n, 0.33, rngB);
      let tries = 0;
      while (tries++ < 6 && sameUpTo(a, b)) b = randomGraph(n, 0.33, rngB);
      return [a, b];
    }
    return [cycleGraph(n), pathGraph(n)];
  }

  function computePositions(n) {
    const cx = 500;
    const cy = 350;
    const r = 250;
    const positions = [];
    const phase = -Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const a = phase + (i * Math.PI * 2) / n;
      positions.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
    return positions;
  }

  function clearSvg(svg) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
  }

  function svgEl(name, attrs = {}) {
    const e = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    return e;
  }

  function renderGraph(svg, g, positions, pebblesForVertex, enabled) {
    clearSvg(svg);
    const n = g.length;

    // edges
    const eg = svgEl("g");
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!hasEdge(g, i, j)) continue;
        const a = positions[i];
        const b = positions[j];
        eg.appendChild(
          svgEl("line", {
            x1: a.x,
            y1: a.y,
            x2: b.x,
            y2: b.y,
            class: "e",
          })
        );
      }
    }
    svg.appendChild(eg);

    // nodes
    const ng = svgEl("g");
    for (let i = 0; i < n; i++) {
      const p = positions[i];
      const node = svgEl("g", { class: "node", "data-idx": i, tabindex: enabled ? 0 : -1 });
      const r0 = 20;
      node.appendChild(svgEl("circle", { cx: p.x, cy: p.y, r: r0 }));
      node.appendChild(
        svgEl("text", {
          x: p.x,
          y: p.y + 5,
          "text-anchor": "middle",
        })
      );
      node.lastChild.textContent = String(i + 1);

      const info = pebblesForVertex[i];
      if (info) {
        const ring = svgEl("circle", {
          cx: p.x,
          cy: p.y,
          r: r0 + 10,
          class: "pebbleRing",
          stroke: pebbleColor(info.last),
        });
        ng.appendChild(ring);

        const t = svgEl("text", {
          x: p.x + 26,
          y: p.y - 18,
          class: "pebbleText",
        });
        const suffix = info.count > 1 ? `+${info.count - 1}` : "";
        t.textContent = `#${info.last}${suffix ? " " + suffix : ""}`;
        ng.appendChild(t);
      }

      ng.appendChild(node);
    }
    svg.appendChild(ng);
  }

  function pebblesIndex(pairs, n, side) {
    // side 0 uses .a, side 1 uses .b
    const map = Array.from({ length: n }, () => null);
    for (let i = 0; i < pairs.length; i++) {
      const v = side === 0 ? pairs[i].a : pairs[i].b;
      if (v == null) continue;
      const idx = v;
      const peb = i + 1;
      if (!map[idx]) map[idx] = { last: peb, count: 1 };
      else {
        map[idx].last = Math.max(map[idx].last, peb);
        map[idx].count += 1;
      }
    }
    return map;
  }

  function isPartialIso(pairs, leftG, rightG) {
    for (let i = 0; i < pairs.length; i++) {
      const ai = pairs[i].a;
      const bi = pairs[i].b;
      if (ai == null || bi == null) return false;
      for (let j = 0; j < pairs.length; j++) {
        const aj = pairs[j].a;
        const bj = pairs[j].b;
        if (aj == null || bj == null) return false;
        const eqL = ai === aj;
        const eqR = bi === bj;
        if (eqL !== eqR) return false;
        const adjL = hasEdge(leftG, ai, aj);
        const adjR = hasEdge(rightG, bi, bj);
        if (adjL !== adjR) return false;
      }
    }
    return true;
  }

  function findResponseForLeftPick(pairs, leftG, rightG, aNew) {
    const n = leftG.length;
    const degA = degree(leftG, aNew);
    const candidates = [];
    for (let bNew = 0; bNew < n; bNew++) {
      let ok = true;
      for (let i = 0; i < pairs.length; i++) {
        const ai = pairs[i].a;
        const bi = pairs[i].b;
        const eqL = aNew === ai;
        const eqR = bNew === bi;
        if (eqL !== eqR) {
          ok = false;
          break;
        }
        const adjL = hasEdge(leftG, aNew, ai);
        const adjR = hasEdge(rightG, bNew, bi);
        if (adjL !== adjR) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      const degB = degree(rightG, bNew);
      candidates.push({ b: bNew, score: Math.abs(degA - degB) });
    }
    candidates.sort((x, y) => x.score - y.score);
    if (candidates.length === 0) return null;
    const bestScore = candidates[0].score;
    const best = candidates.filter((c) => c.score === bestScore);
    return best[Math.floor(Math.random() * best.length)].b;
  }

  function findResponseForRightPick(pairs, leftG, rightG, bNew) {
    const n = rightG.length;
    const degB = degree(rightG, bNew);
    const candidates = [];
    for (let aNew = 0; aNew < n; aNew++) {
      let ok = true;
      for (let i = 0; i < pairs.length; i++) {
        const ai = pairs[i].a;
        const bi = pairs[i].b;
        const eqR = bNew === bi;
        const eqL = aNew === ai;
        if (eqL !== eqR) {
          ok = false;
          break;
        }
        const adjR = hasEdge(rightG, bNew, bi);
        const adjL = hasEdge(leftG, aNew, ai);
        if (adjL !== adjR) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      const degA = degree(leftG, aNew);
      candidates.push({ a: aNew, score: Math.abs(degA - degB) });
    }
    candidates.sort((x, y) => x.score - y.score);
    if (candidates.length === 0) return null;
    const bestScore = candidates[0].score;
    const best = candidates.filter((c) => c.score === bestScore);
    return best[Math.floor(Math.random() * best.length)].a;
  }

  const game = {
    n: 7,
    roundsMax: 4,
    leftG: makeGraph(7),
    rightG: makeGraph(7),
    pos: computePositions(7),
    pairs: [],
    ended: false,
    winner: null, // "spoiler" | "duplicator"
    kind: "cycle_path",
  };

  function uiRoundsText() {
    elRound.textContent = String(game.pairs.length);
    elRoundMax.textContent = String(game.roundsMax);
  }

  function setStatus(text, isFail = false) {
    elStatus.textContent = text;
    if (isFail) elStatusCard.classList.add("fail");
    else elStatusCard.classList.remove("fail");
  }

  function renderPairs() {
    elPairs.textContent = "";
    if (game.pairs.length === 0) {
      const d = document.createElement("div");
      d.className = "small";
      d.textContent = "No pebbles yet.";
      elPairs.appendChild(d);
      return;
    }
    for (let i = 0; i < game.pairs.length; i++) {
      const p = game.pairs[i];
      const row = document.createElement("div");
      row.className = "pairRow";
      const badge = document.createElement("div");
      badge.className = "badge";
      badge.style.background = pebbleColor(i + 1);
      badge.textContent = String(i + 1);
      const txt = document.createElement("div");
      txt.className = "pairText";
      const a = p.a == null ? "?" : String(p.a + 1);
      const b = p.b == null ? "?" : String(p.b + 1);
      const who = p.spoilerSide === 0 ? "you picked left" : "you picked right";
      txt.textContent = `${who}: ${a} ↔ ${b}`;
      row.appendChild(badge);
      row.appendChild(txt);
      elPairs.appendChild(row);
    }
  }

  function render() {
    const leftPeb = pebblesIndex(game.pairs, game.n, 0);
    const rightPeb = pebblesIndex(game.pairs, game.n, 1);
    const enabled = !game.ended && game.pairs.length < game.roundsMax;
    renderGraph(elLeft, game.leftG, game.pos, leftPeb, enabled);
    renderGraph(elRight, game.rightG, game.pos, rightPeb, enabled);
    renderPairs();
    uiRoundsText();
    elUndo.disabled = game.pairs.length === 0;
  }

  function endGame(winner, text) {
    game.ended = true;
    game.winner = winner;
    setStatus(text, winner === "spoiler");
    render();
  }

  function afterMove() {
    if (!isPartialIso(game.pairs, game.leftG, game.rightG)) {
      endGame("spoiler", "The mapping broke. You win.");
      return;
    }
    if (game.pairs.length >= game.roundsMax) {
      endGame("duplicator", "Duplicator survived all rounds. You lose.");
      return;
    }
    setStatus("Pick a node on either side for the next round.");
    render();
  }

  function spoilerPick(side, idx) {
    if (game.ended) return;
    if (game.pairs.length >= game.roundsMax) return;

    if (side === 0) {
      const b = findResponseForLeftPick(game.pairs, game.leftG, game.rightG, idx);
      if (b == null) {
        game.pairs.push({ a: idx, b: null, spoilerSide: 0 });
        endGame("spoiler", "No reply preserves edges. You win.");
        return;
      }
      game.pairs.push({ a: idx, b, spoilerSide: 0 });
      setStatus(`Round ${game.pairs.length}: you picked left ${idx + 1}. Duplicator picked right ${b + 1}.`);
      afterMove();
      return;
    }

    const a = findResponseForRightPick(game.pairs, game.leftG, game.rightG, idx);
    if (a == null) {
      game.pairs.push({ a: null, b: idx, spoilerSide: 1 });
      endGame("spoiler", "No reply preserves edges. You win.");
      return;
    }
    game.pairs.push({ a, b: idx, spoilerSide: 1 });
    setStatus(`Round ${game.pairs.length}: you picked right ${idx + 1}. Duplicator picked left ${a + 1}.`);
    afterMove();
  }

  function newGame() {
    game.kind = elPair.value;
    game.n = clampInt(elN.value, 5, 11);
    game.roundsMax = clampInt(elR.value, 1, 7);
    const [a, b] = buildPair(game.kind, game.n);
    game.leftG = a;
    game.rightG = b;
    game.pos = computePositions(game.n);
    game.pairs = [];
    game.ended = false;
    game.winner = null;
    elRoundMax.textContent = String(game.roundsMax);
    setStatus("Pick a node on either side for round 1.");
    render();
  }

  function undo() {
    if (game.pairs.length === 0) return;
    if (game.ended) {
      game.ended = false;
      game.winner = null;
    }
    game.pairs.pop();
    setStatus(game.pairs.length === 0 ? "Pick a node on either side for round 1." : "Pick a node on either side for the next round.");
    render();
  }

  function onSvgClick(side, e) {
    const target = e.target;
    if (!(target instanceof Element)) return;
    const node = target.closest(".node");
    if (!node) return;
    const idx = clampInt(node.getAttribute("data-idx"), 0, game.n - 1);
    spoilerPick(side, idx);
  }

  function attach() {
    elLeft.addEventListener("click", (e) => onSvgClick(0, e));
    elRight.addEventListener("click", (e) => onSvgClick(1, e));
    elNew.addEventListener("click", () => newGame());
    elUndo.addEventListener("click", () => undo());

    const sync = () => {
      // keep text in sync with slider values
      game.n = clampInt(elN.value, 5, 11);
      game.roundsMax = clampInt(elR.value, 1, 7);
      elRoundMax.textContent = String(game.roundsMax);
    };
    elN.addEventListener("input", sync);
    elR.addEventListener("input", sync);
    elPair.addEventListener("change", () => {});

    window.addEventListener("keydown", (e) => {
      const t = e.target;
      const tag = t && t instanceof Element ? t.tagName : "";
      const inControl = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || tag === "BUTTON";
      if (inControl) return;
      if (e.key === "Escape") {
        e.preventDefault();
        newGame();
      }
      if (e.key === "Backspace") {
        e.preventDefault();
        undo();
      }
    });
  }

  attach();
  newGame();
})();

