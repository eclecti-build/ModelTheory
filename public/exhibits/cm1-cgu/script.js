/* Back-and-Forth (cm1-cgu) */

(() => {
  const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

  const canvas = /** @type {HTMLCanvasElement} */ ($("c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (
    canvas.getContext("2d", { alpha: false, desynchronized: true })
  );

  const ui = {
    round: $("round"),
    pairs: $("pairs"),
    fitText: $("fitText"),
    fitBar: $("fitBar").querySelector("i"),
    btnNew: $("btnNew"),
    btnReset: $("btnReset"),
    btnAuto: $("btnAuto"),
    btnSound: $("btnSound"),
    btnHelp: $("btnHelp"),
    help: $("help"),
    panel: $("panel"),
    density: /** @type {HTMLInputElement} */ ($("density")),
    motion: /** @type {HTMLInputElement} */ ($("motion")),
    edges: /** @type {HTMLInputElement} */ ($("edges")),
    tolerance: /** @type {HTMLInputElement} */ ($("tolerance")),
  };

  const STORAGE_KEY = "cm1-cgu.settings.v1";

  function clamp01(x) {
    return Math.max(0, Math.min(1, x));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hypot(x, y) {
    return Math.sqrt(x * x + y * y);
  }

  function normFromSlider(el) {
    return clamp01(Number(el.value) / 100);
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const v = JSON.parse(raw);
      if (typeof v !== "object" || !v) return null;
      return v;
    } catch {
      return null;
    }
  }

  function saveSettings(s) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch {
      // ignore
    }
  }

  const saved = loadSettings();
  if (saved?.density) ui.density.value = String(saved.density);
  if (saved?.motion != null) ui.motion.value = String(saved.motion);
  if (saved?.edges != null) ui.edges.value = String(saved.edges);
  if (saved?.tolerance != null) ui.tolerance.value = String(saved.tolerance);

  const state = {
    w: 0,
    h: 0,
    dpr: Math.max(1, Math.min(2, window.devicePixelRatio || 1)),
    seedA: 0,
    seedB: 0,
    worlds: /** @type {[World, World] | null} */ (null),
    pairs: /** @type {Pair[]} */ ([]),
    mapA: new Map(),
    mapB: new Map(),
    selected: /** @type {{ side: 0|1, id: number } | null} */ (null),
    auto: false,
    sound: false,
    audio: /** @type {AudioState | null} */ (null),
    frame: 0,
    lastAutoAt: 0,
  };

  /** @typedef {{x:number,y:number,vx:number,vy:number,ax:number,ay:number,m:number,h:number,t:number,n:number[],deg:number,nn:number[]}} Node */
  /** @typedef {{a:number,b:number,q:number,broken:boolean}} Pair */
  /** @typedef {{ctx:AudioContext, master:GainNode}} AudioState */

  function makeSeed() {
    const a = new Uint32Array(2);
    crypto.getRandomValues(a);
    return (a[0] ^ ((a[1] << 1) | 1)) >>> 0;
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

  function colorHsl(h, s, l, a = 1) {
    return `hsla(${h.toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}% / ${a})`;
  }

  class World {
    /**
     * @param {number} seed
     * @param {0|1} side
     * @param {() => Settings} getSettings
     */
    constructor(seed, side, getSettings) {
      this.seed = seed >>> 0;
      this.side = side;
      this.getSettings = getSettings;
      this.rng = mulberry32(this.seed);
      /** @type {Node[]} */
      this.nodes = [];
      this.cx = 0;
      this.cy = 0;
      this.edgeEvery = 11 + Math.floor(this.rng() * 10);
      this._make();
    }

    _make() {
      const s = this.getSettings();
      const n = s.density;
      this.nodes = [];

      const margin = 42;
      const left = this.side === 0 ? margin : state.w * 0.5 + margin;
      const right = this.side === 0 ? state.w * 0.5 - margin : state.w - margin;

      const top = 84;
      const bottom = state.h - 42;
      const w = Math.max(10, right - left);
      const h = Math.max(10, bottom - top);

      const cx = (left + right) * 0.5;
      const cy = (top + bottom) * 0.5;
      this.cx = cx;
      this.cy = cy;

      for (let i = 0; i < n; i++) {
        const u = this.rng();
        const v = this.rng();
        const ring = Math.floor(Math.pow(u, 0.62) * 5);
        const ang = v * Math.PI * 2;
        const rr = lerp(0.10, 0.94, u);
        const px = cx + Math.cos(ang) * rr * (w * 0.45) + (this.rng() - 0.5) * 14;
        const py = cy + Math.sin(ang) * rr * (h * 0.44) + (this.rng() - 0.5) * 14;

        const hueBase = (this.rng() * 360 + ring * 13 + (this.side ? 35 : 0)) % 360;
        const mass = lerp(0.7, 1.5, Math.pow(this.rng(), 0.5));
        const type = Math.floor(this.rng() * 3);

        /** @type {Node} */
        const node = {
          x: px,
          y: py,
          vx: (this.rng() - 0.5) * 0.4,
          vy: (this.rng() - 0.5) * 0.4,
          ax: px,
          ay: py,
          m: mass,
          h: hueBase,
          t: type,
          n: [],
          deg: 0,
          nn: [],
        };
        this.nodes.push(node);
      }

      this._rebuildEdges();
    }

    _rebuildEdges() {
      const s = this.getSettings();
      const n = this.nodes.length;
      if (!n) return;

      const edgeK = Math.max(0, Math.floor(lerp(0, Math.min(10, n - 1), s.edges)));

      for (let i = 0; i < n; i++) {
        this.nodes[i].nn.length = 0;
      }

      // brute-force k-nearest neighbor graph
      for (let i = 0; i < n; i++) {
        const a = this.nodes[i];
        /** @type {{j:number,d:number}[]} */
        const ds = [];
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const b = this.nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          ds.push({ j, d: dx * dx + dy * dy });
        }
        ds.sort((p, q) => p.d - q.d);
        for (let k = 0; k < edgeK; k++) {
          const j = ds[k]?.j;
          if (j == null) break;
          a.nn.push(j);
        }
      }

      // symmetrize
      for (let i = 0; i < n; i++) {
        const a = this.nodes[i];
        for (const j of a.nn) {
          const b = this.nodes[j];
          if (!b.nn.includes(i)) b.nn.push(i);
        }
      }

      for (let i = 0; i < n; i++) {
        this.nodes[i].deg = this.nodes[i].nn.length;
      }
    }

    /**
     * @param {number} dt
     */
    step(dt) {
      const s = this.getSettings();

      // soft chaos that still stays near anchors
      const motion = lerp(0.0, 1.0, s.motion);
      const spring = lerp(0.010, 0.040, motion);
      const repulse = lerp(40, 120, motion);
      const damping = lerp(0.88, 0.965, 1 - motion * 0.9);

      const n = this.nodes.length;
      const R = 16;

      // pairwise repulsion (small n, so O(n^2) is fine)
      for (let i = 0; i < n; i++) {
        const a = this.nodes[i];
        for (let j = i + 1; j < n; j++) {
          const b = this.nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d2 = dx * dx + dy * dy + 1e-4;
          const inv = 1 / d2;
          const f = repulse * inv * inv;
          a.vx += dx * f * dt;
          a.vy += dy * f * dt;
          b.vx -= dx * f * dt;
          b.vy -= dy * f * dt;
        }
      }

      for (let i = 0; i < n; i++) {
        const a = this.nodes[i];

        a.vx += (a.ax - a.x) * spring * dt;
        a.vy += (a.ay - a.y) * spring * dt;

        // gentle drift
        a.vx += (this.rng() - 0.5) * 0.05 * motion * dt;
        a.vy += (this.rng() - 0.5) * 0.05 * motion * dt;

        a.vx *= damping;
        a.vy *= damping;

        a.x += a.vx * dt;
        a.y += a.vy * dt;

        // boundary pushback
        const margin = 28;
        const left = this.side === 0 ? margin : state.w * 0.5 + margin;
        const right = this.side === 0 ? state.w * 0.5 - margin : state.w - margin;
        const top = 74;
        const bottom = state.h - margin;

        if (a.x < left) a.vx += (left - a.x) * 0.02 * dt;
        if (a.x > right) a.vx -= (a.x - right) * 0.02 * dt;
        if (a.y < top) a.vy += (top - a.y) * 0.02 * dt;
        if (a.y > bottom) a.vy -= (a.y - bottom) * 0.02 * dt;

        // keep elements from sticking perfectly
        if (Math.abs(a.vx) + Math.abs(a.vy) < 0.001 && motion > 0.02) {
          a.vx += (this.rng() - 0.5) * 0.05;
          a.vy += (this.rng() - 0.5) * 0.05;
        }

        // minimum spread (nudges if too close to centroid)
        const cdx = a.x - this.cx;
        const cdy = a.y - this.cy;
        const cd = hypot(cdx, cdy);
        if (cd < R) {
          a.vx += (cdx / (cd + 1e-3)) * 0.04 * dt;
          a.vy += (cdy / (cd + 1e-3)) * 0.04 * dt;
        }
      }

      if (state.frame % this.edgeEvery === 0) {
        this._rebuildEdges();
      } else {
        for (let i = 0; i < n; i++) this.nodes[i].deg = this.nodes[i].nn.length;
      }
    }

    /**
     * @param {CanvasRenderingContext2D} g
     * @param {(i:number)=>boolean} isMapped
     * @param {number|null} selectedId
     */
    draw(g, isMapped, selectedId) {
      const n = this.nodes.length;
      if (!n) return;

      // edges
      g.save();
      g.globalCompositeOperation = "lighter";
      g.lineWidth = 1;
      for (let i = 0; i < n; i++) {
        const a = this.nodes[i];
        const alpha = lerp(0.03, 0.10, clamp01(a.deg / 8));
        g.strokeStyle = colorHsl(a.h, 70, 60, alpha);
        g.beginPath();
        for (const j of a.nn) {
          if (j <= i) continue;
          const b = this.nodes[j];
          g.moveTo(a.x, a.y);
          g.lineTo(b.x, b.y);
        }
        g.stroke();
      }
      g.restore();

      // nodes
      for (let i = 0; i < n; i++) {
        const a = this.nodes[i];
        const mapped = isMapped(i);
        const sel = selectedId === i;
        const r = lerp(2.6, 5.2, clamp01((a.m - 0.7) / 0.8)) + (sel ? 2.4 : 0);
        const fillA = mapped ? 0.92 : 0.70;
        const strokeA = sel ? 0.85 : mapped ? 0.40 : 0.18;

        g.beginPath();
        g.arc(a.x, a.y, r, 0, Math.PI * 2);
        g.fillStyle = colorHsl(a.h, 78, 60, fillA);
        g.fill();
        g.lineWidth = sel ? 2 : 1;
        g.strokeStyle = colorHsl(a.h, 80, 82, strokeA);
        g.stroke();
      }
    }
  }

  /** @typedef {{density:number,motion:number,edges:number,tolerance:number}} Settings */

  function getSettings() {
    return {
      density: Math.floor(Number(ui.density.value)),
      motion: normFromSlider(ui.motion),
      edges: normFromSlider(ui.edges),
      tolerance: normFromSlider(ui.tolerance),
    };
  }

  function writeSettings() {
    const s = getSettings();
    saveSettings({
      density: s.density,
      motion: Number(ui.motion.value),
      edges: Number(ui.edges.value),
      tolerance: Number(ui.tolerance.value),
    });
  }

  function resize() {
    state.dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    state.w = Math.max(320, Math.floor(window.innerWidth));
    state.h = Math.max(480, Math.floor(window.innerHeight));
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    canvas.style.width = `${state.w}px`;
    canvas.style.height = `${state.h}px`;
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    // rebuild worlds so anchors stay in-bounds
    if (state.worlds) {
      const [A, B] = state.worlds;
      A._make();
      B._make();
      resetMapping(false);
    }
  }

  function ensureAudio() {
    if (state.audio) return state.audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ac = new AC();
    const master = ac.createGain();
    master.gain.value = 0.12;
    master.connect(ac.destination);
    state.audio = { ctx: ac, master };
    return state.audio;
  }

  function playMoveTone(side, strength, hue) {
    if (!state.sound) return;
    const a = ensureAudio();
    if (!a) return;
    if (a.ctx.state === "suspended") {
      a.ctx.resume().catch(() => {});
    }

    const now = a.ctx.currentTime;
    const osc = a.ctx.createOscillator();
    const gain = a.ctx.createGain();
    const filt = a.ctx.createBiquadFilter();
    filt.type = "lowpass";

    const base = side === 0 ? 210 : 260;
    const c = (hue % 120) / 120;
    const f0 = base + c * 430;
    const f1 = f0 * (1.02 + strength * 0.12);

    osc.type = strength > 0.7 ? "triangle" : "sine";
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, f1), now + 0.08);

    filt.frequency.setValueAtTime(800 + strength * 2400, now);
    filt.frequency.exponentialRampToValueAtTime(520, now + 0.16);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.6, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(filt);
    filt.connect(gain);
    gain.connect(a.master);

    osc.start(now);
    osc.stop(now + 0.25);
  }

  function newWorlds() {
    state.seedA = makeSeed();
    state.seedB = makeSeed();
    const s = getSettings();
    state.worlds = [new World(state.seedA, 0, getSettings), new World(state.seedB, 1, getSettings)];
    resetMapping(true);

    // keep density as the user set it, but persist everything
    saveSettings({
      density: s.density,
      motion: Number(ui.motion.value),
      edges: Number(ui.edges.value),
      tolerance: Number(ui.tolerance.value),
    });
  }

  function resetMapping(clearSelected) {
    state.pairs.length = 0;
    state.mapA.clear();
    state.mapB.clear();
    if (clearSelected) state.selected = null;
    updateHud();
  }

  function updateHud() {
    const fit = computeFit();
    ui.round.textContent = String(state.pairs.length);
    ui.pairs.textContent = String(state.pairs.length);
    ui.fitText.textContent = fit.toFixed(2);
    if (ui.fitBar) ui.fitBar.style.transform = `scaleX(${clamp01(fit)})`;
  }

  function computeFit() {
    if (!state.pairs.length) return 1;
    let s = 0;
    for (const p of state.pairs) s += p.q;
    return clamp01(s / state.pairs.length);
  }

  /**
   * @param {World} W
   * @param {number} i
   */
  function signature(W, i) {
    const a = W.nodes[i];
    const n = W.nodes.length;

    // centroid and radius scale
    let cx = 0,
      cy = 0;
    for (let k = 0; k < n; k++) {
      cx += W.nodes[k].x;
      cy += W.nodes[k].y;
    }
    cx /= n;
    cy /= n;

    let rMax = 1;
    for (let k = 0; k < n; k++) {
      const dx = W.nodes[k].x - cx;
      const dy = W.nodes[k].y - cy;
      rMax = Math.max(rMax, hypot(dx, dy));
    }

    const dx = a.x - cx;
    const dy = a.y - cy;
    const r = hypot(dx, dy) / rMax;
    const ang = Math.atan2(dy, dx);
    const angQ = (Math.round(((ang + Math.PI) / (Math.PI * 2)) * 12) % 12) / 12;

    const deg = a.deg;
    let d1 = 0,
      d2 = 0,
      d3 = 0;
    for (const j of a.nn) {
      const dj = W.nodes[j].deg;
      if (dj <= 2) d1++;
      else if (dj <= 5) d2++;
      else d3++;
    }

    // local spacing: mean distance to three closest neighbors
    /** @type {number[]} */
    const ds = [];
    for (const j of a.nn) {
      const b = W.nodes[j];
      ds.push(hypot(a.x - b.x, a.y - b.y));
    }
    ds.sort((p, q) => p - q);
    const mean3 = (ds[0] || 0) * 0.5 + (ds[1] || 0) * 0.3 + (ds[2] || 0) * 0.2;

    const hueQ = (Math.floor(a.h / 30) % 12) / 12;
    const typeQ = a.t / 2;

    return {
      deg: deg / 10,
      n1: d1 / 10,
      n2: d2 / 10,
      n3: d3 / 10,
      r,
      ang: angQ,
      hue: hueQ,
      type: typeQ,
      space: mean3 / 120,
    };
  }

  /**
   * @param {ReturnType<typeof signature>} a
   * @param {ReturnType<typeof signature>} b
   */
  function sigDistance(a, b) {
    const wDeg = 1.1;
    const wN = 0.9;
    const wR = 0.9;
    const wAng = 0.55;
    const wHue = 0.5;
    const wType = 0.6;
    const wSpace = 0.75;

    const da = Math.abs(a.ang - b.ang);
    const dang = Math.min(da, 1 - da);

    const x =
      wDeg * (a.deg - b.deg) * (a.deg - b.deg) +
      wN * (a.n1 - b.n1) * (a.n1 - b.n1) +
      wN * (a.n2 - b.n2) * (a.n2 - b.n2) +
      wN * (a.n3 - b.n3) * (a.n3 - b.n3) +
      wR * (a.r - b.r) * (a.r - b.r) +
      wAng * dang * dang +
      wHue * (a.hue - b.hue) * (a.hue - b.hue) +
      wType * (a.type - b.type) * (a.type - b.type) +
      wSpace * (a.space - b.space) * (a.space - b.space);

    return Math.sqrt(x);
  }

  /**
   * @param {World} fromW
   * @param {World} toW
   * @param {0|1} fromSide
   * @param {number} fromId
   */
  function chooseMatch(fromW, toW, fromSide, fromId) {
    const s = getSettings();
    const tol = s.tolerance;

    const used = fromSide === 0 ? state.mapB : state.mapA;

    const sigA = signature(fromW, fromId);
    let best = { id: -1, score: Infinity, broken: false };

    const existing = state.pairs.slice();

    for (let j = 0; j < toW.nodes.length; j++) {
      if (used.has(j)) continue; // injective mapping
      const sigB = signature(toW, j);
      let score = sigDistance(sigA, sigB);

      // compatibility with existing pairs: preserve adjacency pattern
      if (existing.length) {
        let mism = 0;
        let tot = 0;
        for (const p of existing) {
          const aId = fromSide === 0 ? p.a : p.b;
          const bId = fromSide === 0 ? p.b : p.a;
          const adjFrom = fromW.nodes[fromId].nn.includes(aId) ? 1 : 0;
          const adjTo = toW.nodes[j].nn.includes(bId) ? 1 : 0;
          tot++;
          if (adjFrom !== adjTo) mism++;
        }
        const pen = tot ? mism / tot : 0;
        score += pen * lerp(0.15, 1.05, tol);
      }

      // nudge away from degenerate edge cases
      score += Math.abs(toW.nodes[j].deg - fromW.nodes[fromId].deg) * 0.02;

      if (score < best.score) best = { id: j, score, broken: false };
    }

    if (best.id >= 0) return best;

    // no injective choice left, pick the least bad already-used node and mark as broken
    let best2 = { id: -1, score: Infinity, broken: true };
    for (let j = 0; j < toW.nodes.length; j++) {
      const sigB = signature(toW, j);
      const score = sigDistance(sigA, sigB) + 0.75;
      if (score < best2.score) best2 = { id: j, score, broken: true };
    }
    return best2;
  }

  /**
   * @param {0|1} side
   * @param {number} x
   * @param {number} y
   */
  function pickNode(side, x, y) {
    if (!state.worlds) return -1;
    const W = state.worlds[side];
    let best = { i: -1, d: Infinity };
    for (let i = 0; i < W.nodes.length; i++) {
      const a = W.nodes[i];
      const dx = a.x - x;
      const dy = a.y - y;
      const d = dx * dx + dy * dy;
      if (d < best.d) best = { i, d };
    }
    const max = 26 * 26;
    return best.d <= max ? best.i : -1;
  }

  /**
   * @param {0|1} side
   * @param {number} id
   */
  function move(side, id) {
    if (!state.worlds) return;
    const [A, B] = state.worlds;
    const fromW = side === 0 ? A : B;
    const toW = side === 0 ? B : A;

    state.selected = { side, id };

    // if already mapped on this side, just highlight it
    if ((side === 0 ? state.mapA : state.mapB).has(id)) {
      updateHud();
      const node = fromW.nodes[id];
      playMoveTone(side, 0.45, node.h);
      return;
    }

    const m = chooseMatch(fromW, toW, side, id);

    const q = clamp01(Math.exp(-m.score));
    const broken = m.broken || q < lerp(0.18, 0.34, 1 - getSettings().tolerance);

    if (side === 0) {
      state.mapA.set(id, m.id);
      state.mapB.set(m.id, id);
      state.pairs.push({ a: id, b: m.id, q, broken });
    } else {
      state.mapB.set(id, m.id);
      state.mapA.set(m.id, id);
      state.pairs.push({ a: m.id, b: id, q, broken });
    }

    updateHud();

    const nodeFrom = fromW.nodes[id];
    const nodeTo = toW.nodes[m.id];
    playMoveTone(side, q, nodeFrom.h);
    playMoveTone(side === 0 ? 1 : 0, q * 0.94, nodeTo.h);
  }

  function toggleHelp() {
    const open = !ui.help.hidden;
    ui.help.hidden = open;
    ui.btnHelp.setAttribute("aria-expanded", String(!open));
  }

  function setPressed(btn, on) {
    btn.setAttribute("aria-pressed", on ? "true" : "false");
  }

  function draw() {
    if (!state.worlds) return;
    const [A, B] = state.worlds;

    // background
    ctx.fillStyle = "#050510";
    ctx.fillRect(0, 0, state.w, state.h);

    // divider
    const mid = state.w * 0.5;
    ctx.save();
    ctx.strokeStyle = "rgba(232,232,237,0.10)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(mid, 0);
    ctx.lineTo(mid, state.h);
    ctx.stroke();
    ctx.restore();

    // mapping lines
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of state.pairs) {
      const a = A.nodes[p.a];
      const b = B.nodes[p.b];
      const q = p.q;
      const alpha = lerp(0.06, 0.35, q);
      const col = p.broken ? `rgba(255,120,150,${alpha})` : `rgba(170,190,255,${alpha})`;

      ctx.strokeStyle = col;
      ctx.lineWidth = lerp(1, 2.3, q);
      ctx.beginPath();
      const bend = (b.x - a.x) * 0.28;
      ctx.moveTo(a.x, a.y);
      ctx.bezierCurveTo(a.x + bend, a.y, b.x - bend, b.y, b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();

    // worlds
    A.draw(
      ctx,
      (i) => state.mapA.has(i),
      state.selected?.side === 0 ? state.selected.id : null,
    );
    B.draw(
      ctx,
      (i) => state.mapB.has(i),
      state.selected?.side === 1 ? state.selected.id : null,
    );

    // labels
    ctx.save();
    ctx.fillStyle = "rgba(232,232,237,0.46)";
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.textBaseline = "top";
    ctx.fillText("A", 18, 16);
    ctx.fillText("B", mid + 18, 16);
    ctx.restore();
  }

  function step(ts) {
    if (!state.lastAutoAt) state.lastAutoAt = ts;
    state.frame++;

    const dt = 1;
    if (state.worlds) {
      const [A, B] = state.worlds;
      A.step(dt);
      B.step(dt);
    }

    if (state.auto && state.worlds) {
      const rate = lerp(820, 220, getSettings().motion);
      if (ts - state.lastAutoAt > rate) {
        state.lastAutoAt = ts;
        const side = state.pairs.length % 2 === 0 ? 0 : 1;
        const W = state.worlds[side];
        const used = side === 0 ? state.mapA : state.mapB;
        /** @type {number[]} */
        const candidates = [];
        for (let i = 0; i < W.nodes.length; i++) if (!used.has(i)) candidates.push(i);
        const pick = candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : -1;
        if (pick >= 0) move(side, pick);
      }
    }

    draw();
    requestAnimationFrame(step);
  }

  function onPointer(e) {
    if (!state.worlds) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const side = x < state.w * 0.5 ? 0 : 1;
    const id = pickNode(side, x, y);
    if (id >= 0) move(side, id);
  }

  function hookup() {
    window.addEventListener("resize", resize, { passive: true });
    canvas.addEventListener("pointerdown", onPointer, { passive: true });

    ui.btnNew.addEventListener("click", () => newWorlds());
    ui.btnReset.addEventListener("click", () => resetMapping(true));
    ui.btnAuto.addEventListener("click", () => {
      state.auto = !state.auto;
      setPressed(ui.btnAuto, state.auto);
    });
    ui.btnSound.addEventListener("click", () => {
      state.sound = !state.sound;
      setPressed(ui.btnSound, state.sound);
      if (state.sound) ensureAudio();
    });
    ui.btnHelp.addEventListener("click", () => toggleHelp());

    const onSettings = () => {
      writeSettings();
      const s = getSettings();
      if (!state.worlds) return;
      const [A, B] = state.worlds;
      if (A.nodes.length !== s.density || B.nodes.length !== s.density) {
        A._make();
        B._make();
        resetMapping(true);
      } else {
        // edge graph changes depend on slider, rebuild quickly
        A._rebuildEdges();
        B._rebuildEdges();
      }
    };

    ui.density.addEventListener("input", onSettings);
    ui.motion.addEventListener("input", onSettings);
    ui.edges.addEventListener("input", onSettings);
    ui.tolerance.addEventListener("input", onSettings);

    window.addEventListener("keydown", (e) => {
      if (e.key === "n" || e.key === "N") newWorlds();
      else if (e.key === "r" || e.key === "R") resetMapping(true);
      else if (e.key === "a" || e.key === "A") {
        state.auto = !state.auto;
        setPressed(ui.btnAuto, state.auto);
      } else if (e.key === "s" || e.key === "S") {
        state.sound = !state.sound;
        setPressed(ui.btnSound, state.sound);
        if (state.sound) ensureAudio();
      } else if (e.key === "?" || e.key === "/") {
        toggleHelp();
      }
    });
  }

  // boot
  resize();
  hookup();
  newWorlds();
  requestAnimationFrame(step);
})();
