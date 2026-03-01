(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  const COLORS = [
    { name: "Color 1", css: getCssVar("--c0") },
    { name: "Color 2", css: getCssVar("--c1") },
    { name: "Color 3", css: getCssVar("--c2") },
  ];

  function getCssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function randInt(max) {
    return Math.floor(Math.random() * max);
  }

  function pick(arr) {
    return arr[randInt(arr.length)];
  }

  function makeGraph(n, edgeP) {
    const colors = new Array(n).fill(0).map(() => randInt(3));
    const adj = Array.from({ length: n }, () => new Uint8Array(n));
    let edges = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (Math.random() < edgeP) {
          adj[i][j] = 1;
          adj[j][i] = 1;
          edges++;
        }
      }
    }
    const pos = makeLayout(n);
    return { n, colors, adj, edges, pos };
  }

  function makeLayout(n) {
    const pts = [];
    const turns = n;
    const baseR = 0.36;
    for (let i = 0; i < n; i++) {
      const t = (i / turns) * Math.PI * 2;
      const r = baseR + (Math.random() - 0.5) * 0.08;
      const x = 0.5 + Math.cos(t) * r + (Math.random() - 0.5) * 0.05;
      const y = 0.5 + Math.sin(t) * r + (Math.random() - 0.5) * 0.05;
      pts.push({ x: clamp(x, 0.08, 0.92), y: clamp(y, 0.08, 0.92) });
    }
    return relax(pts, 220);
  }

  function relax(pts, steps) {
    const n = pts.length;
    const target = 0.12;
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < n; i++) {
        let fx = 0;
        let fy = 0;
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const dx = pts[i].x - pts[j].x;
          const dy = pts[i].y - pts[j].y;
          const d2 = dx * dx + dy * dy + 1e-6;
          const d = Math.sqrt(d2);
          const push = (target - d) * 0.004;
          fx += (dx / d) * push;
          fy += (dy / d) * push;
        }
        pts[i].x = clamp(pts[i].x + fx, 0.06, 0.94);
        pts[i].y = clamp(pts[i].y + fy, 0.06, 0.94);
      }
    }
    return pts;
  }

  class GraphView {
    constructor(canvas, labelEl) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { alpha: true });
      this.labelEl = labelEl;
      this.graph = null;
      this.hover = -1;
      this.selected = new Set();
      this.mapped = new Map();
      this._lastDraw = 0;

      this._onMove = (e) => {
        const i = this.hitTest(e);
        if (i !== this.hover) {
          this.hover = i;
          this.draw();
        }
      };
      this._onLeave = () => {
        if (this.hover !== -1) {
          this.hover = -1;
          this.draw();
        }
      };

      canvas.addEventListener("pointermove", this._onMove);
      canvas.addEventListener("pointerleave", this._onLeave);
    }

    setGraph(g) {
      this.graph = g;
      this.hover = -1;
      this.selected.clear();
      this.mapped.clear();
      this.resize();
      this.draw(true);
    }

    resize() {
      const dpr = window.devicePixelRatio || 1;
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(200, Math.floor(rect.width));
      const h = Math.max(200, Math.floor(rect.height));
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.w = w;
      this.h = h;
      this.pad = Math.max(18, Math.min(w, h) * 0.06);
      this.r = Math.max(10, Math.min(w, h) * 0.032);
    }

    toPx(p) {
      return {
        x: this.pad + p.x * (this.w - this.pad * 2),
        y: this.pad + p.y * (this.h - this.pad * 2),
      };
    }

    hitTest(e) {
      if (!this.graph) return -1;
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const r = this.r * 1.25;
      const r2 = r * r;
      let best = -1;
      let bestD2 = Infinity;
      for (let i = 0; i < this.graph.n; i++) {
        const p = this.toPx(this.graph.pos[i]);
        const dx = x - p.x;
        const dy = y - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 <= r2 && d2 < bestD2) {
          best = i;
          bestD2 = d2;
        }
      }
      return best;
    }

    setMapped(i, mate) {
      this.mapped.set(i, mate);
    }

    clearMapped(i) {
      this.mapped.delete(i);
    }

    setSelected(indices) {
      this.selected = new Set(indices);
    }

    draw(force = false) {
      const now = performance.now();
      if (!force && now - this._lastDraw < 15) return;
      this._lastDraw = now;

      const g = this.graph;
      const ctx = this.ctx;
      if (!ctx || !g) return;
      ctx.clearRect(0, 0, this.w, this.h);

      const edgeAlpha = clamp(0.11 + (g.edges / Math.max(1, g.n * 2)) * 0.04, 0.09, 0.18);
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = `rgba(233,236,248,${edgeAlpha})`;
      for (let i = 0; i < g.n; i++) {
        const pi = this.toPx(g.pos[i]);
        for (let j = i + 1; j < g.n; j++) {
          if (!g.adj[i][j]) continue;
          const pj = this.toPx(g.pos[j]);
          ctx.beginPath();
          ctx.moveTo(pi.x, pi.y);
          ctx.lineTo(pj.x, pj.y);
          ctx.stroke();
        }
      }

      for (let i = 0; i < g.n; i++) {
        const p = this.toPx(g.pos[i]);
        const c = g.colors[i];
        const fill = COLORS[c].css;
        const isHover = i === this.hover;
        const isSel = this.selected.has(i);
        const isMapped = this.mapped.has(i);

        ctx.beginPath();
        ctx.arc(p.x, p.y, this.r, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.globalAlpha = 0.92;
        ctx.fill();
        ctx.globalAlpha = 1;

        if (isMapped) {
          ctx.lineWidth = 3.2;
          ctx.strokeStyle = "rgba(113,167,255,.78)";
          ctx.beginPath();
          ctx.arc(p.x, p.y, this.r + 2.4, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (isSel) {
          ctx.lineWidth = 3.2;
          ctx.strokeStyle = "rgba(124,247,212,.86)";
          ctx.beginPath();
          ctx.arc(p.x, p.y, this.r + 5.6, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (isHover) {
          ctx.lineWidth = 2.4;
          ctx.strokeStyle = "rgba(255,207,90,.9)";
          ctx.beginPath();
          ctx.arc(p.x, p.y, this.r + 8.4, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.fillStyle = "rgba(11,16,32,.85)";
        ctx.font = `700 ${Math.max(10, this.r * 0.92)}px var(--mono)`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(i + 1), p.x, p.y + 0.5);
      }
    }
  }

  class Game {
    constructor() {
      this.nodesEl = $("#nodes");
      this.roundsEl = $("#rounds");
      this.nodesVal = $("#nodesVal");
      this.roundsVal = $("#roundsVal");
      this.autoDupEl = $("#autoDup");
      this.newGameBtn = $("#newGame");
      this.undoBtn = $("#undo");
      this.turnEl = $("#turn");
      this.leftEl = $("#left");
      this.promptEl = $("#prompt");
      this.pairsEl = $("#pairs");
      this.resultEl = $("#result");
      this.metaA = $("#metaA");
      this.metaB = $("#metaB");

      this.viewA = new GraphView($("#canvasA"), this.metaA);
      this.viewB = new GraphView($("#canvasB"), this.metaB);

      this._resize = () => {
        this.viewA.resize();
        this.viewB.resize();
        this.viewA.draw(true);
        this.viewB.draw(true);
      };
      window.addEventListener("resize", this._resize);

      this._bindUI();
      this.reset();
    }

    _bindUI() {
      const syncSliders = () => {
        const n = Number(this.nodesEl.value);
        this.nodesVal.textContent = String(n);
        const maxRounds = Math.min(10, n);
        this.roundsEl.max = String(maxRounds);
        if (Number(this.roundsEl.value) > maxRounds) this.roundsEl.value = String(maxRounds);
        this.roundsVal.textContent = String(this.roundsEl.value);
      };

      this.nodesEl.addEventListener("input", () => {
        syncSliders();
      });
      this.roundsEl.addEventListener("input", () => {
        this.roundsVal.textContent = String(this.roundsEl.value);
      });

      this.newGameBtn.addEventListener("click", () => this.reset());
      this.undoBtn.addEventListener("click", () => this.undo());

      const onPick = (side, idx) => this.pick(side, idx);
      this.viewA.canvas.addEventListener("pointerdown", (e) => {
        const i = this.viewA.hitTest(e);
        if (i !== -1) onPick("A", i);
      });
      this.viewB.canvas.addEventListener("pointerdown", (e) => {
        const i = this.viewB.hitTest(e);
        if (i !== -1) onPick("B", i);
      });

      syncSliders();
    }

    reset() {
      const n = Number(this.nodesEl.value);
      const rounds = Math.min(Number(this.roundsEl.value), n);
      this.roundsEl.value = String(rounds);
      this.roundsVal.textContent = String(rounds);

      const edgeP = clamp(0.16 + (22 - n) * 0.005, 0.10, 0.20);
      this.A = makeGraph(n, edgeP);
      this.B = makeGraph(n, edgeP);

      this.viewA.setGraph(this.A);
      this.viewB.setGraph(this.B);

      this.rounds = rounds;
      this.step = 0; // completed rounds
      this.phase = "spoiler"; // spoiler -> dup -> spoiler
      this.pending = null; // { side, idx }
      this.mapA = new Int16Array(n).fill(-1);
      this.mapB = new Int16Array(n).fill(-1);
      this.pairs = []; // { a, b }
      this.history = []; // snapshots for undo
      this.over = false;

      this.result("");
      this.prompt("Pick a node in either structure.");
      this._updateMeta();
      this._syncViews();
      this._renderPairs();
      this._renderStats();
      this.undoBtn.disabled = true;
    }

    _updateMeta() {
      const fmt = (g) => {
        const dens = (g.edges / Math.max(1, (g.n * (g.n - 1)) / 2)) * 100;
        const counts = [0, 0, 0];
        for (const c of g.colors) counts[c]++;
        return `Edges ${g.edges}, density ${dens.toFixed(1)}%, colors ${counts.join("/")}`;
      };
      this.metaA.textContent = fmt(this.A);
      this.metaB.textContent = fmt(this.B);
    }

    _renderStats() {
      this.turnEl.textContent = String(this.step + 1);
      this.leftEl.textContent = String(this.rounds - this.step);
    }

    _renderPairs() {
      this.pairsEl.innerHTML = "";
      for (let k = 0; k < this.pairs.length; k++) {
        const { a, b } = this.pairs[k];
        const li = document.createElement("li");
        li.className = "pairLine";
        const left = document.createElement("span");
        left.textContent = `A${a + 1}  ↔  B${b + 1}`;
        const badge = document.createElement("span");
        badge.className = "badge good";
        badge.textContent = "ok";
        li.appendChild(left);
        li.appendChild(badge);
        this.pairsEl.appendChild(li);
      }
    }

    prompt(msg) {
      this.promptEl.textContent = msg;
    }

    result(msg, cls = "") {
      this.resultEl.className = cls;
      this.resultEl.textContent = msg;
    }

    _syncViews() {
      const selA = [];
      const selB = [];
      if (this.pending) {
        if (this.pending.side === "A") selA.push(this.pending.idx);
        if (this.pending.side === "B") selB.push(this.pending.idx);
      }
      this.viewA.setSelected(selA);
      this.viewB.setSelected(selB);
      this.viewA.mapped.clear();
      this.viewB.mapped.clear();
      for (let i = 0; i < this.mapA.length; i++) {
        const j = this.mapA[i];
        if (j !== -1) {
          this.viewA.setMapped(i, j);
          this.viewB.setMapped(j, i);
        }
      }
      this.viewA.draw(true);
      this.viewB.draw(true);
    }

    _isUsed(side, idx) {
      return side === "A" ? this.mapA[idx] !== -1 : this.mapB[idx] !== -1;
    }

    _otherSide(side) {
      return side === "A" ? "B" : "A";
    }

    _graph(side) {
      return side === "A" ? this.A : this.B;
    }

    pick(side, idx) {
      if (this.over) return;
      if (this.step >= this.rounds) return;

      if (this.phase === "spoiler") {
        if (this._isUsed(side, idx)) {
          this.prompt("Pick an unused node.");
          return;
        }
        this.pending = { side, idx };
        this.phase = "dup";
        this._syncViews();

        const other = this._otherSide(side);
        if (this.autoDupEl.checked) {
          const choice = this._autoDuplicate(this.pending);
          if (choice === -1) {
            this._lose("Duplicator has no legal answer.");
            return;
          }
          this._commitPair(this.pending.side, this.pending.idx, choice);
        } else {
          this.prompt(`Now pick a node in Structure ${other}. Match color and edges.`);
        }
        return;
      }

      if (this.phase === "dup") {
        if (!this.pending) return;
        const needSide = this._otherSide(this.pending.side);
        if (side !== needSide) {
          this.prompt(`Pick in Structure ${needSide}.`);
          return;
        }
        if (this._isUsed(side, idx)) {
          this.prompt("Pick an unused node.");
          return;
        }
        this._commitPair(this.pending.side, this.pending.idx, idx);
      }
    }

    _autoDuplicate(pending) {
      const fromSide = pending.side;
      const toSide = this._otherSide(fromSide);
      const fromG = this._graph(fromSide);
      const toG = this._graph(toSide);
      const i = pending.idx;
      const wantColor = fromG.colors[i];
      const candidates = [];
      for (let j = 0; j < toG.n; j++) {
        const used = toSide === "A" ? this.mapA[j] !== -1 : this.mapB[j] !== -1;
        if (used) continue;
        if (toG.colors[j] !== wantColor) continue;
        if (this._consistentPair(fromSide, i, j)) candidates.push(j);
      }
      if (candidates.length === 0) return -1;

      // A tiny bias toward "harder" nodes: higher degree.
      let best = candidates[0];
      let bestDeg = -1;
      for (const j of candidates) {
        let deg = 0;
        for (let k = 0; k < toG.n; k++) deg += toG.adj[j][k];
        if (deg > bestDeg) {
          bestDeg = deg;
          best = j;
        }
      }
      return best;
    }

    _consistentPair(fromSide, fromIdx, toIdx) {
      const otherSide = this._otherSide(fromSide);
      const fromG = this._graph(fromSide);
      const toG = this._graph(otherSide);

      if (fromG.colors[fromIdx] !== toG.colors[toIdx]) return false;

      // Check adjacency pattern against existing mapping.
      for (let a = 0; a < this.mapA.length; a++) {
        const b = this.mapA[a];
        if (b === -1) continue;
        if (fromSide === "A") {
          const left = fromG.adj[fromIdx][a];
          const right = toG.adj[toIdx][b];
          if (left !== right) return false;
        } else {
          // fromSide is B; interpret indices accordingly
          const left = fromG.adj[fromIdx][b];
          const right = toG.adj[toIdx][a];
          if (left !== right) return false;
        }
      }
      return true;
    }

    _commitPair(fromSide, fromIdx, toIdx) {
      const toSide = this._otherSide(fromSide);
      if (!this._consistentPair(fromSide, fromIdx, toIdx)) {
        this._lose("That answer breaks the matching.");
        return;
      }

      // Save snapshot for undo
      this.history.push({
        step: this.step,
        phase: this.phase,
        pending: this.pending ? { ...this.pending } : null,
        mapA: Int16Array.from(this.mapA),
        mapB: Int16Array.from(this.mapB),
        pairs: this.pairs.map((p) => ({ ...p })),
        over: this.over,
        resultText: this.resultEl.textContent,
        resultClass: this.resultEl.className,
        promptText: this.promptEl.textContent,
      });

      // Record mapping in A and B order
      let a, b;
      if (fromSide === "A") {
        a = fromIdx;
        b = toIdx;
      } else {
        a = toIdx;
        b = fromIdx;
      }

      this.mapA[a] = b;
      this.mapB[b] = a;
      this.pairs.push({ a, b });

      this.step++;
      this.pending = null;
      this.phase = "spoiler";

      this._renderPairs();
      this._renderStats();
      this._syncViews();
      this.undoBtn.disabled = this.history.length === 0;

      if (this.step >= this.rounds) {
        this.over = true;
        this.prompt("Done. Duplicator survived all rounds.");
        this.result("Duplicator wins.", "ok");
      } else {
        this.prompt("Pick a node in either structure.");
        this.result("", "");
      }
    }

    _lose(msg) {
      this.over = true;
      this.prompt("Game over.");
      this.result(msg, "no");
      this.pending = null;
      this.phase = "spoiler";
      this._syncViews();
      this.undoBtn.disabled = this.history.length === 0;
    }

    undo() {
      if (this.history.length === 0) return;
      const snap = this.history.pop();
      this.step = snap.step;
      this.phase = snap.phase;
      this.pending = snap.pending;
      this.mapA = snap.mapA;
      this.mapB = snap.mapB;
      this.pairs = snap.pairs;
      this.over = snap.over;
      this.promptEl.textContent = snap.promptText;
      this.resultEl.textContent = snap.resultText;
      this.resultEl.className = snap.resultClass;
      this._renderPairs();
      this._renderStats();
      this._syncViews();
      this.undoBtn.disabled = this.history.length === 0;
    }
  }

  function boot() {
    const cA = $("#canvasA");
    const cB = $("#canvasB");
    if (!cA || !cB || !cA.getContext || !cB.getContext) {
      const p = document.createElement("p");
      p.textContent = "Canvas is not available in this browser.";
      document.body.appendChild(p);
      return;
    }
    new Game();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
