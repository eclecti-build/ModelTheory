/* eslint-disable no-restricted-globals */

let w = 240;
let h = 240;

let u = null;
let v = null;
let u2 = null;
let v2 = null;

let Du = 0.16;
let Dv = 0.08;
let F = 0.035;
let K = 0.062;
let dt = 1.0;

let running = false;
let stepsPerFrame = 10;
let frameEveryMs = 33;
let timer = null;

let inject = { x: 0.5, y: 0.5, strength: 0.0, radius: 0.03 };

function idx(x, y) {
  return x + y * w;
}

function clamp01(x) {
  if (x < 0) return 0;
  if (x > 1) return 1;
  return x;
}

function wrapX(x) {
  if (x < 0) return x + w;
  if (x >= w) return x - w;
  return x;
}

function wrapY(y) {
  if (y < 0) return y + h;
  if (y >= h) return y - h;
  return y;
}

function reset(seed = 0.0) {
  u = new Float32Array(w * h);
  v = new Float32Array(w * h);
  u2 = new Float32Array(w * h);
  v2 = new Float32Array(w * h);

  for (let i = 0; i < w * h; i++) {
    u[i] = 1.0;
    v[i] = 0.0;
  }

  const cx = (w * 0.5) | 0;
  const cy = (h * 0.5) | 0;
  const r = Math.max(6, Math.floor(Math.min(w, h) * 0.06));
  for (let yy = -r; yy <= r; yy++) {
    for (let xx = -r; xx <= r; xx++) {
      const x = wrapX(cx + xx);
      const y = wrapY(cy + yy);
      const d2 = xx * xx + yy * yy;
      if (d2 > r * r) continue;
      const t = 1 - d2 / (r * r);
      const j = idx(x, y);
      v[j] = 0.75 * t;
      u[j] = 0.25 + 0.75 * (1 - t);
    }
  }

  if (seed > 0) {
    const n = Math.floor(seed * 64);
    for (let k = 0; k < n; k++) {
      const x = (Math.random() * w) | 0;
      const y = (Math.random() * h) | 0;
      const j = idx(x, y);
      v[j] = 0.9;
      u[j] = 0.1;
    }
  }
}

function lap(arr, x, y) {
  const xm = wrapX(x - 1);
  const xp = wrapX(x + 1);
  const ym = wrapY(y - 1);
  const yp = wrapY(y + 1);

  const c = arr[idx(x, y)] * -1.0;
  const n = arr[idx(x, ym)] * 0.2;
  const s = arr[idx(x, yp)] * 0.2;
  const e = arr[idx(xp, y)] * 0.2;
  const wv = arr[idx(xm, y)] * 0.2;
  const ne = arr[idx(xp, ym)] * 0.05;
  const nw = arr[idx(xm, ym)] * 0.05;
  const se = arr[idx(xp, yp)] * 0.05;
  const sw = arr[idx(xm, yp)] * 0.05;

  return c + n + s + e + wv + ne + nw + se + sw;
}

function step() {
  const ix = Math.floor(inject.x * w);
  const iy = Math.floor(inject.y * h);
  const rad = Math.max(1, Math.floor(inject.radius * Math.min(w, h)));
  const rad2 = rad * rad;
  const inj = inject.strength;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = idx(x, y);
      const U = u[i];
      const V = v[i];

      let uIn = U;
      let vIn = V;

      if (inj > 0) {
        const dx = x - ix;
        const dy = y - iy;
        const d2 = dx * dx + dy * dy;
        if (d2 <= rad2) {
          const t = 1 - d2 / rad2;
          const s = inj * t;
          vIn = clamp01(vIn + 0.6 * s);
          uIn = clamp01(uIn - 0.45 * s);
        }
      }

      const uvv = uIn * vIn * vIn;
      const Lu = lap(u, x, y);
      const Lv = lap(v, x, y);

      let Un = uIn + (Du * Lu - uvv + F * (1 - uIn)) * dt;
      let Vn = vIn + (Dv * Lv + uvv - (F + K) * vIn) * dt;

      u2[i] = clamp01(Un);
      v2[i] = clamp01(Vn);
    }
  }

  const tmpU = u;
  const tmpV = v;
  u = u2;
  v = v2;
  u2 = tmpU;
  v2 = tmpV;
}

function renderPixels() {
  const px = new Uint8ClampedArray(w * h * 4);
  let meanV = 0;
  let meanU = 0;

  for (let i = 0; i < w * h; i++) {
    meanV += v[i];
    meanU += u[i];
  }
  meanV /= w * h;
  meanU /= w * h;

  let varV = 0;
  for (let i = 0; i < w * h; i++) {
    const d = v[i] - meanV;
    varV += d * d;
  }
  varV /= w * h;

  const bias = 0.18 + 0.65 * Math.sqrt(clamp01(varV * 12));
  const lift = 0.10 + 0.35 * clamp01(meanV * 1.8);

  for (let i = 0; i < w * h; i++) {
    const V = v[i];
    const U = u[i];
    const a = clamp01((V - 0.1) * 1.35 + bias);
    const b = clamp01((U - 0.2) * 0.9 + lift);

    const r = Math.floor(255 * clamp01(0.10 + 0.75 * a));
    const g = Math.floor(255 * clamp01(0.08 + 0.55 * b));
    const bl = Math.floor(255 * clamp01(0.18 + 0.9 * (1 - a) * 0.35 + a * 0.45));

    const o = i * 4;
    px[o] = r;
    px[o + 1] = g;
    px[o + 2] = bl;
    px[o + 3] = 255;
  }

  return { px, meanV, varV };
}

function tick() {
  if (!running) return;

  for (let i = 0; i < stepsPerFrame; i++) step();
  const { px, meanV, varV } = renderPixels();

  postMessage(
    {
      type: "frame",
      w,
      h,
      px,
      stats: { meanV, varV, F, K, Du, Dv },
    },
    [px.buffer],
  );
}

function start() {
  if (running) return;
  running = true;
  if (timer) clearInterval(timer);
  timer = setInterval(tick, frameEveryMs);
}

function stop() {
  running = false;
  if (timer) clearInterval(timer);
  timer = null;
}

onmessage = (ev) => {
  const msg = ev.data || {};

  if (msg.type === "init") {
    w = Math.max(64, Math.min(512, (msg.w | 0) || w));
    h = Math.max(64, Math.min(512, (msg.h | 0) || h));
    stepsPerFrame = Math.max(1, Math.min(30, (msg.stepsPerFrame | 0) || stepsPerFrame));
    frameEveryMs = Math.max(16, Math.min(100, (msg.frameEveryMs | 0) || frameEveryMs));

    if (msg.params) {
      Du = typeof msg.params.Du === "number" ? msg.params.Du : Du;
      Dv = typeof msg.params.Dv === "number" ? msg.params.Dv : Dv;
      F = typeof msg.params.F === "number" ? msg.params.F : F;
      K = typeof msg.params.K === "number" ? msg.params.K : K;
      dt = typeof msg.params.dt === "number" ? msg.params.dt : dt;
    }

    reset(typeof msg.seed === "number" ? msg.seed : 0.0);
    start();
    return;
  }

  if (msg.type === "reset") {
    reset(typeof msg.seed === "number" ? msg.seed : 0.0);
    return;
  }

  if (msg.type === "inject") {
    if (typeof msg.x === "number") inject.x = clamp01(msg.x);
    if (typeof msg.y === "number") inject.y = clamp01(msg.y);
    if (typeof msg.strength === "number") inject.strength = Math.max(0, Math.min(1, msg.strength));
    if (typeof msg.radius === "number") inject.radius = Math.max(0.005, Math.min(0.12, msg.radius));
    return;
  }

  if (msg.type === "mood") {
    const t = clamp01(typeof msg.t === "number" ? msg.t : 0.0);

    F = 0.028 + 0.022 * t;
    K = 0.048 + 0.028 * (1 - t);
    Du = 0.14 + 0.06 * (1 - t);
    Dv = 0.06 + 0.06 * t;

    dt = 0.9 + 0.7 * t;
    stepsPerFrame = 8 + Math.floor(10 * t);
    return;
  }

  if (msg.type === "pause") {
    stop();
    return;
  }

  if (msg.type === "resume") {
    start();
    return;
  }
};
