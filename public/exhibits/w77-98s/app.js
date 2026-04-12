/* Self-contained exhibit. No external deps. */

const STORAGE_KEY = "w77-98s-quotient-machine";

const PALETTE = [
  { id: "c0", name: "Rose", color: "#ff5c7a" },
  { id: "c1", name: "Orange", color: "#ff9a4d" },
  { id: "c2", name: "Gold", color: "#ffd44d" },
  { id: "c3", name: "Mint", color: "#2ee6a6" },
  { id: "c4", name: "Sky", color: "#53b9ff" },
  { id: "c5", name: "Violet", color: "#b28cff" },
  { id: "c6", name: "Lime", color: "#a6ff4d" },
  { id: "c7", name: "Teal", color: "#28d6d6" },
  { id: "c8", name: "Berry", color: "#ff4df4" },
  { id: "c9", name: "Stone", color: "#c9d1ff" },
];

const UNKNOWN = { id: "unknown", name: "Unknown", color: "#8fa2d6" };

const $ = (sel) => document.querySelector(sel);

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function pickLabel(n) {
  // A, B, ..., Z, A1, B1, ...
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const base = letters[n % letters.length];
  const k = Math.floor(n / letters.length);
  return k === 0 ? base : `${base}${k}`;
}

function nowId() {
  return Math.random().toString(16).slice(2) + Date.now().toString(16);
}

function safeParse(json, fallback) {
  try {
    return JSON.parse(json);
  } catch {
    return fallback;
  }
}

function withAlpha(hex, a) {
  const c = hex.replace("#", "").trim();
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

function formatCounts(classesUsed, total) {
  if (total === 0) return "Add some points to start.";
  if (classesUsed === 0) return "Paint points to form classes.";
  return "Tip: Uncolored points go to the unknown class.";
}

function createDefaultState() {
  return {
    version: 1,
    mode: "drag", // "drag" | "paint"
    activeClassId: PALETTE[0].id,
    elements: [],
    view: {
      // world -> screen: screen = (world * zoom) + pan
      panX: 0,
      panY: 0,
      zoom: 1,
    },
    nextLabelIndex: 0,
    paletteOrder: PALETTE.map((p) => p.id),
  };
}

function normalizeState(s) {
  const base = createDefaultState();
  if (!s || typeof s !== "object") return base;

  const out = { ...base, ...s };
  out.view = { ...base.view, ...(s.view || {}) };
  out.elements = Array.isArray(s.elements) ? s.elements : [];
  out.mode = out.mode === "paint" ? "paint" : "drag";
  out.activeClassId =
    typeof out.activeClassId === "string" ? out.activeClassId : base.activeClassId;
  out.nextLabelIndex = Number.isFinite(out.nextLabelIndex) ? out.nextLabelIndex : 0;
  out.paletteOrder = Array.isArray(out.paletteOrder) ? out.paletteOrder : base.paletteOrder;
  out.version = 1;

  return out;
}

function saveState(state) {
  const snapshot = {
    version: state.version,
    mode: state.mode,
    activeClassId: state.activeClassId,
    elements: state.elements,
    view: state.view,
    nextLabelIndex: state.nextLabelIndex,
    paletteOrder: state.paletteOrder,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return createDefaultState();
  return normalizeState(safeParse(raw, createDefaultState()));
}

function makePaletteById(state) {
  const byId = new Map(PALETTE.map((p) => [p.id, p]));
  const ordered = [];
  for (const id of state.paletteOrder) {
    if (byId.has(id)) ordered.push(byId.get(id));
  }
  for (const p of PALETTE) {
    if (!ordered.some((q) => q.id === p.id)) ordered.push(p);
  }
  return ordered;
}

function computeClasses(elements) {
  const map = new Map(); // id -> { id, color, name, count }
  for (const el of elements) {
    const cid = el.classId || null;
    if (!cid) continue;
    if (!map.has(cid)) map.set(cid, { id: cid, count: 0 });
    map.get(cid).count += 1;
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

function computeLargest(elements) {
  const counts = new Map();
  for (const el of elements) {
    const cid = el.classId || null;
    if (!cid) continue;
    counts.set(cid, (counts.get(cid) || 0) + 1);
  }
  let best = 0;
  for (const v of counts.values()) best = Math.max(best, v);
  return best;
}

function main() {
  const canvas = $("#scene");
  const wrap = canvas.parentElement;
  const stageNote = $("#stageNote");

  const statElements = $("#statElements");
  const statClasses = $("#statClasses");
  const statLargest = $("#statLargest");

  const btnMode = $("#btnMode");
  const btnResetView = $("#btnResetView");
  const btnClear = $("#btnClear");
  const btnRandom = $("#btnRandom");
  const btnShuffleColors = $("#btnShuffleColors");
  const paletteEl = $("#palette");

  let state = loadState();

  let dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
  let w = 0;
  let h = 0;

  const viewBounds = {
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    midX: 0,
  };

  const pointer = {
    down: false,
    id: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    draggingElId: null,
    panning: false,
  };

  function setMode(mode) {
    state.mode = mode === "paint" ? "paint" : "drag";
    btnMode.textContent = `Mode: ${state.mode}`;
    stageNote.textContent = state.mode === "paint"
      ? "Paint mode: click a point to set its class."
      : "Drag mode: drag points, pan the background, scroll to zoom.";
    saveState(state);
  }

  function setActiveClass(id) {
    state.activeClassId = id;
    for (const node of paletteEl.querySelectorAll(".swatch")) {
      node.setAttribute("aria-current", node.dataset.id === id ? "true" : "false");
    }
    saveState(state);
  }

  function renderPalette() {
    paletteEl.innerHTML = "";
    const ordered = makePaletteById(state);
    for (const p of ordered) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "swatch";
      b.style.background = `linear-gradient(180deg, ${withAlpha(p.color, 0.95)}, ${withAlpha(
        p.color,
        0.55
      )})`;
      b.dataset.id = p.id;
      b.setAttribute("role", "listitem");
      b.setAttribute("aria-label", `Class color: ${p.name}`);
      b.setAttribute("aria-current", state.activeClassId === p.id ? "true" : "false");
      b.innerHTML = `<span class="swatch__dot" aria-hidden="true"></span>`;
      b.addEventListener("click", () => setActiveClass(p.id));
      paletteEl.appendChild(b);
    }
  }

  function resize() {
    const rect = wrap.getBoundingClientRect();
    w = Math.max(1, Math.floor(rect.width));
    h = Math.max(1, Math.floor(rect.height));
    dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    const pad = 22;
    viewBounds.left = pad;
    viewBounds.top = pad;
    viewBounds.width = w - pad * 2;
    viewBounds.height = h - pad * 2;
    viewBounds.midX = viewBounds.left + Math.floor(viewBounds.width * 0.54);
  }

  function worldToScreen(x, y) {
    return {
      x: x * state.view.zoom + state.view.panX,
      y: y * state.view.zoom + state.view.panY,
    };
  }

  function screenToWorld(x, y) {
    return {
      x: (x - state.view.panX) / state.view.zoom,
      y: (y - state.view.panY) / state.view.zoom,
    };
  }

  function centerView() {
    // world origin at left set area center
    const leftAreaW = Math.max(1, viewBounds.midX - viewBounds.left);
    const cx = viewBounds.left + leftAreaW * 0.5;
    const cy = viewBounds.top + viewBounds.height * 0.55;
    state.view.zoom = 1;
    state.view.panX = cx;
    state.view.panY = cy;
    saveState(state);
  }

  function addElementAtScreen(sx, sy) {
    const p = screenToWorld(sx, sy);
    const id = nowId();
    const label = pickLabel(state.nextLabelIndex++);
    state.elements.push({
      id,
      label,
      x: p.x,
      y: p.y,
      classId: null,
    });
    saveState(state);
  }

  function findElementAtScreen(sx, sy) {
    const p = screenToWorld(sx, sy);
    const r = 18 / state.view.zoom;
    const rr = r * r;
    for (let i = state.elements.length - 1; i >= 0; i--) {
      const el = state.elements[i];
      if (dist2(p.x, p.y, el.x, el.y) <= rr) return el;
    }
    return null;
  }

  function deleteElement(id) {
    state.elements = state.elements.filter((e) => e.id !== id);
    saveState(state);
  }

  function paintElement(el) {
    el.classId = state.activeClassId;
    saveState(state);
  }

  function shufflePalette() {
    const ids = [...state.paletteOrder];
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    state.paletteOrder = ids;
    saveState(state);
    renderPalette();
  }

  function clearAll() {
    state.elements = [];
    state.nextLabelIndex = 0;
    saveState(state);
  }

  function randomize() {
    const n = 10 + Math.floor(Math.random() * 10);
    const classes = 2 + Math.floor(Math.random() * 6);
    state.elements = [];
    state.nextLabelIndex = 0;

    const leftAreaW = Math.max(1, viewBounds.midX - viewBounds.left);
    const leftAreaH = viewBounds.height;
    const cx = viewBounds.left + leftAreaW * 0.5;
    const cy = viewBounds.top + leftAreaH * 0.55;

    // Create around center in world space
    for (let i = 0; i < n; i++) {
      const label = pickLabel(state.nextLabelIndex++);
      const angle = Math.random() * Math.PI * 2;
      const rad = 40 + Math.random() * 220;
      const sx = cx + Math.cos(angle) * rad;
      const sy = cy + Math.sin(angle) * rad;
      const p = screenToWorld(sx, sy);
      const cls = Math.random() < 0.12 ? null : PALETTE[i % classes].id;
      state.elements.push({
        id: nowId(),
        label,
        x: p.x,
        y: p.y,
        classId: cls,
      });
    }
    saveState(state);
  }

  function updateStats() {
    const els = state.elements.length;
    const classesUsed = computeClasses(state.elements).length;
    const largest = computeLargest(state.elements);
    statElements.textContent = String(els);
    statClasses.textContent = String(classesUsed);
    statLargest.textContent = String(largest);
    stageNote.textContent = formatCounts(classesUsed, els);
  }

  function draw() {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Background
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "rgba(255,255,255,0.045)");
    bg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Divider
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(viewBounds.midX, viewBounds.top);
    ctx.lineTo(viewBounds.midX, viewBounds.top + viewBounds.height);
    ctx.stroke();
    ctx.restore();

    // World grid in left area
    drawGrid(ctx);

    // Compute quotient classes and layout on right
    const classesUsed = computeClasses(state.elements);
    const paletteById = new Map(PALETTE.map((p) => [p.id, p]));
    const used = classesUsed
      .map((c) => ({
        id: c.id,
        color: paletteById.get(c.id)?.color || UNKNOWN.color,
        name: paletteById.get(c.id)?.name || "Class",
        count: c.count,
      }))
      .slice(0, 12);

    const unknownCount = state.elements.filter((e) => !e.classId).length;
    const rightNodes = [];
    if (unknownCount > 0) {
      rightNodes.push({
        id: UNKNOWN.id,
        name: UNKNOWN.name,
        color: UNKNOWN.color,
        count: unknownCount,
      });
    }
    for (const u of used) rightNodes.push(u);

    const rightArea = {
      x: viewBounds.midX + 16,
      y: viewBounds.top + 18,
      w: viewBounds.left + viewBounds.width - (viewBounds.midX + 16) - 16,
      h: viewBounds.height - 36,
    };

    layoutQuotientNodes(rightNodes, rightArea);

    // Projection lines
    drawProjection(ctx, rightNodes);

    // Elements
    drawElements(ctx, paletteById);

    // Quotient nodes
    drawQuotient(ctx, rightNodes);

    // Small HUD
    drawHud(ctx, classesUsed.length, unknownCount);

    updateStats();
    requestAnimationFrame(draw);
  }

  function drawGrid(ctx) {
    const step = 60 * state.view.zoom;
    const alpha = clamp((state.view.zoom - 0.6) / 1.2, 0, 1) * 0.12;
    if (alpha <= 0.01) return;

    const leftX = viewBounds.left;
    const rightX = viewBounds.midX - 14;
    const topY = viewBounds.top;
    const botY = viewBounds.top + viewBounds.height;

    ctx.save();
    ctx.beginPath();
    ctx.rect(leftX, topY, rightX - leftX, botY - topY);
    ctx.clip();
    ctx.strokeStyle = `rgba(143,162,214,${alpha})`;
    ctx.lineWidth = 1;

    // Find world-space grid lines near view
    const p0 = screenToWorld(leftX, topY);
    const p1 = screenToWorld(rightX, botY);
    const worldLeft = Math.min(p0.x, p1.x);
    const worldRight = Math.max(p0.x, p1.x);
    const worldTop = Math.min(p0.y, p1.y);
    const worldBot = Math.max(p0.y, p1.y);

    const g = 80;
    const gx0 = Math.floor(worldLeft / g) * g;
    const gx1 = Math.ceil(worldRight / g) * g;
    const gy0 = Math.floor(worldTop / g) * g;
    const gy1 = Math.ceil(worldBot / g) * g;

    for (let x = gx0; x <= gx1; x += g) {
      const a = worldToScreen(x, 0).x;
      ctx.beginPath();
      ctx.moveTo(a, topY);
      ctx.lineTo(a, botY);
      ctx.stroke();
    }
    for (let y = gy0; y <= gy1; y += g) {
      const b = worldToScreen(0, y).y;
      ctx.beginPath();
      ctx.moveTo(leftX, b);
      ctx.lineTo(rightX, b);
      ctx.stroke();
    }
    ctx.restore();
  }

  function layoutQuotientNodes(nodes, area) {
    if (nodes.length === 0) return;

    const pad = 8;
    const rowH = area.h / nodes.length;
    const x = area.x + area.w * 0.5;

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const y = area.y + rowH * (i + 0.5);
      const size = clamp(18 + Math.sqrt(n.count) * 10, 22, 62);
      n.cx = x;
      n.cy = y;
      n.r = size;
      n.label = n.id === UNKNOWN.id ? "?" : n.id.toUpperCase();
      n._pad = pad;
    }
  }

  function classTargetFor(el, rightNodes) {
    const cid = el.classId || UNKNOWN.id;
    return rightNodes.find((n) => n.id === cid) || null;
  }

  function drawProjection(ctx, rightNodes) {
    if (state.elements.length === 0 || rightNodes.length === 0) return;

    ctx.save();
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.8;

    for (const el of state.elements) {
      const t = classTargetFor(el, rightNodes);
      if (!t) continue;

      const s = worldToScreen(el.x, el.y);
      const a = clamp((s.x - viewBounds.left) / (viewBounds.midX - viewBounds.left), 0, 1);
      const fade = 0.28 + 0.22 * a;

      const col = el.classId
        ? PALETTE.find((p) => p.id === el.classId)?.color || UNKNOWN.color
        : UNKNOWN.color;

      ctx.strokeStyle = withAlpha(col, fade);
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      const mx = lerp(s.x, t.cx, 0.55);
      const my = lerp(s.y, t.cy, 0.35);
      ctx.bezierCurveTo(mx, s.y, mx, t.cy, t.cx, t.cy);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawElements(ctx, paletteById) {
    const leftClip = {
      x: viewBounds.left,
      y: viewBounds.top,
      w: viewBounds.midX - viewBounds.left - 14,
      h: viewBounds.height,
    };

    ctx.save();
    ctx.beginPath();
    ctx.rect(leftClip.x, leftClip.y, leftClip.w, leftClip.h);
    ctx.clip();

    for (const el of state.elements) {
      const s = worldToScreen(el.x, el.y);
      const fill = el.classId ? paletteById.get(el.classId)?.color : null;
      const r = 16;

      ctx.save();
      ctx.translate(s.x, s.y);

      // Shadow
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      ctx.arc(2, 4, r + 2, 0, Math.PI * 2);
      ctx.fill();

      // Body
      ctx.fillStyle = fill ? withAlpha(fill, 0.92) : "rgba(180,196,238,0.18)";
      ctx.strokeStyle = fill ? withAlpha(fill, 0.95) : "rgba(255,255,255,0.28)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Label
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(el.label, 0, 0.5);
      ctx.restore();
    }

    // Empty hint
    if (state.elements.length === 0) {
      const cx = leftClip.x + leftClip.w * 0.5;
      const cy = leftClip.y + leftClip.h * 0.55;
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.font = "500 14px ui-sans-serif, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Click to add points", cx, cy - 10);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.font = "500 12px ui-sans-serif, system-ui, sans-serif";
      ctx.fillText("Then paint to form classes", cx, cy + 12);
    }

    ctx.restore();
  }

  function drawQuotient(ctx, nodes) {
    const rightClip = {
      x: viewBounds.midX + 14,
      y: viewBounds.top,
      w: viewBounds.left + viewBounds.width - (viewBounds.midX + 14) - 14,
      h: viewBounds.height,
    };

    ctx.save();
    ctx.beginPath();
    ctx.rect(rightClip.x, rightClip.y, rightClip.w, rightClip.h);
    ctx.clip();

    // Title
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.font = "600 12px ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("Classes", rightClip.x + 10, rightClip.y + 14);

    for (const n of nodes) {
      const glow = ctx.createRadialGradient(n.cx, n.cy, 0, n.cx, n.cy, n.r * 2.2);
      glow.addColorStop(0, withAlpha(n.color, 0.32));
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(n.cx, n.cy, n.r * 2.0, 0, Math.PI * 2);
      ctx.fill();

      // Bubble
      ctx.fillStyle = withAlpha(n.color, n.id === UNKNOWN.id ? 0.16 : 0.22);
      ctx.strokeStyle = withAlpha(n.color, 0.92);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(n.cx, n.cy, n.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Label
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.font = "700 14px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(n.label, n.cx, n.cy - 2);

      // Count
      ctx.fillStyle = "rgba(255,255,255,0.70)";
      ctx.font = "600 11px ui-sans-serif, system-ui, sans-serif";
      ctx.fillText(`${n.count}`, n.cx, n.cy + 16);
    }

    if (nodes.length === 0) {
      const cx = rightClip.x + rightClip.w * 0.5;
      const cy = rightClip.y + rightClip.h * 0.55;
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.font = "600 13px ui-sans-serif, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("No classes yet", cx, cy);
    }

    ctx.restore();
  }

  function drawHud(ctx, classCount, unknownCount) {
    const boxW = 230;
    const boxH = 54;
    const x = viewBounds.left + 10;
    const y = viewBounds.top + 10;

    ctx.save();
    ctx.fillStyle = "rgba(16,26,51,0.62)";
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, boxW, boxH, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "rgba(255,255,255,0.84)";
    ctx.font = "600 12px ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`Mode: ${state.mode}`, x + 10, y + 8);

    ctx.fillStyle = "rgba(255,255,255,0.68)";
    ctx.font = "500 12px ui-sans-serif, system-ui, sans-serif";
    const msg = unknownCount > 0
      ? `${classCount} classes, plus unknown`
      : `${classCount} classes`;
    ctx.fillText(msg, x + 10, y + 28);
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function onPointerDown(ev) {
    if (!(ev.target instanceof HTMLCanvasElement)) return;
    canvas.setPointerCapture(ev.pointerId);

    pointer.down = true;
    pointer.id = ev.pointerId;
    pointer.startX = ev.clientX;
    pointer.startY = ev.clientY;
    pointer.lastX = ev.clientX;
    pointer.lastY = ev.clientY;
    pointer.draggingElId = null;
    pointer.panning = false;

    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;

    const el = findElementAtScreen(sx, sy);
    if (el) {
      if (ev.shiftKey) {
        deleteElement(el.id);
        stageNote.textContent = "Deleted a point.";
        pointer.down = false;
        return;
      }

      if (state.mode === "paint") {
        paintElement(el);
        stageNote.textContent = "Painted a point.";
        pointer.down = false;
        return;
      }

      pointer.draggingElId = el.id;
    } else {
      // Empty space
      if (state.mode === "paint") {
        addElementAtScreen(sx, sy);
        stageNote.textContent = "Added a point.";
        pointer.down = false;
        return;
      }
      // drag mode: will pan unless click releases quickly to add
      pointer.panning = true;
    }
  }

  function onPointerMove(ev) {
    if (!pointer.down || ev.pointerId !== pointer.id) return;

    const dx = ev.clientX - pointer.lastX;
    const dy = ev.clientY - pointer.lastY;
    pointer.lastX = ev.clientX;
    pointer.lastY = ev.clientY;

    if (pointer.draggingElId) {
      const rect = canvas.getBoundingClientRect();
      const sx = ev.clientX - rect.left;
      const sy = ev.clientY - rect.top;
      const p = screenToWorld(sx, sy);
      const el = state.elements.find((e) => e.id === pointer.draggingElId);
      if (el) {
        el.x = p.x;
        el.y = p.y;
        saveState(state);
      }
      return;
    }

    if (pointer.panning) {
      state.view.panX += dx;
      state.view.panY += dy;
      saveState(state);
    }
  }

  function onPointerUp(ev) {
    if (ev.pointerId !== pointer.id) return;
    pointer.down = false;

    const moved = Math.hypot(ev.clientX - pointer.startX, ev.clientY - pointer.startY);

    // In drag mode, a short click on empty space adds a point.
    if (state.mode === "drag" && !pointer.draggingElId && moved < 6) {
      const rect = canvas.getBoundingClientRect();
      const sx = ev.clientX - rect.left;
      const sy = ev.clientY - rect.top;
      addElementAtScreen(sx, sy);
      stageNote.textContent = "Added a point.";
    }

    pointer.draggingElId = null;
    pointer.panning = false;
    pointer.id = null;
    saveState(state);
  }

  function onWheel(ev) {
    if (!(ev.target instanceof HTMLCanvasElement)) return;
    ev.preventDefault();

    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;

    const before = screenToWorld(sx, sy);
    const delta = -ev.deltaY;
    const factor = Math.exp(delta * 0.0012);
    const nextZoom = clamp(state.view.zoom * factor, 0.35, 2.7);
    state.view.zoom = nextZoom;
    const after = screenToWorld(sx, sy);

    // Keep the point under cursor stable by adjusting pan
    state.view.panX += (before.x - after.x) * state.view.zoom;
    state.view.panY += (before.y - after.y) * state.view.zoom;
    saveState(state);
  }

  btnMode.addEventListener("click", () => setMode(state.mode === "drag" ? "paint" : "drag"));
  btnResetView.addEventListener("click", () => centerView());
  btnClear.addEventListener("click", () => {
    clearAll();
    centerView();
    stageNote.textContent = "Cleared.";
  });
  btnRandom.addEventListener("click", () => {
    randomize();
    stageNote.textContent = "Randomized.";
  });
  btnShuffleColors.addEventListener("click", () => {
    shufflePalette();
    stageNote.textContent = "Shuffled color order.";
  });

  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });

  const ro = new ResizeObserver(() => resize());
  ro.observe(wrap);

  renderPalette();
  resize();

  if (!Number.isFinite(state.view.panX) || !Number.isFinite(state.view.panY)) {
    centerView();
  }
  if (Math.abs(state.view.panX) < 1 && Math.abs(state.view.panY) < 1) {
    centerView();
  }
  setMode(state.mode);
  setActiveClass(state.activeClassId);

  requestAnimationFrame(draw);
}

window.addEventListener("DOMContentLoaded", main);
