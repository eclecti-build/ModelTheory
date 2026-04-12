(() => {
  const $ = (id) => document.getElementById(id);

  const ui = {
    newPuzzle: $("newPuzzle"),
    reset: $("reset"),
    undo: $("undo"),
    size: $("size"),
    sizeOut: $("sizeOut"),
    density: $("density"),
    densityOut: $("densityOut"),
    svgL: $("svgL"),
    svgR: $("svgR"),
    status: $("status"),
    step: $("step"),
    mapped: $("mapped"),
    total: $("total"),
    pairs: $("pairs"),
    leftHint: $("leftHint"),
    rightHint: $("rightHint"),
    insLeft: $("insLeft"),
    insLeftDeg: $("insLeftDeg"),
    insRight: $("insRight"),
    insRightDeg: $("insRightDeg"),
    insCompat: $("insCompat"),
  };

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function rand() {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makePermutation(n, rand) {
    const a = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function makeGraph(n, density, rand) {
    const adj = Array.from({ length: n }, () => new Uint8Array(n));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rand() < density) {
          adj[i][j] = 1;
          adj[j][i] = 1;
        }
      }
    }
    return adj;
  }

  function permuteGraph(adj, perm) {
    const n = perm.length;
    const out = Array.from({ length: n }, () => new Uint8Array(n));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        out[i][j] = adj[perm[i]][perm[j]];
      }
    }
    return out;
  }

  function degrees(adj) {
    const n = adj.length;
    const d = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) s += adj[i][j];
      d[i] = s;
    }
    return d;
  }

  function makePositions(n, rand) {
    const pos = new Array(n);
    const cx = 50;
    const cy = 50;
    const r = 33;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const jitterR = (rand() - 0.5) * 8;
      const jitterA = (rand() - 0.5) * (Math.PI / n);
      const rr = r + jitterR;
      const aa = ang + jitterA;
      pos[i] = {
        x: cx + rr * Math.cos(aa),
        y: cy + rr * Math.sin(aa),
      };
    }
    return pos;
  }

  function clearSvg(svg) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
  }

  function elNS(name) {
    return document.createElementNS("http://www.w3.org/2000/svg", name);
  }

  function drawGraph(svg, adj, pos, sideTag, handlers) {
    clearSvg(svg);
    const n = adj.length;

    const gEdges = elNS("g");
    const gNodes = elNS("g");
    svg.appendChild(gEdges);
    svg.appendChild(gNodes);

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!adj[i][j]) continue;
        const ln = elNS("line");
        ln.setAttribute("class", "edge");
        ln.setAttribute("x1", pos[i].x.toFixed(2));
        ln.setAttribute("y1", pos[i].y.toFixed(2));
        ln.setAttribute("x2", pos[j].x.toFixed(2));
        ln.setAttribute("y2", pos[j].y.toFixed(2));
        gEdges.appendChild(ln);
      }
    }

    for (let i = 0; i < n; i++) {
      const g = elNS("g");
      g.setAttribute("class", "node");
      g.dataset.side = sideTag;
      g.dataset.idx = String(i);

      const c = elNS("circle");
      c.setAttribute("cx", pos[i].x.toFixed(2));
      c.setAttribute("cy", pos[i].y.toFixed(2));
      c.setAttribute("r", "4.3");
      g.appendChild(c);

      const t = elNS("text");
      t.setAttribute("x", pos[i].x.toFixed(2));
      t.setAttribute("y", (pos[i].y + 2.0).toFixed(2));
      t.setAttribute("text-anchor", "middle");
      t.textContent = String(i + 1);
      g.appendChild(t);

      g.addEventListener("click", (ev) => handlers.onClick(ev, i));
      g.addEventListener("pointerenter", () => handlers.onEnter(i));
      g.addEventListener("pointerleave", () => handlers.onLeave(i));

      gNodes.appendChild(g);
    }
  }

  function setStatus(kind, text) {
    ui.status.classList.remove("good", "bad");
    if (kind) ui.status.classList.add(kind);
    ui.status.textContent = text;
  }

  function shake(el) {
    el.classList.remove("shake");
    void el.offsetWidth;
    el.classList.add("shake");
  }

  const state = {
    seed: 0,
    rand: Math.random,
    n: 10,
    density: 0.35,
    adjL: null,
    adjR: null,
    degL: [],
    degR: [],
    posL: [],
    posR: [],
    pendingLeft: null,
    compatRights: [],
    mapL: [],
    mapR: [],
    history: [],
    hoveringRight: null,
  };

  function nodeEls(side) {
    const svg = side === "L" ? ui.svgL : ui.svgR;
    return Array.from(svg.querySelectorAll(".node"));
  }

  function getNodeEl(side, idx) {
    const svg = side === "L" ? ui.svgL : ui.svgR;
    return svg.querySelector(`.node[data-idx="${idx}"]`);
  }

  function updateHints() {
    if (state.pendingLeft == null) {
      ui.step.textContent = "Pick left";
      ui.leftHint.textContent = "Pick a node.";
      ui.rightHint.textContent = "Then match it.";
    } else {
      ui.step.textContent = "Pick right";
      ui.leftHint.textContent = "Left node locked.";
      ui.rightHint.textContent = "Pick a compatible node.";
    }
  }

  function updateCounts() {
    ui.total.textContent = String(state.n);
    const mapped = state.mapL.reduce((a, v) => a + (v !== -1 ? 1 : 0), 0);
    ui.mapped.textContent = String(mapped);
    ui.undo.disabled = state.history.length === 0;
  }

  function computeCompatRights(leftIdx) {
    const rights = [];
    for (let r = 0; r < state.n; r++) {
      if (state.mapR[r] !== -1) continue;
      let ok = true;
      for (let l = 0; l < state.n; l++) {
        const rr = state.mapL[l];
        if (rr === -1) continue;
        if (state.adjL[leftIdx][l] !== state.adjR[r][rr]) {
          ok = false;
          break;
        }
      }
      if (ok) rights.push(r);
    }
    return rights;
  }

  function renderNodeClasses() {
    const leftNodes = nodeEls("L");
    const rightNodes = nodeEls("R");

    for (const el of leftNodes) {
      const i = Number(el.dataset.idx);
      el.classList.toggle("mapped", state.mapL[i] !== -1);
      el.classList.toggle("pending", state.pendingLeft === i);
    }

    const compatSet = new Set(state.compatRights);
    for (const el of rightNodes) {
      const i = Number(el.dataset.idx);
      const isMapped = state.mapR[i] !== -1;
      el.classList.toggle("mapped", isMapped);
      el.classList.toggle("candidate", !isMapped && state.pendingLeft != null && compatSet.has(i));
      el.classList.toggle("blocked", state.pendingLeft != null && !isMapped && !compatSet.has(i));
    }
  }

  function formatNode(i) {
    return i == null ? "none" : `#${i + 1}`;
  }

  function updateInspector() {
    ui.insLeft.textContent = formatNode(state.pendingLeft);
    ui.insLeftDeg.textContent =
      state.pendingLeft == null ? "-" : String(state.degL[state.pendingLeft]);

    ui.insRight.textContent = formatNode(state.hoveringRight);
    ui.insRightDeg.textContent =
      state.hoveringRight == null ? "-" : String(state.degR[state.hoveringRight]);

    ui.insCompat.textContent =
      state.pendingLeft == null ? "-" : `${state.compatRights.length}/${state.n - state.history.length}`;
  }

  function renderPairs() {
    ui.pairs.innerHTML = "";
    for (let k = 0; k < state.history.length; k++) {
      const { l, r } = state.history[k];
      const li = document.createElement("li");
      li.className = "pairItem";

      const t = document.createElement("div");
      t.className = "pairText mono";
      t.textContent = `#${l + 1} ↔ #${r + 1}`;

      const b = document.createElement("button");
      b.className = "xbtn";
      b.type = "button";
      b.textContent = "Remove";
      b.addEventListener("click", () => removePairAt(k));

      li.appendChild(t);
      li.appendChild(b);
      ui.pairs.appendChild(li);
    }
  }

  function removePairAt(index) {
    const cut = state.history.splice(index, 1);
    for (const { l, r } of cut) {
      state.mapL[l] = -1;
      state.mapR[r] = -1;
    }
    setStatus(null, "Removed that pair.");
    state.pendingLeft = null;
    state.compatRights = [];
    updateAll();
  }

  function undo() {
    const last = state.history.pop();
    if (!last) return;
    state.mapL[last.l] = -1;
    state.mapR[last.r] = -1;
    state.pendingLeft = null;
    state.compatRights = [];
    setStatus(null, "Undid the last pair.");
    updateAll();
  }

  function tryPickLeft(i) {
    if (state.mapL[i] !== -1) {
      setStatus(null, "That left node is already mapped.");
      shake(ui.svgL);
      return;
    }
    state.pendingLeft = i;
    state.compatRights = computeCompatRights(i);
    setStatus(null, `Picked left ${formatNode(i)}. Now pick a right match.`);
    updateAll();
  }

  function tryPickRight(r) {
    if (state.pendingLeft == null) {
      setStatus(null, "Pick a left node first.");
      shake(ui.svgR);
      return;
    }
    if (state.mapR[r] !== -1) {
      setStatus(null, "That right node is already mapped.");
      shake(ui.svgR);
      return;
    }
    if (!state.compatRights.includes(r)) {
      setStatus("bad", "Rejected. It breaks an edge pattern.");
      shake(ui.svgR);
      return;
    }

    const l = state.pendingLeft;
    state.mapL[l] = r;
    state.mapR[r] = l;
    state.history.push({ l, r });

    state.pendingLeft = null;
    state.compatRights = [];

    const done = state.history.length === state.n;
    if (done) {
      setStatus("good", "Solved. You mapped every node.");
    } else {
      setStatus("good", `Accepted ${formatNode(l)} ↔ ${formatNode(r)}. Keep going.`);
    }
    updateAll();
  }

  function updateAll() {
    updateHints();
    updateCounts();
    renderNodeClasses();
    renderPairs();
    updateInspector();
  }

  function newPuzzle() {
    const n = clamp(Number(ui.size.value), 6, 14);
    const density = clamp(Number(ui.density.value), 0.15, 0.65);

    state.n = n;
    state.density = density;
    ui.sizeOut.textContent = String(n);
    ui.densityOut.textContent = density.toFixed(2);

    state.seed = (Date.now() ^ (Math.random() * 2 ** 32)) >>> 0;
    state.rand = mulberry32(state.seed);

    const base = makeGraph(n, density, state.rand);
    const perm = makePermutation(n, state.rand);
    const other = permuteGraph(base, perm);

    state.adjL = base;
    state.adjR = other;
    state.degL = degrees(base);
    state.degR = degrees(other);
    state.posL = makePositions(n, state.rand);
    state.posR = makePositions(n, state.rand);

    state.pendingLeft = null;
    state.compatRights = [];
    state.mapL = new Array(n).fill(-1);
    state.mapR = new Array(n).fill(-1);
    state.history = [];
    state.hoveringRight = null;

    drawGraph(ui.svgL, state.adjL, state.posL, "L", {
      onClick: (_ev, i) => tryPickLeft(i),
      onEnter: () => {},
      onLeave: () => {},
    });

    drawGraph(ui.svgR, state.adjR, state.posR, "R", {
      onClick: (_ev, i) => tryPickRight(i),
      onEnter: (i) => {
        state.hoveringRight = i;
        updateInspector();
      },
      onLeave: () => {
        state.hoveringRight = null;
        updateInspector();
      },
    });

    setStatus(null, "New puzzle ready. Pick a left node.");
    updateAll();
  }

  function resetOnly() {
    if (!state.adjL) return newPuzzle();
    state.pendingLeft = null;
    state.compatRights = [];
    state.mapL.fill(-1);
    state.mapR.fill(-1);
    state.history = [];
    setStatus(null, "Reset. Start again.");
    updateAll();
  }

  ui.newPuzzle.addEventListener("click", newPuzzle);
  ui.reset.addEventListener("click", resetOnly);
  ui.undo.addEventListener("click", undo);

  ui.size.addEventListener("input", () => {
    ui.sizeOut.textContent = String(ui.size.value);
  });
  ui.density.addEventListener("input", () => {
    ui.densityOut.textContent = Number(ui.density.value).toFixed(2);
  });

  ui.size.addEventListener("change", newPuzzle);
  ui.density.addEventListener("change", newPuzzle);

  newPuzzle();
})();

