(() => {
  "use strict";

  const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

  /** @param {number} x */
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

  /** @param {number} a @param {number} b @param {number} t */
  const lerp = (a, b, t) => a + (b - a) * t;

  /** @param {number} a @param {number} b @param {number} t */
  const mix = (a, b, t) => Math.round(lerp(a, b, t));

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));

  const ui = {
    n: /** @type {HTMLInputElement} */ ($("#n")),
    density: /** @type {HTMLInputElement} */ ($("#density")),
    temp: /** @type {HTMLInputElement} */ ($("#temp")),
    speed: /** @type {HTMLInputElement} */ ($("#speed")),

    nV: $("#nV"),
    densityV: $("#densityV"),
    tempV: $("#tempV"),
    speedV: $("#speedV"),

    ax_reflexive: /** @type {HTMLInputElement} */ ($("#ax_reflexive")),
    ax_irreflexive: /** @type {HTMLInputElement} */ ($("#ax_irreflexive")),
    ax_symmetric: /** @type {HTMLInputElement} */ ($("#ax_symmetric")),
    ax_antisymmetric: /** @type {HTMLInputElement} */ ($("#ax_antisymmetric")),
    ax_transitive: /** @type {HTMLInputElement} */ ($("#ax_transitive")),
    ax_total: /** @type {HTMLInputElement} */ ($("#ax_total")),

    toggle: /** @type {HTMLButtonElement} */ ($("#toggle")),
    rand: /** @type {HTMLButtonElement} */ ($("#rand")),
    reseed: /** @type {HTMLButtonElement} */ ($("#reseed")),
    audio: /** @type {HTMLButtonElement} */ ($("#audio")),

    score: $("#score"),
    accepted: $("#accepted"),
    rejected: $("#rejected"),
    violations: $("#violations"),
  };

  const STORE_KEY = "kgm-l5s:axiom-loom:v1";

  /** @type {ReturnType<typeof mulberry32>} */
  let rng = mulberry32((Math.random() * 2 ** 32) >>> 0);

  /** @type {number} */
  let DPR = 1;

  /** @type {number} */
  let N = 12;
  /** @type {Uint8Array} */
  let rel = new Uint8Array(N * N);

  /** @type {Float32Array} */
  let px = new Float32Array(N);
  /** @type {Float32Array} */
  let py = new Float32Array(N);
  /** @type {Float32Array} */
  let vx = new Float32Array(N);
  /** @type {Float32Array} */
  let vy = new Float32Array(N);

  let accepted = 0;
  let rejected = 0;
  let running = true;

  const weights = {
    reflexive: 3,
    irreflexive: 3,
    symmetric: 2,
    antisymmetric: 2,
    transitive: 1,
    total: 1,
  };

  const counts = {
    reflexiveMissing: 0,
    irreflexivePresent: 0,
    symmetricMismatch: 0,
    antisymmetricPairs: 0,
    totalMissing: 0,
    transitiveTriples: 0,
  };

  /** @type {Float32Array} */
  let tension = new Float32Array(N * N);
  /** @type {Float32Array} */
  let ghost = new Float32Array(N * N);

  const audio = {
    enabled: false,
    ctx: /** @type {AudioContext | null} */ (null),
    master: /** @type {GainNode | null} */ (null),
    lastPingAt: 0,
  };

  const idx = (i, j) => i * N + j;
  const get = (i, j) => rel[idx(i, j)];
  const set = (i, j, v) => {
    rel[idx(i, j)] = v ? 1 : 0;
  };

  function reseedRng() {
    rng = mulberry32(((Date.now() ^ ((Math.random() * 2 ** 32) >>> 0)) >>> 0) >>> 0);
  }

  function reseedLayout() {
    const w = canvas.width / DPR;
    const h = canvas.height / DPR;
    const cx = w * 0.62;
    const cy = h * 0.54;
    const R = Math.min(w, h) * 0.28;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + (rng() - 0.5) * 0.2;
      px[i] = cx + Math.cos(a) * R * (0.8 + rng() * 0.4);
      py[i] = cy + Math.sin(a) * R * (0.8 + rng() * 0.4);
      vx[i] = (rng() - 0.5) * 0.5;
      vy[i] = (rng() - 0.5) * 0.5;
    }
  }

  function randomizeRelation(density) {
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) set(i, j, rng() < density ? 1 : 0);
    }
  }

  function recomputeCounts() {
    counts.reflexiveMissing = 0;
    counts.irreflexivePresent = 0;
    counts.symmetricMismatch = 0;
    counts.antisymmetricPairs = 0;
    counts.totalMissing = 0;
    counts.transitiveTriples = 0;

    for (let i = 0; i < N; i++) {
      if (get(i, i) === 0) counts.reflexiveMissing++;
      else counts.irreflexivePresent++;
    }

    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const a = get(i, j);
        const b = get(j, i);
        if ((a ^ b) === 1) counts.symmetricMismatch++;
        if (a === 0 && b === 0) counts.totalMissing++;
        if (a === 1 && b === 1) counts.antisymmetricPairs++;
      }
    }

    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        if (get(i, j) === 0) continue;
        for (let k = 0; k < N; k++) {
          if (get(j, k) === 0) continue;
          if (get(i, k) === 0) counts.transitiveTriples++;
        }
      }
    }
  }

  function scoreFromCounts() {
    let s = 0;
    if (ui.ax_reflexive.checked) s += weights.reflexive * counts.reflexiveMissing;
    if (ui.ax_irreflexive.checked) s += weights.irreflexive * counts.irreflexivePresent;
    if (ui.ax_symmetric.checked) s += weights.symmetric * counts.symmetricMismatch;
    if (ui.ax_antisymmetric.checked) s += weights.antisymmetric * counts.antisymmetricPairs;
    if (ui.ax_total.checked) s += weights.total * counts.totalMissing;
    if (ui.ax_transitive.checked) s += weights.transitive * counts.transitiveTriples;
    return s;
  }

  function deltaCountsForFlip(a, b) {
    const old = get(a, b);
    const neu = old ^ 1;

    let dRef = 0;
    let dIrr = 0;
    let dSym = 0;
    let dAnti = 0;
    let dTot = 0;
    let dTr = 0;

    if (a === b) {
      dRef = old === 0 ? -1 : 1;
      dIrr = old === 1 ? -1 : 1;
    } else {
      const back = get(b, a);
      const beforeSym = old ^ back;
      const afterSym = neu ^ back;
      dSym = (afterSym ? 1 : 0) - (beforeSym ? 1 : 0);

      const beforeAnti = old & back;
      const afterAnti = neu & back;
      dAnti = afterAnti - beforeAnti;

      const beforeTot = old === 0 && back === 0;
      const afterTot = neu === 0 && back === 0;
      dTot = (afterTot ? 1 : 0) - (beforeTot ? 1 : 0);
    }

    const relAt = (i, j, flipped) => {
      if (i === a && j === b) return flipped ? neu : old;
      return get(i, j);
    };
    const viol = (i, j, k, flipped) =>
      relAt(i, j, flipped) === 1 && relAt(j, k, flipped) === 1 && relAt(i, k, flipped) === 0;

    // (a, b, k)
    for (let k = 0; k < N; k++) {
      const before = viol(a, b, k, false) ? 1 : 0;
      const after = viol(a, b, k, true) ? 1 : 0;
      dTr += after - before;
    }

    // (i, a, b), skip (a, a, a) which is already in the first loop when a === b.
    for (let i = 0; i < N; i++) {
      if (a === b && i === a) continue;
      const before = viol(i, a, b, false) ? 1 : 0;
      const after = viol(i, a, b, true) ? 1 : 0;
      dTr += after - before;
    }

    // (a, j, b), skip overlaps with first and second loops.
    for (let j = 0; j < N; j++) {
      if (j === b) continue; // (a, b, b) already in first loop
      if (j === a) continue; // (a, a, b) already in second loop (i === a)
      const before = viol(a, j, b, false) ? 1 : 0;
      const after = viol(a, j, b, true) ? 1 : 0;
      dTr += after - before;
    }

    return { old, neu, dRef, dIrr, dSym, dAnti, dTot, dTr };
  }

  function scoreDeltaForFlip(d) {
    let ds = 0;
    if (ui.ax_reflexive.checked) ds += weights.reflexive * d.dRef;
    if (ui.ax_irreflexive.checked) ds += weights.irreflexive * d.dIrr;
    if (ui.ax_symmetric.checked) ds += weights.symmetric * d.dSym;
    if (ui.ax_antisymmetric.checked) ds += weights.antisymmetric * d.dAnti;
    if (ui.ax_total.checked) ds += weights.total * d.dTot;
    if (ui.ax_transitive.checked) ds += weights.transitive * d.dTr;
    return ds;
  }

  function applyFlip(a, b, d) {
    set(a, b, d.neu);
    counts.reflexiveMissing += d.dRef;
    counts.irreflexivePresent += d.dIrr;
    counts.symmetricMismatch += d.dSym;
    counts.antisymmetricPairs += d.dAnti;
    counts.totalMissing += d.dTot;
    counts.transitiveTriples += d.dTr;
  }

  function recomputeTension() {
    tension = new Float32Array(N * N);
    ghost = new Float32Array(N * N);

    const bumpT = (i, j, v) => {
      tension[idx(i, j)] += v;
    };
    const bumpG = (i, j, v) => {
      ghost[idx(i, j)] += v;
    };

    if (ui.ax_reflexive.checked) {
      for (let i = 0; i < N; i++) {
        if (get(i, i) === 0) {
          bumpG(i, i, 1.0);
          bumpT(i, i, 0.6);
        }
      }
    }
    if (ui.ax_irreflexive.checked) {
      for (let i = 0; i < N; i++) {
        if (get(i, i) === 1) bumpT(i, i, 0.8);
      }
    }
    if (ui.ax_symmetric.checked) {
      for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
          const a = get(i, j);
          const b = get(j, i);
          if ((a ^ b) === 1) {
            bumpT(i, j, 0.6);
            bumpT(j, i, 0.6);
            if (a === 0) bumpG(i, j, 0.5);
            if (b === 0) bumpG(j, i, 0.5);
          }
        }
      }
    }
    if (ui.ax_antisymmetric.checked) {
      for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
          const a = get(i, j);
          const b = get(j, i);
          if (a === 1 && b === 1) {
            bumpT(i, j, 0.9);
            bumpT(j, i, 0.9);
          }
        }
      }
    }
    if (ui.ax_total.checked) {
      for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
          const a = get(i, j);
          const b = get(j, i);
          if (a === 0 && b === 0) {
            bumpG(i, j, 0.7);
            bumpG(j, i, 0.7);
          }
        }
      }
    }
    if (ui.ax_transitive.checked) {
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          if (get(i, j) === 0) continue;
          for (let k = 0; k < N; k++) {
            if (get(j, k) === 0) continue;
            if (get(i, k) === 0) {
              bumpT(i, j, 0.18);
              bumpT(j, k, 0.18);
              bumpG(i, k, 0.32);
            }
          }
        }
      }
    }

    // Normalize a bit so visuals stay legible when counts are huge.
    let maxT = 0;
    let maxG = 0;
    for (let q = 0; q < tension.length; q++) {
      if (tension[q] > maxT) maxT = tension[q];
      if (ghost[q] > maxG) maxG = ghost[q];
    }
    const tScale = maxT > 0 ? 1 / maxT : 1;
    const gScale = maxG > 0 ? 1 / maxG : 1;
    for (let q = 0; q < tension.length; q++) {
      tension[q] = Math.pow(clamp01(tension[q] * tScale), 0.6);
      ghost[q] = Math.pow(clamp01(ghost[q] * gScale), 0.7);
    }
  }

  function layoutStep(dt) {
    const w = canvas.width / DPR;
    const h = canvas.height / DPR;
    const cx = w * 0.62;
    const cy = h * 0.54;

    const kCenter = 0.22;
    const kPull = 0.16;
    const kRepel = 26_000;
    const damp = Math.exp(-dt * 2.6);

    // Centering.
    for (let i = 0; i < N; i++) {
      vx[i] += (cx - px[i]) * kCenter * dt;
      vy[i] += (cy - py[i]) * kCenter * dt;
    }

    // Repulsion.
    for (let i = 0; i < N; i++) {
      for (let j = i + 1; j < N; j++) {
        const dx = px[j] - px[i];
        const dy = py[j] - py[i];
        const d2 = dx * dx + dy * dy + 30;
        const f = (kRepel / d2) * dt;
        const fx = dx * f;
        const fy = dy * f;
        vx[i] -= fx;
        vy[i] -= fy;
        vx[j] += fx;
        vy[j] += fy;
      }
    }

    // Spring edges pull nodes slightly together (only for existing edges).
    const target = Math.min(w, h) * 0.19;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        if (i === j || get(i, j) === 0) continue;
        const dx = px[j] - px[i];
        const dy = py[j] - py[i];
        const d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
        const t = (d - target) / d;
        const s = kPull * (0.65 + 0.35 * (1 - tension[idx(i, j)])) * dt;
        vx[i] += dx * t * s;
        vy[i] += dy * t * s;
        vx[j] -= dx * t * s;
        vy[j] -= dy * t * s;
      }
    }

    // Integrate.
    for (let i = 0; i < N; i++) {
      vx[i] *= damp;
      vy[i] *= damp;
      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
    }
  }

  function draw() {
    const w = canvas.width / DPR;
    const h = canvas.height / DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    // Clear.
    ctx.fillStyle = "#070713";
    ctx.fillRect(0, 0, w, h);

    // Subtle glow field.
    const t = performance.now() * 0.001;
    const g1 = ctx.createRadialGradient(w * 0.35, h * 0.25, 0, w * 0.35, h * 0.25, Math.min(w, h) * 0.9);
    g1.addColorStop(0, "rgba(90, 170, 255, 0.10)");
    g1.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    // Ghost edges first.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 6]);
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const g = ghost[idx(i, j)];
        if (g <= 0.02 || i === j) continue;
        const x1 = px[i];
        const y1 = py[i];
        const x2 = px[j];
        const y2 = py[j];
        const dx = x2 - x1;
        const dy = y2 - y1;
        const d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
        const nx = -dy / d;
        const ny = dx / d;
        const bend = 10 + 20 * Math.sin((i * 13.7 + j * 9.1) + t * 0.8);
        const cx = (x1 + x2) * 0.5 + nx * bend;
        const cy = (y1 + y2) * 0.5 + ny * bend;

        ctx.strokeStyle = `rgba(${mix(160, 240, g)}, ${mix(90, 160, g)}, ${mix(255, 200, g)}, ${0.22 * g})`;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(cx, cy, x2, y2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Solid edges.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        if (get(i, j) === 0) continue;
        const tt = tension[idx(i, j)];
        const x1 = px[i];
        const y1 = py[i];
        const x2 = px[j];
        const y2 = py[j];
        const dx = x2 - x1;
        const dy = y2 - y1;
        const d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
        const nx = -dy / d;
        const ny = dx / d;
        const bend = (i === j ? 26 : 10) + 18 * Math.sin((i * 12.3 + j * 7.9) + t * 0.7);
        const cx = (x1 + x2) * 0.5 + nx * bend;
        const cy = (y1 + y2) * 0.5 + ny * bend;

        const r = mix(120, 255, tt);
        const g = mix(240, 90, tt);
        const b = mix(255, 110, tt);
        const a = 0.10 + 0.55 * (1 - Math.pow(1 - tt, 2));

        const both = i !== j && get(j, i) === 1;
        ctx.lineWidth = both ? 1.7 : 1.1;
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${a})`;

        ctx.beginPath();
        if (i === j) {
          ctx.arc(x1, y1, 12 + 8 * tt, 0, Math.PI * 2);
        } else {
          ctx.moveTo(x1, y1);
          ctx.quadraticCurveTo(cx, cy, x2, y2);
        }
        ctx.stroke();
      }
    }
    ctx.restore();

    // Nodes.
    ctx.save();
    for (let i = 0; i < N; i++) {
      let s = 0;
      for (let j = 0; j < N; j++) {
        s += tension[idx(i, j)] + tension[idx(j, i)];
      }
      s = clamp01(s / Math.max(1, N * 0.9));
      const x = px[i];
      const y = py[i];
      const r = 5.5 + 6 * s;

      const rr = mix(120, 255, s);
      const gg = mix(220, 120, s);
      const bb = mix(255, 170, s);
      ctx.fillStyle = `rgba(${rr}, ${gg}, ${bb}, 0.88)`;

      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 255, 255, ${0.08 + 0.18 * s})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();

    // Frame hint.
    ctx.save();
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = "rgba(255,255,255,1)";
    ctx.lineWidth = 1;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.restore();
  }

  function ensureAudio() {
    if (audio.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio.ctx = new Ctx();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.0;
    audio.master.connect(audio.ctx.destination);
  }

  function ping(score, ds) {
    if (!audio.enabled || !audio.ctx || !audio.master) return;
    const now = audio.ctx.currentTime;
    if (now - audio.lastPingAt < 0.03) return;
    audio.lastPingAt = now;

    const base = 140 + 12 * Math.sin(score * 0.13);
    const f = base + (ds < 0 ? 160 : 0) + (rng() - 0.5) * 20;
    const o = audio.ctx.createOscillator();
    const g = audio.ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(f, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.03 + 0.015 * Math.min(4, Math.abs(ds)), now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    o.connect(g);
    g.connect(audio.master);
    o.start(now);
    o.stop(now + 0.12);
  }

  function updateUI(score) {
    ui.nV.textContent = String(N);
    ui.densityV.textContent = Number(ui.density.value).toFixed(2);
    ui.tempV.textContent = Number(ui.temp.value).toFixed(2);
    ui.speedV.textContent = String(ui.speed.value);

    ui.score.textContent = String(score);
    ui.accepted.textContent = String(accepted);
    ui.rejected.textContent = String(rejected);

    const parts = [];
    if (ui.ax_reflexive.checked) parts.push(`Reflexive missing: ${counts.reflexiveMissing}`);
    if (ui.ax_irreflexive.checked) parts.push(`Irreflexive present: ${counts.irreflexivePresent}`);
    if (ui.ax_symmetric.checked) parts.push(`Symmetry mismatches: ${counts.symmetricMismatch}`);
    if (ui.ax_antisymmetric.checked) parts.push(`Antisymmetry pairs: ${counts.antisymmetricPairs}`);
    if (ui.ax_transitive.checked) parts.push(`Transitivity triples: ${counts.transitiveTriples}`);
    if (ui.ax_total.checked) parts.push(`Totality gaps: ${counts.totalMissing}`);
    if (parts.length === 0) parts.push("No axioms selected. It will drift.");
    ui.violations.textContent = parts.join("\n");

    ui.toggle.textContent = running ? "Pause" : "Play";
    ui.audio.textContent = audio.enabled ? "Audio on" : "Audio off";
    ui.audio.setAttribute("aria-pressed", audio.enabled ? "true" : "false");
  }

  function saveState() {
    const bits = Array.from(rel).join("");
    const state = {
      n: N,
      density: Number(ui.density.value),
      temp: Number(ui.temp.value),
      speed: Number(ui.speed.value),
      axioms: {
        reflexive: ui.ax_reflexive.checked,
        irreflexive: ui.ax_irreflexive.checked,
        symmetric: ui.ax_symmetric.checked,
        antisymmetric: ui.ax_antisymmetric.checked,
        transitive: ui.ax_transitive.checked,
        total: ui.ax_total.checked,
      },
      running,
      audio: audio.enabled,
      bits,
    };
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return false;
      const s = JSON.parse(raw);
      if (!s || typeof s !== "object") return false;

      const n = Number(s.n);
      if (!Number.isFinite(n) || n < 2 || n > 24) return false;
      N = n | 0;
      rel = new Uint8Array(N * N);
      px = new Float32Array(N);
      py = new Float32Array(N);
      vx = new Float32Array(N);
      vy = new Float32Array(N);
      tension = new Float32Array(N * N);
      ghost = new Float32Array(N * N);

      ui.n.value = String(N);
      ui.density.value = String(clamp01(Number(s.density ?? 0.35)));
      ui.temp.value = String(Math.max(0, Math.min(2, Number(s.temp ?? 0.55))));
      ui.speed.value = String(Math.max(1, Math.min(240, Number(s.speed ?? 80) | 0)));

      const ax = s.axioms ?? {};
      ui.ax_reflexive.checked = !!ax.reflexive;
      ui.ax_irreflexive.checked = !!ax.irreflexive;
      ui.ax_symmetric.checked = !!ax.symmetric;
      ui.ax_antisymmetric.checked = !!ax.antisymmetric;
      ui.ax_transitive.checked = !!ax.transitive;
      ui.ax_total.checked = !!ax.total;

      running = !!s.running;
      audio.enabled = !!s.audio;

      const bits = String(s.bits ?? "");
      if (bits.length === N * N) {
        for (let i = 0; i < bits.length; i++) rel[i] = bits.charCodeAt(i) === 49 ? 1 : 0;
      } else {
        randomizeRelation(Number(ui.density.value));
      }
      return true;
    } catch {
      return false;
    }
  }

  function applyNChange(newN) {
    N = newN;
    rel = new Uint8Array(N * N);
    px = new Float32Array(N);
    py = new Float32Array(N);
    vx = new Float32Array(N);
    vy = new Float32Array(N);
    tension = new Float32Array(N * N);
    ghost = new Float32Array(N * N);
    randomizeRelation(Number(ui.density.value));
    reseedLayout();
    accepted = 0;
    rejected = 0;
    recomputeCounts();
    saveState();
  }

  function resize() {
    DPR = Math.max(1, Math.min(2.5, devicePixelRatio || 1));
    const w = Math.floor(window.innerWidth * DPR);
    const h = Math.floor(window.innerHeight * DPR);
    if (canvas.width === w && canvas.height === h) return;
    canvas.width = w;
    canvas.height = h;
  }

  function bindUI() {
    ui.n.addEventListener("input", () => {
      const v = Number(ui.n.value) | 0;
      if (v !== N) applyNChange(v);
      updateUI(scoreFromCounts());
    });
    ui.density.addEventListener("input", () => {
      updateUI(scoreFromCounts());
      saveState();
    });
    ui.temp.addEventListener("input", () => {
      updateUI(scoreFromCounts());
      saveState();
    });
    ui.speed.addEventListener("input", () => {
      updateUI(scoreFromCounts());
      saveState();
    });

    const axInputs = [
      ui.ax_reflexive,
      ui.ax_irreflexive,
      ui.ax_symmetric,
      ui.ax_antisymmetric,
      ui.ax_transitive,
      ui.ax_total,
    ];
    for (const el of axInputs) {
      el.addEventListener("change", () => {
        // transitivity delta depends on checked status; counts already maintained,
        // but if it was unchecked for a while we still kept counts accurate.
        updateUI(scoreFromCounts());
        saveState();
      });
    }

    ui.toggle.addEventListener("click", () => {
      running = !running;
      updateUI(scoreFromCounts());
      saveState();
    });

    ui.rand.addEventListener("click", () => {
      reseedRng();
      randomizeRelation(Number(ui.density.value));
      accepted = 0;
      rejected = 0;
      recomputeCounts();
      updateUI(scoreFromCounts());
      saveState();
    });

    ui.reseed.addEventListener("click", () => {
      reseedRng();
      reseedLayout();
      saveState();
    });

    ui.audio.addEventListener("click", async () => {
      ensureAudio();
      audio.enabled = !audio.enabled;
      if (audio.enabled && audio.ctx && audio.master) {
        try {
          if (audio.ctx.state !== "running") await audio.ctx.resume();
        } catch {
          // ignore
        }
        audio.master.gain.value = 0.18;
      }
      if (!audio.enabled && audio.master) audio.master.gain.value = 0.0;
      updateUI(scoreFromCounts());
      saveState();
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        running = !running;
        updateUI(scoreFromCounts());
        saveState();
        return;
      }
      if (e.key === "r" || e.key === "R") {
        reseedRng();
        randomizeRelation(Number(ui.density.value));
        accepted = 0;
        rejected = 0;
        recomputeCounts();
        updateUI(scoreFromCounts());
        saveState();
        return;
      }
      if (e.key === "a" || e.key === "A") {
        ui.audio.click();
      }
    });

    window.addEventListener("resize", () => {
      resize();
    });
  }

  function initDefaults() {
    ui.n.value = String(N);
    ui.density.value = "0.35";
    ui.temp.value = "0.55";
    ui.speed.value = "90";

    ui.ax_reflexive.checked = false;
    ui.ax_irreflexive.checked = false;
    ui.ax_symmetric.checked = true;
    ui.ax_antisymmetric.checked = false;
    ui.ax_transitive.checked = false;
    ui.ax_total.checked = false;
  }

  let last = performance.now();
  let frame = 0;

  function tick(now) {
    const dtMs = Math.min(42, Math.max(8, now - last));
    last = now;
    const dt = dtMs * 0.001;
    frame++;

    const temp = Number(ui.temp.value);
    const speed = Number(ui.speed.value) | 0;
    const score0 = scoreFromCounts();

    if (running) {
      for (let s = 0; s < speed; s++) {
        const a = (rng() * N) | 0;
        const b = (rng() * N) | 0;
        const d = deltaCountsForFlip(a, b);
        const ds = scoreDeltaForFlip(d);

        let accept = ds <= 0;
        if (!accept) {
          const T = Math.max(0.0001, temp);
          const p = Math.exp(-ds / (T * 3));
          accept = rng() < p;
        }

        if (accept) {
          applyFlip(a, b, d);
          accepted++;
          if (audio.enabled) ping(score0 + ds, ds);
        } else {
          rejected++;
        }
      }
    }

    if (frame % 2 === 0) recomputeTension();
    layoutStep(dt);
    draw();

    if (frame % 6 === 0) {
      const sc = scoreFromCounts();
      updateUI(sc);
    }

    if (frame % 30 === 0) saveState();

    requestAnimationFrame(tick);
  }

  function start() {
    resize();
    reseedRng();

    initDefaults();
    const loaded = loadState();
    if (!loaded) {
      randomizeRelation(Number(ui.density.value));
    }
    reseedLayout();
    recomputeCounts();
    recomputeTension();
    bindUI();

    if (audio.enabled) {
      ensureAudio();
      if (audio.master) audio.master.gain.value = 0.18;
    }

    updateUI(scoreFromCounts());
    requestAnimationFrame(tick);
  }

  start();
})();
