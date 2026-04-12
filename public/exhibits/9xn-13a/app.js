const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

const state = {
  n: 6,
  E: /** @type {boolean[][]} */ ([]),
  pickedNode: /** @type {number|null} */ (null),
  pickedCell: /** @type {{i:number,j:number}|null} */ (null),
  showMatrix: true,
  showLabels: true,
  reduceMotion: false,
};

const canvas = /** @type {HTMLCanvasElement} */ ($("#canvas"));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
const statusEl = $("#status");
const nSlider = /** @type {HTMLInputElement} */ ($("#nSlider"));
const nValue = $("#nValue");
const randomBtn = /** @type {HTMLButtonElement} */ ($("#randomBtn"));
const clearBtn = /** @type {HTMLButtonElement} */ ($("#clearBtn"));
const showMatrixEl = /** @type {HTMLInputElement} */ ($("#showMatrix"));
const showLabelsEl = /** @type {HTMLInputElement} */ ($("#showLabels"));
const reduceMotionEl = /** @type {HTMLInputElement} */ ($("#reduceMotion"));
const matrixCard = $("#matrixCard");
const matrixWrap = $("#matrixWrap");
const sentencesEl = $("#sentences");

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function initE(n) {
  const E = Array.from({ length: n }, () => Array.from({ length: n }, () => false));
  return E;
}

function resizeWithDPR() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return { w, h, dpr };
}

function nodeLayout(n, w, h) {
  const cx = w / 2;
  const cy = h / 2;
  const R = Math.min(w, h) * 0.34;
  const rNode = clamp(Math.min(w, h) * 0.035, 10, 18);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    pts.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R });
  }
  return { pts, rNode, cx, cy };
}

function setStatus(text) {
  statusEl.textContent = text;
}

function toggleEdge(i, j) {
  state.E[i][j] = !state.E[i][j];
  state.pickedCell = { i, j };
  renderAll();
}

function clearPickedAfter(ms) {
  if (state.reduceMotion) return;
  window.setTimeout(() => {
    state.pickedCell = null;
    renderAll();
  }, ms);
}

function describeNode(i) {
  return state.showLabels ? String.fromCharCode(65 + i) : String(i + 1);
}

function formatPair(i, j) {
  return `(${describeNode(i)}, ${describeNode(j)})`;
}

function evalSentences() {
  const n = state.n;
  const E = state.E;

  /** @type {Array<{id:string, formula:string, explain:(r:any)=>string, result:()=>any}>} */
  const sentences = [
    {
      id: "out",
      formula: "∀x ∃y  E(x,y)",
      result: () => {
        for (let x = 0; x < n; x++) {
          let ok = false;
          for (let y = 0; y < n; y++) if (E[x][y]) { ok = true; break; }
          if (!ok) return { value: false, badX: x };
        }
        const wit = Array.from({ length: n }, (_, x) => {
          for (let y = 0; y < n; y++) if (E[x][y]) return { x, y };
          return { x, y: 0 };
        });
        return { value: true, wit };
      },
      explain: (r) =>
        r.value
          ? `Every node has an outgoing arrow. Example witnesses: ${r.wit.slice(0, 3).map((p) => formatPair(p.x, p.y)).join(", ")}.`
          : `Node ${describeNode(r.badX)} has no outgoing arrow.`,
    },
    {
      id: "in",
      formula: "∀x ∃y  E(y,x)",
      result: () => {
        for (let x = 0; x < n; x++) {
          let ok = false;
          for (let y = 0; y < n; y++) if (E[y][x]) { ok = true; break; }
          if (!ok) return { value: false, badX: x };
        }
        const wit = Array.from({ length: n }, (_, x) => {
          for (let y = 0; y < n; y++) if (E[y][x]) return { x, y };
          return { x, y: 0 };
        });
        return { value: true, wit };
      },
      explain: (r) =>
        r.value
          ? `Every node has an incoming arrow. Example witnesses: ${r.wit.slice(0, 3).map((p) => formatPair(p.y, p.x)).join(", ")}.`
          : `Node ${describeNode(r.badX)} has no incoming arrow.`,
    },
    {
      id: "source",
      formula: "∃x ∀y  E(x,y)",
      result: () => {
        for (let x = 0; x < n; x++) {
          let ok = true;
          for (let y = 0; y < n; y++) if (!E[x][y]) { ok = false; break; }
          if (ok) return { value: true, x };
        }
        return { value: false };
      },
      explain: (r) =>
        r.value
          ? `Node ${describeNode(r.x)} points to every node (including itself).`
          : `No single node points to every node.`,
    },
    {
      id: "sink",
      formula: "∃x ∀y  E(y,x)",
      result: () => {
        for (let x = 0; x < n; x++) {
          let ok = true;
          for (let y = 0; y < n; y++) if (!E[y][x]) { ok = false; break; }
          if (ok) return { value: true, x };
        }
        return { value: false };
      },
      explain: (r) =>
        r.value
          ? `Every node points into ${describeNode(r.x)} (including itself).`
          : `No single node receives arrows from every node.`,
    },
    {
      id: "irreflexive",
      formula: "∀x  ¬E(x,x)",
      result: () => {
        for (let x = 0; x < n; x++) if (E[x][x]) return { value: false, x };
        return { value: true };
      },
      explain: (r) =>
        r.value ? `No loops.` : `There is a loop at ${describeNode(r.x)}.`,
    },
    {
      id: "symmetric",
      formula: "∀x∀y (E(x,y) → E(y,x))",
      result: () => {
        for (let x = 0; x < n; x++) {
          for (let y = 0; y < n; y++) {
            if (E[x][y] && !E[y][x]) return { value: false, x, y };
          }
        }
        return { value: true };
      },
      explain: (r) =>
        r.value ? `Every arrow is matched by its reverse.` : `Arrow ${formatPair(r.x, r.y)} has no reverse.`,
    },
    {
      id: "transitive",
      formula: "∀x∀y∀z ((E(x,y) ∧ E(y,z)) → E(x,z))",
      result: () => {
        for (let x = 0; x < n; x++) {
          for (let y = 0; y < n; y++) {
            if (!E[x][y]) continue;
            for (let z = 0; z < n; z++) {
              if (E[y][z] && !E[x][z]) return { value: false, x, y, z };
            }
          }
        }
        return { value: true };
      },
      explain: (r) =>
        r.value ? `Composed arrows always exist.` : `Have ${formatPair(r.x, r.y)} and ${formatPair(r.y, r.z)} but not ${formatPair(r.x, r.z)}.`,
    },
    {
      id: "tournament",
      formula: "∀x∀y (x≠y → (E(x,y) ∨ E(y,x)))",
      result: () => {
        for (let x = 0; x < n; x++) {
          for (let y = 0; y < n; y++) {
            if (x === y) continue;
            if (!E[x][y] && !E[y][x]) return { value: false, x, y };
          }
        }
        return { value: true };
      },
      explain: (r) =>
        r.value ? `Between any two distinct nodes, at least one arrow exists.` : `No arrow between ${describeNode(r.x)} and ${describeNode(r.y)}.`,
    },
  ];

  return sentences.map((s) => {
    const r = s.result();
    return { id: s.id, formula: s.formula, value: r.value, explanation: s.explain(r), raw: r };
  });
}

function renderSentences() {
  const rows = evalSentences();
  sentencesEl.innerHTML = "";
  for (const row of rows) {
    const li = document.createElement("li");
    li.className = "sentence";

    const badge = document.createElement("div");
    badge.className = `badge ${row.value ? "good" : "bad"}`;
    badge.title = row.value ? "true" : "false";

    const body = document.createElement("div");
    body.className = "body";

    const formula = document.createElement("div");
    formula.className = "formula";
    formula.textContent = row.formula;

    const explain = document.createElement("div");
    explain.className = "explain";
    explain.textContent = row.explanation;

    body.appendChild(formula);
    body.appendChild(explain);
    li.appendChild(badge);
    li.appendChild(body);
    sentencesEl.appendChild(li);
  }
}

function renderMatrix() {
  matrixCard.style.display = state.showMatrix ? "" : "none";
  if (!state.showMatrix) return;

  const n = state.n;
  const grid = document.createElement("div");
  grid.className = "grid";
  grid.style.gridTemplateColumns = `repeat(${n + 1}, auto)`;

  const addCell = (text, cls, onClick) => {
    const cell = document.createElement("div");
    cell.className = `cell ${cls || ""}`.trim();
    cell.textContent = text;
    if (onClick) cell.addEventListener("click", onClick);
    grid.appendChild(cell);
  };

  addCell(" ", "h");
  for (let j = 0; j < n; j++) addCell(describeNode(j), "h");

  for (let i = 0; i < n; i++) {
    addCell(describeNode(i), "h");
    for (let j = 0; j < n; j++) {
      const on = state.E[i][j];
      const isPick = state.pickedCell && state.pickedCell.i === i && state.pickedCell.j === j;
      addCell(on ? "1" : "0", `${on ? "on" : ""} ${isPick ? "pick" : ""}`.trim(), () => {
        toggleEdge(i, j);
        clearPickedAfter(450);
      });
    }
  }

  matrixWrap.innerHTML = "";
  matrixWrap.appendChild(grid);
}

function drawArrow(from, to, rNode, color, width, curvedSign) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy) || 1;

  const ux = dx / dist;
  const uy = dy / dist;
  const sx = from.x + ux * (rNode + 2);
  const sy = from.y + uy * (rNode + 2);
  const ex = to.x - ux * (rNode + 6);
  const ey = to.y - uy * (rNode + 6);

  const nx = -uy;
  const ny = ux;
  const bend = clamp(dist * 0.10, 8, 26) * (curvedSign || 0);
  const cx = (sx + ex) / 2 + nx * bend;
  const cy = (sy + ey) / 2 + ny * bend;

  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(cx, cy, ex, ey);
  ctx.stroke();

  const t = 0.92;
  const qx = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cx + t * t * ex;
  const qy = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cy + t * t * ey;
  const tx = 2 * (1 - t) * (cx - sx) + 2 * t * (ex - cx);
  const ty = 2 * (1 - t) * (cy - sy) + 2 * t * (ey - cy);
  const tlen = Math.hypot(tx, ty) || 1;
  const hx = tx / tlen;
  const hy = ty / tlen;

  const ah = 10 + width * 1.2;
  const aw = 7 + width * 0.9;
  const ax = qx;
  const ay = qy;

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(ax - hx * ah + -hy * aw, ay - hy * ah + hx * aw);
  ctx.lineTo(ax - hx * ah - -hy * aw, ay - hy * ah - hx * aw);
  ctx.closePath();
  ctx.fill();
}

function drawLoop(p, rNode, color, width) {
  const loopR = rNode * 0.95;
  const ox = p.x + rNode * 0.55;
  const oy = p.y - rNode * 0.75;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(ox, oy, loopR, Math.PI * 0.15, Math.PI * 1.85);
  ctx.stroke();

  const ax = ox + Math.cos(Math.PI * 0.15) * loopR;
  const ay = oy + Math.sin(Math.PI * 0.15) * loopR;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(ax - 10, ay + 3);
  ctx.lineTo(ax - 2, ay + 11);
  ctx.closePath();
  ctx.fill();
}

function renderCanvas() {
  const { w, h, dpr } = resizeWithDPR();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const { pts, rNode } = nodeLayout(state.n, w, h);
  const picked = state.pickedNode;

  const gridColor = "rgba(255,255,255,.06)";
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 1;
  const step = Math.max(30, Math.min(52, Math.min(w, h) / 11));
  for (let x = (w % step) / 2; x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = (h % step) / 2; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // edges
  for (let i = 0; i < state.n; i++) {
    for (let j = 0; j < state.n; j++) {
      if (!state.E[i][j]) continue;
      const isLoop = i === j;
      const isPickedEdge = state.pickedCell && state.pickedCell.i === i && state.pickedCell.j === j;
      const base = "rgba(124,140,255,.78)";
      const hi = "rgba(68,227,177,.92)";
      const color = isPickedEdge ? hi : base;
      const width = isPickedEdge ? 2.8 * dpr : 2.1 * dpr;
      if (isLoop) {
        drawLoop(pts[i], rNode, color, width);
        continue;
      }
      const both = state.E[j][i];
      const curvedSign = both ? (i < j ? 1 : -1) : 0;
      drawArrow(pts[i], pts[j], rNode, color, width, curvedSign);
    }
  }

  // nodes
  for (let i = 0; i < state.n; i++) {
    const p = pts[i];
    const isPicked = picked === i;
    const fill = isPicked ? "rgba(68,227,177,.18)" : "rgba(255,255,255,.07)";
    const stroke = isPicked ? "rgba(68,227,177,.70)" : "rgba(255,255,255,.18)";

    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = (isPicked ? 2.2 : 1.4) * dpr;
    ctx.beginPath();
    ctx.arc(p.x, p.y, rNode, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (state.showLabels) {
      ctx.fillStyle = "rgba(255,255,255,.88)";
      ctx.font = `${Math.round(12 * dpr)}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String.fromCharCode(65 + i), p.x, p.y + 0.5 * dpr);
    }
  }
}

function pickNodeAt(x, y) {
  const { w, h } = resizeWithDPR();
  const { pts, rNode } = nodeLayout(state.n, w, h);
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const d = Math.hypot(x - p.x, y - p.y);
    if (d <= rNode + 6) {
      best = i;
      break;
    }
  }
  return best;
}

function canvasPointFromEvent(ev) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  const x = (ev.clientX - rect.left) * dpr;
  const y = (ev.clientY - rect.top) * dpr;
  return { x, y };
}

function randomizeEdges() {
  const n = state.n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const p = i === j ? 0.12 : 0.22;
      state.E[i][j] = Math.random() < p;
    }
  }
  state.pickedNode = null;
  state.pickedCell = null;
  setStatus("Randomized.");
  renderAll();
}

function clearEdges() {
  const n = state.n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) state.E[i][j] = false;
  state.pickedNode = null;
  state.pickedCell = null;
  setStatus("Cleared.");
  renderAll();
}

function setN(n) {
  const prev = state.n;
  state.n = n;
  nValue.textContent = String(n);

  const next = initE(n);
  for (let i = 0; i < Math.min(prev, n); i++) {
    for (let j = 0; j < Math.min(prev, n); j++) next[i][j] = state.E[i][j];
  }
  state.E = next;
  state.pickedNode = null;
  state.pickedCell = null;
  setStatus(`Domain size is ${n}.`);
  renderAll();
}

function renderAll() {
  renderCanvas();
  renderMatrix();
  renderSentences();
}

function bind() {
  state.E = initE(state.n);

  nSlider.value = String(state.n);
  nValue.textContent = String(state.n);

  showMatrixEl.checked = state.showMatrix;
  showLabelsEl.checked = state.showLabels;

  const prefersReduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  state.reduceMotion = prefersReduce;
  reduceMotionEl.checked = prefersReduce;

  nSlider.addEventListener("input", () => setN(Number(nSlider.value)));
  randomBtn.addEventListener("click", randomizeEdges);
  clearBtn.addEventListener("click", clearEdges);

  showMatrixEl.addEventListener("change", () => {
    state.showMatrix = showMatrixEl.checked;
    renderMatrix();
  });
  showLabelsEl.addEventListener("change", () => {
    state.showLabels = showLabelsEl.checked;
    state.pickedCell = null;
    renderAll();
  });
  reduceMotionEl.addEventListener("change", () => {
    state.reduceMotion = reduceMotionEl.checked;
    renderAll();
  });

  canvas.addEventListener("pointerdown", (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    const { x, y } = canvasPointFromEvent(ev);
    const hit = pickNodeAt(x, y);
    if (hit == null) {
      state.pickedNode = null;
      setStatus("Pick a node.");
      renderAll();
      return;
    }

    if (state.pickedNode == null) {
      state.pickedNode = hit;
      setStatus(`Picked ${describeNode(hit)}. Now pick a target.`);
      renderAll();
      return;
    }

    const from = state.pickedNode;
    const to = hit;
    toggleEdge(from, to);
    state.pickedNode = to;
    setStatus(`Toggled ${formatPair(from, to)}. Picked ${describeNode(to)}.`);
    clearPickedAfter(450);
  });

  const ro = new ResizeObserver(() => renderAll());
  ro.observe(canvas);

  setStatus("Ready.");
  renderAll();
}

bind();
