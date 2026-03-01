/* Version 2: Pebble Theater */
(() => {
  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

  const roundsEl = /** @type {HTMLInputElement} */ ($("#rounds"));
  const roundsValueEl = $("#roundsValue");
  const analyzeBtn = /** @type {HTMLButtonElement} */ ($("#analyzeBtn"));
  const resetGameBtn = /** @type {HTMLButtonElement} */ ($("#resetGameBtn"));
  const statusEl = $("#status");
  const moveHelpEl = $("#moveHelp");
  const pebbleListEl = $("#pebbleList");
  const logEl = $("#log");
  const autoDupEl = /** @type {HTMLInputElement} */ ($("#autoDup"));
  const showHintsEl = /** @type {HTMLInputElement} */ ($("#showHints"));

  const nAEl = /** @type {HTMLInputElement} */ ($("#nA"));
  const nBEl = /** @type {HTMLInputElement} */ ($("#nB"));
  const nAValueEl = $("#nAValue");
  const nBValueEl = $("#nBValue");
  const randABtn = /** @type {HTMLButtonElement} */ ($("#randA"));
  const randBBtn = /** @type {HTMLButtonElement} */ ($("#randB"));
  const clearABtn = /** @type {HTMLButtonElement} */ ($("#clearA"));
  const clearBBtn = /** @type {HTMLButtonElement} */ ($("#clearB"));

  const graphACanvas = /** @type {HTMLCanvasElement} */ ($("#graphA"));
  const graphBCanvas = /** @type {HTMLCanvasElement} */ ($("#graphB"));
  const matrixAEl = $("#matrixA");
  const matrixBEl = $("#matrixB");

  const COLORS = ["#ffd37a", "#84d6ff", "#c59bff", "#a3ffb3", "#ff8bd3", "#ff6b6b"];

  const DPR = () => Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * @typedef {{ n: number, adj: number[] }} Graph
   */

  /** @returns {Graph} */
  function makeGraph(n) {
    return { n, adj: Array.from({ length: n }, () => 0) };
  }

  function edgeOn(g, i, j) {
    if (i === j) return false;
    return ((g.adj[i] >>> j) & 1) === 1;
  }

  function setEdge(g, i, j, on) {
    if (i === j) return;
    const bitI = 1 << i;
    const bitJ = 1 << j;
    if (on) {
      g.adj[i] |= bitJ;
      g.adj[j] |= bitI;
    } else {
      g.adj[i] &= ~bitJ;
      g.adj[j] &= ~bitI;
    }
  }

  function clearGraph(g) {
    for (let i = 0; i < g.n; i++) g.adj[i] = 0;
  }

  function randomGraph(g, seed) {
    const rng = mulberry32(seed);
    clearGraph(g);
    const p = 0.28 + 0.32 * rng();
    for (let i = 0; i < g.n; i++) {
      for (let j = i + 1; j < g.n; j++) {
        if (rng() < p) setEdge(g, i, j, true);
      }
    }
  }

  /**
   * @typedef {{ round: number, a: number, b: number }} PebblePair
   */

  /** @typedef {{ mapAtoB: number[], mapBtoA: number[], pebbles: PebblePair[] }} State */

  /** @returns {State} */
  function freshState(nA, nB) {
    return {
      mapAtoB: Array.from({ length: nA }, () => -1),
      mapBtoA: Array.from({ length: nB }, () => -1),
      pebbles: [],
    };
  }

  /**
   * Checks adjacency preservation on pebbled vertices.
   * Injection is ensured by keeping both direction maps.
   */
  function isPartialIso(gA, gB, mapAtoB) {
    for (let a1 = 0; a1 < gA.n; a1++) {
      const b1 = mapAtoB[a1];
      if (b1 < 0) continue;
      for (let a2 = a1 + 1; a2 < gA.n; a2++) {
        const b2 = mapAtoB[a2];
        if (b2 < 0) continue;
        const ea = edgeOn(gA, a1, a2);
        const eb = edgeOn(gB, b1, b2);
        if (ea !== eb) return false;
      }
    }
    return true;
  }

  /**
   * @param {Graph} gA
   * @param {Graph} gB
   * @param {State} st
   * @param {"A"|"B"} spoilerSide
   * @param {number} spoilerV
   * @param {number} dupV
   * @returns {State | null}
   */
  function extendState(gA, gB, st, spoilerSide, spoilerV, dupV) {
    const mapAtoB = st.mapAtoB.slice();
    const mapBtoA = st.mapBtoA.slice();

    let a = -1;
    let b = -1;
    if (spoilerSide === "A") {
      a = spoilerV;
      b = dupV;
    } else {
      a = dupV;
      b = spoilerV;
    }

    if (a < 0 || b < 0) return null;
    if (a >= gA.n || b >= gB.n) return null;

    if (mapAtoB[a] !== -1 && mapAtoB[a] !== b) return null;
    if (mapBtoA[b] !== -1 && mapBtoA[b] !== a) return null;

    mapAtoB[a] = b;
    mapBtoA[b] = a;
    if (!isPartialIso(gA, gB, mapAtoB)) return null;

    return { mapAtoB, mapBtoA, pebbles: st.pebbles.slice() };
  }

  /**
   * @param {Graph} gA
   * @param {Graph} gB
   * @param {State} st
   * @param {"A"|"B"} spoilerSide
   * @param {number} spoilerV
   */
  function legalResponses(gA, gB, st, spoilerSide, spoilerV) {
    /** @type {number[]} */
    const out = [];
    const otherN = spoilerSide === "A" ? gB.n : gA.n;
    for (let w = 0; w < otherN; w++) {
      const nxt = extendState(gA, gB, st, spoilerSide, spoilerV, w);
      if (nxt) out.push(w);
    }
    return out;
  }

  function solver(gA, gB) {
    /** @type {Map<string, boolean>} */
    const memo = new Map();

    /** @param {State} st @param {number} roundsLeft */
    function dupWins(st, roundsLeft) {
      if (roundsLeft <= 0) return true;
      const key = `${roundsLeft}|${st.mapAtoB.join(",")}|${st.mapBtoA.join(",")}`;
      const hit = memo.get(key);
      if (hit !== undefined) return hit;

      for (const side of /** @type {const} */ (["A", "B"])) {
        const n = side === "A" ? gA.n : gB.n;
        for (let v = 0; v < n; v++) {
          let hasGood = false;
          const otherN = side === "A" ? gB.n : gA.n;
          for (let w = 0; w < otherN; w++) {
            const nxt = extendState(gA, gB, st, side, v, w);
            if (!nxt) continue;
            if (dupWins(nxt, roundsLeft - 1)) {
              hasGood = true;
              break;
            }
          }
          if (!hasGood) {
            memo.set(key, false);
            return false;
          }
        }
      }

      memo.set(key, true);
      return true;
    }

    /** @param {State} st @param {number} roundsLeft */
    function findSpoilerMove(st, roundsLeft) {
      if (roundsLeft <= 0) return null;
      for (const side of /** @type {const} */ (["A", "B"])) {
        const n = side === "A" ? gA.n : gB.n;
        const otherN = side === "A" ? gB.n : gA.n;
        for (let v = 0; v < n; v++) {
          let ok = false;
          for (let w = 0; w < otherN; w++) {
            const nxt = extendState(gA, gB, st, side, v, w);
            if (!nxt) continue;
            if (dupWins(nxt, roundsLeft - 1)) {
              ok = true;
              break;
            }
          }
          if (!ok) return { side, v };
        }
      }
      return null;
    }

    return { dupWins, findSpoilerMove };
  }

  function nodeLabel(i) {
    return String(i);
  }

  function formatPair(p) {
    return `r${p.round}: A${nodeLabel(p.a)} ↔ B${nodeLabel(p.b)}`;
  }

  function setStatus(s) {
    statusEl.textContent = s;
  }

  function log(line) {
    const prev = logEl.textContent || "";
    logEl.textContent = prev ? `${prev}\n${line}` : line;
    logEl.scrollTop = logEl.scrollHeight;
  }

  function clearLog() {
    logEl.textContent = "";
  }

  function renderPebbleList(st) {
    if (!st.pebbles.length) {
      pebbleListEl.textContent = "None yet.";
      return;
    }
    pebbleListEl.textContent = st.pebbles.map(formatPair).join("\n");
  }

  function buildMatrix(container, g, onToggle) {
    container.innerHTML = "";
    const n = g.n;
    container.style.gridTemplateRows = `repeat(${n + 1}, auto)`;

    for (let i = -1; i < n; i++) {
      const row = document.createElement("div");
      row.className = "cellRow";
      row.style.gridTemplateColumns = `repeat(${n + 1}, 26px)`;
      for (let j = -1; j < n; j++) {
        const cell = document.createElement("div");
        cell.className = "cell";

        if (i === -1 && j === -1) {
          cell.classList.add("lab");
          cell.textContent = "";
        } else if (i === -1 && j >= 0) {
          cell.classList.add("lab");
          cell.textContent = nodeLabel(j);
        } else if (j === -1 && i >= 0) {
          cell.classList.add("lab");
          cell.textContent = nodeLabel(i);
        } else if (i === j) {
          cell.classList.add("diag");
          cell.textContent = "·";
        } else {
          const on = edgeOn(g, i, j);
          if (on) cell.classList.add("on");
          cell.textContent = on ? "1" : "0";
          cell.addEventListener("click", () => onToggle(i, j));
        }

        row.appendChild(cell);
      }
      container.appendChild(row);
    }
  }

  function resizeCanvas(canvas) {
    const dpr = DPR();
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(2, Math.floor(rect.width * dpr));
    canvas.height = Math.max(2, Math.floor(rect.height * dpr));
  }

  /**
   * @typedef {{ x:number, y:number }} Pt
   */

  function layoutCircle(canvas, n) {
    const w = canvas.width;
    const h = canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.52;
    const r = Math.min(w, h) * 0.34;
    /** @type {Pt[]} */
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI * 0.5;
      pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
    return pts;
  }

  function drawGraph(canvas, g, st, side, hoverV) {
    /** @type {CanvasRenderingContext2D} */
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    resizeCanvas(canvas);
    const dpr = DPR();
    const w = canvas.width;
    const h = canvas.height;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#070810";
    ctx.fillRect(0, 0, w, h);

    const bg = ctx.createRadialGradient(w * 0.2, h * 0.2, 0, w * 0.2, h * 0.2, Math.max(w, h));
    bg.addColorStop(0, "rgba(120,170,255,0.08)");
    bg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const pts = layoutCircle(canvas, g.n);

    ctx.lineWidth = 1.2 * dpr;
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    for (let i = 0; i < g.n; i++) {
      for (let j = i + 1; j < g.n; j++) {
        if (!edgeOn(g, i, j)) continue;
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[j].x, pts[j].y);
        ctx.stroke();
      }
    }

    const R = 15 * dpr;
    ctx.font = `${Math.floor(12 * dpr)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let i = 0; i < g.n; i++) {
      const p = pts[i];
      const isHover = hoverV === i;

      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, R, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#05060a";
      ctx.fillText(nodeLabel(i), p.x, p.y + 0.5 * dpr);

      if (isHover) {
        ctx.strokeStyle = "rgba(255,255,255,0.55)";
        ctx.lineWidth = 2.2 * dpr;
        ctx.beginPath();
        ctx.arc(p.x, p.y, R + 4 * dpr, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    for (const pb of st.pebbles) {
      const v = side === "A" ? pb.a : pb.b;
      if (v < 0 || v >= g.n) continue;
      const p = pts[v];
      const col = COLORS[(pb.round - 1) % COLORS.length];
      ctx.strokeStyle = col;
      ctx.lineWidth = 3.2 * dpr;
      ctx.beginPath();
      ctx.arc(p.x, p.y, R + 6 * dpr, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function hitNode(canvas, g, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const dpr = DPR();
    const x = (clientX - rect.left) * dpr;
    const y = (clientY - rect.top) * dpr;
    const pts = layoutCircle(canvas, g.n);
    const R = 17 * dpr;
    for (let i = 0; i < g.n; i++) {
      const dx = x - pts[i].x;
      const dy = y - pts[i].y;
      if (dx * dx + dy * dy <= R * R) return i;
    }
    return -1;
  }

  let gA = makeGraph(Number(nAEl.value));
  let gB = makeGraph(Number(nBEl.value));
  let roundsK = Number(roundsEl.value);

  /** @type {State} */
  let st = freshState(gA.n, gB.n);
  let roundNow = 1;
  let gameOver = false;
  let hoverA = -1;
  let hoverB = -1;

  function syncLabels() {
    roundsK = Number(roundsEl.value);
    roundsValueEl.textContent = String(roundsK);
    nAValueEl.textContent = String(Number(nAEl.value));
    nBValueEl.textContent = String(Number(nBEl.value));
  }

  function resetGame(msg) {
    st = freshState(gA.n, gB.n);
    roundNow = 1;
    gameOver = false;
    clearLog();
    renderPebbleList(st);
    moveHelpEl.textContent =
      "Your turn: pick a vertex in either graph. Duplicator will answer in the other graph.";
    if (msg) setStatus(msg);
    redraw();
  }

  function rebuildMatrices() {
    buildMatrix(matrixAEl, gA, (i, j) => {
      setEdge(gA, i, j, !edgeOn(gA, i, j));
      rebuildMatrices();
      resetGame("Graphs changed. Game reset.");
    });
    buildMatrix(matrixBEl, gB, (i, j) => {
      setEdge(gB, i, j, !edgeOn(gB, i, j));
      rebuildMatrices();
      resetGame("Graphs changed. Game reset.");
    });
  }

  function redraw() {
    drawGraph(graphACanvas, gA, st, "A", hoverA);
    drawGraph(graphBCanvas, gB, st, "B", hoverB);
  }

  window.addEventListener(
    "resize",
    () => {
      redraw();
    },
    { passive: true },
  );

  function analyzeFromHere() {
    const left = Math.max(0, roundsK - (roundNow - 1));
    const { dupWins, findSpoilerMove } = solver(gA, gB);
    const win = dupWins(st, left);
    if (win) {
      setStatus(`Duplicator can survive ${left} more round(s) from here.`);
      return;
    }
    const m = findSpoilerMove(st, left);
    if (m) {
      setStatus(
        `Spoiler can force a mismatch in ${left} round(s). Try starting at ${m.side}${nodeLabel(m.v)}.`,
      );
    } else {
      setStatus(`Spoiler can win in ${left} round(s).`);
    }
  }

  function describeMove(side, v, w) {
    if (side === "A") return `Spoiler: A${nodeLabel(v)}. Duplicator: B${nodeLabel(w)}.`;
    return `Spoiler: B${nodeLabel(v)}. Duplicator: A${nodeLabel(w)}.`;
  }

  function takeMove(spoilerSide, v) {
    if (gameOver) return;
    if (roundNow > roundsK) return;

    const legal = legalResponses(gA, gB, st, spoilerSide, v);
    if (!legal.length) {
      gameOver = true;
      setStatus("No legal response. Spoiler wins.");
      log(`r${roundNow}: Spoiler plays ${spoilerSide}${nodeLabel(v)}. No response.`);
      return;
    }

    const leftAfter = roundsK - roundNow;
    let choice = legal[0];
    let winning = /** @type {number[]} */ ([]);

    if (autoDupEl.checked || showHintsEl.checked) {
      const { dupWins } = solver(gA, gB);
      for (const w of legal) {
        const nxt = extendState(gA, gB, st, spoilerSide, v, w);
        if (!nxt) continue;
        if (dupWins(nxt, leftAfter)) winning.push(w);
      }
      if (autoDupEl.checked && winning.length) choice = winning[0];
    }

    const nxt = extendState(gA, gB, st, spoilerSide, v, choice);
    if (!nxt) {
      gameOver = true;
      setStatus("Internal error: illegal extension.");
      return;
    }

    st = nxt;
    const a = spoilerSide === "A" ? v : choice;
    const b = spoilerSide === "A" ? choice : v;
    st.pebbles.push({ round: roundNow, a, b });

    log(`r${roundNow}: ${describeMove(spoilerSide, v, choice)}`);
    renderPebbleList(st);

    if (showHintsEl.checked) {
      if (winning.length) {
        moveHelpEl.textContent = `Legal responses: ${legal.map((x) => nodeLabel(x)).join(", ")}\nWinning responses: ${winning.map((x) => nodeLabel(x)).join(", ")}`;
      } else {
        moveHelpEl.textContent = `Legal responses: ${legal.map((x) => nodeLabel(x)).join(", ")}\nNo response keeps a win from here.`;
      }
    } else {
      moveHelpEl.textContent = "Move recorded.";
    }

    roundNow++;
    redraw();

    if (roundNow > roundsK) {
      gameOver = true;
      setStatus("All rounds played. Duplicator wins.");
      return;
    }

    if (autoDupEl.checked) {
      setStatus(`Round ${roundNow} of ${roundsK}. Your move.`);
    } else {
      setStatus(`Round ${roundNow} of ${roundsK}. Your move.`);
    }
  }

  function attachCanvasHandlers(canvas, side) {
    canvas.addEventListener(
      "pointermove",
      (e) => {
        const v = hitNode(canvas, side === "A" ? gA : gB, e.clientX, e.clientY);
        if (side === "A") hoverA = v;
        else hoverB = v;
        redraw();
      },
      { passive: true },
    );
    canvas.addEventListener(
      "pointerleave",
      () => {
        if (side === "A") hoverA = -1;
        else hoverB = -1;
        redraw();
      },
      { passive: true },
    );
    canvas.addEventListener(
      "pointerdown",
      (e) => {
        const g = side === "A" ? gA : gB;
        const v = hitNode(canvas, g, e.clientX, e.clientY);
        if (v >= 0) takeMove(side, v);
      },
      { passive: true },
    );
  }

  attachCanvasHandlers(graphACanvas, "A");
  attachCanvasHandlers(graphBCanvas, "B");

  roundsEl.addEventListener("input", () => {
    syncLabels();
    resetGame("Rounds changed. Game reset.");
  });

  analyzeBtn.addEventListener("click", () => {
    analyzeFromHere();
  });

  resetGameBtn.addEventListener("click", () => {
    resetGame("Game reset.");
  });

  function resetGraphSizes() {
    gA = makeGraph(Number(nAEl.value));
    gB = makeGraph(Number(nBEl.value));
    rebuildMatrices();
    resetGame("Sizes changed. Game reset.");
  }

  nAEl.addEventListener("input", () => {
    syncLabels();
    resetGraphSizes();
  });
  nBEl.addEventListener("input", () => {
    syncLabels();
    resetGraphSizes();
  });

  randABtn.addEventListener("click", () => {
    randomGraph(gA, Math.floor(Math.random() * 1e9));
    rebuildMatrices();
    resetGame("Graph A randomized. Game reset.");
  });
  randBBtn.addEventListener("click", () => {
    randomGraph(gB, Math.floor(Math.random() * 1e9));
    rebuildMatrices();
    resetGame("Graph B randomized. Game reset.");
  });
  clearABtn.addEventListener("click", () => {
    clearGraph(gA);
    rebuildMatrices();
    resetGame("Graph A cleared. Game reset.");
  });
  clearBBtn.addEventListener("click", () => {
    clearGraph(gB);
    rebuildMatrices();
    resetGame("Graph B cleared. Game reset.");
  });

  syncLabels();
  rebuildMatrices();
  resetGame("Click Analyze, or play by clicking a node.");
})();
