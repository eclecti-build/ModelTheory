const $ = (sel) => /** @type {any} */ (document.querySelector(sel));

const canvas = /** @type {HTMLCanvasElement} */ ($("#c"));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d", { alpha: true }));

const pauseBtn = /** @type {HTMLButtonElement} */ ($("#pauseBtn"));
const randomizeBtn = /** @type {HTMLButtonElement} */ ($("#randomizeBtn"));
const clearEdgesBtn = /** @type {HTMLButtonElement} */ ($("#clearEdgesBtn"));
const resetViewBtn = /** @type {HTMLButtonElement} */ ($("#resetViewBtn"));

const scoreEl = $("#score");
const movesEl = $("#moves");
const domainEl = $("#domain");
const tempReadoutEl = $("#tempReadout");
const breakdownEl = /** @type {HTMLDivElement} */ ($("#breakdown"));

const nEl = /** @type {HTMLInputElement} */ ($("#n"));
const densityEl = /** @type {HTMLInputElement} */ ($("#density"));
const tempEl = /** @type {HTMLInputElement} */ ($("#temp"));
const rateEl = /** @type {HTMLInputElement} */ ($("#rate"));

const axiomInputs = /** @type {HTMLInputElement[]} */ (Array.from(document.querySelectorAll('input[type="checkbox"][data-axiom]')));

const COLORS = {
  bg: "#080a10",
  edge: "rgba(205, 220, 255, 0.22)",
  edgeHot: "rgba(255, 236, 206, 0.20)",
  nodeStroke: "rgba(255,255,255,0.18)",
  label: "rgba(235,242,255,0.68)",
  labelHot: "rgba(235,242,255,0.90)",
  p: "rgba(84, 242, 196, 0.92)",
  q: "rgba(255, 94, 168, 0.92)",
  pq: "rgba(255, 227, 106, 0.92)",
  none: "rgba(170, 190, 220, 0.80)",
};

function clamp(x, a, b) {
  return Math.max(a, Math.min(b, x));
}

function fmt(x) {
  if (typeof x !== "number" || !Number.isFinite(x)) return "0";
  if (x >= 10000) return String(Math.round(x));
  return String(x);
}

function loadSettings() {
  try {
    const raw = localStorage.getItem("mt_3mb_d6u_settings");
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem("mt_3mb_d6u_settings", JSON.stringify(settings));
  } catch {
    // ignore
  }
}

function readAxiomsFromUI() {
  /** @type {Record<string, boolean>} */
  const axioms = {};
  for (const input of axiomInputs) {
    axioms[input.dataset.axiom] = !!input.checked;
  }
  return axioms;
}

function readSettingsFromUI() {
  const axioms = readAxiomsFromUI();
  const n = Math.round(Number(nEl.value));
  const density = Number(densityEl.value);
  const temp = Number(tempEl.value);
  const rate = Number(rateEl.value);
  return { n, density, temp, rate, axioms };
}

function applySettingsToUI(settings) {
  if (!settings) return;
  if (typeof settings.n === "number") nEl.value = String(settings.n);
  if (typeof settings.density === "number") densityEl.value = String(settings.density);
  if (typeof settings.temp === "number") tempEl.value = String(settings.temp);
  if (typeof settings.rate === "number") rateEl.value = String(settings.rate);
  if (settings.axioms && typeof settings.axioms === "object") {
    for (const input of axiomInputs) {
      const key = input.dataset.axiom;
      if (typeof settings.axioms[key] === "boolean") input.checked = settings.axioms[key];
    }
  }
}

const stored = loadSettings();
applySettingsToUI(stored);

let DPR = 1;
let W = 1;
let H = 1;

const camera = {
  x: 0,
  y: 0,
  z: 1,
};

function resize() {
  DPR = clamp(Math.floor((window.devicePixelRatio || 1) * 2) / 2, 1, 2.5);
  const rect = canvas.getBoundingClientRect();
  W = Math.max(1, Math.floor(rect.width * DPR));
  H = Math.max(1, Math.floor(rect.height * DPR));
  canvas.width = W;
  canvas.height = H;
}

function worldToScreen(x, y) {
  return {
    x: (x - camera.x) * camera.z + W * 0.5,
    y: (y - camera.y) * camera.z + H * 0.5,
  };
}

function screenToWorld(x, y) {
  return {
    x: (x - W * 0.5) / camera.z + camera.x,
    y: (y - H * 0.5) / camera.z + camera.y,
  };
}

function resetView() {
  camera.x = 0;
  camera.y = 0;
  camera.z = 1;
}

resize();
window.addEventListener("resize", resize, { passive: true });

let paused = false;

/** @type {null | { n: number, pos: Float32Array, p: Uint8Array, q: Uint8Array, r: Uint8Array, cost: number, breakdown: Record<string, number>, moves: number, temp: number }} */
let snapshot = null;

let drag = {
  active: false,
  mode: /** @type {"node" | "pan"} */ ("node"),
  node: -1,
  pointerId: -1,
  startX: 0,
  startY: 0,
  lastX: 0,
  lastY: 0,
};

const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });

function post(type, payload = {}) {
  worker.postMessage({ type, ...payload });
}

function updateReadouts() {
  const settings = readSettingsFromUI();
  tempReadoutEl.textContent = settings.temp.toFixed(2);
}

updateReadouts();

function syncSettingsToWorker({ hardReset } = { hardReset: false }) {
  const settings = readSettingsFromUI();
  saveSettings(settings);
  updateReadouts();

  if (hardReset) {
    post("init", settings);
  } else {
    post("settings", settings);
  }
}

// init
syncSettingsToWorker({ hardReset: true });

for (const el of [nEl, densityEl, tempEl, rateEl]) {
  el.addEventListener("input", () => {
    updateReadouts();
    syncSettingsToWorker({ hardReset: false });
  });
}

for (const input of axiomInputs) {
  input.addEventListener("change", () => syncSettingsToWorker({ hardReset: false }));
}

nEl.addEventListener("change", () => syncSettingsToWorker({ hardReset: true }));
densityEl.addEventListener("change", () => syncSettingsToWorker({ hardReset: false }));

pauseBtn.addEventListener("click", () => {
  paused = !paused;
  pauseBtn.textContent = paused ? "Resume" : "Pause";
  post("pause", { paused });
});

randomizeBtn.addEventListener("click", () => post("randomize"));
clearEdgesBtn.addEventListener("click", () => post("clearEdges"));
resetViewBtn.addEventListener("click", () => resetView());

worker.addEventListener("message", (ev) => {
  const msg = ev.data;
  if (!msg || typeof msg !== "object") return;
  if (msg.type === "state") {
    snapshot = {
      n: msg.n,
      pos: msg.pos,
      p: msg.p,
      q: msg.q,
      r: msg.r,
      cost: msg.cost,
      breakdown: msg.breakdown,
      moves: msg.moves,
      temp: msg.temp,
    };

    scoreEl.textContent = fmt(msg.cost);
    movesEl.textContent = fmt(msg.moves);
    domainEl.textContent = fmt(msg.n);

    const lines = [];
    for (const [k, v] of Object.entries(msg.breakdown || {})) {
      lines.push([k, v]);
    }
    lines.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    breakdownEl.innerHTML = lines
      .map(([k, v]) => {
        const safeK = String(k).replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
        return `<div class="breakLine"><div class="breakKey">${safeK}</div><div class="breakVal">${fmt(Number(v))}</div></div>`;
      })
      .join("");
  }
});

function nodeColor(p, q) {
  if (p && q) return COLORS.pq;
  if (p) return COLORS.p;
  if (q) return COLORS.q;
  return COLORS.none;
}

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const s = snapshot;
  if (!s) {
    requestAnimationFrame(draw);
    return;
  }

  const n = s.n;
  const pos = s.pos;
  const r = s.r;
  const p = s.p;
  const q = s.q;

  // subtle vignette
  const g = ctx.createRadialGradient(W * 0.5, H * 0.55, 0, W * 0.5, H * 0.55, Math.max(W, H) * 0.7);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.25)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const nodeR = clamp(9 * DPR * Math.pow(18 / n, 0.2), 5 * DPR, 10 * DPR);

  // edges
  ctx.lineWidth = Math.max(1, Math.floor(1 * DPR));
  for (let i = 0; i < n; i++) {
    const xi = pos[i * 2 + 0];
    const yi = pos[i * 2 + 1];
    const si = worldToScreen(xi, yi);
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      if (!r[i * n + j]) continue;
      const xj = pos[j * 2 + 0];
      const yj = pos[j * 2 + 1];
      const sj = worldToScreen(xj, yj);
      const back = r[j * n + i] ? 1 : 0;

      ctx.strokeStyle = back ? COLORS.edgeHot : COLORS.edge;
      ctx.beginPath();
      ctx.moveTo(si.x, si.y);
      ctx.lineTo(sj.x, sj.y);
      ctx.stroke();
    }
  }

  // nodes
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `${Math.max(10, Math.round(11 * DPR))}px Inter, system-ui, sans-serif`;

  for (let i = 0; i < n; i++) {
    const x = pos[i * 2 + 0];
    const y = pos[i * 2 + 1];
    const sxy = worldToScreen(x, y);
    const inP = !!p[i];
    const inQ = !!q[i];

    ctx.fillStyle = nodeColor(inP, inQ);
    ctx.beginPath();
    ctx.arc(sxy.x, sxy.y, nodeR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = COLORS.nodeStroke;
    ctx.stroke();

    ctx.fillStyle = (inP || inQ) ? COLORS.labelHot : COLORS.label;
    ctx.fillText(String(i + 1), sxy.x, sxy.y + 0.5 * DPR);
  }

  requestAnimationFrame(draw);
}

requestAnimationFrame(draw);

function nearestNode(screenX, screenY) {
  if (!snapshot) return { i: -1, d2: Infinity };
  const w = screenToWorld(screenX, screenY);
  const n = snapshot.n;
  const pos = snapshot.pos;
  let bestI = -1;
  let bestD2 = Infinity;
  for (let i = 0; i < n; i++) {
    const dx = pos[i * 2 + 0] - w.x;
    const dy = pos[i * 2 + 1] - w.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestI = i;
    }
  }
  return { i: bestI, d2: bestD2 };
}

function pointerPos(ev) {
  const rect = canvas.getBoundingClientRect();
  const x = (ev.clientX - rect.left) * DPR;
  const y = (ev.clientY - rect.top) * DPR;
  return { x, y };
}

canvas.addEventListener("pointerdown", (ev) => {
  canvas.setPointerCapture(ev.pointerId);
  const pxy = pointerPos(ev);

  drag.active = true;
  drag.pointerId = ev.pointerId;
  drag.startX = pxy.x;
  drag.startY = pxy.y;
  drag.lastX = pxy.x;
  drag.lastY = pxy.y;

  const { i, d2 } = nearestNode(pxy.x, pxy.y);
  const n = snapshot?.n ?? 18;
  const nodeR = clamp(9 * DPR * Math.pow(18 / n, 0.2), 5 * DPR, 10 * DPR);
  const hit = d2 <= (nodeR / camera.z) * (nodeR / camera.z) * 5.5;

  if (hit && i >= 0) {
    drag.mode = "node";
    drag.node = i;
    const w = screenToWorld(pxy.x, pxy.y);
    post("pin", { i, pinned: true, x: w.x, y: w.y });
  } else {
    drag.mode = "pan";
    drag.node = -1;
  }
});

canvas.addEventListener("pointermove", (ev) => {
  if (!drag.active || ev.pointerId !== drag.pointerId) return;
  const pxy = pointerPos(ev);
  const dx = pxy.x - drag.lastX;
  const dy = pxy.y - drag.lastY;
  drag.lastX = pxy.x;
  drag.lastY = pxy.y;

  if (drag.mode === "pan") {
    camera.x -= dx / camera.z;
    camera.y -= dy / camera.z;
    return;
  }

  if (drag.mode === "node" && drag.node >= 0) {
    const w = screenToWorld(pxy.x, pxy.y);
    post("pin", { i: drag.node, pinned: true, x: w.x, y: w.y });
  }
});

canvas.addEventListener("pointerup", (ev) => {
  if (ev.pointerId !== drag.pointerId) return;
  const pxy = pointerPos(ev);
  const moved = Math.hypot(pxy.x - drag.startX, pxy.y - drag.startY) > 4.5 * DPR;

  if (drag.mode === "node" && drag.node >= 0) {
    const w = screenToWorld(pxy.x, pxy.y);
    post("pin", { i: drag.node, pinned: false, x: w.x, y: w.y });
  }

  drag.active = false;
  drag.pointerId = -1;
  drag.node = -1;

  // click actions
  if (!moved) {
    const { i } = nearestNode(pxy.x, pxy.y);
    if (i >= 0) {
      if (ev.shiftKey) post("toggleQ", { i });
      else post("toggleP", { i });
    }
  }
});

canvas.addEventListener(
  "wheel",
  (ev) => {
    ev.preventDefault();
    const delta = clamp(ev.deltaY, -100, 100);
    const zoom = Math.exp(-delta * 0.0025);
    const before = screenToWorld((ev.offsetX || 0) * DPR, (ev.offsetY || 0) * DPR);
    camera.z = clamp(camera.z * zoom, 0.35, 3.2);
    const after = screenToWorld((ev.offsetX || 0) * DPR, (ev.offsetY || 0) * DPR);
    camera.x += before.x - after.x;
    camera.y += before.y - after.y;
  },
  { passive: false },
);
