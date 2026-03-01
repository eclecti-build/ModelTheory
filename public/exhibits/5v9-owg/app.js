(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const canvas = $("#c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const ui = {
    axReflexive: $("#ax-reflexive"),
    axSymmetric: $("#ax-symmetric"),
    axTransitive: $("#ax-transitive"),
    randomize: $("#randomize"),
    clear: $("#clear"),
    sound: $("#sound"),
    status: $("#status"),
    sentences: $("#sentences"),
    panel: document.querySelector(".panel"),
    hint: $("#hint"),
  };

  const STORAGE_KEY = "mt.exhibit.5v9-owg.v1";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hypot = Math.hypot;

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash32(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  const now = () => performance.now();

  const state = {
    w: 1,
    h: 1,
    dpr: 1,
    points: [],
    nextId: 1,
    draggingId: null,
    hoverId: null,
    dragOffset: { x: 0, y: 0 },
    lastFrameT: now(),
    lastRelationT: 0,
    rawBits: null,
    bits: null,
    addedBits: null,
    lastAddedCount: 0,
    seed: hash32("5v9-owg"),
    opts: {
      reflexive: false,
      symmetric: false,
      transitive: false,
      sound: false,
      panelHidden: false,
    },
  };

  const MAX_N = 56;
  const EDGE_K = 3;
  const RELATION_PERIOD_MS = 160;
  const SAVE_PERIOD_MS = 1000;

  let audio = null;
  let lastSaveAt = 0;

  function makeAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    const ac = new AudioCtx();
    const master = ac.createGain();
    master.gain.value = 0.16;
    master.connect(ac.destination);
    return {
      ac,
      master,
      ping(freq, durMs, gain) {
        const t0 = ac.currentTime;
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0001, gain), t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + durMs / 1000);
        o.connect(g);
        g.connect(master);
        o.start(t0);
        o.stop(t0 + durMs / 1000 + 0.02);
      },
    };
  }

  function setPressed(btn, pressed) {
    btn.setAttribute("aria-pressed", pressed ? "true" : "false");
  }

  function updatePanelVisibility() {
    ui.panel.classList.toggle("hidden", !!state.opts.panelHidden);
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = clamp(window.devicePixelRatio || 1, 1, 3);
    state.w = Math.max(1, Math.floor(r.width));
    state.h = Math.max(1, Math.floor(r.height));
    state.dpr = dpr;
    canvas.width = Math.max(1, Math.floor(state.w * dpr));
    canvas.height = Math.max(1, Math.floor(state.h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function pickPoint(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const p of state.points) {
      const d = hypot(p.x - x, p.y - y);
      if (d < p.r + 7 && d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  function addPoint(x, y) {
    if (state.points.length >= MAX_N) return;
    const rng = mulberry32(state.seed ^ (state.nextId * 2654435761));
    const p = {
      id: state.nextId++,
      x: clamp(x, 18, state.w - 18),
      y: clamp(y, 18, state.h - 18),
      vx: (rng() - 0.5) * 80,
      vy: (rng() - 0.5) * 80,
      r: 9 + rng() * 4,
      phi: rng() * Math.PI * 2,
      spin: (rng() - 0.5) * 0.9,
    };
    state.points.push(p);
  }

  function removePoint(id) {
    state.points = state.points.filter((p) => p.id !== id);
  }

  function clearAll() {
    state.points = [];
    state.draggingId = null;
    state.hoverId = null;
    state.rawBits = null;
    state.bits = null;
    state.addedBits = null;
  }

  function randomize(seedExtra = 0) {
    const rng = mulberry32((state.seed ^ 0x9e3779b9) + seedExtra);
    const n = clamp(state.points.length || 14, 0, MAX_N);
    state.points = [];
    state.nextId = 1;
    for (let i = 0; i < n; i++) {
      addPoint(40 + rng() * (state.w - 80), 40 + rng() * (state.h - 80));
    }
  }

  function ensureBits(n) {
    const words = Math.ceil(n / 32);
    const len = words * n;
    if (!state.rawBits || state.rawBits.length !== len) state.rawBits = new Uint32Array(len);
    if (!state.bits || state.bits.length !== len) state.bits = new Uint32Array(len);
    if (!state.addedBits || state.addedBits.length !== len) state.addedBits = new Uint32Array(len);
    return { words, len };
  }

  function rowOffset(i, words) {
    return i * words;
  }

  function getBit(bits, words, i, j) {
    const off = rowOffset(i, words) + (j >>> 5);
    return (bits[off] >>> (j & 31)) & 1;
  }

  function setBit(bits, words, i, j) {
    const off = rowOffset(i, words) + (j >>> 5);
    bits[off] |= 1 << (j & 31);
  }

  function clearBits(bits) {
    bits.fill(0);
  }

  function copyBits(dst, src) {
    dst.set(src);
  }

  function andNotBits(dst, a, b) {
    for (let i = 0; i < dst.length; i++) dst[i] = a[i] & ~b[i];
  }

  function countBits(bits) {
    let c = 0;
    for (let i = 0; i < bits.length; i++) {
      c += popcnt32(bits[i]);
    }
    return c;
  }

  function popcnt32(x) {
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }

  function baseRelation(tMs) {
    const n = state.points.length;
    const { words } = ensureBits(n);
    clearBits(state.rawBits);
    if (n === 0) return;

    const t = tMs * 0.001;
    for (let i = 0; i < n; i++) {
      const pi = state.points[i];
      const scored = [];
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const pj = state.points[j];
        const dx = pj.x - pi.x;
        const dy = pj.y - pi.y;
        const d = hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        const wave = Math.sin(ang * 2.0 + pi.phi + t * (0.8 + pi.spin * 0.6));
        const score = (1 / (14 + d)) + 0.08 * wave;
        scored.push([score, j, d]);
      }
      scored.sort((a, b) => b[0] - a[0]);
      const k = Math.min(EDGE_K, scored.length);
      for (let s = 0; s < k; s++) {
        setBit(state.rawBits, words, i, scored[s][1]);
      }
    }
  }

  function enforceAxioms() {
    const n = state.points.length;
    const { words } = ensureBits(n);

    copyBits(state.bits, state.rawBits);

    if (state.opts.reflexive) {
      for (let i = 0; i < n; i++) setBit(state.bits, words, i, i);
    }

    if (state.opts.symmetric) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          if (getBit(state.bits, words, i, j)) setBit(state.bits, words, j, i);
        }
      }
    }

    if (state.opts.transitive) {
      // Warshall using bitsets: if i reaches k, then i reaches everything k reaches.
      for (let k = 0; k < n; k++) {
        const rowK = rowOffset(k, words);
        for (let i = 0; i < n; i++) {
          if (!getBit(state.bits, words, i, k)) continue;
          const rowI = rowOffset(i, words);
          for (let w = 0; w < words; w++) state.bits[rowI + w] |= state.bits[rowK + w];
        }
      }
    }

    andNotBits(state.addedBits, state.bits, state.rawBits);
  }

  function evalSentences() {
    const n = state.points.length;
    const { words } = ensureBits(n);
    const R = (i, j) => !!getBit(state.bits, words, i, j);

    const out = [];

    const allReflexive = () => {
      for (let i = 0; i < n; i++) if (!R(i, i)) return false;
      return true;
    };

    const allIrreflexive = () => {
      for (let i = 0; i < n; i++) if (R(i, i)) return false;
      return true;
    };

    const allSymmetric = () => {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (R(i, j) && !R(j, i)) return false;
        }
      }
      return true;
    };

    const allAntisymmetric = () => {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i !== j && R(i, j) && R(j, i)) return false;
        }
      }
      return true;
    };

    const allTransitive = () => {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (!R(i, j)) continue;
          for (let k = 0; k < n; k++) {
            if (R(j, k) && !R(i, k)) return false;
          }
        }
      }
      return true;
    };

    const totalOnDistinct = () => {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          if (!(R(i, j) || R(j, i))) return false;
        }
      }
      return true;
    };

    const noTwoCycles = () => {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          if (R(i, j) && R(j, i)) return false;
        }
      }
      return true;
    };

    out.push({
      ok: n === 0 ? true : allReflexive(),
      formula: "forall x  R(x,x)",
      meaning: "Every element relates to itself.",
    });
    out.push({
      ok: n === 0 ? true : allIrreflexive(),
      formula: "forall x  not R(x,x)",
      meaning: "No element relates to itself.",
    });
    out.push({
      ok: n === 0 ? true : allSymmetric(),
      formula: "forall x y  (R(x,y) -> R(y,x))",
      meaning: "If x points to y, y points to x.",
    });
    out.push({
      ok: n === 0 ? true : allAntisymmetric(),
      formula: "forall x y  ((R(x,y) and R(y,x)) -> x=y)",
      meaning: "Two way edges only happen on the diagonal.",
    });
    out.push({
      ok: n === 0 ? true : allTransitive(),
      formula: "forall x y z  ((R(x,y) and R(y,z)) -> R(x,z))",
      meaning: "Paths of length two are shortcuts.",
    });
    out.push({
      ok: n <= 1 ? true : totalOnDistinct(),
      formula: "forall x y  (x!=y -> (R(x,y) or R(y,x)))",
      meaning: "Every pair has at least one direction.",
    });
    out.push({
      ok: n <= 1 ? true : noTwoCycles(),
      formula: "forall x y  (x!=y -> not (R(x,y) and R(y,x)))",
      meaning: "No two element cycles.",
    });

    return out;
  }

  function renderSentences(items) {
    ui.sentences.innerHTML = "";
    for (const it of items) {
      const row = document.createElement("div");
      row.className = "row";
      const dot = document.createElement("div");
      dot.className = "dot " + (it.ok ? "good" : "bad");
      const text = document.createElement("div");
      const formula = document.createElement("div");
      formula.className = "formula";
      formula.textContent = it.formula;
      const meaning = document.createElement("div");
      meaning.className = "meaning";
      meaning.textContent = it.meaning;
      text.appendChild(formula);
      text.appendChild(meaning);
      row.appendChild(dot);
      row.appendChild(text);
      ui.sentences.appendChild(row);
    }
  }

  function drawArrow(x1, y1, x2, y2, alpha, isAdded) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const d = hypot(dx, dy);
    if (d < 1) return;

    const ux = dx / d;
    const uy = dy / d;
    const inset = 12;
    const ax1 = x1 + ux * inset;
    const ay1 = y1 + uy * inset;
    const ax2 = x2 - ux * inset;
    const ay2 = y2 - uy * inset;

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = isAdded ? "rgba(170, 210, 255, 0.38)" : "rgba(170, 210, 255, 0.22)";
    ctx.lineWidth = isAdded ? 1.35 : 1.0;
    ctx.beginPath();
    ctx.moveTo(ax1, ay1);
    ctx.lineTo(ax2, ay2);
    ctx.stroke();

    const head = 7;
    const leftX = -uy;
    const leftY = ux;
    ctx.fillStyle = isAdded ? "rgba(170, 210, 255, 0.50)" : "rgba(170, 210, 255, 0.30)";
    ctx.beginPath();
    ctx.moveTo(ax2, ay2);
    ctx.lineTo(ax2 - ux * head + leftX * (head * 0.7), ay2 - uy * head + leftY * (head * 0.7));
    ctx.lineTo(ax2 - ux * head - leftX * (head * 0.7), ay2 - uy * head - leftY * (head * 0.7));
    ctx.closePath();
    ctx.fill();
  }

  function draw() {
    const t = now();
    const dt = Math.min(0.034, (t - state.lastFrameT) / 1000);
    state.lastFrameT = t;

    // Integrate motion.
    for (const p of state.points) {
      if (p.id === state.draggingId) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.992;
      p.vy *= 0.992;
      p.phi += p.spin * dt;

      const pad = 16;
      if (p.x < pad) {
        p.x = pad;
        p.vx = Math.abs(p.vx) * 0.95;
      }
      if (p.x > state.w - pad) {
        p.x = state.w - pad;
        p.vx = -Math.abs(p.vx) * 0.95;
      }
      if (p.y < pad) {
        p.y = pad;
        p.vy = Math.abs(p.vy) * 0.95;
      }
      if (p.y > state.h - pad) {
        p.y = state.h - pad;
        p.vy = -Math.abs(p.vy) * 0.95;
      }
    }

    // Update relation at a lower rate for stability.
    if (t - state.lastRelationT >= RELATION_PERIOD_MS) {
      state.lastRelationT = t;
      baseRelation(t);
      enforceAxioms();
      renderSentences(evalSentences());

      const addedCount = state.addedBits ? countBits(state.addedBits) : 0;
      if (state.opts.sound && audio && addedCount > state.lastAddedCount) {
        const diff = Math.min(12, addedCount - state.lastAddedCount);
        audio.ping(260 + diff * 18, 70, 0.02 + diff * 0.003);
      }
      state.lastAddedCount = addedCount;
    }

    // Background.
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#0b0f17";
    ctx.fillRect(0, 0, state.w, state.h);

    // Soft grid glow.
    const g = ctx.createRadialGradient(state.w * 0.35, state.h * 0.25, 0, state.w * 0.35, state.h * 0.25, Math.max(state.w, state.h));
    g.addColorStop(0, "rgba(85, 160, 255, 0.10)");
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, state.w, state.h);

    // Edges.
    const n = state.points.length;
    if (n > 0 && state.bits && state.rawBits && state.addedBits) {
      const { words } = ensureBits(n);
      for (let i = 0; i < n; i++) {
        const pi = state.points[i];
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const raw = getBit(state.rawBits, words, i, j);
          const added = getBit(state.addedBits, words, i, j);
          if (!raw && !added) continue;
          const pj = state.points[j];
          const alpha = added ? 0.9 : 0.72;
          drawArrow(pi.x, pi.y, pj.x, pj.y, alpha, !!added);
        }
      }

      // Self loops (if present).
      for (let i = 0; i < n; i++) {
        if (!getBit(state.bits, words, i, i)) continue;
        const p = state.points[i];
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = "rgba(170, 210, 255, 0.28)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(p.x + p.r * 0.6, p.y - p.r * 0.6, p.r + 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Nodes.
    for (const p of state.points) {
      const isDrag = p.id === state.draggingId;
      const isHover = p.id === state.hoverId;

      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(245, 250, 255, 0.90)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = isDrag ? 0.9 : isHover ? 0.7 : 0.55;
      ctx.strokeStyle = isDrag ? "rgba(130, 255, 195, 0.75)" : "rgba(120, 200, 255, 0.55)";
      ctx.lineWidth = isDrag ? 2.0 : 1.35;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 4.2, 0, Math.PI * 2);
      ctx.stroke();

      // Tiny id tick for visual variety.
      const a = (p.id * 0.9) % (Math.PI * 2);
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = "rgba(10, 15, 25, 0.75)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(a) * (p.r - 2), p.y + Math.sin(a) * (p.r - 2));
      ctx.lineTo(p.x + Math.cos(a) * (p.r + 2), p.y + Math.sin(a) * (p.r + 2));
      ctx.stroke();
    }

    // Status.
    const nLabel = `${state.points.length} element${state.points.length === 1 ? "" : "s"}`;
    let extra = "";
    if (state.bits && state.rawBits && state.addedBits && state.points.length > 0) {
      const n2 = state.points.length;
      const total = n2 * n2;
      const rawCount = countBits(state.rawBits);
      const addedCount = countBits(state.addedBits);
      extra = ` · ${rawCount} raw edges · ${rawCount + addedCount} total edges`;
    }
    ui.status.textContent = nLabel + extra;

    // Save occasionally.
    if (t - lastSaveAt >= SAVE_PERIOD_MS) {
      lastSaveAt = t;
      save();
    }

    requestAnimationFrame(draw);
  }

  function toClientPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function onPointerMove(e) {
    const pos = toClientPos(e);
    if (state.draggingId != null) {
      const p = state.points.find((q) => q.id === state.draggingId);
      if (!p) return;
      p.x = clamp(pos.x + state.dragOffset.x, 16, state.w - 16);
      p.y = clamp(pos.y + state.dragOffset.y, 16, state.h - 16);
      return;
    }
    const hit = pickPoint(pos.x, pos.y);
    state.hoverId = hit ? hit.id : null;
  }

  function onPointerDown(e) {
    canvas.setPointerCapture(e.pointerId);
    const pos = toClientPos(e);
    const hit = pickPoint(pos.x, pos.y);

    if (hit && e.shiftKey) {
      removePoint(hit.id);
      if (state.opts.sound && audio) audio.ping(180, 90, 0.02);
      return;
    }

    if (hit) {
      state.draggingId = hit.id;
      state.dragOffset.x = hit.x - pos.x;
      state.dragOffset.y = hit.y - pos.y;
      hit.vx = 0;
      hit.vy = 0;
      if (state.opts.sound && audio) audio.ping(300, 60, 0.015);
      return;
    }

    addPoint(pos.x, pos.y);
    if (state.opts.sound && audio) audio.ping(340, 70, 0.018);
  }

  function onPointerUp(e) {
    canvas.releasePointerCapture(e.pointerId);
    const id = state.draggingId;
    state.draggingId = null;
    if (id != null) {
      const p = state.points.find((q) => q.id === id);
      if (p) {
        // Give a small push in the direction of the last movement.
        p.vx += (Math.random() - 0.5) * 40;
        p.vy += (Math.random() - 0.5) * 40;
      }
    }
  }

  function toggleOpt(key) {
    state.opts[key] = !state.opts[key];
    return state.opts[key];
  }

  function applyUI() {
    setPressed(ui.axReflexive, state.opts.reflexive);
    setPressed(ui.axSymmetric, state.opts.symmetric);
    setPressed(ui.axTransitive, state.opts.transitive);
    setPressed(ui.sound, state.opts.sound);
    updatePanelVisibility();
  }

  function safeJsonParse(s) {
    try {
      return JSON.parse(s);
    } catch {
      return null;
    }
  }

  function load() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const data = safeJsonParse(raw);
    if (!data || typeof data !== "object") return false;

    const pts = Array.isArray(data.points) ? data.points : [];
    const opts = data.opts && typeof data.opts === "object" ? data.opts : {};

    state.opts.reflexive = !!opts.reflexive;
    state.opts.symmetric = !!opts.symmetric;
    state.opts.transitive = !!opts.transitive;
    state.opts.sound = !!opts.sound;
    state.opts.panelHidden = !!opts.panelHidden;

    state.points = [];
    state.nextId = 1;
    for (const q of pts.slice(0, MAX_N)) {
      if (!q || typeof q !== "object") continue;
      const x = Number(q.x);
      const y = Number(q.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const p = {
        id: state.nextId++,
        x: clamp(x, 16, state.w - 16),
        y: clamp(y, 16, state.h - 16),
        vx: Number.isFinite(q.vx) ? Number(q.vx) : 0,
        vy: Number.isFinite(q.vy) ? Number(q.vy) : 0,
        r: clamp(Number.isFinite(q.r) ? Number(q.r) : 11, 8, 16),
        phi: Number.isFinite(q.phi) ? Number(q.phi) : 0,
        spin: clamp(Number.isFinite(q.spin) ? Number(q.spin) : 0, -1.5, 1.5),
      };
      state.points.push(p);
    }

    return true;
  }

  function save() {
    const data = {
      points: state.points.map((p) => ({
        x: p.x,
        y: p.y,
        vx: p.vx,
        vy: p.vy,
        r: p.r,
        phi: p.phi,
        spin: p.spin,
      })),
      opts: {
        reflexive: state.opts.reflexive,
        symmetric: state.opts.symmetric,
        transitive: state.opts.transitive,
        sound: state.opts.sound,
        panelHidden: state.opts.panelHidden,
      },
      savedAt: Date.now(),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore
    }
  }

  function startSoundIfNeeded() {
    if (!state.opts.sound) return;
    if (!audio) audio = makeAudio();
    if (!audio) return;
    if (audio.ac.state === "suspended") audio.ac.resume().catch(() => {});
  }

  function bindUI() {
    ui.axReflexive.addEventListener("click", () => {
      const v = toggleOpt("reflexive");
      setPressed(ui.axReflexive, v);
      if (state.opts.sound && audio) audio.ping(v ? 420 : 240, 80, 0.02);
    });
    ui.axSymmetric.addEventListener("click", () => {
      const v = toggleOpt("symmetric");
      setPressed(ui.axSymmetric, v);
      if (state.opts.sound && audio) audio.ping(v ? 460 : 230, 80, 0.02);
    });
    ui.axTransitive.addEventListener("click", () => {
      const v = toggleOpt("transitive");
      setPressed(ui.axTransitive, v);
      if (state.opts.sound && audio) audio.ping(v ? 500 : 220, 80, 0.02);
    });
    ui.randomize.addEventListener("click", () => {
      randomize((Math.random() * 1e9) | 0);
      if (state.opts.sound && audio) audio.ping(360, 90, 0.02);
    });
    ui.clear.addEventListener("click", () => {
      clearAll();
      if (state.opts.sound && audio) audio.ping(160, 110, 0.02);
    });
    ui.sound.addEventListener("click", () => {
      const v = toggleOpt("sound");
      setPressed(ui.sound, v);
      if (v) startSoundIfNeeded();
      if (audio) audio.ping(v ? 520 : 200, 90, 0.02);
    });

    window.addEventListener("keydown", (e) => {
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
      const k = e.key.toLowerCase();
      if (k === "r") {
        randomize((Math.random() * 1e9) | 0);
        if (state.opts.sound && audio) audio.ping(360, 90, 0.02);
      } else if (k === "c") {
        clearAll();
        if (state.opts.sound && audio) audio.ping(160, 110, 0.02);
      } else if (k === "1") {
        ui.axReflexive.click();
      } else if (k === "2") {
        ui.axSymmetric.click();
      } else if (k === "3") {
        ui.axTransitive.click();
      } else if (k === "s") {
        ui.sound.click();
      } else if (k === "h") {
        state.opts.panelHidden = !state.opts.panelHidden;
        updatePanelVisibility();
      }
    });

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener(
      "wheel",
      (e) => {
        // Prevent parent scroll when interacting.
        e.preventDefault();
      },
      { passive: false }
    );

    window.addEventListener("resize", () => {
      resize();
    });
  }

  function boot() {
    resize();
    bindUI();

    const loaded = load();
    if (!loaded) randomize(12345);

    applyUI();
    if (state.opts.sound) startSoundIfNeeded();

    // Force initial relation pass so the panel is not empty.
    baseRelation(now());
    enforceAxioms();
    renderSentences(evalSentences());

    requestAnimationFrame(draw);
  }

  boot();
})();
