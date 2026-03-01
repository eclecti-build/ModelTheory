const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

const canvas = /** @type {HTMLCanvasElement} */ ($("#canvas"));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: false }));

const ui = {
  size: /** @type {HTMLInputElement} */ ($("#size")),
  sizeValue: $("#sizeValue"),
  btnRandom: $("#btnRandom"),
  btnSearch: $("#btnSearch"),
  btnClear: $("#btnClear"),
  score: $("#score"),
  statusList: $("#statusList"),
  searchNote: $("#searchNote"),
  ax: {
    noLoops: /** @type {HTMLInputElement} */ ($("#axNoLoops")),
    functional: /** @type {HTMLInputElement} */ ($("#axFunctional")),
    total: /** @type {HTMLInputElement} */ ($("#axTotal")),
    injective: /** @type {HTMLInputElement} */ ($("#axInjective")),
    markedNoIncoming: /** @type {HTMLInputElement} */ ($("#axMarkedNoIncoming")),
    markedClosed: /** @type {HTMLInputElement} */ ($("#axMarkedClosed")),
  },
};

/** @type {{ w: number, h: number, dpr: number }} */
const view = { w: 640, h: 480, dpr: 1 };

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  view.w = Math.max(10, Math.floor(rect.width));
  view.h = Math.max(10, Math.floor(rect.height));
  view.dpr = dpr;
  canvas.width = Math.floor(view.w * dpr);
  canvas.height = Math.floor(view.h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

new ResizeObserver(() => resizeCanvas()).observe(canvas);
window.addEventListener("resize", resizeCanvas, { passive: true });
resizeCanvas();

const NODE_R = 18;
const NODE_INNER_R = 10;

/** @typedef {{ x: number, y: number, vx: number, vy: number, marked: boolean }} Node */
/** @typedef {{ n: number, nodes: Node[], edges: boolean[][] }} Model */

/** @type {Model} */
let model = makeModel(parseInt(ui.size.value, 10));

/** @type {{ kind: 'none' } | { kind: 'move', i: number, dx: number, dy: number } | { kind: 'edge', from: number, px: number, py: number, hover: number }} */
let drag = { kind: "none" };

/** @type {{ active: boolean, x: number, y: number, i: number, startedAt: number, moved: boolean, startDist: number }} */
let press = { active: false, x: 0, y: 0, i: -1, startedAt: 0, moved: false, startDist: 0 };

let lastT = performance.now();

let worker = null;
let requestId = 0;
let searching = false;
let liveRequest = -1;

try {
  worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
  worker.onmessage = (ev) => onWorkerMessage(ev.data);
} catch {
  worker = null;
}

function getAxioms() {
  return {
    noLoops: ui.ax.noLoops.checked,
    functional: ui.ax.functional.checked,
    total: ui.ax.total.checked,
    injective: ui.ax.injective.checked,
    markedNoIncoming: ui.ax.markedNoIncoming.checked,
    markedClosed: ui.ax.markedClosed.checked,
  };
}

function makeModel(n) {
  const nodes = [];
  const cx = view.w * 0.62;
  const cy = view.h * 0.52;
  const r = Math.min(view.w, view.h) * 0.28;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    nodes.push({
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r,
      vx: 0,
      vy: 0,
      marked: Math.random() < 0.25,
    });
  }
  const edges = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
  return { n, nodes, edges };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function pickNode(x, y) {
  let best = -1;
  let bestD2 = (NODE_R + 8) * (NODE_R + 8);
  for (let i = 0; i < model.n; i++) {
    const n = model.nodes[i];
    const d2 = dist2(x, y, n.x, n.y);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  return { i: best, d: Math.sqrt(bestD2) };
}

function edgeCountOut(i) {
  let c = 0;
  for (let j = 0; j < model.n; j++) if (model.edges[i][j]) c++;
  return c;
}

function edgeCountIn(j) {
  let c = 0;
  for (let i = 0; i < model.n; i++) if (model.edges[i][j]) c++;
  return c;
}

function evaluateAxioms(axioms) {
  const n = model.n;
  const marked = model.nodes.map((nd) => nd.marked);

  const res = [
    {
      id: "noLoops",
      name: "No loops",
      enabled: axioms.noLoops,
      ok: true,
      note: "",
    },
    {
      id: "functional",
      name: "At most one arrow out of each node",
      enabled: axioms.functional,
      ok: true,
      note: "",
    },
    {
      id: "total",
      name: "Everyone points to someone",
      enabled: axioms.total,
      ok: true,
      note: "",
    },
    {
      id: "injective",
      name: "No two nodes point to the same node",
      enabled: axioms.injective,
      ok: true,
      note: "",
    },
    {
      id: "markedNoIncoming",
      name: "Marked nodes have no incoming arrows",
      enabled: axioms.markedNoIncoming,
      ok: true,
      note: "",
    },
    {
      id: "markedClosed",
      name: "Marked nodes only point to marked nodes",
      enabled: axioms.markedClosed,
      ok: true,
      note: "",
    },
  ];

  if (axioms.noLoops) {
    let bad = 0;
    for (let i = 0; i < n; i++) if (model.edges[i][i]) bad++;
    if (bad) {
      res[0].ok = false;
      res[0].note = `${bad} loop${bad === 1 ? "" : "s"}`;
    }
  }

  if (axioms.functional) {
    let bad = 0;
    for (let i = 0; i < n; i++) if (edgeCountOut(i) > 1) bad++;
    if (bad) {
      res[1].ok = false;
      res[1].note = `${bad} node${bad === 1 ? "" : "s"} with 2+ outgoing`;
    }
  }

  if (axioms.total) {
    let bad = 0;
    for (let i = 0; i < n; i++) if (edgeCountOut(i) < 1) bad++;
    if (bad) {
      res[2].ok = false;
      res[2].note = `${bad} node${bad === 1 ? "" : "s"} with no outgoing`;
    }
  }

  if (axioms.injective) {
    let bad = 0;
    for (let j = 0; j < n; j++) if (edgeCountIn(j) > 1) bad++;
    if (bad) {
      res[3].ok = false;
      res[3].note = `${bad} node${bad === 1 ? "" : "s"} with 2+ incoming`;
    }
  }

  if (axioms.markedNoIncoming) {
    let bad = 0;
    for (let j = 0; j < n; j++) {
      if (marked[j] && edgeCountIn(j) > 0) bad++;
    }
    if (bad) {
      res[4].ok = false;
      res[4].note = `${bad} marked node${bad === 1 ? "" : "s"} has incoming`;
    }
  }

  if (axioms.markedClosed) {
    let bad = 0;
    for (let i = 0; i < n; i++) {
      if (!marked[i]) continue;
      for (let j = 0; j < n; j++) {
        if (model.edges[i][j] && !marked[j]) bad++;
      }
    }
    if (bad) {
      res[5].ok = false;
      res[5].note = `${bad} edge${bad === 1 ? "" : "s"} exits the marked set`;
    }
  }

  const enabled = res.filter((r) => r.enabled);
  const okCount = enabled.filter((r) => r.ok).length;
  return { list: res, okCount, enabledCount: enabled.length };
}

function renderStatus() {
  const axioms = getAxioms();
  const evald = evaluateAxioms(axioms);
  const enabled = Math.max(1, evald.enabledCount);
  const pct = Math.round((evald.okCount / enabled) * 100);

  ui.score.innerHTML = "";
  const scoreText = document.createElement("div");
  scoreText.textContent = `Satisfied: ${evald.okCount} / ${evald.enabledCount}`;
  const bar = document.createElement("div");
  bar.className = "bar";
  const fill = document.createElement("div");
  fill.className = "fill";
  fill.style.width = `${pct}%`;
  bar.appendChild(fill);
  ui.score.appendChild(scoreText);
  ui.score.appendChild(bar);

  ui.statusList.innerHTML = "";
  for (const r of evald.list) {
    const item = document.createElement("div");
    item.className = "statusItem";
    const pill = document.createElement("div");
    pill.className = `pill ${!r.enabled ? "" : r.ok ? "ok" : "bad"}`;
    pill.title = r.enabled ? (r.ok ? "holds" : "fails") : "not checked";
    const text = document.createElement("div");
    const label = r.enabled ? r.name : `${r.name} (off)`;
    text.textContent = r.note ? `${label}. ${r.note}.` : `${label}.`;
    item.appendChild(pill);
    item.appendChild(text);
    ui.statusList.appendChild(item);
  }
}

function clearEdges() {
  for (let i = 0; i < model.n; i++) for (let j = 0; j < model.n; j++) model.edges[i][j] = false;
}

function randomize() {
  const ax = getAxioms();
  const n = model.n;
  clearEdges();
  for (let i = 0; i < n; i++) model.nodes[i].marked = Math.random() < 0.25;

  const density = ax.functional ? 0.55 : 0.18;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (ax.noLoops && i === j) continue;
      model.edges[i][j] = Math.random() < density;
    }
  }

  if (ax.functional) {
    for (let i = 0; i < n; i++) {
      const outs = [];
      for (let j = 0; j < n; j++) if (model.edges[i][j]) outs.push(j);
      while (outs.length > 1) {
        const k = Math.floor(Math.random() * outs.length);
        const j = outs.splice(k, 1)[0];
        model.edges[i][j] = false;
      }
    }
  }

  if (ax.total) {
    for (let i = 0; i < n; i++) {
      if (edgeCountOut(i) > 0) continue;
      let j = Math.floor(Math.random() * n);
      if (ax.noLoops && j === i) j = (j + 1) % n;
      model.edges[i][j] = true;
    }
  }

  renderStatus();
}

function resetModel(n) {
  model = makeModel(n);
  renderStatus();
}

function onWorkerMessage(msg) {
  if (!msg || typeof msg !== "object") return;
  if (msg.type === "result" && msg.requestId === liveRequest) {
    searching = false;
    liveRequest = -1;
    ui.btnSearch.textContent = "Find a model";
    ui.searchNote.textContent = "Found one. You can edit it.";
    applyFoundModel(msg.model);
    renderStatus();
  }
  if (msg.type === "fail" && msg.requestId === liveRequest) {
    searching = false;
    liveRequest = -1;
    ui.btnSearch.textContent = "Find a model";
    ui.searchNote.textContent = "No model found in the time budget. Try smaller size or relax axioms.";
    renderStatus();
  }
}

function applyFoundModel(found) {
  if (!found || typeof found.n !== "number") return;
  const n = clamp(found.n | 0, 2, 9);
  if (n !== model.n) resetModel(n);

  for (let i = 0; i < model.n; i++) model.nodes[i].marked = false;
  const marksMask = typeof found.marksMask === "number" ? found.marksMask : 0;
  for (let i = 0; i < model.n; i++) model.nodes[i].marked = ((marksMask >>> i) & 1) === 1;

  clearEdges();
  if (Array.isArray(found.outs)) {
    for (let i = 0; i < model.n; i++) {
      const j = found.outs[i];
      if (typeof j === "number" && j >= 0 && j < model.n) model.edges[i][j] = true;
    }
    return;
  }
  if (Array.isArray(found.rows)) {
    for (let i = 0; i < model.n; i++) {
      const row = found.rows[i] >>> 0;
      for (let j = 0; j < model.n; j++) model.edges[i][j] = ((row >>> j) & 1) === 1;
    }
  }
}

function startSearch() {
  if (searching) {
    liveRequest = -1;
    searching = false;
    ui.btnSearch.textContent = "Find a model";
    ui.searchNote.textContent = "Canceled.";
    return;
  }

  const ax = getAxioms();
  ui.searchNote.textContent = worker ? "Searching in a worker." : "Searching on the main thread.";
  searching = true;
  ui.btnSearch.textContent = "Cancel search";
  liveRequest = ++requestId;

  const payload = { type: "search", requestId: liveRequest, n: model.n, axioms: ax, seed: Math.floor(Math.random() * 2 ** 31) };
  if (worker) {
    worker.postMessage(payload);
    return;
  }
  const found = fallbackSearch(payload);
  if (liveRequest !== payload.requestId) return;
  if (found) onWorkerMessage({ type: "result", requestId: payload.requestId, model: found });
  else onWorkerMessage({ type: "fail", requestId: payload.requestId });
}

function fallbackSearch({ n, axioms, seed }) {
  let x = (seed | 0) ^ 0x517cc1b7;
  const rnd = () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 2 ** 32;
  };

  const timeBudgetMs = 180;
  const t0 = performance.now();

  const marksCount = 1 << n;
  const markOrder = Array.from({ length: marksCount }, (_, i) => i);
  for (let i = markOrder.length - 1; i > 0; i--) {
    const j = (rnd() * (i + 1)) | 0;
    [markOrder[i], markOrder[j]] = [markOrder[j], markOrder[i]];
  }

  if (axioms.functional) {
    for (const marksMask of markOrder) {
      const out = Array.from({ length: n }, () => -2);
      const incoming = Array.from({ length: n }, () => 0);

      const backtrack = (i) => {
        if (performance.now() - t0 > timeBudgetMs) return false;
        if (i >= n) return true;

        const candidates = [];
        if (!axioms.total) candidates.push(-1);
        for (let y = 0; y < n; y++) {
          if (axioms.noLoops && y === i) continue;
          if (axioms.markedClosed && ((marksMask >>> i) & 1) === 1 && ((marksMask >>> y) & 1) === 0) continue;
          candidates.push(y);
        }
        for (let k = candidates.length - 1; k > 0; k--) {
          const j = (rnd() * (k + 1)) | 0;
          [candidates[k], candidates[j]] = [candidates[j], candidates[k]];
        }

        for (const y of candidates) {
          if (y !== -1) {
            if (axioms.injective && incoming[y] >= 1) continue;
            if (axioms.markedNoIncoming && ((marksMask >>> y) & 1) === 1) continue;
          }
          out[i] = y;
          if (y !== -1) incoming[y] += 1;
          if (backtrack(i + 1)) return true;
          if (y !== -1) incoming[y] -= 1;
          out[i] = -2;
        }
        return false;
      };

      if (backtrack(0)) return { n, marksMask, outs: out };
      if (performance.now() - t0 > timeBudgetMs) break;
    }
    return null;
  }

  for (let iter = 0; iter < 6000; iter++) {
    if (performance.now() - t0 > timeBudgetMs) break;
    const marksMask = (rnd() * marksCount) | 0;
    const rows = Array.from({ length: n }, () => 0);

    for (let i = 0; i < n; i++) {
      let row = 0;
      for (let j = 0; j < n; j++) {
        if (axioms.noLoops && i === j) continue;
        if (axioms.markedClosed && ((marksMask >>> i) & 1) === 1 && ((marksMask >>> j) & 1) === 0) continue;
        if (rnd() < 0.22) row |= 1 << j;
      }
      if (axioms.total && row === 0) {
        let j = (rnd() * n) | 0;
        if (axioms.noLoops && j === i) j = (j + 1) % n;
        if (axioms.markedClosed && ((marksMask >>> i) & 1) === 1 && ((marksMask >>> j) & 1) === 0) {
          const markedIdx = [];
          for (let k = 0; k < n; k++) if (((marksMask >>> k) & 1) === 1) markedIdx.push(k);
          if (markedIdx.length) j = markedIdx[(rnd() * markedIdx.length) | 0];
        }
        row |= 1 << j;
      }
      rows[i] = row >>> 0;
    }

    const ok = checkRows(n, rows, marksMask, axioms);
    if (ok) return { n, marksMask, rows };
  }
  return null;
}

function checkRows(n, rows, marksMask, axioms) {
  if (axioms.noLoops) {
    for (let i = 0; i < n; i++) if (((rows[i] >>> i) & 1) === 1) return false;
  }
  if (axioms.functional) {
    for (let i = 0; i < n; i++) {
      const row = rows[i] >>> 0;
      if (row && (row & (row - 1))) return false;
    }
  }
  if (axioms.total) {
    for (let i = 0; i < n; i++) if ((rows[i] >>> 0) === 0) return false;
  }
  if (axioms.injective || axioms.markedNoIncoming) {
    const inCount = Array.from({ length: n }, () => 0);
    for (let i = 0; i < n; i++) {
      let row = rows[i] >>> 0;
      while (row) {
        const lsb = row & -row;
        const j = 31 - Math.clz32(lsb);
        inCount[j] += 1;
        row ^= lsb;
      }
    }
    if (axioms.injective) for (let j = 0; j < n; j++) if (inCount[j] > 1) return false;
    if (axioms.markedNoIncoming) {
      for (let j = 0; j < n; j++) {
        if (((marksMask >>> j) & 1) === 1 && inCount[j] > 0) return false;
      }
    }
  }
  if (axioms.markedClosed) {
    for (let i = 0; i < n; i++) {
      if (((marksMask >>> i) & 1) === 0) continue;
      const row = rows[i] >>> 0;
      const exits = row & ~marksMask;
      if (exits) return false;
    }
  }
  return true;
}

function onPointerDown(e) {
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const picked = pickNode(x, y);
  press = { active: true, x, y, i: picked.i, startedAt: performance.now(), moved: false, startDist: picked.i >= 0 ? Math.sqrt(dist2(x, y, model.nodes[picked.i].x, model.nodes[picked.i].y)) : 999 };

  if (picked.i >= 0) {
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
  }
}

function onPointerMove(e) {
  if (!press.active) return;
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const dx = x - press.x;
  const dy = y - press.y;
  if (dx * dx + dy * dy > 12 * 12) press.moved = true;

  if (press.i < 0) return;

  if (drag.kind === "none") {
    if (!press.moved) return;
    const i = press.i;
    if (press.startDist <= NODE_INNER_R) {
      drag = { kind: "move", i, dx: model.nodes[i].x - x, dy: model.nodes[i].y - y };
    } else if (press.startDist <= NODE_R + 2) {
      drag = { kind: "edge", from: i, px: x, py: y, hover: pickNode(x, y).i };
    }
    return;
  }

  if (drag.kind === "move") {
    const i = drag.i;
    const nd = model.nodes[i];
    nd.x = clamp(x + drag.dx, NODE_R, view.w - NODE_R);
    nd.y = clamp(y + drag.dy, NODE_R, view.h - NODE_R);
    nd.vx *= 0.4;
    nd.vy *= 0.4;
    renderStatus();
  } else if (drag.kind === "edge") {
    drag.px = x;
    drag.py = y;
    drag.hover = pickNode(x, y).i;
  }
}

function onPointerUp(e) {
  if (!press.active) return;
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;

  if (press.i >= 0 && drag.kind === "none") {
    if (!press.moved) {
      model.nodes[press.i].marked = !model.nodes[press.i].marked;
      renderStatus();
    }
  }

  if (drag.kind === "edge") {
    const from = drag.from;
    const to = pickNode(x, y).i;
    if (to >= 0) {
      if (e.shiftKey) model.edges[from][to] = false;
      else model.edges[from][to] = !model.edges[from][to];
      renderStatus();
    }
  }

  press.active = false;
  drag = { kind: "none" };
  try {
    canvas.releasePointerCapture(e.pointerId);
  } catch {
    // ignore
  }
}

canvas.addEventListener("pointerdown", onPointerDown);
canvas.addEventListener("pointermove", onPointerMove);
canvas.addEventListener("pointerup", onPointerUp);
canvas.addEventListener("pointercancel", onPointerUp);

document.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    randomize();
  }
});

ui.btnRandom.addEventListener("click", () => randomize());
ui.btnClear.addEventListener("click", () => {
  clearEdges();
  for (const nd of model.nodes) nd.marked = false;
  renderStatus();
});
ui.btnSearch.addEventListener("click", () => startSearch());

ui.size.addEventListener("input", () => {
  const n = parseInt(ui.size.value, 10);
  ui.sizeValue.textContent = `${n}`;
});
ui.size.addEventListener("change", () => {
  const n = parseInt(ui.size.value, 10);
  resetModel(n);
});

for (const k of Object.values(ui.ax)) k.addEventListener("change", () => renderStatus());

function step(t) {
  const dt = Math.min(0.03, Math.max(0.001, (t - lastT) / 1000));
  lastT = t;

  const cx = view.w * 0.58;
  const cy = view.h * 0.52;

  for (let i = 0; i < model.n; i++) {
    const nd = model.nodes[i];
    const fx = (cx - nd.x) * 0.0009;
    const fy = (cy - nd.y) * 0.0009;
    nd.vx += fx;
    nd.vy += fy;
    nd.vx *= 0.985;
    nd.vy *= 0.985;
    if (drag.kind !== "move" || drag.i !== i) {
      nd.x = clamp(nd.x + nd.vx * (dt * 60), NODE_R, view.w - NODE_R);
      nd.y = clamp(nd.y + nd.vy * (dt * 60), NODE_R, view.h - NODE_R);
    }
  }

  draw();
  requestAnimationFrame(step);
}

function draw() {
  ctx.fillStyle = "#070a12";
  ctx.fillRect(0, 0, view.w, view.h);

  drawEdges();
  drawNodes();
  if (drag.kind === "edge") drawEdgePreview();
}

function drawEdges() {
  const n = model.n;
  const glow = ctx.createRadialGradient(view.w * 0.5, view.h * 0.55, 0, view.w * 0.5, view.h * 0.55, Math.max(view.w, view.h) * 0.7);
  glow.addColorStop(0, "rgba(129,156,255,0.07)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, view.w, view.h);

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (!model.edges[i][j]) continue;
      const a = model.nodes[i];
      const b = model.nodes[j];
      drawArrow(a.x, a.y, b.x, b.y, i === j ? 0.9 : 0.55, false);
    }
  }
}

function drawEdgePreview() {
  const from = model.nodes[drag.from];
  const toI = drag.hover;
  if (toI >= 0) {
    const to = model.nodes[toI];
    drawArrow(from.x, from.y, to.x, to.y, 0.55, true);
  } else {
    drawArrow(from.x, from.y, drag.px, drag.py, 0.4, true);
  }
}

function drawArrow(x1, y1, x2, y2, alpha, isPreview) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const d = Math.max(0.0001, Math.hypot(dx, dy));
  const ux = dx / d;
  const uy = dy / d;

  const sx = x1 + ux * (NODE_R + 2);
  const sy = y1 + uy * (NODE_R + 2);
  const ex = x2 - ux * (NODE_R + 6);
  const ey = y2 - uy * (NODE_R + 6);

  const nx = -uy;
  const ny = ux;
  const bend = clamp(d / 220, 0.1, 0.9) * 18;
  const cx = (sx + ex) * 0.5 + nx * bend;
  const cy = (sy + ey) * 0.5 + ny * bend;

  ctx.lineWidth = isPreview ? 2.2 : 2.0;
  ctx.strokeStyle = isPreview ? `rgba(255,255,255,${0.38 * alpha})` : `rgba(129,156,255,${0.75 * alpha})`;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(cx, cy, ex, ey);
  ctx.stroke();

  const tx = ex - cx;
  const ty = ey - cy;
  const td = Math.max(0.0001, Math.hypot(tx, ty));
  const tux = tx / td;
  const tuy = ty / td;
  const ah = 8;
  const aw = 5;
  const ax = ex;
  const ay = ey;
  const lx = ax - tux * ah + -tuy * aw;
  const ly = ay - tuy * ah + tux * aw;
  const rx = ax - tux * ah + tuy * aw;
  const ry = ay - tuy * ah + -tux * aw;

  ctx.fillStyle = isPreview ? `rgba(255,255,255,${0.46 * alpha})` : `rgba(129,156,255,${0.85 * alpha})`;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(lx, ly);
  ctx.lineTo(rx, ry);
  ctx.closePath();
  ctx.fill();
}

function drawNodes() {
  for (let i = 0; i < model.n; i++) {
    const nd = model.nodes[i];
    const ring = nd.marked ? "rgba(255,214,115,0.9)" : "rgba(233,238,252,0.72)";
    const fill = nd.marked ? "rgba(255,214,115,0.14)" : "rgba(233,238,252,0.08)";

    ctx.beginPath();
    ctx.arc(nd.x, nd.y, NODE_R + 6, 0, Math.PI * 2);
    ctx.fillStyle = nd.marked ? "rgba(255,214,115,0.06)" : "rgba(129,156,255,0.05)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(nd.x, nd.y, NODE_R, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = ring;
    ctx.stroke();

    ctx.fillStyle = "rgba(233,238,252,0.92)";
    ctx.font = "12px ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i + 1), nd.x, nd.y);
  }
}

renderStatus();
requestAnimationFrame(step);
