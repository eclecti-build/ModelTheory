let W = 0;
let H = 0;
let N = 0;

/** @type {Float32Array} */
let A = new Float32Array(0);
/** @type {Float32Array} */
let B = new Float32Array(0);
/** @type {Float32Array} */
let A2 = new Float32Array(0);
/** @type {Float32Array} */
let B2 = new Float32Array(0);

let paused = false;
let stepsPerFrame = 6;

let pDiffusion = 0.18;
let pReaction = 0.62;
let pEntropy = 0.06;

let seed = 0.123;

function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let rnd = mulberry32(123456);

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

function idx(x, y) {
  x = x < 0 ? x + W : x >= W ? x - W : x;
  y = y < 0 ? y + H : y >= H ? y - H : y;
  return y * W + x;
}

function lap(arr, x, y) {
  const c = arr[idx(x, y)];
  const n = arr[idx(x, y - 1)];
  const s = arr[idx(x, y + 1)];
  const w = arr[idx(x - 1, y)];
  const e = arr[idx(x + 1, y)];
  const nw = arr[idx(x - 1, y - 1)];
  const ne = arr[idx(x + 1, y - 1)];
  const sw = arr[idx(x - 1, y + 1)];
  const se = arr[idx(x + 1, y + 1)];
  return (
    -c +
    0.2 * (n + s + w + e) +
    0.05 * (nw + ne + sw + se)
  );
}

function paramsToFK(r) {
  const t = clamp01(r);
  const f = 0.018 + 0.046 * t;
  const k = 0.038 + 0.036 * (1 - t);
  return { f, k };
}

function initField(w, h, s) {
  W = w | 0;
  H = h | 0;
  N = W * H;
  seed = typeof s === "number" ? s : Math.random();

  A = new Float32Array(N);
  B = new Float32Array(N);
  A2 = new Float32Array(N);
  B2 = new Float32Array(N);

  rnd = mulberry32(((seed * 1e9) | 0) ^ 0xa1b2c3d4);

  for (let i = 0; i < N; i++) {
    A[i] = 1;
    B[i] = 0;
  }

  const spots = 10 + ((rnd() * 10) | 0);
  for (let s = 0; s < spots; s++) {
    const cx = (rnd() * W) | 0;
    const cy = (rnd() * H) | 0;
    const rr = 8 + ((rnd() * 20) | 0);
    const rr2 = rr * rr;
    for (let y = cy - rr; y <= cy + rr; y++) {
      for (let x = cx - rr; x <= cx + rr; x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy > rr2) continue;
        const i = idx(x, y);
        B[i] = 0.75 + 0.25 * rnd();
        A[i] = 0.25 + 0.2 * rnd();
      }
    }
  }
}

function brushAt(x, y, r, mode, strength) {
  if (!N) return;
  const rr2 = r * r;
  const str = Math.max(0.02, Math.min(1, strength || 1));
  for (let yy = y - r; yy <= y + r; yy++) {
    for (let xx = x - r; xx <= x + r; xx++) {
      const dx = xx - x;
      const dy = yy - y;
      const d2 = dx * dx + dy * dy;
      if (d2 > rr2) continue;
      const fall = 1 - d2 / rr2;
      const i = idx(xx, yy);
      if (mode === "erase") {
        const k = 0.14 * str * fall;
        A[i] = A[i] + (1 - A[i]) * k;
        B[i] = B[i] + (0 - B[i]) * k;
      } else {
        const k = 0.22 * str * fall;
        B[i] = clamp01(B[i] + k);
        A[i] = clamp01(A[i] - 0.12 * k);
      }
    }
  }
}

function stepOnce() {
  const Du = 0.9 + 1.4 * pDiffusion;
  const Dv = 0.4 + 1.1 * pDiffusion;
  const { f, k } = paramsToFK(pReaction);
  const dt = 1;
  const noise = 0.02 * pEntropy;

  let tensionAcc = 0;
  let bAcc = 0;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const a = A[i];
      const b = B[i];

      const la = lap(A, x, y);
      const lb = lap(B, x, y);
      const rx = a * b * b;

      let na = a + (Du * la - rx + f * (1 - a)) * dt;
      let nb = b + (Dv * lb + rx - (k + f) * b) * dt;

      if (noise > 0) {
        nb += (rnd() - 0.5) * noise;
      }

      na = clamp01(na);
      nb = clamp01(nb);

      A2[i] = na;
      B2[i] = nb;

      tensionAcc += Math.abs(lb);
      bAcc += nb;
    }
  }

  const t = tensionAcc / (N * 0.35);
  const avg = bAcc / N;

  const tmpA = A;
  A = A2;
  A2 = tmpA;
  const tmpB = B;
  B = B2;
  B2 = tmpB;

  return { tension: clamp01(t), avg: clamp01(avg) };
}

function makeFrame(tension, avg) {
  const field = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const v = B[i];
    let u = (v * 255 * 1.08) | 0;
    if (u < 0) u = 0;
    if (u > 255) u = 255;
    field[i] = u;
  }
  postMessage(
    { type: "frame", w: W, h: H, field, tension, avg },
    [field.buffer]
  );
}

let running = false;

function loop() {
  if (!running) return;
  const start = performance.now();
  let tension = 0;
  let avg = 0;
  if (!paused) {
    const steps = Math.max(1, Math.min(24, stepsPerFrame | 0));
    for (let i = 0; i < steps; i++) {
      const r = stepOnce();
      tension = r.tension;
      avg = r.avg;
    }
  }
  makeFrame(tension, avg);
  const elapsed = performance.now() - start;
  const delay = Math.max(0, 33 - elapsed);
  setTimeout(loop, delay);
}

self.onmessage = (ev) => {
  const msg = ev.data;
  if (!msg || typeof msg !== "object") return;

  if (msg.type === "init") {
    initField(msg.w || 240, msg.h || 240, msg.seed);
    if (!running) {
      running = true;
      postMessage({ type: "ready" });
      loop();
    }
    return;
  }

  if (msg.type === "reset") {
    initField(W || 240, H || 240, msg.seed);
    postMessage({ type: "note", text: "Reset" });
    return;
  }

  if (msg.type === "params") {
    if (typeof msg.diffusion === "number") pDiffusion = clamp01(msg.diffusion);
    if (typeof msg.reaction === "number") pReaction = clamp01(msg.reaction);
    if (typeof msg.entropy === "number") pEntropy = clamp01(msg.entropy);
    if (typeof msg.speed === "number") stepsPerFrame = Math.max(1, Math.min(24, msg.speed | 0));
    paused = !!msg.paused;
    return;
  }

  if (msg.type === "brush") {
    const x = msg.x | 0;
    const y = msg.y | 0;
    const r = Math.max(1, Math.min(96, msg.r | 0));
    const mode = msg.mode === "erase" ? "erase" : "paint";
    const strength = typeof msg.strength === "number" ? msg.strength : 1;
    brushAt(x, y, r, mode, strength);
    return;
  }
};
