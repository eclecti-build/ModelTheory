(() => {
  "use strict";

  const TAU = Math.PI * 2;
  const N = 7;

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d", { alpha: false });

  const kSel = document.getElementById("k");
  const btnNew = document.getElementById("new");
  const btnReset = document.getElementById("reset");

  const roundEl = document.getElementById("round");
  const statusEl = document.getElementById("status");
  const matchingEl = document.getElementById("matching");

  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

  const COLORS = ["#7aa7ff", "#ffcc66", "#c08bff"];
  const BG = "#070a14";

  const state = {
    k: Number(kSel.value || 3),
    round: 0,
    over: false,
    hover: null, // { side, idx }
    last: null, // { side, idx, replySide, replyIdx }
    layoutNoise: Array.from({ length: N }, () => ({ dTheta: 0, dR: 0, dY: 0 })),
    A: null,
    B: null,
    mapA: new Array(N).fill(-1),
    mapB: new Array(N).fill(-1),
    pairs: [], // [{a,b}]
    audioReady: false,
    audio: null,
    t: 0,
  };

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function rand() {
    return Math.random();
  }

  function makeLayoutNoise() {
    const scale = reducedMotion ? 0 : 1;
    return Array.from({ length: N }, () => ({
      dTheta: (rand() - 0.5) * 0.22 * scale,
      dR: (rand() - 0.5) * 0.10 * scale,
      dY: (rand() - 0.5) * 0.08 * scale,
    }));
  }

  function makeAdj(n) {
    return Array.from({ length: n }, () => Array.from({ length: n }, () => false));
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    canvas.width = Math.max(2, Math.floor(rect.width * dpr));
    canvas.height = Math.max(2, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function ensureAudio() {
    if (state.audioReady) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ac = new AC();
      const master = ac.createGain();
      master.gain.value = 0.05;
      master.connect(ac.destination);
      state.audio = { ac, master };
      state.audioReady = true;
    } catch {
      state.audioReady = false;
      state.audio = null;
    }
  }

  function blip(kind) {
    if (!state.audioReady || !state.audio) return;
    const { ac, master } = state.audio;
    const now = ac.currentTime;
    const base = kind === "win" ? 246 : kind === "lose" ? 180 : 210;
    const chord = kind === "win" ? [1, 5 / 4, 3 / 2] : kind === "lose" ? [1, 6 / 5, 7 / 5] : [1, 9 / 8];

    for (let i = 0; i < chord.length; i++) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = "sine";
      o.frequency.value = base * chord[i] * (1 + 0.01 * (rand() - 0.5));
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(1, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22 + 0.05 * i);
      o.connect(g);
      g.connect(master);
      o.start(now);
      o.stop(now + 0.32 + 0.06 * i);
    }
  }

  function makeStructure(n, p) {
    const adj = makeAdj(n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const e = rand() < p;
        adj[i][j] = e;
        adj[j][i] = e;
      }
    }
    const colors = Array.from({ length: n }, () => Math.floor(rand() * 3));
    return { n, adj, colors };
  }

  function permuteStructure(S, perm) {
    const n = S.n;
    const adj = makeAdj(n);
    const colors = new Array(n).fill(0);
    for (let i = 0; i < n; i++) colors[i] = S.colors[perm[i]];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        adj[i][j] = S.adj[perm[i]][perm[j]];
      }
    }
    return { n, adj, colors };
  }

  function perturbEdges(S, flipProb) {
    const n = S.n;
    const adj = makeAdj(n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) adj[i][j] = S.adj[i][j];
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rand() < flipProb) {
          adj[i][j] = !adj[i][j];
          adj[j][i] = adj[i][j];
        }
      }
    }
    return { n, adj, colors: S.colors.slice() };
  }

  function newPair() {
    const A0 = makeStructure(N, 0.34);
    const perm = shuffle(Array.from({ length: N }, (_, i) => i));
    const B0 = permuteStructure(A0, perm);

    // A tiny drift in B makes the game interesting.
    const drift = 0.06 + 0.06 * rand();
    const B1 = perturbEdges(B0, drift);

    state.A = A0;
    state.B = B1;
    state.layoutNoise = makeLayoutNoise();
    resetPebbles();
    setStatus("Click any point to start.");
  }

  function resetPebbles() {
    state.round = 0;
    state.over = false;
    state.hover = null;
    state.last = null;
    state.pairs = [];
    state.mapA.fill(-1);
    state.mapB.fill(-1);
    renderReadout();
    render();
  }

  function setStatus(msg, tone = "neutral") {
    statusEl.textContent = msg;
    statusEl.style.color = tone === "win" ? "var(--good)" : tone === "lose" ? "var(--bad)" : "";
  }

  function renderReadout() {
    roundEl.textContent = `${state.round}/${state.k}`;
    matchingEl.textContent = state.pairs.length
      ? state.pairs.map(({ a, b }) => `${a}↔${b}`).join("  ")
      : "-";
  }

  function isPartialIsomorphism() {
    const A = state.A, B = state.B;
    for (let i = 0; i < state.pairs.length; i++) {
      const { a: ai, b: bi } = state.pairs[i];
      if (A.colors[ai] !== B.colors[bi]) return false;
      for (let j = 0; j < state.pairs.length; j++) {
        const { a: aj, b: bj } = state.pairs[j];
        if (A.adj[ai][aj] !== B.adj[bi][bj]) return false;
      }
    }
    return true;
  }

  function candidateOk(side, picked, cand) {
    const A = state.A, B = state.B;
    const mapA = state.mapA, mapB = state.mapB;
    if (side === 0) {
      if (mapB[cand] !== -1) return false;
      if (A.colors[picked] !== B.colors[cand]) return false;
      for (const { a, b } of state.pairs) {
        if (A.adj[picked][a] !== B.adj[cand][b]) return false;
      }
      return true;
    } else {
      if (mapA[cand] !== -1) return false;
      if (B.colors[picked] !== A.colors[cand]) return false;
      for (const { a, b } of state.pairs) {
        if (B.adj[picked][b] !== A.adj[cand][a]) return false;
      }
      return true;
    }
  }

  function scoreCandidate(side, picked, cand) {
    const A = state.A, B = state.B;
    let s = 0;
    if (side === 0) {
      if (state.mapB[cand] === -1) s += 4;
      if (A.colors[picked] === B.colors[cand]) s += 6;
      for (const { a, b } of state.pairs) if (A.adj[picked][a] === B.adj[cand][b]) s += 2;
    } else {
      if (state.mapA[cand] === -1) s += 4;
      if (B.colors[picked] === A.colors[cand]) s += 6;
      for (const { a, b } of state.pairs) if (B.adj[picked][b] === A.adj[cand][a]) s += 2;
    }
    s += rand() * 0.25;
    return s;
  }

  function chooseDuplicator(side, picked) {
    const other = side === 0 ? state.B : state.A;
    const best = [];
    for (let v = 0; v < other.n; v++) {
      if (candidateOk(side, picked, v)) best.push(v);
    }
    if (best.length) return best[Math.floor(rand() * best.length)];

    // No perfect move. Pick a best-effort reply so the failure is visible.
    let bestV = 0;
    let bestScore = -1e9;
    for (let v = 0; v < other.n; v++) {
      const sc = scoreCandidate(side, picked, v);
      if (sc > bestScore) {
        bestScore = sc;
        bestV = v;
      }
    }
    return bestV;
  }

  function doRound(side, idx) {
    if (state.over) return;
    if (state.round >= state.k) return;

    ensureAudio();
    if (state.audioReady && state.audio?.ac?.state === "suspended") state.audio.ac.resume?.();

    const otherSide = side === 0 ? 1 : 0;
    const forced = side === 0 ? state.mapA[idx] : state.mapB[idx];
    const replyIdx = forced !== -1 ? forced : chooseDuplicator(side, idx);

    state.last = { side, idx, replySide: otherSide, replyIdx };
    state.round += 1;

    if (forced === -1) {
      const replyAlreadyPebbled = side === 0 ? state.mapB[replyIdx] !== -1 : state.mapA[replyIdx] !== -1;
      if (replyAlreadyPebbled) {
        state.over = true;
        setStatus(`Reply reuses a pebbled point at round ${state.round}. You win.`, "win");
        blip("win");
        renderReadout();
        render();
        return;
      }
      if (side === 0) {
        state.mapA[idx] = replyIdx;
        state.mapB[replyIdx] = idx;
        state.pairs.push({ a: idx, b: replyIdx });
      } else {
        state.mapB[idx] = replyIdx;
        state.mapA[replyIdx] = idx;
        state.pairs.push({ a: replyIdx, b: idx });
      }
    }

    const ok = isPartialIsomorphism();
    if (!ok) {
      state.over = true;
      setStatus(`Matching breaks at round ${state.round}. You win.`, "win");
      blip("win");
    } else if (state.round >= state.k) {
      state.over = true;
      setStatus(`It holds for ${state.k} rounds. Duplicator survives.`, "neutral");
      blip("neutral");
    } else {
      setStatus(`Round ${state.round}: ${side === 0 ? "A" : "B"} picked ${idx}, reply is ${replyIdx}.`);
      blip("neutral");
    }

    renderReadout();
    render();
  }

  function layoutPoints(rect) {
    const w = rect.width, h = rect.height;
    const r = Math.min((w * 0.28), (h * 0.34));
    const cxA = w * 0.28, cxB = w * 0.72;
    const cy = h * 0.52;

    const ptsA = [];
    const ptsB = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU - Math.PI / 2;
      const n = state.layoutNoise[i] || { dTheta: 0, dR: 0, dY: 0 };
      const rr = r * (1 + n.dR);
      const yy = cy + r * 0.35 * n.dY;
      ptsA.push({ x: cxA + rr * Math.cos(a + n.dTheta), y: yy + rr * Math.sin(a + n.dTheta) });
      ptsB.push({ x: cxB + rr * Math.cos(a + n.dTheta), y: yy + rr * Math.sin(a + n.dTheta) });
    }
    return { ptsA, ptsB };
  }

  function drawEdge(p1, p2, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = "rgba(234,240,255,.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.restore();
  }

  function drawNode(p, color, label, pebbled, hover) {
    const rect = canvas.getBoundingClientRect();
    const r = Math.max(14, Math.min(22, rect.width * 0.018));

    if (hover) {
      ctx.save();
      ctx.globalAlpha = 0.26;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 10, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255,255,255,.18)";
    ctx.stroke();
    ctx.restore();

    if (pebbled) {
      ctx.save();
      ctx.strokeStyle = "rgba(234,240,255,.75)";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 5, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = "rgba(7,10,20,.95)";
    ctx.font = `700 ${Math.max(11, Math.min(14, rect.width * 0.015))}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(label), p.x, p.y + 0.5);
    ctx.restore();
  }

  function render() {
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, rect.width, rect.height);

    if (!state.A || !state.B) return;
    const { ptsA, ptsB } = layoutPoints(rect);

    // center divider
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 10]);
    ctx.beginPath();
    ctx.moveTo(rect.width / 2, rect.height * 0.12);
    ctx.lineTo(rect.width / 2, rect.height * 0.92);
    ctx.stroke();
    ctx.restore();

    // headings
    ctx.save();
    ctx.fillStyle = "rgba(234,240,255,.72)";
    ctx.font = `700 ${Math.max(12, Math.min(16, rect.width * 0.018))}px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("World A", rect.width * 0.28, rect.height * 0.10);
    ctx.fillText("World B", rect.width * 0.72, rect.height * 0.10);
    ctx.restore();

    // edges
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        if (state.A.adj[i][j]) drawEdge(ptsA[i], ptsA[j], 0.26);
        if (state.B.adj[i][j]) drawEdge(ptsB[i], ptsB[j], 0.26);
      }
    }

    // matching lines
    ctx.save();
    ctx.globalAlpha = 0.38;
    ctx.lineWidth = 2;
    for (const { a, b } of state.pairs) {
      const c = COLORS[state.A.colors[a]] || "#7aa7ff";
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.moveTo(ptsA[a].x, ptsA[a].y);
      const mx = rect.width / 2;
      const my = (ptsA[a].y + ptsB[b].y) / 2;
      ctx.quadraticCurveTo(mx, my, ptsB[b].x, ptsB[b].y);
      ctx.stroke();
    }
    ctx.restore();

    // nodes
    for (let i = 0; i < N; i++) {
      const hA = state.hover && state.hover.side === 0 && state.hover.idx === i;
      const hB = state.hover && state.hover.side === 1 && state.hover.idx === i;
      drawNode(ptsA[i], COLORS[state.A.colors[i]], i, state.mapA[i] !== -1, hA);
      drawNode(ptsB[i], COLORS[state.B.colors[i]], i, state.mapB[i] !== -1, hB);
    }

    // last move markers
    if (state.last) {
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 3;
      const mark = (p, color) => {
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 30, 0, TAU);
        ctx.stroke();
      };
      const { side, idx, replySide, replyIdx } = state.last;
      const p1 = side === 0 ? ptsA[idx] : ptsB[idx];
      const p2 = replySide === 0 ? ptsA[replyIdx] : ptsB[replyIdx];
      mark(p1, "rgba(234,240,255,.7)");
      mark(p2, "rgba(234,240,255,.45)");
      ctx.restore();
    }
  }

  function hitTest(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const { ptsA, ptsB } = layoutPoints(rect);
    const r = Math.max(18, Math.min(26, rect.width * 0.022));

    const hit = (pts, side) => {
      for (let i = N - 1; i >= 0; i--) {
        const dx = x - pts[i].x;
        const dy = y - pts[i].y;
        if (dx * dx + dy * dy <= r * r) return { side, idx: i };
      }
      return null;
    };
    return hit(ptsA, 0) || hit(ptsB, 1);
  }

  function onPointerMove(e) {
    state.hover = hitTest(e.clientX, e.clientY);
    if (reducedMotion) render();
  }

  function onPointerDown(e) {
    const h = hitTest(e.clientX, e.clientY);
    if (!h) return;
    doRound(h.side, h.idx);
  }

  function tick() {
    state.t += 1 / 60;
    render();
    if (!reducedMotion) requestAnimationFrame(tick);
  }

  kSel.addEventListener("change", () => {
    state.k = Number(kSel.value || 3);
    renderReadout();
    if (!state.over) setStatus("Click any point to start.");
    render();
  });
  btnNew.addEventListener("click", () => newPair());
  btnReset.addEventListener("click", () => {
    resetPebbles();
    blip("neutral");
  });

  window.addEventListener("resize", () => {
    resize();
    render();
  });

  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointerleave", () => {
    state.hover = null;
    if (reducedMotion) render();
  });

  // boot
  resize();
  newPair();
  renderReadout();
  render();
  if (!reducedMotion) requestAnimationFrame(tick);
})();

