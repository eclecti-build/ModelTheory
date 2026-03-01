const TAU = Math.PI * 2;

function clamp01(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return x;
}

class RNG {
  constructor(seed = 0x12345678) {
    this.s = seed >>> 0;
  }
  nextU32() {
    // xorshift32
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x >>> 0;
    return this.s;
  }
  next01() {
    return this.nextU32() / 0xffffffff;
  }
  nextInt(n) {
    return (this.nextU32() % n) | 0;
  }
}

function idx(x, y, w) {
  return y * w + x;
}

function energyAt(grid, w, h, x, y, v) {
  // 4-neighborhood disagreement count
  let e = 0;
  const xm = x === 0 ? w - 1 : x - 1;
  const xp = x === w - 1 ? 0 : x + 1;
  const ym = y === 0 ? h - 1 : y - 1;
  const yp = y === h - 1 ? 0 : y + 1;
  if (grid[idx(xm, y, w)] !== v) e++;
  if (grid[idx(xp, y, w)] !== v) e++;
  if (grid[idx(x, ym, w)] !== v) e++;
  if (grid[idx(x, yp, w)] !== v) e++;
  return e;
}

function histogramEntropy(grid, k) {
  const n = grid.length;
  if (!n || k <= 1) return 0;
  const counts = new Uint32Array(k);
  for (let i = 0; i < n; i++) counts[grid[i]]++;
  let H = 0;
  for (let i = 0; i < k; i++) {
    const c = counts[i];
    if (!c) continue;
    const p = c / n;
    H -= p * Math.log(p);
  }
  const Hmax = Math.log(k);
  return Hmax > 0 ? H / Hmax : 0;
}

function mismatchRate(grid, w, h) {
  const n = grid.length;
  if (!n) return 0;
  let mism = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = grid[idx(x, y, w)];
      const r = grid[idx(x === w - 1 ? 0 : x + 1, y, w)];
      const d = grid[idx(x, y === h - 1 ? 0 : y + 1, w)];
      if (r !== v) mism++;
      if (d !== v) mism++;
    }
  }
  // Each cell contributes two edges, normalize by 2n
  return mism / (2 * n);
}

function mapGridNearest(oldGrid, oldW, oldH, newW, newH) {
  const out = new Uint8Array(newW * newH);
  for (let y = 0; y < newH; y++) {
    const oy = Math.min(oldH - 1, Math.floor((y / Math.max(1, newH - 1)) * (oldH - 1)));
    for (let x = 0; x < newW; x++) {
      const ox = Math.min(oldW - 1, Math.floor((x / Math.max(1, newW - 1)) * (oldW - 1)));
      out[idx(x, y, newW)] = oldGrid[idx(ox, oy, oldW)];
    }
  }
  return out;
}

let w = 0;
let h = 0;
let k = 6;
let temp = 0.18;
let speed = 1;
let paused = false;

let grid = new Uint8Array(0);
let locked = new Uint8Array(0);
let rng = new RNG(((Date.now() ^ (Math.random() * 0xffffffff)) >>> 0) || 1);

let lastAcceptRate = 0;
let lastEntropy = 0;
let lastMismatch = 0;

function init(newW, newH, keep = false) {
  const newSize = Math.max(1, newW | 0) * Math.max(1, newH | 0);
  if (!keep || grid.length === 0) {
    w = Math.max(1, newW | 0);
    h = Math.max(1, newH | 0);
    grid = new Uint8Array(newSize);
    locked = new Uint8Array(newSize);
    for (let i = 0; i < newSize; i++) grid[i] = rng.nextInt(k);
    locked.fill(0);
    return;
  }

  const oldGrid = grid;
  const oldLocked = locked;
  const oldW = w;
  const oldH = h;
  w = Math.max(1, newW | 0);
  h = Math.max(1, newH | 0);
  grid = mapGridNearest(oldGrid, oldW, oldH, w, h);
  locked = mapGridNearest(oldLocked, oldW, oldH, w, h);
  // Ensure locked is 0 or 1
  for (let i = 0; i < locked.length; i++) locked[i] = locked[i] ? 1 : 0;
}

function shuffleUnlocked() {
  for (let i = 0; i < grid.length; i++) {
    if (locked[i]) continue;
    grid[i] = rng.nextInt(k);
  }
}

function clearLocks() {
  locked.fill(0);
}

function paintCells(cells, value, lockValue) {
  const v = ((value | 0) % k + k) % k;
  const lv = lockValue ? 1 : 0;
  for (let i = 0; i < cells.length; i++) {
    const p = cells[i] | 0;
    if (p < 0 || p >= grid.length) continue;
    if (lv) {
      grid[p] = v;
      locked[p] = 1;
    } else {
      locked[p] = 0;
    }
  }
}

function stepOnce(ops) {
  if (paused || !grid.length) return { tries: 0, accepts: 0 };
  let accepts = 0;
  const tries = ops | 0;
  if (tries <= 0) return { tries: 0, accepts: 0 };

  const invTemp = temp > 0 ? 1 / temp : Infinity;
  for (let t = 0; t < tries; t++) {
    const p = rng.nextInt(grid.length);
    if (locked[p]) continue;
    const x = p % w;
    const y = (p / w) | 0;

    const cur = grid[p];
    let prop = rng.nextInt(k);
    if (k > 1 && prop === cur) prop = (prop + 1 + rng.nextInt(k - 1)) % k;

    const e0 = energyAt(grid, w, h, x, y, cur);
    const e1 = energyAt(grid, w, h, x, y, prop);
    const d = e1 - e0;

    if (d <= 0) {
      grid[p] = prop;
      accepts++;
      continue;
    }
    if (!isFinite(invTemp)) continue;
    const r = rng.next01();
    if (r < Math.exp(-d * invTemp)) {
      grid[p] = prop;
      accepts++;
    }
  }

  return { tries, accepts };
}

function computeOpsPerTick() {
  // Scale by grid size and speed. Clamp to keep messages reasonable.
  const base = Math.max(1200, Math.min(18000, (grid.length * 0.65) | 0));
  return Math.max(200, Math.floor(base * clamp01(speed / 3) + base * 0.25));
}

function postState(extra = {}) {
  // Transfer buffers to reduce overhead; recreate views after postMessage.
  const gridBuf = grid.buffer;
  const lockBuf = locked.buffer;
  const payload = {
    type: "state",
    w,
    h,
    k,
    temp,
    speed,
    paused,
    grid: gridBuf,
    locked: lockBuf,
    metrics: {
      acceptRate: lastAcceptRate,
      entropy: lastEntropy,
      mismatch: lastMismatch,
    },
    ...extra,
  };
  postMessage(payload, [gridBuf, lockBuf]);
  grid = new Uint8Array(gridBuf);
  locked = new Uint8Array(lockBuf);
}

let lastMetricsAt = 0;
function maybeUpdateMetrics(nowMs) {
  if (nowMs - lastMetricsAt < 350) return;
  lastMetricsAt = nowMs;
  lastEntropy = histogramEntropy(grid, k);
  lastMismatch = mismatchRate(grid, w, h);
}

function tick(nowMs) {
  const ops = computeOpsPerTick();
  const { tries, accepts } = stepOnce(ops);
  if (tries > 0) {
    // Exponential moving average to keep it steady.
    const rate = accepts / tries;
    lastAcceptRate = lastAcceptRate * 0.88 + rate * 0.12;
  }
  maybeUpdateMetrics(nowMs);
  postState();
}

let interval = null;
function startLoop() {
  if (interval) clearInterval(interval);
  interval = setInterval(() => tick(Date.now()), 45);
}

onmessage = (ev) => {
  const msg = ev.data || {};
  switch (msg.type) {
    case "init": {
      k = Math.max(2, (msg.k | 0) || 6);
      temp = typeof msg.temp === "number" ? msg.temp : 0.18;
      speed = typeof msg.speed === "number" ? msg.speed : 1;
      paused = !!msg.paused;
      init(msg.w | 0, msg.h | 0, false);
      lastAcceptRate = 0;
      lastEntropy = 0;
      lastMismatch = 0;
      startLoop();
      postState({ init: true });
      break;
    }
    case "resize": {
      init(msg.w | 0, msg.h | 0, true);
      postState({ resized: true });
      break;
    }
    case "params": {
      if (typeof msg.k === "number") k = Math.max(2, msg.k | 0);
      if (typeof msg.temp === "number") temp = msg.temp;
      if (typeof msg.speed === "number") speed = msg.speed;
      if (typeof msg.paused === "boolean") paused = msg.paused;
      // Clamp temp to [0,1] for predictable behavior
      temp = clamp01(temp);
      speed = Math.max(0.05, Math.min(8, speed));

      // If k changed, wrap cell states
      for (let i = 0; i < grid.length; i++) grid[i] = grid[i] % k;
      postState({ params: true });
      break;
    }
    case "shuffle": {
      shuffleUnlocked();
      postState({ shuffled: true });
      break;
    }
    case "clear": {
      clearLocks();
      shuffleUnlocked();
      postState({ cleared: true });
      break;
    }
    case "paint": {
      const cells = msg.cells;
      if (cells && typeof cells.length === "number") {
        paintCells(cells, msg.value | 0, !!msg.lock);
      }
      // Avoid posting for every tiny paint event; the interval will publish soon.
      break;
    }
    case "poke": {
      // Force immediate state post, useful on demand
      maybeUpdateMetrics(Date.now());
      postState({ poke: true });
      break;
    }
    default:
      break;
  }
};

