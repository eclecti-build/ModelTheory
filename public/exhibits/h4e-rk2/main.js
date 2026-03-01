(() => {
  "use strict";

  /** @param {number} seed */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function rand() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** @param {number} x */
  function clamp01(x) {
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }

  /** @param {number} x @param {number} a @param {number} b */
  function clamp(x, a, b) {
    return x < a ? a : x > b ? b : x;
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  /** @param {number} n */
  function toSeed(n) {
    const x = Number.isFinite(n) ? n : 0;
    return (Math.floor(x) >>> 0) || 1;
  }

  function parseSeedValue(el) {
    const raw = (el.value || "").trim();
    const n = raw === "" ? 0 : Number(raw);
    return toSeed(n);
  }

  /** @param {number} h */
  function colorFromInt(h) {
    const hue = ((h * 137.508) % 360 + 360) % 360;
    return `hsl(${hue} 70% 58%)`;
  }

  /** @param {boolean[][]} adj */
  function degrees(adj) {
    const n = adj.length;
    const d = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) if (adj[i][j]) s++;
      d[i] = s;
    }
    return d;
  }

  /** @param {boolean[][]} adj */
  function isConnected(adj) {
    const n = adj.length;
    const seen = new Array(n).fill(false);
    const q = [0];
    seen[0] = true;
    while (q.length) {
      const i = q.shift();
      for (let j = 0; j < n; j++) {
        if (adj[i][j] && !seen[j]) {
          seen[j] = true;
          q.push(j);
        }
      }
    }
    for (let i = 0; i < n; i++) if (!seen[i]) return false;
    return true;
  }

  /** @param {number} n */
  function emptyAdj(n) {
    /** @type {boolean[][]} */
    const a = [];
    for (let i = 0; i < n; i++) a.push(new Array(n).fill(false));
    return a;
  }

  /** @param {boolean[][]} adj */
  function copyAdj(adj) {
    return adj.map((row) => row.slice());
  }

  /** @param {boolean[][]} adj */
  function edgeList(adj) {
    const n = adj.length;
    /** @type {[number, number][]} */
    const out = [];
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) if (adj[i][j]) out.push([i, j]);
    }
    return out;
  }

  function toggleEdge(adj, i, j, on) {
    if (i === j) return;
    adj[i][j] = on;
    adj[j][i] = on;
  }

  /** @param {number} n @param {() => number} rand */
  function randomConnectedGraph(n, rand) {
    for (let attempt = 0; attempt < 60; attempt++) {
      const adj = emptyAdj(n);
      const p = 0.23 + rand() * 0.12;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (rand() < p) toggleEdge(adj, i, j, true);
        }
      }
      // avoid empty-ish
      const deg = degrees(adj);
      let ok = true;
      for (let i = 0; i < n; i++) if (deg[i] === 0) ok = false;
      if (!ok) continue;
      if (!isConnected(adj)) continue;
      return adj;
    }
    // fallback: ring
    const adj = emptyAdj(n);
    for (let i = 0; i < n; i++) toggleEdge(adj, i, (i + 1) % n, true);
    return adj;
  }

  /** @param {boolean[][]} adj @param {number[]} perm */
  function permuteGraph(adj, perm) {
    const n = adj.length;
    const out = emptyAdj(n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (adj[i][j]) toggleEdge(out, perm[i], perm[j], true);
      }
    }
    return out;
  }

  /** @param {number} n @param {() => number} rand */
  function randomPermutation(n, rand) {
    const a = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  /** degree-preserving edge swaps */
  function edgeSwap(adj, rand, steps) {
    const n = adj.length;
    for (let s = 0; s < steps; s++) {
      const edges = edgeList(adj);
      if (edges.length < 2) return;
      for (let tries = 0; tries < 50; tries++) {
        const e1 = edges[Math.floor(rand() * edges.length)];
        const e2 = edges[Math.floor(rand() * edges.length)];
        const a = e1[0], b = e1[1];
        const c = e2[0], d = e2[1];
        if (a === c || a === d || b === c || b === d) continue;
        // proposed swap: (a,b) (c,d) -> (a,d) (c,b)
        if (adj[a][d] || adj[c][b]) continue;
        if (a === d || c === b) continue;
        toggleEdge(adj, a, b, false);
        toggleEdge(adj, c, d, false);
        toggleEdge(adj, a, d, true);
        toggleEdge(adj, c, b, true);
        if (!isConnected(adj)) {
          // revert if it disconnected
          toggleEdge(adj, a, d, false);
          toggleEdge(adj, c, b, false);
          toggleEdge(adj, a, b, true);
          toggleEdge(adj, c, d, true);
          continue;
        }
        break;
      }
    }
  }

  /** @typedef {{x:number,y:number,vx:number,vy:number}} NodePos */

  /** @param {boolean[][]} adj @param {{x:number,y:number,w:number,h:number}} box @param {() => number} rand */
  function layoutGraph(adj, box, rand) {
    const n = adj.length;
    /** @type {NodePos[]} */
    const pos = [];
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const rad = Math.min(box.w, box.h) * 0.33;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand() * 0.2;
      pos.push({
        x: cx + Math.cos(a) * rad + (rand() - 0.5) * 8,
        y: cy + Math.sin(a) * rad + (rand() - 0.5) * 8,
        vx: 0,
        vy: 0,
      });
    }

    const deg = degrees(adj);
    const targetLen = Math.min(box.w, box.h) * 0.18;

    const steps = prefersReducedMotion() ? 120 : 240;
    for (let it = 0; it < steps; it++) {
      for (let i = 0; i < n; i++) {
        let fx = 0, fy = 0;
        const pi = pos[i];

        // repulsion
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const pj = pos[j];
          const dx = pi.x - pj.x;
          const dy = pi.y - pj.y;
          const d2 = dx * dx + dy * dy + 0.0001;
          const rep = 1600 / d2;
          fx += (dx / Math.sqrt(d2)) * rep;
          fy += (dy / Math.sqrt(d2)) * rep;
        }

        // springs
        for (let j = 0; j < n; j++) {
          if (!adj[i][j]) continue;
          const pj = pos[j];
          const dx = pj.x - pi.x;
          const dy = pj.y - pi.y;
          const d = Math.sqrt(dx * dx + dy * dy) + 0.0001;
          const k = 0.018 + 0.002 * Math.min(deg[i], deg[j]);
          const pull = (d - targetLen) * k;
          fx += (dx / d) * pull;
          fy += (dy / d) * pull;
        }

        // mild centering
        fx += (cx - pi.x) * 0.0026;
        fy += (cy - pi.y) * 0.0026;

        pi.vx = (pi.vx + fx * 0.0035) * 0.84;
        pi.vy = (pi.vy + fy * 0.0035) * 0.84;
      }

      for (let i = 0; i < n; i++) {
        const p = pos[i];
        p.x += p.vx;
        p.y += p.vy;
        p.x = clamp(p.x, box.x + 20, box.x + box.w - 20);
        p.y = clamp(p.y, box.y + 20, box.y + box.h - 20);
      }
    }
    return pos;
  }

  function partialIsomorphismHolds(adjL, adjR, mapLtoR) {
    const n = mapLtoR.length;
    for (let i = 0; i < n; i++) {
      const a = mapLtoR[i];
      if (a === -1) continue;
      for (let j = i + 1; j < n; j++) {
        const b = mapLtoR[j];
        if (b === -1) continue;
        const eL = adjL[i][j] ? 1 : 0;
        const eR = adjR[a][b] ? 1 : 0;
        if (eL !== eR) return false;
      }
    }
    return true;
  }

  // DOM
  const elCanvas = /** @type {HTMLCanvasElement} */ (document.getElementById("c"));
  const ctx = elCanvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const elSeed = /** @type {HTMLInputElement} */ (document.getElementById("seed"));
  const elNew = /** @type {HTMLButtonElement} */ (document.getElementById("new"));
  const elUndo = /** @type {HTMLButtonElement} */ (document.getElementById("undo"));
  const elRounds = /** @type {HTMLInputElement} */ (document.getElementById("rounds"));
  const elRoundsOut = /** @type {HTMLSpanElement} */ (document.getElementById("roundsOut"));
  const elLens = /** @type {HTMLButtonElement} */ (document.getElementById("lens"));
  const elSound = /** @type {HTMLButtonElement} */ (document.getElementById("sound"));
  const elAnalyze = /** @type {HTMLButtonElement} */ (document.getElementById("analyze"));

  const elStatus = /** @type {HTMLDivElement} */ (document.getElementById("status"));
  const elPairs = /** @type {HTMLDivElement} */ (document.getElementById("pairs"));
  const elAnalysis = /** @type {HTMLDivElement} */ (document.getElementById("analysis"));

  let dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  let w = 0;
  let h = 0;

  function resize() {
    const r = elCanvas.getBoundingClientRect();
    dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    w = Math.max(1, Math.floor(r.width * dpr));
    h = Math.max(1, Math.floor(r.height * dpr));
    elCanvas.width = w;
    elCanvas.height = h;
  }
  resize();
  window.addEventListener("resize", resize, { passive: true });

  // Audio
  /** @type {AudioContext | null} */
  let audio = null;
  /** @type {GainNode | null} */
  let master = null;
  let soundOn = false;

  function ensureAudio() {
    if (audio) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audio = new AC();
    master = audio.createGain();
    master.gain.value = 0.12;
    master.connect(audio.destination);
  }

  async function toggleSound() {
    ensureAudio();
    if (!audio) return;
    if (audio.state === "suspended") {
      try {
        await audio.resume();
      } catch {
        // ignore
      }
    }
    soundOn = !soundOn;
    elSound.textContent = soundOn ? "sound: on" : "sound: off";
  }

  /** @param {number} freq @param {number} dur */
  function blip(freq, dur) {
    if (!audio || !master || !soundOn) return;
    const t0 = audio.currentTime;
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.7, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function thud() {
    if (!audio || !master || !soundOn) return;
    const t0 = audio.currentTime;
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(70, t0);
    osc.frequency.exponentialRampToValueAtTime(22, t0 + 0.09);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.8, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + 0.14);
  }

  // Game state
  const n = 12;
  /** @type {boolean[][]} */
  let adjL = emptyAdj(n);
  /** @type {boolean[][]} */
  let adjR = emptyAdj(n);
  /** @type {NodePos[]} */
  let posL = [];
  /** @type {NodePos[]} */
  let posR = [];

  /** @type {number[]} */
  let mapLtoR = new Array(n).fill(-1);
  /** @type {number[]} */
  let mapRtoL = new Array(n).fill(-1);
  /** @type {{side:"L"|"R", a:number, b:number}[]} */
  let moves = [];

  let ended = false;
  let message = "waiting";

  let lensOn = false;
  /** @type {number[] | null} */
  let wlColorsL = null;
  /** @type {number[] | null} */
  let wlColorsR = null;
  /** @type {{iso: boolean, wlDistinguishesAt: number} | null} */
  let lastAnalysis = null;

  // Worker
  /** @type {Worker | null} */
  let worker = null;
  try {
    worker = typeof Worker !== "undefined" ? new Worker("./worker.js") : null;
  } catch {
    worker = null;
  }

  if (worker) {
    worker.onmessage = (ev) => {
      const data = ev.data || {};
      if (data.type !== "analysis") return;
      wlColorsL = data.colors?.left || null;
      wlColorsR = data.colors?.right || null;
      lastAnalysis = {
        iso: !!data.iso,
        wlDistinguishesAt: typeof data.wl?.distinguishesAt === "number" ? data.wl.distinguishesAt : -1,
      };

      const wlAt = lastAnalysis.wlDistinguishesAt;
      const wlText = wlAt >= 0 ? `WL separates at step ${wlAt}` : "WL did not separate (in these steps)";
      const isoText = lastAnalysis.iso ? "isomorphic" : "not isomorphic";
      elAnalysis.textContent = `${isoText}. ${wlText}.`;
      draw();
    };
  }

  function setStatus(s) {
    message = s;
    elStatus.textContent = s;
  }

  function setPairs() {
    elPairs.textContent = String(moves.length);
    elUndo.disabled = moves.length === 0;
  }

  function resetGame(seed) {
    const rand = mulberry32(seed);
    adjL = randomConnectedGraph(n, rand);
    const choice = rand();
    if (choice < 0.5) {
      const perm = randomPermutation(n, rand);
      adjR = permuteGraph(adjL, perm);
    } else {
      adjR = copyAdj(adjL);
      edgeSwap(adjR, rand, 3 + Math.floor(rand() * 3));
    }

    // layout boxes
    const pad = 22 * dpr;
    const mid = w / 2;
    const leftBox = { x: pad, y: pad + 8 * dpr, w: mid - 1.5 * pad, h: h - 2 * pad };
    const rightBox = { x: mid + pad * 0.5, y: pad + 8 * dpr, w: mid - 1.5 * pad, h: h - 2 * pad };
    posL = layoutGraph(adjL, leftBox, rand);
    posR = layoutGraph(adjR, rightBox, rand);

    mapLtoR = new Array(n).fill(-1);
    mapRtoL = new Array(n).fill(-1);
    moves = [];
    ended = false;
    wlColorsL = null;
    wlColorsR = null;
    lastAnalysis = null;
    elAnalysis.textContent = "not run";
    setStatus("your move");
    setPairs();
    draw();
  }

  function roundLimit() {
    return clamp(Math.floor(Number(elRounds.value) || 6), 1, 10);
  }

  function updateRoundsOut() {
    elRoundsOut.textContent = String(roundLimit());
  }

  elRounds.addEventListener("input", () => {
    updateRoundsOut();
    draw();
  });
  updateRoundsOut();

  elNew.addEventListener("click", () => {
    const s = parseSeedValue(elSeed);
    const next = (s + 1) >>> 0;
    elSeed.value = String(next);
    resetGame(next);
  });

  elUndo.addEventListener("click", () => undo());
  elLens.addEventListener("click", () => {
    lensOn = !lensOn;
    elLens.textContent = lensOn ? "lens: on" : "lens: off";
    draw();
  });
  elSound.addEventListener("click", () => toggleSound());

  elAnalyze.addEventListener("click", () => runAnalysis());

  elSeed.addEventListener("change", () => {
    resetGame(parseSeedValue(elSeed));
  });

  function runAnalysis() {
    elAnalysis.textContent = worker ? "running" : "worker not available";
    lastAnalysis = null;
    wlColorsL = null;
    wlColorsR = null;

    if (!worker) return;
    const left = adjL.map((row) => row.map((b) => (b ? 1 : 0)));
    const right = adjR.map((row) => row.map((b) => (b ? 1 : 0)));
    worker.postMessage({
      type: "analyze",
      left,
      right,
      iters: 6,
      seed: parseSeedValue(elSeed),
    });
  }

  function chooseResponse(side, v) {
    const wantR = side === "L";
    const adjFrom = wantR ? adjL : adjR;
    const adjTo = wantR ? adjR : adjL;
    const mapFromTo = wantR ? mapLtoR : mapRtoL;
    const mapToFrom = wantR ? mapRtoL : mapLtoR;

    const degFrom = degrees(adjFrom);
    const degTo = degrees(adjTo);

    let best = -1;
    let bestScore = 1e9;
    let bestDeg = 1e9;

    for (let cand = 0; cand < n; cand++) {
      if (mapToFrom[cand] !== -1) continue;
      let mism = 0;
      for (let i = 0; i < n; i++) {
        const j = mapFromTo[i];
        if (j === -1) continue;
        const eFrom = adjFrom[v][i] ? 1 : 0;
        const eTo = adjTo[cand][j] ? 1 : 0;
        if (eFrom !== eTo) mism++;
      }
      const dd = Math.abs(degFrom[v] - degTo[cand]);
      const score = mism * 10 + dd;
      if (score < bestScore || (score === bestScore && dd < bestDeg)) {
        best = cand;
        bestScore = score;
        bestDeg = dd;
      }
    }
    return best;
  }

  function applyMove(side, a, b) {
    if (side === "L") {
      mapLtoR[a] = b;
      mapRtoL[b] = a;
    } else {
      mapRtoL[a] = b;
      mapLtoR[b] = a;
    }
    moves.push({ side, a, b });
    setPairs();
  }

  function checkEnd() {
    const ok = partialIsomorphismHolds(adjL, adjR, mapLtoR);
    if (!ok) {
      ended = true;
      setStatus("spoiler wins");
      thud();
      return;
    }

    const k = roundLimit();
    if (moves.length >= k) {
      ended = true;
      setStatus("duplicator survives");
      blip(220, 0.14);
      blip(330, 0.14);
      return;
    }
    setStatus("your move");
  }

  function undo() {
    if (moves.length === 0) return;
    ended = false;
    const m = moves.pop();
    if (m.side === "L") {
      mapRtoL[m.b] = -1;
      mapLtoR[m.a] = -1;
    } else {
      mapLtoR[m.b] = -1;
      mapRtoL[m.a] = -1;
    }
    setPairs();
    setStatus("your move");
    draw();
  }

  /** @type {{side:"L"|"R", idx:number} | null} */
  let hover = null;

  function hitTest(x, y) {
    const r = 15 * dpr;
    let best = null;
    let bestD2 = r * r;
    for (let i = 0; i < n; i++) {
      const p = posL[i];
      const dx = x - p.x;
      const dy = y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = { side: "L", idx: i };
      }
    }
    for (let i = 0; i < n; i++) {
      const p = posR[i];
      const dx = x - p.x;
      const dy = y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = { side: "R", idx: i };
      }
    }
    return best;
  }

  function pointerPos(ev) {
    const r = elCanvas.getBoundingClientRect();
    const x = (ev.clientX - r.left) * dpr;
    const y = (ev.clientY - r.top) * dpr;
    return { x, y };
  }

  elCanvas.addEventListener(
    "pointermove",
    (ev) => {
      const { x, y } = pointerPos(ev);
      hover = hitTest(x, y);
      draw();
    },
    { passive: true },
  );
  elCanvas.addEventListener(
    "pointerleave",
    () => {
      hover = null;
      draw();
    },
    { passive: true },
  );

  elCanvas.addEventListener(
    "pointerdown",
    (ev) => {
      if (ended) return;
      const { x, y } = pointerPos(ev);
      const h = hitTest(x, y);
      if (!h) return;

      if (h.side === "L") {
        if (mapLtoR[h.idx] !== -1) return;
        const b = chooseResponse("L", h.idx);
        if (b === -1) return;
        applyMove("L", h.idx, b);
        blip(250 + h.idx * 8, 0.09);
      } else {
        if (mapRtoL[h.idx] !== -1) return;
        const b = chooseResponse("R", h.idx);
        if (b === -1) return;
        applyMove("R", h.idx, b);
        blip(260 + h.idx * 8, 0.09);
      }
      checkEnd();
      draw();
    },
    { passive: true },
  );

  function nodeFill(side, i) {
    if (!lensOn) return "rgba(255,255,255,.85)";
    const colors = side === "L" ? wlColorsL : wlColorsR;
    if (!colors || typeof colors[i] !== "number") return "rgba(255,255,255,.85)";
    return colorFromInt(colors[i]);
  }

  function drawGraph(adj, pos, side) {
    // edges
    ctx.lineWidth = 1.2 * dpr;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!adj[i][j]) continue;
        const a = pos[i];
        const b = pos[j];
        const mappedA = side === "L" ? mapLtoR[i] !== -1 : mapRtoL[i] !== -1;
        const mappedB = side === "L" ? mapLtoR[j] !== -1 : mapRtoL[j] !== -1;
        const hot = mappedA && mappedB;
        ctx.strokeStyle = hot ? "rgba(255,255,255,.22)" : "rgba(255,255,255,.10)";
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    // nodes
    for (let i = 0; i < n; i++) {
      const p = pos[i];
      const isMapped = side === "L" ? mapLtoR[i] !== -1 : mapRtoL[i] !== -1;
      const isHover = hover && hover.side === side && hover.idx === i;

      const r = (isHover ? 11.8 : 10.2) * dpr;
      ctx.fillStyle = nodeFill(side, i);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isMapped ? "rgba(0,0,0,.55)" : "rgba(0,0,0,.38)";
      ctx.lineWidth = 2.2 * dpr;
      ctx.stroke();

      if (isMapped) {
        ctx.strokeStyle = "rgba(255,255,255,.55)";
        ctx.lineWidth = 1.4 * dpr;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 3.2 * dpr, 0, Math.PI * 2);
        ctx.stroke();
      }

      // label
      ctx.fillStyle = "rgba(0,0,0,.75)";
      ctx.font = `${Math.floor(10 * dpr)}px ui-sans-serif, system-ui`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), p.x, p.y + 0.3 * dpr);
    }
  }

  function draw() {
    // background
    ctx.fillStyle = "#07080b";
    ctx.fillRect(0, 0, w, h);

    // divider
    ctx.strokeStyle = "rgba(255,255,255,.06)";
    ctx.lineWidth = 1 * dpr;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();

    drawGraph(adjL, posL, "L");
    drawGraph(adjR, posR, "R");

    // top labels
    ctx.fillStyle = "rgba(255,255,255,.55)";
    ctx.font = `${Math.floor(12 * dpr)}px ui-sans-serif, system-ui`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("left structure", 14 * dpr, 12 * dpr);
    ctx.textAlign = "right";
    ctx.fillText("right structure", w - 14 * dpr, 12 * dpr);

    // end overlay
    if (ended) {
      ctx.fillStyle = "rgba(0,0,0,.35)";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,.92)";
      ctx.font = `${Math.floor(18 * dpr)}px ui-sans-serif, system-ui`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(message, w / 2, h / 2 - 10 * dpr);
      ctx.fillStyle = "rgba(255,255,255,.70)";
      ctx.font = `${Math.floor(12 * dpr)}px ui-sans-serif, system-ui`;
      ctx.fillText("press undo, or click new pair", w / 2, h / 2 + 12 * dpr);
    }
  }

  // boot
  resetGame(parseSeedValue(elSeed));
  setPairs();
  draw();
})();

