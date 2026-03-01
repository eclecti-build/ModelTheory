(() => {
  "use strict";

  const el = (id) => document.getElementById(id);
  const canvas = el("canvas");
  const hud = el("hud");
  const roundsEl = el("rounds");
  const roundsValue = el("roundsValue");
  const pairEl = el("pair");
  const newPairBtn = el("newPair");
  const resetBtn = el("reset");
  const helpBtn = el("help");
  const helpPanel = el("helpPanel");
  const audioBtn = el("audio");

  const DPR = () => Math.max(1, Math.min(2.25, window.devicePixelRatio || 1));

  const palette = [
    "#7cf7d3",
    "#96b7ff",
    "#ffb86b",
    "#ff5a77",
    "#b4ff8f",
    "#c39bff",
    "#66f0ff",
    "#ffd36a",
  ];

  const state = {
    k: 4,
    round: 0,
    awaitingReply: false,
    spoilerSide: null, // "L" | "R"
    spoilerPick: null, // node index
    left: null,
    right: null,
    pebblesL: [],
    pebblesR: [],
    hover: null, // { side, idx }
    message: "",
    result: null, // "dup" | "spoiler" | null
    seed: 1,
    audioOn: false,
  };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function fmtPairName() {
    const v = pairEl.value;
    if (v === "cyclePath") return "cycle vs path";
    if (v === "completeEmpty") return "complete vs empty";
    if (v === "randomClose") return "random vs random (close)";
    if (v === "randomFar") return "random vs random (far)";
    return v;
  }

  function makeGraph(n) {
    const adj = Array.from({ length: n }, () => Array(n).fill(false));
    return { n, adj };
  }

  function addEdge(g, i, j) {
    if (i === j) return;
    g.adj[i][j] = true;
    g.adj[j][i] = true;
  }

  function cycleGraph(n) {
    const g = makeGraph(n);
    for (let i = 0; i < n; i++) addEdge(g, i, (i + 1) % n);
    return g;
  }

  function pathGraph(n) {
    const g = makeGraph(n);
    for (let i = 0; i < n - 1; i++) addEdge(g, i, i + 1);
    return g;
  }

  function completeGraph(n) {
    const g = makeGraph(n);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) addEdge(g, i, j);
    return g;
  }

  function emptyGraph(n) {
    return makeGraph(n);
  }

  function randomGraph(n, p, rng) {
    const g = makeGraph(n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rng() < p) addEdge(g, i, j);
      }
    }
    return g;
  }

  function degree(g, i) {
    let d = 0;
    for (let j = 0; j < g.n; j++) if (g.adj[i][j]) d++;
    return d;
  }

  function genPair(kind) {
    state.seed = (state.seed + 1) >>> 0;
    const rng = mulberry32(state.seed);

    // Keep n small so the mapping check is obvious.
    const n = 9;

    if (kind === "cyclePath") {
      return { left: cycleGraph(n), right: pathGraph(n) };
    }
    if (kind === "completeEmpty") {
      return { left: completeGraph(n), right: emptyGraph(n) };
    }
    if (kind === "randomClose") {
      const p = 0.28;
      return {
        left: randomGraph(n, p, rng),
        right: randomGraph(n, p, rng),
      };
    }
    if (kind === "randomFar") {
      const p1 = 0.18;
      const p2 = 0.46;
      return {
        left: randomGraph(n, p1, rng),
        right: randomGraph(n, p2, rng),
      };
    }
    return { left: cycleGraph(n), right: pathGraph(n) };
  }

  function resetGame(keepPair) {
    if (!keepPair) {
      const p = genPair(pairEl.value);
      state.left = p.left;
      state.right = p.right;
    }
    state.round = 0;
    state.awaitingReply = false;
    state.spoilerSide = null;
    state.spoilerPick = null;
    state.pebblesL = [];
    state.pebblesR = [];
    state.message = "Pick a node on either side to start.";
    state.result = null;
    updateHud();
  }

  function mappingIsPartialIso() {
    const m = state.pebblesL.length;
    for (let i = 0; i < m; i++) {
      const a = state.pebblesL[i];
      const b = state.pebblesR[i];
      for (let j = 0; j < m; j++) {
        const a2 = state.pebblesL[j];
        const b2 = state.pebblesR[j];

        // Equality pattern must match.
        if ((a === a2) !== (b === b2)) return false;

        // Adjacency pattern must match.
        const eL = state.left.adj[a][a2];
        const eR = state.right.adj[b][b2];
        if (eL !== eR) return false;
      }
    }
    return true;
  }

  function currentRoundColor() {
    return palette[state.round % palette.length];
  }

  let audio = null;
  function ensureAudio() {
    if (audio) return audio;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0.06;
    master.connect(ctx.destination);
    audio = { ctx, master };
    return audio;
  }

  function beep(kind) {
    if (!state.audioOn) return;
    const a = ensureAudio();
    if (!a) return;
    if (a.ctx.state === "suspended") a.ctx.resume().catch(() => {});

    const now = a.ctx.currentTime;
    const o = a.ctx.createOscillator();
    const g = a.ctx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.9, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    o.type = "sine";
    const base = kind === "pick" ? 280 : kind === "reply" ? 420 : kind === "win" ? 520 : 160;
    o.frequency.setValueAtTime(base, now);
    o.frequency.exponentialRampToValueAtTime(base * 1.08, now + 0.14);
    o.connect(g);
    g.connect(a.master);
    o.start(now);
    o.stop(now + 0.24);
  }

  function endWith(result) {
    state.result = result;
    state.awaitingReply = false;
    state.spoilerPick = null;
    state.spoilerSide = null;
    if (result === "dup") {
      state.message = "You survived the rounds. Duplicator wins.";
      beep("win");
    } else {
      state.message = "The mapping broke. Spoiler wins.";
      beep("lose");
    }
    updateHud();
  }

  function playClick(side, idx) {
    if (state.result) return;

    if (!state.awaitingReply) {
      if (state.round >= state.k) return;
      state.spoilerSide = side;
      state.spoilerPick = idx;
      state.awaitingReply = true;
      state.message = `Reply on the ${side === "L" ? "right" : "left"} graph.`;
      beep("pick");
      updateHud();
      return;
    }

    const replySide = state.spoilerSide === "L" ? "R" : "L";
    if (side !== replySide) {
      state.message = `Reply on the ${replySide === "L" ? "left" : "right"} graph.`;
      updateHud();
      return;
    }

    const a = state.spoilerSide === "L" ? state.spoilerPick : idx;
    const b = state.spoilerSide === "L" ? idx : state.spoilerPick;
    state.pebblesL.push(a);
    state.pebblesR.push(b);

    if (!mappingIsPartialIso()) {
      endWith("spoiler");
      return;
    }

    state.round++;
    state.awaitingReply = false;
    state.spoilerPick = null;
    state.spoilerSide = null;
    beep("reply");

    if (state.round >= state.k) {
      endWith("dup");
      return;
    }

    state.message = "Pick a node on either side for the next round.";
    updateHud();
  }

  function updateHud() {
    const ok = mappingIsPartialIso();
    const status = state.result
      ? state.result === "dup"
        ? "Complete"
        : "Broken"
      : ok
        ? "Consistent"
        : "Broken";
    const statusClass =
      state.result === "spoiler" || (!ok && (state.pebblesL.length > 0)) ? "bad" : "ok";

    const move =
      state.result
        ? "Game over"
        : state.awaitingReply
          ? `Reply on ${state.spoilerSide === "L" ? "right" : "left"}`
          : "Pick either side";

    const pairName = fmtPairName();

    const degL = state.hover && state.hover.side === "L" ? degree(state.left, state.hover.idx) : null;
    const degR =
      state.hover && state.hover.side === "R" ? degree(state.right, state.hover.idx) : null;

    const hoverLine =
      state.hover === null
        ? `<span class="k">Hover</span><span class="v">none</span>`
        : `<span class="k">Hover</span><span class="v">${state.hover.side === "L" ? "L" : "R"}${state.hover.idx} (deg ${
            state.hover.side === "L" ? degL : degR
          })</span>`;

    hud.innerHTML = `
      <div class="line"><span class="k">Pair</span><span class="v">${pairName}</span></div>
      <div class="line"><span class="k">Round</span><span class="v">${state.round} / ${state.k}</span></div>
      <div class="line">${hoverLine}</div>
      <div class="line">
        <span class="pill"><span class="${statusClass}">●</span> ${status}</span>
        <span class="pill"><span class="k">Move</span> ${move}</span>
      </div>
      <div class="line"><span class="k">Note</span><span class="v">${escapeHtml(state.message)}</span></div>
    `;
  }

  function escapeHtml(s) {
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  const layout = {
    left: [],
    right: [],
    time: 0,
  };

  function computeLayout() {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const pad = Math.max(18, Math.min(36, w * 0.03));
    const mid = w * 0.5;
    const halfW = (w - pad * 2) * 0.5;
    const cxL = pad + halfW * 0.5;
    const cxR = mid + halfW * 0.5;
    const cy = h * 0.53;
    const r = Math.min(halfW, h) * 0.32;

    const n = state.left.n;
    layout.left = [];
    layout.right = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      layout.left.push({ x: cxL + Math.cos(a) * r, y: cy + Math.sin(a) * r });
      layout.right.push({ x: cxR + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }

    layout.meta = { w, h, pad, mid, cxL, cxR, cy, r };
  }

  function nodeRadius() {
    const rect = canvas.getBoundingClientRect();
    return clamp(rect.width * 0.012, 7, 12);
  }

  function jitter(i, side, t) {
    const s = side === "L" ? 1 : 2;
    const a = Math.sin(t * 0.9 + i * 1.7 + s * 2.1);
    const b = Math.cos(t * 0.7 + i * 1.1 + s * 3.7);
    return { x: a * 1.6, y: b * 1.6 };
  }

  function drawGraph(ctx, g, pts, side) {
    const r = nodeRadius();
    const edgeA = "rgba(255,255,255,.09)";
    const edgeB = side === "L" ? "rgba(124,247,211,.11)" : "rgba(150,183,255,.11)";
    const nodeFill = side === "L" ? "rgba(124,247,211,.08)" : "rgba(150,183,255,.08)";
    const nodeStroke = side === "L" ? "rgba(124,247,211,.32)" : "rgba(150,183,255,.32)";

    // Edges
    ctx.lineWidth = 1;
    for (let i = 0; i < g.n; i++) {
      for (let j = i + 1; j < g.n; j++) {
        if (!g.adj[i][j]) continue;
        const pi = pts[i];
        const pj = pts[j];
        const ji = jitter(i, side, layout.time);
        const jj = jitter(j, side, layout.time);
        ctx.strokeStyle = (i + j) % 3 === 0 ? edgeB : edgeA;
        ctx.beginPath();
        ctx.moveTo(pi.x + ji.x, pi.y + ji.y);
        ctx.lineTo(pj.x + jj.x, pj.y + jj.y);
        ctx.stroke();
      }
    }

    // Nodes
    for (let i = 0; i < g.n; i++) {
      const p = pts[i];
      const j = jitter(i, side, layout.time);

      const isHover = state.hover && state.hover.side === side && state.hover.idx === i;
      const isSpoilerPick = state.awaitingReply && state.spoilerSide === side && state.spoilerPick === i;

      ctx.fillStyle = nodeFill;
      ctx.strokeStyle = nodeStroke;
      ctx.lineWidth = isHover || isSpoilerPick ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.arc(p.x + j.x, p.y + j.y, r + (isHover ? 1.5 : 0), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Label
      ctx.font = `${Math.round(r * 1.35)}px ui-sans-serif, system-ui, Segoe UI, Arial`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(255,255,255,.80)";
      ctx.fillText(String(i), p.x + j.x, p.y + j.y + 0.3);

      if (isSpoilerPick) {
        ctx.strokeStyle = "rgba(255,255,255,.85)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x + j.x, p.y + j.y, r + 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawPebbles(ctx, pts, side) {
    const r = nodeRadius();
    const m = state.pebblesL.length;
    for (let t = 0; t < m; t++) {
      const idx = side === "L" ? state.pebblesL[t] : state.pebblesR[t];
      const p = pts[idx];
      const j = jitter(idx, side, layout.time);
      const c = palette[t % palette.length];
      const rr = r + 9;
      ctx.strokeStyle = c;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x + j.x, p.y + j.y, rr, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = c;
      ctx.font = `${Math.round(r * 1.05)}px ui-sans-serif, system-ui, Segoe UI, Arial`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(t + 1), p.x + j.x, p.y + j.y - rr - 8);
    }
  }

  function drawSplit(ctx, w, h) {
    const { pad, mid } = layout.meta;
    ctx.strokeStyle = "rgba(255,255,255,.10)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(mid, pad);
    ctx.lineTo(mid, h - pad);
    ctx.stroke();

    // Side labels
    ctx.font = `12px ui-sans-serif, system-ui, Segoe UI, Arial`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = "rgba(255,255,255,.65)";
    ctx.fillText("LEFT", mid * 0.5, pad + 4);
    ctx.fillText("RIGHT", mid + mid * 0.5, pad + 4);
  }

  function render(ts) {
    const rect = canvas.getBoundingClientRect();
    const dpr = DPR();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      computeLayout();
    }

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    layout.time = (ts || 0) * 0.001;

    // Soft vignette
    const g = ctx.createRadialGradient(
      rect.width * 0.5,
      rect.height * 0.55,
      10,
      rect.width * 0.5,
      rect.height * 0.55,
      Math.max(rect.width, rect.height) * 0.65,
    );
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,.28)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, rect.width, rect.height);

    drawSplit(ctx, rect.width, rect.height);

    drawGraph(ctx, state.left, layout.left, "L");
    drawGraph(ctx, state.right, layout.right, "R");
    drawPebbles(ctx, layout.left, "L");
    drawPebbles(ctx, layout.right, "R");

    // If awaiting reply, paint a faint focus glow on target side.
    if (!state.result && state.awaitingReply) {
      const target = state.spoilerSide === "L" ? "R" : "L";
      const mid = layout.meta.mid;
      ctx.globalAlpha = 0.8;
      const gx = ctx.createLinearGradient(0, 0, rect.width, 0);
      if (target === "L") {
        gx.addColorStop(0, "rgba(124,247,211,.16)");
        gx.addColorStop(0.52, "rgba(124,247,211,0)");
        gx.addColorStop(1, "rgba(124,247,211,0)");
      } else {
        gx.addColorStop(0, "rgba(150,183,255,0)");
        gx.addColorStop(0.48, "rgba(150,183,255,0)");
        gx.addColorStop(1, "rgba(150,183,255,.16)");
      }
      ctx.fillStyle = gx;
      ctx.fillRect(0, 0, rect.width, rect.height);
      ctx.globalAlpha = 1;
    }

    requestAnimationFrame(render);
  }

  function hitTest(pos) {
    const rect = canvas.getBoundingClientRect();
    const x = pos.x - rect.left;
    const y = pos.y - rect.top;
    const r = nodeRadius() + 7;

    const trySide = (side, pts) => {
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const j = jitter(i, side, layout.time);
        const dx = x - (p.x + j.x);
        const dy = y - (p.y + j.y);
        if (dx * dx + dy * dy <= r * r) return { side, idx: i };
      }
      return null;
    };

    return trySide("L", layout.left) || trySide("R", layout.right);
  }

  function onPointerMove(e) {
    const p = { x: e.clientX, y: e.clientY };
    const h = hitTest(p);
    const changed =
      (state.hover === null && h !== null) ||
      (state.hover !== null && h === null) ||
      (state.hover && h && (state.hover.side !== h.side || state.hover.idx !== h.idx));
    state.hover = h;
    if (changed) updateHud();
    canvas.style.cursor = h ? "pointer" : "default";
  }

  function onPointerDown(e) {
    const p = { x: e.clientX, y: e.clientY };
    const h = hitTest(p);
    if (!h) return;
    playClick(h.side, h.idx);
  }

  function resize() {
    computeLayout();
  }

  roundsEl.addEventListener("input", () => {
    state.k = Number(roundsEl.value) || 4;
    roundsValue.textContent = String(state.k);
    resetGame(true);
  });

  pairEl.addEventListener("change", () => {
    resetGame(false);
  });

  newPairBtn.addEventListener("click", () => resetGame(false));
  resetBtn.addEventListener("click", () => resetGame(true));

  helpBtn.addEventListener("click", () => {
    const isOpen = !helpPanel.hidden;
    helpPanel.hidden = isOpen;
    helpBtn.setAttribute("aria-expanded", String(!isOpen));
  });

  audioBtn.addEventListener("click", () => {
    state.audioOn = !state.audioOn;
    audioBtn.setAttribute("aria-pressed", String(state.audioOn));
    audioBtn.classList.toggle("primary", state.audioOn);
    if (state.audioOn) {
      ensureAudio();
      state.message = "Audio on. It is subtle.";
    } else {
      state.message = "Audio off.";
    }
    updateHud();
  });

  window.addEventListener("resize", resize);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointerleave", () => {
    state.hover = null;
    updateHud();
    canvas.style.cursor = "default";
  });

  function init() {
    roundsValue.textContent = String(state.k);
    const p = genPair(pairEl.value);
    state.left = p.left;
    state.right = p.right;
    computeLayout();
    resetGame(true);
    requestAnimationFrame(render);
  }

  init();
})();
