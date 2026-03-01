/* eslint-disable no-restricted-globals */

let nodes = [];
let idToIdx = new Map();
let edgePairs = [];

let running = false;
let timer = null;
let t = 0;

let seed = 123456789;
function rnd() {
  // LCG, deterministic across runtimes
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

const params = {
  dt: 1 / 60,
  repulsion: 920,
  spring: 0.016,
  rest: 38,
  center: 0.0055,
  damping: 0.985,
  speedLimit: 7.5,
  edgePull: 1.0,
};

let wind = { x: 0.06, y: -0.03 };

function rebuildMap() {
  idToIdx = new Map();
  for (let i = 0; i < nodes.length; i++) idToIdx.set(nodes[i].id, i);
}

function setEdges(edges) {
  edgePairs = [];
  for (const e of edges) {
    const a = idToIdx.get(e.a);
    const b = idToIdx.get(e.b);
    if (a == null || b == null || a === b) continue;
    edgePairs.push([a, b]);
  }
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function step() {
  const n = nodes.length;
  const fx = new Float32Array(n);
  const fy = new Float32Array(n);

  // soft wind that slowly rotates
  const wAng = 0.0009 * t;
  const wx = wind.x * Math.cos(wAng) - wind.y * Math.sin(wAng);
  const wy = wind.x * Math.sin(wAng) + wind.y * Math.cos(wAng);

  for (let i = 0; i < n; i++) {
    const p = nodes[i];
    if (p.dragging) continue;

    fx[i] += -params.center * p.x;
    fy[i] += -params.center * p.y;

    fx[i] += wx * (0.9 + 0.2 * Math.sin(0.07 * t + i));
    fy[i] += wy * (0.9 + 0.2 * Math.cos(0.06 * t + i * 1.7));
  }

  // repulsion
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = nodes[i];
      const b = nodes[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const d2 = dx * dx + dy * dy + 40;
      const inv = 1 / d2;
      const f = params.repulsion * inv;
      const fxv = dx * f;
      const fyv = dy * f;
      fx[i] += fxv;
      fy[i] += fyv;
      fx[j] -= fxv;
      fy[j] -= fyv;
    }
  }

  // springs along edges
  for (let k = 0; k < edgePairs.length; k++) {
    const [i, j] = edgePairs[k];
    const a = nodes[i];
    const b = nodes[j];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.sqrt(dx * dx + dy * dy + 1e-6);
    const stretch = d - params.rest;
    const f = params.spring * stretch * params.edgePull;
    const nx = dx / d;
    const ny = dy / d;
    fx[i] += nx * f;
    fy[i] += ny * f;
    fx[j] -= nx * f;
    fy[j] -= ny * f;
  }

  // integrate
  let energy = 0;
  for (let i = 0; i < n; i++) {
    const p = nodes[i];
    if (p.dragging) {
      p.vx *= 0.7;
      p.vy *= 0.7;
      continue;
    }

    p.vx = (p.vx + fx[i] * params.dt) * params.damping;
    p.vy = (p.vy + fy[i] * params.dt) * params.damping;

    const sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    if (sp > params.speedLimit) {
      const s = params.speedLimit / sp;
      p.vx *= s;
      p.vy *= s;
    }

    p.x += p.vx;
    p.y += p.vy;
    energy += p.vx * p.vx + p.vy * p.vy;

    // gentle bounds, bounce off a soft wall
    const r = 108;
    if (p.x < -r) {
      p.x = -r;
      p.vx = Math.abs(p.vx) * 0.6;
    } else if (p.x > r) {
      p.x = r;
      p.vx = -Math.abs(p.vx) * 0.6;
    }
    if (p.y < -r) {
      p.y = -r;
      p.vy = Math.abs(p.vy) * 0.6;
    } else if (p.y > r) {
      p.y = r;
      p.vy = -Math.abs(p.vy) * 0.6;
    }
  }

  t += 1;
  return energy / Math.max(1, n);
}

function postTick(energy) {
  const out = new Array(nodes.length);
  for (let i = 0; i < nodes.length; i++) {
    const p = nodes[i];
    out[i] = { id: p.id, x: p.x, y: p.y, vx: p.vx, vy: p.vy };
  }
  self.postMessage({
    type: "tick",
    nodes: out,
    energy,
  });
}

function startLoop() {
  if (running) return;
  running = true;
  if (timer) clearInterval(timer);

  let frames = 0;
  timer = setInterval(() => {
    if (!running) return;

    // more simulation steps per paint when things get stiff
    const steps = clamp(2 + Math.floor(edgePairs.length / 12), 2, 5);
    let e = 0;
    for (let i = 0; i < steps; i++) e = step();

    frames++;
    if (frames % 1 === 0) postTick(e);
  }, 1000 / 30);
}

function stopLoop() {
  running = false;
  if (timer) clearInterval(timer);
  timer = null;
}

self.onmessage = (ev) => {
  const msg = ev.data;
  if (!msg || typeof msg.type !== "string") return;

  if (msg.type === "init") {
    seed = (msg.seed ?? 123456789) >>> 0;
    nodes = (msg.nodes ?? []).map((p) => ({
      id: p.id,
      x: p.x ?? (rnd() * 160 - 80),
      y: p.y ?? (rnd() * 160 - 80),
      vx: p.vx ?? 0,
      vy: p.vy ?? 0,
      dragging: false,
    }));
    rebuildMap();
    setEdges(msg.edges ?? []);
    if (msg.params && typeof msg.params === "object") {
      if (Number.isFinite(msg.params.edgePull)) params.edgePull = msg.params.edgePull;
    }
    startLoop();
    return;
  }

  if (msg.type === "edges") {
    setEdges(msg.edges ?? []);
    return;
  }

  if (msg.type === "pause") {
    stopLoop();
    return;
  }

  if (msg.type === "resume") {
    startLoop();
    return;
  }

  if (msg.type === "drag") {
    const idx = idToIdx.get(msg.id);
    if (idx == null) return;
    const p = nodes[idx];
    p.dragging = !!msg.dragging;
    if (Number.isFinite(msg.x)) p.x = msg.x;
    if (Number.isFinite(msg.y)) p.y = msg.y;
    if (p.dragging) {
      p.vx = 0;
      p.vy = 0;
    }
    return;
  }

  if (msg.type === "shuffle") {
    seed = (msg.seed ?? (seed ^ 0x9e3779b9)) >>> 0;
    wind = {
      x: (rnd() * 2 - 1) * 0.085,
      y: (rnd() * 2 - 1) * 0.085,
    };
    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i];
      if (p.dragging) continue;
      p.vx += (rnd() * 2 - 1) * 2.4;
      p.vy += (rnd() * 2 - 1) * 2.4;
    }
    return;
  }
};
