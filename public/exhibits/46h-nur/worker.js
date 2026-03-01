let W = 1;
let H = 1;
let DPR = 1;
let reducedMotion = false;

const cfg = {
  count: 1100,
  drag: 0.985,
  speed: 0.9,
  curl: 0.65,
  pointerStrength: 1650,
  repelStrength: 2000,
  seedBoost: 1.65,
};

let points = null; // Float32Array: per point [x,y,px,py,t,seed]
let vel = null; // Float32Array: per point [vx,vy]
let seed = 0;

const pointer = { x: 0, y: 0, down: false, shift: false };

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function hash(n) {
  // small integer hash
  n |= 0;
  n = (n ^ 61) ^ (n >>> 16);
  n = n + (n << 3);
  n = n ^ (n >>> 4);
  n = n * 0x27d4eb2d;
  n = n ^ (n >>> 15);
  return n >>> 0;
}

function rand01(i) {
  return (hash(i + seed * 1315423911) & 0xfffffff) / 0xfffffff;
}

function initPoints() {
  const n = cfg.count;
  points = new Float32Array(n * 6);
  vel = new Float32Array(n * 2);

  for (let i = 0; i < n; i++) {
    const r0 = rand01(i * 2 + 1);
    const r1 = rand01(i * 2 + 2);
    const x = r0 * W;
    const y = r1 * H;
    const off = i * 6;
    points[off + 0] = x;
    points[off + 1] = y;
    points[off + 2] = x;
    points[off + 3] = y;
    points[off + 4] = rand01(i * 7 + 3); // t
    points[off + 5] = 0; // seed flag

    const vo = i * 2;
    const a = rand01(i * 11 + 4) * Math.PI * 2;
    const s = 0.18 + rand01(i * 13 + 5) * 0.55;
    vel[vo + 0] = Math.cos(a) * s;
    vel[vo + 1] = Math.sin(a) * s;
  }
}

function reset() {
  seed++;
  initPoints();
}

function wrap(x, y) {
  if (x < 0) x += W;
  if (x >= W) x -= W;
  if (y < 0) y += H;
  if (y >= H) y -= H;
  return [x, y];
}

function field(x, y, t) {
  // A smooth-ish pseudo field: combine two drifting angle sources.
  const nx = (x / W) * 2 - 1;
  const ny = (y / H) * 2 - 1;
  const a = Math.sin((nx * 1.7 + ny * 1.3) * 2.2 + t * 0.7);
  const b = Math.cos((nx * -1.1 + ny * 1.9) * 1.8 - t * 0.6);
  const ang = (a + b) * Math.PI * cfg.curl;
  return [Math.cos(ang), Math.sin(ang)];
}

function tick(dt) {
  if (!points || !vel) return;
  const n = cfg.count;

  const time = (performance.now() || 0) * 0.001;
  const damp = Math.pow(cfg.drag, dt * 60);

  let energy = 0;
  let seedCount = 0;

  const px = pointer.x;
  const py = pointer.y;
  const pDown = pointer.down;
  const repel = pointer.shift;
  const ps = repel ? cfg.repelStrength : cfg.pointerStrength;
  const sign = repel ? -1 : 1;

  for (let i = 0; i < n; i++) {
    const off = i * 6;
    let x = points[off + 0];
    let y = points[off + 1];
    const tt = points[off + 4];
    const isSeed = points[off + 5] > 0.5;
    if (isSeed) seedCount++;

    points[off + 2] = x;
    points[off + 3] = y;

    const vo = i * 2;
    let vx = vel[vo + 0] * damp;
    let vy = vel[vo + 1] * damp;

    // Base flow
    const f = field(x, y, time + tt * 4);
    const fx = f[0] * cfg.speed;
    const fy = f[1] * cfg.speed;
    vx += fx * dt;
    vy += fy * dt;

    // Pointer influence
    if (pDown) {
      const dx = px - x;
      const dy = py - y;
      const r2 = dx * dx + dy * dy + 30;
      const inv = 1 / Math.sqrt(r2);
      const ux = dx * inv;
      const uy = dy * inv;
      const force = (ps / r2) * dt;
      vx += ux * force * sign;
      vy += uy * force * sign;
    }

    // Seeds behave slightly more stubborn.
    const boost = isSeed ? cfg.seedBoost : 1;
    x += vx * dt * 60 * boost;
    y += vy * dt * 60 * boost;

    const wrapped = wrap(x, y);
    x = wrapped[0];
    y = wrapped[1];

    vel[vo + 0] = vx;
    vel[vo + 1] = vy;
    points[off + 0] = x;
    points[off + 1] = y;

    energy += Math.min(1.8, Math.hypot(vx, vy));
  }

  energy = clamp(energy / (n * 0.95), 0, 1);

  // Send a copy that can transfer cheaply.
  const out = new Float32Array(points.length);
  out.set(points);
  postMessage(
    {
      type: "frame",
      points: out.buffer,
      meta: { energy, seedCount, n },
    },
    [out.buffer],
  );
}

function addSeed(x, y) {
  if (!points) return;
  // Find nearest point and mark as seed.
  const n = cfg.count;
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < n; i++) {
    const off = i * 6;
    const dx = points[off + 0] - x;
    const dy = points[off + 1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const off = best * 6;
  points[off + 0] = x;
  points[off + 1] = y;
  points[off + 2] = x;
  points[off + 3] = y;
  points[off + 4] = 1;
  points[off + 5] = 1;
  const vo = best * 2;
  vel[vo + 0] *= 0.2;
  vel[vo + 1] *= 0.2;
}

self.onmessage = (ev) => {
  const msg = ev.data;
  if (!msg || !msg.type) return;

  if (msg.type === "init") {
    W = Math.max(1, msg.w | 0);
    H = Math.max(1, msg.h | 0);
    DPR = msg.dpr || 1;
    reducedMotion = !!msg.reducedMotion;
    cfg.count = reducedMotion ? 650 : 1100;
    reset();
  } else if (msg.type === "resize") {
    W = Math.max(1, msg.w | 0);
    H = Math.max(1, msg.h | 0);
    DPR = msg.dpr || DPR;
    // Keep existing points, just wrap into new bounds.
    if (points) {
      for (let i = 0; i < cfg.count; i++) {
        const off = i * 6;
        const wrapped = wrap(points[off + 0], points[off + 1]);
        points[off + 0] = wrapped[0];
        points[off + 1] = wrapped[1];
        points[off + 2] = wrapped[0];
        points[off + 3] = wrapped[1];
      }
    }
  } else if (msg.type === "pointer") {
    pointer.x = msg.x || 0;
    pointer.y = msg.y || 0;
    pointer.down = !!msg.down;
    pointer.shift = !!msg.shift;
    if (msg.justClicked) addSeed(pointer.x, pointer.y);
  } else if (msg.type === "reset") {
    reset();
  } else if (msg.type === "tick") {
    const dt = clamp(Number(msg.dt) || 0.016, 0.001, 0.05);
    tick(dt);
  }
};
