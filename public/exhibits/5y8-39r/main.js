(() => {
  const canvas = document.getElementById("c");
  const statusEl = document.getElementById("status");
  const tinyEl = document.getElementById("tiny");
  const newBtn = document.getElementById("newBtn");
  const undoBtn = document.getElementById("undoBtn");
  const helpBtn = document.getElementById("helpBtn");
  const modeSel = document.getElementById("modeSel");
  const roundSel = document.getElementById("roundSel");
  const sizeSel = document.getElementById("sizeSel");
  const helpDlg = document.getElementById("helpDlg");

  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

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
  function randi(rng, n) { return Math.floor(rng() * n); }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  const palette = [
    "#b7ffdd",
    "#b5c7ff",
    "#ffd3a7",
    "#ffb7d2",
    "#d3b7ff",
    "#b7ffd1",
    "#ffe5a6",
    "#a7f0ff",
  ];

  let W = 0, H = 0;
  function resize() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.floor(r.width * DPR));
    H = Math.max(1, Math.floor(r.height * DPR));
    canvas.width = W;
    canvas.height = H;
    draw();
  }

  function panelRects() {
    const pad = 22 * DPR;
    const gap = 22 * DPR;
    const w = W - pad * 2;
    const h = H - pad * 2;
    const half = (w - gap) / 2;
    return {
      left: { x: pad, y: pad, w: half, h },
      right: { x: pad + half + gap, y: pad, w: half, h },
      pad,
      gap,
    };
  }

  function makeGraph(n, p, rng) {
    const adj = new Uint8Array(n * n);
    function at(i, j) { return adj[i * n + j]; }
    function set(i, j, v) { adj[i * n + j] = v; }

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const v = rng() < p ? 1 : 0;
        set(i, j, v);
        set(j, i, v);
      }
    }

    // Nudge degrees away from zero.
    for (let i = 0; i < n; i++) {
      let deg = 0;
      for (let j = 0; j < n; j++) deg += at(i, j);
      if (deg === 0) {
        const j = (i + 1 + randi(rng, n - 1)) % n;
        set(i, j, 1);
        set(j, i, 1);
      }
    }

    const pos = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      pos[i * 2 + 0] = rng();
      pos[i * 2 + 1] = rng();
    }

    return { n, adj, pos };
  }

  function layoutGraph(g, rect, rng) {
    // Simple force relaxation in normalized coords, then map into rect.
    const n = g.n;
    const pos = g.pos;
    const vel = new Float32Array(n * 2);

    // Spread initial points a bit.
    for (let i = 0; i < n; i++) {
      pos[i * 2 + 0] = 0.15 + 0.70 * rng();
      pos[i * 2 + 1] = 0.15 + 0.70 * rng();
    }

    const iters = 220;
    for (let t = 0; t < iters; t++) {
      for (let i = 0; i < n; i++) {
        let ax = 0, ay = 0;
        const xi = pos[i * 2 + 0], yi = pos[i * 2 + 1];

        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const xj = pos[j * 2 + 0], yj = pos[j * 2 + 1];
          let dx = xi - xj, dy = yi - yj;
          const d2 = dx * dx + dy * dy + 1e-4;
          const inv = 1 / d2;
          ax += dx * inv * 0.004;
          ay += dy * inv * 0.004;

          if (g.adj[i * n + j]) {
            const d = Math.sqrt(d2);
            const target = 0.22;
            const k = 0.010;
            const pull = (d - target) * k;
            ax -= (dx / d) * pull;
            ay -= (dy / d) * pull;
          }
        }

        vel[i * 2 + 0] = (vel[i * 2 + 0] + ax) * 0.92;
        vel[i * 2 + 1] = (vel[i * 2 + 1] + ay) * 0.92;
      }
      for (let i = 0; i < n; i++) {
        pos[i * 2 + 0] = clamp(pos[i * 2 + 0] + vel[i * 2 + 0], 0.05, 0.95);
        pos[i * 2 + 1] = clamp(pos[i * 2 + 1] + vel[i * 2 + 1], 0.05, 0.95);
      }
    }

    // Map into pixels.
    for (let i = 0; i < n; i++) {
      pos[i * 2 + 0] = rect.x + pos[i * 2 + 0] * rect.w;
      pos[i * 2 + 1] = rect.y + pos[i * 2 + 1] * rect.h;
    }
  }

  function degreeVec(g, nodes) {
    const n = g.n;
    const out = new Uint8Array(nodes.length);
    for (let k = 0; k < nodes.length; k++) {
      const i = nodes[k];
      let deg = 0;
      for (let j = 0; j < n; j++) deg += g.adj[i * n + j];
      out[k] = deg;
    }
    return out;
  }

  // Game state
  let seed = 0;
  let rng = mulberry32(1);
  let left = null;
  let right = null;
  let pairs = []; // [{L,R,color}]
  let maxRounds = 6;
  let mode = "spoiler";
  let active = false;
  let ended = false;
  let pending = null; // for duplicator: { side: 'L'|'R', node }
  let hover = null; // {side,node}

  function setStatus(text, tiny = "") {
    statusEl.textContent = text;
    tinyEl.textContent = tiny;
  }

  function savePrefs() {
    try {
      localStorage.setItem("5y8-39r:mode", modeSel.value);
      localStorage.setItem("5y8-39r:rounds", roundSel.value);
      localStorage.setItem("5y8-39r:size", sizeSel.value);
    } catch {}
  }
  function loadPrefs() {
    try {
      const m = localStorage.getItem("5y8-39r:mode");
      const r = localStorage.getItem("5y8-39r:rounds");
      const s = localStorage.getItem("5y8-39r:size");
      if (m) modeSel.value = m;
      if (r) roundSel.value = r;
      if (s) sizeSel.value = s;
    } catch {}
  }

  function startNew() {
    savePrefs();
    mode = modeSel.value;
    maxRounds = parseInt(roundSel.value, 10);
    const n = parseInt(sizeSel.value, 10);

    const seedArr = new Uint32Array(1);
    (crypto?.getRandomValues ? crypto.getRandomValues(seedArr) : (seedArr[0] = (Math.random() * 2 ** 32) >>> 0));
    seed = seedArr[0] >>> 0;
    rng = mulberry32(seed);

    const p = clamp(0.16 + (rng() * 0.14), 0.14, 0.32);
    left = makeGraph(n, p, rng);
    right = makeGraph(n, p + (rng() * 0.05 - 0.02), rng);

    const rects = panelRects();
    layoutGraph(left, rects.left, rng);
    layoutGraph(right, rects.right, rng);

    pairs = [];
    pending = null;
    hover = null;
    active = true;
    ended = false;

    if (mode === "duplicator") {
      pending = chooseSpoilerMove();
      setStatus("You are Duplicator. Respond on the other graph.", roundTiny());
    } else {
      setStatus("You are Spoiler. Click a node on either graph.", roundTiny());
    }
    draw();
  }

  function roundTiny() {
    const r = pairs.length + (pending ? 0 : 0);
    return `Round ${pairs.length + 1} of ${maxRounds}.`;
  }

  function checkPartialIso(nextPairs = pairs) {
    for (let i = 0; i < nextPairs.length; i++) {
      for (let j = i + 1; j < nextPairs.length; j++) {
        const li = nextPairs[i].L;
        const lj = nextPairs[j].L;
        const ri = nextPairs[i].R;
        const rj = nextPairs[j].R;

        const leftEq = li === lj;
        const rightEq = ri === rj;
        if (leftEq !== rightEq) return false;

        const le = left.adj[li * left.n + lj] === 1;
        const re = right.adj[ri * right.n + rj] === 1;
        if (le !== re) return false;
      }
    }
    return true;
  }

  function finish(result, detail) {
    ended = true;
    active = false;
    pending = null;
    hover = null;
    setStatus(result, detail || "");
    draw();
  }

  function colorForRound(k) {
    return palette[k % palette.length];
  }

  function addPair(L, R) {
    const next = pairs.concat([{ L, R, color: colorForRound(pairs.length) }]);
    if (!checkPartialIso(next)) return false;
    pairs = next;
    if (pairs.length >= maxRounds) {
      if (mode === "duplicator") {
        finish("You held the match for all rounds.", "That is a Duplicator win for this length.");
      } else {
        finish("No break found within the rounds.", "Duplicator survived this time.");
      }
      return true;
    }
    return true;
  }

  function chooseSpoilerMove() {
    // Mild strategy: try moves that reduce Duplicator options.
    const side = rng() < 0.5 ? "L" : "R";
    const g = side === "L" ? left : right;
    const n = g.n;
    let best = 0;
    let bestScore = -1e9;
    for (let i = 0; i < n; i++) {
      let score = 0;
      // Prefer nodes that disagree in adjacency pattern to pebbled nodes.
      for (let k = 0; k < pairs.length; k++) {
        const pL = pairs[k].L;
        const pR = pairs[k].R;
        const a = side === "L" ? g.adj[i * n + pL] : g.adj[i * n + pR];
        score += a ? 1 : 0;
      }
      score += (rng() - 0.5) * 0.2;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return { side, node: best };
  }

  function aiDuplicatorResponse(spoilerSide, spoilerNode) {
    // Return a node in the opposite graph that preserves partial isomorphism, or null.
    const wantRight = spoilerSide === "L";
    const targetGraph = wantRight ? right : left;
    const n = targetGraph.n;

    const pebbledOpp = pairs.map(p => wantRight ? p.R : p.L);
    const pebbledSame = pairs.map(p => wantRight ? p.L : p.R);

    let best = -1;
    let bestScore = -1e9;

    for (let cand = 0; cand < n; cand++) {
      // Tentative pair normalized to (L,R).
      const L = spoilerSide === "L" ? spoilerNode : cand;
      const R = spoilerSide === "L" ? cand : spoilerNode;
      const next = pairs.concat([{ L, R, color: "#000" }]);
      if (!checkPartialIso(next)) continue;

      // Heuristic: match adjacency vector to existing pebbles.
      let score = 0;
      for (let k = 0; k < pairs.length; k++) {
        const aSame = spoilerSide === "L"
          ? left.adj[spoilerNode * left.n + pebbledSame[k]]
          : right.adj[spoilerNode * right.n + pebbledSame[k]];
        const aOpp = wantRight
          ? right.adj[cand * right.n + pebbledOpp[k]]
          : left.adj[cand * left.n + pebbledOpp[k]];
        score -= Math.abs(aSame - aOpp) * 1.2;
      }
      // Prefer not repeating too much unless forced.
      let repeats = 0;
      for (let k = 0; k < pebbledOpp.length; k++) if (pebbledOpp[k] === cand) repeats++;
      score -= repeats * 0.25;
      score += (rng() - 0.5) * 0.05;

      if (score > bestScore) {
        bestScore = score;
        best = cand;
      }
    }
    return best >= 0 ? best : null;
  }

  function undo() {
    if (!active && !ended && !left) return;
    if (pending) {
      pending = null;
      setStatus("Pending move cleared. Continue.", roundTiny());
      draw();
      return;
    }
    if (pairs.length === 0) return;
    pairs.pop();
    ended = false;
    active = true;
    if (mode === "duplicator") {
      pending = chooseSpoilerMove();
      setStatus("Undo. You are Duplicator. Respond on the other graph.", roundTiny());
    } else {
      setStatus("Undo. You are Spoiler. Click a node on either graph.", roundTiny());
    }
    draw();
  }

  // Rendering
  function draw() {
    ctx.fillStyle = "#07080c";
    ctx.fillRect(0, 0, W, H);
    if (!left || !right) {
      drawFrameOnly();
      return;
    }

    const rects = panelRects();
    drawPanel(rects.left, "Left");
    drawPanel(rects.right, "Right");

    drawGraph(left, rects.left, "L");
    drawGraph(right, rects.right, "R");

    drawPebbles();
    drawPending();
    drawHover();
    drawDivider(rects);
  }

  function drawFrameOnly() {
    const rects = panelRects();
    drawDivider(rects);
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = "rgba(255,255,255,.08)";
    ctx.fillRect(rects.left.x, rects.left.y, rects.left.w, rects.left.h);
    ctx.fillRect(rects.right.x, rects.right.y, rects.right.w, rects.right.h);
    ctx.globalAlpha = 1;
  }

  function drawDivider(rects) {
    const mid = rects.left.x + rects.left.w + rects.gap / 2;
    ctx.strokeStyle = "rgba(255,255,255,.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(mid + 0.5, rects.left.y);
    ctx.lineTo(mid + 0.5, rects.left.y + rects.left.h);
    ctx.stroke();
  }

  function drawPanel(rect, label) {
    ctx.save();
    ctx.globalAlpha = 0.10;
    ctx.fillStyle = "rgba(255,255,255,.10)";
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.globalAlpha = 1;

    ctx.fillStyle = "rgba(255,255,255,.60)";
    ctx.font = `${12 * DPR}px ui-sans-serif, system-ui`;
    ctx.textBaseline = "top";
    ctx.fillText(label, rect.x + 10 * DPR, rect.y + 10 * DPR);
    ctx.restore();
  }

  function drawGraph(g, rect, side) {
    const n = g.n;
    const pos = g.pos;

    // Edges
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,.16)";
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const xi = pos[i * 2 + 0], yi = pos[i * 2 + 1];
      for (let j = i + 1; j < n; j++) {
        if (!g.adj[i * n + j]) continue;
        const xj = pos[j * 2 + 0], yj = pos[j * 2 + 1];
        ctx.moveTo(xi, yi);
        ctx.lineTo(xj, yj);
      }
    }
    ctx.stroke();

    // Nodes
    const r = 7.2 * DPR;
    for (let i = 0; i < n; i++) {
      const x = pos[i * 2 + 0], y = pos[i * 2 + 1];
      const inRect = x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
      if (!inRect) continue;
      ctx.fillStyle = "rgba(0,0,0,.55)";
      ctx.beginPath();
      ctx.arc(x, y, r + 2.0 * DPR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(255,255,255,.78)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      // A tiny notch to reduce perfect uniformity.
      ctx.fillStyle = "rgba(0,0,0,.20)";
      ctx.beginPath();
      ctx.arc(x - 1.6 * DPR, y - 1.3 * DPR, 2.3 * DPR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPebbles() {
    if (!pairs.length) return;
    const r = 9.6 * DPR;
    for (let k = 0; k < pairs.length; k++) {
      const p = pairs[k];
      const col = p.color;
      const lx = left.pos[p.L * 2 + 0], ly = left.pos[p.L * 2 + 1];
      const rx = right.pos[p.R * 2 + 0], ry = right.pos[p.R * 2 + 1];

      ctx.lineWidth = 2.2 * DPR;
      ctx.strokeStyle = col;

      ctx.beginPath();
      ctx.arc(lx, ly, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(rx, ry, r, 0, Math.PI * 2);
      ctx.stroke();

      // Label number
      ctx.fillStyle = "rgba(0,0,0,.80)";
      ctx.font = `${11 * DPR}px ui-sans-serif, system-ui`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(k + 1), lx, ly);
      ctx.fillText(String(k + 1), rx, ry);
    }
    ctx.textAlign = "start";
    ctx.textBaseline = "alphabetic";
  }

  function drawPending() {
    if (!pending || !left || !right) return;
    const g = pending.side === "L" ? left : right;
    const x = g.pos[pending.node * 2 + 0];
    const y = g.pos[pending.node * 2 + 1];
    ctx.lineWidth = 2.4 * DPR;
    ctx.strokeStyle = "rgba(255,255,255,.82)";
    ctx.beginPath();
    ctx.arc(x, y, 12.5 * DPR, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawHover() {
    if (!hover || !left || !right) return;
    const g = hover.side === "L" ? left : right;
    const x = g.pos[hover.node * 2 + 0];
    const y = g.pos[hover.node * 2 + 1];
    ctx.lineWidth = 2.0 * DPR;
    ctx.strokeStyle = "rgba(183,255,221,.85)";
    ctx.beginPath();
    ctx.arc(x, y, 11.5 * DPR, 0, Math.PI * 2);
    ctx.stroke();
  }

  function hitTest(ev) {
    if (!left || !right) return null;
    const r = canvas.getBoundingClientRect();
    const x = (ev.clientX - r.left) * DPR;
    const y = (ev.clientY - r.top) * DPR;
    const rects = panelRects();
    const rr = 12.5 * DPR;
    function testGraph(g, side) {
      const n = g.n;
      for (let i = 0; i < n; i++) {
        const px = g.pos[i * 2 + 0];
        const py = g.pos[i * 2 + 1];
        const dx = x - px, dy = y - py;
        if (dx * dx + dy * dy <= rr * rr) return { side, node: i };
      }
      return null;
    }
    // Prefer the side you are actually in, but allow overlap.
    if (x < rects.right.x) return testGraph(left, "L") || testGraph(right, "R");
    return testGraph(right, "R") || testGraph(left, "L");
  }

  function clickNode(side, node) {
    if (!active || ended || !left || !right) return;
    if (pairs.length >= maxRounds) return;

    if (mode === "duplicator") {
      if (!pending) {
        pending = chooseSpoilerMove();
      }
      if (side === pending.side) {
        setStatus("Pick on the other graph.", roundTiny());
        draw();
        return;
      }

      const L = pending.side === "L" ? pending.node : node;
      const R = pending.side === "L" ? node : pending.node;
      const ok = addPair(L, R);
      if (!ok) {
        finish("Rule broke. Spoiler wins this round.", "A mismatch appeared among pebbled edges.");
        return;
      }
      if (ended) return;
      pending = chooseSpoilerMove();
      setStatus("Good. Next spoiler move is marked. Respond.", roundTiny());
      draw();
      return;
    }

    // mode === "spoiler"
    const response = aiDuplicatorResponse(side, node);
    if (response == null) {
      finish("No valid response. You broke the match.", "That is a Spoiler win.");
      return;
    }
    const L = side === "L" ? node : response;
    const R = side === "L" ? response : node;
    const ok = addPair(L, R);
    if (!ok) {
      // This should not happen since AI chose a preserving response, but keep it safe.
      finish("Mismatch detected.", "The rule failed after the response.");
      return;
    }
    if (ended) return;
    setStatus("AI responded. Click again to continue.", roundTiny());
    draw();
  }

  function updateHover(ev) {
    const h = hitTest(ev);
    hover = h;
    draw();
  }

  // UI wiring
  loadPrefs();
  mode = modeSel.value;
  maxRounds = parseInt(roundSel.value, 10);

  newBtn.addEventListener("click", startNew);
  undoBtn.addEventListener("click", undo);
  helpBtn.addEventListener("click", () => {
    if (typeof helpDlg.showModal === "function") {
      helpDlg.showModal();
    } else {
      setStatus("Each round is one pair of pebbles. Keep edge relations among pebbled nodes matched across graphs.", "If you are Spoiler, try to force a mismatch. If you are Duplicator, try to prevent it.");
      draw();
    }
  });
  modeSel.addEventListener("change", () => { savePrefs(); if (active) startNew(); });
  roundSel.addEventListener("change", () => { savePrefs(); if (active) startNew(); });
  sizeSel.addEventListener("change", () => { savePrefs(); if (active) startNew(); });

  canvas.addEventListener("pointermove", updateHover);
  canvas.addEventListener("pointerleave", () => { hover = null; draw(); });
  canvas.addEventListener("pointerdown", (ev) => {
    const h = hitTest(ev);
    if (!h) return;
    clickNode(h.side, h.node);
  });

  window.addEventListener("keydown", (ev) => {
    if (ev.key === "n" || ev.key === "N") startNew();
    if (ev.key === "u" || ev.key === "U") undo();
    if (ev.key === "?") {
      if (typeof helpDlg.showModal === "function") {
        helpDlg.showModal();
      } else {
        setStatus("Each round is one pair of pebbles. Keep edge relations among pebbled nodes matched across graphs.", "If you are Spoiler, try to force a mismatch. If you are Duplicator, try to prevent it.");
        draw();
      }
    }
  });

  window.addEventListener("resize", resize);
  resize();
})();

