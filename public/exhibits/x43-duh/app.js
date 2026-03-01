(() => {
  "use strict";

  const STORAGE_KEY = "x43-duh:structures:v1";
  const MAX_NODES_RECOMMENDED = 10;

  const COLORS = {
    0: { name: "None", fill: "rgba(255,255,255,0.12)", stroke: "rgba(255,255,255,0.55)" },
    1: { name: "Amber", fill: "rgba(255,193,92,0.22)", stroke: "rgba(255,193,92,0.9)" },
    2: { name: "Cyan", fill: "rgba(105,210,255,0.18)", stroke: "rgba(105,210,255,0.95)" },
    3: { name: "Violet", fill: "rgba(185,123,255,0.18)", stroke: "rgba(185,123,255,0.92)" },
  };

  const $ = (sel) => document.querySelector(sel);
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  function nowMs() {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
  }

  function stableSortBy(arr, keyFn) {
    return arr
      .map((v, i) => ({ v, i, k: keyFn(v) }))
      .sort((a, b) => {
        if (a.k < b.k) return -1;
        if (a.k > b.k) return 1;
        return a.i - b.i;
      })
      .map((o) => o.v);
  }

  function edgeKey(aId, bId) {
    const x = Math.min(aId, bId);
    const y = Math.max(aId, bId);
    return `${x}|${y}`;
  }

  function parseEdgeKey(key) {
    const [a, b] = key.split("|").map((s) => Number(s));
    return [a, b];
  }

  function pickRandomInt(min, max) {
    return Math.floor(min + Math.random() * (max - min + 1));
  }

  function debounce(fn, ms) {
    let t = null;
    return (...args) => {
      if (t) clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  }

  class Sketch {
    constructor(which, canvas, metaEl, colorSelect) {
      this.which = which;
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.metaEl = metaEl;
      this.colorSelect = colorSelect;

      this.nodes = [];
      this.edges = new Set();
      this.nextId = 1;

      this.tool = "node";
      this.paintColor = 1;
      this.edgeFirst = null;

      this._drag = { id: null, dx: 0, dy: 0, moved: false, downAt: 0 };
      this._resize = { w: 0, h: 0, dpr: 1 };

      this._init();
    }

    _init() {
      this.canvas.addEventListener("pointerdown", (e) => this._onPointerDown(e));
      window.addEventListener("pointermove", (e) => this._onPointerMove(e));
      window.addEventListener("pointerup", (e) => this._onPointerUp(e));
      this.colorSelect.addEventListener("change", () => {
        this.paintColor = Number(this.colorSelect.value);
      });

      this.paintColor = Number(this.colorSelect.value);

      const ro = new ResizeObserver(() => this._resizeCanvas());
      ro.observe(this.canvas);
      this._resizeCanvas();
    }

    setTool(toolName) {
      this.tool = toolName;
      this.edgeFirst = null;
      this.draw();
    }

    clear() {
      this.nodes = [];
      this.edges = new Set();
      this.nextId = 1;
      this.edgeFirst = null;
      this.draw();
    }

    serialize() {
      return {
        nextId: this.nextId,
        nodes: this.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y, c: n.c })),
        edges: Array.from(this.edges),
      };
    }

    deserialize(obj) {
      if (!obj || typeof obj !== "object") return;
      const nodes = Array.isArray(obj.nodes) ? obj.nodes : [];
      const edges = Array.isArray(obj.edges) ? obj.edges : [];
      this.nextId = typeof obj.nextId === "number" ? obj.nextId : 1;
      this.nodes = nodes
        .map((n) => ({
          id: Number(n.id),
          x: clamp01(Number(n.x)),
          y: clamp01(Number(n.y)),
          c: Number(n.c) in COLORS ? Number(n.c) : 0,
        }))
        .filter((n) => Number.isFinite(n.id) && Number.isFinite(n.x) && Number.isFinite(n.y));
      this.edges = new Set(
        edges
          .map((k) => String(k))
          .filter((k) => /^\d+\|\d+$/.test(k))
          .filter((k) => {
            const [a, b] = parseEdgeKey(k);
            return a !== b && this._hasNodeId(a) && this._hasNodeId(b);
          })
      );
      this._recomputeNextId();
      this.edgeFirst = null;
      this.draw();
    }

    _recomputeNextId() {
      let maxId = 0;
      for (const n of this.nodes) maxId = Math.max(maxId, n.id);
      this.nextId = Math.max(this.nextId, maxId + 1);
    }

    _hasNodeId(id) {
      return this.nodes.some((n) => n.id === id);
    }

    _resizeCanvas() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
      const w = Math.max(2, Math.floor(rect.width * dpr));
      const h = Math.max(2, Math.floor(rect.height * dpr));
      if (w === this._resize.w && h === this._resize.h && dpr === this._resize.dpr) return;
      this._resize = { w, h, dpr };
      this.canvas.width = w;
      this.canvas.height = h;
      this.draw();
    }

    _pxFromNorm(nx, ny) {
      return { x: nx * this._resize.w, y: ny * this._resize.h };
    }

    _normFromPx(px, py) {
      return { x: clamp01(px / this._resize.w), y: clamp01(py / this._resize.h) };
    }

    _eventToPx(e) {
      const rect = this.canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) * this._resize.dpr;
      const y = (e.clientY - rect.top) * this._resize.dpr;
      return { x, y };
    }

    _hitTestNode(px, py) {
      const r = this._nodeRadiusPx();
      let best = null;
      let bestD2 = r * r;
      for (const n of this.nodes) {
        const p = this._pxFromNorm(n.x, n.y);
        const dx = p.x - px;
        const dy = p.y - py;
        const d2 = dx * dx + dy * dy;
        if (d2 <= bestD2) {
          bestD2 = d2;
          best = n;
        }
      }
      return best;
    }

    _nodeRadiusPx() {
      const base = Math.min(this._resize.w, this._resize.h);
      return Math.max(13 * this._resize.dpr, Math.min(22 * this._resize.dpr, base * 0.04));
    }

    _onPointerDown(e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (!this.canvas.contains(e.target)) return;
      this.canvas.setPointerCapture?.(e.pointerId);

      const { x, y } = this._eventToPx(e);
      const hit = this._hitTestNode(x, y);
      this._drag = { id: hit ? hit.id : null, dx: 0, dy: 0, moved: false, downAt: nowMs() };
      if (hit) {
        const p = this._pxFromNorm(hit.x, hit.y);
        this._drag.dx = p.x - x;
        this._drag.dy = p.y - y;
      }
    }

    _onPointerMove(e) {
      if (!this._drag.id) return;
      if (!this.canvas.hasPointerCapture?.(e.pointerId) && e.pointerType !== "mouse") return;
      const { x, y } = this._eventToPx(e);
      const n = this.nodes.find((nn) => nn.id === this._drag.id);
      if (!n) return;
      const np = this._normFromPx(x + this._drag.dx, y + this._drag.dy);
      const moved =
        Math.abs(np.x - n.x) * this._resize.w + Math.abs(np.y - n.y) * this._resize.h >
        1.2 * this._resize.dpr;
      if (moved) this._drag.moved = true;
      n.x = np.x;
      n.y = np.y;
      this.draw();
      queueMicrotask(() => this.onChange?.());
    }

    _onPointerUp(e) {
      if (!this.canvas.contains(e.target)) return;
      const { x, y } = this._eventToPx(e);
      const hit = this._hitTestNode(x, y);
      const dragId = this._drag.id;
      const moved = this._drag.moved;
      const downAt = this._drag.downAt;
      this._drag = { id: null, dx: 0, dy: 0, moved: false, downAt: 0 };

      const quickClick = nowMs() - downAt < 350;
      if (!moved && quickClick) {
        this._applyToolAction(x, y, hit, dragId);
      }
    }

    _applyToolAction(px, py, hit, dragId) {
      if (this.tool === "node") {
        if (hit) return;
        const n = this._normFromPx(px, py);
        this._addNode(n.x, n.y);
        this.edgeFirst = null;
        this.draw();
        this.onChange?.();
        return;
      }

      if (!hit) {
        if (this.tool === "edge") {
          this.edgeFirst = null;
          this.draw();
        }
        return;
      }

      const id = hit.id;

      if (this.tool === "paint") {
        hit.c = this.paintColor;
        this.draw();
        this.onChange?.();
        return;
      }

      if (this.tool === "erase") {
        this._removeNode(id);
        this.edgeFirst = null;
        this.draw();
        this.onChange?.();
        return;
      }

      if (this.tool === "edge") {
        if (this.edgeFirst == null) {
          this.edgeFirst = id;
          this.draw();
          return;
        }
        if (this.edgeFirst === id) {
          this.edgeFirst = null;
          this.draw();
          return;
        }
        this._toggleEdge(this.edgeFirst, id);
        this.edgeFirst = null;
        this.draw();
        this.onChange?.();
      }
    }

    _addNode(nx, ny) {
      if (this.nodes.length >= 24) return;
      const id = this.nextId++;
      this.nodes.push({ id, x: clamp01(nx), y: clamp01(ny), c: 0 });
    }

    _removeNode(id) {
      this.nodes = this.nodes.filter((n) => n.id !== id);
      const nextEdges = new Set();
      for (const k of this.edges) {
        const [a, b] = parseEdgeKey(k);
        if (a !== id && b !== id) nextEdges.add(k);
      }
      this.edges = nextEdges;
    }

    _toggleEdge(aId, bId) {
      if (aId === bId) return;
      const k = edgeKey(aId, bId);
      if (this.edges.has(k)) this.edges.delete(k);
      else this.edges.add(k);
    }

    stats() {
      return {
        n: this.nodes.length,
        m: this.edges.size,
        colors: this.nodes.reduce((acc, n) => {
          acc[n.c] = (acc[n.c] || 0) + 1;
          return acc;
        }, {}),
      };
    }

    draw() {
      const ctx = this.ctx;
      if (!ctx) return;
      const { w, h, dpr } = this._resize;
      ctx.clearRect(0, 0, w, h);
      ctx.save();

      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "rgba(255,255,255,0.05)");
      grad.addColorStop(1, "rgba(255,255,255,0.02)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const r = this._nodeRadiusPx();
      ctx.lineWidth = Math.max(1.2 * dpr, 1.8 * dpr);
      ctx.strokeStyle = "rgba(255,255,255,0.25)";
      ctx.fillStyle = "rgba(255,255,255,0.08)";

      for (const ek of this.edges) {
        const [aId, bId] = parseEdgeKey(ek);
        const a = this.nodes.find((n) => n.id === aId);
        const b = this.nodes.find((n) => n.id === bId);
        if (!a || !b) continue;
        const ap = this._pxFromNorm(a.x, a.y);
        const bp = this._pxFromNorm(b.x, b.y);
        ctx.beginPath();
        ctx.moveTo(ap.x, ap.y);
        ctx.lineTo(bp.x, bp.y);
        ctx.stroke();
      }

      if (this.edgeFirst != null) {
        const n = this.nodes.find((nn) => nn.id === this.edgeFirst);
        if (n) {
          const p = this._pxFromNorm(n.x, n.y);
          ctx.beginPath();
          ctx.arc(p.x, p.y, r + 6 * dpr, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(105,210,255,0.65)";
          ctx.lineWidth = Math.max(1.8 * dpr, 2.4 * dpr);
          ctx.stroke();
        }
      }

      const idsSorted = stableSortBy(this.nodes.slice(), (n) => n.id).map((n) => n.id);
      const idToLabel = new Map(idsSorted.map((id, i) => [id, i + 1]));

      for (const n of this.nodes) {
        const p = this._pxFromNorm(n.x, n.y);
        const c = COLORS[n.c] || COLORS[0];
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = c.fill;
        ctx.fill();
        ctx.strokeStyle = c.stroke;
        ctx.lineWidth = Math.max(1.6 * dpr, 2.2 * dpr);
        ctx.stroke();

        ctx.fillStyle = "rgba(255,255,255,0.86)";
        ctx.font = `${Math.max(11 * dpr, r * 0.85)}px ${getComputedStyle(document.body).fontFamily}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(idToLabel.get(n.id) || "?"), p.x, p.y + 0.5 * dpr);
      }

      ctx.restore();

      const st = this.stats();
      const extra =
        st.n > MAX_NODES_RECOMMENDED
          ? `, consider fewer nodes for speed`
          : "";
      this.metaEl.textContent = `${st.n} nodes, ${st.m} edges${extra}`;
    }
  }

  function toStructure(sketch) {
    const nodes = stableSortBy(sketch.nodes.slice(), (n) => n.id);
    const n = nodes.length;
    const idToIdx = new Map(nodes.map((nd, i) => [nd.id, i]));
    const colors = new Int8Array(n);
    for (let i = 0; i < n; i++) colors[i] = nodes[i].c;
    const adj = new Uint8Array(n * n);
    for (const k of sketch.edges) {
      const [aId, bId] = parseEdgeKey(k);
      const ai = idToIdx.get(aId);
      const bi = idToIdx.get(bId);
      if (ai == null || bi == null || ai === bi) continue;
      adj[ai * n + bi] = 1;
      adj[bi * n + ai] = 1;
    }
    const deg = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      let d = 0;
      for (let j = 0; j < n; j++) d += adj[i * n + j];
      deg[i] = d;
    }
    return { n, colors, adj, deg };
  }

  function adjAt(S, i, j) {
    if (i < 0 || j < 0 || i >= S.n || j >= S.n) return 0;
    return S.adj[i * S.n + j];
  }

  function findIsomorphism(A, B) {
    if (A.n !== B.n) return null;
    const n = A.n;
    if (n === 0) return [];

    const order = Array.from({ length: n }, (_, i) => i);
    order.sort((i, j) => {
      const ki = (A.deg[i] << 4) + A.colors[i];
      const kj = (A.deg[j] << 4) + A.colors[j];
      return kj - ki;
    });

    const usedB = new Uint8Array(n);
    const mapAtoB = new Int16Array(n);
    for (let i = 0; i < n; i++) mapAtoB[i] = -1;

    const candidatesForA = order.map((ai) => {
      const cands = [];
      for (let bi = 0; bi < n; bi++) {
        if (A.colors[ai] !== B.colors[bi]) continue;
        if (A.deg[ai] !== B.deg[bi]) continue;
        cands.push(bi);
      }
      return cands;
    });

    function consistent(ai, bi) {
      for (let a2 = 0; a2 < n; a2++) {
        const b2 = mapAtoB[a2];
        if (b2 < 0) continue;
        if (adjAt(A, ai, a2) !== adjAt(B, bi, b2)) return false;
      }
      return true;
    }

    function dfs(pos) {
      if (pos === n) return true;
      const ai = order[pos];
      const cands = candidatesForA[pos];
      for (let idx = 0; idx < cands.length; idx++) {
        const bi = cands[idx];
        if (usedB[bi]) continue;
        if (!consistent(ai, bi)) continue;
        usedB[bi] = 1;
        mapAtoB[ai] = bi;
        if (dfs(pos + 1)) return true;
        mapAtoB[ai] = -1;
        usedB[bi] = 0;
      }
      return false;
    }

    if (!dfs(0)) return null;
    return Array.from(mapAtoB);
  }

  function partialIsomorphism(A, B, picksA, picksB) {
    const r = picksA.length;
    for (let i = 0; i < r; i++) {
      const ai = picksA[i];
      const bi = picksB[i];
      if (ai < 0 || bi < 0 || ai >= A.n || bi >= B.n) return false;
      if (A.colors[ai] !== B.colors[bi]) return false;
    }
    for (let i = 0; i < r; i++) {
      for (let j = 0; j < r; j++) {
        const eqA = picksA[i] === picksA[j];
        const eqB = picksB[i] === picksB[j];
        if (eqA !== eqB) return false;
        if (adjAt(A, picksA[i], picksA[j]) !== adjAt(B, picksB[i], picksB[j])) return false;
      }
    }
    return true;
  }

  function duplicatorWinsK(A, B, k) {
    const memo = new Map();
    const emptyA = [];
    const emptyB = [];

    function keyOf(kLeft, pa, pb) {
      return `${kLeft}|${pa.join(",")}|${pb.join(",")}`;
    }

    function win(kLeft, pa, pb) {
      const key = keyOf(kLeft, pa, pb);
      const got = memo.get(key);
      if (got != null) return got;

      if (!partialIsomorphism(A, B, pa, pb)) {
        memo.set(key, false);
        return false;
      }
      if (kLeft === 0) {
        memo.set(key, true);
        return true;
      }

      for (let a = 0; a < A.n; a++) {
        let ok = false;
        for (let b = 0; b < B.n; b++) {
          const pa2 = pa.concat([a]);
          const pb2 = pb.concat([b]);
          if (win(kLeft - 1, pa2, pb2)) {
            ok = true;
            break;
          }
        }
        if (!ok) {
          memo.set(key, false);
          return false;
        }
      }

      for (let b = 0; b < B.n; b++) {
        let ok = false;
        for (let a = 0; a < A.n; a++) {
          const pa2 = pa.concat([a]);
          const pb2 = pb.concat([b]);
          if (win(kLeft - 1, pa2, pb2)) {
            ok = true;
            break;
          }
        }
        if (!ok) {
          memo.set(key, false);
          return false;
        }
      }

      memo.set(key, true);
      return true;
    }

    return win(k, emptyA, emptyB);
  }

  function formatMapping(mapAtoB) {
    if (!mapAtoB) return "-";
    if (mapAtoB.length === 0) return "empty";
    const pairs = [];
    for (let i = 0; i < mapAtoB.length; i++) {
      pairs.push(`${i + 1}->${mapAtoB[i] + 1}`);
    }
    return pairs.join(", ");
  }

  function randomStructure(sketch) {
    sketch.clear();
    const n = pickRandomInt(4, 8);
    const center = { x: 0.5, y: 0.5 };
    const radius = 0.34 + Math.random() * 0.08;
    const jitter = 0.045;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2 + Math.random() * 0.25;
      const x = clamp01(center.x + Math.cos(t) * radius + (Math.random() - 0.5) * jitter);
      const y = clamp01(center.y + Math.sin(t) * radius + (Math.random() - 0.5) * jitter);
      sketch._addNode(x, y);
    }
    for (const nd of sketch.nodes) {
      const roll = Math.random();
      if (roll < 0.5) nd.c = 0;
      else if (roll < 0.7) nd.c = 1;
      else if (roll < 0.85) nd.c = 2;
      else nd.c = 3;
    }
    const p = 0.22 + Math.random() * 0.18;
    const ids = sketch.nodes.map((n) => n.id);
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        if (Math.random() < p) sketch._toggleEdge(ids[i], ids[j]);
      }
    }
    sketch.draw();
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== "object") return null;
      return obj;
    } catch {
      return null;
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }

  function setStatus(el, ok, text) {
    el.textContent = text;
    el.style.color = ok == null ? "" : ok ? "var(--text)" : "var(--danger)";
  }

  function main() {
    const canvasA = $("#canvasA");
    const canvasB = $("#canvasB");
    const metaA = $("#metaA");
    const metaB = $("#metaB");
    const colorA = $("#colorA");
    const colorB = $("#colorB");

    const kDepth = $("#kDepth");
    const kDepthOut = $("#kDepthOut");
    const isoStatus = $("#isoStatus");
    const kStatus = $("#kStatus");
    const mapStatus = $("#mapStatus");

    const randomizeBtn = $("#randomizeBtn");
    const swapBtn = $("#swapBtn");
    const clearBtn = $("#clearBtn");

    const sketchA = new Sketch("A", canvasA, metaA, colorA);
    const sketchB = new Sketch("B", canvasB, metaB, colorB);

    const tools = Array.from(document.querySelectorAll(".tool"));
    function syncToolButtons(which, toolName) {
      for (const btn of tools) {
        if (btn.dataset.which !== which) continue;
        const pressed = btn.dataset.tool === toolName;
        btn.setAttribute("aria-pressed", pressed ? "true" : "false");
      }
    }

    function setTool(which, toolName) {
      if (which === "A") sketchA.setTool(toolName);
      else sketchB.setTool(toolName);
      syncToolButtons(which, toolName);
    }

    for (const btn of tools) {
      btn.addEventListener("click", () => {
        setTool(btn.dataset.which, btn.dataset.tool);
      });
    }

    setTool("A", "node");
    setTool("B", "node");

    const recompute = () => {
      const k = Number(kDepth.value);
      kDepthOut.textContent = String(k);

      const A = toStructure(sketchA);
      const B = toStructure(sketchB);

      if (A.n > 0 && B.n > 0 && (A.n > 14 || B.n > 14)) {
        setStatus(isoStatus, null, "Skipped (too many nodes)");
        setStatus(kStatus, null, "Skipped (too many nodes)");
        mapStatus.textContent = "-";
        return;
      }

      const isoMap = findIsomorphism(A, B);
      if (isoMap) {
        setStatus(isoStatus, true, "Yes");
        mapStatus.textContent = formatMapping(isoMap);
      } else {
        setStatus(isoStatus, false, "No");
        mapStatus.textContent = "-";
      }

      let kOk = null;
      let kText = "Not checked";
      if (k <= 0) {
        kOk = true;
        kText = "Yes (0 rounds)";
      } else {
        const t0 = nowMs();
        const wins = duplicatorWinsK(A, B, Math.max(0, Math.min(8, k)));
        const dt = nowMs() - t0;
        kOk = wins;
        kText = wins ? "Yes" : "No";
        if (dt > 80) kText += ` (${Math.round(dt)}ms)`;
      }
      setStatus(kStatus, kOk, kText);
    };

    const recomputeSoon = debounce(recompute, 50);
    sketchA.onChange = recomputeSoon;
    sketchB.onChange = recomputeSoon;

    const persistSoon = debounce(() => {
      saveState({ A: sketchA.serialize(), B: sketchB.serialize() });
    }, 120);
    sketchA.onChange = () => {
      recomputeSoon();
      persistSoon();
    };
    sketchB.onChange = () => {
      recomputeSoon();
      persistSoon();
    };

    kDepth.addEventListener("input", () => recomputeSoon());

    randomizeBtn.addEventListener("click", () => {
      randomStructure(sketchA);
      randomStructure(sketchB);
      persistSoon();
      recomputeSoon();
    });

    swapBtn.addEventListener("click", () => {
      const a = sketchA.serialize();
      const b = sketchB.serialize();
      sketchA.deserialize(b);
      sketchB.deserialize(a);
      persistSoon();
      recomputeSoon();
    });

    clearBtn.addEventListener("click", () => {
      sketchA.clear();
      sketchB.clear();
      persistSoon();
      recomputeSoon();
    });

    const loaded = loadState();
    if (loaded && loaded.A && loaded.B) {
      sketchA.deserialize(loaded.A);
      sketchB.deserialize(loaded.B);
    } else {
      randomStructure(sketchA);
      randomStructure(sketchB);
    }
    recomputeSoon();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", main);
  } else {
    main();
  }
})();

