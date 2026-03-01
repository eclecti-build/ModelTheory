(() => {
  "use strict";

  const $ = (id) => {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing element: ${id}`);
    return el;
  };

  const leftCanvas = $("left");
  const rightCanvas = $("right");
  const ctxL = leftCanvas.getContext("2d");
  const ctxR = rightCanvas.getContext("2d");

  const nSlider = $("n");
  const pSlider = $("p");
  const kSlider = $("k");
  const nOut = $("nOut");
  const pOut = $("pOut");
  const kOut = $("kOut");
  const kInline = $("kInline");
  const kInline2 = $("kInline2");

  const newBtn = $("newBtn");
  const resetBtn = $("resetBtn");
  const undoBtn = $("undoBtn");
  const swapBtn = $("swapBtn");
  const autoDup = $("autoDup");
  const showEdges = $("showEdges");

  const badge = $("badge");
  const statusEl = $("status");
  const mapCountEl = $("mapCount");
  const checkOutEl = $("checkOut");

  const DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashSeed() {
    const s = `${Date.now()}-${Math.random()}-${navigator.userAgent}`;
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function randChoice(rng, arr) {
    return arr[Math.floor(rng() * arr.length)];
  }

  function makeGraph(n, p, rng) {
    const adj = Array.from({ length: n }, () => new Array(n).fill(false));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const e = rng() < p;
        adj[i][j] = e;
        adj[j][i] = e;
      }
    }
    return { n, adj };
  }

  function circleLayout(n, w, h) {
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.36;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
    return pts;
  }

  function rescaleCanvas(canvas, ctx) {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, rect.width);
    const h = w;
    canvas.width = Math.floor(w * DPR);
    canvas.height = Math.floor(h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    return { w, h };
  }

  function dist2(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return dx * dx + dy * dy;
  }

  function pickNode(pts, x, y) {
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const d = dist2(pts[i], { x, y });
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const hit = bestD <= 18 * 18;
    return hit ? best : -1;
  }

  function degree(graph, i) {
    let d = 0;
    for (let j = 0; j < graph.n; j++) if (graph.adj[i][j]) d++;
    return d;
  }

  function partialIsoViolation(gA, gB, pairs) {
    for (let i = 0; i < pairs.length; i++) {
      for (let j = i + 1; j < pairs.length; j++) {
        const [a1, b1] = pairs[i];
        const [a2, b2] = pairs[j];
        const eA = gA.adj[a1][a2];
        const eB = gB.adj[b1][b2];
        if (eA !== eB) {
          return {
            ok: false,
            message: `Mismatch between picked nodes. In the first world, ${label(a1)} and ${label(a2)} are ${
              eA ? "connected" : "not connected"
            }. In the second world, ${label(b1)} and ${label(b2)} are ${eB ? "connected" : "not connected"}.`,
            witness: { i, j, eA, eB },
          };
        }
      }
    }
    return { ok: true, message: "ok so far" };
  }

  function label(i) {
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    if (i < letters.length) return letters[i];
    return `N${i}`;
  }

  function pairsContainLeft(pairs, a) {
    return pairs.some(([x]) => x === a);
  }
  function pairsContainRight(pairs, b) {
    return pairs.some(([, y]) => y === b);
  }

  function chooseMirrorResponse(gLeft, gRight, pairs, pickedSide, pickedIdx, rng) {
    // pickedSide: "L" means picked in left, need respond in right; "R" is the opposite.
    const needIn = pickedSide === "L" ? "R" : "L";
    const used = new Set();
    for (const [a, b] of pairs) used.add(needIn === "R" ? b : a);

    const candidates = [];
    const n = needIn === "R" ? gRight.n : gLeft.n;
    for (let i = 0; i < n; i++) if (!used.has(i)) candidates.push(i);
    if (candidates.length === 0) return -1;

    const basePairs = pairs.slice();
    const scored = [];
    for (const c of candidates) {
      const nextPairs =
        pickedSide === "L" ? basePairs.concat([[pickedIdx, c]]) : basePairs.concat([[c, pickedIdx]]);
      const check = partialIsoViolation(gLeft, gRight, nextPairs);
      if (check.ok) {
        const degPicked = pickedSide === "L" ? degree(gLeft, pickedIdx) : degree(gRight, pickedIdx);
        const degCand = needIn === "R" ? degree(gRight, c) : degree(gLeft, c);
        const degScore = -Math.abs(degPicked - degCand);
        scored.push({ c, score: degScore });
      }
    }

    if (scored.length === 0) return randChoice(rng, candidates);
    scored.sort((a, b) => b.score - a.score);
    const top = scored.slice(0, Math.min(4, scored.length));
    return randChoice(rng, top).c;
  }

  const paletteA = {
    bg: "rgba(6,10,18,1)",
    edge: "rgba(233,236,244,0.22)",
    edgeHi: "rgba(110,168,255,0.45)",
    node: "rgba(233,236,244,0.9)",
    nodeSoft: "rgba(233,236,244,0.5)",
    nodeFill: "rgba(255,255,255,0.06)",
    pick: "rgba(110,168,255,0.95)",
    pickFill: "rgba(110,168,255,0.14)",
    mirror: "rgba(255,126,199,0.92)",
    mirrorFill: "rgba(255,126,199,0.14)",
    bad: "rgba(255,104,104,0.95)",
    badFill: "rgba(255,104,104,0.15)",
  };

  const paletteB = {
    ...paletteA,
    pick: "rgba(255,126,199,0.92)",
    pickFill: "rgba(255,126,199,0.14)",
    mirror: "rgba(110,168,255,0.95)",
    mirrorFill: "rgba(110,168,255,0.14)",
  };

  let swapped = false;

  const state = {
    seed: hashSeed(),
    rng: null,
    gL: null,
    gR: null,
    ptsL: [],
    ptsR: [],
    pairs: [],
    round: 1,
    k: 6,
    ended: false,
    lastPick: null, // {side:"L"|"R", idx:number}
    lastMirror: null, // idx in other
    lastCheck: { ok: true, message: "ok so far" },
  };

  function palette() {
    return swapped ? paletteB : paletteA;
  }

  function setStatus(msg) {
    statusEl.textContent = msg;
  }

  function setCheck(check) {
    state.lastCheck = check;
    checkOutEl.textContent = check.ok ? "ok so far" : "broken";
    checkOutEl.style.color = check.ok ? "rgba(233,236,244,0.88)" : "rgba(255,132,132,0.95)";
  }

  function updateBadge() {
    if (state.ended) return;
    badge.textContent = `Round ${state.round}`;
  }

  function updateCounts() {
    mapCountEl.textContent = String(state.pairs.length);
  }

  function resetGame() {
    state.pairs = [];
    state.round = 1;
    state.ended = false;
    state.lastPick = null;
    state.lastMirror = null;
    badge.textContent = "Round 1";
    setStatus("Pick a node in either world. The mirror tries to keep the mapping consistent.");
    setCheck({ ok: true, message: "ok so far" });
    updateCounts();
    draw();
  }

  function newWorlds() {
    const n = parseInt(nSlider.value, 10);
    const p = parseInt(pSlider.value, 10) / 100;
    state.k = parseInt(kSlider.value, 10);
    state.seed = hashSeed();
    state.rng = mulberry32(state.seed);
    state.gL = makeGraph(n, p, state.rng);
    state.gR = makeGraph(n, p, state.rng);
    resetGame();
  }

  function announceEnd(message, okMirror) {
    state.ended = true;
    badge.textContent = okMirror ? "Mirror wins" : "Spoiler wins";
    setStatus(message);
  }

  function advanceRound() {
    if (state.ended) return;
    state.round = state.pairs.length + 1;
    if (state.round > state.k) {
      announceEnd(`The mirror survived ${state.k} rounds. It wins this time.`, true);
      return;
    }
    updateBadge();
  }

  function addPair(sidePicked, idxPicked, idxMirror) {
    if (sidePicked === "L") state.pairs.push([idxPicked, idxMirror]);
    else state.pairs.push([idxMirror, idxPicked]);
    updateCounts();
    const check = partialIsoViolation(state.gL, state.gR, state.pairs);
    setCheck(check);
    if (!check.ok) {
      announceEnd(check.message, false);
      return;
    }
    advanceRound();
  }

  function canPick(side, idx) {
    if (state.ended) return false;
    if (!state.gL || !state.gR) return false;
    if (side === "L") return !pairsContainLeft(state.pairs, idx);
    return !pairsContainRight(state.pairs, idx);
  }

  function onPick(side, idx) {
    if (!canPick(side, idx)) return;

    state.lastPick = { side, idx };
    state.lastMirror = null;

    const otherSide = side === "L" ? "R" : "L";
    if (!autoDup.checked) {
      setStatus(
        `You picked ${label(idx)} in the ${side === "L" ? "left" : "right"} world. Now pick a fresh node in the ${
          otherSide === "R" ? "right" : "left"
        } world to answer.`
      );
      draw();
      return;
    }

    const mirrorIdx = chooseMirrorResponse(state.gL, state.gR, state.pairs, side, idx, state.rng);
    state.lastMirror = mirrorIdx;
    addPair(side, idx, mirrorIdx);

    const msg = mirrorIdx >= 0 ? `You picked ${label(idx)}. The mirror answered with ${label(mirrorIdx)}.` : "No move.";
    setStatus(msg);
    draw();
  }

  function onManualAnswer(side, idx) {
    if (!state.lastPick) return;
    if (autoDup.checked) return;
    if (state.ended) return;

    const wantSide = state.lastPick.side === "L" ? "R" : "L";
    if (side !== wantSide) return;

    if (!canPick(side, idx)) return;
    state.lastMirror = idx;
    addPair(state.lastPick.side, state.lastPick.idx, idx);
    setStatus(`You picked ${label(state.lastPick.idx)}. You answered with ${label(idx)}.`);
    state.lastPick = null;
    draw();
  }

  function undoLast() {
    if (state.pairs.length === 0) return;
    if (state.ended) {
      state.ended = false;
      badge.textContent = `Round ${clamp(state.pairs.length, 1, 999)}`;
    }
    state.pairs.pop();
    state.lastPick = null;
    state.lastMirror = null;
    state.round = state.pairs.length + 1;
    updateBadge();
    updateCounts();
    const check = partialIsoViolation(state.gL, state.gR, state.pairs);
    setCheck(check);
    setStatus("Undid the last pair. Keep going.");
    draw();
  }

  function drawGraph(ctx, graph, pts, hi) {
    const pal = palette();
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    const rect = ctx.canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;

    if (showEdges.checked) {
      ctx.lineWidth = 1;
      for (let i = 0; i < graph.n; i++) {
        for (let j = i + 1; j < graph.n; j++) {
          if (!graph.adj[i][j]) continue;
          const p1 = pts[i];
          const p2 = pts[j];
          ctx.strokeStyle = pal.edge;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
        }
      }
    }

    const radius = clamp(Math.min(w, h) * 0.022, 7, 13);
    for (let i = 0; i < graph.n; i++) {
      const p = pts[i];
      const isUsed = hi.used.has(i);
      const isPick = hi.pick === i;
      const isMirror = hi.mirror === i;

      let stroke = pal.nodeSoft;
      let fill = pal.nodeFill;
      if (isUsed) {
        stroke = "rgba(233,236,244,0.75)";
        fill = "rgba(255,255,255,0.07)";
      }
      if (isPick) {
        stroke = pal.pick;
        fill = pal.pickFill;
      } else if (isMirror) {
        stroke = pal.mirror;
        fill = pal.mirrorFill;
      }

      if (state.ended && !state.lastCheck.ok) {
        stroke = pal.bad;
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = stroke;
      ctx.stroke();

      ctx.fillStyle = "rgba(233,236,244,0.92)";
      ctx.font = `${Math.round(radius * 0.95)}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.globalAlpha = 0.95;
      ctx.fillText(label(i), p.x, p.y);
      ctx.globalAlpha = 1;
    }

    // Subtle frame glow
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = "rgba(110,168,255,0.06)";
    ctx.lineWidth = 12;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.restore();
  }

  function draw() {
    if (!state.gL || !state.gR) return;

    const { w: wL, h: hL } = rescaleCanvas(leftCanvas, ctxL);
    const { w: wR, h: hR } = rescaleCanvas(rightCanvas, ctxR);
    state.ptsL = circleLayout(state.gL.n, wL, hL);
    state.ptsR = circleLayout(state.gR.n, wR, hR);

    const usedL = new Set(state.pairs.map(([a]) => a));
    const usedR = new Set(state.pairs.map(([, b]) => b));

    const pickL = state.lastPick?.side === "L" ? state.lastPick.idx : null;
    const pickR = state.lastPick?.side === "R" ? state.lastPick.idx : null;

    const mirrorL = state.lastPick?.side === "R" ? state.lastMirror : null;
    const mirrorR = state.lastPick?.side === "L" ? state.lastMirror : null;

    drawGraph(ctxL, state.gL, state.ptsL, { used: usedL, pick: pickL, mirror: mirrorL });
    drawGraph(ctxR, state.gR, state.ptsR, { used: usedR, pick: pickR, mirror: mirrorR });
  }

  function canvasToLocal(canvas, ev) {
    const r = canvas.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  }

  function attach(canvas, side) {
    canvas.addEventListener("pointerdown", (ev) => {
      const { x, y } = canvasToLocal(canvas, ev);
      const pts = side === "L" ? state.ptsL : state.ptsR;
      const idx = pickNode(pts, x, y);
      if (idx < 0) return;
      if (!state.lastPick || autoDup.checked) onPick(side, idx);
      else onManualAnswer(side, idx);
    });
  }

  attach(leftCanvas, "L");
  attach(rightCanvas, "R");

  function updateControlsText() {
    const n = parseInt(nSlider.value, 10);
    const p = parseInt(pSlider.value, 10) / 100;
    const k = parseInt(kSlider.value, 10);
    nOut.textContent = String(n);
    pOut.textContent = p.toFixed(2);
    kOut.textContent = String(k);
    kInline.textContent = String(k);
    kInline2.textContent = String(k);
  }

  function onSliderChange() {
    updateControlsText();
  }

  nSlider.addEventListener("input", onSliderChange);
  pSlider.addEventListener("input", onSliderChange);
  kSlider.addEventListener("input", onSliderChange);

  newBtn.addEventListener("click", () => {
    newWorlds();
    setStatus("New worlds. Pick a node.");
  });

  resetBtn.addEventListener("click", () => {
    resetGame();
  });

  undoBtn.addEventListener("click", () => {
    undoLast();
  });

  swapBtn.addEventListener("click", () => {
    swapped = !swapped;
    draw();
  });

  showEdges.addEventListener("change", () => draw());

  autoDup.addEventListener("change", () => {
    if (autoDup.checked) {
      state.lastPick = null;
      setStatus("Auto mirror is on. Pick a node in either world.");
    } else {
      setStatus("Auto mirror is off. Pick a node in one world, then answer in the other world.");
    }
    draw();
  });

  window.addEventListener("resize", () => {
    draw();
  });

  // Boot
  updateControlsText();
  newWorlds();
})();
