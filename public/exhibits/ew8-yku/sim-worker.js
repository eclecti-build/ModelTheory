/* eslint-disable no-restricted-globals */
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

let W = 0;
let H = 0;
let size = 0;

let U = null;
let V = null;
let U2 = null;
let V2 = null;

let params = {
  feed: 0.036,
  kill: 0.062,
  diff: 1.0,
  brush: 18,
  rate: 6,
};

let lastActivity = 0;

function idx(x, y) {
  return y * W + x;
}

function alloc(w, h) {
  W = w | 0;
  H = h | 0;
  size = W * H;
  U = new Float32Array(size);
  V = new Float32Array(size);
  U2 = new Float32Array(size);
  V2 = new Float32Array(size);
  reset();
}

function reset() {
  if (!U) return;
  U.fill(1);
  V.fill(0);

  // A few starter drops.
  const n = 5;
  for (let i = 0; i < n; i++) {
    const x = ((W * (0.2 + 0.6 * (i / (n - 1)))) | 0) % W;
    const y = (H * (0.35 + 0.12 * Math.sin(i * 2.3))) | 0;
    seedAt(x, y, Math.max(8, (Math.min(W, H) * 0.04) | 0));
  }
}

function seedAt(cx, cy, r) {
  const rr = r * r;
  const x0 = Math.max(0, cx - r);
  const x1 = Math.min(W - 1, cx + r);
  const y0 = Math.max(0, cy - r);
  const y1 = Math.min(H - 1, cy + r);
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy > rr) continue;
      const p = idx(x, y);
      V[p] = 1.0;
      U[p] = 0.0;
    }
  }
}

function lap(a, x, y) {
  const xm = x > 0 ? x - 1 : W - 1;
  const xp = x < W - 1 ? x + 1 : 0;
  const ym = y > 0 ? y - 1 : H - 1;
  const yp = y < H - 1 ? y + 1 : 0;

  // 3x3 kernel:
  // center -1
  // cardinals 0.2
  // diagonals 0.05
  return (
    a[idx(x, y)] * -1.0 +
    (a[idx(xm, y)] + a[idx(xp, y)] + a[idx(x, ym)] + a[idx(x, yp)]) * 0.2 +
    (a[idx(xm, ym)] + a[idx(xp, ym)] + a[idx(xm, yp)] + a[idx(xp, yp)]) * 0.05
  );
}

function step(dt) {
  const F = params.feed;
  const K = params.kill;
  const s = params.diff;
  const du = 1.0 * s;
  const dv = 0.5 * s;

  let activity = 0;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = idx(x, y);
      const u = U[p];
      const v = V[p];
      const uvv = u * v * v;

      const duv = du * lap(U, x, y) - uvv + F * (1 - u);
      const dvv = dv * lap(V, x, y) + uvv - (K + F) * v;

      const un = u + duv * dt;
      const vn = v + dvv * dt;

      U2[p] = un < 0 ? 0 : un > 1 ? 1 : un;
      V2[p] = vn < 0 ? 0 : vn > 1 ? 1 : vn;

      activity += v;
    }
  }

  // Swap
  const tU = U;
  U = U2;
  U2 = tU;
  const tV = V;
  V = V2;
  V2 = tV;

  lastActivity = activity / size;
}

function renderRGBA() {
  const buf = new ArrayBuffer(size * 4);
  const out = new Uint8ClampedArray(buf);
  let o = 0;

  // Color map: a cool base with a warm highlight.
  for (let i = 0; i < size; i++) {
    const v = clamp01(V[i]);
    const u = clamp01(U[i]);

    // Structure signal.
    const s = clamp01((v - 0.12) * 3.2);
    const glow = clamp01((v - 0.35) * 2.4);
    const dark = clamp01(0.20 + 0.80 * (1 - u));

    const r = clamp01(0.06 + 0.20 * dark + 0.55 * glow + 0.10 * s);
    const g = clamp01(0.08 + 0.25 * dark + 0.40 * s);
    const b = clamp01(0.14 + 0.40 * dark + 0.55 * s + 0.25 * glow);

    out[o++] = (r * 255) | 0;
    out[o++] = (g * 255) | 0;
    out[o++] = (b * 255) | 0;
    out[o++] = 255;
  }

  return { buf, activity: lastActivity };
}

function runFrame() {
  const steps = params.rate | 0;
  for (let i = 0; i < steps; i++) step(1.0);
  const { buf, activity } = renderRGBA();
  postMessage(
    {
      type: "frame",
      w: W,
      h: H,
      activity,
      buf,
    },
    [buf],
  );
}

onmessage = (ev) => {
  const msg = ev.data;
  if (!msg || typeof msg !== "object") return;

  if (msg.type === "init") {
    alloc(msg.w, msg.h);
    if (msg.params) params = { ...params, ...msg.params };
    postMessage({ type: "ready", w: W, h: H });
    return;
  }

  if (msg.type === "params") {
    params = { ...params, ...msg.params };
    return;
  }

  if (msg.type === "reset") {
    reset();
    return;
  }

  if (msg.type === "seed") {
    const x = Math.max(0, Math.min(W - 1, msg.x | 0));
    const y = Math.max(0, Math.min(H - 1, msg.y | 0));
    seedAt(x, y, Math.max(1, msg.r | 0));
    return;
  }

  if (msg.type === "tick") {
    runFrame();
  }
};
