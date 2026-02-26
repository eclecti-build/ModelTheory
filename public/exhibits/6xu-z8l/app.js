(() => {
  "use strict";

  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

  const el = {
    status: $("status"),
    n: /** @type {HTMLInputElement} */ ($("n")),
    nVal: $("nVal"),
    pA: /** @type {HTMLInputElement} */ ($("pA")),
    pAVal: $("pAVal"),
    pB: /** @type {HTMLInputElement} */ ($("pB")),
    pBVal: $("pBVal"),
    k: /** @type {HTMLInputElement} */ ($("k")),
    kVal: $("kVal"),
    btnNew: /** @type {HTMLButtonElement} */ ($("new")),
    btnReset: /** @type {HTMLButtonElement} */ ($("reset")),
    rounds: /** @type {HTMLOListElement} */ ($("rounds")),
    micro: $("micro"),
    hintA: $("hintA"),
    hintB: $("hintB"),
    autoDup: /** @type {HTMLInputElement} */ ($("autoDup")),
    sound: /** @type {HTMLInputElement} */ ($("sound")),
    canvasA: /** @type {HTMLCanvasElement} */ ($("canvasA")),
    canvasB: /** @type {HTMLCanvasElement} */ ($("canvasB")),
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function seedFromCrypto() {
    try {
      const buf = new Uint32Array(2);
      crypto.getRandomValues(buf);
      return (buf[0] ^ (buf[1] << 1)) >>> 0;
    } catch {
      return (Math.random() * 2 ** 32) >>> 0;
    }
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
    const adj = new Uint8Array(n * n);
    const deg = new Uint16Array(n);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (rand() < p) {
          adj[i * n + j] = 1;
          adj[j * n + i] = 1;
          deg[i]++;
          deg[j]++;
        }
      }
    }
    return { n, adj, deg };
  }

  function hasEdge(g, i, j) {
    if (i === j) return 0;
    return g.adj[i * g.n + j] ? 1 : 0;
  }

  function degreeSummary(g) {
    let min = Infinity, max = -Infinity, sum = 0;
    for (let i = 0; i < g.n; i++) {
      const d = g.deg[i];
      min = Math.min(min, d);
      max = Math.max(max, d);
      sum += d;
    }
    const avg = sum / g.n;
    return { min, max, avg };
  }

  class AudioCue {
    constructor() {
      /** @type {AudioContext | null} */
      this.ctx = null;
      this.ok = true;
    }
    ensure() {
      if (!el.sound.checked) return null;
      if (!this.ok) return null;
      if (this.ctx) return this.ctx;
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        return this.ctx;
      } catch {
        this.ok = false;
        return null;
      }
    }
    ping(kind) {
      const ctx = this.ensure();
      if (!ctx) return;
      const t0 = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();

      const base = kind === "good" ? 560 : kind === "bad" ? 140 : 260;
      const t = kind === "pick" ? 0.05 : 0.12;

      o.type = kind === "pick" ? "triangle" : "sine";
      o.frequency.setValueAtTime(base, t0);
      o.frequency.exponentialRampToValueAtTime(base * (kind === "bad" ? 0.6 : 1.4), t0 + t);

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + t);

      o.connect(g);
      g.connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + t + 0.02);
    }
  }

  class GraphView {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {"A" | "B"} side
     */
    constructor(canvas, side) {
      this.canvas = canvas;
      /** @type {CanvasRenderingContext2D} */
      this.ctx = canvas.getContext("2d", { alpha: false });
      this.side = side;
      /** @type {{n:number, adj:Uint8Array, deg:Uint16Array} | null} */
      this.g = null;

      this.dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      this.w = 1;
      this.h = 1;

      /** @type {Float32Array} */
      this.x = new Float32Array(0);
      /** @type {Float32Array} */
      this.y = new Float32Array(0);
      /** @type {Float32Array} */
      this.vx = new Float32Array(0);
      /** @type {Float32Array} */
      this.vy = new Float32Array(0);

      /** @type {number | null} */
      this.hover = null;

      this.resize();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      this.w = w;
      this.h = h;
      this.dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      this.canvas.width = Math.floor(w * this.dpr);
      this.canvas.height = Math.floor(h * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    /**
     * @param {{n:number, adj:Uint8Array, deg:Uint16Array}} g
     * @param {() => number} rand
     */
    setGraph(g, rand) {
      this.g = g;
      this.x = new Float32Array(g.n);
      this.y = new Float32Array(g.n);
      this.vx = new Float32Array(g.n);
      this.vy = new Float32Array(g.n);

      const cx = this.w / 2;
      const cy = this.h / 2;
      const r = Math.min(this.w, this.h) * 0.34;
      for (let i = 0; i < g.n; i++) {
        const a = (i / g.n) * Math.PI * 2 + (rand() - 0.5) * 0.2;
        this.x[i] = cx + Math.cos(a) * r + (rand() - 0.5) * 8;
        this.y[i] = cy + Math.sin(a) * r + (rand() - 0.5) * 8;
      }
    }

    /**
     * @param {number} dt
     */
    step(dt) {
      if (!this.g) return;
      const n = this.g.n;
      const cx = this.w / 2;
      const cy = this.h / 2;
      const repel = 6000;
      const spring = 0.018;
      const rest = Math.min(this.w, this.h) * 0.22;
      const damp = 0.86;

      for (let i = 0; i < n; i++) {
        let fx = 0, fy = 0;
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const dx = this.x[i] - this.x[j];
          const dy = this.y[i] - this.y[j];
          const d2 = dx * dx + dy * dy + 0.01;
          const inv = 1 / Math.sqrt(d2);
          const f = repel / d2;
          fx += dx * inv * f;
          fy += dy * inv * f;
        }
        const ax = (cx - this.x[i]) * 0.02;
        const ay = (cy - this.y[i]) * 0.02;
        fx += ax;
        fy += ay;
        this.vx[i] = (this.vx[i] + fx * dt) * damp;
        this.vy[i] = (this.vy[i] + fy * dt) * damp;
      }

      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (!this.g.adj[i * n + j]) continue;
          const dx = this.x[j] - this.x[i];
          const dy = this.y[j] - this.y[i];
          const d = Math.sqrt(dx * dx + dy * dy) + 0.001;
          const pull = (d - rest) * spring;
          const ux = dx / d;
          const uy = dy / d;
          this.vx[i] += ux * pull;
          this.vy[i] += uy * pull;
          this.vx[j] -= ux * pull;
          this.vy[j] -= uy * pull;
        }
      }

      for (let i = 0; i < n; i++) {
        this.x[i] += this.vx[i] * dt;
        this.y[i] += this.vy[i] * dt;
        this.x[i] = clamp(this.x[i], 20, this.w - 20);
        this.y[i] = clamp(this.y[i], 24, this.h - 20);
      }
    }

    /**
     * @param {{
     *   picks: number[],
     *   pending: number | null,
     *   mappedRoundOfNode: Int16Array,
     *   alive: boolean
     * }} overlays
     */
    draw(overlays) {
      const ctx = this.ctx;
      const g = this.g;
      if (!g) return;

      ctx.clearRect(0, 0, this.w, this.h);
      ctx.fillStyle = "#070718";
      ctx.fillRect(0, 0, this.w, this.h);

      const n = g.n;
      const edgeAlpha = overlays.alive ? 0.22 : 0.12;
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(180,180,255,${edgeAlpha})`;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (!g.adj[i * n + j]) continue;
          ctx.moveTo(this.x[i], this.y[i]);
          ctx.lineTo(this.x[j], this.y[j]);
        }
      }
      ctx.stroke();

      for (let i = 0; i < n; i++) {
        const r = 9 + Math.min(6, g.deg[i] * 0.35);
        const pending = overlays.pending === i;
        const chosenRound = overlays.mappedRoundOfNode[i];
        const hover = this.hover === i;

        let fill = "rgba(14,14,32,0.92)";
        let stroke = "rgba(124,240,255,0.25)";
        if (!overlays.alive) stroke = "rgba(170,170,200,0.18)";
        if (chosenRound >= 0) {
          const t = (chosenRound % 10) / 10;
          const c1 = [124, 240, 255];
          const c2 = [185, 255, 138];
          const rr = Math.round(c1[0] * (1 - t) + c2[0] * t);
          const gg = Math.round(c1[1] * (1 - t) + c2[1] * t);
          const bb = Math.round(c1[2] * (1 - t) + c2[2] * t);
          fill = `rgba(${rr},${gg},${bb},0.22)`;
          stroke = `rgba(${rr},${gg},${bb},0.65)`;
        }
        if (pending) {
          fill = "rgba(255,204,102,0.18)";
          stroke = "rgba(255,204,102,0.95)";
        }
        if (hover) {
          stroke = "rgba(255,255,255,0.9)";
        }

        ctx.beginPath();
        ctx.arc(this.x[i], this.y[i], r, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = pending ? 2.2 : chosenRound >= 0 ? 1.8 : 1.2;
        ctx.strokeStyle = stroke;
        ctx.stroke();

        ctx.fillStyle = overlays.alive ? "rgba(236,236,245,0.92)" : "rgba(180,180,205,0.7)";
        ctx.font = `11px ${getComputedStyle(document.documentElement).getPropertyValue("--mono") || "monospace"}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(i), this.x[i], this.y[i]);
      }
    }

    /**
     * @param {number} px
     * @param {number} py
     */
    pick(px, py) {
      const g = this.g;
      if (!g) return null;
      const n = g.n;
      let best = -1;
      let bd2 = Infinity;
      for (let i = 0; i < n; i++) {
        const dx = px - this.x[i];
        const dy = py - this.y[i];
        const d2 = dx * dx + dy * dy;
        if (d2 < bd2) {
          bd2 = d2;
          best = i;
        }
      }
      const r = 16 * 16;
      if (bd2 <= r) return best;
      return null;
    }

    attachHover() {
      const onMove = (ev) => {
        const rect = this.canvas.getBoundingClientRect();
        const x = ev.clientX - rect.left;
        const y = ev.clientY - rect.top;
        this.hover = this.pick(x, y);
      };
      const onLeave = () => {
        this.hover = null;
      };
      this.canvas.addEventListener("pointermove", onMove);
      this.canvas.addEventListener("pointerleave", onLeave);
    }

    attachClick(handler) {
      this.canvas.addEventListener("pointerdown", (ev) => {
        const rect = this.canvas.getBoundingClientRect();
        const x = ev.clientX - rect.left;
        const y = ev.clientY - rect.top;
        const node = this.pick(x, y);
        if (node == null) return;
        handler(node);
      });
    }
  }

  function validatePairs(gA, gB, pairs) {
    for (let i = 0; i < pairs.length; i++) {
      for (let j = 0; j < pairs.length; j++) {
        const ai = pairs[i].a;
        const aj = pairs[j].a;
        const bi = pairs[i].b;
        const bj = pairs[j].b;
        const eqA = ai === aj;
        const eqB = bi === bj;
        if (eqA !== eqB) return { ok: false, reason: "Equality pattern broke." };
        if (hasEdge(gA, ai, aj) !== hasEdge(gB, bi, bj)) {
          return { ok: false, reason: "Adjacency pattern broke." };
        }
      }
    }
    return { ok: true, reason: "" };
  }

  function suggestResponse(gA, gB, pairs, pendingSide, pendingNode) {
    const otherN = pendingSide === "A" ? gB.n : gA.n;

    let best = 0;
    let bestScore = Infinity;
    for (let y = 0; y < otherN; y++) {
      let score = 0;
      for (let i = 0; i < pairs.length; i++) {
        const a = pairs[i].a;
        const b = pairs[i].b;
        const sameSideNode = pendingSide === "A" ? a : b;
        const otherSideNode = pendingSide === "A" ? b : a;

        const eqSame = sameSideNode === pendingNode;
        const eqOther = otherSideNode === y;
        if (eqSame !== eqOther) score += 5;

        const eSame = pendingSide === "A" ? hasEdge(gA, pendingNode, a) : hasEdge(gB, pendingNode, b);
        const eOther = pendingSide === "A" ? hasEdge(gB, y, b) : hasEdge(gA, y, a);
        if (eSame !== eOther) score += 1;
      }
      if (score < bestScore) {
        bestScore = score;
        best = y;
      }
    }
    return best;
  }

  const audio = new AudioCue();
  const viewA = new GraphView(el.canvasA, "A");
  const viewB = new GraphView(el.canvasB, "B");
  viewA.attachHover();
  viewB.attachHover();

  /** @type {{a:number, b:number}[]} */
  let pairs = [];
  /** @type {{side:"A"|"B", node:number} | null} */
  let pending = null;
  /** @type {boolean} */
  let alive = true;
  /** @type {number} */
  let kRounds = parseInt(el.k.value, 10);

  const rngSeed = seedFromCrypto();
  const randA = mulberry32((rngSeed ^ 0xa531f9a1) >>> 0);
  const randB = mulberry32((rngSeed ^ 0x19c2d2fd) >>> 0);
  let gA = makeGraph(parseInt(el.n.value, 10), parseInt(el.pA.value, 10) / 100, randA);
  let gB = makeGraph(parseInt(el.n.value, 10), parseInt(el.pB.value, 10) / 100, randB);
  viewA.setGraph(gA, randA);
  viewB.setGraph(gB, randB);

  function setStatus(html) {
    el.status.innerHTML = html;
  }

  function setMicro(text) {
    el.micro.textContent = text;
  }

  function updateSetupLabels() {
    const n = parseInt(el.n.value, 10);
    const pA = parseInt(el.pA.value, 10) / 100;
    const pB = parseInt(el.pB.value, 10) / 100;
    const k = parseInt(el.k.value, 10);
    el.nVal.textContent = String(n);
    el.pAVal.textContent = pA.toFixed(2);
    el.pBVal.textContent = pB.toFixed(2);
    el.kVal.textContent = String(k);
  }

  function renderRounds() {
    el.rounds.innerHTML = "";
    for (let i = 0; i < pairs.length; i++) {
      const li = document.createElement("li");
      li.textContent = `L${pairs[i].a} <-> R${pairs[i].b}`;
      el.rounds.appendChild(li);
    }
  }

  function rebuildHints() {
    const a = degreeSummary(gA);
    const b = degreeSummary(gB);
    el.hintA.textContent = `deg min ${a.min}, max ${a.max}, avg ${a.avg.toFixed(2)}`;
    el.hintB.textContent = `deg min ${b.min}, max ${b.max}, avg ${b.avg.toFixed(2)}`;
  }

  function resetGame(keepGraphs) {
    pairs = [];
    pending = null;
    alive = true;
    kRounds = parseInt(el.k.value, 10);
    renderRounds();
    if (!keepGraphs) {
      const n = parseInt(el.n.value, 10);
      const pA = parseInt(el.pA.value, 10) / 100;
      const pB = parseInt(el.pB.value, 10) / 100;
      gA = makeGraph(n, pA, randA);
      gB = makeGraph(n, pB, randB);
      viewA.setGraph(gA, randA);
      viewB.setGraph(gB, randB);
      rebuildHints();
    }
    setMicro("");
    setStatus(`Round <span class="mono">0/${kRounds}</span>. Pick a node on either side.`);
  }

  function markArrays() {
    const a = new Int16Array(gA.n);
    const b = new Int16Array(gB.n);
    a.fill(-1);
    b.fill(-1);
    for (let i = 0; i < pairs.length; i++) {
      a[pairs[i].a] = i;
      b[pairs[i].b] = i;
    }
    return { a, b };
  }

  function maybeAutoRespond() {
    if (!alive) return;
    if (!el.autoDup.checked) return;
    if (!pending) return;
    const side = pending.side;
    const otherSide = side === "A" ? "B" : "A";
    const pick = suggestResponse(gA, gB, pairs, side, pending.node);
    window.setTimeout(() => {
      if (!pending || !alive) return;
      commitResponse(otherSide, pick);
    }, 60);
  }

  function commitResponse(side, node) {
    if (!pending) return;
    if (side === pending.side) return;
    const aNode = pending.side === "A" ? pending.node : node;
    const bNode = pending.side === "A" ? node : pending.node;
    const nextPairs = pairs.concat([{ a: aNode, b: bNode }]);
    const check = validatePairs(gA, gB, nextPairs);
    pairs = nextPairs;
    pending = null;
    renderRounds();

    if (!check.ok) {
      alive = false;
      audio.ping("bad");
      setMicro(check.reason);
      setStatus(
        `<span style="color: var(--bad)">Spoiler wins</span>. Broke after <span class="mono">${pairs.length}/${kRounds}</span> rounds.`
      );
      return;
    }

    audio.ping("pick");

    if (pairs.length >= kRounds) {
      alive = false;
      audio.ping("good");
      setMicro("Mapping survived k rounds.");
      setStatus(
        `<span style="color: var(--good)">Duplicator wins</span>. Survived <span class="mono">${kRounds}</span> rounds.`
      );
      return;
    }

    setMicro("Still consistent.");
    setStatus(
      `Round <span class="mono">${pairs.length}/${kRounds}</span>. Pick a node on either side.`
    );
  }

  function onPick(side, node) {
    if (!alive) return;

    if (!pending) {
      audio.ping("pick");
      pending = { side, node };
      const other = side === "A" ? "right" : "left";
      setMicro("");
      setStatus(
        `Round <span class="mono">${pairs.length}/${kRounds}</span>. Spoiler picked <span class="mono">${side}${node}</span>. Respond on the ${other} side.`
      );
      maybeAutoRespond();
      return;
    }

    if (side === pending.side) {
      audio.ping("pick");
      pending = { side, node };
      const other = side === "A" ? "right" : "left";
      setMicro("");
      setStatus(
        `Round <span class="mono">${pairs.length}/${kRounds}</span>. Spoiler picked <span class="mono">${side}${node}</span>. Respond on the ${other} side.`
      );
      maybeAutoRespond();
      return;
    }

    commitResponse(side, node);
  }

  viewA.attachClick((node) => onPick("A", node));
  viewB.attachClick((node) => onPick("B", node));

  function resizeAll() {
    viewA.resize();
    viewB.resize();
  }

  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => resizeAll());
    ro.observe(el.canvasA);
    ro.observe(el.canvasB);
  } else {
    window.addEventListener("resize", () => resizeAll());
  }

  el.btnNew.addEventListener("click", () => resetGame(false));
  el.btnReset.addEventListener("click", () => resetGame(true));

  for (const input of [el.n, el.pA, el.pB, el.k]) {
    input.addEventListener("input", () => {
      updateSetupLabels();
      setMicro("Settings changed. Click New structures to apply.");
    });
  }
  el.k.addEventListener("change", () => {
    kRounds = parseInt(el.k.value, 10);
    if (!alive) resetGame(true);
  });

  updateSetupLabels();
  rebuildHints();
  resetGame(true);

  let last = performance.now();
  function loop(now) {
    const dt = clamp((now - last) / 16.6667, 0.2, 2.2);
    last = now;

    viewA.step(dt);
    viewB.step(dt);

    const marks = markArrays();
    viewA.draw({
      picks: pairs.map((p) => p.a),
      pending: pending && pending.side === "A" ? pending.node : null,
      mappedRoundOfNode: marks.a,
      alive,
    });
    viewB.draw({
      picks: pairs.map((p) => p.b),
      pending: pending && pending.side === "B" ? pending.node : null,
      mappedRoundOfNode: marks.b,
      alive,
    });

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
