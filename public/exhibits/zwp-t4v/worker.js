let W = 0;
let H = 0;
let N = 0;

/** @type {Uint8Array} */
let a = new Uint8Array(0);
/** @type {Uint8Array} */
let b = new Uint8Array(0);

/** @type {boolean[]} */
let birth = new Array(9).fill(false);
/** @type {boolean[]} */
let survival = new Array(9).fill(false);

let wrapEdges = true;
let trails = true;

let seed = 0;
let rng = () => Math.random();

let running = true;
let speed = 45;
let stepsSinceFrame = 0;
let lastTickAt = performance.now();
let frameMs = 0;

let lastStats = { alive: 0, changed: 0, p: 0, entropy: 0 };
let initialized = false;

function clamp(n, a0, b0) {
  return Math.max(a0, Math.min(b0, n));
}

function mulberry32(s) {
  let a0 = (s >>> 0) || 1;
  return function () {
    a0 |= 0;
    a0 = (a0 + 0x6d2b79f5) | 0;
    let t = Math.imul(a0 ^ (a0 >>> 15), 1 | a0);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function setRule(birthList, survivalList) {
  birth = new Array(9).fill(false);
  survival = new Array(9).fill(false);
  for (const k of birthList || []) {
    if (k >= 0 && k <= 8) birth[k] = true;
  }
  for (const k of survivalList || []) {
    if (k >= 0 && k <= 8) survival[k] = true;
  }
}

function idx(x, y) {
  return y * W + x;
}

function at(x, y) {
  if (wrapEdges) {
    x = (x + W) % W;
    y = (y + H) % H;
    return a[idx(x, y)];
  }
  if (x < 0 || y < 0 || x >= W || y >= H) return 0;
  return a[idx(x, y)];
}

function reseedGrid(density0) {
  const d = clamp((density0 || 0) / 100, 0, 1);
  a.fill(0);
  const nSpots = Math.floor(N * d);
  for (let i = 0; i < nSpots; i++) {
    const x = Math.floor(rng() * W);
    const y = Math.floor(rng() * H);
    a[idx(x, y)] = 180 + Math.floor(rng() * 60);
  }

  const stamps = 8 + Math.floor(rng() * 12);
  for (let s = 0; s < stamps; s++) {
    const cx = Math.floor(rng() * W);
    const cy = Math.floor(rng() * H);
    const r = 2 + Math.floor(rng() * 6);
    const mode = rng() < 0.5 ? "ring" : "disc";
    for (let oy = -r; oy <= r; oy++) {
      for (let ox = -r; ox <= r; ox++) {
        const dd = ox * ox + oy * oy;
        const inside = dd <= r * r;
        if (!inside) continue;
        if (mode === "ring" && dd < (r - 1) * (r - 1)) continue;
        const x = wrapEdges ? (cx + ox + W) % W : cx + ox;
        const y = wrapEdges ? (cy + oy + H) % H : cy + oy;
        if (!wrapEdges && (x < 0 || y < 0 || x >= W || y >= H)) continue;
        a[idx(x, y)] = 200 + Math.floor(rng() * 55);
      }
    }
  }
}

function clearGrid() {
  a.fill(0);
}

function paint(x, y, r, value, mode) {
  const rr = clamp(r | 0, 0, 20);
  for (let oy = -rr; oy <= rr; oy++) {
    for (let ox = -rr; ox <= rr; ox++) {
      if (ox * ox + oy * oy > rr * rr) continue;
      let px = x + ox;
      let py = y + oy;
      if (wrapEdges) {
        px = (px + W) % W;
        py = (py + H) % H;
      } else {
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
      }
      const i = idx(px, py);
      if (mode === "add") {
        const nv = clamp((a[i] | 0) + (value | 0), 0, 255);
        a[i] = nv;
      } else {
        a[i] = clamp(value | 0, 0, 255);
      }
    }
  }
}

function spark(x, y, strength) {
  const k = clamp(strength || 1, 0, 3);
  const r = 1 + Math.floor(k * 3);
  for (let j = 0; j < 7; j++) {
    const ox = Math.floor((rng() * 2 - 1) * r);
    const oy = Math.floor((rng() * 2 - 1) * r);
    paint(x + ox, y + oy, 1, 255, "set");
  }
}

function stepOnce() {
  const inc = trails ? 14 : 40;
  const dec = trails ? 18 : 255;

  let alive = 0;
  let changed = 0;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = idx(x, y);
      const v = a[i] | 0;
      const isAlive = v > 0;
      let n = 0;

      n += at(x - 1, y - 1) > 0 ? 1 : 0;
      n += at(x, y - 1) > 0 ? 1 : 0;
      n += at(x + 1, y - 1) > 0 ? 1 : 0;
      n += at(x - 1, y) > 0 ? 1 : 0;
      n += at(x + 1, y) > 0 ? 1 : 0;
      n += at(x - 1, y + 1) > 0 ? 1 : 0;
      n += at(x, y + 1) > 0 ? 1 : 0;
      n += at(x + 1, y + 1) > 0 ? 1 : 0;

      let nv = 0;
      if (isAlive) {
        if (survival[n]) nv = Math.min(255, v + inc);
        else nv = trails ? Math.max(0, v - dec) : 0;
      } else {
        nv = birth[n] ? 185 : 0;
      }

      b[i] = nv;
      alive += nv > 0 ? 1 : 0;
      changed += nv !== v ? 1 : 0;
    }
  }

  const t = a;
  a = b;
  b = t;

  const p = alive / Math.max(1, N);
  const e = p <= 0 || p >= 1 ? 0 : -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p));

  return { alive, changed, p, entropy: e };
}

function stepsPerSecondFromSpeed(s) {
  const t = clamp((s || 0) / 100, 0, 1);
  return Math.round(2 + t * t * 170);
}

function statsFromGrid() {
  let alive = 0;
  for (let i = 0; i < N; i++) alive += a[i] > 0 ? 1 : 0;
  const p = alive / Math.max(1, N);
  const e = p <= 0 || p >= 1 ? 0 : -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p));
  return { alive, changed: 0, p, entropy: e };
}

function loop() {
  const now = performance.now();
  const dt = now - lastTickAt;
  lastTickAt = now;

  if (!initialized) {
    setTimeout(loop, 16);
    return;
  }

  if (running) {
    const sps = stepsPerSecondFromSpeed(speed);
    const steps = clamp(Math.round((sps * dt) / 1000), 0, 240);
    for (let i = 0; i < steps; i++) lastStats = stepOnce();
    stepsSinceFrame += steps;
  }

  frameMs += dt;
  const frameEveryMs = 1000 / 30;
  if (frameMs >= frameEveryMs) {
    frameMs %= frameEveryMs;
    postMessage({
      type: "frame",
      grid: a,
      stats: { ...lastStats, steps: stepsSinceFrame },
    });
    stepsSinceFrame = 0;
  }

  setTimeout(loop, 16);
}

addEventListener("message", (ev) => {
  const msg = ev.data;
  if (!msg || typeof msg !== "object") return;

  if (msg.type === "init") {
    W = msg.w | 0;
    H = msg.h | 0;
    N = Math.max(1, W * H);
    a = new Uint8Array(N);
    b = new Uint8Array(N);
    wrapEdges = msg.wrap !== false;
    trails = msg.trails !== false;
    seed = msg.seed >>> 0;
    rng = mulberry32(seed || 1);
    setRule(msg.birth || [], msg.survival || []);
    clearGrid();
    lastTickAt = performance.now();
    frameMs = 0;
    stepsSinceFrame = 0;
    lastStats = statsFromGrid();
    initialized = true;
    postMessage({ type: "ready" });
  }

  if (msg.type === "setRule") {
    seed = msg.seed >>> 0;
    rng = mulberry32(seed || 1);
    setRule(msg.birth || [], msg.survival || []);
    if (typeof msg.wrap === "boolean") wrapEdges = msg.wrap;
    if (typeof msg.trails === "boolean") trails = msg.trails;
  }

  if (msg.type === "config") {
    if (typeof msg.wrap === "boolean") wrapEdges = msg.wrap;
    if (typeof msg.trails === "boolean") trails = msg.trails;
  }

  if (msg.type === "reseed") {
    seed = msg.seed >>> 0;
    rng = mulberry32(seed || 1);
    reseedGrid(msg.density || 0);
    stepsSinceFrame = 0;
    lastStats = statsFromGrid();
    postMessage({
      type: "frame",
      grid: a,
      stats: { ...lastStats, steps: 0 },
    });
  }

  if (msg.type === "run") {
    running = !!msg.running;
    speed = msg.speed | 0;
  }

  if (msg.type === "step") {
    const s = stepOnce();
    lastStats = s;
    stepsSinceFrame++;
    postMessage({ type: "frame", grid: a, stats: { ...s, steps: stepsSinceFrame } });
    stepsSinceFrame = 0;
  }

  if (msg.type === "clear") {
    clearGrid();
    stepsSinceFrame = 0;
    lastStats = statsFromGrid();
    postMessage({
      type: "frame",
      grid: a,
      stats: { ...lastStats, steps: 0 },
    });
  }

  if (msg.type === "paint") {
    paint(msg.x | 0, msg.y | 0, msg.r | 0, msg.value | 0, msg.mode || "set");
  }

  if (msg.type === "spark") {
    spark(msg.x | 0, msg.y | 0, msg.strength || 1);
  }
});

loop();
