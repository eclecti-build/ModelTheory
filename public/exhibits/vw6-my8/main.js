const $ = (sel) => {
  const el = document.querySelector(sel);
  if (!el) throw new Error(`Missing element: ${sel}`);
  return el;
};

const stage = $("#stage");
const gEdges = $("#edges");
const gNodes = $("#nodes");
const gLabels = $("#labels");
const statusEl = $("#status");

const btnShuffle = $("#btnShuffle");
const btnClear = $("#btnClear");
const btnSound = $("#btnSound");

function nowSeed() {
  const a = (performance.now() * 1000) | 0;
  const b = Math.floor(Math.random() * 0xffffffff);
  return (a ^ b ^ (Date.now() & 0xffffffff)) >>> 0;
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

function svgPointFromEvent(evt) {
  const pt = stage.createSVGPoint();
  pt.x = evt.clientX;
  pt.y = evt.clientY;
  const ctm = stage.getScreenCTM();
  if (!ctm) return { x: 0, y: 0 };
  const inv = ctm.inverse();
  const p = pt.matrixTransform(inv);
  return { x: p.x, y: p.y };
}

function elNS(name, attrs = {}) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

const labels = [
  "∀",
  "∃",
  "→",
  "↦",
  "⊢",
  "⊨",
  "≡",
  "∈",
  "∪",
  "∩",
  "¬",
  "∧",
  "∨",
  "↔",
  "≺",
  "≤",
  "⋆",
  "◇",
  "□",
  "η",
  "μ",
  "π",
  "σ",
  "τ",
  "κ",
  "λ",
  "ω",
  "sort",
  "type",
  "rel",
  "map",
  "term",
  "proof",
  "model",
  "theory",
  "compact",
  "dense",
  "finite",
  "open",
  "closed",
  "stable",
  "wild",
];

const seed0 = nowSeed();
const rand = mulberry32(seed0);

const nodes = labels.map((label, i) => {
  const ang = rand() * Math.PI * 2;
  const r = 70 + rand() * 30;
  const hue = (210 + i * 11 + rand() * 25) % 360;
  return {
    id: `n${i}`,
    label,
    x: Math.cos(ang) * r * (0.65 + 0.35 * rand()),
    y: Math.sin(ang) * r * (0.65 + 0.35 * rand()),
    vx: 0,
    vy: 0,
    active: false,
    hue,
    r: 10 + (label.length > 1 ? 4 : 0) + (rand() < 0.18 ? 3 : 0),
  };
});

const nodeById = new Map(nodes.map((n) => [n.id, n]));

let edges = [];
let edgeEls = [];
let paused = false;
let lastActiveId = null;

function setStatus(text) {
  statusEl.textContent = text;
}

function activeCount() {
  let c = 0;
  for (const n of nodes) if (n.active) c++;
  return c;
}

function rebuildSvg() {
  gEdges.replaceChildren();
  gNodes.replaceChildren();
  gLabels.replaceChildren();
  edgeEls = [];

  for (const n of nodes) {
    const g = elNS("g", { "data-id": n.id, class: "node" });
    const halo = elNS("circle", {
      cx: n.x,
      cy: n.y,
      r: n.r + 8,
      fill: "rgba(120, 170, 210, 0.06)",
      stroke: "none",
    });
    const c = elNS("circle", {
      cx: n.x,
      cy: n.y,
      r: n.r,
      fill: `hsla(${n.hue} 70% 70% / 0.72)`,
      stroke: "rgba(30, 38, 55, 0.18)",
      "stroke-width": "1.1",
    });
    const ring = elNS("circle", {
      cx: n.x,
      cy: n.y,
      r: n.r + 2.4,
      fill: "none",
      stroke: `hsla(${n.hue} 80% 35% / 0.20)`,
      "stroke-width": "1.2",
    });

    g.appendChild(halo);
    g.appendChild(c);
    g.appendChild(ring);
    gNodes.appendChild(g);

    const t = elNS("text", {
      x: n.x,
      y: n.y + 4.2,
      "text-anchor": "middle",
      "font-size": n.label.length > 1 ? "10.5" : "14",
      "font-weight": "650",
      fill: "rgba(30, 38, 55, 0.82)",
      "pointer-events": "none",
    });
    t.textContent = n.label;
    gLabels.appendChild(t);
  }

  syncActiveStyles();
  rebuildEdgesSvg();
}

function syncActiveStyles() {
  for (const g of gNodes.querySelectorAll("g.node")) {
    const id = g.getAttribute("data-id");
    const n = id ? nodeById.get(id) : null;
    if (!n) continue;
    const circles = g.querySelectorAll("circle");
    const halo = circles[0];
    const core = circles[1];
    const ring = circles[2];
    if (!halo || !core || !ring) continue;

    if (n.active) {
      halo.setAttribute("fill", `hsla(${n.hue} 85% 60% / 0.12)`);
      core.setAttribute("stroke", `hsla(${n.hue} 90% 26% / 0.35)`);
      core.setAttribute("stroke-width", "1.6");
      ring.setAttribute("stroke", `hsla(${n.hue} 90% 24% / 0.42)`);
      ring.setAttribute("stroke-width", "1.35");
    } else {
      halo.setAttribute("fill", "rgba(120, 170, 210, 0.06)");
      core.setAttribute("stroke", "rgba(30, 38, 55, 0.18)");
      core.setAttribute("stroke-width", "1.1");
      ring.setAttribute("stroke", `hsla(${n.hue} 80% 35% / 0.20)`);
      ring.setAttribute("stroke-width", "1.2");
    }
  }
}

function edgeKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function rebuildEdgesSvg() {
  gEdges.replaceChildren();
  edgeEls = [];

  for (let i = 0; i < edges.length; i++) {
    const p = elNS("path", {
      d: "M0 0 L0 0",
      fill: "none",
      stroke: "url(#edgeInk)",
      "stroke-width": "2.0",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      opacity: "0.95",
    });
    gEdges.appendChild(p);
    edgeEls.push(p);
  }
}

function updateEdgesSvg() {
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    const a = nodeById.get(e.a);
    const b = nodeById.get(e.b);
    const p = edgeEls[i];
    if (!a || !b || !p) continue;

    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = -dy / d;
    const ny = dx / d;
    const bend = Math.max(8, Math.min(26, 0.22 * d));
    const cx = mx + nx * bend;
    const cy = my + ny * bend;

    p.setAttribute("d", `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${b.x.toFixed(2)} ${b.y.toFixed(2)}`);
    const opa = 0.25 + Math.min(0.75, d / 160);
    p.setAttribute("opacity", String(opa));
  }
}

function updateNodesSvg() {
  const gList = gNodes.querySelectorAll("g.node");
  for (const g of gList) {
    const id = g.getAttribute("data-id");
    const n = id ? nodeById.get(id) : null;
    if (!n) continue;
    const circles = g.querySelectorAll("circle");
    circles[0]?.setAttribute("cx", n.x);
    circles[0]?.setAttribute("cy", n.y);
    circles[1]?.setAttribute("cx", n.x);
    circles[1]?.setAttribute("cy", n.y);
    circles[2]?.setAttribute("cx", n.x);
    circles[2]?.setAttribute("cy", n.y);
  }

  const textList = gLabels.querySelectorAll("text");
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const t = textList[i];
    if (!t) continue;
    t.setAttribute("x", n.x);
    t.setAttribute("y", n.y + 4.2);
  }
}

let audio = null;
let audioGain = null;
let soundOn = false;

function setSound(on) {
  soundOn = on;
  btnSound.setAttribute("aria-pressed", on ? "true" : "false");
  btnSound.textContent = on ? "Sound: on" : "Sound: off";
}

async function ensureAudio() {
  if (audio) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  audio = new Ctx();
  audioGain = audio.createGain();
  audioGain.gain.value = 0.18;
  audioGain.connect(audio.destination);
}

function toneForNode(id) {
  const n = nodeById.get(id);
  const base = 180;
  const h = n ? n.hue : 220;
  const f = base * Math.pow(2, (h - 180) / 240);
  return Math.max(90, Math.min(720, f));
}

function pluck(aId, bId) {
  if (!soundOn) return;
  if (!audio || !audioGain) return;
  if (audio.state === "suspended") audio.resume().catch(() => {});

  const t0 = audio.currentTime;
  const o1 = audio.createOscillator();
  const o2 = audio.createOscillator();
  const g = audio.createGain();

  const f1 = toneForNode(aId);
  const f2 = toneForNode(bId);

  o1.type = "triangle";
  o2.type = "sine";
  o1.frequency.setValueAtTime(f1, t0);
  o2.frequency.setValueAtTime(f2 * 0.5, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.23, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);

  const lp = audio.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(1200, t0);
  lp.frequency.exponentialRampToValueAtTime(520, t0 + 0.42);
  lp.Q.value = 0.4;

  o1.connect(lp);
  o2.connect(lp);
  lp.connect(g);
  g.connect(audioGain);

  o1.start(t0);
  o2.start(t0);
  o1.stop(t0 + 0.45);
  o2.stop(t0 + 0.45);
}

function toggleNodeActive(id) {
  const n = nodeById.get(id);
  if (!n) return;
  n.active = !n.active;

  if (!n.active) {
    edges = edges.filter((e) => e.a !== id && e.b !== id);
    if (lastActiveId === id) lastActiveId = null;
  } else {
    if (lastActiveId && lastActiveId !== id) {
      const k = edgeKey(lastActiveId, id);
      const existing = new Set(edges.map((e) => edgeKey(e.a, e.b)));
      if (!existing.has(k)) {
        edges.push({ a: lastActiveId, b: id });
        if (edges.length > 64) edges.shift();
        pluck(lastActiveId, id);
      }
    }
    lastActiveId = id;
  }

  syncActiveStyles();
  rebuildEdgesSvg();
  updateEdgesSvg();
  pushEdges();
}

function clearBindings() {
  edges = [];
  for (const n of nodes) n.active = false;
  lastActiveId = null;
  syncActiveStyles();
  rebuildEdgesSvg();
  pushEdges();
}

let worker = null;
let usingWorker = false;
let lastEnergy = 0;

function pushEdges() {
  if (!worker) return;
  worker.postMessage({ type: "edges", edges });
}

function tryStartWorker() {
  try {
    worker = new Worker(new URL("./worker.js", import.meta.url));
    usingWorker = true;
  } catch {
    worker = null;
    usingWorker = false;
    return;
  }

  worker.onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || msg.type !== "tick") return;
    const arr = msg.nodes || [];
    lastEnergy = Number.isFinite(msg.energy) ? msg.energy : lastEnergy;

    for (const p of arr) {
      const n = nodeById.get(p.id);
      if (!n) continue;
      n.x = p.x;
      n.y = p.y;
      n.vx = p.vx;
      n.vy = p.vy;
    }
    updateNodesSvg();
    updateEdgesSvg();
    updateHud();
  };

  worker.postMessage({
    type: "init",
    seed: seed0,
    nodes: nodes.map((n) => ({ id: n.id, x: n.x, y: n.y, vx: n.vx, vy: n.vy })),
    edges,
  });
}

function updateHud() {
  const a = activeCount();
  const b = edges.length;
  const e = lastEnergy;
  const drift = e < 0.35 ? "calm" : e < 1.1 ? "busy" : "stormy";
  setStatus(
    `Active: ${a}. Bindings: ${b}. Drift: ${drift}. ${paused ? "Paused." : "Running."}`
  );
}

function setPaused(p) {
  paused = p;
  if (worker && usingWorker) {
    worker.postMessage({ type: paused ? "pause" : "resume" });
  }
  updateHud();
}

// interactions
let pointer = {
  id: null,
  nodeId: null,
  downAt: null,
  start: null,
  moved: false,
};

function hitTestNodeId(evt) {
  const target = evt.target;
  if (!(target instanceof Element)) return null;
  const g = target.closest("g.node");
  if (!g) return null;
  return g.getAttribute("data-id");
}

stage.addEventListener("pointerdown", (evt) => {
  const id = hitTestNodeId(evt);
  if (!id) return;
  const n = nodeById.get(id);
  if (!n) return;

  stage.setPointerCapture(evt.pointerId);
  const p = svgPointFromEvent(evt);
  pointer = {
    id: evt.pointerId,
    nodeId: id,
    downAt: performance.now(),
    start: p,
    moved: false,
  };

  if (worker && usingWorker) worker.postMessage({ type: "drag", id, dragging: true, x: p.x, y: p.y });
  else {
    n.x = p.x;
    n.y = p.y;
    updateNodesSvg();
    updateEdgesSvg();
  }
});

stage.addEventListener("pointermove", (evt) => {
  if (pointer.id !== evt.pointerId) return;
  const id = pointer.nodeId;
  if (!id) return;

  const p = svgPointFromEvent(evt);
  const dx = p.x - pointer.start.x;
  const dy = p.y - pointer.start.y;
  if (dx * dx + dy * dy > 10) pointer.moved = true;

  if (worker && usingWorker) worker.postMessage({ type: "drag", id, dragging: true, x: p.x, y: p.y });
  else {
    const n = nodeById.get(id);
    if (!n) return;
    n.x = p.x;
    n.y = p.y;
    updateNodesSvg();
    updateEdgesSvg();
  }
});

function pointerUp(evt) {
  if (pointer.id !== evt.pointerId) return;
  const id = pointer.nodeId;
  const wasClick = !pointer.moved && performance.now() - (pointer.downAt ?? 0) < 320;

  if (id) {
    const p = svgPointFromEvent(evt);
    if (worker && usingWorker) worker.postMessage({ type: "drag", id, dragging: false, x: p.x, y: p.y });

    if (wasClick) toggleNodeActive(id);
  }

  pointer = { id: null, nodeId: null, downAt: null, start: null, moved: false };
}

stage.addEventListener("pointerup", pointerUp);
stage.addEventListener("pointercancel", pointerUp);

window.addEventListener("keydown", (evt) => {
  if (evt.code === "Space") {
    evt.preventDefault();
    setPaused(!paused);
  }
});

btnShuffle.addEventListener("click", () => {
  const s = nowSeed();
  if (worker && usingWorker) {
    worker.postMessage({ type: "shuffle", seed: s });
    return;
  }

  // fallback: keep bindings, move the field
  const r = mulberry32(s);
  for (const n of nodes) {
    const ang = r() * Math.PI * 2;
    const rad = 58 + r() * 44;
    n.x = Math.cos(ang) * rad;
    n.y = Math.sin(ang) * rad;
  }
  updateNodesSvg();
  updateEdgesSvg();
  lastEnergy = 0;
  updateHud();
});

btnClear.addEventListener("click", () => clearBindings());

btnSound.addEventListener("click", async () => {
  if (!soundOn) {
    await ensureAudio();
    setSound(true);
  } else {
    setSound(false);
  }
});

rebuildSvg();
setSound(false);
setStatus("Waking up.");
tryStartWorker();
updateHud();
