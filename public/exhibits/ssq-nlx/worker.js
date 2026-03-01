const moods = {
  quiet: { du: 1.0, dv: 0.5, f: 0.030, k: 0.062 },
  tide: { du: 1.0, dv: 0.5, f: 0.022, k: 0.050 },
  spark: { du: 1.0, dv: 0.5, f: 0.036, k: 0.058 },
  veil: { du: 1.0, dv: 0.5, f: 0.014, k: 0.044 },
};

const palettes = {
  ink: [
    [0.0, 7, 7, 10],
    [0.18, 20, 28, 42],
    [0.52, 92, 132, 175],
    [0.78, 210, 225, 240],
    [1.0, 255, 248, 240],
  ],
  ember: [
    [0.0, 8, 6, 10],
    [0.2, 34, 12, 18],
    [0.5, 170, 44, 26],
    [0.78, 250, 186, 92],
    [1.0, 255, 245, 225],
  ],
  mint: [
    [0.0, 6, 10, 10],
    [0.22, 10, 38, 30],
    [0.52, 34, 160, 126],
    [0.78, 170, 245, 228],
    [1.0, 242, 255, 252],
  ],
  violet: [
    [0.0, 8, 7, 12],
    [0.22, 30, 18, 50],
    [0.52, 128, 70, 200],
    [0.78, 232, 210, 255],
    [1.0, 255, 247, 252],
  ],
  sun: [
    [0.0, 8, 9, 12],
    [0.22, 24, 46, 96],
    [0.52, 48, 188, 240],
    [0.78, 252, 232, 120],
    [1.0, 255, 248, 232],
  ],
};

let W = 0;
let H = 0;
let u = null;
let v = null;
let u2 = null;
let v2 = null;

let mood = moods.tide;
let palette = palettes.ink;
let flow = 1.2;
let paused = false;

let loopArmed = false;
let lastTick = 0;

function idx(x, y) {
  return y * W + x;
}

function wrapX(x) {
  if (x < 0) return x + W;
  if (x >= W) return x - W;
  return x;
}
function wrapY(y) {
  if (y < 0) return y + H;
  if (y >= H) return y - H;
  return y;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function samplePalette(t) {
  const x = Math.max(0, Math.min(1, t));
  for (let i = 0; i < palette.length - 1; i++) {
    const a = palette[i];
    const b = palette[i + 1];
    if (x >= a[0] && x <= b[0]) {
      const u = (x - a[0]) / Math.max(1e-9, b[0] - a[0]);
      return [
        lerp(a[1], b[1], u),
        lerp(a[2], b[2], u),
        lerp(a[3], b[3], u),
      ];
    }
  }
  const z = palette[palette.length - 1];
  return [z[1], z[2], z[3]];
}

function seed() {
  if (!u || !v) return;
  u.fill(1);
  v.fill(0);

  const count = Math.max(16, Math.round((W * H) / 2200));
  for (let i = 0; i < count; i++) {
    const x0 = Math.floor(Math.random() * W);
    const y0 = Math.floor(Math.random() * H);
    const r = 3 + Math.floor(Math.random() * 10);
    paint(x0, y0, r, 1.2 + Math.random() * 1.4);
  }
}

function paint(x0, y0, r, strength) {
  if (!u || !v) return;
  const rr = r * r;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 > rr) continue;
      const x = wrapX(x0 + dx);
      const y = wrapY(y0 + dy);
      const i = idx(x, y);
      const falloff = 1 - d2 / rr;
      const s = strength * falloff;
      v[i] = Math.min(1.0, v[i] + 0.36 * s);
      u[i] = Math.max(0.0, u[i] - 0.24 * s);
    }
  }
}

function resize(w, h) {
  W = Math.max(1, w | 0);
  H = Math.max(1, h | 0);
  const n = W * H;
  u = new Float32Array(n);
  v = new Float32Array(n);
  u2 = new Float32Array(n);
  v2 = new Float32Array(n);
  seed();
}

function step(dt) {
  const du = mood.du;
  const dv = mood.dv;
  const f = mood.f;
  const k = mood.k;

  for (let y = 0; y < H; y++) {
    const ym1 = wrapY(y - 1);
    const yp1 = wrapY(y + 1);
    for (let x = 0; x < W; x++) {
      const xm1 = wrapX(x - 1);
      const xp1 = wrapX(x + 1);

      const i = idx(x, y);
      const cU = u[i];
      const cV = v[i];

      const iL = idx(xm1, y);
      const iR = idx(xp1, y);
      const iU = idx(x, ym1);
      const iD = idx(x, yp1);
      const iUL = idx(xm1, ym1);
      const iUR = idx(xp1, ym1);
      const iDL = idx(xm1, yp1);
      const iDR = idx(xp1, yp1);

      const lapU =
        u[iL] * 0.2 +
        u[iR] * 0.2 +
        u[iU] * 0.2 +
        u[iD] * 0.2 +
        (u[iUL] + u[iUR] + u[iDL] + u[iDR]) * 0.05 -
        cU;

      const lapV =
        v[iL] * 0.2 +
        v[iR] * 0.2 +
        v[iU] * 0.2 +
        v[iD] * 0.2 +
        (v[iUL] + v[iUR] + v[iDL] + v[iDR]) * 0.05 -
        cV;

      const uvv = cU * cV * cV;
      const dU = du * lapU - uvv + f * (1 - cU);
      const dV = dv * lapV + uvv - (f + k) * cV;

      u2[i] = cU + dU * dt;
      v2[i] = cV + dV * dt;
    }
  }

  const tmpU = u;
  const tmpV = v;
  u = u2;
  v = v2;
  u2 = tmpU;
  v2 = tmpV;
}

function render() {
  if (!u || !v) return null;
  const pix = new Uint8ClampedArray(W * H * 4);

  let mean = 0;
  for (let y = 0; y < H; y++) {
    const ym1 = wrapY(y - 1);
    const yp1 = wrapY(y + 1);
    for (let x = 0; x < W; x++) {
      const xm1 = wrapX(x - 1);
      const xp1 = wrapX(x + 1);

      const i = idx(x, y);
      const vv = v[i];
      mean += vv;

      const gx = v[idx(xp1, y)] - v[idx(xm1, y)];
      const gy = v[idx(x, yp1)] - v[idx(x, ym1)];
      const shade = Math.max(0.55, Math.min(1.25, 0.95 + gx * -1.2 + gy * 1.4));

      const t = Math.max(0, Math.min(1, (vv - 0.02) * 3.0));
      const c = samplePalette(t);

      const o = i * 4;
      pix[o + 0] = Math.max(0, Math.min(255, c[0] * shade));
      pix[o + 1] = Math.max(0, Math.min(255, c[1] * shade));
      pix[o + 2] = Math.max(0, Math.min(255, c[2] * shade));
      pix[o + 3] = 255;
    }
  }
  mean /= W * H;

  return { pix, meanV: mean };
}

function tick(now) {
  if (!loopArmed) return;
  const t0 = now || performance.now();
  if (!lastTick) lastTick = t0;

  if (!paused && u && v) {
    const speed = Math.max(0.25, Math.min(3.0, flow));
    const steps = Math.max(1, Math.round(5 * speed));
    const dt = 1 / steps;
    for (let i = 0; i < steps; i++) step(dt);
  }

  const frame = render();
  if (frame) {
    postMessage(
      { type: "frame", w: W, h: H, buffer: frame.pix.buffer, meanV: frame.meanV },
      [frame.pix.buffer],
    );
  }

  const t1 = performance.now();
  const spent = t1 - t0;
  const target = 33;
  const wait = Math.max(2, target - spent);
  setTimeout(() => tick(performance.now()), wait);
}

function armLoop() {
  if (loopArmed) return;
  loopArmed = true;
  setTimeout(() => tick(performance.now()), 0);
}

addEventListener("message", (e) => {
  const msg = e.data;
  if (!msg || typeof msg !== "object") return;

  if (msg.type === "resize") {
    resize(msg.w, msg.h);
    armLoop();
    return;
  }

  if (msg.type === "reset") {
    seed();
    return;
  }

  if (msg.type === "paint") {
    paint(msg.x | 0, msg.y | 0, msg.r | 0, Number(msg.strength || 1));
    return;
  }

  if (msg.type === "mood") {
    mood = moods[msg.value] || mood;
    return;
  }

  if (msg.type === "palette") {
    palette = palettes[msg.value] || palette;
    return;
  }

  if (msg.type === "flow") {
    flow = Number(msg.value || 1.2);
    return;
  }

  if (msg.type === "paused") {
    paused = !!msg.value;
    return;
  }
});
