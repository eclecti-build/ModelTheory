(() => {
  const el = (id) => document.getElementById(id);

  const leftCanvas = el("left");
  const rightCanvas = el("right");
  const linksCanvas = el("links");

  const newBtn = el("newBtn");
  const resetBtn = el("resetBtn");
  const swapBtn = el("swapBtn");

  const nInput = el("nInput");
  const pInput = el("pInput");
  const kInput = el("kInput");
  const nOut = el("nOut");
  const pOut = el("pOut");
  const kOut = el("kOut");

  const roundPill = el("roundPill");
  const modePill = el("modePill");
  const rulePill = el("rulePill");
  const pairsList = el("pairs");

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function fmtPct(x) {
    return `${Math.round(x * 100)}%`;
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

  function makeGraph(n, p, rand) {
    const adj = Array.from({ length: n }, () => Array(n).fill(false));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rand() < p) {
          adj[i][j] = true;
          adj[j][i] = true;
        }
      }
    }
    const pos = [];
    const jitter = 0.09;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = 0.38 + (rand() - 0.5) * 0.06;
      const x = 0.5 + Math.cos(a) * r + (rand() - 0.5) * jitter;
      const y = 0.5 + Math.sin(a) * r + (rand() - 0.5) * jitter;
      pos.push({ x: clamp(x, 0.05, 0.95), y: clamp(y, 0.05, 0.95) });
    }
    return { n, p, adj, pos };
  }

  function colorFor(order, alpha = 1) {
    const h = (210 + order * 44) % 360;
    return `hsla(${h}, 85%, 64%, ${alpha})`;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function pickBest(cands) {
    let best = cands[0];
    for (let i = 1; i < cands.length; i++) {
      const c = cands[i];
      if (c.mismatches < best.mismatches) best = c;
      else if (c.mismatches === best.mismatches && c.matches > best.matches) best = c;
      else if (
        c.mismatches === best.mismatches &&
        c.matches === best.matches &&
        c.randTie > best.randTie
      )
        best = c;
    }
    return best;
  }

  const state = {
    n: 12,
    p: 0.26,
    k: 6,
    round: 0,
    playing: true,
    verdict: "",
    left: null,
    right: null,
    pairs: [],
    mapLtoR: new Map(),
    mapRtoL: new Map(),
    last: null, // { side: "L" | "R", a: number, b: number }
    seed: Math.floor(Math.random() * 1e9),
  };

  function savePrefs() {
    try {
      const prefs = { n: state.n, p: state.p, k: state.k };
      localStorage.setItem("mt_7o7_b7c_prefs", JSON.stringify(prefs));
    } catch {}
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem("mt_7o7_b7c_prefs");
      if (!raw) return;
      const p = JSON.parse(raw);
      if (typeof p.n === "number") state.n = clamp(Math.round(p.n), 6, 18);
      if (typeof p.p === "number") state.p = clamp(p.p, 0.08, 0.55);
      if (typeof p.k === "number") state.k = clamp(Math.round(p.k), 1, 12);
    } catch {}
  }

  function syncInputs() {
    nInput.value = String(state.n);
    pInput.value = String(state.p.toFixed(2));
    kInput.value = String(state.k);
    nOut.textContent = String(state.n);
    pOut.textContent = fmtPct(state.p);
    kOut.textContent = String(state.k);
  }

  function resetRounds() {
    state.round = 0;
    state.playing = true;
    state.verdict = "";
    state.pairs = [];
    state.mapLtoR = new Map();
    state.mapRtoL = new Map();
    state.last = null;
    render();
  }

  function newGraphs() {
    state.seed = (state.seed + 1 + Math.floor(Math.random() * 1e6)) >>> 0;
    const rand = mulberry32(state.seed);
    state.left = makeGraph(state.n, state.p, rand);
    state.right = makeGraph(state.n, state.p, rand);
    resetRounds();
  }

  function rebuildMapsFromPairs() {
    state.mapLtoR = new Map();
    state.mapRtoL = new Map();
    for (const pr of state.pairs) {
      state.mapLtoR.set(pr.l, pr.r);
      state.mapRtoL.set(pr.r, pr.l);
    }
  }

  function swapSides() {
    const tmp = state.left;
    state.left = state.right;
    state.right = tmp;
    state.pairs = state.pairs.map((pr) => ({ l: pr.r, r: pr.l }));
    if (state.last) {
      state.last = { side: state.last.side === "L" ? "R" : "L", a: state.last.b, b: state.last.a };
    }
    rebuildMapsFromPairs();
    render();
  }

  function isPartialIsomorphism() {
    const L = state.left;
    const R = state.right;
    const ps = state.pairs;
    if (state.mapLtoR.size !== ps.length) return false;
    if (state.mapRtoL.size !== ps.length) return false;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const li = ps[i].l;
        const lj = ps[j].l;
        const ri = ps[i].r;
        const rj = ps[j].r;
        if (L.adj[li][lj] !== R.adj[ri][rj]) return false;
      }
    }
    return true;
  }

  function candidateScores(pickSide, pickedNode) {
    const L = state.left;
    const R = state.right;
    const used = new Set();
    const out = [];

    if (pickSide === "L") {
      for (const pr of state.pairs) used.add(pr.r);
      for (let cand = 0; cand < R.n; cand++) {
        if (used.has(cand)) continue;
        let matches = 0;
        let mismatches = 0;
        for (const pr of state.pairs) {
          const want = L.adj[pickedNode][pr.l];
          const got = R.adj[cand][pr.r];
          if (want === got) matches++;
          else mismatches++;
        }
        out.push({ cand, matches, mismatches, randTie: Math.random() });
      }
      return out;
    }

    for (const pr of state.pairs) used.add(pr.l);
    for (let cand = 0; cand < L.n; cand++) {
      if (used.has(cand)) continue;
      let matches = 0;
      let mismatches = 0;
      for (const pr of state.pairs) {
        const want = R.adj[pickedNode][pr.r];
        const got = L.adj[cand][pr.l];
        if (want === got) matches++;
        else mismatches++;
      }
      out.push({ cand, matches, mismatches, randTie: Math.random() });
    }
    return out;
  }

  function duplicatorResponse(pickSide, pickedNode) {
    if (pickSide === "L") {
      if (state.mapLtoR.has(pickedNode)) return state.mapLtoR.get(pickedNode);
    } else {
      if (state.mapRtoL.has(pickedNode)) return state.mapRtoL.get(pickedNode);
    }

    const scores = candidateScores(pickSide, pickedNode);
    if (scores.length === 0) return 0;
    const best = pickBest(scores);
    return best.cand;
  }

  function applyMove(pickSide, pickedNode, responseNode) {
    if (pickSide === "L") {
      state.pairs.push({ l: pickedNode, r: responseNode });
      state.mapLtoR.set(pickedNode, responseNode);
      state.mapRtoL.set(responseNode, pickedNode);
      state.last = { side: "L", a: pickedNode, b: responseNode };
    } else {
      state.pairs.push({ l: responseNode, r: pickedNode });
      state.mapLtoR.set(responseNode, pickedNode);
      state.mapRtoL.set(pickedNode, responseNode);
      state.last = { side: "R", a: responseNode, b: pickedNode };
    }
    state.round++;
  }

  function finishVerdict() {
    if (!state.playing) return;
    if (!isPartialIsomorphism()) {
      state.playing = false;
      state.verdict = "Spoiler wins. The pairing broke.";
      return;
    }
    if (state.round >= state.k) {
      state.playing = false;
      state.verdict = "Duplicator survives the rounds.";
    }
  }

  function spoilerPick(side, node) {
    if (!state.playing) return;
    if (state.round >= state.k) return;

    const resp = duplicatorResponse(side, node);
    applyMove(side, node, resp);
    finishVerdict();
    render();
  }

  function nodePx(g, idx, w, h) {
    const pad = Math.min(w, h) * 0.09;
    const x = pad + g.pos[idx].x * (w - 2 * pad);
    const y = pad + g.pos[idx].y * (h - 2 * pad);
    return { x, y };
  }

  function resizeCanvasToCss(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    return { rect, dpr, w, h };
  }

  function hitTest(canvas, g, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const w = rect.width;
    const h = rect.height;
    const r = Math.max(12, Math.min(w, h) * 0.045);
    let best = -1;
    let bestD2 = r * r;
    for (let i = 0; i < g.n; i++) {
      const px = nodePx(g, i, w, h);
      const dx = px.x - x;
      const dy = px.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD2) {
        best = i;
        bestD2 = d2;
      }
    }
    return best;
  }

  function drawGraph(canvas, g, which) {
    const { w, h, dpr } = resizeCanvasToCss(canvas);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "rgba(255,255,255,0.03)");
    bg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const nodeR = clamp(Math.min(w, h) * 0.035, 10 * dpr, 18 * dpr);

    ctx.lineWidth = 1 * dpr;
    ctx.strokeStyle = "rgba(233, 237, 246, 0.10)";
    for (let i = 0; i < g.n; i++) {
      for (let j = i + 1; j < g.n; j++) {
        if (!g.adj[i][j]) continue;
        const a = nodePx(g, i, w, h);
        const b = nodePx(g, j, w, h);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    const orderByNode = new Map();
    for (let i = 0; i < state.pairs.length; i++) {
      const pr = state.pairs[i];
      const idx = which === "L" ? pr.l : pr.r;
      orderByNode.set(idx, i);
    }

    for (let i = 0; i < g.n; i++) {
      const p = nodePx(g, i, w, h);
      const ord = orderByNode.has(i) ? orderByNode.get(i) : -1;
      const fill = ord >= 0 ? colorFor(ord, 0.95) : "rgba(233,237,246,0.92)";

      ctx.beginPath();
      ctx.arc(p.x, p.y, nodeR, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(5, 10, 24, 0.65)";
      ctx.fill();

      ctx.lineWidth = (ord >= 0 ? 2.6 : 1.2) * dpr;
      ctx.strokeStyle = ord >= 0 ? fill : "rgba(233,237,246,0.22)";
      ctx.stroke();

      if (state.last) {
        const isLastHere =
          which === "L"
            ? (state.last.side === "L" && state.last.a === i) ||
              (state.last.side === "R" && state.last.a === i)
            : (state.last.side === "L" && state.last.b === i) ||
              (state.last.side === "R" && state.last.b === i);
        if (isLastHere) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, nodeR + 7 * dpr, 0, Math.PI * 2);
          ctx.lineWidth = 2.0 * dpr;
          ctx.strokeStyle = "rgba(255,255,255,0.30)";
          ctx.stroke();
        }
      }

      ctx.font = `${Math.floor(12 * dpr)}px ui-sans-serif, system-ui, Segoe UI, Arial`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = ord >= 0 ? "rgba(10, 14, 30, 0.92)" : "rgba(10, 14, 30, 0.86)";
      ctx.fillText(String(i + 1), p.x, p.y + 0.5 * dpr);
    }
  }

  function drawLinks() {
    const links = resizeCanvasToCss(linksCanvas);
    const ctx = linksCanvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, links.w, links.h);

    const leftRect = leftCanvas.getBoundingClientRect();
    const rightRect = rightCanvas.getBoundingClientRect();
    const linksRect = linksCanvas.getBoundingClientRect();

    const sx = links.w / linksRect.width;
    const sy = links.h / linksRect.height;

    function pointInLinks(canvas, g, idx) {
      const r = canvas.getBoundingClientRect();
      const px = nodePx(g, idx, r.width, r.height);
      const clientX = r.left + px.x;
      const clientY = r.top + px.y;
      return { x: (clientX - linksRect.left) * sx, y: (clientY - linksRect.top) * sy };
    }

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (let i = 0; i < state.pairs.length; i++) {
      const pr = state.pairs[i];
      const a = pointInLinks(leftCanvas, state.left, pr.l);
      const b = pointInLinks(rightCanvas, state.right, pr.r);
      ctx.lineWidth = 2.2 * links.dpr;
      ctx.strokeStyle = colorFor(i, 0.38);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      const midX = lerp(a.x, b.x, 0.5);
      const bend = Math.sign(b.x - a.x) || 1;
      const c1x = lerp(a.x, midX, 0.8);
      const c2x = lerp(midX, b.x, 0.2);
      const c1y = a.y + bend * 6 * links.dpr;
      const c2y = b.y - bend * 6 * links.dpr;
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, b.x, b.y);
      ctx.stroke();
    }

    ctx.setLineDash([6 * links.dpr, 7 * links.dpr]);
    ctx.lineWidth = 1.2 * links.dpr;
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.beginPath();
    ctx.moveTo((leftRect.right - linksRect.left) * sx, 0);
    ctx.lineTo((leftRect.right - linksRect.left) * sx, links.h);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function renderPairs() {
    pairsList.innerHTML = "";
    if (state.pairs.length === 0) {
      const li = document.createElement("li");
      li.textContent = "No pairs yet. Click any node.";
      pairsList.appendChild(li);
      return;
    }
    for (let i = 0; i < state.pairs.length; i++) {
      const pr = state.pairs[i];
      const li = document.createElement("li");
      li.style.color = colorFor(i, 0.95);
      li.textContent = `L${pr.l + 1} ↔ R${pr.r + 1}`;
      pairsList.appendChild(li);
    }
  }

  function renderPills() {
    roundPill.textContent = `Round ${state.round} of ${state.k}`;
    if (state.playing) {
      modePill.textContent = "You are Spoiler. The program is Duplicator.";
      rulePill.textContent = "Goal: keep or break partial isomorphism.";
    } else {
      modePill.textContent = state.verdict || "Done.";
      rulePill.textContent = isPartialIsomorphism()
        ? "Final pairing still matches edges among chosen nodes."
        : "Mismatch found among chosen nodes.";
    }
  }

  function render() {
    if (!state.left || !state.right) return;
    drawGraph(leftCanvas, state.left, "L");
    drawGraph(rightCanvas, state.right, "R");
    drawLinks();
    renderPairs();
    renderPills();
  }

  function initEvents() {
    newBtn.addEventListener("click", () => newGraphs());
    resetBtn.addEventListener("click", () => resetRounds());
    swapBtn.addEventListener("click", () => swapSides());

    nInput.addEventListener("input", () => {
      state.n = clamp(parseInt(nInput.value, 10) || 12, 6, 18);
      syncInputs();
    });
    pInput.addEventListener("input", () => {
      state.p = clamp(parseFloat(pInput.value) || 0.26, 0.08, 0.55);
      syncInputs();
    });
    kInput.addEventListener("input", () => {
      state.k = clamp(parseInt(kInput.value, 10) || 6, 1, 12);
      syncInputs();
      renderPills();
    });

    const commitSettings = () => {
      savePrefs();
      newGraphs();
    };
    nInput.addEventListener("change", commitSettings);
    pInput.addEventListener("change", commitSettings);
    kInput.addEventListener("change", () => {
      savePrefs();
      resetRounds();
    });

    leftCanvas.addEventListener("pointerdown", (e) => {
      const node = hitTest(leftCanvas, state.left, e.clientX, e.clientY);
      if (node >= 0) spoilerPick("L", node);
    });
    rightCanvas.addEventListener("pointerdown", (e) => {
      const node = hitTest(rightCanvas, state.right, e.clientX, e.clientY);
      if (node >= 0) spoilerPick("R", node);
    });

    const onResize = () => render();
    window.addEventListener("resize", onResize);

    if ("ResizeObserver" in window) {
      const ro = new ResizeObserver(() => render());
      ro.observe(leftCanvas);
      ro.observe(rightCanvas);
      ro.observe(linksCanvas);
    }

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) render();
    });
  }

  function boot() {
    loadPrefs();
    syncInputs();
    initEvents();
    newGraphs();
  }

  boot();
})();

