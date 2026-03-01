const $ = (sel) => {
  const el = document.querySelector(sel);
  if (!el) throw new Error(`Missing element: ${sel}`);
  return el;
};

const storageKey = "gc0-5jw:v1";

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function randInt(n) {
  return Math.floor(Math.random() * n);
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function nowMs() {
  return performance.now();
}

function countEdgesOffDiag(R, n) {
  let c = 0;
  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) {
      if (x === y) continue;
      if (R[x * n + y]) c++;
    }
  }
  return c;
}

function evaluate(R, n, ax, densityTarget, densityWeight) {
  const enabled = (k) => !!ax[k];

  let totalViol = 0;
  let penalty = 0;
  let witness = null;
  const witnessNodes = new Set();

  const takeWitness = (w) => {
    if (witness) return;
    witness = w;
    if (w && w.nodes) for (const id of w.nodes) witnessNodes.add(id);
  };

  const add = (viol, max, weight, w) => {
    totalViol += viol;
    if (max > 0) penalty += weight * (viol / max);
    if (viol > 0 && w) takeWitness(w);
  };

  const W = {
    reflexive: 1.0,
    irreflexive: 1.0,
    symmetric: 1.1,
    antisymmetric: 1.1,
    transitive: 1.35,
    total: 1.05,
    serial: 0.9,
    functional: 1.0,
  };

  if (enabled("reflexive")) {
    let viol = 0;
    let w = null;
    for (let x = 0; x < n; x++) {
      if (!R[x * n + x]) {
        viol++;
        if (!w) w = { kind: "reflexive", nodes: [x], text: `Missing loop at ${x}.` };
      }
    }
    add(viol, n, W.reflexive, w);
  }

  if (enabled("irreflexive")) {
    let viol = 0;
    let w = null;
    for (let x = 0; x < n; x++) {
      if (R[x * n + x]) {
        viol++;
        if (!w) w = { kind: "irreflexive", nodes: [x], text: `Forbidden loop at ${x}.` };
      }
    }
    add(viol, n, W.irreflexive, w);
  }

  if (enabled("symmetric")) {
    let viol = 0;
    let w = null;
    for (let x = 0; x < n; x++) {
      for (let y = x + 1; y < n; y++) {
        const a = R[x * n + y];
        const b = R[y * n + x];
        if (a !== b) {
          viol++;
          if (!w) {
            const dir = a ? `${x}→${y} without ${y}→${x}` : `${y}→${x} without ${x}→${y}`;
            w = { kind: "symmetric", nodes: [x, y], text: `Asymmetry at ${dir}.` };
          }
        }
      }
    }
    add(viol, (n * (n - 1)) / 2, W.symmetric, w);
  }

  if (enabled("antisymmetric")) {
    let viol = 0;
    let w = null;
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        if (x === y) continue;
        if (R[x * n + y] && R[y * n + x]) {
          viol++;
          if (!w) w = { kind: "antisymmetric", nodes: [x, y], text: `Two-way edge between ${x} and ${y}.` };
        }
      }
    }
    add(viol, n * (n - 1), W.antisymmetric, w);
  }

  if (enabled("total")) {
    let viol = 0;
    let w = null;
    for (let x = 0; x < n; x++) {
      for (let y = x + 1; y < n; y++) {
        const a = R[x * n + y];
        const b = R[y * n + x];
        if (!a && !b) {
          viol++;
          if (!w) w = { kind: "total", nodes: [x, y], text: `Incomparable pair: ${x}, ${y}.` };
        }
      }
    }
    add(viol, (n * (n - 1)) / 2, W.total, w);
  }

  if (enabled("serial")) {
    let viol = 0;
    let w = null;
    for (let x = 0; x < n; x++) {
      let ok = false;
      for (let y = 0; y < n; y++) {
        if (R[x * n + y]) {
          ok = true;
          break;
        }
      }
      if (!ok) {
        viol++;
        if (!w) w = { kind: "serial", nodes: [x], text: `No outgoing edge from ${x}.` };
      }
    }
    add(viol, n, W.serial, w);
  }

  if (enabled("functional")) {
    let viol = 0;
    let w = null;
    for (let x = 0; x < n; x++) {
      let count = 0;
      let first = -1;
      let second = -1;
      for (let y = 0; y < n; y++) {
        if (R[x * n + y]) {
          count++;
          if (first === -1) first = y;
          else if (second === -1) second = y;
        }
      }
      if (count !== 1) {
        viol++;
        if (!w) {
          const msg =
            count === 0
              ? `No image for ${x}.`
              : `Too many images for ${x} (for example ${first} and ${second}).`;
          w = { kind: "functional", nodes: [x, first >= 0 ? first : x, second >= 0 ? second : x], text: msg };
        }
      }
    }
    add(viol, n, W.functional, w);
  }

  if (enabled("transitive")) {
    let viol = 0;
    let w = null;
    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        if (!R[x * n + y]) continue;
        for (let z = 0; z < n; z++) {
          if (!R[y * n + z]) continue;
          if (!R[x * n + z]) {
            viol++;
            if (!w) w = { kind: "transitive", nodes: [x, y, z], text: `Need ${x}→${z} because ${x}→${y} and ${y}→${z}.` };
          }
        }
      }
    }
    add(viol, n * n * n, W.transitive, w);
  }

  const edgesOff = countEdgesOffDiag(R, n);
  const possibleOff = n * (n - 1);
  const density = possibleOff > 0 ? edgesOff / possibleOff : 0;
  const dPull = clamp01(densityWeight);
  const densityPenalty = dPull * Math.abs(density - clamp01(densityTarget));
  penalty += densityPenalty;

  const score = Math.round(100 * (1 / (1 + 3.2 * penalty)));
  return {
    score,
    penalty,
    totalViol,
    edgesOff,
    density,
    witness,
    witnessNodes,
  };
}

function makeInitialPositions(n, w, h, seed) {
  const rnd = mulberry32(seed);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const r = Math.min(w, h) * (0.33 + 0.08 * rnd());
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const j = (rnd() - 0.5) * 0.18;
    const rr = r * (0.86 + 0.22 * rnd());
    pts.push({
      x: cx + Math.cos(t + j) * rr,
      y: cy + Math.sin(t + j) * rr,
      vx: 0,
      vy: 0,
    });
  }
  return pts;
}

function dist2(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function nearestNode(pos, x, y, radius) {
  let best = -1;
  let bestD = radius * radius;
  for (let i = 0; i < pos.length; i++) {
    const d = dist2(pos[i], { x, y });
    if (d <= bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function drawArrow(ctx, ax, ay, bx, by, color, width, alpha, curve, highlight) {
  const dx = bx - ax;
  const dy = by - ay;
  const d = Math.hypot(dx, dy);
  if (d < 4) return;

  const nx = -dy / d;
  const ny = dx / d;
  const cpx = (ax + bx) * 0.5 + nx * curve;
  const cpy = (ay + by) * 0.5 + ny * curve;

  ctx.globalAlpha = alpha;
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo(cpx, cpy, bx, by);
  ctx.stroke();

  const t = 0.97;
  const qx = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * cpx + t * t * bx;
  const qy = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * cpy + t * t * by;
  const tx = 2 * (1 - t) * (cpx - ax) + 2 * t * (bx - cpx);
  const ty = 2 * (1 - t) * (cpy - ay) + 2 * t * (by - cpy);
  const td = Math.hypot(tx, ty) || 1;
  const ux = tx / td;
  const uy = ty / td;

  const head = highlight ? 10 : 8;
  const wing = highlight ? 5.5 : 4.5;
  const hx = qx;
  const hy = qy;

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(hx - ux * head + -uy * wing, hy - uy * head + ux * wing);
  ctx.lineTo(hx - ux * head - -uy * wing, hy - uy * head - ux * wing);
  ctx.closePath();
  ctx.fill();
}

function main() {
  const canvas = $("#canvas");
  const ctx = canvas.getContext("2d", { alpha: false });

  const ui = {
    btnPause: $("#btnPause"),
    btnRandom: $("#btnRandom"),
    btnReset: $("#btnReset"),
    size: $("#size"),
    sizeVal: $("#sizeVal"),
    speed: $("#speed"),
    speedVal: $("#speedVal"),
    density: $("#density"),
    densityVal: $("#densityVal"),
    densityWeight: $("#densityWeight"),
    densityWeightVal: $("#densityWeightVal"),
    score: $("#score"),
    violations: $("#violations"),
    edges: $("#edges"),
    witness: $("#witness"),

    axReflexive: $("#axReflexive"),
    axIrreflexive: $("#axIrreflexive"),
    axSymmetric: $("#axSymmetric"),
    axAntisymmetric: $("#axAntisymmetric"),
    axTransitive: $("#axTransitive"),
    axTotal: $("#axTotal"),
    axSerial: $("#axSerial"),
    axFunctional: $("#axFunctional"),
  };

  let dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  let w = 1;
  let h = 1;

  const state = {
    paused: false,
    n: 12,
    speed: 55,
    densityTarget: 0.28,
    densityWeight: 0.18,
    ax: {
      reflexive: false,
      irreflexive: false,
      symmetric: true,
      antisymmetric: false,
      transitive: false,
      total: false,
      serial: false,
      functional: false,
    },
    seed: (Math.random() * 1e9) | 0,
    pos: [],
    R: [],
    selected: -1,
    witnessNodes: new Set(),
  };

  let lastEval = null;
  let lastEvalAt = 0;
  let lastSaveAt = 0;
  let pointer = {
    id: null,
    dragging: false,
    dragNode: -1,
    downAt: { x: 0, y: 0 },
    moved: 0,
  };

  function rebuildRelation(randomize = true) {
    state.R = new Array(state.n * state.n).fill(false);
    if (randomize) {
      const rnd = mulberry32(state.seed);
      for (let x = 0; x < state.n; x++) {
        for (let y = 0; y < state.n; y++) {
          if (x === y) continue;
          state.R[x * state.n + y] = rnd() < state.densityTarget;
        }
      }
    }
  }

  function rebuildLayout(newSeed = false) {
    if (newSeed) state.seed = ((Math.random() * 1e9) | 0) ^ (Date.now() & 0xffffffff);
    state.pos = makeInitialPositions(state.n, w, h, state.seed);
  }

  function setCanvasSize() {
    const rect = canvas.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function uiToState({ includeSize = false } = {}) {
    if (includeSize) state.n = parseInt(ui.size.value, 10);
    state.speed = parseInt(ui.speed.value, 10);
    state.densityTarget = parseInt(ui.density.value, 10) / 100;
    state.densityWeight = parseInt(ui.densityWeight.value, 10) / 100;

    state.ax.reflexive = ui.axReflexive.checked;
    state.ax.irreflexive = ui.axIrreflexive.checked;
    state.ax.symmetric = ui.axSymmetric.checked;
    state.ax.antisymmetric = ui.axAntisymmetric.checked;
    state.ax.transitive = ui.axTransitive.checked;
    state.ax.total = ui.axTotal.checked;
    state.ax.serial = ui.axSerial.checked;
    state.ax.functional = ui.axFunctional.checked;
  }

  function stateToUi() {
    ui.size.value = String(state.n);
    ui.sizeVal.textContent = String(state.n);

    ui.speed.value = String(state.speed);
    ui.speedVal.textContent = String(state.speed);

    ui.density.value = String(Math.round(state.densityTarget * 100));
    ui.densityVal.textContent = String(Math.round(state.densityTarget * 100));

    ui.densityWeight.value = String(Math.round(state.densityWeight * 100));
    ui.densityWeightVal.textContent = String(Math.round(state.densityWeight * 100));

    ui.axReflexive.checked = state.ax.reflexive;
    ui.axIrreflexive.checked = state.ax.irreflexive;
    ui.axSymmetric.checked = state.ax.symmetric;
    ui.axAntisymmetric.checked = state.ax.antisymmetric;
    ui.axTransitive.checked = state.ax.transitive;
    ui.axTotal.checked = state.ax.total;
    ui.axSerial.checked = state.ax.serial;
    ui.axFunctional.checked = state.ax.functional;

    ui.btnPause.textContent = state.paused ? "Play" : "Pause";
    ui.btnPause.setAttribute("aria-pressed", state.paused ? "true" : "false");
  }

  function saveSoon() {
    const t = nowMs();
    if (t - lastSaveAt < 800) return;
    lastSaveAt = t;
    const payload = {
      n: state.n,
      speed: state.speed,
      densityTarget: state.densityTarget,
      densityWeight: state.densityWeight,
      ax: state.ax,
      seed: state.seed,
      R: state.R,
      pos: state.pos.map((p) => ({ x: p.x, y: p.y })),
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  function load() {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") return false;
      if (!Number.isFinite(data.n) || data.n < 3 || data.n > 24) return false;

      state.n = data.n;
      state.speed = Number.isFinite(data.speed) ? data.speed : state.speed;
      state.densityTarget = Number.isFinite(data.densityTarget) ? clamp01(data.densityTarget) : state.densityTarget;
      state.densityWeight = Number.isFinite(data.densityWeight) ? clamp01(data.densityWeight) : state.densityWeight;
      state.ax = { ...state.ax, ...(data.ax || {}) };
      state.seed = Number.isFinite(data.seed) ? data.seed : state.seed;

      if (Array.isArray(data.R) && data.R.length === state.n * state.n) {
        state.R = data.R.map((v) => !!v);
      } else {
        rebuildRelation(true);
      }

      state.pos = makeInitialPositions(state.n, w, h, state.seed);
      if (Array.isArray(data.pos) && data.pos.length === state.n) {
        for (let i = 0; i < state.n; i++) {
          const p = data.pos[i];
          if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
            state.pos[i].x = p.x;
            state.pos[i].y = p.y;
          }
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  function toggleEdge(x, y, both = false) {
    const i = x * state.n + y;
    state.R[i] = !state.R[i];
    if (both && x !== y) {
      const j = y * state.n + x;
      state.R[j] = state.R[i];
    }
    saveSoon();
  }

  function pickAndNudge(steps) {
    if (state.paused) return;
    if (state.speed <= 0) return;
    if (steps <= 0) return;

    const base = lastEval || evaluate(state.R, state.n, state.ax, state.densityTarget, state.densityWeight);
    let bestPenalty = base.penalty;

    const temp = 0.02 + 0.16 * (state.speed / 100);
    for (let s = 0; s < steps; s++) {
      const x = randInt(state.n);
      const y = randInt(state.n);
      const idx = x * state.n + y;
      const old = state.R[idx];
      state.R[idx] = !old;
      const next = evaluate(state.R, state.n, state.ax, state.densityTarget, state.densityWeight);
      const accept =
        next.penalty <= bestPenalty ||
        Math.random() < Math.exp((bestPenalty - next.penalty) / Math.max(1e-6, temp));
      if (accept) {
        bestPenalty = next.penalty;
        lastEval = next;
      } else {
        state.R[idx] = old;
      }
    }
  }

  function updateUiFromEval(ev) {
    ui.score.textContent = String(ev.score);
    ui.violations.textContent = String(ev.totalViol);
    ui.edges.textContent = String(ev.edgesOff);
    if (ev.witness && ev.witness.text) {
      ui.witness.textContent = `Witness: ${ev.witness.text}`;
    } else {
      ui.witness.textContent = "Witness: none right now.";
    }
  }

  function render() {
    const t = nowMs();

    const proposals = Math.max(0, Math.floor(state.speed / 6));
    pickAndNudge(proposals);

    if (!lastEval || t - lastEvalAt > 120) {
      lastEval = evaluate(state.R, state.n, state.ax, state.densityTarget, state.densityWeight);
      lastEvalAt = t;
      state.witnessNodes = lastEval.witnessNodes;
      updateUiFromEval(lastEval);
    }

    ctx.fillStyle = "#0b0d12";
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = "rgba(255,255,255,.06)";
    ctx.lineWidth = 1;
    const step = 36;
    for (let x = (t / 80) % step; x < w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = (t / 95) % step; y < h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();

    const pos = state.pos;
    const n = state.n;
    const R = state.R;

    const nodeRadius = 15;
    const pad = 26;
    for (let i = 0; i < n; i++) {
      const p = pos[i];
      p.x = Math.max(pad, Math.min(w - pad, p.x));
      p.y = Math.max(pad, Math.min(h - pad, p.y));
    }

    for (let x = 0; x < n; x++) {
      for (let y = 0; y < n; y++) {
        if (x === y) continue;
        if (!R[x * n + y]) continue;
        const a = pos[x];
        const b = pos[y];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const ox = (dx / d) * nodeRadius;
        const oy = (dy / d) * nodeRadius;
        const ax = a.x + ox;
        const ay = a.y + oy;
        const bx = b.x - ox;
        const by = b.y - oy;

        const both = !!R[y * n + x];
        const sign = x < y ? 1 : -1;
        const curve = (both ? 0.18 : 0.08) * d * sign * (x < y ? 1 : 1);
        const highlight = state.witnessNodes.has(x) || state.witnessNodes.has(y);

        const col = highlight ? "rgba(255,207,109,.92)" : "rgba(136,167,255,.55)";
        const alpha = highlight ? 0.95 : 0.55;
        const width = highlight ? 2.2 : 1.4;

        let c = curve;
        if (both) c = curve * (x < y ? 1 : -1);
        drawArrow(ctx, ax, ay, bx, by, col, width, alpha, c, highlight);
      }
    }

    for (let i = 0; i < n; i++) {
      const p = pos[i];
      const selected = i === state.selected;
      const witnessed = state.witnessNodes.has(i);

      const fill = selected ? "#88a7ff" : witnessed ? "#ffcf6d" : "rgba(233,236,245,.92)";
      const stroke = selected ? "rgba(136,167,255,.95)" : witnessed ? "rgba(255,207,109,.95)" : "rgba(255,255,255,.20)";

      ctx.beginPath();
      ctx.arc(p.x, p.y, nodeRadius + 3, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,.22)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(p.x, p.y, nodeRadius, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = stroke;
      ctx.stroke();

      ctx.fillStyle = "#0b0d12";
      ctx.font =
        "12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, Courier New, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i), p.x, p.y + 0.5);
    }

    requestAnimationFrame(render);
  }

  function canvasPointFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left),
      y: (e.clientY - rect.top),
    };
  }

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    const p = canvasPointFromEvent(e);
    pointer.id = e.pointerId;
    pointer.dragging = false;
    pointer.dragNode = nearestNode(state.pos, p.x, p.y, 22);
    pointer.downAt = p;
    pointer.moved = 0;
    if (pointer.dragNode >= 0) {
      pointer.dragging = true;
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (pointer.id !== e.pointerId) return;
    const p = canvasPointFromEvent(e);
    const dx = p.x - pointer.downAt.x;
    const dy = p.y - pointer.downAt.y;
    pointer.moved = Math.max(pointer.moved, Math.hypot(dx, dy));
    if (pointer.dragging && pointer.dragNode >= 0) {
      const node = state.pos[pointer.dragNode];
      node.x = p.x;
      node.y = p.y;
      saveSoon();
    }
  });

  canvas.addEventListener("pointerup", (e) => {
    if (pointer.id !== e.pointerId) return;
    const p = canvasPointFromEvent(e);
    const hit = nearestNode(state.pos, p.x, p.y, 22);
    const isClick = pointer.moved < 6;

    if (isClick) {
      if (hit < 0) {
        state.selected = -1;
      } else if (state.selected < 0) {
        state.selected = hit;
      } else if (state.selected === hit) {
        state.selected = -1;
      } else {
        const both = !!e.shiftKey;
        toggleEdge(state.selected, hit, both);
        state.selected = hit;
      }
    }

    pointer.id = null;
    pointer.dragging = false;
    pointer.dragNode = -1;
  });

  function bindRange(el, valEl, format = (v) => v, { onInput } = {}) {
    const upd = () => {
      valEl.textContent = format(el.value);
    };
    el.addEventListener("input", () => {
      upd();
      if (onInput) onInput();
      else {
        uiToState({ includeSize: false });
        saveSoon();
      }
    });
    upd();
  }

  ui.btnPause.addEventListener("click", () => {
    state.paused = !state.paused;
    stateToUi();
    saveSoon();
  });

  ui.btnRandom.addEventListener("click", () => {
    state.seed = ((Math.random() * 1e9) | 0) ^ (Date.now() & 0xffffffff);
    rebuildRelation(true);
    lastEval = null;
    saveSoon();
  });

  ui.btnReset.addEventListener("click", () => {
    rebuildLayout(true);
    saveSoon();
  });

  ui.size.addEventListener("change", () => {
    const before = state.n;
    uiToState({ includeSize: true });
    if (state.n !== before) {
      rebuildRelation(true);
      rebuildLayout(true);
      state.selected = -1;
      lastEval = null;
      saveSoon();
    }
  });

  for (const el of [
    ui.axReflexive,
    ui.axIrreflexive,
    ui.axSymmetric,
    ui.axAntisymmetric,
    ui.axTransitive,
    ui.axTotal,
    ui.axSerial,
    ui.axFunctional,
  ]) {
    el.addEventListener("change", () => {
      uiToState({ includeSize: false });
      lastEval = null;
      saveSoon();
    });
  }

  bindRange(ui.size, ui.sizeVal, (v) => v, { onInput: () => {} });
  bindRange(ui.speed, ui.speedVal, (v) => v);
  bindRange(ui.density, ui.densityVal, (v) => v);
  bindRange(ui.densityWeight, ui.densityWeightVal, (v) => v);

  const boot = () => {
    setCanvasSize();
    const loaded = load();
    if (!loaded) {
      rebuildRelation(true);
      rebuildLayout(false);
    }
    stateToUi();
    lastEval = null;
    updateUiFromEval(evaluate(state.R, state.n, state.ax, state.densityTarget, state.densityWeight));
    requestAnimationFrame(render);
  };

  const ro = new ResizeObserver(() => {
    const prevW = w;
    const prevH = h;
    setCanvasSize();
    if (prevW !== w || prevH !== h) {
      if (!state.pos.length) return;
      for (const p of state.pos) {
        p.x = p.x * (w / Math.max(1, prevW));
        p.y = p.y * (h / Math.max(1, prevH));
      }
    }
  });
  ro.observe(canvas);

  window.addEventListener("visibilitychange", () => {
    saveSoon();
  });

  boot();
}

main();
