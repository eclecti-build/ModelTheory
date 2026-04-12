(() => {
  "use strict";

  const el = {
    rounds: document.getElementById("rounds"),
    roundsOut: document.getElementById("roundsOut"),
    size: document.getElementById("size"),
    sizeOut: document.getElementById("sizeOut"),
    difficulty: document.getElementById("difficulty"),
    btnNew: document.getElementById("new"),
    btnRestart: document.getElementById("restart"),
    svgA: document.getElementById("svgA"),
    svgB: document.getElementById("svgB"),
    history: document.getElementById("history"),
    promptLine: document.getElementById("promptLine"),
    verdict: document.getElementById("verdict"),
    badge: document.getElementById("badge"),
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function seedFromString(s) {
    let x = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      x ^= s.charCodeAt(i);
      x = Math.imul(x, 16777619);
    }
    return x >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a += 0x6d2b79f5;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const TYPE_COUNT = 3;

  function makeRng(salt) {
    const base = (Date.now() & 0xffffffff) ^ seedFromString("d3q-i8w") ^ seedFromString(String(salt));
    return mulberry32(base >>> 0);
  }

  function randInt(rng, a, b) {
    return a + Math.floor(rng() * (b - a + 1));
  }

  function pick(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  function makeAdj(n) {
    const adj = new Array(n);
    for (let i = 0; i < n; i++) {
      adj[i] = new Array(n).fill(false);
    }
    return adj;
  }

  function hasEdge(g, i, j) {
    return g.adj[i][j] === true;
  }

  function genGraph(n, rng, density) {
    const g = {
      n,
      type: new Array(n),
      adj: makeAdj(n),
      pos: new Array(n),
    };

    for (let i = 0; i < n; i++) g.type[i] = randInt(rng, 0, TYPE_COUNT - 1);

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const on = rng() < density;
        g.adj[i][j] = on;
        g.adj[j][i] = on;
      }
    }

    const cx = 50;
    const cy = 50;
    const r = 36;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const rr = r + (rng() - 0.5) * 6;
      g.pos[i] = { x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr };
    }

    return g;
  }

  function checkPartialIso(A, B, pairs) {
    for (const p of pairs) {
      if (A.type[p.a] !== B.type[p.b]) return { ok: false, why: "Types do not match." };
    }
    for (let i = 0; i < pairs.length; i++) {
      for (let j = i + 1; j < pairs.length; j++) {
        const pa = pairs[i].a;
        const pb = pairs[i].b;
        const qa = pairs[j].a;
        const qb = pairs[j].b;
        if (hasEdge(A, pa, qa) !== hasEdge(B, pb, qb)) {
          return { ok: false, why: "An edge mismatch showed up inside the chosen pairs." };
        }
      }
    }
    return { ok: true, why: "" };
  }

  function svgClear(svg) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
  }

  function svgEl(name) {
    return document.createElementNS("http://www.w3.org/2000/svg", name);
  }

  function renderGraph(svg, g, side, state) {
    svgClear(svg);
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");

    const edges = svgEl("g");
    const nodes = svgEl("g");
    svg.appendChild(edges);
    svg.appendChild(nodes);

    const mapped = side === "A" ? state.usedA : state.usedB;
    const selected = state.pendingPick && state.pendingPick.side === side ? state.pendingPick.idx : null;

    for (let i = 0; i < g.n; i++) {
      for (let j = i + 1; j < g.n; j++) {
        if (!g.adj[i][j]) continue;
        const ln = svgEl("line");
        const pi = g.pos[i];
        const pj = g.pos[j];
        ln.setAttribute("x1", String(pi.x));
        ln.setAttribute("y1", String(pi.y));
        ln.setAttribute("x2", String(pj.x));
        ln.setAttribute("y2", String(pj.y));
        ln.setAttribute("class", "edge");
        edges.appendChild(ln);
      }
    }

    for (let i = 0; i < g.n; i++) {
      const group = svgEl("g");
      const classes = ["node", `type${g.type[i]}`];
      if (mapped.has(i)) classes.push("mapped");
      if (selected === i) classes.push("selected");
      group.setAttribute("class", classes.join(" "));
      group.dataset.index = String(i);
      group.dataset.side = side;

      const c = svgEl("circle");
      c.setAttribute("cx", String(g.pos[i].x));
      c.setAttribute("cy", String(g.pos[i].y));
      c.setAttribute("r", "4.6");
      group.appendChild(c);

      const t = svgEl("text");
      t.setAttribute("x", String(g.pos[i].x));
      t.setAttribute("y", String(g.pos[i].y + 3.7));
      t.setAttribute("text-anchor", "middle");
      t.textContent = `${side}${i + 1}`;
      group.appendChild(t);

      nodes.appendChild(group);
    }
  }

  function setBadge(state) {
    const total = state.k;
    const r = state.round + 1;
    if (state.done) {
      el.badge.textContent = `Done. Rounds: ${state.round} of ${total}.`;
    } else if (state.pendingPick) {
      el.badge.textContent = `Round ${r} of ${total}. Waiting for Duplicator.`;
    } else {
      el.badge.textContent = `Round ${r} of ${total}. Your move.`;
    }
  }

  function setVerdict(text, kind) {
    el.verdict.textContent = text || "";
    el.verdict.style.color = kind === "bad" ? "var(--bad)" : kind === "good" ? "var(--good)" : "";
  }

  function setPrompt(state) {
    if (state.done) return;
    if (!state.pendingPick) {
      el.promptLine.textContent = "Pick a node in A or B.";
      return;
    }
    const s = state.pendingPick.side;
    const other = s === "A" ? "B" : "A";
    el.promptLine.textContent = `You picked ${s}${state.pendingPick.idx + 1}. Duplicator must answer in ${other}.`;
  }

  function pushHistory(text) {
    const li = document.createElement("li");
    li.textContent = text;
    el.history.appendChild(li);
  }

  function clearHistory() {
    while (el.history.firstChild) el.history.removeChild(el.history.firstChild);
  }

  function aiPickDuplicator(state, rng) {
    const pickSide = state.pendingPick.side;
    const otherSide = pickSide === "A" ? "B" : "A";
    const idx = state.pendingPick.idx;

    const A = state.A;
    const B = state.B;
    const usedOther = otherSide === "A" ? state.usedA : state.usedB;

    const candidates = [];
    for (let j = 0; j < (otherSide === "A" ? A.n : B.n); j++) {
      if (usedOther.has(j)) continue;

      const a = pickSide === "A" ? idx : j;
      const b = pickSide === "A" ? j : idx;
      const pairs = state.pairs.concat([{ a, b }]);
      const ok = checkPartialIso(A, B, pairs).ok;
      if (!ok) continue;

      let score = 0;
      const degA = (u) => A.adj[u].reduce((acc, v) => acc + (v ? 1 : 0), 0);
      const degB = (u) => B.adj[u].reduce((acc, v) => acc + (v ? 1 : 0), 0);
      score -= Math.abs(degA(a) - degB(b));

      // Prefer matching types even when not required by current pairs.
      score += A.type[a] === B.type[b] ? 3 : -2;

      candidates.push({ j, score });
    }

    if (candidates.length === 0) return { j: null, legal: false };

    const diff = String(el.difficulty.value || "medium");
    if (diff === "easy") {
      return { j: pick(rng, candidates).j, legal: true };
    }

    candidates.sort((p, q) => q.score - p.score);
    if (diff === "hard") return { j: candidates[0].j, legal: true };

    const top = candidates.slice(0, Math.min(3, candidates.length));
    return { j: pick(rng, top).j, legal: true };
  }

  function restartMatch(state) {
    state.round = 0;
    state.pairs = [];
    state.usedA = new Set();
    state.usedB = new Set();
    state.pendingPick = null;
    state.done = false;
    clearHistory();
    setVerdict("", "");
    setPrompt(state);
    setBadge(state);
    renderGraph(el.svgA, state.A, "A", state);
    renderGraph(el.svgB, state.B, "B", state);
  }

  function makeNewState() {
    const k = Number(el.rounds.value || 4);
    const n = Number(el.size.value || 7);
    const diff = String(el.difficulty.value || "medium");

    const rngA = makeRng(`A:${k}:${n}:${diff}`);
    const rngB = makeRng(`B:${k}:${n}:${diff}`);

    const density = diff === "easy" ? 0.26 : diff === "hard" ? 0.34 : 0.3;

    const state = {
      k,
      n,
      A: genGraph(n, rngA, density),
      B: genGraph(n, rngB, density),
      round: 0,
      pairs: [],
      usedA: new Set(),
      usedB: new Set(),
      pendingPick: null,
      done: false,
      rngMove: makeRng(`move:${k}:${n}:${diff}:${Math.floor(Math.random() * 1e9)}`),
    };

    return state;
  }

  let state = null;

  function endGame(text, kind) {
    state.done = true;
    state.pendingPick = null;
    setVerdict(text, kind);
    setBadge(state);
    renderGraph(el.svgA, state.A, "A", state);
    renderGraph(el.svgB, state.B, "B", state);
  }

  function onNodeClick(side, idx) {
    if (!state || state.done) return;
    if (state.pendingPick) return;

    state.pendingPick = { side, idx };
    setPrompt(state);
    setBadge(state);
    renderGraph(el.svgA, state.A, "A", state);
    renderGraph(el.svgB, state.B, "B", state);

    window.setTimeout(() => {
      if (!state || state.done || !state.pendingPick) return;

      const pickSide = state.pendingPick.side;
      const otherSide = pickSide === "A" ? "B" : "A";

      const ai = aiPickDuplicator(state, state.rngMove);
      let j = ai.j;

      if (j === null) {
        // No legal move, pick any unused so the failure is visible.
        const usedOther = otherSide === "A" ? state.usedA : state.usedB;
        const max = otherSide === "A" ? state.A.n : state.B.n;
        for (let t = 0; t < max; t++) {
          if (!usedOther.has(t)) {
            j = t;
            break;
          }
        }
      }

      const a = pickSide === "A" ? state.pendingPick.idx : j;
      const b = pickSide === "A" ? j : state.pendingPick.idx;
      state.pairs.push({ a, b });
      state.usedA.add(a);
      state.usedB.add(b);

      pushHistory(`Round ${state.round + 1}: A${a + 1} ↔ B${b + 1}`);

      const chk = checkPartialIso(state.A, state.B, state.pairs);
      state.pendingPick = null;

      if (!ai.legal) {
        endGame(`Duplicator had no legal answer. ${chk.ok ? "" : chk.why}`.trim(), "bad");
        return;
      }

      if (!chk.ok) {
        endGame(`Spoiler wins. ${chk.why}`, "bad");
        return;
      }

      state.round += 1;
      if (state.round >= state.k) {
        endGame("Duplicator wins. The chosen pairs never broke the match.", "good");
        return;
      }

      setPrompt(state);
      setBadge(state);
      renderGraph(el.svgA, state.A, "A", state);
      renderGraph(el.svgB, state.B, "B", state);
    }, 240);
  }

  function attachSvgHandlers(svg) {
    svg.addEventListener(
      "click",
      (e) => {
        const t = e.target instanceof Element ? e.target : null;
        if (!t) return;
        const node = t.closest(".node");
        if (!node) return;
        const side = node.dataset.side;
        const idx = Number(node.dataset.index);
        if (side !== "A" && side !== "B") return;
        if (!Number.isFinite(idx)) return;
        onNodeClick(side, idx);
      },
      { passive: true }
    );
  }

  function syncControls() {
    el.roundsOut.textContent = String(el.rounds.value);
    el.sizeOut.textContent = String(el.size.value);
  }

  function rebuildStructures() {
    syncControls();
    state = makeNewState();
    el.promptLine.textContent = "";
    clearHistory();
    setVerdict("", "");
    setPrompt(state);
    setBadge(state);
    renderGraph(el.svgA, state.A, "A", state);
    renderGraph(el.svgB, state.B, "B", state);
  }

  function init() {
    attachSvgHandlers(el.svgA);
    attachSvgHandlers(el.svgB);

    el.rounds.addEventListener("input", syncControls, { passive: true });
    el.size.addEventListener("input", syncControls, { passive: true });

    el.btnNew.addEventListener("click", rebuildStructures, { passive: true });
    el.btnRestart.addEventListener(
      "click",
      () => {
        if (!state) return;
        state.k = Number(el.rounds.value || state.k);
        restartMatch(state);
        setBadge(state);
      },
      { passive: true }
    );

    el.difficulty.addEventListener("change", rebuildStructures, { passive: true });

    rebuildStructures();
  }

  init();
})();

