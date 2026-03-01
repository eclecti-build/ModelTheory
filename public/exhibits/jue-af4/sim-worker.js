const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const fract = (x) => x - Math.floor(x);
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

let w = 0;
let h = 0;
let N = 0;
let U = null;
let V = null;
let Un = null;
let Vn = null;
let pixels = null;
let rule = null;
let t = 0;
let timer = null;
let reduced = false;

let rnd = 1;
function rand() {
  rnd ^= rnd << 13;
  rnd ^= rnd >>> 17;
  rnd ^= rnd << 5;
  return ((rnd >>> 0) % 1_000_000) / 1_000_000;
}

self.onmessage = (ev) => {
  const msg = ev.data;
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'init') {
    init(msg);
    return;
  }
  if (msg.type === 'splat') {
    if (!U || !V) return;
    splat(msg.x, msg.y, msg.strength);
    return;
  }
  if (msg.type === 'rule') {
    if (!msg.rule) return;
    rule = msg.rule;
    postInfo();
    return;
  }
  if (msg.type === 'reset') {
    reset();
    return;
  }
};

function init(msg) {
  stop();
  w = Math.max(8, msg.w | 0);
  h = Math.max(8, msg.h | 0);
  N = w * h;
  reduced = !!msg.prefersReducedMotion;
  rule = msg.rule;
  rnd = (msg.seed >>> 0) || 1;

  U = new Float32Array(N);
  V = new Float32Array(N);
  Un = new Float32Array(N);
  Vn = new Float32Array(N);
  pixels = new Uint8ClampedArray(N * 4);

  reset();
  postInfo();

  const fps = reduced ? 20 : 30;
  timer = setInterval(() => {
    for (let i = 0; i < (reduced ? 1 : 2); i++) stepSim();
    render();
  }, Math.floor(1000 / fps));
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

function postInfo() {
  const name = rule?.name ? String(rule.name) : 'field';
  self.postMessage({ type: 'info', name });
}

function reset() {
  if (!U || !V) return;
  U.fill(1);
  V.fill(0);

  const cx = (w / 2) | 0;
  const cy = (h / 2) | 0;
  for (let dy = -10; dy <= 10; dy++) {
    for (let dx = -10; dx <= 10; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
      const i = x + y * w;
      V[i] = 1;
      U[i] = 0;
    }
  }

  // A few random sparks so the early phase is not too centered.
  for (let s = 0; s < 8; s++) {
    splat(rand(), rand(), 0.8);
  }
}

function stepSim() {
  if (!rule) return;
  const du = +rule.du;
  const dv = +rule.dv;
  const f = +rule.f;
  const k = +rule.k;

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = x + y * w;
      const u = U[i];
      const v = V[i];

      const lapU =
        U[i - 1] +
        U[i + 1] +
        U[i - w] +
        U[i + w] -
        4 * u +
        0.05 * (U[i - w - 1] + U[i - w + 1] + U[i + w - 1] + U[i + w + 1] - 4 * u);
      const lapV =
        V[i - 1] +
        V[i + 1] +
        V[i - w] +
        V[i + w] -
        4 * v +
        0.05 * (V[i - w - 1] + V[i - w + 1] + V[i + w - 1] + V[i + w + 1] - 4 * v);

      const uvv = u * v * v;
      let uu = u + (du * lapU - uvv + f * (1 - u));
      let vv = v + (dv * lapV + uvv - (k + f) * v);
      Un[i] = clamp01(uu);
      Vn[i] = clamp01(vv);
    }
  }

  const tmpU = U;
  U = Un;
  Un = tmpU;
  const tmpV = V;
  V = Vn;
  Vn = tmpV;
  t += 1;
}

function splat(nx, ny, strength) {
  if (!U || !V) return;
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(nx * w)));
  const y0 = Math.max(0, Math.min(h - 1, Math.floor(ny * h)));
  const rad = 8;
  const s = Math.max(0.0, Math.min(2.0, +strength || 0));
  for (let y = -rad; y <= rad; y++) {
    for (let x = -rad; x <= rad; x++) {
      const xx = x0 + x;
      const yy = y0 + y;
      if (xx < 1 || yy < 1 || xx >= w - 1 || yy >= h - 1) continue;
      const d2 = x * x + y * y;
      if (d2 > rad * rad) continue;
      const i = xx + yy * w;
      const amt = s * Math.exp(-d2 / (rad * rad));
      V[i] = clamp01(V[i] + 0.65 * amt);
      U[i] = clamp01(U[i] - 0.35 * amt);
    }
  }
}

function render() {
  if (!rule || !pixels) return;
  const shade = +rule.shade;
  const stride = 24;
  let lumaAcc = 0;

  for (let i = 0; i < N; i++) {
    const u = U[i];
    const v = V[i];
    const a = clamp01((v - u + 1) * 0.5);
    const b = clamp01((v + u) * 0.5);
    const hue = fract(shade + 0.25 * a + 0.12 * Math.sin((t * 0.006 + b) * 6.283));
    const sat = 0.72 + 0.20 * a;
    const lig = 0.10 + 0.70 * smoothstep(0.15, 0.90, b);
    const rgb = hslToRgb(hue, sat, lig);
    const p = i * 4;
    pixels[p] = rgb[0];
    pixels[p + 1] = rgb[1];
    pixels[p + 2] = rgb[2];
    pixels[p + 3] = 255;
    if (i % stride === 0) lumaAcc += (rgb[0] + rgb[1] + rgb[2]) / (255 * 3);
  }

  const luma = lumaAcc / Math.ceil(N / stride);
  // Transfer a copy so the main thread can create ImageData safely.
  const out = new Uint8ClampedArray(pixels);
  self.postMessage({ type: 'frame', w, h, pixels: out, luma }, [out.buffer]);
}

function hslToRgb(hh, ss, ll) {
  const a = ss * Math.min(ll, 1 - ll);
  const f = (n) => {
    const k = (n + hh * 12) % 12;
    const col = ll - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * col);
  };
  return [f(0), f(8), f(4)];
}

