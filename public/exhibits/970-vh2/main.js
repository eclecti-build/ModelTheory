const $ = (id) => document.getElementById(id);

const ui = {
  count: $("count"),
  time: $("time"),
  tiles: $("tiles"),
  legend: $("legend"),
  world: $("world"),
  reroll: $("reroll"),
  reset: $("reset"),
  auto: $("auto"),
  checks: {
    reflexive: $("reflexive"),
    irreflexive: $("irreflexive"),
    symmetric: $("symmetric"),
    antisymmetric: $("antisymmetric"),
    transitive: $("transitive"),
    total: $("total"),
    functional: $("functional"),
  },
};

const STORAGE_KEY = "mt:970-vh2:axioms:v1";

function clamp(x, a, b) {
  return Math.max(a, Math.min(b, x));
}

function axiomState() {
  const ax = {};
  for (const [k, el] of Object.entries(ui.checks)) ax[k] = !!el.checked;
  return ax;
}

function loadAxioms() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const ax = JSON.parse(raw);
    for (const [k, el] of Object.entries(ui.checks)) {
      if (typeof ax[k] === "boolean") el.checked = ax[k];
    }
  } catch {
    // ignore
  }
}

function saveAxioms() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(axiomState()));
  } catch {
    // ignore
  }
}

function resetAxioms() {
  for (const el of Object.values(ui.checks)) el.checked = false;
  ui.auto.checked = true;
  saveAxioms();
}

function describeAxioms(ax) {
  const on = Object.entries(ax)
    .filter(([, v]) => v)
    .map(([k]) => k);
  if (!on.length) return "No axioms selected.";
  return `Axioms: ${on.join(", ")}.`;
}

function bitIndex(n, a, b) {
  return a * n + b;
}

function hasBit(mask, idx) {
  return ((mask >>> idx) & 1) === 1;
}

function checkMask(mask, n, ax) {
  if (ax.reflexive || ax.irreflexive) {
    for (let a = 0; a < n; a++) {
      const v = hasBit(mask, bitIndex(n, a, a));
      if (ax.reflexive && !v) return false;
      if (ax.irreflexive && v) return false;
    }
  }

  if (ax.symmetric || ax.antisymmetric) {
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        const ab = hasBit(mask, bitIndex(n, a, b));
        const ba = hasBit(mask, bitIndex(n, b, a));
        if (ax.symmetric && ab !== ba) return false;
        if (ax.antisymmetric && ab && ba) return false;
      }
    }
  }

  if (ax.total) {
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        const ab = hasBit(mask, bitIndex(n, a, b));
        const ba = hasBit(mask, bitIndex(n, b, a));
        if (!ab && !ba) return false;
      }
    }
  }

  if (ax.functional) {
    for (let a = 0; a < n; a++) {
      let c = 0;
      for (let b = 0; b < n; b++) {
        if (hasBit(mask, bitIndex(n, a, b))) c++;
        if (c > 1) return false;
      }
      if (c !== 1) return false;
    }
  }

  if (ax.transitive) {
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        if (!hasBit(mask, bitIndex(n, a, b))) continue;
        for (let c = 0; c < n; c++) {
          if (!hasBit(mask, bitIndex(n, b, c))) continue;
          if (!hasBit(mask, bitIndex(n, a, c))) return false;
        }
      }
    }
  }

  return true;
}

function censusFallback(n, ax) {
  const cells = n * n;
  const total = 1 << cells;
  const out = new Uint32Array(total);
  let k = 0;
  for (let mask = 0; mask < total; mask++) {
    if (checkMask(mask, n, ax)) out[k++] = mask >>> 0;
  }
  return out.subarray(0, k);
}

function dprFit(canvas) {
  const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.floor(rect.width * dpr));
  const h = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return { w, h, dpr };
}

function drawMatrix(canvas, n, mask, selected) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const { w, h } = dprFit(canvas);
  ctx.fillStyle = "rgb(7,8,11)";
  ctx.fillRect(0, 0, w, h);

  const pad = Math.max(6, Math.floor(Math.min(w, h) * 0.08));
  const s = Math.floor((Math.min(w, h) - pad * 2) / n);
  const ox = Math.floor((w - s * n) / 2);
  const oy = Math.floor((h - s * n) / 2);

  ctx.fillStyle = selected ? "rgba(120,170,255,0.12)" : "rgba(255,255,255,0.04)";
  ctx.fillRect(ox - 6, oy - 6, s * n + 12, s * n + 12);

  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) {
      const on = hasBit(mask, bitIndex(n, a, b));
      const x = ox + b * s;
      const y = oy + a * s;
      ctx.fillStyle = on ? "rgba(210,225,255,0.85)" : "rgba(255,255,255,0.07)";
      ctx.fillRect(x, y, s - 1, s - 1);
    }
  }

  // diagonal hint
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ox + 0.5, oy + 0.5);
  ctx.lineTo(ox + s * n + 0.5, oy + s * n + 0.5);
  ctx.stroke();
}

function drawWorld(canvas, n, mask, t) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const { w, h } = dprFit(canvas);

  // background
  ctx.fillStyle = "rgb(7,8,11)";
  ctx.fillRect(0, 0, w, h);
  const g = ctx.createRadialGradient(w * 0.5, h * 0.42, 10, w * 0.5, h * 0.42, Math.max(w, h) * 0.7);
  g.addColorStop(0, "rgba(130,160,240,0.14)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.52;
  const R = Math.min(w, h) * 0.28;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    pts.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R });
  }

  // edges
  const pulse = 0.5 + 0.5 * Math.sin(t * 0.0011);
  ctx.lineCap = "round";
  for (let a = 0; a < n; a++) {
    for (let b = 0; b < n; b++) {
      if (!hasBit(mask, bitIndex(n, a, b))) continue;
      const p = pts[a];
      const q = pts[b];
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const ux = dx / d;
      const uy = dy / d;
      const inset = 18;
      const x1 = p.x + ux * inset;
      const y1 = p.y + uy * inset;
      const x2 = q.x - ux * inset;
      const y2 = q.y - uy * inset;

      const same = a === b;
      ctx.strokeStyle = same ? `rgba(210,225,255,${0.18 + 0.12 * pulse})` : `rgba(210,225,255,${0.10 + 0.22 * pulse})`;
      ctx.lineWidth = same ? 2.5 : 2.0;

      if (same) {
        const r = 18;
        ctx.beginPath();
        ctx.arc(p.x + 0.0, p.y - 24.0, r, 0.2 * Math.PI, 1.8 * Math.PI);
        ctx.stroke();
      } else {
        const bend = 0.18 * Math.sin((a + 1) * (b + 2) + t * 0.001);
        const mx = (x1 + x2) * 0.5;
        const my = (y1 + y2) * 0.5;
        const nx = -uy;
        const ny = ux;
        const cx2 = mx + nx * (bend * d);
        const cy2 = my + ny * (bend * d);

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(cx2, cy2, x2, y2);
        ctx.stroke();

        // arrowhead
        const ah = 8;
        const ax = x2;
        const ay = y2;
        const tx = x2 - ux * 1.0;
        const ty = y2 - uy * 1.0;
        const lx = tx + (-uy) * ah;
        const ly = ty + ux * ah;
        const rx = tx - (-uy) * ah;
        const ry = ty - ux * ah;
        ctx.fillStyle = `rgba(210,225,255,${0.18 + 0.22 * pulse})`;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(lx, ly);
        ctx.lineTo(rx, ry);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // nodes
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "rgba(235,240,255,0.9)";
    ctx.font = `${Math.max(12, Math.floor(Math.min(w, h) * 0.032))}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i), p.x, p.y + 0.5);
  }

  // frame
  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
}

let worker = null;
let n = 4;
let solutions = new Uint32Array(0);
let pinnedIndex = -1;
let autoTimer = 0;
let lastTick = performance.now();
let workerUnavailable = false;

function setPinnedByIndex(i) {
  if (!solutions.length) {
    pinnedIndex = -1;
    ui.legend.textContent = "No world yet.";
    return;
  }
  pinnedIndex = ((i % solutions.length) + solutions.length) % solutions.length;
  updateSelectedTile();
  updateLegend();
}

function updateLegend() {
  const ax = axiomState();
  const base = describeAxioms(ax);
  if (pinnedIndex < 0 || !solutions.length) {
    ui.legend.textContent = base;
    return;
  }
  const mask = solutions[pinnedIndex] >>> 0;
  ui.legend.textContent = `${base} Pinned: ${pinnedIndex + 1}/${solutions.length}. Mask: 0x${mask.toString(16).padStart(4, "0")}.`;
}

function updateSelectedTile() {
  const kids = ui.tiles.children;
  for (let i = 0; i < kids.length; i++) {
    kids[i].classList.toggle("selected", i === pinnedIndex);
  }
}

function renderTiles() {
  ui.tiles.textContent = "";
  const show = Math.min(96, solutions.length);
  for (let i = 0; i < show; i++) {
    const tile = document.createElement("div");
    tile.className = "tile";
    tile.tabIndex = 0;
    tile.role = "button";
    tile.ariaLabel = `World ${i + 1}`;

    const c = document.createElement("canvas");
    c.width = 96;
    c.height = 96;
    tile.appendChild(c);

    const mask = solutions[i] >>> 0;
    drawMatrix(c, n, mask, i === pinnedIndex);

    tile.addEventListener("click", () => {
      setPinnedByIndex(i);
    });
    tile.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setPinnedByIndex(i);
      }
    });

    ui.tiles.appendChild(tile);
  }
  updateSelectedTile();
}

function reroll() {
  if (!solutions.length) return;
  const i = Math.floor(Math.random() * solutions.length);
  setPinnedByIndex(i);
}

function requestCensus() {
  const ax = axiomState();
  saveAxioms();
  ui.legend.textContent = `${describeAxioms(ax)} Working...`;
  if (worker) {
    worker.postMessage({ ax });
    return;
  }

  if (workerUnavailable) {
    const t0 = performance.now();
    const sols = censusFallback(n, ax);
    const ms = Math.round(performance.now() - t0);
    solutions = new Uint32Array(sols.length);
    solutions.set(sols);

    ui.count.textContent = String(solutions.length);
    ui.time.textContent = `${ms}ms`;

    if (!solutions.length) pinnedIndex = -1;
    else if (pinnedIndex < 0) pinnedIndex = 0;
    else pinnedIndex = clamp(pinnedIndex, 0, solutions.length - 1);

    renderTiles();
    updateLegend();
  }
}

function ensureWorker() {
  if (worker) return;
  if (workerUnavailable) return;
  try {
    worker = new Worker("./worker.js");
  } catch {
    worker = null;
    workerUnavailable = true;
    return;
  }
  worker.onmessage = (e) => {
    const data = e.data || {};
    n = data.n || 4;
    const ms = typeof data.ms === "number" ? data.ms : 0;
    const count = typeof data.count === "number" ? data.count : 0;
    ui.count.textContent = String(count);
    ui.time.textContent = `${ms}ms`;

    if (data.buffer instanceof ArrayBuffer) {
      solutions = new Uint32Array(data.buffer);
    } else {
      solutions = new Uint32Array(0);
    }

    if (!solutions.length) pinnedIndex = -1;
    else if (pinnedIndex < 0) pinnedIndex = 0;
    else pinnedIndex = clamp(pinnedIndex, 0, solutions.length - 1);

    renderTiles();
    updateLegend();
  };

  worker.onerror = () => {
    try {
      worker.terminate();
    } catch {
      // ignore
    }
    worker = null;
    workerUnavailable = true;
  };
}

function tick(t) {
  const dt = (t - lastTick) / 1000;
  lastTick = t;

  if (ui.auto.checked && solutions.length > 1) {
    autoTimer += dt;
    if (autoTimer > 2.2) {
      autoTimer = 0;
      setPinnedByIndex(pinnedIndex + 1);
    }
  } else {
    autoTimer = 0;
  }

  if (pinnedIndex >= 0 && solutions.length) {
    const mask = solutions[pinnedIndex] >>> 0;
    drawWorld(ui.world, n, mask, t);
  } else {
    drawWorld(ui.world, n, 0, t);
  }

  requestAnimationFrame(tick);
}

// Wire up
loadAxioms();
ensureWorker();

let pending = 0;
function schedule() {
  if (pending) cancelAnimationFrame(pending);
  pending = requestAnimationFrame(() => {
    pending = 0;
    requestCensus();
  });
}

for (const el of Object.values(ui.checks)) el.addEventListener("change", schedule);

ui.reset.addEventListener("click", () => {
  resetAxioms();
  schedule();
});

ui.reroll.addEventListener("click", () => reroll());

ui.world.addEventListener("pointerdown", () => {
  // quick nudge: on tap, pick a new one
  reroll();
});

window.addEventListener("resize", () => {
  // redraw tiles to match new sizes
  renderTiles();
});

schedule();
requestAnimationFrame((t) => {
  lastTick = t;
  requestAnimationFrame(tick);
});

