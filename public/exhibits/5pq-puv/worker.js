/* eslint-disable no-restricted-globals */

const TAU = Math.PI * 2;

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function hashStrToU32(str) {
  // FNV-1a 32-bit
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function xorshift32(seed) {
  let x = seed >>> 0;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

function makePalette(seedU32) {
  // Return 3 anchored hues in [0,1)
  const r = xorshift32(seedU32 ^ 0x9e3779b9);
  const h0 = r();
  const h1 = (h0 + 0.18 + 0.12 * r()) % 1;
  const h2 = (h0 + 0.55 + 0.14 * r()) % 1;
  return [h0, h1, h2];
}

function hsvToRgb(h, s, v) {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  const m = i % 6;
  let r, g, b;
  if (m === 0) [r, g, b] = [v, t, p];
  else if (m === 1) [r, g, b] = [q, v, p];
  else if (m === 2) [r, g, b] = [p, v, t];
  else if (m === 3) [r, g, b] = [p, q, v];
  else if (m === 4) [r, g, b] = [t, p, v];
  else [r, g, b] = [v, p, q];
  return [r, g, b];
}

let state = null;

function init({ n, seed, w, h }) {
  const seedU32 = seed >>> 0;
  const rand = xorshift32(seedU32 ^ 0xa5a5a5a5);
  const pos = new Float32Array(n * 2);
  const vel = new Float32Array(n * 2);
  const col = new Float32Array(n * 3);

  const pal = makePalette(seedU32);
  for (let i = 0; i < n; i++) {
    const x = (rand() * 2 - 1) * w;
    const y = (rand() * 2 - 1) * h;
    pos[i * 2] = x;
    pos[i * 2 + 1] = y;
    vel[i * 2] = (rand() * 2 - 1) * 0.05;
    vel[i * 2 + 1] = (rand() * 2 - 1) * 0.05;

    const band = rand();
    const hue = band < 0.4 ? pal[0] : band < 0.75 ? pal[1] : pal[2];
    const [r, g, b] = hsvToRgb((hue + 0.04 * (rand() - 0.5) + 1) % 1, 0.58, 1.0);
    col[i * 3] = r;
    col[i * 3 + 1] = g;
    col[i * 3 + 2] = b;
  }

  state = {
    n,
    w,
    h,
    seedU32,
    rand,
    pos,
    vel,
    col,
    t: 0,
    density: 0.55,
    heat: 0.45,
    memory: 0.65,
    pointerX: 0,
    pointerY: 0,
    pointerDown: false,
    radius: 0.35,
    paused: false,
    nameHash: seedU32,
    nameScalar: 0.5,
  };
}

function resize({ w, h }) {
  if (!state) return;
  state.w = w;
  state.h = h;
}

function setParams(p) {
  if (!state) return;
  if (typeof p.density === "number") state.density = clamp01(p.density);
  if (typeof p.heat === "number") state.heat = clamp01(p.heat);
  if (typeof p.memory === "number") state.memory = clamp01(p.memory);
  if (typeof p.radius === "number") state.radius = Math.max(0.05, Math.min(1.2, p.radius));
  if (typeof p.paused === "boolean") state.paused = p.paused;
  if (typeof p.pointerX === "number") state.pointerX = p.pointerX;
  if (typeof p.pointerY === "number") state.pointerY = p.pointerY;
  if (typeof p.pointerDown === "boolean") state.pointerDown = p.pointerDown;
  if (typeof p.name === "string") {
    const h = hashStrToU32(p.name.trim());
    state.nameHash = h;
    state.nameScalar = ((h & 0xffff) / 0xffff) * 0.9 + 0.05;
  }
}

function fieldAt(x, y) {
  // A small, stable vector field, shaped by the name hash.
  const s = state.nameScalar;
  const k1 = 0.85 + 1.25 * s;
  const k2 = 1.35 + 1.1 * (1 - s);
  const k3 = 0.6 + 0.9 * (s * s);

  const a = Math.sin((x * k1 + state.t * 0.65) * 0.42) + Math.cos((y * k2 - state.t * 0.5) * 0.39);
  const b = Math.sin((y * k2 + state.t * 0.55) * 0.44) - Math.cos((x * k3 + state.t * 0.72) * 0.41);

  // Curl-ish mix
  let fx = a * 0.8 + b * 0.35;
  let fy = b * 0.8 - a * 0.35;

  // Gentle bias from hash bits
  const hb = state.nameHash;
  const bx = ((hb & 255) / 127.5 - 1) * 0.25;
  const by = (((hb >>> 8) & 255) / 127.5 - 1) * 0.25;
  fx += bx;
  fy += by;

  return [fx, fy];
}

function step(dt) {
  if (!state) return null;

  const n = state.n;
  const pos = state.pos;
  const vel = state.vel;
  const col = state.col;

  const w = state.w;
  const h = state.h;

  state.t += dt;
  const paused = state.paused;

  const heat = state.heat;
  const memory = state.memory;

  const baseDrag = 0.11 + 0.22 * (1 - memory);
  const accel = 0.75 + 1.45 * heat;
  const jitter = 0.02 + 0.12 * heat;
  const wander = 0.12 + 0.45 * (1 - memory);

  const dens = state.density;
  const pullToCenter = 0.02 + 0.18 * dens;

  const px = state.pointerX;
  const py = state.pointerY;
  const pr = Math.max(0.0001, state.radius);
  const pointerPower = state.pointerDown ? (0.65 + 2.5 * heat) : 0.0;

  let motion = 0;

  for (let i = 0; i < n; i++) {
    const ix = i * 2;
    const iy = ix + 1;
    let x = pos[ix];
    let y = pos[iy];
    let vx = vel[ix];
    let vy = vel[iy];

    // Pointer perturbation
    if (pointerPower > 0) {
      const dx = x - px;
      const dy = y - py;
      const d2 = dx * dx + dy * dy;
      const rr = (Math.min(w, h) * pr) ** 2;
      if (d2 < rr) {
        const d = Math.sqrt(d2) + 1e-6;
        const t = 1 - d / (Math.sqrt(rr) + 1e-6);
        const swirl = (state.nameHash & 1) === 0 ? 1 : -1;
        const sx = (-dy / d) * swirl;
        const sy = (dx / d) * swirl;
        vx += (sx * 0.9 + dx / d * 0.2) * pointerPower * t * 0.035;
        vy += (sy * 0.9 + dy / d * 0.2) * pointerPower * t * 0.035;
      }
    }

    // Field force
    const [fx, fy] = fieldAt(x / Math.max(1, w) * 7.2, y / Math.max(1, h) * 7.2);
    vx += fx * accel * 0.02;
    vy += fy * accel * 0.02;

    // Soft anchor to center keeps it framed
    vx += (-x) * pullToCenter * 0.0006;
    vy += (-y) * pullToCenter * 0.0006;

    // Noise
    const r = state.rand;
    vx += (r() * 2 - 1) * jitter * 0.02;
    vy += (r() * 2 - 1) * jitter * 0.02;

    // Drag and wander
    vx *= 1 - baseDrag;
    vy *= 1 - baseDrag;
    vx += Math.sin(state.t * 0.6 + i * 0.013) * wander * 0.0009;
    vy += Math.cos(state.t * 0.65 + i * 0.011) * wander * 0.0009;

    if (!paused) {
      x += vx;
      y += vy;
    }

    // Wrap bounds with soft fold
    const bw = w * 1.05;
    const bh = h * 1.05;
    if (x < -bw) x = bw;
    else if (x > bw) x = -bw;
    if (y < -bh) y = bh;
    else if (y > bh) y = -bh;

    pos[ix] = x;
    pos[iy] = y;
    vel[ix] = vx;
    vel[iy] = vy;

    motion += vx * vx + vy * vy;
  }

  motion = Math.sqrt(motion / n);
  const out = {
    posBuffer: pos.buffer,
    colBuffer: col.buffer,
    motion,
    t: state.t,
    density: state.density,
    heat: state.heat,
    memory: state.memory,
    radius: state.radius,
  };

  // Transfer buffers by cloning typed arrays for safety with postMessage reuse.
  const posCopy = new Float32Array(pos);
  const colCopy = new Float32Array(col);
  out.posBuffer = posCopy.buffer;
  out.colBuffer = colCopy.buffer;
  return { out, transfer: [out.posBuffer, out.colBuffer] };
}

self.onmessage = (e) => {
  const msg = e.data || {};
  if (msg.type === "init") {
    init(msg);
    self.postMessage({ type: "inited" });
    return;
  }
  if (!state) return;
  if (msg.type === "resize") {
    resize(msg);
    return;
  }
  if (msg.type === "params") {
    setParams(msg);
    return;
  }
  if (msg.type === "step") {
    if (typeof msg.dt === "number") {
      const res = step(msg.dt);
      if (res) self.postMessage({ type: "frame", ...res.out }, res.transfer);
    }
    return;
  }
  if (msg.type === "reset") {
    init({
      n: state.n,
      seed: state.seedU32 ^ 0x6c8e9cf5,
      w: state.w,
      h: state.h,
    });
    self.postMessage({ type: "inited" });
  }
};

