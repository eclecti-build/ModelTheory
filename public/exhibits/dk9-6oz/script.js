(() => {
  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false });

  const elTurn = document.getElementById("turn");
  const elMapped = document.getElementById("mapped");
  const elStatus = document.getElementById("status");
  const elHint = document.getElementById("hint");

  const btnNew = document.getElementById("newGame");
  const btnUndo = document.getElementById("undo");
  const selRounds = document.getElementById("rounds");
  const selSize = document.getElementById("size");
  const selDensity = document.getElementById("density");

  const COLORS = ["#59e0ff", "#b3ff5a", "#ff7ad9"];
  const INK = "rgba(233,238,247,0.92)";

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = t;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeGraph(n, p, rnd) {
    const colors = new Uint8Array(n);
    for (let i = 0; i < n; i++) colors[i] = (rnd() * 3) | 0;

    const adj = new Uint8Array(n * n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rnd() < p) {
          adj[i * n + j] = 1;
          adj[j * n + i] = 1;
        }
      }
    }

    const x = new Float32Array(n);
    const y = new Float32Array(n);
    const vx = new Float32Array(n);
    const vy = new Float32Array(n);
    return { n, colors, adj, x, y, vx, vy };
  }

  function cloneGraphWithPermutation(g, perm) {
    const n = g.n;
    const colors = new Uint8Array(n);
    for (let i = 0; i < n; i++) colors[i] = g.colors[perm[i]];

    const adj = new Uint8Array(n * n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        adj[i * n + j] = g.adj[perm[i] * n + perm[j]];
      }
    }

    const x = new Float32Array(n);
    const y = new Float32Array(n);
    const vx = new Float32Array(n);
    const vy = new Float32Array(n);
    return { n, colors, adj, x, y, vx, vy };
  }

  function shuffle(n, rnd) {
    const a = new Int32Array(n);
    for (let i = 0; i < n; i++) a[i] = i;
    for (let i = n - 1; i > 0; i--) {
      const j = (rnd() * (i + 1)) | 0;
      const tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  function initLayout(g, bounds, rnd) {
    const { n } = g;
    const pad = Math.min(bounds.w, bounds.h) * 0.12;
    for (let i = 0; i < n; i++) {
      g.x[i] = bounds.x + pad + rnd() * (bounds.w - 2 * pad);
      g.y[i] = bounds.y + pad + rnd() * (bounds.h - 2 * pad);
      g.vx[i] = (rnd() - 0.5) * 20;
      g.vy[i] = (rnd() - 0.5) * 20;
    }
  }

  function stepLayout(g, bounds, dt) {
    const { n, x, y, vx, vy, adj } = g;
    const repulse = 1800;
    const spring = 0.0022;
    const targetLen = Math.min(bounds.w, bounds.h) * 0.18;
    const damp = Math.pow(0.045, dt);

    for (let i = 0; i < n; i++) {
      let fx = 0;
      let fy = 0;
      const xi = x[i];
      const yi = y[i];

      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const dx = xi - x[j];
        const dy = yi - y[j];
        const d2 = dx * dx + dy * dy + 18;
        const inv = 1 / Math.sqrt(d2);
        const f = repulse / d2;
        fx += dx * inv * f;
        fy += dy * inv * f;
      }

      for (let j = 0; j < n; j++) {
        if (!adj[i * n + j]) continue;
        const dx = x[j] - xi;
        const dy = y[j] - yi;
        const d = Math.sqrt(dx * dx + dy * dy) + 0.001;
        const k = (d - targetLen) * spring;
        fx += dx * k;
        fy += dy * k;
      }

      const cx = bounds.x + bounds.w * 0.5;
      const cy = bounds.y + bounds.h * 0.5;
      fx += (cx - xi) * 0.0014;
      fy += (cy - yi) * 0.0014;

      vx[i] = (vx[i] + fx * dt) * damp;
      vy[i] = (vy[i] + fy * dt) * damp;
    }

    const r = 12;
    for (let i = 0; i < n; i++) {
      x[i] += vx[i] * dt * 60;
      y[i] += vy[i] * dt * 60;
      x[i] = clamp(x[i], bounds.x + r, bounds.x + bounds.w - r);
      y[i] = clamp(y[i], bounds.y + r, bounds.y + bounds.h - r);
    }
  }

  function edge(g, i, j) {
    return g.adj[i * g.n + j] === 1;
  }

  let dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  let W = 800;
  let H = 600;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const nextDpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    dpr = nextDpr;
    W = Math.max(320, rect.width);
    H = Math.max(260, rect.height);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  new ResizeObserver(() => resize()).observe(canvas);
  resize();

  function panelBounds() {
    const pad = 18;
    const gap = Math.max(18, Math.min(56, W * 0.06));
    const usableW = W - pad * 2 - gap;
    const panelW = usableW * 0.5;
    const panelH = H - pad * 2;
    const left = { x: pad, y: pad, w: panelW, h: panelH };
    const right = { x: pad + panelW + gap, y: pad, w: panelW, h: panelH };
    const dividerX = pad + panelW + gap * 0.5;
    return { left, right, dividerX };
  }

  function setStatus(text) {
    elStatus.textContent = text;
  }

  function setHint(text) {
    elHint.textContent = text;
  }

  let rnd = mulberry32((Math.random() * 1e9) | 0);
  let graphA = null;
  let graphB = null;

  let maxRounds = 8;
  let nNodes = 14;
  let density = 0.18;

  let pending = null; // { side: "A" | "B", id: number }
  let gameOver = false;
  let history = [];
  let mapA = new Map(); // a -> b
  let mapB = new Map(); // b -> a

  function unmappedCount() {
    return mapA.size;
  }

  function updateHUD() {
    elTurn.textContent = String(Math.min(maxRounds, history.length + 1));
    elMapped.textContent = String(unmappedCount());
    btnUndo.disabled = history.length === 0;
  }

  function isCompatibleMove(side, moveId, replyId) {
    if (side === "A") {
      if (graphA.colors[moveId] !== graphB.colors[replyId]) return false;
      for (const [a, b] of mapA) {
        if (edge(graphA, moveId, a) !== edge(graphB, replyId, b)) return false;
      }
      return true;
    }
    if (graphB.colors[moveId] !== graphA.colors[replyId]) return false;
    for (const [b, a] of mapB) {
      if (edge(graphB, moveId, b) !== edge(graphA, replyId, a)) return false;
    }
    return true;
  }

  function compatibilityCount(side, id) {
    let c = 0;
    if (side === "A") {
      if (mapA.has(id)) return 0;
      for (let b = 0; b < graphB.n; b++) {
        if (mapB.has(b)) continue;
        if (isCompatibleMove("A", id, b)) c++;
      }
      return c;
    }
    if (mapB.has(id)) return 0;
    for (let a = 0; a < graphA.n; a++) {
      if (mapA.has(a)) continue;
      if (isCompatibleMove("B", id, a)) c++;
    }
    return c;
  }

  function pickMove() {
    const hasMoves = history.length < maxRounds;
    if (!hasMoves) return null;

    let best = null;
    let bestScore = Infinity;

    const scoreOf = (count, tie) => count * 1000 + tie;

    for (let a = 0; a < graphA.n; a++) {
      if (mapA.has(a)) continue;
      const count = compatibilityCount("A", a);
      const rarity = colorRarity(graphA, a);
      const tie = (3 - rarity) * 3 + ((rnd() * 100) | 0);
      const s = scoreOf(count, tie);
      if (s < bestScore) {
        bestScore = s;
        best = { side: "A", id: a, count };
      }
    }

    for (let b = 0; b < graphB.n; b++) {
      if (mapB.has(b)) continue;
      const count = compatibilityCount("B", b);
      const rarity = colorRarity(graphB, b);
      const tie = (3 - rarity) * 3 + ((rnd() * 100) | 0);
      const s = scoreOf(count, tie);
      if (s < bestScore) {
        bestScore = s;
        best = { side: "B", id: b, count };
      }
    }

    if (!best) return null;
    return { side: best.side, id: best.id, count: best.count };
  }

  function colorRarity(g, id) {
    const col = g.colors[id];
    let k = 0;
    for (let i = 0; i < g.n; i++) if (g.colors[i] === col) k++;
    if (k <= 3) return 0;
    if (k <= 5) return 1;
    return 2;
  }

  function startNewGame() {
    maxRounds = parseInt(selRounds.value, 10);
    nNodes = parseInt(selSize.value, 10);
    density = parseFloat(selDensity.value);

    const seed =
      (self.crypto && crypto.getRandomValues
        ? crypto.getRandomValues(new Uint32Array(1))[0]
        : ((Math.random() * 1e9) | 0)) >>> 0;
    rnd = mulberry32(seed);

    graphA = makeGraph(nNodes, density, rnd);
    const perm = shuffle(nNodes, rnd);
    graphB = cloneGraphWithPermutation(graphA, perm);

    const flipRate = clamp(0.06 + rnd() * 0.06, 0.04, 0.12);
    for (let i = 0; i < nNodes; i++) {
      if (rnd() < 0.07) graphB.colors[i] = (graphB.colors[i] + 1 + ((rnd() * 2) | 0)) % 3;
      for (let j = i + 1; j < nNodes; j++) {
        if (rnd() < flipRate) {
          const v = graphB.adj[i * nNodes + j] ? 0 : 1;
          graphB.adj[i * nNodes + j] = v;
          graphB.adj[j * nNodes + i] = v;
        }
      }
    }

    mapA = new Map();
    mapB = new Map();
    history = [];
    gameOver = false;

    const { left, right } = panelBounds();
    initLayout(graphA, left, rnd);
    initLayout(graphB, right, rnd);

    pending = pickMove();
    if (!pending) {
      gameOver = true;
      setStatus("No moves. Try a new game.");
    } else if (pending.count === 0) {
      gameOver = true;
      setStatus("No reply exists for the highlighted move. Try a new game.");
    } else {
      setStatus("A move is highlighted. Reply in the other graph.");
    }
    setHint(
      "Click the highlighted move's reply. Your choice must match color, and it must agree on edges to all mapped nodes."
    );
    updateHUD();
  }

  function undo() {
    if (history.length === 0) return;
    const last = history.pop();
    if (last.pending.side === "A") {
      mapA.delete(last.pending.id);
      mapB.delete(last.reply);
    } else {
      mapB.delete(last.pending.id);
      mapA.delete(last.reply);
    }
    pending = { side: last.pending.side, id: last.pending.id, count: last.pending.count };
    gameOver = false;
    setStatus("Undid the last reply. Pick a different node.");
    updateHUD();
  }

  function onReply(replyId) {
    if (!pending || gameOver) return;

    const replySide = pending.side === "A" ? "B" : "A";
    if (replySide === "B") {
      if (mapB.has(replyId)) {
        setStatus("That node is already mapped. Pick an unmapped node.");
        return;
      }
      if (!isCompatibleMove("A", pending.id, replyId)) {
        gameOver = true;
        setStatus("Mismatch. The pairing broke on color or edges.");
        return;
      }
      mapA.set(pending.id, replyId);
      mapB.set(replyId, pending.id);
      history.push({ pending: { side: pending.side, id: pending.id, count: pending.count }, reply: replyId });
    } else {
      if (mapA.has(replyId)) {
        setStatus("That node is already mapped. Pick an unmapped node.");
        return;
      }
      if (!isCompatibleMove("B", pending.id, replyId)) {
        gameOver = true;
        setStatus("Mismatch. The pairing broke on color or edges.");
        return;
      }
      mapB.set(pending.id, replyId);
      mapA.set(replyId, pending.id);
      history.push({ pending: { side: pending.side, id: pending.id, count: pending.count }, reply: replyId });
    }

    if (history.length >= maxRounds) {
      gameOver = true;
      pending = null;
      setStatus("You held the match for all rounds.");
      updateHUD();
      return;
    }

    pending = pickMove();
    if (!pending) {
      gameOver = true;
      setStatus("No more moves. Try a new game.");
    } else if (pending.count === 0) {
      gameOver = true;
      setStatus("No reply exists for the highlighted move. The graphs differ at this depth.");
    } else {
      setStatus("Good reply. A new move is highlighted.");
    }
    updateHUD();
  }

  function pickNodeAt(g, mx, my) {
    const r = 14;
    let best = -1;
    let bestD2 = (r + 8) * (r + 8);
    for (let i = 0; i < g.n; i++) {
      const dx = g.x[i] - mx;
      const dy = g.y[i] - my;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (!graphA || !graphB || !pending) return;
    if (gameOver) return;

    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    const replySide = pending.side === "A" ? "B" : "A";
    if (replySide === "A") {
      const id = pickNodeAt(graphA, mx, my);
      if (id !== -1) onReply(id);
    } else {
      const id = pickNodeAt(graphB, mx, my);
      if (id !== -1) onReply(id);
    }
  });

  btnNew.addEventListener("click", () => startNewGame());
  btnUndo.addEventListener("click", () => undo());
  selRounds.addEventListener("change", () => startNewGame());
  selSize.addEventListener("change", () => startNewGame());
  selDensity.addEventListener("change", () => startNewGame());

  let lastT = performance.now();

  function drawPanelLabel(bounds, label) {
    ctx.save();
    ctx.font = "600 12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial";
    ctx.fillStyle = "rgba(233,238,247,0.72)";
    ctx.fillText(label, bounds.x + 10, bounds.y + 18);
    ctx.restore();
  }

  function drawEdges(g, bounds) {
    const { n } = g;
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(233,238,247,0.10)";
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!g.adj[i * n + j]) continue;
        ctx.moveTo(g.x[i], g.y[i]);
        ctx.lineTo(g.x[j], g.y[j]);
      }
    }
    ctx.stroke();

    ctx.strokeStyle = "rgba(233,238,247,0.13)";
    ctx.strokeRect(bounds.x + 0.5, bounds.y + 0.5, bounds.w - 1, bounds.h - 1);
    ctx.restore();
  }

  function drawMapping() {
    ctx.save();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(233,238,247,0.22)";
    ctx.beginPath();
    for (const [a, b] of mapA) {
      ctx.moveTo(graphA.x[a], graphA.y[a]);
      ctx.lineTo(graphB.x[b], graphB.y[b]);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawNodes(g, side) {
    const { n } = g;
    const r = 10.5;
    const t = performance.now() * 0.001;
    for (let i = 0; i < n; i++) {
      const col = COLORS[g.colors[i] % 3];
      const mapped = side === "A" ? mapA.has(i) : mapB.has(i);

      ctx.save();
      ctx.beginPath();
      ctx.arc(g.x[i], g.y[i], r, 0, TAU);
      ctx.fillStyle = col;
      ctx.globalAlpha = mapped ? 0.85 : 0.95;
      ctx.fill();

      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.globalAlpha = 0.9;
      ctx.stroke();

      if (mapped) {
        ctx.beginPath();
        ctx.arc(g.x[i], g.y[i], r + 4.5, 0, TAU);
        ctx.lineWidth = 2;
        ctx.strokeStyle = "rgba(233,238,247,0.28)";
        ctx.globalAlpha = 1;
        ctx.stroke();
      }

      if (pending && pending.side === side && pending.id === i) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 5.2);
        ctx.beginPath();
        ctx.arc(g.x[i], g.y[i], r + 7.5 + pulse * 2.5, 0, TAU);
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = "rgba(233,238,247,0.75)";
        ctx.globalAlpha = 0.85;
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  function drawDivider(x) {
    ctx.save();
    ctx.strokeStyle = "rgba(233,238,247,0.10)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x, H - 12);
    ctx.stroke();

    ctx.fillStyle = "rgba(233,238,247,0.10)";
    ctx.beginPath();
    ctx.arc(x, 18, 2.2, 0, TAU);
    ctx.arc(x, H - 18, 2.2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawOverlay() {
    ctx.save();
    ctx.font = "600 13px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial";
    ctx.fillStyle = "rgba(233,238,247,0.70)";
    const s = pending
      ? pending.side === "A"
        ? "Move is on the left. Reply on the right."
        : "Move is on the right. Reply on the left."
      : gameOver
        ? "Game over. Start a new game."
        : "Start a new game.";
    ctx.fillText(s, 18, H - 16);
    ctx.restore();
  }

  function frame(now) {
    const dt = clamp((now - lastT) / 1000, 0.001, 0.04);
    lastT = now;

    ctx.fillStyle = "#0b0c10";
    ctx.fillRect(0, 0, W, H);

    if (graphA && graphB) {
      const { left, right, dividerX } = panelBounds();
      stepLayout(graphA, left, dt);
      stepLayout(graphB, right, dt);

      drawEdges(graphA, left);
      drawEdges(graphB, right);
      drawDivider(dividerX);

      drawMapping();
      drawNodes(graphA, "A");
      drawNodes(graphB, "B");

      drawPanelLabel(left, "Left graph");
      drawPanelLabel(right, "Right graph");
      drawOverlay();
    } else {
      ctx.save();
      ctx.fillStyle = INK;
      ctx.font = "650 16px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial";
      ctx.fillText("Loading...", 18, 26);
      ctx.restore();
    }

    requestAnimationFrame(frame);
  }

  startNewGame();
  requestAnimationFrame(frame);
})();

