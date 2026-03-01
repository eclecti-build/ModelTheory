(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);

  const el = {
    status: $("#status"),
    hint: $("#hint"),
    mapping: $("#mapping"),
    metaA: $("#metaA"),
    metaB: $("#metaB"),
    rounds: $("#rounds"),
    autoDup: $("#autoDup"),
    resetGame: $("#resetGame"),
    regen: $("#regen"),
    swap: $("#swap"),
    shuffleColors: $("#shuffleColors"),
    typeA: $("#typeA"),
    typeB: $("#typeB"),
    nA: $("#nA"),
    nB: $("#nB"),
    pA: $("#pA"),
    pB: $("#pB"),
    canvasA: $("#canvasA"),
    canvasB: $("#canvasB"),
  };

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function fmtPct(x) {
    return `${Math.round(x * 100)}%`;
  }

  function nowSeed() {
    const t = Date.now() >>> 0;
    return (t ^ (t << 13)) >>> 0;
  }

  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    return {
      next() {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return s / 4294967296;
      },
      int(n) {
        return Math.floor(this.next() * n);
      },
      seed: s,
    };
  }

  class Graph {
    constructor(n) {
      this.n = n;
      this.adj = new Uint8Array(n * n);
      this.nodes = new Array(n);
      this.edges = [];
      for (let i = 0; i < n; i++) {
        this.nodes[i] = { x: 0, y: 0, vx: 0, vy: 0 };
      }
    }

    setEdge(i, j, v) {
      if (i === j) return;
      const n = this.n;
      this.adj[i * n + j] = v ? 1 : 0;
      this.adj[j * n + i] = v ? 1 : 0;
    }

    hasEdge(i, j) {
      if (i === j) return false;
      return this.adj[i * this.n + j] === 1;
    }

    rebuildEdges() {
      const n = this.n;
      const edges = [];
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (this.hasEdge(i, j)) edges.push([i, j]);
        }
      }
      this.edges = edges;
    }

    degree(i) {
      let d = 0;
      const n = this.n;
      const row = i * n;
      for (let j = 0; j < n; j++) d += this.adj[row + j];
      return d;
    }
  }

  function genGraph(type, n, p, rng) {
    const g = new Graph(n);
    const set = (i, j) => g.setEdge(i, j, true);

    if (type === "path") {
      for (let i = 0; i < n - 1; i++) set(i, i + 1);
    } else if (type === "cycle") {
      for (let i = 0; i < n - 1; i++) set(i, i + 1);
      if (n > 2) set(0, n - 1);
    } else if (type === "complete") {
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) set(i, j);
    } else if (type === "bipartite") {
      const a = Math.floor(n / 2);
      for (let i = 0; i < a; i++) {
        for (let j = a; j < n; j++) {
          if (rng.next() < p) set(i, j);
        }
      }
    } else {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (rng.next() < p) set(i, j);
        }
      }
    }

    g.rebuildEdges();
    initLayout(g, rng);
    return g;
  }

  function initLayout(g, rng) {
    const n = g.n;
    const cx = 0.5 + (rng.next() - 0.5) * 0.04;
    const cy = 0.5 + (rng.next() - 0.5) * 0.04;
    const r = 0.34 + rng.next() * 0.05;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      const jitter = (rng.next() - 0.5) * 0.035;
      g.nodes[i].x = cx + Math.cos(t) * (r + jitter);
      g.nodes[i].y = cy + Math.sin(t) * (r + jitter);
      g.nodes[i].vx = 0;
      g.nodes[i].vy = 0;
    }
  }

  function layoutStep(g, dt) {
    const n = g.n;
    const nodes = g.nodes;
    const kRep = 0.028;
    const kSpring = 0.11;
    const ideal = 0.19;
    const damping = 0.86;

    for (let i = 0; i < n; i++) {
      let fx = 0;
      let fy = 0;
      const xi = nodes[i].x;
      const yi = nodes[i].y;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const dx = xi - nodes[j].x;
        const dy = yi - nodes[j].y;
        const d2 = dx * dx + dy * dy + 0.0008;
        const inv = 1 / d2;
        fx += dx * inv * kRep;
        fy += dy * inv * kRep;
      }
      nodes[i].vx += fx * dt;
      nodes[i].vy += fy * dt;
    }

    for (const [a, b] of g.edges) {
      const na = nodes[a];
      const nb = nodes[b];
      const dx = nb.x - na.x;
      const dy = nb.y - na.y;
      const d = Math.hypot(dx, dy) + 0.0001;
      const pull = (d - ideal) * kSpring;
      const fx = (dx / d) * pull;
      const fy = (dy / d) * pull;
      na.vx += fx * dt;
      na.vy += fy * dt;
      nb.vx -= fx * dt;
      nb.vy -= fy * dt;
    }

    for (let i = 0; i < n; i++) {
      const node = nodes[i];
      node.vx *= damping;
      node.vy *= damping;
      node.x = clamp(node.x + node.vx * dt, 0.06, 0.94);
      node.y = clamp(node.y + node.vy * dt, 0.08, 0.92);
    }
  }

  function makePalette(rng, count) {
    const out = [];
    const base = rng.next() * 360;
    for (let i = 0; i < count; i++) {
      const h = (base + i * (360 / count) + rng.next() * 10) % 360;
      const s = 78 + rng.next() * 10;
      const l = 60 + rng.next() * 7;
      out.push(`hsl(${h.toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}%)`);
    }
    return out;
  }

  function fitCanvas(canvas) {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(10, Math.floor(rect.width));
    const h = Math.max(10, Math.floor(rect.height));
    const cw = Math.floor(w * dpr);
    const ch = Math.floor(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    return { w, h, dpr };
  }

  function canvasPosToGraph(canvas, x, y) {
    const rect = canvas.getBoundingClientRect();
    const nx = clamp((x - rect.left) / rect.width, 0, 1);
    const ny = clamp((y - rect.top) / rect.height, 0, 1);
    return { x: nx, y: ny };
  }

  function nearestNode(g, pt) {
    let best = -1;
    let bestD2 = Infinity;
    for (let i = 0; i < g.n; i++) {
      const dx = g.nodes[i].x - pt.x;
      const dy = g.nodes[i].y - pt.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return { idx: best, d2: bestD2 };
  }

  function drawGraph(ctx, canvasMetrics, g, view) {
    const { w, h, dpr } = canvasMetrics;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const toX = (x) => x * w;
    const toY = (y) => y * h;

    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 1.25;
    for (const [a, b] of g.edges) {
      const na = g.nodes[a];
      const nb = g.nodes[b];
      ctx.beginPath();
      ctx.moveTo(toX(na.x), toY(na.y));
      ctx.lineTo(toX(nb.x), toY(nb.y));
      ctx.stroke();
    }

    const baseR = 10.5;
    for (let i = 0; i < g.n; i++) {
      const node = g.nodes[i];
      const x = toX(node.x);
      const y = toY(node.y);
      const tag = view.nodeTag(i);

      const isSpoiler = view.lastSpoiler && view.lastSpoiler.side === view.side && view.lastSpoiler.idx === i;
      const isMapped = tag !== null;
      const r = baseR + (isMapped ? 2.1 : 0) + (isSpoiler ? 2.4 : 0);

      ctx.beginPath();
      ctx.arc(x, y, r + 3.5, 0, Math.PI * 2);
      ctx.fillStyle = isSpoiler ? "rgba(255,207,90,0.16)" : isMapped ? "rgba(124,242,198,0.10)" : "rgba(255,255,255,0.06)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = isMapped ? view.palette[tag % view.palette.length] : "rgba(233,237,245,0.82)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.strokeStyle = isSpoiler ? "rgba(255,207,90,0.75)" : "rgba(0,0,0,0.26)";
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.fillStyle = "rgba(10,12,18,0.92)";
      ctx.font = "600 11px ui-sans-serif, system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), x, y + 0.5);
    }
  }

  function mappingCheck(graphA, graphB, pairs) {
    const mapAtoB = new Map();
    const mapBtoA = new Map();

    for (const pr of pairs) {
      const a = pr.a;
      const b = pr.b;
      if (mapAtoB.has(a) && mapAtoB.get(a) !== b) {
        return { ok: false, reason: "A node was mapped to two different nodes." };
      }
      if (mapBtoA.has(b) && mapBtoA.get(b) !== a) {
        return { ok: false, reason: "A node on the right was used twice." };
      }
      mapAtoB.set(a, b);
      mapBtoA.set(b, a);
    }

    const picked = pairs.map((p) => [p.a, p.b]);
    for (let i = 0; i < picked.length; i++) {
      for (let j = i + 1; j < picked.length; j++) {
        const [a1, b1] = picked[i];
        const [a2, b2] = picked[j];
        const eA = graphA.hasEdge(a1, a2);
        const eB = graphB.hasEdge(b1, b2);
        if (eA !== eB) {
          return { ok: false, reason: "Adjacency did not match between chosen nodes." };
        }
      }
    }

    return { ok: true, reason: "" };
  }

  function computeMeta(g, type, p) {
    const n = g.n;
    const m = g.edges.length;
    const max = (n * (n - 1)) / 2;
    const density = max === 0 ? 0 : m / max;
    const extra = type === "random" || type === "bipartite" ? `p=${p}` : "preset";
    return `${n} nodes, ${m} edges, ${fmtPct(density)} dense, ${extra}`;
  }

  function prettyType(t) {
    if (t === "random") return "Random";
    if (t === "path") return "Path";
    if (t === "cycle") return "Cycle";
    if (t === "complete") return "Complete";
    if (t === "bipartite") return "Bipartite";
    return t;
  }

  function asInt(v, a, b, fallback) {
    const x = Number.parseInt(String(v), 10);
    if (!Number.isFinite(x)) return fallback;
    return clamp(x, a, b);
  }

  function asNum(v, a, b, fallback) {
    const x = Number.parseFloat(String(v));
    if (!Number.isFinite(x)) return fallback;
    return clamp(x, a, b);
  }

  const state = {
    seedA: nowSeed(),
    seedB: nowSeed() ^ 0x9e3779b9,
    rngUI: makeRng(nowSeed() ^ 0x51d7348d),
    palette: [],
    graphA: null,
    graphB: null,
    cfgA: { type: "random", n: 12, p: 0.25 },
    cfgB: { type: "random", n: 12, p: 0.25 },
    rounds: 4,
    pairs: [],
    lastSpoiler: null,
    nextRole: "spoiler",
    nextSide: "A",
    ended: null,
  };

  function resetPalette() {
    state.palette = makePalette(state.rngUI, 12);
  }

  function newGraphs() {
    const rngA = makeRng(state.seedA);
    const rngB = makeRng(state.seedB);
    state.graphA = genGraph(state.cfgA.type, state.cfgA.n, state.cfgA.p, rngA);
    state.graphB = genGraph(state.cfgB.type, state.cfgB.n, state.cfgB.p, rngB);
  }

  function resetGame() {
    state.pairs = [];
    state.lastSpoiler = null;
    state.ended = null;
    state.nextRole = "spoiler";
    state.nextSide = "A";
    renderUI();
  }

  function statusText() {
    if (state.ended) {
      const head = state.ended.result === "dup-win" ? "Duplicator wins." : "Spoiler wins.";
      return `${head} ${state.ended.reason}`;
    }
    const r = state.rounds;
    const k = state.pairs.length;
    const turn = state.nextRole === "spoiler" ? "Spoiler" : "Duplicator";
    const side = state.nextSide === "A" ? "left" : "right";
    const roundNo = Math.floor(k) + 1;
    const label = k === 0 ? `Round 1 of ${r}` : `Round ${Math.min(roundNo, r)} of ${r}`;
    return `${label}. ${turn} to pick on the ${side}.`;
  }

  function hintText() {
    if (state.ended) return "";
    const side = state.nextSide === "A" ? "left" : "right";
    if (state.nextRole === "spoiler") return `Pick any node on the ${side}.`;
    return "Now pick a node on the other side that keeps edges consistent.";
  }

  function mappingHTML() {
    if (state.pairs.length === 0) {
      return `<div class="note">No pairs yet. Start by picking a node on the left.</div>`;
    }
    const rows = state.pairs
      .map((p, i) => {
        const c = state.palette[i % state.palette.length];
        const tag = `<span class="tag" style="border-color:${c}; color:${c}">r${i + 1}</span>`;
        const pick = p.spoilerSide === "A" ? "S:left" : "S:right";
        return `<tr>
          <td>${tag}</td>
          <td>${p.a + 1}</td>
          <td>${p.b + 1}</td>
          <td>${pick}</td>
        </tr>`;
      })
      .join("");

    return `<table>
      <thead><tr><th>Round</th><th>Left</th><th>Right</th><th>Pick</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  }

  function renderUI() {
    el.status.textContent = statusText();
    el.hint.textContent = hintText();
    el.mapping.innerHTML = mappingHTML();
    el.metaA.textContent = `${prettyType(state.cfgA.type)} • ${computeMeta(state.graphA, state.cfgA.type, state.cfgA.p)}`;
    el.metaB.textContent = `${prettyType(state.cfgB.type)} • ${computeMeta(state.graphB, state.cfgB.type, state.cfgB.p)}`;
  }

  function viewFor(side) {
    const pairs = state.pairs;
    const nodeTag = (idx) => {
      for (let i = 0; i < pairs.length; i++) {
        const p = pairs[i];
        if (side === "A" && p.a === idx) return i;
        if (side === "B" && p.b === idx) return i;
      }
      return null;
    };
    return {
      side,
      palette: state.palette,
      nodeTag,
      lastSpoiler: state.lastSpoiler,
    };
  }

  function draw() {
    for (let i = 0; i < 2; i++) {
      layoutStep(state.graphA, 1);
      layoutStep(state.graphB, 1);
    }

    const ctxA = el.canvasA.getContext("2d", { alpha: true });
    const ctxB = el.canvasB.getContext("2d", { alpha: true });
    const mA = fitCanvas(el.canvasA);
    const mB = fitCanvas(el.canvasB);
    drawGraph(ctxA, mA, state.graphA, viewFor("A"));
    drawGraph(ctxB, mB, state.graphB, viewFor("B"));
    requestAnimationFrame(draw);
  }

  function syncCfgFromInputs() {
    state.cfgA.type = String(el.typeA.value);
    state.cfgB.type = String(el.typeB.value);
    state.cfgA.n = asInt(el.nA.value, 4, 40, 12);
    state.cfgB.n = asInt(el.nB.value, 4, 40, 12);
    state.cfgA.p = asNum(el.pA.value, 0, 1, 0.25);
    state.cfgB.p = asNum(el.pB.value, 0, 1, 0.25);
    state.rounds = asInt(el.rounds.value, 1, 12, 4);
    el.nA.value = String(state.cfgA.n);
    el.nB.value = String(state.cfgB.n);
    el.pA.value = String(state.cfgA.p);
    el.pB.value = String(state.cfgB.p);
    el.rounds.value = String(state.rounds);
  }

  function setNext(role, side) {
    state.nextRole = role;
    state.nextSide = side;
    renderUI();
  }

  function endGame(result, reason) {
    state.ended = { result, reason };
    renderUI();
  }

  function addPair(spoilerSide, spoilerIdx, dupIdx) {
    const a = spoilerSide === "A" ? spoilerIdx : dupIdx;
    const b = spoilerSide === "A" ? dupIdx : spoilerIdx;
    state.pairs.push({ a, b, spoilerSide, spoilerIndex: spoilerIdx, dupIndex: dupIdx });
  }

  function autoDuplicateIfEnabled() {
    if (state.ended) return;
    if (!el.autoDup.checked) return;
    if (state.nextRole !== "dup") return;

    if (!state.lastSpoiler) return;
    const spoilerSide = state.lastSpoiler.side;
    const spoilerIdx = state.lastSpoiler.idx;

    const pick = suggestDuplicatorPick(spoilerSide, spoilerIdx);
    if (pick == null) return;
    handlePick(state.nextSide, pick, false);
  }

  function usedOnSide(side) {
    const used = new Set();
    for (const p of state.pairs) {
      used.add(side === "A" ? p.a : p.b);
    }
    return used;
  }

  function suggestDuplicatorPick(spoilerSide, spoilerIdx) {
    const needSide = spoilerSide === "A" ? "B" : "A";
    const gS = spoilerSide === "A" ? state.graphA : state.graphB;
    const gN = needSide === "A" ? state.graphA : state.graphB;

    const used = usedOnSide(needSide);
    const pairs = state.pairs;

    const candidates = [];
    for (let j = 0; j < gN.n; j++) {
      if (used.has(j)) continue;
      let ok = true;
      let matches = 0;
      for (const p of pairs) {
        const sOther = spoilerSide === "A" ? p.a : p.b;
        const nOther = spoilerSide === "A" ? p.b : p.a;
        const want = gS.hasEdge(spoilerIdx, sOther);
        const got = gN.hasEdge(j, nOther);
        if (want !== got) {
          ok = false;
          break;
        }
        matches++;
      }
      if (!ok) continue;
      const degDiff = Math.abs(gS.degree(spoilerIdx) - gN.degree(j));
      candidates.push({ j, matches, degDiff });
    }

    if (candidates.length === 0) {
      for (let j = 0; j < gN.n; j++) if (!used.has(j)) return j;
      return null;
    }

    candidates.sort((a, b) => b.matches - a.matches || a.degDiff - b.degDiff);
    const top = candidates.slice(0, Math.min(4, candidates.length));
    return top[state.rngUI.int(top.length)].j;
  }

  function handlePick(side, idx, fromPointer) {
    if (state.ended) return;
    if (side !== state.nextSide) {
      if (fromPointer) {
        el.hint.textContent = `Wrong side. Next pick is on the ${state.nextSide === "A" ? "left" : "right"}.`;
        return;
      }
    }

    if (state.nextRole === "spoiler") {
      state.lastSpoiler = { side, idx };
      setNext("dup", side === "A" ? "B" : "A");
      autoDuplicateIfEnabled();
      return;
    }

    if (!state.lastSpoiler) return;
    const spoilerSide = state.lastSpoiler.side;
    const spoilerIdx = state.lastSpoiler.idx;
    const dupIdx = idx;

    addPair(spoilerSide, spoilerIdx, dupIdx);

    const check = mappingCheck(state.graphA, state.graphB, state.pairs);
    if (!check.ok) {
      endGame("spoiler-win", check.reason);
      return;
    }

    if (state.pairs.length >= state.rounds) {
      endGame("dup-win", "You survived all rounds with a consistent partial map.");
      return;
    }

    const nextSpoilerSide = state.pairs.length % 2 === 0 ? "A" : "B";
    setNext("spoiler", nextSpoilerSide);
  }

  function onCanvasClick(side, evt) {
    if (state.ended) return;
    const canvas = side === "A" ? el.canvasA : el.canvasB;
    const otherCanvas = side === "A" ? el.canvasB : el.canvasA;

    const expected = state.nextSide;
    let targetSide = side;
    let pt = canvasPosToGraph(canvas, evt.clientX, evt.clientY);

    if (evt.shiftKey && expected !== side) {
      const otherRect = otherCanvas.getBoundingClientRect();
      const rect = canvas.getBoundingClientRect();
      const relX = clamp((evt.clientX - rect.left) / rect.width, 0, 1);
      const relY = clamp((evt.clientY - rect.top) / rect.height, 0, 1);
      const fx = otherRect.left + relX * otherRect.width;
      const fy = otherRect.top + relY * otherRect.height;
      pt = canvasPosToGraph(otherCanvas, fx, fy);
      targetSide = expected;
    }

    if (targetSide !== expected) {
      el.hint.textContent = `Next pick is on the ${expected === "A" ? "left" : "right"}.`;
      return;
    }

    const { idx, d2 } = nearestNode(targetSide === "A" ? state.graphA : state.graphB, pt);
    if (d2 > 0.018) {
      el.hint.textContent = "Click closer to a node.";
      return;
    }
    handlePick(targetSide, idx, true);
  }

  function regenGraphs() {
    syncCfgFromInputs();
    state.seedA = nowSeed() ^ state.rngUI.int(1 << 30);
    state.seedB = (nowSeed() ^ 0x9e3779b9) ^ state.rngUI.int(1 << 30);
    newGraphs();
    renderUI();
  }

  function swapSides() {
    const gA = state.graphA;
    state.graphA = state.graphB;
    state.graphB = gA;

    const cA = state.cfgA;
    state.cfgA = state.cfgB;
    state.cfgB = cA;

    el.typeA.value = state.cfgA.type;
    el.typeB.value = state.cfgB.type;
    el.nA.value = String(state.cfgA.n);
    el.nB.value = String(state.cfgB.n);
    el.pA.value = String(state.cfgA.p);
    el.pB.value = String(state.cfgB.p);

    resetGame();
    renderUI();
  }

  function wire() {
    el.resetGame.addEventListener("click", () => resetGame());
    el.shuffleColors.addEventListener("click", () => {
      resetPalette();
      renderUI();
    });
    el.regen.addEventListener("click", () => regenGraphs());
    el.swap.addEventListener("click", () => swapSides());
    el.rounds.addEventListener("change", () => {
      syncCfgFromInputs();
      state.rounds = asInt(el.rounds.value, 1, 12, 4);
      renderUI();
    });
    el.autoDup.addEventListener("change", () => autoDuplicateIfEnabled());

    el.canvasA.addEventListener("pointerdown", (e) => onCanvasClick("A", e));
    el.canvasB.addEventListener("pointerdown", (e) => onCanvasClick("B", e));

    const ro = new ResizeObserver(() => {
      fitCanvas(el.canvasA);
      fitCanvas(el.canvasB);
    });
    ro.observe(el.canvasA);
    ro.observe(el.canvasB);
  }

  function initInputs() {
    el.typeA.value = state.cfgA.type;
    el.typeB.value = state.cfgB.type;
    el.nA.value = String(state.cfgA.n);
    el.nB.value = String(state.cfgB.n);
    el.pA.value = String(state.cfgA.p);
    el.pB.value = String(state.cfgB.p);
    el.rounds.value = String(state.rounds);
  }

  function start() {
    resetPalette();
    initInputs();
    syncCfgFromInputs();
    newGraphs();
    wire();
    renderUI();
    requestAnimationFrame(draw);
  }

  start();
})();
