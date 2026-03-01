(() => {
  'use strict';

  const $ = (sel) => /** @type {any} */ (document.querySelector(sel));

  const canvas = /** @type {HTMLCanvasElement} */ ($('#c'));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', { alpha: false }));

  const statusEl = $('#status');
  const roundsEl = /** @type {HTMLInputElement} */ ($('#rounds'));
  const roundsValEl = $('#roundsVal');
  const btnRestart = $('#btnRestart');
  const btnNew = $('#btnNew');
  const btnHelp = $('#btnHelp');
  const help = /** @type {HTMLDialogElement} */ ($('#help'));
  const btnClose = $('#btnClose');
  const btnSound = $('#btnSound');

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;

  class RNG {
    /** @param {number} seed */
    constructor(seed) {
      this.s = seed >>> 0;
      if (!this.s) this.s = 0x9E3779B9;
    }
    nextU32() {
      let x = this.s;
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      this.s = x >>> 0;
      return this.s;
    }
    next() {
      return this.nextU32() / 4294967296;
    }
    int(n) {
      return (this.nextU32() % n) | 0;
    }
    pick(arr) {
      return arr[this.int(arr.length)];
    }
  }

  class Graph {
    /** @param {number} n @param {RNG} rng */
    constructor(n, rng) {
      this.n = n;
      this.colors = new Uint8Array(n);
      this.adj = new Uint8Array(n * n);
      this.pos = new Float32Array(n * 2);

      const colorCounts = [0, 0, 0];
      for (let i = 0; i < n; i++) {
        const c = rng.int(3);
        this.colors[i] = c;
        colorCounts[c]++;
      }
      // Nudge toward balance so colors matter.
      for (let k = 0; k < 12; k++) {
        const hi = colorCounts.indexOf(Math.max(...colorCounts));
        const lo = colorCounts.indexOf(Math.min(...colorCounts));
        if (colorCounts[hi] - colorCounts[lo] <= 2) break;
        for (let i = 0; i < n; i++) {
          if (this.colors[i] === hi && rng.next() < 0.4) {
            this.colors[i] = lo;
            colorCounts[hi]--;
            colorCounts[lo]++;
            break;
          }
        }
      }

      const p = lerp(0.16, 0.30, rng.next());
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const e = rng.next() < p ? 1 : 0;
          this.adj[i * n + j] = e;
          this.adj[j * n + i] = e;
        }
      }

      // Initial layout in unit square.
      const cx = 0.5, cy = 0.5;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const r = 0.34 + rng.next() * 0.08;
        this.pos[i * 2 + 0] = cx + Math.cos(a) * r + (rng.next() - 0.5) * 0.02;
        this.pos[i * 2 + 1] = cy + Math.sin(a) * r + (rng.next() - 0.5) * 0.02;
      }

      this.relaxLayout(260, rng);
    }

    has(i, j) {
      return this.adj[i * this.n + j] === 1;
    }

    deg(i) {
      let d = 0;
      const n = this.n;
      const base = i * n;
      for (let j = 0; j < n; j++) d += this.adj[base + j];
      return d;
    }

    /** @param {number} iters @param {RNG} rng */
    relaxLayout(iters, rng) {
      const n = this.n;
      const pos = this.pos;
      const vel = new Float32Array(n * 2);
      const dt = 0.016;

      const spring = 0.55;
      const rest = 0.14;
      const repulse = 0.010;
      const centerPull = 0.018;
      const damp = 0.86;

      for (let t = 0; t < iters; t++) {
        for (let i = 0; i < n; i++) {
          let fx = 0, fy = 0;
          const ix = pos[i * 2 + 0];
          const iy = pos[i * 2 + 1];

          // Repulsion.
          for (let j = 0; j < n; j++) {
            if (j === i) continue;
            const jx = pos[j * 2 + 0];
            const jy = pos[j * 2 + 1];
            let dx = ix - jx;
            let dy = iy - jy;
            const r2 = dx * dx + dy * dy + 1e-4;
            const inv = repulse / r2;
            fx += dx * inv;
            fy += dy * inv;
          }

          // Springs.
          for (let j = 0; j < n; j++) {
            if (j === i) continue;
            if (!this.has(i, j)) continue;
            const jx = pos[j * 2 + 0];
            const jy = pos[j * 2 + 1];
            let dx = jx - ix;
            let dy = jy - iy;
            const dist = Math.sqrt(dx * dx + dy * dy) + 1e-6;
            const pull = spring * (dist - rest);
            fx += (dx / dist) * pull;
            fy += (dy / dist) * pull;
          }

          // Gentle pull to center.
          fx += (0.5 - ix) * centerPull;
          fy += (0.5 - iy) * centerPull;

          vel[i * 2 + 0] = (vel[i * 2 + 0] + fx * dt) * damp;
          vel[i * 2 + 1] = (vel[i * 2 + 1] + fy * dt) * damp;
        }

        for (let i = 0; i < n; i++) {
          pos[i * 2 + 0] = clamp(pos[i * 2 + 0] + vel[i * 2 + 0], 0.06, 0.94);
          pos[i * 2 + 1] = clamp(pos[i * 2 + 1] + vel[i * 2 + 1], 0.08, 0.92);
        }

        // Tiny jitter early, to avoid symmetry traps.
        if (t < 30 && t % 5 === 0) {
          const i = rng.int(n);
          pos[i * 2 + 0] = clamp(pos[i * 2 + 0] + (rng.next() - 0.5) * 0.01, 0.06, 0.94);
          pos[i * 2 + 1] = clamp(pos[i * 2 + 1] + (rng.next() - 0.5) * 0.01, 0.08, 0.92);
        }
      }
    }
  }

  const palette = [
    { fill: '#51D6FF', stroke: 'rgba(81,214,255,0.85)' },
    { fill: '#FF5FD7', stroke: 'rgba(255,95,215,0.85)' },
    { fill: '#FFC74D', stroke: 'rgba(255,199,77,0.85)' },
  ];

  const worldNames = { A: 'Left', B: 'Right' };

  const prefKey = 'nzo-e0s:prefs:v1';
  const prefs = (() => {
    try {
      return JSON.parse(localStorage.getItem(prefKey) || '{}') || {};
    } catch {
      return {};
    }
  })();

  const state = {
    seed: 0,
    rng: /** @type {RNG|null} */ (null),
    A: /** @type {Graph|null} */ (null),
    B: /** @type {Graph|null} */ (null),
    n: 15,
    k: 5,
    round: 0,
    over: false,
    winner: /** @type {null | 'Spoiler' | 'Duplicator'} */ (null),
    mapAtoB: /** @type {number[]} */ ([]),
    mapBtoA: /** @type {number[]} */ ([]),
    last: /** @type {{side:'A'|'B', i:number, t:number} | null} */ (null),
    lastReply: /** @type {{side:'A'|'B', i:number, t:number} | null} */ (null),
    hover: /** @type {{side:'A'|'B', i:number} | null} */ (null),
    soundOn: !!prefs.soundOn,
  };

  /** @type {AudioContext|null} */
  let audio = null;

  const audioOk = () => typeof window.AudioContext !== 'undefined' || typeof window.webkitAudioContext !== 'undefined';
  const ensureAudio = () => {
    if (!audioOk()) return null;
    if (audio) return audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    audio = new AC();
    return audio;
  };

  const beep = (freq, dur, type, gain, pan) => {
    if (!state.soundOn) return;
    const ac = ensureAudio();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t0 = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    /** @type {AudioNode} */
    let node = o;
    try {
      const p = ac.createStereoPanner();
      p.pan.setValueAtTime(pan, t0);
      node.connect(p);
      p.connect(g);
    } catch {
      node.connect(g);
    }
    g.connect(ac.destination);

    o.start(t0);
    o.stop(t0 + dur + 0.02);
  };

  const soundClick = () => beep(520, 0.06, 'triangle', 0.04, 0);
  const soundGood = () => {
    beep(392, 0.10, 'sine', 0.03, -0.2);
    beep(587, 0.10, 'sine', 0.02, 0.2);
  };
  const soundBad = () => {
    beep(196, 0.18, 'sawtooth', 0.03, 0);
    beep(155, 0.22, 'sawtooth', 0.02, 0);
  };

  const savePrefs = () => {
    const out = { soundOn: state.soundOn, k: state.k };
    try { localStorage.setItem(prefKey, JSON.stringify(out)); } catch {}
  };

  const setSoundBtn = () => {
    btnSound.textContent = state.soundOn ? 'On' : 'Off';
    btnSound.setAttribute('aria-pressed', state.soundOn ? 'true' : 'false');
  };

  const setRounds = (k) => {
    state.k = clamp(k | 0, 1, 10);
    roundsEl.value = String(state.k);
    roundsValEl.textContent = String(state.k);
    savePrefs();
    resetRound();
  };

  const randomSeed = () => {
    const u = new Uint32Array(1);
    crypto.getRandomValues(u);
    return u[0] >>> 0;
  };

  const newStructures = () => {
    state.seed = randomSeed();
    state.rng = new RNG(state.seed);
    const rng = /** @type {RNG} */ (state.rng);
    state.A = new Graph(state.n, rng);
    state.B = new Graph(state.n, rng);
    resetRound();
  };

  const resetRound = () => {
    state.round = 0;
    state.over = false;
    state.winner = null;
    state.mapAtoB = new Array(state.n).fill(-1);
    state.mapBtoA = new Array(state.n).fill(-1);
    state.last = null;
    state.lastReply = null;
    state.hover = null;
    updateStatus();
  };

  const updateStatus = () => {
    if (state.over) {
      if (state.winner === 'Spoiler') {
        statusEl.textContent = `You win. Duplicator could not respond.`;
      } else {
        statusEl.textContent = `Duplicator wins. Survived ${state.k} rounds.`;
      }
      return;
    }
    const r = state.round + 1;
    statusEl.textContent = `Round ${r}/${state.k}. Pick a node in either world.`;
  };

  const mappedPairs = () => {
    const out = [];
    for (let a = 0; a < state.n; a++) {
      const b = state.mapAtoB[a];
      if (b !== -1) out.push([a, b]);
    }
    return out;
  };

  /**
   * @param {'A'|'B'} pickSide
   * @param {number} pickI
   * @returns {{ok:boolean, replySide:'A'|'B', replyI:number, forced:boolean}}
   */
  const duplicatorReply = (pickSide, pickI) => {
    const A = /** @type {Graph} */ (state.A);
    const B = /** @type {Graph} */ (state.B);

    const from = pickSide === 'A' ? A : B;
    const to = pickSide === 'A' ? B : A;
    const replySide = pickSide === 'A' ? 'B' : 'A';

    const mapFromTo = pickSide === 'A' ? state.mapAtoB : state.mapBtoA;
    const mapToFrom = pickSide === 'A' ? state.mapBtoA : state.mapAtoB;

    const already = mapFromTo[pickI];
    if (already !== -1) return { ok: true, replySide, replyI: already, forced: true };

    const neededColor = from.colors[pickI];

    /** @type {number[]} */
    const candidates = [];
    for (let j = 0; j < state.n; j++) {
      if (mapToFrom[j] !== -1) continue;
      if (to.colors[j] !== neededColor) continue;
      let ok = true;
      for (let x = 0; x < state.n; x++) {
        const y = mapFromTo[x];
        if (y === -1) continue;
        const e1 = from.has(pickI, x);
        const e2 = to.has(j, y);
        if (e1 !== e2) { ok = false; break; }
      }
      if (ok) candidates.push(j);
    }

    if (candidates.length === 0) return { ok: false, replySide, replyI: -1, forced: false };

    // Heuristic: match degree, then slightly prefer central points.
    const degPick = from.deg(pickI);
    let best = candidates[0];
    let bestScore = Infinity;
    for (const j of candidates) {
      const deg = to.deg(j);
      const dx = to.pos[j * 2 + 0] - 0.5;
      const dy = to.pos[j * 2 + 1] - 0.5;
      const center = Math.sqrt(dx * dx + dy * dy);
      const score = Math.abs(deg - degPick) + center * 0.25 + (state.rng ? state.rng.next() : Math.random()) * 0.02;
      if (score < bestScore) {
        bestScore = score;
        best = j;
      }
    }
    return { ok: true, replySide, replyI: best, forced: false };
  };

  /**
   * @param {'A'|'B'} pickSide
   * @param {number} pickI
   * @param {number} replyI
   */
  const applyMove = (pickSide, pickI, replyI) => {
    if (pickSide === 'A') {
      if (state.mapAtoB[pickI] === -1) {
        state.mapAtoB[pickI] = replyI;
        state.mapBtoA[replyI] = pickI;
      }
      state.last = { side: 'A', i: pickI, t: performance.now() };
      state.lastReply = { side: 'B', i: state.mapAtoB[pickI], t: performance.now() };
    } else {
      if (state.mapBtoA[pickI] === -1) {
        state.mapBtoA[pickI] = replyI;
        state.mapAtoB[replyI] = pickI;
      }
      state.last = { side: 'B', i: pickI, t: performance.now() };
      state.lastReply = { side: 'A', i: state.mapBtoA[pickI], t: performance.now() };
    }
  };

  /**
   * @param {number} x
   * @param {number} y
   * @returns {{side:'A'|'B', i:number} | null}
   */
  const pickNodeAt = (x, y) => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const px = x - left;
    const py = y - top;
    const w = width;
    const h = height;

    const panels = panelRects(w, h);
    const inA = pointIn(px, py, panels.A);
    const inB = pointIn(px, py, panels.B);
    if (!inA && !inB) return null;

    const side = inA ? 'A' : 'B';
    const g = side === 'A' ? state.A : state.B;
    if (!g) return null;

    let bestI = -1;
    let bestD2 = Infinity;
    const r = nodeRadius(w, h);
    const rr = r * 1.55;
    for (let i = 0; i < g.n; i++) {
      const p = toPanelXY(g, i, side, w, h);
      const dx = px - p.x;
      const dy = py - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; bestI = i; }
    }
    if (bestI === -1) return null;
    if (bestD2 > rr * rr) return null;
    return { side, i: bestI };
  };

  const nodeRadius = (w, h) => clamp(Math.min(w, h) * 0.012, 7, 14);

  const panelRects = (w, h) => {
    const pad = clamp(Math.min(w, h) * 0.06, 18, 54);
    const midGap = clamp(w * 0.045, 22, 60);
    const topPad = pad;
    const bottomPad = clamp(Math.min(w, h) * 0.18, 120, 210);
    const ph = h - topPad - bottomPad;
    const pw = (w - pad * 2 - midGap) / 2;
    const A = { x: pad, y: topPad, w: pw, h: ph };
    const B = { x: pad + pw + midGap, y: topPad, w: pw, h: ph };
    return { A, B, pad, midGap, topPad, bottomPad };
  };

  const pointIn = (x, y, r) => x >= r.x && y >= r.y && x <= r.x + r.w && y <= r.y + r.h;

  /**
   * @param {Graph} g
   * @param {number} i
   * @param {'A'|'B'} side
   * @param {number} w
   * @param {number} h
   */
  const toPanelXY = (g, i, side, w, h) => {
    const panels = panelRects(w, h);
    const r = side === 'A' ? panels.A : panels.B;
    const ux = g.pos[i * 2 + 0];
    const uy = g.pos[i * 2 + 1];
    return {
      x: r.x + ux * r.w,
      y: r.y + uy * r.h,
    };
  };

  const setWinner = (who) => {
    state.over = true;
    state.winner = who;
    updateStatus();
    if (who === 'Spoiler') soundBad();
    else soundGood();
  };

  /** @param {PointerEvent} ev */
  const onPointerDown = (ev) => {
    if (!state.A || !state.B) return;
    if (help.open) return;
    const hit = pickNodeAt(ev.clientX, ev.clientY);
    if (!hit) return;
    if (state.over) return;

    soundClick();

    const rep = duplicatorReply(hit.side, hit.i);
    if (!rep.ok) {
      state.last = { side: hit.side, i: hit.i, t: performance.now() };
      state.lastReply = null;
      setWinner('Spoiler');
      return;
    }

    applyMove(hit.side, hit.i, rep.replyI);

    state.round++;
    if (state.round >= state.k) {
      setWinner('Duplicator');
      return;
    }
    updateStatus();
  };

  /** @param {PointerEvent} ev */
  const onPointerMove = (ev) => {
    if (!state.A || !state.B) return;
    if (help.open) { state.hover = null; return; }
    const hit = pickNodeAt(ev.clientX, ev.clientY);
    state.hover = hit;
  };

  const onPointerLeave = () => { state.hover = null; };

  const resize = () => {
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  };

  const draw = () => {
    resize();
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Background is handled by CSS. We still paint a dark base in case.
    ctx.fillStyle = '#070A12';
    ctx.fillRect(0, 0, w, h);

    if (!state.A || !state.B) {
      requestAnimationFrame(draw);
      return;
    }

    const pw = w / (window.devicePixelRatio || 1);
    const ph = h / (window.devicePixelRatio || 1);
    ctx.save();
    ctx.scale(w / pw, h / ph);

    const panels = panelRects(pw, ph);

    // Panels.
    ctx.globalAlpha = 0.6;
    softPanel(panels.A);
    softPanel(panels.B);
    ctx.globalAlpha = 1;

    // Divider.
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 1;
    const midX = panels.A.x + panels.A.w + panels.midGap / 2;
    ctx.beginPath();
    ctx.moveTo(midX, panels.topPad);
    ctx.lineTo(midX, panels.topPad + panels.A.h);
    ctx.stroke();

    // World labels.
    labelWorld('A', panels.A);
    labelWorld('B', panels.B);

    // Mappings (subtle).
    const pairs = mappedPairs();
    if (pairs.length > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.10)';
      ctx.setLineDash([4, 6]);
      ctx.lineWidth = 1;
      for (const [a, b] of pairs) {
        const pa = toPanelXY(state.A, a, 'A', pw, ph);
        const pb = toPanelXY(state.B, b, 'B', pw, ph);
        const ax = pa.x + panels.A.w * 0.02;
        const bx = pb.x - panels.B.w * 0.02;
        ctx.beginPath();
        ctx.moveTo(ax, pa.y);
        ctx.lineTo(bx, pb.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Graphs.
    drawGraph(state.A, 'A', pw, ph);
    drawGraph(state.B, 'B', pw, ph);

    ctx.restore();
    requestAnimationFrame(draw);
  };

  const softPanel = (r) => {
    const rad = 18;
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 1;
    roundRect(r.x, r.y, r.w, r.h, rad);
    ctx.fill();
    ctx.stroke();
  };

  const roundRect = (x, y, w, h, r) => {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  };

  const labelWorld = (side, r) => {
    const title = side === 'A' ? 'World A' : 'World B';
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.font = '12.5px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
    ctx.textBaseline = 'top';
    ctx.fillText(title, r.x + 12, r.y + 10);
    ctx.restore();
  };

  /**
   * @param {Graph} g
   * @param {'A'|'B'} side
   * @param {number} w
   * @param {number} h
   */
  const drawGraph = (g, side, w, h) => {
    const r = nodeRadius(w, h);
    const edgeAlpha = 0.10;
    const n = g.n;

    // Edges.
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(255,255,255,${edgeAlpha})`;
    for (let i = 0; i < n; i++) {
      const pi = toPanelXY(g, i, side, w, h);
      for (let j = i + 1; j < n; j++) {
        if (!g.has(i, j)) continue;
        const pj = toPanelXY(g, j, side, w, h);
        ctx.beginPath();
        ctx.moveTo(pi.x, pi.y);
        ctx.lineTo(pj.x, pj.y);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Nodes.
    for (let i = 0; i < n; i++) {
      const p = toPanelXY(g, i, side, w, h);
      const col = palette[g.colors[i]];

      const mapped = side === 'A' ? state.mapAtoB[i] !== -1 : state.mapBtoA[i] !== -1;
      const hovered = state.hover && state.hover.side === side && state.hover.i === i;

      const now = performance.now();
      const pulse1 = pulseAmount(state.last, side, i, now);
      const pulse2 = pulseAmount(state.lastReply, side, i, now);
      const pulse = Math.max(pulse1, pulse2);

      // Glow.
      if (pulse > 0) {
        ctx.save();
        ctx.globalAlpha = 0.38 * pulse;
        ctx.fillStyle = col.fill;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * (2.6 + pulse * 0.8), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = col.fill;
      ctx.globalAlpha = mapped ? 0.92 : 0.80;
      ctx.fill();

      ctx.globalAlpha = 1;
      ctx.lineWidth = hovered ? 2 : 1;
      ctx.strokeStyle = hovered ? 'rgba(255,255,255,0.75)' : col.stroke;
      ctx.stroke();

      // Small center mark if mapped.
      if (mapped) {
        ctx.globalAlpha = 0.65;
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  };

  const pulseAmount = (mark, side, i, now) => {
    if (!mark) return 0;
    if (mark.side !== side || mark.i !== i) return 0;
    const dt = (now - mark.t) / 1000;
    const d = 0.65;
    if (dt < 0 || dt > d) return 0;
    const t = 1 - dt / d;
    return t * t;
  };

  // Dialog.
  const openHelp = () => {
    try {
      help.showModal();
    } catch {
      help.setAttribute('open', 'true');
    }
  };
  const closeHelp = () => {
    try {
      help.close();
    } catch {
      help.removeAttribute('open');
    }
  };

  // Wiring.
  roundsEl.addEventListener('input', () => setRounds(parseInt(roundsEl.value, 10)));
  btnRestart.addEventListener('click', () => { soundClick(); resetRound(); });
  btnNew.addEventListener('click', () => { soundClick(); newStructures(); });

  btnHelp.addEventListener('click', () => { soundClick(); openHelp(); });
  btnClose.addEventListener('click', () => { soundClick(); closeHelp(); });
  help.addEventListener('click', (ev) => {
    const r = help.getBoundingClientRect();
    const x = ev.clientX, y = ev.clientY;
    const inBox = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    if (!inBox) closeHelp();
  });

  btnSound.addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    setSoundBtn();
    savePrefs();
    if (state.soundOn) {
      ensureAudio();
      soundGood();
    }
  });

  canvas.addEventListener('pointerdown', onPointerDown, { passive: true });
  canvas.addEventListener('pointermove', onPointerMove, { passive: true });
  canvas.addEventListener('pointerleave', onPointerLeave, { passive: true });

  // Init.
  const init = () => {
    const k0 = typeof prefs.k === 'number' ? prefs.k : parseInt(roundsEl.value, 10);
    setRounds(k0 || 5);
    setSoundBtn();
    newStructures();
    updateStatus();
    requestAnimationFrame(draw);
  };

  init();
})();
