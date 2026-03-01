let paused = false;

function clamp(x, a, b) {
  return Math.max(a, Math.min(b, x));
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return function rand() {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function nowSeed() {
  const a = Date.now() >>> 0;
  const b = Math.floor(Math.random() * 0xffffffff) >>> 0;
  return (a ^ ((b << 1) | 1)) >>> 0;
}

/** @typedef {{ n: number, density: number, temp: number, rate: number, axioms: Record<string, boolean> }} Settings */
/** @typedef {{ n: number, pos: Float32Array, vel: Float32Array, pinned: Uint8Array, p: Uint8Array, q: Uint8Array, r: Uint8Array, seed: number, rand: () => number, settings: Settings, moves: number, cost: number, breakdown: Record<string, number> }} State */

/** @type {State | null} */
let state = null;

function initState(settings) {
  const seed = nowSeed();
  const rand = mulberry32(seed);
  const n = clamp(Math.round(settings.n || 18), 6, 80);
  const pos = new Float32Array(n * 2);
  const vel = new Float32Array(n * 2);
  const pinned = new Uint8Array(n);
  const p = new Uint8Array(n);
  const q = new Uint8Array(n);
  const r = new Uint8Array(n * n);

  const radius = 170;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.25;
    pos[i * 2 + 0] = Math.cos(t) * radius * (0.75 + 0.35 * rand());
    pos[i * 2 + 1] = Math.sin(t) * radius * (0.75 + 0.35 * rand());
    vel[i * 2 + 0] = 0;
    vel[i * 2 + 1] = 0;
    p[i] = rand() < 0.18 ? 1 : 0;
    q[i] = rand() < 0.18 ? 1 : 0;
  }

  randomizeEdges(r, n, clamp(Number(settings.density ?? 0.18), 0, 1), rand);

  /** @type {State} */
  const s = {
    n,
    pos,
    vel,
    pinned,
    p,
    q,
    r,
    seed,
    rand,
    settings: normalizeSettings(settings, n),
    moves: 0,
    cost: 0,
    breakdown: {},
  };

  const res = costOf(s);
  s.cost = res.cost;
  s.breakdown = res.breakdown;
  return s;
}

function normalizeSettings(settings, n) {
  const density = clamp(Number(settings.density ?? 0.18), 0, 1);
  const temp = clamp(Number(settings.temp ?? 0.55), 0, 3);
  const rate = clamp(Number(settings.rate ?? 0.55), 0, 1);
  const axioms = (settings.axioms && typeof settings.axioms === "object") ? settings.axioms : {};
  return {
    n,
    density,
    temp,
    rate,
    axioms,
  };
}

function randomizeEdges(r, n, density, rand) {
  for (let i = 0; i < n * n; i++) r[i] = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      if (rand() < density) r[i * n + j] = 1;
    }
  }
}

function clearEdges(s) {
  for (let i = 0; i < s.n * s.n; i++) s.r[i] = 0;
}

function randomizeAll(s) {
  const rand = s.rand;
  for (let i = 0; i < s.n; i++) {
    s.p[i] = rand() < 0.18 ? 1 : 0;
    s.q[i] = rand() < 0.18 ? 1 : 0;
    s.pinned[i] = 0;
  }
  randomizeEdges(s.r, s.n, s.settings.density, rand);
  const res = costOf(s);
  s.cost = res.cost;
  s.breakdown = res.breakdown;
}

function costOf(s) {
  const n = s.n;
  const r = s.r;
  const p = s.p;
  const q = s.q;
  const ax = s.settings.axioms || {};

  /** @type {Record<string, number>} */
  const breakdown = {};

  const on = (k) => !!ax[k];

  if (on("reflexive")) {
    let miss = 0;
    for (let i = 0; i < n; i++) if (!r[i * n + i]) miss++;
    breakdown.reflexive = miss;
  }

  if (on("irreflexive")) {
    let loops = 0;
    for (let i = 0; i < n; i++) if (r[i * n + i]) loops++;
    breakdown.irreflexive = loops;
  }

  if (on("symmetric")) {
    let bad = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = r[i * n + j];
        const b = r[j * n + i];
        if (a !== b) bad++;
      }
    }
    breakdown.symmetric = bad;
  }

  if (on("antisymmetric")) {
    let bad = 0;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (r[i * n + j] && r[j * n + i]) bad++;
      }
    }
    breakdown.antisymmetric = bad;
  }

  if (on("serial")) {
    let bad = 0;
    for (let i = 0; i < n; i++) {
      let has = 0;
      const row = i * n;
      for (let j = 0; j < n; j++) {
        if (r[row + j]) {
          has = 1;
          break;
        }
      }
      if (!has) bad++;
    }
    breakdown.serial = bad;
  }

  if (on("functional")) {
    let extra = 0;
    for (let i = 0; i < n; i++) {
      let out = 0;
      const row = i * n;
      for (let j = 0; j < n; j++) out += r[row + j] ? 1 : 0;
      if (out > 1) extra += out - 1;
    }
    breakdown.functional = extra;
  }

  if (on("transitive")) {
    let bad = 0;
    if (n <= 22) {
      for (let x = 0; x < n; x++) {
        for (let y = 0; y < n; y++) {
          if (!r[x * n + y]) continue;
          for (let z = 0; z < n; z++) {
            if (!r[y * n + z]) continue;
            if (!r[x * n + z]) bad++;
          }
        }
      }
      breakdown.transitive = bad;
    } else {
      const samples = 1100;
      const totalTriples = n * n * n;
      for (let t = 0; t < samples; t++) {
        const x = (s.rand() * n) | 0;
        const y = (s.rand() * n) | 0;
        const z = (s.rand() * n) | 0;
        if (r[x * n + y] && r[y * n + z] && !r[x * n + z]) bad++;
      }
      const scaled = Math.round(bad * (totalTriples / samples));
      breakdown.transitive = scaled;
    }
  }

  if (on("pSubsetQ")) {
    let bad = 0;
    for (let i = 0; i < n; i++) if (p[i] && !q[i]) bad++;
    breakdown.pSubsetQ = bad;
  }

  if (on("existsP")) {
    let any = 0;
    for (let i = 0; i < n; i++) any |= p[i];
    breakdown.existsP = any ? 0 : 1;
  }

  if (on("disjointPQ")) {
    let bad = 0;
    for (let i = 0; i < n; i++) if (p[i] && q[i]) bad++;
    breakdown.disjointPQ = bad;
  }

  let cost = 0;
  for (const v of Object.values(breakdown)) cost += v;

  return { cost, breakdown };
}

function layoutStep(s, dt) {
  const n = s.n;
  const pos = s.pos;
  const vel = s.vel;
  const pinned = s.pinned;
  const r = s.r;
  const p = s.p;
  const q = s.q;

  const repulse = 9800;
  const spring = 0.020;
  const rest = 110;
  const damp = 0.88;
  const center = 0.0034;
  const limit = 920;
  const cluster = 0.015;

  /** @type {Float32Array} */
  const fx = new Float32Array(n);
  /** @type {Float32Array} */
  const fy = new Float32Array(n);

  // pair repulsion
  for (let i = 0; i < n; i++) {
    const xi = pos[i * 2 + 0];
    const yi = pos[i * 2 + 1];
    for (let j = i + 1; j < n; j++) {
      const xj = pos[j * 2 + 0];
      const yj = pos[j * 2 + 1];
      const dx = xj - xi;
      const dy = yj - yi;
      const d2 = dx * dx + dy * dy + 6;
      const f = repulse / d2;
      const invD = 1 / Math.sqrt(d2);
      const ux = dx * invD;
      const uy = dy * invD;
      fx[i] -= ux * f;
      fy[i] -= uy * f;
      fx[j] += ux * f;
      fy[j] += uy * f;
    }
  }

  // springs along edges
  for (let i = 0; i < n; i++) {
    const xi = pos[i * 2 + 0];
    const yi = pos[i * 2 + 1];
    const row = i * n;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      if (!r[row + j]) continue;
      const xj = pos[j * 2 + 0];
      const yj = pos[j * 2 + 1];
      const dx = xj - xi;
      const dy = yj - yi;
      const d = Math.sqrt(dx * dx + dy * dy) + 1e-6;
      const pull = (d - rest) * spring * (r[j * n + i] ? 1.25 : 1.0);
      const ux = dx / d;
      const uy = dy / d;
      fx[i] += ux * pull;
      fy[i] += uy * pull;
      fx[j] -= ux * pull;
      fy[j] -= uy * pull;
    }
  }

  // cluster bias for predicates, just to separate a bit
  for (let i = 0; i < n; i++) {
    const xi = pos[i * 2 + 0];
    const yi = pos[i * 2 + 1];
    if (p[i]) fx[i] += (-140 - xi) * cluster;
    if (q[i]) fx[i] += (140 - xi) * cluster;
    if (p[i] && q[i]) fy[i] += (90 - yi) * (cluster * 0.8);
  }

  // integrate
  for (let i = 0; i < n; i++) {
    if (pinned[i]) {
      vel[i * 2 + 0] = 0;
      vel[i * 2 + 1] = 0;
      continue;
    }

    let vx = vel[i * 2 + 0];
    let vy = vel[i * 2 + 1];

    vx = vx * damp + fx[i] * dt;
    vy = vy * damp + fy[i] * dt;

    // gentle centering
    vx += (-pos[i * 2 + 0]) * center;
    vy += (-pos[i * 2 + 1]) * center;

    pos[i * 2 + 0] += vx * dt * 60;
    pos[i * 2 + 1] += vy * dt * 60;

    // soft boundary
    const x = pos[i * 2 + 0];
    const y = pos[i * 2 + 1];
    const d = Math.sqrt(x * x + y * y);
    if (d > limit) {
      const k = (d - limit) * 0.0065;
      vx -= (x / d) * k * 60;
      vy -= (y / d) * k * 60;
      pos[i * 2 + 0] -= (x / d) * k * 60;
      pos[i * 2 + 1] -= (y / d) * k * 60;
    }

    vel[i * 2 + 0] = vx;
    vel[i * 2 + 1] = vy;
  }
}

function proposeAndMaybeAccept(s) {
  const n = s.n;
  const rand = s.rand;
  const temp = s.settings.temp;

  const oldCost = s.cost;

  const pick = rand();
  /** @type {0|1|2} */
  let kind = 0; // 0 edge, 1 toggleP, 2 toggleQ
  if (pick < 0.70) kind = 0;
  else if (pick < 0.85) kind = 1;
  else kind = 2;

  let i = (rand() * n) | 0;
  let j = (rand() * n) | 0;

  if (kind === 0) {
    // edge flip
    if (i === j) j = (j + 1) % n;
    const idx = i * n + j;
    s.r[idx] = s.r[idx] ? 0 : 1;
  } else if (kind === 1) {
    s.p[i] = s.p[i] ? 0 : 1;
  } else {
    s.q[i] = s.q[i] ? 0 : 1;
  }

  const res = costOf(s);
  const newCost = res.cost;

  let accept = false;
  if (newCost <= oldCost) accept = true;
  else if (temp > 0.0001) {
    const pr = Math.exp((oldCost - newCost) / temp);
    accept = rand() < pr;
  }

  if (accept) {
    s.cost = newCost;
    s.breakdown = res.breakdown;
  } else {
    // revert
    if (kind === 0) {
      const idx = i * n + j;
      s.r[idx] = s.r[idx] ? 0 : 1;
    } else if (kind === 1) {
      s.p[i] = s.p[i] ? 0 : 1;
    } else {
      s.q[i] = s.q[i] ? 0 : 1;
    }
  }

  s.moves++;
}

function searchStep(s) {
  const rate = s.settings.rate;
  const k = 1 + Math.round(rate * 18);
  for (let t = 0; t < k; t++) proposeAndMaybeAccept(s);
}

function sendState(s) {
  postMessage({
    type: "state",
    n: s.n,
    pos: s.pos,
    p: s.p,
    q: s.q,
    r: s.r,
    cost: s.cost,
    breakdown: s.breakdown,
    moves: s.moves,
    temp: s.settings.temp,
  });
}

let lastSend = 0;
let lastTick = performance.now();

function tick() {
  const s = state;
  if (!s) return;

  const t = performance.now();
  const dt = clamp((t - lastTick) / 1000, 0.001, 0.05);
  lastTick = t;

  if (!paused) {
    layoutStep(s, dt);
    searchStep(s);
  }

  if (t - lastSend > 33) {
    // keep breakdown fresh even if paused or after manual edits
    const res = costOf(s);
    s.cost = res.cost;
    s.breakdown = res.breakdown;
    sendState(s);
    lastSend = t;
  }
}

setInterval(tick, 16);

addEventListener("message", (ev) => {
  const msg = ev.data;
  if (!msg || typeof msg !== "object") return;

  if (msg.type === "init") {
    paused = false;
    state = initState(msg);
    sendState(state);
    return;
  }

  const s = state;
  if (!s) return;

  if (msg.type === "settings") {
    const { type: _t, ...rest } = msg;
    s.settings = normalizeSettings({ ...s.settings, ...rest }, s.n);
    return;
  }

  if (msg.type === "pause") {
    paused = !!msg.paused;
    return;
  }

  if (msg.type === "randomize") {
    randomizeAll(s);
    return;
  }

  if (msg.type === "clearEdges") {
    clearEdges(s);
    const res = costOf(s);
    s.cost = res.cost;
    s.breakdown = res.breakdown;
    return;
  }

  if (msg.type === "pin") {
    const i = msg.i | 0;
    if (i < 0 || i >= s.n) return;
    const pinned = !!msg.pinned;
    s.pinned[i] = pinned ? 1 : 0;
    if (typeof msg.x === "number" && typeof msg.y === "number") {
      s.pos[i * 2 + 0] = msg.x;
      s.pos[i * 2 + 1] = msg.y;
      s.vel[i * 2 + 0] = 0;
      s.vel[i * 2 + 1] = 0;
    }
    return;
  }

  if (msg.type === "toggleP") {
    const i = msg.i | 0;
    if (i < 0 || i >= s.n) return;
    s.p[i] = s.p[i] ? 0 : 1;
    return;
  }

  if (msg.type === "toggleQ") {
    const i = msg.i | 0;
    if (i < 0 || i >= s.n) return;
    s.q[i] = s.q[i] ? 0 : 1;
    return;
  }
});
