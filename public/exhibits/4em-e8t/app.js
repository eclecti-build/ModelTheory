(() => {
  "use strict";

  const canvas = document.getElementById("canvas");
  const ctx = canvas.getContext("2d", { alpha: true });

  const newGameBtn = document.getElementById("newGameBtn");
  const nInput = document.getElementById("nInput");
  const pInput = document.getElementById("pInput");
  const kInput = document.getElementById("kInput");
  const nValue = document.getElementById("nValue");
  const pValue = document.getElementById("pValue");
  const kValue = document.getElementById("kValue");
  const pickABtn = document.getElementById("pickABtn");
  const pickBBtn = document.getElementById("pickBBtn");
  const statusLine = document.getElementById("statusLine");
  const mappingLine = document.getElementById("mappingLine");

  const COLORS = {
    text: "rgba(255,255,255,0.92)",
    muted: "rgba(255,255,255,0.62)",
    muted2: "rgba(255,255,255,0.46)",
    a: "rgba(137,185,255,1)",
    b: "rgba(198,166,255,1)",
    edgeA: "rgba(137,185,255,0.15)",
    edgeB: "rgba(198,166,255,0.14)",
    map: "rgba(255,255,255,0.22)",
    ring: "rgba(255,255,255,0.72)",
    bad: "rgba(255,123,158,0.95)",
    good: "rgba(123,247,197,0.95)",
    warn: "rgba(255,211,123,0.95)",
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function chooseBest(candidates, scoreFn) {
    let best = null;
    let bestScore = Infinity;
    for (const c of candidates) {
      const s = scoreFn(c);
      if (s < bestScore) {
        bestScore = s;
        best = c;
      }
    }
    return { best, bestScore };
  }

  function makeAdj(n) {
    const a = new Uint8Array(n * n);
    return {
      n,
      get(i, j) {
        return a[i * n + j] === 1;
      },
      set(i, j, v) {
        a[i * n + j] = v ? 1 : 0;
      },
      edgeCount() {
        let c = 0;
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            if (a[i * n + j] === 1) c++;
          }
        }
        return c;
      },
      raw: a,
    };
  }

  function randomGraph(n, p) {
    const g = makeAdj(n);
    for (let i = 0; i < n; i++) g.set(i, i, false);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const e = Math.random() < p;
        g.set(i, j, e);
        g.set(j, i, e);
      }
    }
    return g;
  }

  function pad2(x) {
    return String(x).padStart(2, "0");
  }

  const state = {
    n: 8,
    p: 0.35,
    k: 4,
    nextPick: "A", // "A" | "B"
    graphA: null,
    graphB: null,
    angles: [],
    pairs: [], // {a, b}
    mapAtoB: [],
    mapBtoA: [],
    round: 0,
    over: false,
    winner: null, // "Spoiler" | "Duplicator" | null
    mismatchPairs: null, // {i,j} in pairs array, first mismatch
    hover: { side: null, idx: -1 },
    message: "",
  };

  function setNextPick(side) {
    state.nextPick = side;
    pickABtn.setAttribute("aria-pressed", side === "A" ? "true" : "false");
    pickBBtn.setAttribute("aria-pressed", side === "B" ? "true" : "false");
  }

  function resetMapping(n) {
    state.pairs = [];
    state.mapAtoB = Array(n).fill(-1);
    state.mapBtoA = Array(n).fill(-1);
    state.round = 0;
    state.over = false;
    state.winner = null;
    state.mismatchPairs = null;
    state.message = "";
  }

  function newGame() {
    const n = state.n;
    state.graphA = randomGraph(n, state.p);
    state.graphB = randomGraph(n, state.p);
    state.angles = Array.from({ length: n }, (_, i) => (i / n) * Math.PI * 2);
    resetMapping(n);
    renderStatus();
  }

  function getLayout() {
    const w = canvas.width;
    const h = canvas.height;
    const margin = Math.max(18, Math.min(w, h) * 0.06);
    const midX = w * 0.5;
    const cxA = w * 0.25;
    const cxB = w * 0.75;
    const cy = h * 0.50;
    const r = Math.max(70, Math.min((w * 0.5 - margin * 2), (h - margin * 2)) * 0.35);
    const nodeR = clamp(r * 0.10, 10, 18);
    return { w, h, margin, midX, cxA, cxB, cy, r, nodeR };
  }

  function nodePositions(side) {
    const { cxA, cxB, cy, r } = getLayout();
    const cx = side === "A" ? cxA : cxB;
    const n = state.n;
    const pts = new Array(n);
    for (let i = 0; i < n; i++) {
      const ang = state.angles[i];
      const rr = r * (0.88 + 0.06 * Math.sin(ang * 3 + 0.6));
      pts[i] = {
        x: cx + Math.cos(ang) * rr,
        y: cy + Math.sin(ang) * rr,
      };
    }
    return pts;
  }

  function pickCandidates(side) {
    const n = state.n;
    const used = side === "A" ? state.mapAtoB : state.mapBtoA;
    const out = [];
    for (let i = 0; i < n; i++) {
      if (used[i] === -1) out.push(i);
    }
    return out;
  }

  function duplicatorResponse(spoilerSide, spoilerIdx) {
    const otherSide = spoilerSide === "A" ? "B" : "A";
    const candidates = pickCandidates(otherSide);
    if (candidates.length === 0) return { idx: -1, score: Infinity };

    const pairs = state.pairs;
    const gA = state.graphA;
    const gB = state.graphB;

    const scoreFn = (cand) => {
      let mism = 0;
      for (let t = 0; t < pairs.length; t++) {
        const { a, b } = pairs[t];
        if (spoilerSide === "A") {
          const eA = gA.get(spoilerIdx, a);
          const eB = gB.get(cand, b);
          if (eA !== eB) mism++;
        } else {
          const eB = gB.get(spoilerIdx, b);
          const eA = gA.get(cand, a);
          if (eA !== eB) mism++;
        }
      }
      return mism;
    };

    const { best, bestScore } = chooseBest(candidates, scoreFn);
    return { idx: best, score: bestScore };
  }

  function checkPartialIsomorphism() {
    const gA = state.graphA;
    const gB = state.graphB;
    const pairs = state.pairs;
    for (let i = 0; i < pairs.length; i++) {
      for (let j = i + 1; j < pairs.length; j++) {
        const eA = gA.get(pairs[i].a, pairs[j].a);
        const eB = gB.get(pairs[i].b, pairs[j].b);
        if (eA !== eB) return { ok: false, i, j };
      }
    }
    return { ok: true, i: -1, j: -1 };
  }

  function applyMove(spoilerSide, spoilerIdx) {
    if (state.over) return;
    if (state.round >= state.k) return;

    if (spoilerSide === "A" && state.mapAtoB[spoilerIdx] !== -1) return;
    if (spoilerSide === "B" && state.mapBtoA[spoilerIdx] !== -1) return;

    const { idx: dupIdx, score } = duplicatorResponse(spoilerSide, spoilerIdx);
    if (dupIdx === -1) {
      state.over = true;
      state.winner = "Spoiler";
      state.message = "Duplicator ran out of moves.";
      renderStatus();
      return;
    }

    let a, b;
    if (spoilerSide === "A") {
      a = spoilerIdx;
      b = dupIdx;
    } else {
      a = dupIdx;
      b = spoilerIdx;
    }

    state.mapAtoB[a] = b;
    state.mapBtoA[b] = a;
    state.pairs.push({ a, b, score });
    state.round++;

    const check = checkPartialIsomorphism();
    if (!check.ok) {
      state.over = true;
      state.winner = "Spoiler";
      state.mismatchPairs = { i: check.i, j: check.j };
      state.message = "A mapping failed.";
      renderStatus();
      return;
    }

    if (state.round >= state.k) {
      state.over = true;
      state.winner = "Duplicator";
      state.message = "Adjacency held for all chosen nodes.";
      renderStatus();
      return;
    }

    if (score === 0) state.message = "Duplicator matched adjacency perfectly that round.";
    else if (score === 1) state.message = "Duplicator made one local mismatch, but it did not break the mapping yet.";
    else state.message = `Duplicator made ${score} local mismatches, but it did not break the mapping yet.`;
    renderStatus();
  }

  function renderStatus() {
    const aEdges = state.graphA ? state.graphA.edgeCount() : 0;
    const bEdges = state.graphB ? state.graphB.edgeCount() : 0;

    let line = "";
    if (!state.graphA || !state.graphB) {
      line = "Loading.";
    } else if (state.over) {
      const r = state.round;
      if (state.winner === "Spoiler") {
        line = `Spoiler wins on round ${r}. ${state.message} (A edges ${aEdges}, B edges ${bEdges})`;
      } else {
        line = `Duplicator wins after ${state.k} rounds. ${state.message} (A edges ${aEdges}, B edges ${bEdges})`;
      }
    } else {
      const next = state.nextPick;
      const r = state.round + 1;
      line = `Round ${r} of ${state.k}. Next pick: ${next}. (A edges ${aEdges}, B edges ${bEdges})`;
      if (state.message) line += ` ${state.message}`;
    }
    statusLine.textContent = line;

    if (state.pairs.length === 0) {
      mappingLine.textContent = "Mapping: none yet.";
    } else {
      const parts = state.pairs.map((p) => `a${pad2(p.a)} ↔ b${pad2(p.b)}`);
      mappingLine.textContent = `Mapping: ${parts.join(", ")}.`;
    }
  }

  function fitCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const w = Math.max(320, Math.floor(rect.width * dpr));
    const h = Math.max(420, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function draw() {
    fitCanvas();
    const { w, h, midX, margin, nodeR } = getLayout();

    ctx.clearRect(0, 0, w, h);

    const ptsA = nodePositions("A");
    const ptsB = nodePositions("B");

    const gA = state.graphA;
    const gB = state.graphB;

    const t = performance.now() * 0.001;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(midX, margin);
    ctx.lineTo(midX, h - margin);
    ctx.stroke();
    ctx.restore();

    function drawEdges(g, pts, stroke) {
      const n = g.n;
      ctx.save();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (!g.get(i, j)) continue;
          const a = pts[i];
          const b = pts[j];
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    if (gA && gB) {
      drawEdges(gA, ptsA, COLORS.edgeA);
      drawEdges(gB, ptsB, COLORS.edgeB);
    }

    function drawSideLabel(side, x) {
      ctx.save();
      ctx.fillStyle = side === "A" ? "rgba(137,185,255,0.82)" : "rgba(198,166,255,0.82)";
      ctx.font = `${Math.floor(Math.min(w, h) * 0.024 + 10)}px ui-sans-serif, system-ui`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(side, x, margin * 0.8);
      ctx.restore();
    }

    drawSideLabel("A", w * 0.25);
    drawSideLabel("B", w * 0.75);

    function drawMappingLines() {
      if (!state.pairs.length) return;
      ctx.save();
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.85;
      for (let i = 0; i < state.pairs.length; i++) {
        const { a, b } = state.pairs[i];
        const pa = ptsA[a];
        const pb = ptsB[b];
        const yMid = lerp(pa.y, pb.y, 0.5);
        const bend = (Math.sin(t * 0.6 + i * 0.7) * 0.5 + 0.5) * 40;
        const c1x = lerp(pa.x, midX, 0.65);
        const c2x = lerp(pb.x, midX, 0.65);
        const c1y = yMid - bend;
        const c2y = yMid + bend;

        const grad = ctx.createLinearGradient(pa.x, pa.y, pb.x, pb.y);
        grad.addColorStop(0, "rgba(137,185,255,0.20)");
        grad.addColorStop(0.5, "rgba(255,255,255,0.18)");
        grad.addColorStop(1, "rgba(198,166,255,0.20)");
        ctx.strokeStyle = grad;

        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.bezierCurveTo(c1x, c1y, c2x, c2y, pb.x, pb.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawMappingLines();

    function drawMismatchHighlight() {
      if (!state.over || state.winner !== "Spoiler" || !state.mismatchPairs) return;
      const { i, j } = state.mismatchPairs;
      const pI = state.pairs[i];
      const pJ = state.pairs[j];
      if (!pI || !pJ) return;

      const a1 = ptsA[pI.a];
      const a2 = ptsA[pJ.a];
      const b1 = ptsB[pI.b];
      const b2 = ptsB[pJ.b];

      ctx.save();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(255,123,158,0.75)";
      ctx.shadowBlur = 14;
      ctx.shadowColor = "rgba(255,123,158,0.55)";

      ctx.beginPath();
      ctx.moveTo(a1.x, a1.y);
      ctx.lineTo(a2.x, a2.y);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(b1.x, b1.y);
      ctx.lineTo(b2.x, b2.y);
      ctx.stroke();
      ctx.restore();
    }

    drawMismatchHighlight();

    function drawNodes(side, pts, fill) {
      const n = state.n;
      const map = side === "A" ? state.mapAtoB : state.mapBtoA;
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        const used = map[i] !== -1;
        const isHover = state.hover.side === side && state.hover.idx === i && !state.over && state.round < state.k;

        const r = nodeR * (isHover ? 1.12 : 1.0);
        ctx.save();

        const glow = used ? 0.28 : 0.18;
        ctx.shadowBlur = used ? 18 : 10;
        ctx.shadowColor = side === "A" ? `rgba(137,185,255,${glow})` : `rgba(198,166,255,${glow})`;

        ctx.fillStyle = used ? "rgba(255,255,255,0.10)" : "rgba(255,255,255,0.06)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = fill;
        ctx.globalAlpha = used ? 0.92 : 0.82;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();

        if (used) {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = COLORS.ring;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r + 2, 0, Math.PI * 2);
          ctx.stroke();
        } else if (isHover) {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = "rgba(255,255,255,0.85)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r + 2, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.globalAlpha = 1;
        ctx.fillStyle = "rgba(0,0,0,0.65)";
        ctx.font = `700 ${Math.floor(r * 0.9)}px ui-sans-serif, system-ui`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(i), p.x, p.y + 0.5);

        ctx.restore();
      }
    }

    drawNodes("A", ptsA, COLORS.a);
    drawNodes("B", ptsB, COLORS.b);

    requestAnimationFrame(draw);
  }

  function hitTest(ev) {
    const rect = canvas.getBoundingClientRect();
    const dpr = canvas.width / Math.max(1, rect.width);
    const x = (ev.clientX - rect.left) * dpr;
    const y = (ev.clientY - rect.top) * dpr;

    const side = x < canvas.width * 0.5 ? "A" : "B";
    const pts = side === "A" ? nodePositions("A") : nodePositions("B");
    const { nodeR } = getLayout();

    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d = Math.hypot(dx, dy);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const ok = bestD <= nodeR * 1.6;
    return { x, y, side, idx: ok ? best : -1 };
  }

  function updateHover(ev) {
    const h = hitTest(ev);
    const before = state.hover;
    state.hover = { side: h.side, idx: h.idx };
    const pickSide = state.nextPick;
    const canInteract = !state.over && state.round < state.k;
    if (canInteract && h.idx !== -1 && h.side === pickSide) canvas.style.cursor = "pointer";
    else canvas.style.cursor = "default";

    if (before.side !== state.hover.side || before.idx !== state.hover.idx) {
      // redraw happens anyway in animation loop
    }
  }

  function onClick(ev) {
    const h = hitTest(ev);
    if (h.idx === -1) return;
    if (state.over) return;
    if (state.round >= state.k) return;
    if (h.side !== state.nextPick) {
      state.message = `Next pick is ${state.nextPick}.`;
      renderStatus();
      return;
    }
    applyMove(h.side, h.idx);
  }

  function syncControlsText() {
    nValue.textContent = String(state.n);
    pValue.textContent = (state.p).toFixed(2);
    kValue.textContent = String(state.k);
  }

  function clampKToN() {
    if (state.k > state.n) state.k = state.n;
    kInput.value = String(state.k);
    kValue.textContent = String(state.k);
  }

  function wire() {
    newGameBtn.addEventListener("click", () => newGame());

    pickABtn.addEventListener("click", () => {
      setNextPick("A");
      renderStatus();
    });
    pickBBtn.addEventListener("click", () => {
      setNextPick("B");
      renderStatus();
    });

    nInput.addEventListener("input", () => {
      state.n = parseInt(nInput.value, 10);
      clampKToN();
      syncControlsText();
    });
    pInput.addEventListener("input", () => {
      state.p = parseInt(pInput.value, 10) / 100;
      syncControlsText();
    });
    kInput.addEventListener("input", () => {
      state.k = parseInt(kInput.value, 10);
      clampKToN();
      syncControlsText();
    });

    nInput.addEventListener("change", () => newGame());
    pInput.addEventListener("change", () => newGame());
    kInput.addEventListener("change", () => newGame());

    window.addEventListener("keydown", (e) => {
      if (e.key === "1") {
        setNextPick("A");
        renderStatus();
      } else if (e.key === "2") {
        setNextPick("B");
        renderStatus();
      } else if (e.key.toLowerCase() === "r") {
        newGame();
      }
    });

    canvas.addEventListener("mousemove", updateHover);
    canvas.addEventListener("mouseleave", () => {
      state.hover = { side: null, idx: -1 };
      canvas.style.cursor = "default";
    });
    canvas.addEventListener("click", onClick);

    window.addEventListener("resize", () => {
      // canvas will fit itself in draw loop
    });
  }

  function init() {
    state.n = parseInt(nInput.value, 10);
    state.p = parseInt(pInput.value, 10) / 100;
    state.k = parseInt(kInput.value, 10);
    clampKToN();
    syncControlsText();
    setNextPick("A");
    wire();
    newGame();
    requestAnimationFrame(draw);
  }

  init();
})();
