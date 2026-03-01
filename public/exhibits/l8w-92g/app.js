(() => {
  "use strict";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;

  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function fmt(n, digits = 2) {
    return Number.isFinite(n) ? n.toFixed(digits) : "0.00";
  }

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

  const el = {
    statusLine: document.getElementById("statusLine"),
    axSym: document.getElementById("axSym"),
    axAntiSym: document.getElementById("axAntiSym"),
    axTrans: document.getElementById("axTrans"),
    axAcyc: document.getElementById("axAcyc"),
    nPoints: document.getElementById("nPoints"),
    nPointsVal: document.getElementById("nPointsVal"),
    range: document.getElementById("range"),
    rangeVal: document.getElementById("rangeVal"),
    cut: document.getElementById("cut"),
    cutVal: document.getElementById("cutVal"),
    autotune: document.getElementById("autotune"),
    manualControls: document.getElementById("manualControls"),
    angle: document.getElementById("angle"),
    angleVal: document.getElementById("angleVal"),
    bias: document.getElementById("bias"),
    biasVal: document.getElementById("biasVal"),
    reset: document.getElementById("reset"),
    shuffle: document.getElementById("shuffle"),
    freeze: document.getElementById("freeze"),
    sound: document.getElementById("sound"),
    tensionFill: document.getElementById("tensionFill"),
    tensionVal: document.getElementById("tensionVal"),
    scores: document.getElementById("scores"),
    stageHelp: document.getElementById("stageHelp"),
  };

  let dpr = 1;
  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  }
  new ResizeObserver(resize).observe(canvas);
  window.addEventListener("resize", resize, { passive: true });
  resize();

  const space = {
    padding: 36,
    scale: 0.12,
  };

  const state = {
    seed: Math.floor(Math.random() * 1e9),
    rng: null,
    t: 0,
    frozen: false,
    points: [],
    drag: { id: -1, ox: 0, oy: 0 },
    relation: {
      theta: 20 * (Math.PI / 180),
      bias: 0.9,
      range: 0.72,
      cut: 0.62,
    },
    anneal: {
      temp: 0.18,
      stepTheta: 0.06,
      stepBias: 0.09,
      stepRange: 0.03,
    },
    audio: {
      on: false,
      ctx: null,
      oscA: null,
      oscB: null,
      gain: null,
      filter: null,
      lastUserGestureAt: 0,
    },
    lastEnergy: 0,
    lastScores: null,
    hintUntil: performance.now() + 9000,
  };

  function initRng() {
    state.rng = mulberry32(state.seed);
  }

  function makePoints(n) {
    const pts = [];
    const r = state.rng();
    const jitter = 0.12 + 0.1 * r;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (state.rng() - 0.5) * 0.35;
      const rad = 0.35 + (state.rng() - 0.5) * jitter;
      pts.push({
        x: 0.5 + Math.cos(a) * rad,
        y: 0.52 + Math.sin(a) * rad,
        vx: (state.rng() - 0.5) * 0.02,
        vy: (state.rng() - 0.5) * 0.02,
      });
    }
    return pts;
  }

  function resetAll() {
    initRng();
    state.t = 0;
    state.frozen = false;
    state.drag.id = -1;
    state.relation.theta = ((20 + state.rng() * 70) * Math.PI) / 180;
    state.relation.bias = lerp(0.55, 1.25, state.rng());
    state.relation.range = lerp(0.55, 0.86, state.rng());
    state.relation.cut = parseFloat(el.cut.value);
    state.anneal.temp = 0.18;
    state.points = makePoints(parseInt(el.nPoints.value, 10));
    el.freeze.textContent = "Freeze";
    state.lastEnergy = 0;
    state.lastScores = null;
    state.hintUntil = performance.now() + 9000;
  }

  function shuffle() {
    state.seed = Math.floor(Math.random() * 1e9);
    resetAll();
  }

  initRng();
  state.points = makePoints(parseInt(el.nPoints.value, 10));

  function relDir(theta) {
    return { x: Math.cos(theta), y: Math.sin(theta) };
  }

  function sigmoid(x) {
    if (x > 12) return 0.999994;
    if (x < -12) return 0.000006;
    return 1 / (1 + Math.exp(-x));
  }

  function computeMatrix(theta, bias, range) {
    const pts = state.points;
    const n = pts.length;
    const dir = relDir(theta);
    const W = new Float32Array(n * n);
    for (let i = 0; i < n; i++) {
      W[i * n + i] = 1;
    }
    for (let i = 0; i < n; i++) {
      const pi = pts[i];
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const pj = pts[j];
        const dx = pj.x - pi.x;
        const dy = pj.y - pi.y;
        const d = Math.hypot(dx, dy) + 1e-9;
        const ux = dx / d;
        const uy = dy / d;
        const dot = ux * dir.x + uy * dir.y;
        const x = (range - d) / space.scale + bias * dot;
        W[i * n + j] = sigmoid(x);
      }
    }
    return W;
  }

  function axEnergy(W, theta, bias, range) {
    const pts = state.points;
    const n = pts.length;
    const useSym = el.axSym.checked;
    const useAnti = el.axAntiSym.checked;
    const useTrans = el.axTrans.checked;
    const useAcyc = el.axAcyc.checked;

    let e = 0;

    if (useSym || useAnti) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const wij = W[i * n + j];
          const wji = W[j * n + i];
          if (useSym) {
            const d = wij - wji;
            e += d * d;
          }
          if (useAnti) {
            e += wij * wji;
          }
        }
      }
    }

    if (useTrans) {
      const samples = Math.min(900, n * n * 2);
      for (let s = 0; s < samples; s++) {
        const i = (state.rng() * n) | 0;
        let j = (state.rng() * n) | 0;
        let k = (state.rng() * n) | 0;
        if (j === i) j = (j + 1) % n;
        if (k === i || k === j) k = (k + 2) % n;
        const wij = W[i * n + j];
        const wjk = W[j * n + k];
        const wik = W[i * n + k];
        const m = Math.min(wij, wjk);
        const t = m - wik;
        if (t > 0) e += t * t * 1.4;
      }
    }

    if (useAcyc) {
      const samples = Math.min(700, n * n * 2);
      for (let s = 0; s < samples; s++) {
        const i = (state.rng() * n) | 0;
        let j = (state.rng() * n) | 0;
        let k = (state.rng() * n) | 0;
        if (j === i) j = (j + 1) % n;
        if (k === i || k === j) k = (k + 2) % n;
        e += W[i * n + j] * W[j * n + k] * W[k * n + i] * 0.8;
      }
    }

    const dir = relDir(theta);
    e += 0.12 * bias * bias;
    e += 0.05 * (range - 0.74) * (range - 0.74);
    e += 0.012 * (dir.x * 0.3 + dir.y * 0.4) * (dir.x * 0.3 + dir.y * 0.4);
    e += 0.002 * pts.length;

    return e / (n + 6);
  }

  function scoresFromMatrix(W) {
    const n = state.points.length;
    const useSym = el.axSym.checked;
    const useAnti = el.axAntiSym.checked;
    const useTrans = el.axTrans.checked;
    const useAcyc = el.axAcyc.checked;

    let sym = 0;
    let anti = 0;
    let pairs = 0;

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const wij = W[i * n + j];
        const wji = W[j * n + i];
        const d = wij - wji;
        sym += d * d;
        anti += wij * wji;
        pairs++;
      }
    }
    sym = pairs ? Math.sqrt(sym / pairs) : 0;
    anti = pairs ? anti / pairs : 0;

    let trans = 0;
    let transCount = 0;
    if (useTrans) {
      const samples = Math.min(700, n * n);
      for (let s = 0; s < samples; s++) {
        const i = (state.rng() * n) | 0;
        let j = (state.rng() * n) | 0;
        let k = (state.rng() * n) | 0;
        if (j === i) j = (j + 1) % n;
        if (k === i || k === j) k = (k + 2) % n;
        const wij = W[i * n + j];
        const wjk = W[j * n + k];
        const wik = W[i * n + k];
        const t = Math.max(0, Math.min(wij, wjk) - wik);
        trans += t;
        transCount++;
      }
      trans = transCount ? trans / transCount : 0;
    }

    let cyc = 0;
    let cycCount = 0;
    if (useAcyc) {
      const samples = Math.min(500, n * n);
      for (let s = 0; s < samples; s++) {
        const i = (state.rng() * n) | 0;
        let j = (state.rng() * n) | 0;
        let k = (state.rng() * n) | 0;
        if (j === i) j = (j + 1) % n;
        if (k === i || k === j) k = (k + 2) % n;
        cyc += W[i * n + j] * W[j * n + k] * W[k * n + i];
        cycCount++;
      }
      cyc = cycCount ? cyc / cycCount : 0;
    }

    const scoreSym = 1 - clamp(sym / 0.35, 0, 1);
    const scoreAnti = 1 - clamp(anti / 0.55, 0, 1);
    const scoreTrans = 1 - clamp(trans / 0.35, 0, 1);
    const scoreCyc = 1 - clamp(cyc / 0.35, 0, 1);

    return {
      sym: useSym ? scoreSym : null,
      antisym: useAnti ? scoreAnti : null,
      trans: useTrans ? scoreTrans : null,
      acyc: useAcyc ? scoreCyc : null,
      raw: { sym, anti, trans, cyc },
    };
  }

  function drawArrow(x1, y1, x2, y2, w, color, alpha) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const d = Math.hypot(dx, dy);
    if (d < 2) return;
    const ux = dx / d;
    const uy = dy / d;
    const pad = 12 * dpr;
    const sx = x1 + ux * pad;
    const sy = y1 + uy * pad;
    const ex = x2 - ux * pad;
    const ey = y2 - uy * pad;

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = (0.7 + 1.7 * w) * dpr;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const ah = (6 + 7 * w) * dpr;
    const aw = (5 + 5 * w) * dpr;
    const nx = -uy;
    const ny = ux;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - ux * ah + nx * aw, ey - uy * ah + ny * aw);
    ctx.lineTo(ex - ux * ah - nx * aw, ey - uy * ah - ny * aw);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function toPx(p) {
    const w = canvas.width;
    const h = canvas.height;
    const pad = space.padding * dpr;
    const x = pad + p.x * (w - 2 * pad);
    const y = pad + p.y * (h - 2 * pad);
    return { x, y };
  }

  function fromPx(x, y) {
    const w = canvas.width;
    const h = canvas.height;
    const pad = space.padding * dpr;
    const nx = clamp((x - pad) / (w - 2 * pad), 0, 1);
    const ny = clamp((y - pad) / (h - 2 * pad), 0, 1);
    return { x: nx, y: ny };
  }

  function pickPoint(px, py) {
    const pts = state.points;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const q = toPx(pts[i]);
      const dx = q.x - px;
      const dy = q.y - py;
      const d = Math.hypot(dx, dy);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const hit = bestD < 16 * dpr;
    return hit ? best : -1;
  }

  function pointerPos(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * dpr,
      y: (e.clientY - r.top) * dpr,
    };
  }

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      canvas.setPointerCapture(e.pointerId);
      const p = pointerPos(e);
      const id = pickPoint(p.x, p.y);
      state.drag.id = id;
      if (id >= 0) {
        const q = toPx(state.points[id]);
        state.drag.ox = q.x - p.x;
        state.drag.oy = q.y - p.y;
      }
      state.hintUntil = performance.now() + 2500;
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (state.drag.id < 0) return;
      const p = pointerPos(e);
      const x = p.x + state.drag.ox;
      const y = p.y + state.drag.oy;
      const n = fromPx(x, y);
      const pt = state.points[state.drag.id];
      pt.x = n.x;
      pt.y = n.y;
      pt.vx *= 0.2;
      pt.vy *= 0.2;
      state.hintUntil = performance.now() + 2500;
    },
    { passive: true },
  );

  canvas.addEventListener(
    "pointerup",
    () => {
      state.drag.id = -1;
    },
    { passive: true },
  );

  function setManualVisibility() {
    el.manualControls.style.display = el.autotune.checked ? "none" : "block";
  }

  function syncUI() {
    el.nPointsVal.textContent = String(el.nPoints.value);
    el.rangeVal.textContent = fmt(parseFloat(el.range.value), 2);
    el.cutVal.textContent = fmt(parseFloat(el.cut.value), 2);
    el.angleVal.textContent = `${parseInt(el.angle.value, 10)}°`;
    el.biasVal.textContent = fmt(parseFloat(el.bias.value), 2);
    setManualVisibility();
  }

  function onControlsChanged() {
    state.relation.range = parseFloat(el.range.value);
    state.relation.cut = parseFloat(el.cut.value);
    if (!el.autotune.checked) {
      state.relation.theta = (parseFloat(el.angle.value) * Math.PI) / 180;
      state.relation.bias = parseFloat(el.bias.value);
    }
    syncUI();
  }

  el.autotune.addEventListener("input", () => {
    state.hintUntil = performance.now() + 4000;
    if (!el.autotune.checked) {
      el.angle.value = String(Math.round((state.relation.theta * 180) / Math.PI) % 360);
      el.bias.value = String(state.relation.bias);
    }
    onControlsChanged();
  });

  for (const k of ["axSym", "axAntiSym", "axTrans", "axAcyc", "range", "cut", "angle", "bias"]) {
    el[k].addEventListener("input", () => {
      state.hintUntil = performance.now() + 4000;
      onControlsChanged();
    });
  }

  el.nPoints.addEventListener("input", () => {
    state.hintUntil = performance.now() + 4000;
    el.nPointsVal.textContent = String(el.nPoints.value);
  });

  el.nPoints.addEventListener("change", () => {
    state.hintUntil = performance.now() + 4000;
    const n = parseInt(el.nPoints.value, 10);
    state.points = makePoints(n);
  });

  el.reset.addEventListener("click", () => {
    state.seed = Math.floor(Math.random() * 1e9);
    resetAll();
    onControlsChanged();
  });

  el.shuffle.addEventListener("click", () => {
    shuffle();
    onControlsChanged();
  });

  el.freeze.addEventListener("click", () => {
    state.frozen = !state.frozen;
    el.freeze.textContent = state.frozen ? "Unfreeze" : "Freeze";
    state.hintUntil = performance.now() + 4000;
  });

  function audioStop() {
    const a = state.audio;
    if (!a.ctx) return;
    try {
      a.oscA?.stop();
      a.oscB?.stop();
    } catch {
      // ignore
    }
    a.oscA = null;
    a.oscB = null;
    a.gain = null;
    a.filter = null;
    a.on = false;
    el.sound.textContent = "Sound: off";
  }

  function audioStart() {
    const a = state.audio;
    if (a.on) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    a.ctx = a.ctx || new AC();
    if (a.ctx.state === "suspended") a.ctx.resume();

    const filter = a.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    filter.Q.value = 0.8;

    const gain = a.ctx.createGain();
    gain.gain.value = 0.0001;

    const oscA = a.ctx.createOscillator();
    oscA.type = "sine";
    oscA.frequency.value = 150;

    const oscB = a.ctx.createOscillator();
    oscB.type = "triangle";
    oscB.frequency.value = 223;

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(gain);
    gain.connect(a.ctx.destination);
    oscA.start();
    oscB.start();

    a.filter = filter;
    a.gain = gain;
    a.oscA = oscA;
    a.oscB = oscB;
    a.on = true;
    el.sound.textContent = "Sound: on";
  }

  el.sound.addEventListener("click", () => {
    state.audio.lastUserGestureAt = performance.now();
    if (state.audio.on) audioStop();
    else audioStart();
  });

  function physics(dt) {
    const pts = state.points;
    const n = pts.length;
    const repel = 0.0032;
    const centerPull = 0.007;
    const damp = 0.965;

    for (let i = 0; i < n; i++) {
      const p = pts[i];
      let fx = (0.5 - p.x) * centerPull;
      let fy = (0.52 - p.y) * centerPull;

      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const q = pts[j];
        const dx = p.x - q.x;
        const dy = p.y - q.y;
        const d2 = dx * dx + dy * dy + 0.0005;
        const inv = 1 / d2;
        fx += dx * inv * repel;
        fy += dy * inv * repel;
      }

      p.vx = (p.vx + fx * dt) * damp;
      p.vy = (p.vy + fy * dt) * damp;

      if (state.drag.id === i) {
        p.vx *= 0.15;
        p.vy *= 0.15;
      }
    }

    for (let i = 0; i < n; i++) {
      const p = pts[i];
      p.x = clamp(p.x + p.vx * dt, 0.02, 0.98);
      p.y = clamp(p.y + p.vy * dt, 0.02, 0.98);
    }
  }

  function autotuneStep() {
    if (!el.autotune.checked) return;
    const r = state.relation;
    const a = state.anneal;

    const baseW = computeMatrix(r.theta, r.bias, r.range);
    const baseE = axEnergy(baseW, r.theta, r.bias, r.range);

    const t = a.temp;
    const propose = () => {
      const theta = r.theta + (state.rng() - 0.5) * a.stepTheta;
      const bias = clamp(r.bias + (state.rng() - 0.5) * a.stepBias, -2, 2);
      const range = clamp(r.range + (state.rng() - 0.5) * a.stepRange, 0.25, 1.15);
      return { theta, bias, range };
    };

    let best = { theta: r.theta, bias: r.bias, range: r.range };
    let bestE = baseE;

    const tries = 4;
    for (let i = 0; i < tries; i++) {
      const p = propose();
      const W = computeMatrix(p.theta, p.bias, p.range);
      const e = axEnergy(W, p.theta, p.bias, p.range);
      const improve = e < bestE;
      const accept = improve || Math.exp((bestE - e) / Math.max(1e-6, t)) > state.rng();
      if (accept) {
        best = p;
        bestE = e;
      }
    }

    r.theta = best.theta;
    r.bias = best.bias;
    r.range = best.range;

    el.range.value = String(r.range);
    el.rangeVal.textContent = fmt(r.range, 2);

    a.temp = Math.max(0.03, a.temp * 0.994);
  }

  function render(W, energy, scores) {
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = "#070a0f";
    ctx.fillRect(0, 0, w, h);

    const pad = space.padding * dpr;
    ctx.save();
    ctx.translate(pad, pad);
    ctx.scale(w - 2 * pad, h - 2 * pad);

    ctx.globalAlpha = 1;
    ctx.lineWidth = 1 / Math.min(w, h);
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.beginPath();
    ctx.rect(0, 0, 1, 1);
    ctx.stroke();

    ctx.restore();

    const n = state.points.length;
    const cut = state.relation.cut;

    const cA = "rgba(134,167,255,0.9)";
    const cB = "rgba(235,143,196,0.85)";
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const wij = W[i * n + j];
        if (wij < cut) continue;
        const pi = toPx(state.points[i]);
        const pj = toPx(state.points[j]);
        const mix = clamp((wij - cut) / (1 - cut), 0, 1);
        const col = mix < 0.55 ? cA : cB;
        const a = 0.06 + 0.34 * mix;
        drawArrow(pi.x, pi.y, pj.x, pj.y, mix, col, a);
      }
    }

    const dir = relDir(state.relation.theta);
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = "rgba(233,238,247,0.18)";
    ctx.lineWidth = 1.25 * dpr;
    const cx = canvas.width * 0.5;
    const cy = canvas.height * 0.12;
    const len = Math.min(canvas.width, canvas.height) * 0.07;
    ctx.beginPath();
    ctx.moveTo(cx - dir.x * len, cy - dir.y * len);
    ctx.lineTo(cx + dir.x * len, cy + dir.y * len);
    ctx.stroke();
    drawArrow(cx - dir.x * len, cy - dir.y * len, cx + dir.x * len, cy + dir.y * len, 0.9, "rgba(233,238,247,0.22)", 0.9);
    ctx.globalAlpha = 1;

    for (let i = 0; i < n; i++) {
      const p = toPx(state.points[i]);
      const hot = state.drag.id === i;
      const r = (7.2 + (hot ? 2.3 : 0)) * dpr;

      ctx.fillStyle = hot ? "rgba(255,255,255,0.92)" : "rgba(233,238,247,0.86)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = hot ? "rgba(235,143,196,0.9)" : "rgba(134,167,255,0.5)";
      ctx.lineWidth = (1.1 + (hot ? 0.7 : 0)) * dpr;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 2.8 * dpr, 0, TAU);
      ctx.stroke();

      const label = String.fromCharCode(65 + (i % 26));
      ctx.font = `${Math.max(10, 11 * dpr)}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
      ctx.fillStyle = "rgba(7,10,15,0.78)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, p.x, p.y + 0.5 * dpr);
    }

    const now = performance.now();
    const showHint = now < state.hintUntil;
    el.stageHelp.style.opacity = showHint ? "1" : "0";
    el.stageHelp.style.pointerEvents = "none";
    el.stageHelp.style.transition = "opacity 320ms ease";

    const theory = [
      el.axSym.checked ? "Sym" : null,
      el.axAntiSym.checked ? "Anti" : null,
      el.axTrans.checked ? "Trans" : null,
      el.axAcyc.checked ? "Acyc" : null,
    ]
      .filter(Boolean)
      .join(", ");

    const angleDeg = (((state.relation.theta * 180) / Math.PI) % 360 + 360) % 360;
    el.statusLine.textContent = `Theory: ${theory || "none"}   Angle: ${Math.round(angleDeg)}°   Bias: ${fmt(
      state.relation.bias,
      2,
    )}`;

    const tension = clamp(energy / 2.2, 0, 1);
    el.tensionFill.style.width = `${Math.round(100 * (1 - tension))}%`;
    el.tensionVal.textContent = fmt(energy, 3);

    const rows = [];
    if (scores.sym !== null) rows.push({ name: "Symmetry", v: scores.sym });
    if (scores.antisym !== null) rows.push({ name: "Antisymmetry", v: scores.antisym });
    if (scores.trans !== null) rows.push({ name: "Transitivity", v: scores.trans });
    if (scores.acyc !== null) rows.push({ name: "Acyclic", v: scores.acyc });
    el.scores.innerHTML = rows
      .map((r) => {
        const pct = Math.round(r.v * 100);
        return `<div class="scoreRow"><div class="scoreName">${r.name}</div><div class="scoreVal">${pct}%</div></div>`;
      })
      .join("");

    if (state.audio.on && state.audio.ctx && state.audio.gain && state.audio.filter) {
      const a = state.audio;
      const e = clamp(energy / 1.7, 0, 1);
      const g = 0.001 + 0.022 * (1 - e) * (1 - e);
      const f = 420 + 1100 * (1 - e);
      const nowT = a.ctx.currentTime;
      a.gain.gain.setTargetAtTime(g, nowT, 0.05);
      a.filter.frequency.setTargetAtTime(f, nowT, 0.05);
      if (a.oscA && a.oscB) {
        a.oscA.frequency.setTargetAtTime(120 + 140 * (1 - e), nowT, 0.07);
        a.oscB.frequency.setTargetAtTime(170 + 260 * (1 - e), nowT, 0.07);
      }
    }
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.045, (now - last) / 1000);
    last = now;

    if (!state.frozen) {
      physics(dt * 60);
      autotuneStep();
    }

    const r = state.relation;
    const W = computeMatrix(r.theta, r.bias, r.range);
    const energy = axEnergy(W, r.theta, r.bias, r.range);
    const scores = scoresFromMatrix(W);
    state.lastEnergy = energy;
    state.lastScores = scores;

    if (!el.autotune.checked) {
      el.angle.value = String(Math.round((((r.theta * 180) / Math.PI) % 360 + 360) % 360));
      el.bias.value = String(r.bias);
      el.angleVal.textContent = `${parseInt(el.angle.value, 10)}°`;
      el.biasVal.textContent = fmt(parseFloat(el.bias.value), 2);
    } else {
      el.biasVal.textContent = fmt(r.bias, 2);
    }

    render(W, energy, scores);
    requestAnimationFrame(frame);
  }

  syncUI();
  onControlsChanged();
  requestAnimationFrame(frame);
})();

