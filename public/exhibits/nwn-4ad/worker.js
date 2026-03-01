// Web Worker: runs the network simulation and rule events.

const MAX_NODES = 260;
const CONTACT = 0.030;

let running = false;
let last = 0;
let rules = [];

let world = {
  nodes: [],
  edges: [],
  events: 0,
  gravity: 0.18,
  friction: 0.42,
  seed: (Math.random() * 1e9) | 0,
};

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function hash32(x) {
  x |= 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return x | 0;
}

function rand01() {
  world.seed = hash32(world.seed + 0x9e3779b9);
  return ((world.seed >>> 0) / 4294967296);
}

function pick(arr) {
  return arr[(rand01() * arr.length) | 0];
}

function dist2(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function addNode(sym, x, y, vx = 0, vy = 0) {
  if (world.nodes.length >= MAX_NODES) return null;
  const id = ((rand01() * 1e9) | 0) ^ (Date.now() | 0);
  const n = { id, s: sym, x: clamp(x, 0, 1), y: clamp(y, 0, 1), vx, vy, age: 0 };
  world.nodes.push(n);
  return n;
}

function addEdge(aId, bId, life = 120) {
  world.edges.push({ a: aId, b: bId, life });
}

function decayEdges() {
  for (const e of world.edges) e.life -= 1;
  world.edges = world.edges.filter((e) => e.life > 0);
}

function parseRules(text) {
  const out = [];
  const lines = String(text || '').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].split('#')[0].trim();
    if (!raw) continue;

    // AB -> C
    // A  -> C  (shorthand for AA -> C)
    const m = raw.match(/^(.)(?:\s*(.))?\s*->\s*(.)$/);
    if (!m) return { ok: false, error: `Line ${i + 1}: "${raw}"` };
    const a = m[1];
    const b = m[2] || a;
    const c = m[3];
    out.push({ a, b, c });
  }
  return { ok: true, rules: out };
}

function boot() {
  world.nodes = [];
  world.edges = [];
  world.events = 0;
  world.seed = (Math.random() * 1e9) | 0;

  const starter = ['A', 'B', 'C', 'D'];
  for (let i = 0; i < 26; i++) {
    const sym = pick(starter);
    addNode(sym, rand01(), rand01(), (rand01() - 0.5) * 0.12, (rand01() - 0.5) * 0.12);
  }
}

function stepOnce(dt) {
  const g = world.gravity;
  const fr = world.friction;

  // Integrate
  for (const n of world.nodes) {
    n.age += dt;
    n.vx *= 1 - clamp(fr, 0, 0.95) * dt * 2.2;
    n.vy *= 1 - clamp(fr, 0, 0.95) * dt * 2.2;
    n.vy += g * dt * 0.18;
    n.x += n.vx * dt;
    n.y += n.vy * dt;

    // soft bounds
    if (n.x < 0) { n.x = 0; n.vx = Math.abs(n.vx) * 0.8; }
    if (n.x > 1) { n.x = 1; n.vx = -Math.abs(n.vx) * 0.8; }
    if (n.y < 0) { n.y = 0; n.vy = Math.abs(n.vy) * 0.8; }
    if (n.y > 1) { n.y = 1; n.vy = -Math.abs(n.vy) * 0.8; }
  }

  // Pairwise contacts, sparse sampling for cost
  const N = world.nodes.length;
  if (!rules.length || N < 2) return;

  const attempts = Math.min(520, (N * 4) | 0);
  const contact2 = CONTACT * CONTACT;

  for (let k = 0; k < attempts; k++) {
    const i = (rand01() * N) | 0;
    let j = (rand01() * N) | 0;
    if (j === i) j = (j + 1) % N;
    const aN = world.nodes[i];
    const bN = world.nodes[j];
    if (dist2(aN, bN) > contact2) continue;

    const r = findRule(aN.s, bN.s);
    if (!r) continue;

    // event: AB -> C
    world.events += 1;
    addEdge(aN.id, bN.id, 110);

    if (r.c === '.') {
      // delete one node, prefer younger
      const kill = aN.age < bN.age ? aN : bN;
      world.nodes = world.nodes.filter((n) => n.id !== kill.id);
      continue;
    }

    const mx = (aN.x + bN.x) * 0.5;
    const my = (aN.y + bN.y) * 0.5;
    const nvx = (rand01() - 0.5) * 0.18;
    const nvy = (rand01() - 0.5) * 0.18;
    const newN = addNode(r.c, mx, my, nvx, nvy);
    if (newN) {
      addEdge(aN.id, newN.id, 90);
      addEdge(bN.id, newN.id, 90);
    }

    // small repulsion kick
    const dx = (aN.x - bN.x);
    const dy = (aN.y - bN.y);
    aN.vx += dx * 0.05;
    aN.vy += dy * 0.05;
    bN.vx -= dx * 0.05;
    bN.vy -= dy * 0.05;

    // notify audio, but not every time
    if ((world.events % 3) === 0) {
      postMessage({ type: 'ping', sym: r.c, mix: clamp(world.nodes.length / MAX_NODES, 0, 1) });
    }
  }
}

function findRule(a, b) {
  // Try ordered, then swapped
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (r.a === a && r.b === b) return r;
  }
  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (r.a === b && r.b === a) return r;
  }
  return null;
}

function snapshot() {
  decayEdges();
  postMessage({
    type: 'state',
    nodes: world.nodes.map((n) => ({ id: n.id, s: n.s, x: n.x, y: n.y, age: n.age })),
    edges: world.edges.slice(0),
    events: world.events,
  });
}

function loop(ts) {
  if (!running) return;
  if (!last) last = ts;
  const dt = clamp((ts - last) / 1000, 0, 0.05);
  last = ts;
  stepOnce(dt);
  snapshot();
  setTimeout(() => loop(performance.now()), 33);
}

onmessage = (e) => {
  const msg = e.data || {};
  if (msg.type === 'boot') {
    boot();
    snapshot();
    return;
  }
  if (msg.type === 'run') {
    running = true;
    last = 0;
    loop(performance.now());
    return;
  }
  if (msg.type === 'stop') {
    running = false;
    return;
  }
  if (msg.type === 'step') {
    stepOnce(1 / 30);
    snapshot();
    return;
  }
  if (msg.type === 'setRules') {
    const pr = parseRules(msg.text);
    if (!pr.ok) {
      postMessage({ type: 'rules', ok: false, error: pr.error });
      return;
    }
    rules = pr.rules;
    postMessage({ type: 'rules', ok: true, count: rules.length });
    return;
  }
  if (msg.type === 'ink') {
    const sym = String(msg.sym || 'A').slice(0, 1);
    const count = clamp(msg.count | 0, 1, 40);
    const x = clamp(+msg.x || 0.5, 0, 1);
    const y = clamp(+msg.y || 0.5, 0, 1);
    for (let i = 0; i < count; i++) {
      const ang = rand01() * Math.PI * 2;
      const rad = Math.pow(rand01(), 0.7) * 0.05;
      addNode(sym, x + Math.cos(ang) * rad, y + Math.sin(ang) * rad, (rand01() - 0.5) * 0.20, (rand01() - 0.5) * 0.20);
    }
    snapshot();
    return;
  }
  if (msg.type === 'tune') {
    world.gravity = clamp(+msg.gravity || 0, 0, 1);
    world.friction = clamp(+msg.friction || 0, 0, 1);
    return;
  }
};

boot();
snapshot();

