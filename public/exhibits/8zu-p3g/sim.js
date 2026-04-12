function $(sel) {
  return document.querySelector(sel);
}

function clamp(x, a, b) {
  return Math.max(a, Math.min(b, x));
}

function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const UI = {
  size: $("#size"),
  sizeVal: $("#sizeVal"),
  score: $("#score"),
  best: $("#best"),
  temp: $("#temp"),
  breakdown: $("#breakdown"),
  btnRandom: $("#btn-random"),
  btnShake: $("#btn-shake"),
  btnFreeze: $("#btn-freeze"),
  preEq: $("#pre-eq"),
  prePo: $("#pre-po"),
  preChaos: $("#pre-chaos"),
  ax: {
    ref: $("#ax-ref"),
    irref: $("#ax-irref"),
    sym: $("#ax-sym"),
    antisym: $("#ax-antisym"),
    trans: $("#ax-trans"),
    total: $("#ax-total"),
  },
};

const canvas = $("#c");
const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

const state = {
  n: 9,
  nodes: [],
  A: [],
  base: [],
  frozen: false,
  seed: Math.floor(Math.random() * 1e9),
  rng: mulberry32(Math.floor(Math.random() * 1e9)),
  score: 0,
  best: Infinity,
  bestSeenAt: 0,
  temp: 1.4,
  drag: null,
  lastT: performance.now(),
  toggles: {
    ref: false,
    irref: false,
    sym: true,
    antisym: false,
    trans: false,
    total: false,
  },
};

const weights = {
  ref: 4,
  irref: 4,
  sym: 3,
  antisym: 3,
  trans: 2,
  total: 2,
  drift: 0.15,
};

function labelFor(i) {
  const alpha = "abcdefghijklmnopqrstuvwxyz";
  if (i < alpha.length) return alpha[i];
  return `x${i}`;
}

function resize() {
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const w = Math.floor(canvas.clientWidth * dpr);
  const h = Math.floor(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function makeMatrix(n, fill = false) {
  const A = new Array(n);
  for (let i = 0; i < n; i++) {
    A[i] = new Array(n);
    for (let j = 0; j < n; j++) A[i][j] = fill;
  }
  return A;
}

function copyMatrix(A) {
  return A.map((row) => row.slice());
}

function randomizeRelation() {
  state.seed = Math.floor(Math.random() * 1e9);
  state.rng = mulberry32(state.seed);
  const { n } = state;
  state.A = makeMatrix(n, false);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) state.A[i][j] = state.rng() < 0.22;
      else state.A[i][j] = state.rng() < 0.35;
    }
  }
  state.base = copyMatrix(state.A);
  const s = scoreAll(state.A, state.toggles, state.base);
  state.score = s.total;
  state.best = s.total;
  state.bestSeenAt = performance.now();
  renderMeter(s);
}

function layoutNodes() {
  const w = canvas.clientWidth || 1;
  const h = canvas.clientHeight || 1;
  const cx = w * 0.62;
  const cy = h * 0.60;
  const r = Math.min(w, h) * 0.28;
  state.nodes = [];
  for (let i = 0; i < state.n; i++) {
    const a = (i / state.n) * Math.PI * 2 - Math.PI / 2;
    state.nodes.push({
      id: i,
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r,
      vx: 0,
      vy: 0,
    });
  }
}

function setSize(n) {
  state.n = n;
  UI.size.value = String(n);
  UI.sizeVal.textContent = String(n);
  layoutNodes();
  randomizeRelation();
}

function toggleConflictFixups() {
  // Reflexive and irreflexive cannot both be demanded.
  if (state.toggles.ref && state.toggles.irref) {
    // Prefer the most recently toggled one by flipping off the other.
    // This is handled in the event handlers, but keep this as a safety net.
    state.toggles.irref = false;
    UI.ax.irref.checked = false;
  }
}

function driftPenalty(A, base) {
  let d = 0;
  const n = A.length;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (A[i][j] !== base[i][j]) d += 1;
    }
  }
  return d;
}

function scoreAll(A, t, base) {
  const n = A.length;
  const viol = {
    ref: 0,
    irref: 0,
    sym: 0,
    antisym: 0,
    trans: 0,
    total: 0,
    drift: 0,
  };

  if (t.ref) {
    for (let i = 0; i < n; i++) if (!A[i][i]) viol.ref++;
  }
  if (t.irref) {
    for (let i = 0; i < n; i++) if (A[i][i]) viol.irref++;
  }
  if (t.sym) {
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (A[i][j] !== A[j][i]) viol.sym++;
      }
    }
  }
  if (t.antisym) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i !== j && A[i][j] && A[j][i]) viol.antisym++;
      }
    }
    viol.antisym = Math.floor(viol.antisym / 2);
  }
  if (t.total) {
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!A[i][j] && !A[j][i]) viol.total++;
      }
    }
  }
  if (t.trans) {
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!A[i][j]) continue;
        for (let k = 0; k < n; k++) {
          if (A[j][k] && !A[i][k]) viol.trans++;
        }
      }
    }
  }

  viol.drift = driftPenalty(A, base);

  const total =
    viol.ref * weights.ref +
    viol.irref * weights.irref +
    viol.sym * weights.sym +
    viol.antisym * weights.antisym +
    viol.trans * weights.trans +
    viol.total * weights.total +
    viol.drift * weights.drift;

  return { total, viol };
}

function renderMeter(s) {
  UI.score.textContent = String(Math.round(s.total));
  UI.best.textContent = String(Math.round(state.best));
  UI.temp.textContent = state.temp.toFixed(2);

  UI.breakdown.innerHTML = "";
  const parts = [];
  if (state.toggles.ref) parts.push(["ref", s.viol.ref, "#57e6a5"]);
  if (state.toggles.irref) parts.push(["irref", s.viol.irref, "#ff6a8b"]);
  if (state.toggles.sym) parts.push(["sym", s.viol.sym, "#7aa7ff"]);
  if (state.toggles.antisym) parts.push(["antisym", s.viol.antisym, "#ffd37a"]);
  if (state.toggles.trans) parts.push(["trans", s.viol.trans, "#b78cff"]);
  if (state.toggles.total) parts.push(["total", s.viol.total, "#57e6a5"]);

  parts.push(["drift", s.viol.drift, "rgba(255,255,255,.45)"]);

  for (const [k, v, c] of parts) {
    const el = document.createElement("div");
    el.className = "pill ghost";
    el.style.borderColor = "rgba(255,255,255,.10)";
    el.style.background = "rgba(0,0,0,.10)";
    el.innerHTML = `${k} <span style="color:${c}; font-weight:800">${v}</span>`;
    UI.breakdown.appendChild(el);
  }
}

function acceptMove(delta, rng) {
  if (delta <= 0) return true;
  const p = Math.exp(-delta / Math.max(0.05, state.temp));
  return rng() < p;
}

function stepRepair(dt) {
  if (state.frozen) return;
  const rng = state.rng;
  const n = state.n;

  const attempts = Math.floor(24 + dt * 0.08);
  for (let t = 0; t < attempts; t++) {
    const i = Math.floor(rng() * n);
    const j = Math.floor(rng() * n);
    if (i === j && (state.toggles.ref || state.toggles.irref) && rng() < 0.85) continue;

    const old = state.A[i][j];
    state.A[i][j] = !old;
    const s2 = scoreAll(state.A, state.toggles, state.base);
    const delta = s2.total - state.score;

    if (acceptMove(delta, rng)) {
      state.score = s2.total;
      if (s2.total < state.best) {
        state.best = s2.total;
        state.bestSeenAt = performance.now();
      }
      renderMeter(s2);
    } else {
      state.A[i][j] = old;
    }
  }

  // Slow cooling, never to zero.
  const age = (performance.now() - state.bestSeenAt) / 1000;
  const target = 0.55 + clamp(age / 10, 0, 1) * 1.25;
  state.temp = state.temp * 0.995 + target * 0.005;
}

function drawBackground(w, h, t) {
  ctx.fillStyle = "#070812";
  ctx.fillRect(0, 0, w, h);

  // Soft grid
  const grid = Math.max(26, Math.floor(Math.min(w, h) / 24));
  ctx.globalAlpha = 0.10;
  ctx.strokeStyle = "rgba(255,255,255,.16)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= w; x += grid) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, h);
  }
  for (let y = 0; y <= h; y += grid) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(w, y + 0.5);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;

  // A slow wash
  const g = ctx.createRadialGradient(w * 0.25, h * 0.22, 0, w * 0.25, h * 0.22, Math.max(w, h) * 0.9);
  g.addColorStop(0, "rgba(122,167,255,.18)");
  g.addColorStop(0.55, "rgba(183,140,255,.08)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;

  // A small time marker
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = "rgba(255,255,255,.22)";
  ctx.font = "12px " + getComputedStyle(document.documentElement).getPropertyValue("--mono");
  ctx.fillText("t " + Math.floor(t / 1000), 16, h - 16);
  ctx.globalAlpha = 1;
}

function drawArrow(x1, y1, x2, y2, col, alpha) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;

  const ux = dx / len;
  const uy = dy / len;

  const pad = 16;
  const ax1 = x1 + ux * pad;
  const ay1 = y1 + uy * pad;
  const ax2 = x2 - ux * pad;
  const ay2 = y2 - uy * pad;

  ctx.globalAlpha = alpha;
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(ax1, ay1);
  ctx.lineTo(ax2, ay2);
  ctx.stroke();

  const head = 9;
  const leftx = ax2 - ux * head - uy * head * 0.55;
  const lefty = ay2 - uy * head + ux * head * 0.55;
  const rightx = ax2 - ux * head + uy * head * 0.55;
  const righty = ay2 - uy * head - ux * head * 0.55;

  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(ax2, ay2);
  ctx.lineTo(leftx, lefty);
  ctx.lineTo(rightx, righty);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
}

function draw() {
  resize();
  const w = canvas.width;
  const h = canvas.height;
  const t = performance.now();

  drawBackground(w, h, t);

  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const nodes = state.nodes;

  // Draw edges
  const n = state.n;
  const edgeCol = "rgba(122,167,255,.75)";
  const edgeCol2 = "rgba(183,140,255,.62)";

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (!state.A[i][j] || (i === j)) continue;
      const a = nodes[i];
      const b = nodes[j];
      const col = (i + j) % 2 === 0 ? edgeCol : edgeCol2;
      drawArrow(a.x * dpr, a.y * dpr, b.x * dpr, b.y * dpr, col, 0.42);
    }
  }

  // Self loops as dots
  for (let i = 0; i < n; i++) {
    if (!state.A[i][i]) continue;
    const a = nodes[i];
    const x = a.x * dpr;
    const y = a.y * dpr;
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = "rgba(87,230,165,.70)";
    ctx.beginPath();
    ctx.arc(x + 12, y - 12, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Nodes
  for (const node of nodes) {
    const x = node.x * dpr;
    const y = node.y * dpr;
    const r = 12 * dpr;

    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(255,255,255,.10)";
    ctx.strokeStyle = "rgba(255,255,255,.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "rgba(238,240,255,.92)";
    ctx.font = `${12 * dpr}px ${getComputedStyle(document.documentElement).getPropertyValue("--mono")}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(labelFor(node.id), x, y + 0.5 * dpr);
  }

  // Small corner note
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = "rgba(255,255,255,.65)";
  ctx.font = `${12 * dpr}px ${getComputedStyle(document.documentElement).getPropertyValue("--mono")}`;
  const note = state.frozen ? "frozen" : "repairing";
  ctx.fillText(note, 16 * dpr, 16 * dpr);
  ctx.globalAlpha = 1;
}

function tick(now) {
  const dt = now - state.lastT;
  state.lastT = now;
  stepRepair(dt);
  draw();
  requestAnimationFrame(tick);
}

function hitTest(x, y) {
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const r = 16;
  let best = null;
  let bestD = Infinity;
  for (const node of state.nodes) {
    const dx = x - node.x;
    const dy = y - node.y;
    const d = Math.hypot(dx, dy);
    if (d < r && d < bestD) {
      bestD = d;
      best = node;
    }
  }
  if (!best) return null;
  return { node: best, dpr };
}

function onPointerDown(ev) {
  const rect = canvas.getBoundingClientRect();
  const x = ev.clientX - rect.left;
  const y = ev.clientY - rect.top;
  const hit = hitTest(x, y);
  if (!hit) return;
  canvas.setPointerCapture(ev.pointerId);
  state.drag = { id: ev.pointerId, node: hit.node, ox: x - hit.node.x, oy: y - hit.node.y };
}

function onPointerMove(ev) {
  if (!state.drag || state.drag.id !== ev.pointerId) return;
  const rect = canvas.getBoundingClientRect();
  const x = ev.clientX - rect.left;
  const y = ev.clientY - rect.top;
  state.drag.node.x = x - state.drag.ox;
  state.drag.node.y = y - state.drag.oy;
}

function onPointerUp(ev) {
  if (!state.drag || state.drag.id !== ev.pointerId) return;
  state.drag = null;
  try {
    canvas.releasePointerCapture(ev.pointerId);
  } catch {}
}

function applyTogglesAndRescore() {
  toggleConflictFixups();
  const s = scoreAll(state.A, state.toggles, state.base);
  state.score = s.total;
  state.best = Math.min(state.best, s.total);
  renderMeter(s);
}

function setPresetEq() {
  state.toggles.ref = true;
  state.toggles.irref = false;
  state.toggles.sym = true;
  state.toggles.antisym = false;
  state.toggles.trans = true;
  state.toggles.total = false;
  syncToggleUI();
  applyTogglesAndRescore();
}

function setPresetPo() {
  state.toggles.ref = true;
  state.toggles.irref = false;
  state.toggles.sym = false;
  state.toggles.antisym = true;
  state.toggles.trans = true;
  state.toggles.total = false;
  syncToggleUI();
  applyTogglesAndRescore();
}

function setPresetChaos() {
  state.toggles.ref = false;
  state.toggles.irref = false;
  state.toggles.sym = false;
  state.toggles.antisym = false;
  state.toggles.trans = false;
  state.toggles.total = false;
  syncToggleUI();
  applyTogglesAndRescore();
}

function syncToggleUI() {
  UI.ax.ref.checked = state.toggles.ref;
  UI.ax.irref.checked = state.toggles.irref;
  UI.ax.sym.checked = state.toggles.sym;
  UI.ax.antisym.checked = state.toggles.antisym;
  UI.ax.trans.checked = state.toggles.trans;
  UI.ax.total.checked = state.toggles.total;
}

function shake() {
  state.temp = Math.min(4.5, state.temp + 1.2);
  // Re-seed base so drift stays meaningful but not sticky.
  state.base = copyMatrix(state.A);
  state.bestSeenAt = performance.now();
}

function freezeToggle() {
  state.frozen = !state.frozen;
  UI.btnFreeze.textContent = state.frozen ? "Unfreeze" : "Freeze";
}

function init() {
  UI.size.addEventListener("input", (ev) => {
    const v = clamp(parseInt(ev.target.value, 10), 3, 14);
    UI.sizeVal.textContent = String(v);
  });
  UI.size.addEventListener("change", (ev) => {
    const v = clamp(parseInt(ev.target.value, 10), 3, 14);
    setSize(v);
  });

  UI.btnRandom.addEventListener("click", () => {
    randomizeRelation();
    state.bestSeenAt = performance.now();
  });
  UI.btnShake.addEventListener("click", shake);
  UI.btnFreeze.addEventListener("click", freezeToggle);

  UI.preEq.addEventListener("click", setPresetEq);
  UI.prePo.addEventListener("click", setPresetPo);
  UI.preChaos.addEventListener("click", setPresetChaos);

  UI.ax.ref.addEventListener("change", () => {
    state.toggles.ref = UI.ax.ref.checked;
    if (state.toggles.ref && state.toggles.irref) {
      state.toggles.irref = false;
      UI.ax.irref.checked = false;
    }
    applyTogglesAndRescore();
  });
  UI.ax.irref.addEventListener("change", () => {
    state.toggles.irref = UI.ax.irref.checked;
    if (state.toggles.irref && state.toggles.ref) {
      state.toggles.ref = false;
      UI.ax.ref.checked = false;
    }
    applyTogglesAndRescore();
  });
  UI.ax.sym.addEventListener("change", () => {
    state.toggles.sym = UI.ax.sym.checked;
    applyTogglesAndRescore();
  });
  UI.ax.antisym.addEventListener("change", () => {
    state.toggles.antisym = UI.ax.antisym.checked;
    applyTogglesAndRescore();
  });
  UI.ax.trans.addEventListener("change", () => {
    state.toggles.trans = UI.ax.trans.checked;
    applyTogglesAndRescore();
  });
  UI.ax.total.addEventListener("change", () => {
    state.toggles.total = UI.ax.total.checked;
    applyTogglesAndRescore();
  });

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);

  window.addEventListener("resize", () => {
    layoutNodes();
  });

  setSize(state.n);
  syncToggleUI();
  applyTogglesAndRescore();
  requestAnimationFrame(tick);
}

init();

