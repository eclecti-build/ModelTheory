const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

const els = {
  pill: $("pillState"),
  scoreTotal: $("scoreTotal"),
  nRange: /** @type {HTMLInputElement} */ ($("nRange")),
  nValue: $("nValue"),
  btnRandom: $("btnRandom"),
  btnClear: $("btnClear"),
  btnSolve: $("btnSolve"),
  btnStep: $("btnStep"),
  btnSound: $("btnSound"),
  hint: $("hint"),
  breakdown: $("breakdown"),
  tabMatrix: $("tabMatrix"),
  tabGraph: $("tabGraph"),
  matrixWrap: $("matrixWrap"),
  graphWrap: $("graphWrap"),
  matrix: /** @type {HTMLCanvasElement} */ ($("matrix")),
  graph: /** @type {HTMLCanvasElement} */ ($("graph")),
  ax: {
    reflexive: /** @type {HTMLInputElement} */ ($("axReflexive")),
    irreflexive: /** @type {HTMLInputElement} */ ($("axIrreflexive")),
    symmetric: /** @type {HTMLInputElement} */ ($("axSymmetric")),
    antisymmetric: /** @type {HTMLInputElement} */ ($("axAntisymmetric")),
    transitive: /** @type {HTMLInputElement} */ ($("axTransitive")),
    total: /** @type {HTMLInputElement} */ ($("axTotal")),
    successor: /** @type {HTMLInputElement} */ ($("axSuccessor")),
    predecessor: /** @type {HTMLInputElement} */ ($("axPredecessor")),
  },
};

const ctxM = /** @type {CanvasRenderingContext2D} */ (els.matrix.getContext("2d", { alpha: true }));
const ctxG = /** @type {CanvasRenderingContext2D} */ (els.graph.getContext("2d", { alpha: true }));

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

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

function makeRel(n) {
  return new Uint8Array(n * n);
}

function idx(n, i, j) {
  return i * n + j;
}

function getAxioms() {
  return {
    reflexive: els.ax.reflexive.checked,
    irreflexive: els.ax.irreflexive.checked,
    symmetric: els.ax.symmetric.checked,
    antisymmetric: els.ax.antisymmetric.checked,
    transitive: els.ax.transitive.checked,
    total: els.ax.total.checked,
    successor: els.ax.successor.checked,
    predecessor: els.ax.predecessor.checked,
  };
}

function contradictions(ax) {
  /** @type {string[]} */
  const out = [];
  if (ax.reflexive && ax.irreflexive) out.push("reflexive and irreflexive conflict");
  if (ax.symmetric && ax.antisymmetric && !ax.irreflexive) {
    out.push("symmetric and antisymmetric tends to force only diagonal edges");
  }
  return out;
}

function computeViolations(rel, n, ax) {
  let reflexive = 0;
  let irreflexive = 0;
  let symmetric = 0;
  let antisymmetric = 0;
  let transitive = 0;
  let total = 0;
  let successor = 0;
  let predecessor = 0;

  if (ax.reflexive || ax.irreflexive) {
    for (let i = 0; i < n; i++) {
      const v = rel[idx(n, i, i)];
      if (ax.reflexive && v === 0) reflexive++;
      if (ax.irreflexive && v === 1) irreflexive++;
    }
  }

  if (ax.symmetric || ax.antisymmetric || ax.total) {
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = rel[idx(n, i, j)];
        const b = rel[idx(n, j, i)];
        if (ax.symmetric && a !== b) symmetric++;
        if (ax.antisymmetric && a === 1 && b === 1) antisymmetric++;
        if (ax.total && a === 0 && b === 0) total++;
      }
    }
  }

  if (ax.successor) {
    for (let i = 0; i < n; i++) {
      let ok = false;
      for (let j = 0; j < n; j++) {
        if (rel[idx(n, i, j)] === 1) {
          ok = true;
          break;
        }
      }
      if (!ok) successor++;
    }
  }

  if (ax.predecessor) {
    for (let j = 0; j < n; j++) {
      let ok = false;
      for (let i = 0; i < n; i++) {
        if (rel[idx(n, i, j)] === 1) {
          ok = true;
          break;
        }
      }
      if (!ok) predecessor++;
    }
  }

  if (ax.transitive) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (rel[idx(n, i, j)] === 0) continue;
        for (let k = 0; k < n; k++) {
          if (rel[idx(n, j, k)] === 0) continue;
          if (rel[idx(n, i, k)] === 0) transitive++;
        }
      }
    }
  }

  const totalViolations =
    reflexive +
    irreflexive +
    symmetric +
    antisymmetric +
    transitive +
    total +
    successor +
    predecessor;

  return {
    total: totalViolations,
    reflexive,
    irreflexive,
    symmetric,
    antisymmetric,
    transitive,
    totalAxiom: total,
    successor,
    predecessor,
  };
}

function formatBreakdown(v, ax) {
  const lines = [];
  lines.push(`n = ${state.n}`);
  lines.push("");
  lines.push("active axioms:");
  for (const [k, on] of Object.entries(ax)) {
    if (!on) continue;
    lines.push(`- ${k}`);
  }
  lines.push("");
  lines.push("violations:");
  if (ax.reflexive) lines.push(`- reflexive: ${v.reflexive}`);
  if (ax.irreflexive) lines.push(`- irreflexive: ${v.irreflexive}`);
  if (ax.symmetric) lines.push(`- symmetric: ${v.symmetric}`);
  if (ax.antisymmetric) lines.push(`- antisymmetric: ${v.antisymmetric}`);
  if (ax.transitive) lines.push(`- transitive: ${v.transitive}`);
  if (ax.total) lines.push(`- total: ${v.totalAxiom}`);
  if (ax.successor) lines.push(`- successor: ${v.successor}`);
  if (ax.predecessor) lines.push(`- predecessor: ${v.predecessor}`);
  lines.push("");
  lines.push(`total: ${v.total}`);

  const c = contradictions(ax);
  if (c.length) {
    lines.push("");
    lines.push("notes:");
    for (const s of c) lines.push(`- ${s}`);
  }

  return lines.join("\n");
}

function setPill(text, kind) {
  els.pill.textContent = text;
  els.pill.classList.remove("good", "bad");
  if (kind) els.pill.classList.add(kind);
}

function setSolveUI() {
  if (state.solving) {
    els.btnSolve.textContent = "stop";
    els.btnSolve.classList.add("on");
  } else {
    els.btnSolve.textContent = "solve";
    els.btnSolve.classList.remove("on");
  }
}

function resizeCanvas(canvas) {
  const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
  const r = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.floor(r.width * dpr));
  const h = Math.max(1, Math.floor(r.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return { w, h, dpr };
}

function palette() {
  return {
    bg: [6, 6, 19],
    grid: [58, 60, 102],
    on: [121, 242, 255],
    on2: [167, 139, 250],
    off: [20, 22, 44],
    text: [233, 233, 243],
    dim: [108, 109, 136],
    bad: [255, 91, 138],
    good: [82, 255, 165],
  };
}

function rgb(a, alpha = 1) {
  return `rgba(${a[0]},${a[1]},${a[2]},${alpha})`;
}

function drawMatrix() {
  const { w, h } = resizeCanvas(els.matrix);
  const p = palette();

  ctxM.clearRect(0, 0, w, h);

  const n = state.n;
  const pad = Math.floor(Math.min(w, h) * 0.055);
  const size = Math.min(w, h) - pad * 2;
  const cell = size / n;
  const ox = Math.floor((w - size) / 2);
  const oy = Math.floor((h - size) / 2);

  // background haze
  const g = ctxM.createRadialGradient(w * 0.55, h * 0.4, 10, w * 0.55, h * 0.4, Math.max(w, h) * 0.7);
  g.addColorStop(0, rgb([16, 17, 58], 0.35));
  g.addColorStop(1, rgb([6, 6, 19], 0));
  ctxM.fillStyle = g;
  ctxM.fillRect(0, 0, w, h);

  // cells
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const v = state.rel[idx(n, i, j)];
      const x = ox + j * cell;
      const y = oy + i * cell;

      if (v === 1) {
        const t = (i + j) / Math.max(1, n * 2 - 2);
        const c = [
          Math.round(p.on[0] * (1 - t) + p.on2[0] * t),
          Math.round(p.on[1] * (1 - t) + p.on2[1] * t),
          Math.round(p.on[2] * (1 - t) + p.on2[2] * t),
        ];
        ctxM.fillStyle = rgb(c, 0.9);
      } else {
        ctxM.fillStyle = rgb(p.off, 0.75);
      }
      ctxM.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
    }
  }

  // grid
  ctxM.strokeStyle = rgb(p.grid, 0.35);
  ctxM.lineWidth = 1;
  ctxM.beginPath();
  for (let k = 0; k <= n; k++) {
    const y = oy + k * cell + 0.5;
    ctxM.moveTo(ox + 0.5, y);
    ctxM.lineTo(ox + size + 0.5, y);
    const x = ox + k * cell + 0.5;
    ctxM.moveTo(x, oy + 0.5);
    ctxM.lineTo(x, oy + size + 0.5);
  }
  ctxM.stroke();

  // diagonal emphasis
  ctxM.strokeStyle = rgb(p.text, 0.1);
  ctxM.lineWidth = 2;
  ctxM.beginPath();
  ctxM.moveTo(ox + 1, oy + 1);
  ctxM.lineTo(ox + size - 1, oy + size - 1);
  ctxM.stroke();

  // hover
  if (state.hoverCell) {
    const { i, j } = state.hoverCell;
    ctxM.strokeStyle = rgb(p.text, 0.8);
    ctxM.lineWidth = 2;
    ctxM.strokeRect(ox + j * cell + 1, oy + i * cell + 1, cell - 2, cell - 2);
  }

  // tiny legend
  ctxM.font = `${Math.max(11, Math.floor(cell * 0.22))}px "IBM Plex Mono", ui-monospace, monospace`;
  ctxM.fillStyle = rgb(p.dim, 0.8);
  ctxM.textBaseline = "top";
  ctxM.fillText("R(i,j)", ox, Math.max(0, oy - 18));
}

function drawGraph() {
  const { w, h } = resizeCanvas(els.graph);
  const p = palette();
  ctxG.clearRect(0, 0, w, h);

  const n = state.n;
  const cx = w / 2;
  const cy = h / 2;
  const R = Math.min(w, h) * 0.33;

  /** @type {{x:number,y:number}[]} */
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    pts.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R });
  }

  // background haze
  const g = ctxG.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.8);
  g.addColorStop(0, rgb([16, 17, 58], 0.35));
  g.addColorStop(1, rgb([6, 6, 19], 0));
  ctxG.fillStyle = g;
  ctxG.fillRect(0, 0, w, h);

  // edges
  ctxG.lineWidth = 1.2;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (state.rel[idx(n, i, j)] === 0) continue;
      const a = pts[i];
      const b = pts[j];
      const t = (i + j) / Math.max(1, n * 2 - 2);
      const c = [
        Math.round(p.on[0] * (1 - t) + p.on2[0] * t),
        Math.round(p.on[1] * (1 - t) + p.on2[1] * t),
        Math.round(p.on[2] * (1 - t) + p.on2[2] * t),
      ];

      if (i === j) {
        ctxG.strokeStyle = rgb(c, 0.55);
        ctxG.beginPath();
        ctxG.arc(a.x, a.y, 10, 0, Math.PI * 2);
        ctxG.stroke();
        continue;
      }

      ctxG.strokeStyle = rgb(c, 0.35);
      ctxG.beginPath();
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const nx = (my - cy) * 0.08;
      const ny = (cx - mx) * 0.08;
      ctxG.moveTo(a.x, a.y);
      ctxG.quadraticCurveTo(mx + nx, my + ny, b.x, b.y);
      ctxG.stroke();

      // arrow head
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const ah = 7;
      const aw = 5;
      const ex = b.x - Math.cos(ang) * 16;
      const ey = b.y - Math.sin(ang) * 16;
      ctxG.fillStyle = rgb(c, 0.7);
      ctxG.beginPath();
      ctxG.moveTo(ex, ey);
      ctxG.lineTo(ex - Math.cos(ang - 0.5) * ah, ey - Math.sin(ang - 0.5) * ah);
      ctxG.lineTo(ex - Math.cos(ang + 0.5) * ah, ey - Math.sin(ang + 0.5) * ah);
      ctxG.closePath();
      ctxG.fill();
    }
  }

  // nodes
  const rNode = Math.max(9, Math.min(15, Math.floor(Math.min(w, h) / 34)));
  ctxG.font = `${Math.max(12, rNode)}px "IBM Plex Mono", ui-monospace, monospace`;
  ctxG.textAlign = "center";
  ctxG.textBaseline = "middle";
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const active = state.hoverNode === i;
    ctxG.fillStyle = rgb([10, 10, 26], 0.85);
    ctxG.strokeStyle = rgb(active ? p.text : p.grid, active ? 0.9 : 0.45);
    ctxG.lineWidth = active ? 2 : 1.2;
    ctxG.beginPath();
    ctxG.arc(a.x, a.y, rNode, 0, Math.PI * 2);
    ctxG.fill();
    ctxG.stroke();

    ctxG.fillStyle = rgb(p.text, active ? 0.98 : 0.78);
    ctxG.fillText(String(i), a.x, a.y + 0.3);
  }
}

function relRandomize(seed = Math.floor(Math.random() * 1e9)) {
  const n = state.n;
  const rel = state.rel;
  const ax = getAxioms();
  const rnd = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) rel[idx(n, i, j)] = rnd() < 0.35 ? 1 : 0;
  }
  if (ax.reflexive) for (let i = 0; i < n; i++) rel[idx(n, i, i)] = 1;
  if (ax.irreflexive) for (let i = 0; i < n; i++) rel[idx(n, i, i)] = 0;
}

function relClear() {
  state.rel.fill(0);
  const ax = getAxioms();
  if (ax.reflexive) for (let i = 0; i < state.n; i++) state.rel[idx(state.n, i, i)] = 1;
}

function flip(i, j) {
  const n = state.n;
  const k = idx(n, i, j);
  state.rel[k] = state.rel[k] ? 0 : 1;
}

function inMatrixCellFromEvent(e) {
  const rect = els.matrix.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const n = state.n;

  const pad = Math.min(rect.width, rect.height) * 0.055;
  const size = Math.min(rect.width, rect.height) - pad * 2;
  const ox = (rect.width - size) / 2;
  const oy = (rect.height - size) / 2;

  const rx = x - ox;
  const ry = y - oy;
  if (rx < 0 || ry < 0 || rx > size || ry > size) return null;
  const cell = size / n;
  const j = Math.floor(rx / cell);
  const i = Math.floor(ry / cell);
  if (i < 0 || j < 0 || i >= n || j >= n) return null;
  return { i, j };
}

function updateStats() {
  const ax = getAxioms();
  const v = computeViolations(state.rel, state.n, ax);
  state.violations = v;

  els.scoreTotal.textContent = String(v.total);
  els.breakdown.textContent = formatBreakdown(v, ax);

  if (v.total === 0 && contradictions(ax).length === 0) {
    setPill("model found", "good");
  } else if (contradictions(ax).length) {
    setPill("conflict", "bad");
  } else if (state.solving) {
    setPill("searching", null);
  } else {
    setPill("ready", null);
  }

  return v.total;
}

// sound
const audio = {
  enabled: false,
  ctx: /** @type {AudioContext | null} */ (null),
  gain: /** @type {GainNode | null} */ (null),
  lastAt: 0,
};

function ensureAudio() {
  if (audio.ctx) return;
  const A = window.AudioContext || window.webkitAudioContext;
  if (!A) return;
  audio.ctx = new A();
  audio.gain = audio.ctx.createGain();
  audio.gain.gain.value = 0.12;
  audio.gain.connect(audio.ctx.destination);
}

function blip(kind = "down") {
  if (!audio.enabled) return;
  ensureAudio();
  if (!audio.ctx || !audio.gain) return;
  const now = audio.ctx.currentTime;
  if (now - audio.lastAt < 0.03) return;
  audio.lastAt = now;

  const o = audio.ctx.createOscillator();
  const g = audio.ctx.createGain();
  o.type = "sine";
  const base = kind === "win" ? 720 : kind === "down" ? 520 : 220;
  o.frequency.setValueAtTime(base, now);
  o.frequency.exponentialRampToValueAtTime(base * 0.72, now + 0.05);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(kind === "win" ? 0.18 : 0.10, now + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
  o.connect(g);
  g.connect(audio.gain);
  o.start(now);
  o.stop(now + 0.09);
}

function toggleSound() {
  audio.enabled = !audio.enabled;
  if (audio.enabled) ensureAudio();
  els.btnSound.setAttribute("aria-pressed", audio.enabled ? "true" : "false");
  els.btnSound.textContent = audio.enabled ? "sound on" : "sound off";
  if (audio.enabled) blip("down");
}

function solverStep(budget = 18) {
  const ax = getAxioms();
  if (contradictions(ax).length) return;

  let current = state.violations?.total ?? updateStats();
  let best = state.bestScore ?? current;
  let accepted = 0;

  for (let t = 0; t < budget; t++) {
    const i = (Math.random() * state.n) | 0;
    const j = (Math.random() * state.n) | 0;
    const k = idx(state.n, i, j);

    const old = state.rel[k];
    state.rel[k] = old ? 0 : 1;

    // keep the diagonal aligned with hard choices to reduce pointless thrashing
    if (i === j) {
      if (ax.reflexive) state.rel[k] = 1;
      if (ax.irreflexive) state.rel[k] = 0;
    }

    const next = computeViolations(state.rel, state.n, ax).total;
    const d = next - current;

    const temp = state.temperature;
    const accept = d <= 0 || Math.random() < Math.exp(-d / Math.max(0.001, temp));
    if (accept) {
      current = next;
      accepted++;
      if (current < best) {
        best = current;
        state.bestScore = best;
        state.bestRel.set(state.rel);
        blip("down");
      }
      if (current === 0) {
        blip("win");
        break;
      }
    } else {
      state.rel[k] = old;
    }

    state.temperature = Math.max(0.04, state.temperature * 0.995);
  }

  if (accepted === 0) state.temperature = Math.min(1.2, state.temperature * 1.02);
  updateStats();
}

function setTab(which) {
  const matrix = which === "matrix";
  els.tabMatrix.classList.toggle("active", matrix);
  els.tabGraph.classList.toggle("active", !matrix);
  els.matrixWrap.classList.toggle("hidden", !matrix);
  els.graphWrap.classList.toggle("hidden", matrix);
  state.view = which;
  draw();
}

function draw() {
  if (state.view === "graph") drawGraph();
  else drawMatrix();
}

function resetBest() {
  state.bestRel = new Uint8Array(state.rel);
  state.bestScore = state.violations?.total ?? updateStats();
  state.temperature = 0.85;
}

function setN(n) {
  state.n = n;
  state.rel = makeRel(n);
  state.bestRel = makeRel(n);
  relRandomize();
  resetBest();
  updateStats();
  draw();
}

const state = {
  n: 7,
  rel: makeRel(7),
  bestRel: makeRel(7),
  bestScore: 0,
  temperature: 0.85,
  solving: false,
  view: "matrix",
  hoverCell: /** @type {{i:number,j:number} | null} */ (null),
  hoverNode: /** @type {number | null} */ (null),
  violations: /** @type {ReturnType<typeof computeViolations> | null} */ (null),
};

function tick() {
  if (state.solving) solverStep(20);
  draw();
  requestAnimationFrame(tick);
}

// events
els.nRange.addEventListener("input", () => {
  const n = parseInt(els.nRange.value, 10);
  els.nValue.textContent = String(n);
  setN(n);
});

els.btnRandom.addEventListener("click", () => {
  relRandomize();
  resetBest();
  updateStats();
  draw();
});

els.btnClear.addEventListener("click", () => {
  relClear();
  resetBest();
  updateStats();
  draw();
});

els.btnSolve.addEventListener("click", () => {
  state.solving = !state.solving;
  if (state.solving) {
    resetBest();
    state.temperature = 0.9;
  }
  setSolveUI();
  updateStats();
});

els.btnStep.addEventListener("click", () => {
  solverStep(60);
});

els.btnSound.addEventListener("click", () => toggleSound());

for (const el of Object.values(els.ax)) {
  el.addEventListener("change", () => {
    resetBest();
    updateStats();
    draw();
  });
}

els.tabMatrix.addEventListener("click", () => setTab("matrix"));
els.tabGraph.addEventListener("click", () => setTab("graph"));

els.matrix.addEventListener("mousemove", (e) => {
  state.hoverCell = inMatrixCellFromEvent(e);
});

els.matrix.addEventListener("mouseleave", () => {
  state.hoverCell = null;
});

els.matrix.addEventListener("click", (e) => {
  const c = inMatrixCellFromEvent(e);
  if (!c) return;
  flip(c.i, c.j);
  resetBest();
  updateStats();
  draw();
});

els.graph.addEventListener("mousemove", (e) => {
  const rect = els.graph.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const n = state.n;
  const cx = rect.width / 2;
  const cy = rect.height / 2;
  const R = Math.min(rect.width, rect.height) * 0.33;
  const rNode = Math.max(9, Math.min(15, Math.floor(Math.min(rect.width, rect.height) / 34)));

  let best = null;
  let bestD = 1e9;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const px = cx + Math.cos(a) * R;
    const py = cy + Math.sin(a) * R;
    const d = Math.hypot(px - x, py - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  state.hoverNode = bestD <= rNode * 1.6 ? best : null;
});

els.graph.addEventListener("mouseleave", () => {
  state.hoverNode = null;
});

els.graph.addEventListener("click", () => {
  if (state.hoverNode == null) return;
  // toggle an outgoing edge pattern for quick edits
  const i = state.hoverNode;
  const n = state.n;
  let ones = 0;
  for (let j = 0; j < n; j++) ones += state.rel[idx(n, i, j)];
  const target = ones > n / 2 ? 0 : 1;
  for (let j = 0; j < n; j++) state.rel[idx(n, i, j)] = target;
  resetBest();
  updateStats();
  draw();
});

window.addEventListener("resize", () => draw());

// init
els.nValue.textContent = els.nRange.value;
setN(parseInt(els.nRange.value, 10));
setSolveUI();
setTab("matrix");
tick();
