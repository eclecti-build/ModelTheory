(() => {
  const NS = "http://www.w3.org/2000/svg";

  const leftSvg = document.getElementById("leftSvg");
  const rightSvg = document.getElementById("rightSvg");
  const roundsEl = document.getElementById("rounds");
  const roundsOut = document.getElementById("roundsOut");
  const newSameEl = document.getElementById("newSame");
  const newDiffEl = document.getElementById("newDiff");
  const undoEl = document.getElementById("undo");
  const resetEl = document.getElementById("reset");

  const turnEl = document.getElementById("turn");
  const turnMaxEl = document.getElementById("turnMax");
  const nextPickEl = document.getElementById("nextPick");
  const resultEl = document.getElementById("result");
  const helpEl = document.getElementById("help");
  const pairsEl = document.getElementById("pairs");
  const leftMetaEl = document.getElementById("leftMeta");
  const rightMetaEl = document.getElementById("rightMeta");

  const colorHex = ["#7df9ff", "#b7ff86", "#ffb86b"];

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  const V = (x, y) => ({ x, y });
  const add = (p, q) => V(p.x + q.x, p.y + q.y);
  const sub = (p, q) => V(p.x - q.x, p.y - q.y);
  const mul = (p, s) => V(p.x * s, p.y * s);
  const len = (p) => Math.hypot(p.x, p.y);

  function el(name, attrs = {}, parent) {
    const n = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    if (parent) parent.appendChild(n);
    return n;
  }

  function clearSvg(svg) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
  }

  function seededLabel(i) {
    const base = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    return base[i % base.length];
  }

  class Graph {
    constructor(n) {
      this.n = n;
      this.colors = new Array(n).fill(0).map(() => Math.floor(rand(0, 3)));
      this.adj = Array.from({ length: n }, () => new Uint8Array(n));
      this.pos = new Array(n).fill(0).map(() => V(rand(120, 880), rand(120, 580)));
    }

    edge(i, j) {
      if (i === j) return 0;
      return this.adj[i][j] ? 1 : 0;
    }

    setEdge(i, j, on) {
      if (i === j) return;
      const v = on ? 1 : 0;
      this.adj[i][j] = v;
      this.adj[j][i] = v;
    }

    degree(i) {
      let d = 0;
      const row = this.adj[i];
      for (let j = 0; j < this.n; j++) d += row[j];
      return d;
    }

    permute(perm) {
      const g = new Graph(this.n);
      g.colors = perm.map((p) => this.colors[p]);
      g.pos = perm.map((p) => ({ ...this.pos[p] }));
      g.adj = Array.from({ length: this.n }, () => new Uint8Array(this.n));
      for (let i = 0; i < this.n; i++) {
        for (let j = i + 1; j < this.n; j++) {
          const a = perm[i];
          const b = perm[j];
          g.setEdge(i, j, this.edge(a, b) === 1);
        }
      }
      return g;
    }

    fingerprint() {
      const degs = [];
      for (let i = 0; i < this.n; i++) degs.push(this.degree(i));
      degs.sort((a, b) => a - b);
      const colorCounts = [0, 0, 0];
      for (const c of this.colors) colorCounts[c]++;
      return {
        degs,
        colors: colorCounts,
      };
    }
  }

  function randomGraph(n, p) {
    const g = new Graph(n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (Math.random() < p) g.setEdge(i, j, true);
      }
    }
    return g;
  }

  function improveLayout(g) {
    const iters = 250;
    const k = 120;
    const dt = 0.018;
    const center = V(500, 350);
    for (let t = 0; t < iters; t++) {
      const vel = new Array(g.n).fill(0).map(() => V(0, 0));
      for (let i = 0; i < g.n; i++) {
        for (let j = i + 1; j < g.n; j++) {
          const d = sub(g.pos[i], g.pos[j]);
          const r = Math.max(18, len(d));
          const rep = (k * k) / r;
          const u = mul(d, 1 / r);
          vel[i] = add(vel[i], mul(u, rep));
          vel[j] = add(vel[j], mul(u, -rep));
        }
      }
      for (let i = 0; i < g.n; i++) {
        for (let j = i + 1; j < g.n; j++) {
          if (!g.edge(i, j)) continue;
          const d = sub(g.pos[j], g.pos[i]);
          const r = Math.max(18, len(d));
          const att = (r * r) / k;
          const u = mul(d, 1 / r);
          vel[i] = add(vel[i], mul(u, att));
          vel[j] = add(vel[j], mul(u, -att));
        }
      }
      for (let i = 0; i < g.n; i++) {
        const toCenter = sub(center, g.pos[i]);
        vel[i] = add(vel[i], mul(toCenter, 0.22));
      }
      for (let i = 0; i < g.n; i++) {
        g.pos[i] = add(g.pos[i], mul(vel[i], dt));
        g.pos[i].x = clamp(g.pos[i].x, 90, 910);
        g.pos[i].y = clamp(g.pos[i].y, 85, 615);
      }
    }
  }

  function makePerm(n) {
    const a = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function mostlyDifferentPair() {
    const n = 12;
    const base = randomGraph(n, rand(0.18, 0.28));
    improveLayout(base);

    const perm = makePerm(n);
    const same = base.permute(perm);

    const diff = base.permute(makePerm(n));
    const flips = 2 + Math.floor(rand(0, 3));
    for (let k = 0; k < flips; k++) {
      const i = Math.floor(rand(0, n));
      const j = (i + 1 + Math.floor(rand(0, n - 1))) % n;
      diff.setEdge(i, j, !diff.edge(i, j));
    }
    if (Math.random() < 0.8) {
      const i = Math.floor(rand(0, n));
      diff.colors[i] = (diff.colors[i] + 1 + Math.floor(rand(0, 2))) % 3;
    }
    improveLayout(same);
    improveLayout(diff);
    return { left: same, right: diff, hint: "Probably not" };
  }

  function maybeSamePair() {
    const n = 12;
    const g = randomGraph(n, rand(0.18, 0.28));
    improveLayout(g);
    const perm = makePerm(n);
    const h = g.permute(perm);
    improveLayout(h);
    return { left: g, right: h, hint: "Maybe same" };
  }

  const state = {
    left: null,
    right: null,
    maxRounds: 6,
    mappingL2R: new Map(),
    mappingR2L: new Map(),
    history: [],
    phase: "spoiler",
    pendingSide: null,
    pendingNode: null,
    over: false,
  };

  function responderMode() {
    const v = document.querySelector('input[name="responder"]:checked')?.value || "auto";
    return v;
  }

  function setResult(text, cls) {
    resultEl.classList.remove("ok", "bad", "hot");
    if (cls) resultEl.classList.add(cls);
    resultEl.textContent = text;
  }

  function setNextPick(text) {
    nextPickEl.textContent = text;
  }

  function roundCount() {
    return state.mappingL2R.size;
  }

  function turnText() {
    turnEl.textContent = String(roundCount());
    turnMaxEl.textContent = String(state.maxRounds);
  }

  function metaText(g) {
    const fp = g.fingerprint();
    const dc = fp.degs.join(",");
    const cc = fp.colors.join(",");
    return `deg [${dc}]  col [${cc}]`;
  }

  function writePairs() {
    pairsEl.innerHTML = "";
    for (let i = 0; i < state.history.length; i++) {
      const h = state.history[i];
      const li = document.createElement("li");
      li.textContent = `${seededLabel(h.left)} ↔ ${seededLabel(h.right)} (${h.side})`;
      pairsEl.appendChild(li);
    }
  }

  function resetGame(keepGraphs = true) {
    state.mappingL2R.clear();
    state.mappingR2L.clear();
    state.history = [];
    state.phase = "spoiler";
    state.pendingSide = null;
    state.pendingNode = null;
    state.over = false;
    undoEl.disabled = true;
    setResult("Playing", null);
    setNextPick("Any side");
    helpEl.textContent = "Click any dot to make a pick. The reply must preserve dot color and the edge pattern among picked dots.";
    writePairs();
    turnText();
    if (keepGraphs) renderAll();
  }

  function adjacency(g, a, b) {
    return g.edge(a, b) === 1;
  }

  function checkConsistency(nextPair) {
    const { l, r } = nextPair;
    const L = state.left;
    const R = state.right;
    if (L.colors[l] !== R.colors[r]) return { ok: false, why: "Color mismatch" };

    for (const [ll, rr] of state.mappingL2R.entries()) {
      const eL = adjacency(L, l, ll);
      const eR = adjacency(R, r, rr);
      if (eL !== eR) return { ok: false, why: "Edge pattern mismatch" };
    }

    return { ok: true, why: "" };
  }

  function applyPair(l, r, side) {
    state.mappingL2R.set(l, r);
    state.mappingR2L.set(r, l);
    state.history.push({ left: l, right: r, side });
    undoEl.disabled = state.history.length === 0;
    writePairs();
    turnText();
  }

  function endGame(win, why) {
    state.over = true;
    if (win) {
      setResult("Responder wins", "ok");
      helpEl.textContent = "You made it through all rounds. The responder kept the match alive.";
    } else {
      setResult("Responder loses", "bad");
      helpEl.textContent = why || "A mismatch was found.";
    }
    setNextPick("Game over");
    renderAll();
  }

  function tryFinish() {
    if (roundCount() >= state.maxRounds) {
      endGame(true, "");
    }
  }

  function possibleReplies(targetSide, targetNode) {
    const L = state.left;
    const R = state.right;
    const usedL = state.mappingL2R;
    const usedR = state.mappingR2L;

    const replies = [];
    if (targetSide === "left") {
      const l = targetNode;
      if (usedL.has(l)) return [];
      for (let r = 0; r < R.n; r++) {
        if (usedR.has(r)) continue;
        const chk = checkConsistency({ l, r });
        if (chk.ok) replies.push(r);
      }
    } else {
      const r = targetNode;
      if (usedR.has(r)) return [];
      for (let l = 0; l < L.n; l++) {
        if (usedL.has(l)) continue;
        const chk = checkConsistency({ l, r });
        if (chk.ok) replies.push(l);
      }
    }
    return replies;
  }

  function autoReply(targetSide, targetNode) {
    const L = state.left;
    const R = state.right;
    const wantsLeft = targetSide === "left";

    const cand = possibleReplies(targetSide, targetNode);
    if (cand.length === 0) return null;

    const wantDeg = wantsLeft ? L.degree(targetNode) : R.degree(targetNode);
    cand.sort((a, b) => {
      const da = wantsLeft ? R.degree(a) : L.degree(a);
      const db = wantsLeft ? R.degree(b) : L.degree(b);
      return Math.abs(da - wantDeg) - Math.abs(db - wantDeg);
    });
    const best = cand.slice(0, Math.min(4, cand.length));
    return pick(best);
  }

  function onPick(side, node) {
    if (state.over) return;

    const L = state.left;
    const R = state.right;

    const usedThis = side === "left" ? state.mappingL2R : state.mappingR2L;
    if (usedThis.has(node)) return;

    if (state.phase === "spoiler") {
      state.pendingSide = side;
      state.pendingNode = node;
      state.phase = "dup";
      setNextPick(side === "left" ? "Right replies" : "Left replies");
      setResult("Choosing reply", "hot");
      renderAll();

      if (responderMode() === "auto") {
        const reply = autoReply(side, node);
        if (reply == null) {
          endGame(false, "No valid reply exists.");
          return;
        }
        if (side === "left") {
          applyPair(node, reply, "L→R");
        } else {
          applyPair(reply, node, "R→L");
        }
        state.phase = "spoiler";
        state.pendingSide = null;
        state.pendingNode = null;
        setNextPick("Any side");
        setResult("Playing", null);
        renderAll();
        tryFinish();
      } else {
        helpEl.textContent = "Now reply by clicking a dot on the other side. It must match color and edges among picked dots.";
      }
      return;
    }

    if (state.phase === "dup") {
      const wantSide = state.pendingSide === "left" ? "right" : "left";
      if (side !== wantSide) return;

      const l = state.pendingSide === "left" ? state.pendingNode : node;
      const r = state.pendingSide === "left" ? node : state.pendingNode;

      const chk = checkConsistency({ l, r });
      if (!chk.ok) {
        endGame(false, chk.why);
        return;
      }

      applyPair(l, r, state.pendingSide === "left" ? "L→R" : "R→L");
      state.phase = "spoiler";
      state.pendingSide = null;
      state.pendingNode = null;
      helpEl.textContent = "Good. Pick again from either side.";
      setNextPick("Any side");
      setResult("Playing", null);
      renderAll();
      tryFinish();
    }
  }

  function undo() {
    if (state.over) return;
    const last = state.history.pop();
    if (!last) return;
    state.mappingL2R.delete(last.left);
    state.mappingR2L.delete(last.right);
    undoEl.disabled = state.history.length === 0;
    state.phase = "spoiler";
    state.pendingSide = null;
    state.pendingNode = null;
    setResult("Playing", null);
    setNextPick("Any side");
    helpEl.textContent = "Undone. Pick again.";
    writePairs();
    turnText();
    renderAll();
  }

  function styleForNode(g, i, picked, pending, possible) {
    const c = colorHex[g.colors[i]];
    const fill = c;
    let stroke = "rgba(255,255,255,.2)";
    let sw = 2.25;
    let r = 18;
    let opacity = 1;
    if (possible === false) opacity = 0.22;
    if (picked) {
      stroke = "rgba(255,255,255,.9)";
      sw = 3.2;
      r = 19.5;
    }
    if (pending) {
      stroke = "rgba(255,210,122,.95)";
      sw = 4.2;
      r = 20.5;
    }
    return { fill, stroke, sw, r, opacity };
  }

  function renderBoard(svg, side, g) {
    clearSvg(svg);
    const root = el("g", {}, svg);
    const edgesG = el("g", { "stroke-linecap": "round" }, root);
    const nodesG = el("g", {}, root);
    const labelsG = el("g", {}, root);

    const used = side === "left" ? state.mappingL2R : state.mappingR2L;
    const pendingSide = state.pendingSide;
    const pendingNode = state.pendingNode;

    const otherSide = side === "left" ? "right" : "left";
    const inReplyPhase = state.phase === "dup" && pendingSide != null;
    const shouldShowPossible = inReplyPhase && otherSide === side;
    let possibleSet = null;
    if (shouldShowPossible) {
      const cand = possibleReplies(pendingSide, pendingNode);
      possibleSet = new Set(cand);
    }

    for (let i = 0; i < g.n; i++) {
      for (let j = i + 1; j < g.n; j++) {
        if (!g.edge(i, j)) continue;
        const a = g.pos[i];
        const b = g.pos[j];
        el(
          "line",
          {
            x1: a.x,
            y1: a.y,
            x2: b.x,
            y2: b.y,
            stroke: "rgba(255,255,255,.14)",
            "stroke-width": 2,
          },
          edgesG
        );
      }
    }

    for (let i = 0; i < g.n; i++) {
      const p = g.pos[i];
      const picked = used.has(i);
      const pending =
        state.phase === "dup" &&
        ((side === pendingSide && i === pendingNode) ||
          (side !== pendingSide && false));

      const possible = possibleSet ? possibleSet.has(i) : true;
      const st = styleForNode(g, i, picked, pending, possibleSet ? possible : true);

      const hit = el(
        "circle",
        {
          cx: p.x,
          cy: p.y,
          r: st.r + 10,
          fill: "transparent",
          "data-side": side,
          "data-i": i,
          style: "cursor:pointer",
        },
        nodesG
      );
      hit.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        onPick(side, i);
      });

      el(
        "circle",
        {
          cx: p.x,
          cy: p.y,
          r: st.r,
          fill: st.fill,
          stroke: st.stroke,
          "stroke-width": st.sw,
          opacity: st.opacity,
          "pointer-events": "none",
        },
        nodesG
      );

      el(
        "text",
        {
          x: p.x,
          y: p.y + 4.5,
          "text-anchor": "middle",
          "font-size": 12,
          "font-weight": 700,
          fill: "rgba(0,0,0,.62)",
          "pointer-events": "none",
        },
        labelsG
      ).textContent = seededLabel(i);
    }

    if (state.phase === "dup" && state.pendingSide === side && state.pendingNode != null) {
      const p = g.pos[state.pendingNode];
      el(
        "circle",
        {
          cx: p.x,
          cy: p.y,
          r: 28,
          fill: "transparent",
          stroke: "rgba(255,210,122,.95)",
          "stroke-width": 4.5,
          opacity: 0.95,
          "pointer-events": "none",
        },
        nodesG
      );
    }

    if (state.over) {
      el(
        "rect",
        {
          x: 0,
          y: 0,
          width: 1000,
          height: 700,
          fill: "rgba(0,0,0,.14)",
          "pointer-events": "none",
        },
        root
      );
    }
  }

  function renderAll() {
    renderBoard(leftSvg, "left", state.left);
    renderBoard(rightSvg, "right", state.right);
  }

  function setGraphs(pair) {
    state.left = pair.left;
    state.right = pair.right;
    leftMetaEl.textContent = metaText(state.left);
    rightMetaEl.textContent = metaText(state.right);
    resetGame(true);
    setResult("Playing", null);
  }

  function updateRounds() {
    state.maxRounds = Number(roundsEl.value);
    roundsOut.value = String(state.maxRounds);
    turnMaxEl.textContent = String(state.maxRounds);
    if (!state.over) tryFinish();
  }

  function start(kind) {
    updateRounds();
    if (kind === "same") setGraphs(maybeSamePair());
    else setGraphs(mostlyDifferentPair());
  }

  function init() {
    roundsEl.addEventListener("input", () => {
      updateRounds();
      if (!state.over) turnText();
    });
    document.querySelectorAll('input[name="responder"]').forEach((r) => {
      r.addEventListener("change", () => {
        if (state.phase === "dup" && responderMode() === "auto") {
          const side = state.pendingSide;
          const node = state.pendingNode;
          if (side != null && node != null) {
            const reply = autoReply(side, node);
            if (reply == null) {
              endGame(false, "No valid reply exists.");
              return;
            }
            if (side === "left") applyPair(node, reply, "L→R");
            else applyPair(reply, node, "R→L");
            state.phase = "spoiler";
            state.pendingSide = null;
            state.pendingNode = null;
            setNextPick("Any side");
            setResult("Playing", null);
            renderAll();
            tryFinish();
          }
        }
      });
    });

    newSameEl.addEventListener("click", () => start("same"));
    newDiffEl.addEventListener("click", () => start("diff"));
    undoEl.addEventListener("click", undo);
    resetEl.addEventListener("click", () => resetGame(true));

    updateRounds();
    start("same");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
