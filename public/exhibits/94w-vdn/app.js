(() => {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";
  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

  const svgL = /** @type {SVGSVGElement} */ ($("#svgL"));
  const svgR = /** @type {SVGSVGElement} */ ($("#svgR"));
  const statusEl = $("#status");

  const btnNew = /** @type {HTMLButtonElement} */ ($("#btnNew"));
  const btnRestart = /** @type {HTMLButtonElement} */ ($("#btnRestart"));
  const btnSolve = /** @type {HTMLButtonElement} */ ($("#btnSolve"));

  const roundsEl = /** @type {HTMLInputElement} */ ($("#rounds"));
  const sizeEl = /** @type {HTMLInputElement} */ ($("#size"));
  const densityEl = /** @type {HTMLInputElement} */ ($("#density"));

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  const LS_KEY = "exhibit:94w-vdn:pebble-game:v2";
  const saved = (() => {
    try {
      const j = JSON.parse(localStorage.getItem(LS_KEY) || "null");
      return j && typeof j === "object" ? j : null;
    } catch {
      return null;
    }
  })();

  const settings = {
    rounds: clamp(Number(saved?.rounds ?? 3), 1, 5),
    size: clamp(Number(saved?.size ?? 6), 4, 7),
    density: clamp(Number(saved?.density ?? 35), 10, 80),
  };

  const persist = () => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(settings));
    } catch {}
  };

  roundsEl.value = String(settings.rounds);
  sizeEl.value = String(settings.size);
  densityEl.value = String(settings.density);

  const mulberry32 = (seed) => {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  };

  const makeGraph = (n, p, rand) => {
    /** @type {boolean[][]} */
    const adj = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const e = rand() < p;
        adj[i][j] = e;
        adj[j][i] = e;
      }
    }
    const deg = adj.map((row) => row.reduce((a, v) => a + (v ? 1 : 0), 0));
    return { n, adj, deg };
  };

  const nodePositions = (n) => {
    const pts = [];
    const r = 36;
    const cx = 50;
    const cy = 50;
    const spin = -Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const a = spin + (i / n) * Math.PI * 2;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
    return pts;
  };

  const el = (name, attrs = {}) => {
    const e = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    return e;
  };

  const clear = (node) => {
    while (node.firstChild) node.removeChild(node.firstChild);
  };

  const isPartialIso = (pairs, GL, GR) => {
    // pairs: [{l, r}] where l in GL and r in GR
    for (let i = 0; i < pairs.length; i++) {
      for (let j = i; j < pairs.length; j++) {
        const li = pairs[i].l;
        const lj = pairs[j].l;
        const ri = pairs[i].r;
        const rj = pairs[j].r;

        const eqL = li === lj;
        const eqR = ri === rj;
        if (eqL !== eqR) return false;

        const eL = GL.adj[li][lj] === true;
        const eR = GR.adj[ri][rj] === true;
        if (eL !== eR) return false;
      }
    }
    return true;
  };

  const candidatesForResponse = (pairs, spoilerSide, v, GL, GR) => {
    // spoilerSide is "L" if spoiler played in GL, otherwise "R".
    // returns list of candidate nodes in the other graph.
    const usedL = new Map(); // left vertex -> right vertex (must match if repeated)
    const usedR = new Map(); // right vertex -> left vertex
    for (const p of pairs) {
      usedL.set(p.l, p.r);
      usedR.set(p.r, p.l);
    }

    if (spoilerSide === "L") {
      // Spoiler chose v in GL, Duplicator picks u in GR.
      if (usedL.has(v)) return [usedL.get(v)];
      const out = [];
      for (let u = 0; u < GR.n; u++) {
        if (usedR.has(u)) continue;
        out.push(u);
      }
      return out;
    }

    // Spoiler chose v in GR, Duplicator picks u in GL.
    if (usedR.has(v)) return [usedR.get(v)];
    const out = [];
    for (let u = 0; u < GL.n; u++) {
      if (usedL.has(u)) continue;
      out.push(u);
    }
    return out;
  };

  const keyOfPairs = (pairs) => pairs.map((p) => `${p.l},${p.r}`).join("|");

  const solveMemo = new Map();
  const dupWins = (pairs, roundsLeft, GL, GR) => {
    const k = `${roundsLeft}::${keyOfPairs(pairs)}`;
    const hit = solveMemo.get(k);
    if (hit !== undefined) return hit;

    if (!isPartialIso(pairs, GL, GR)) {
      solveMemo.set(k, false);
      return false;
    }
    if (roundsLeft === 0) {
      solveMemo.set(k, true);
      return true;
    }

    // Duplicator wins iff for every Spoiler move, there exists a response that keeps a winning state.
    for (let v = 0; v < GL.n; v++) {
      const cands = candidatesForResponse(pairs, "L", v, GL, GR);
      let ok = false;
      for (const u of cands) {
        const next = pairs.concat([{ l: v, r: u }]);
        if (!isPartialIso(next, GL, GR)) continue;
        if (dupWins(next, roundsLeft - 1, GL, GR)) {
          ok = true;
          break;
        }
      }
      if (!ok) {
        solveMemo.set(k, false);
        return false;
      }
    }

    for (let v = 0; v < GR.n; v++) {
      const cands = candidatesForResponse(pairs, "R", v, GL, GR);
      let ok = false;
      for (const u of cands) {
        const next = pairs.concat([{ l: u, r: v }]);
        if (!isPartialIso(next, GL, GR)) continue;
        if (dupWins(next, roundsLeft - 1, GL, GR)) {
          ok = true;
          break;
        }
      }
      if (!ok) {
        solveMemo.set(k, false);
        return false;
      }
    }

    solveMemo.set(k, true);
    return true;
  };

  const bestResponse = (pairs, roundsLeftAfterThis, spoilerSide, v, GL, GR) => {
    const cands = candidatesForResponse(pairs, spoilerSide, v, GL, GR);
    const scored = [];
    for (const u of cands) {
      const next = spoilerSide === "L" ? pairs.concat([{ l: v, r: u }]) : pairs.concat([{ l: u, r: v }]);
      if (!isPartialIso(next, GL, GR)) continue;
      let w = false;
      if (roundsLeftAfterThis >= 0) w = dupWins(next, roundsLeftAfterThis, GL, GR);

      // heuristic: prefer degree matches, keeps the game "feeling" fair
      const dl = spoilerSide === "L" ? GL.deg[v] : GL.deg[u];
      const dr = spoilerSide === "L" ? GR.deg[u] : GR.deg[v];
      const degScore = -Math.abs(dl - dr);
      scored.push({ u, w, degScore });
    }

    const winners = scored.filter((s) => s.w);
    if (winners.length) {
      winners.sort((a, b) => b.degScore - a.degScore);
      return winners[0].u;
    }
    if (scored.length) {
      scored.sort((a, b) => b.degScore - a.degScore);
      return scored[0].u;
    }

    // no legal move, return something stable
    return 0;
  };

  const pebbleClass = (i) => `peb${i % 5}`;

  const renderGraph = (svg, G, pairs, side /* "L" | "R" */) => {
    clear(svg);
    const pts = nodePositions(G.n);

    const edgeGroup = el("g");
    for (let i = 0; i < G.n; i++) {
      for (let j = i + 1; j < G.n; j++) {
        if (!G.adj[i][j]) continue;
        const li = pts[i], lj = pts[j];
        edgeGroup.appendChild(
          el("line", {
            x1: li.x,
            y1: li.y,
            x2: lj.x,
            y2: lj.y,
            class: "edgeLine",
          }),
        );
      }
    }
    svg.appendChild(edgeGroup);

    /** @type {Map<number, number[]>} */
    const pebblesOn = new Map();
    for (let i = 0; i < pairs.length; i++) {
      const v = side === "L" ? pairs[i].l : pairs[i].r;
      const arr = pebblesOn.get(v) || [];
      arr.push(i);
      pebblesOn.set(v, arr);
    }

    const nodeGroup = el("g");
    for (let i = 0; i < G.n; i++) {
      const p = pts[i];
      const g = el("g");

      const circ = el("circle", {
        cx: p.x,
        cy: p.y,
        r: 4.9,
        class: `nodeCircle clickable ${pebblesOn.has(i) ? pebbleClass(pebblesOn.get(i)[0]) : ""}`.trim(),
        "data-i": i,
      });

      circ.addEventListener("pointerenter", () => circ.classList.add("hover"), { passive: true });
      circ.addEventListener("pointerleave", () => circ.classList.remove("hover"), { passive: true });
      circ.addEventListener(
        "click",
        () => {
          if (side === "L") game.spoilerMove("L", i);
          else game.spoilerMove("R", i);
        },
        { passive: true },
      );

      g.appendChild(circ);

      g.appendChild(
        el("text", {
          x: p.x,
          y: p.y,
          class: "nodeLabel",
        }),
      ).textContent = String(i + 1);

      const peb = pebblesOn.get(i);
      if (peb && peb.length) {
        g.appendChild(
          el("text", {
            x: p.x,
            y: p.y + 7.8,
            class: "pebLabel",
          }),
        ).textContent = peb.map((k) => String(k + 1)).join(",");
      }
      nodeGroup.appendChild(g);
    }
    svg.appendChild(nodeGroup);
  };

  const setStatus = (txt, tone = "neutral") => {
    if (!statusEl) return;
    statusEl.textContent = txt;
    statusEl.style.color =
      tone === "win" ? "var(--win)" : tone === "lose" ? "var(--lose)" : "var(--fg)";
  };

  const game = {
    GL: null,
    GR: null,
    pairs: [],
    roundsTotal: settings.rounds,
    over: false,

    init(seed = Math.floor(Math.random() * 1e9)) {
      const rand = mulberry32(seed);
      const n = settings.size | 0;
      const p = clamp(settings.density / 100, 0.05, 0.95);

      this.GL = makeGraph(n, p, rand);
      this.GR = makeGraph(n, p, rand);
      this.pairs = [];
      this.over = false;
      this.roundsTotal = settings.rounds | 0;
      solveMemo.clear();
      setStatus("Pick any node to start.");
      this.render();
    },

    render() {
      renderGraph(svgL, this.GL, this.pairs, "L");
      renderGraph(svgR, this.GR, this.pairs, "R");
    },

    restart() {
      this.pairs = [];
      this.over = false;
      solveMemo.clear();
      setStatus("Restarted. Pick any node to start.");
      this.render();
    },

    swapSides() {
      const t = this.GL;
      this.GL = this.GR;
      this.GR = t;
      this.pairs = this.pairs.map((p) => ({ l: p.r, r: p.l }));
      solveMemo.clear();
      setStatus("Swapped sides.");
      this.render();
    },

    undo() {
      if (!this.pairs.length) return;
      this.pairs.pop();
      this.over = false;
      solveMemo.clear();
      const left = this.roundsTotal - this.pairs.length;
      setStatus(`Undid one round. ${left} rounds left.`);
      this.render();
    },

    spoilerMove(side, v) {
      if (this.over) return;
      if (this.pairs.length >= this.roundsTotal) return;

      const rLeft = this.roundsTotal - this.pairs.length - 1;
      const GL = this.GL;
      const GR = this.GR;

      let response;
      if (side === "L") {
        response = bestResponse(this.pairs, rLeft, "L", v, GL, GR);
        this.pairs.push({ l: v, r: response });
      } else {
        response = bestResponse(this.pairs, rLeft, "R", v, GL, GR);
        this.pairs.push({ l: response, r: v });
      }

      const ok = isPartialIso(this.pairs, GL, GR);
      if (!ok) {
        this.over = true;
        setStatus("Spoiler wins. The pebbles stopped matching.", "lose");
        this.render();
        return;
      }

      if (this.pairs.length >= this.roundsTotal) {
        this.over = true;
        setStatus("Duplicator wins. You ran out of rounds.", "win");
        this.render();
        return;
      }

      setStatus(`${this.roundsTotal - this.pairs.length} rounds left. Keep going.`);
      this.render();
    },

    async solveFromStart() {
      if (this.over) {
        setStatus("Restart first if you want a clean solve.");
        return;
      }
      const roundsLeft = this.roundsTotal - this.pairs.length;
      if (this.GL.n >= 7 && roundsLeft >= 5) {
        setStatus("Solve is disabled at size 7 with 5 rounds. Lower one of them.");
        return;
      }
      setStatus("Solving. This can take a moment.");
      await new Promise((r) => requestAnimationFrame(r));
      solveMemo.clear();
      const w = dupWins(this.pairs, roundsLeft, this.GL, this.GR);
      if (w) setStatus("Duplicator can force a win from here.", "win");
      else setStatus("Spoiler can force a win from here.", "lose");
    },
  };

  const syncSettingsFromUI = () => {
    settings.rounds = clamp(Number(roundsEl.value), 1, 5);
    settings.size = clamp(Number(sizeEl.value), 4, 7);
    settings.density = clamp(Number(densityEl.value), 10, 80);

    if (settings.size >= 7 && settings.rounds >= 5) {
      settings.rounds = 4;
      roundsEl.value = "4";
      setStatus("Capped rounds at 4 for size 7.");
    } else {
      setStatus("Settings updated. Make a new pair or restart.");
    }
    persist();
    game.roundsTotal = settings.rounds | 0;
  };

  roundsEl.addEventListener("input", syncSettingsFromUI, { passive: true });
  sizeEl.addEventListener("input", syncSettingsFromUI, { passive: true });
  densityEl.addEventListener("input", syncSettingsFromUI, { passive: true });

  btnNew.addEventListener("click", () => game.init(), { passive: true });
  btnRestart.addEventListener("click", () => game.restart(), { passive: true });
  btnSolve.addEventListener("click", () => game.solveFromStart(), { passive: true });

  window.addEventListener("keydown", (ev) => {
    const k = ev.key.toLowerCase();
    if (k === "m") game.swapSides();
    if (k === "u") game.undo();
  });

  game.init();
})();
