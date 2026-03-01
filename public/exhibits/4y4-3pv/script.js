(() => {
  const $ = (sel, root = document) => root.querySelector(sel);

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = (n, digits = 2) => Number(n).toFixed(digits).replace(/\.?0+$/, "");

  function hash32(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= h >>> 16;
    h = Math.imul(h, 2246822507) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 3266489909) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
  }

  function makeRng(seed) {
    let x = seed >>> 0;
    return () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0) / 4294967296;
    };
  }

  function makeSeedString() {
    const a = Math.floor(Math.random() * 1e9).toString(36);
    const b = Math.floor(Math.random() * 1e9).toString(36);
    return `${a}-${b}`;
  }

  class Graph {
    constructor(n, p, rng) {
      this.n = n;
      this.adj = new Uint8Array(n * n);
      for (let i = 0; i < n; i++) this.adj[i * n + i] = 0;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const e = rng() < p ? 1 : 0;
          this.adj[i * n + j] = e;
          this.adj[j * n + i] = e;
        }
      }
    }
    edge(i, j) {
      return this.adj[i * this.n + j] === 1;
    }
    degree(i) {
      let d = 0;
      const n = this.n;
      const base = i * n;
      for (let j = 0; j < n; j++) d += this.adj[base + j];
      return d;
    }
  }

  class View {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: false });
      this.dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
      this.w = 0;
      this.h = 0;
      this.hover = -1;
      this.pointer = { x: 0, y: 0, down: false };
      this.layout = null;
      this.graph = null;
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(canvas);
      this.resize();

      canvas.addEventListener("pointermove", (e) => this.onMove(e));
      canvas.addEventListener("pointerdown", (e) => this.onDown(e));
      window.addEventListener("pointerup", () => (this.pointer.down = false));
    }

    setGraph(graph, rng) {
      this.graph = graph;
      const n = graph.n;
      const x = new Float32Array(n);
      const y = new Float32Array(n);
      const vx = new Float32Array(n);
      const vy = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        x[i] = (0.15 + 0.7 * rng()) * this.w;
        y[i] = (0.18 + 0.64 * rng()) * this.h;
        vx[i] = (rng() - 0.5) * 0.2;
        vy[i] = (rng() - 0.5) * 0.2;
      }
      this.layout = { x, y, vx, vy };
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.w = Math.max(1, Math.floor(rect.width));
      this.h = Math.max(1, Math.floor(rect.height));
      this.canvas.width = Math.floor(this.w * this.dpr);
      this.canvas.height = Math.floor(this.h * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    nodeAt(px, py) {
      if (!this.graph || !this.layout) return -1;
      const { x, y } = this.layout;
      const n = this.graph.n;
      const r = this.nodeRadius();
      let best = -1;
      let bestD = r * r;
      for (let i = 0; i < n; i++) {
        const dx = x[i] - px;
        const dy = y[i] - py;
        const d2 = dx * dx + dy * dy;
        if (d2 <= bestD) {
          bestD = d2;
          best = i;
        }
      }
      return best;
    }

    nodeRadius() {
      if (!this.graph) return 10;
      return clamp(Math.min(this.w, this.h) / (this.graph.n * 1.1), 9, 16);
    }

    onMove(e) {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      this.pointer.x = x;
      this.pointer.y = y;
      this.hover = this.nodeAt(x, y);
    }

    onDown(e) {
      if (e.button !== 0) return;
      this.pointer.down = true;
      this.onMove(e);
      const idx = this.hover;
      this.canvas.dispatchEvent(
        new CustomEvent("nodeclick", { detail: { index: idx } })
      );
    }

    stepLayout(iter = 1) {
      if (!this.graph || !this.layout) return;
      const g = this.graph;
      const n = g.n;
      const { x, y, vx, vy } = this.layout;
      const w = this.w;
      const h = this.h;
      const centerX = w * 0.5;
      const centerY = h * 0.52;
      const r = this.nodeRadius();
      const repulse = 2200 / Math.max(10, n);
      const spring = 0.010;
      const damp = 0.88;
      const pull = 0.0022;

      for (let k = 0; k < iter; k++) {
        for (let i = 0; i < n; i++) {
          let fx = 0;
          let fy = 0;
          for (let j = 0; j < n; j++) {
            if (i === j) continue;
            const dx = x[i] - x[j];
            const dy = y[i] - y[j];
            const d2 = dx * dx + dy * dy + 0.001;
            const inv = 1 / Math.sqrt(d2);
            const f = repulse * inv * inv;
            fx += dx * f;
            fy += dy * f;
          }
          for (let j = 0; j < n; j++) {
            if (i === j) continue;
            if (!g.edge(i, j)) continue;
            const dx = x[j] - x[i];
            const dy = y[j] - y[i];
            fx += dx * spring;
            fy += dy * spring;
          }
          fx += (centerX - x[i]) * pull;
          fy += (centerY - y[i]) * pull;
          vx[i] = (vx[i] + fx * 0.00004) * damp;
          vy[i] = (vy[i] + fy * 0.00004) * damp;
        }

        for (let i = 0; i < n; i++) {
          x[i] += vx[i] * 22;
          y[i] += vy[i] * 22;
          x[i] = clamp(x[i], r * 1.2, w - r * 1.2);
          y[i] = clamp(y[i], r * 1.2, h - r * 1.2);
        }
      }
    }

    draw(opts) {
      const ctx = this.ctx;
      const w = this.w;
      const h = this.h;
      ctx.clearRect(0, 0, w, h);

      if (!this.graph || !this.layout) return;
      const g = this.graph;
      const n = g.n;
      const { x, y } = this.layout;
      const r = this.nodeRadius();
      const showEdges = !!opts.showEdges;
      const selected = opts.selectedSet || new Set();
      const pending = opts.pendingIndex ?? -1;
      const accent = opts.accent || "#7bd3ff";
      const faint = "rgba(233,238,248,.08)";

      if (showEdges) {
        ctx.lineWidth = 1;
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            if (!g.edge(i, j)) continue;
            ctx.strokeStyle = faint;
            ctx.beginPath();
            ctx.moveTo(x[i], y[i]);
            ctx.lineTo(x[j], y[j]);
            ctx.stroke();
          }
        }
      }

      for (let i = 0; i < n; i++) {
        const isHover = i === this.hover;
        const isSel = selected.has(i);
        const isPend = i === pending;
        const base = isSel ? "rgba(233,238,248,.94)" : "rgba(233,238,248,.82)";
        const stroke = isPend ? accent : isSel ? "rgba(184,255,138,.85)" : "rgba(255,255,255,.18)";

        ctx.fillStyle = base;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = isPend ? 3 : 2;
        ctx.beginPath();
        ctx.arc(x[i], y[i], r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (isHover && !isPend) {
          ctx.strokeStyle = "rgba(123,211,255,.55)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x[i], y[i], r + 4, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = "rgba(11,13,18,.92)";
        ctx.font = `${Math.max(10, Math.floor(r * 0.8))}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(i + 1), x[i], y[i] + 0.5);
      }
    }
  }

  function isPartialIsomorphism(gA, gB, mapAtoB) {
    const pairs = Array.from(mapAtoB.entries());
    for (let i = 0; i < pairs.length; i++) {
      const [a1, b1] = pairs[i];
      for (let j = i + 1; j < pairs.length; j++) {
        const [a2, b2] = pairs[j];
        if (gA.edge(a1, a2) !== gB.edge(b1, b2)) return false;
      }
    }
    return true;
  }

  function renderMapping(el, mapAtoB) {
    const pairs = Array.from(mapAtoB.entries()).sort((p, q) => p[0] - q[0]);
    if (pairs.length === 0) {
      el.innerHTML = "<strong>Mapping</strong><br/>Empty.";
      return;
    }
    const items = pairs
      .map(([a, b], i) => `<span class="pair">${a + 1} → ${b + 1}</span>`)
      .join(", ");
    el.innerHTML = `<strong>Mapping</strong><br/>${items}`;
  }

  function pickBestResponse(gPickSide, pickedIndex, gA, gB, usedA, usedB, mapAtoB) {
    const fromA = gPickSide === "A";
    const srcG = fromA ? gA : gB;
    const dstG = fromA ? gB : gA;
    const dstUsed = fromA ? usedB : usedA;
    const srcToDstPairs = fromA ? mapAtoB : invertMap(mapAtoB);
    const mapped = Array.from(srcToDstPairs.entries());

    const candidates = [];
    for (let v = 0; v < dstG.n; v++) {
      if (dstUsed.has(v)) continue;
      let ok = true;
      for (const [s, t] of mapped) {
        const e1 = srcG.edge(pickedIndex, s);
        const e2 = dstG.edge(v, t);
        if (e1 !== e2) {
          ok = false;
          break;
        }
      }
      if (ok) candidates.push(v);
    }
    if (candidates.length === 0) return -1;

    const want = srcG.degree(pickedIndex);
    let best = candidates[0];
    let bestScore = Infinity;
    for (const v of candidates) {
      const score = Math.abs(dstG.degree(v) - want);
      if (score < bestScore) {
        bestScore = score;
        best = v;
      }
    }
    return best;
  }

  function invertMap(mapAtoB) {
    const m = new Map();
    for (const [a, b] of mapAtoB.entries()) m.set(b, a);
    return m;
  }

  function setSegActive(btnOn, btnOff) {
    btnOn.classList.add("active");
    btnOff.classList.remove("active");
    btnOn.setAttribute("aria-pressed", "true");
    btnOff.setAttribute("aria-pressed", "false");
  }

  const el = {
    kInline: $("#kInline"),
    newPairBtn: $("#newPairBtn"),
    restartBtn: $("#restartBtn"),
    autoDup: $("#autoDup"),
    showEdges: $("#showEdges"),
    nRange: $("#nRange"),
    pRange: $("#pRange"),
    kRange: $("#kRange"),
    nValue: $("#nValue"),
    pValue: $("#pValue"),
    kValue: $("#kValue"),
    seedInput: $("#seedInput"),
    seedHint: $("#seedHint"),
    pickA: $("#pickA"),
    pickB: $("#pickB"),
    roundBadge: $("#roundBadge"),
    message: $("#message"),
    mapping: $("#mapping"),
    statsA: $("#statsA"),
    statsB: $("#statsB"),
  };

  const viewA = new View($("#canvasA"));
  const viewB = new View($("#canvasB"));

  const state = {
    n: 12,
    p: 0.35,
    k: 4,
    seed: makeSeedString(),
    rng: null,
    rngA: null,
    rngB: null,
    gA: null,
    gB: null,
    round: 1,
    stage: "spoiler",
    spoilerSide: "A",
    pendingPick: null,
    mapAtoB: new Map(),
    usedA: new Set(),
    usedB: new Set(),
    decided: false,
    showEdges: true,
  };

  function syncUi() {
    el.nRange.value = String(state.n);
    el.pRange.value = String(state.p);
    el.kRange.value = String(state.k);
    el.nValue.textContent = String(state.n);
    el.pValue.textContent = fmt(state.p, 2);
    el.kValue.textContent = String(state.k);
    el.kInline.textContent = String(state.k);
    el.seedInput.value = state.seed;
    state.showEdges = !!el.showEdges.checked;
  }

  function setMessage(msg, tone = "normal") {
    el.message.textContent = msg;
    el.roundBadge.style.borderColor =
      tone === "danger"
        ? "rgba(255,107,122,.55)"
        : tone === "win"
        ? "rgba(184,255,138,.55)"
        : "rgba(255,255,255,.14)";
  }

  function updateBadge() {
    el.roundBadge.textContent = `Round ${state.round} of ${state.k}`;
  }

  function updateStats() {
    const dens = (g) => {
      const n = g.n;
      let e = 0;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (g.edge(i, j)) e++;
      return { e, max: (n * (n - 1)) / 2 };
    };
    const a = dens(state.gA);
    const b = dens(state.gB);
    el.statsA.textContent = `n=${state.gA.n}, edges=${a.e}/${a.max}`;
    el.statsB.textContent = `n=${state.gB.n}, edges=${b.e}/${b.max}`;
  }

  function newGraphs() {
    const base = hash32(state.seed);
    state.rng = makeRng(base);
    const rngA = makeRng(base ^ 0x9e3779b9);
    const rngB = makeRng(base ^ 0x85ebca6b);
    state.rngA = rngA;
    state.rngB = rngB;
    state.gA = new Graph(state.n, state.p, rngA);
    state.gB = new Graph(state.n, state.p, rngB);
    viewA.setGraph(state.gA, makeRng(base ^ 0xa2bfe8a1));
    viewB.setGraph(state.gB, makeRng(base ^ 0x19c78b3d));
    updateStats();
    restartGame();
  }

  function restartGame() {
    state.round = 1;
    state.stage = "spoiler";
    state.pendingPick = null;
    state.mapAtoB = new Map();
    state.usedA = new Set();
    state.usedB = new Set();
    state.decided = false;
    updateBadge();
    renderMapping(el.mapping, state.mapAtoB);
    setMessage("Click a node in the chosen graph to start.");
  }

  function winDuplicator() {
    state.decided = true;
    setMessage("Duplicator survives. The mapping stayed consistent.", "win");
  }

  function winSpoiler() {
    state.decided = true;
    setMessage("Spoiler breaks the match. The mapping cannot be a partial isomorphism.", "danger");
  }

  function commitPair(spoilerSide, sIdx, dIdx) {
    if (spoilerSide === "A") {
      state.mapAtoB.set(sIdx, dIdx);
      state.usedA.add(sIdx);
      state.usedB.add(dIdx);
    } else {
      state.mapAtoB.set(dIdx, sIdx);
      state.usedA.add(dIdx);
      state.usedB.add(sIdx);
    }
  }

  function tryAdvanceAfterResponse() {
    const ok = isPartialIsomorphism(state.gA, state.gB, state.mapAtoB);
    renderMapping(el.mapping, state.mapAtoB);
    if (!ok) {
      winSpoiler();
      return;
    }
    if (state.round >= state.k) {
      winDuplicator();
      return;
    }
    state.round++;
    state.stage = "spoiler";
    state.pendingPick = null;
    updateBadge();
    setMessage("Next round. Spoiler picks a node.");
  }

  function spoilerPick(side, idx) {
    if (state.decided) return;
    if (state.stage !== "spoiler") return;
    if (idx < 0) return;

    if (side === "A" && state.usedA.has(idx)) {
      setMessage("That node is already in the mapping. Pick a fresh one.");
      return;
    }
    if (side === "B" && state.usedB.has(idx)) {
      setMessage("That node is already in the mapping. Pick a fresh one.");
      return;
    }

    state.pendingPick = { side, idx };
    state.stage = "duplicator";
    const other = side === "A" ? "right" : "left";
    setMessage(`Duplicator responds. Click a node on the ${other} graph.`);

    if (el.autoDup.checked) {
      const best = pickBestResponse(
        side,
        idx,
        state.gA,
        state.gB,
        state.usedA,
        state.usedB,
        state.mapAtoB
      );
      setTimeout(() => {
        if (state.decided) return;
        if (state.stage !== "duplicator") return;
        if (!state.pendingPick) return;
        if (best < 0) {
          setMessage("No consistent reply exists. Click any node to finish the break.", "danger");
          return;
        }
        duplicatorPick(side === "A" ? "B" : "A", best);
      }, 120);
    }
  }

  function duplicatorPick(side, idx) {
    if (state.decided) return;
    if (state.stage !== "duplicator") return;
    if (!state.pendingPick) return;
    if (idx < 0) return;

    const sp = state.pendingPick;
    const expectedSide = sp.side === "A" ? "B" : "A";
    if (side !== expectedSide) return;

    if (side === "A" && state.usedA.has(idx)) {
      setMessage("That node is already used. Pick a fresh one.");
      return;
    }
    if (side === "B" && state.usedB.has(idx)) {
      setMessage("That node is already used. Pick a fresh one.");
      return;
    }

    commitPair(sp.side, sp.idx, idx);
    state.pendingPick = null;
    state.stage = "check";
    tryAdvanceAfterResponse();
  }

  function onNodeClick(side, idx) {
    if (state.decided) return;
    if (state.stage === "spoiler") {
      const chosen = state.spoilerSide;
      if (side !== chosen) {
        setMessage("Spoiler is picking in the other graph right now.");
        return;
      }
      spoilerPick(side, idx);
      return;
    }
    if (state.stage === "duplicator") {
      duplicatorPick(side, idx);
      return;
    }
  }

  viewA.canvas.addEventListener("nodeclick", (e) => onNodeClick("A", e.detail.index));
  viewB.canvas.addEventListener("nodeclick", (e) => onNodeClick("B", e.detail.index));

  el.pickA.addEventListener("click", () => {
    state.spoilerSide = "A";
    setSegActive(el.pickA, el.pickB);
    if (!state.decided && state.stage === "spoiler") setMessage("Spoiler picks on the left graph.");
  });
  el.pickB.addEventListener("click", () => {
    state.spoilerSide = "B";
    setSegActive(el.pickB, el.pickA);
    if (!state.decided && state.stage === "spoiler") setMessage("Spoiler picks on the right graph.");
  });

  el.newPairBtn.addEventListener("click", () => {
    state.seed = makeSeedString();
    syncUi();
    newGraphs();
  });
  el.restartBtn.addEventListener("click", () => restartGame());

  el.showEdges.addEventListener("change", () => (state.showEdges = !!el.showEdges.checked));

  function applyParamsFromUi({ remakeGraphs }) {
    state.n = parseInt(el.nRange.value, 10);
    state.p = parseFloat(el.pRange.value);
    state.k = parseInt(el.kRange.value, 10);
    el.nValue.textContent = String(state.n);
    el.pValue.textContent = fmt(state.p, 2);
    el.kValue.textContent = String(state.k);
    el.kInline.textContent = String(state.k);
    updateBadge();
    if (remakeGraphs) newGraphs();
  }

  el.nRange.addEventListener("input", () => applyParamsFromUi({ remakeGraphs: false }));
  el.pRange.addEventListener("input", () => applyParamsFromUi({ remakeGraphs: false }));
  el.kRange.addEventListener("input", () => applyParamsFromUi({ remakeGraphs: false }));
  el.nRange.addEventListener("change", () => applyParamsFromUi({ remakeGraphs: true }));
  el.pRange.addEventListener("change", () => applyParamsFromUi({ remakeGraphs: true }));
  el.kRange.addEventListener("change", () => applyParamsFromUi({ remakeGraphs: false }));

  el.seedInput.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const v = (el.seedInput.value || "").trim();
    if (v.length === 0) return;
    state.seed = v.slice(0, 80);
    el.seedHint.textContent = "Applied.";
    setTimeout(() => (el.seedHint.textContent = "Press Enter to apply"), 800);
    newGraphs();
  });

  function tick() {
    viewA.stepLayout(1);
    viewB.stepLayout(1);

    const selA = state.usedA;
    const selB = state.usedB;
    const pend = state.pendingPick;

    viewA.draw({
      showEdges: state.showEdges,
      selectedSet: selA,
      pendingIndex: pend && pend.side === "A" ? pend.idx : -1,
      accent: "#7bd3ff",
    });
    viewB.draw({
      showEdges: state.showEdges,
      selectedSet: selB,
      pendingIndex: pend && pend.side === "B" ? pend.idx : -1,
      accent: "#7bd3ff",
    });

    requestAnimationFrame(tick);
  }

  syncUi();
  renderMapping(el.mapping, state.mapAtoB);
  newGraphs();
  requestAnimationFrame(tick);
})();

