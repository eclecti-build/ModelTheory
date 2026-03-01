function mulberry32(seed) {
  let t = seed >>> 0;
  return function rand() {
    t += 0x6D2B79F5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const palettes = {
  deep: (u, v, t) => {
    const x = Math.max(0, Math.min(1, v));
    const y = Math.max(0, Math.min(1, u));
    const a = 0.16 + 0.84 * x;
    const r = 8 + 26 * y + 90 * x;
    const g = 12 + 30 * y + 140 * x;
    const b = 18 + 40 * y + 180 * (x ** 0.8);
    const glow = 22 * Math.sin(t * 0.25 + x * 6.0);
    return [r + glow, g + glow, b + glow, a];
  },
  paper: (u, v, t) => {
    const x = Math.max(0, Math.min(1, v));
    const ink = x ** 0.9;
    const warm = 14 + 12 * Math.sin(t * 0.18);
    const r = 238 - 210 * ink + warm;
    const g = 236 - 214 * ink + warm * 0.6;
    const b = 228 - 220 * ink;
    const a = 0.14 + 0.86 * ink;
    return [r, g, b, a];
  },
  ice: (u, v, t) => {
    const x = Math.max(0, Math.min(1, v));
    const q = Math.max(0, Math.min(1, (u - v) * 0.8 + 0.4));
    const r = 20 + 40 * q + 60 * x;
    const g = 60 + 90 * q + 120 * x;
    const b = 120 + 120 * q + 120 * x;
    const a = 0.12 + 0.88 * x;
    const s = 10 * Math.sin(t * 0.23 + q * 7);
    return [r + s, g + s, b + s, a];
  },
};

const presets = {
  calm: { F: 0.030, K: 0.062 },
  lace: { F: 0.0367, K: 0.0649 },
  mites: { F: 0.026, K: 0.055 },
  crackle: { F: 0.022, K: 0.051 },
};

let sim = null;

function makeSim({ W, H, seed }) {
  const N = W * H;
  const rand = mulberry32(seed);

  const U = new Float32Array(N);
  const V = new Float32Array(N);
  const Un = new Float32Array(N);
  const Vn = new Float32Array(N);

  const xL = new Uint16Array(W);
  const xR = new Uint16Array(W);
  for (let x = 0; x < W; x++) {
    xL[x] = (x + W - 1) % W;
    xR[x] = (x + 1) % W;
  }
  const yU = new Uint16Array(H);
  const yD = new Uint16Array(H);
  for (let y = 0; y < H; y++) {
    yU[y] = (y + H - 1) % H;
    yD[y] = (y + 1) % H;
  }

  function reset() {
    for (let i = 0; i < N; i++) {
      U[i] = 1;
      V[i] = 0;
    }
    const spots = 10 + Math.floor(rand() * 10);
    for (let s = 0; s < spots; s++) {
      const cx = Math.floor(rand() * W);
      const cy = Math.floor(rand() * H);
      const rr = 6 + Math.floor(rand() * 14);
      paint(cx, cy, rr, 'dye');
    }
  }

  function paint(cx, cy, r, mode, amount = 1.0) {
    const r2 = r * r;
    const xmin = cx - r;
    const xmax = cx + r;
    const ymin = cy - r;
    const ymax = cy + r;

    for (let yy = ymin; yy <= ymax; yy++) {
      const y = (yy + H) % H;
      const dy = yy - cy;
      const yw = y * W;
      for (let xx = xmin; xx <= xmax; xx++) {
        const x = (xx + W) % W;
        const dx = xx - cx;
        if (dx * dx + dy * dy > r2) continue;
        const i = yw + x;
        const fall = 1 - (dx * dx + dy * dy) / r2;
        const k = amount * Math.max(0, Math.min(1, fall));

        if (mode === 'dye') {
          V[i] = Math.min(1, V[i] + 0.85 * k);
          U[i] = Math.max(0, U[i] - 0.25 * k);
        } else if (mode === 'bleach') {
          V[i] = Math.max(0, V[i] - 0.95 * k);
          U[i] = Math.min(1, U[i] + 0.60 * k);
        } else if (mode === 'stir') {
          const j = yw + xR[x];
          const mix = 0.25 * k;
          const u0 = U[i];
          const v0 = V[i];
          U[i] = u0 * (1 - mix) + U[j] * mix;
          V[i] = v0 * (1 - mix) + V[j] * mix;
        }
      }
    }
  }

  const hist = [];
  const histMax = 8;
  let histClock = 0;

  function snapshot() {
    if (hist.length >= histMax) hist.shift();
    hist.push(V.slice(0));
  }

  reset();
  snapshot();

  return {
    W,
    H,
    N,
    U,
    V,
    Un,
    Vn,
    xL,
    xR,
    yU,
    yD,
    reset: () => { reset(); snapshot(); },
    paint,
    hist,
    snapshot,
    tickHistory: (dt) => {
      histClock += dt;
      if (histClock >= 0.9) {
        histClock = 0;
        snapshot();
      }
    },
  };
}

function step(sim, params, dt) {
  const { W, H, U, V, Un, Vn, xL, xR, yU, yD } = sim;
  const Du = 0.16;
  const Dv = 0.08;
  const F = params.F;
  const K = params.K;
  const rDt = dt;

  let energy = 0;
  for (let y = 0; y < H; y++) {
    const yu = yU[y];
    const yd = yD[y];
    const yw = y * W;
    const yuw = yu * W;
    const ydw = yd * W;

    for (let x = 0; x < W; x++) {
      const xl = xL[x];
      const xr = xR[x];
      const i = yw + x;

      const u = U[i];
      const v = V[i];

      const uL = U[yw + xl], uR = U[yw + xr], uU = U[yuw + x], uD = U[ydw + x];
      const vL = V[yw + xl], vR = V[yw + xr], vU = V[yuw + x], vD = V[ydw + x];

      const uUL = U[yuw + xl], uUR = U[yuw + xr], uDL = U[ydw + xl], uDR = U[ydw + xr];
      const vUL = V[yuw + xl], vUR = V[yuw + xr], vDL = V[ydw + xl], vDR = V[ydw + xr];

      const lapU =
        -u +
        0.2 * (uL + uR + uU + uD) +
        0.05 * (uUL + uUR + uDL + uDR);

      const lapV =
        -v +
        0.2 * (vL + vR + vU + vD) +
        0.05 * (vUL + vUR + vDL + vDR);

      const uvv = u * v * v;
      let du = Du * lapU - uvv + F * (1 - u);
      let dv = Dv * lapV + uvv - (F + K) * v;

      const un = u + du * rDt;
      const vn = v + dv * rDt;

      Un[i] = un < 0 ? 0 : (un > 1 ? 1 : un);
      Vn[i] = vn < 0 ? 0 : (vn > 1 ? 1 : vn);
      energy += Math.abs(dv);
    }
  }

  sim.U.set(Un);
  sim.V.set(Vn);
  return energy / sim.N;
}

function render(sim, params, t, energy) {
  const { W, H, U, V, hist } = sim;
  const buf = new ArrayBuffer(W * H * 4);
  const data = new Uint8ClampedArray(buf);

  const pal = palettes[params.palette] || palettes.deep;
  const ghost = params.ghost;
  const age = params.timeIndex;

  const past = age > 0 && hist.length > 0 ? hist[Math.max(0, hist.length - 1 - age)] : null;

  for (let i = 0, j = 0; i < sim.N; i++, j += 4) {
    const u = U[i];
    let v = V[i];
    if (past && ghost > 0) {
      v = v * (1 - ghost) + past[i] * ghost;
    }

    const [r0, g0, b0, a0] = pal(u, v, t);

    const e = Math.min(1, energy * 12);
    const r = r0 + 10 * e;
    const g = g0 + 16 * e;
    const b = b0 + 18 * e;

    data[j] = r < 0 ? 0 : (r > 255 ? 255 : r);
    data[j + 1] = g < 0 ? 0 : (g > 255 ? 255 : g);
    data[j + 2] = b < 0 ? 0 : (b > 255 ? 255 : b);
    data[j + 3] = Math.floor(255 * a0);
  }

  return buf;
}

let params = {
  F: presets.calm.F,
  K: presets.calm.K,
  speed: 6,
  palette: 'deep',
  ghost: 0,
  timeIndex: 0,
};

let running = false;
let t = 0;

function loop() {
  if (!running || !sim) return;

  const baseDt = 1 / 60;
  const steps = Math.max(1, Math.min(16, Math.floor(params.speed)));

  let e = 0;
  for (let i = 0; i < steps; i++) {
    e = step(sim, params, baseDt);
    t += baseDt;
  }

  sim.tickHistory(steps * baseDt);

  const buf = render(sim, params, t, e);
  postMessage({ type: 'frame', W: sim.W, H: sim.H, buf, energy: e }, [buf]);

  setTimeout(loop, 33);
}

onmessage = (ev) => {
  const msg = ev.data || {};
  if (msg.type === 'init') {
    const seed = (msg.seed >>> 0) || ((Date.now() ^ (Math.random() * 2 ** 32)) >>> 0);
    sim = makeSim({ W: msg.W, H: msg.H, seed });
    params = { ...params, ...(msg.params || {}) };
    running = true;
    postMessage({ type: 'ready', W: sim.W, H: sim.H, histMax: 8 });
    loop();
  }

  if (msg.type === 'params') {
    if (msg.preset && presets[msg.preset]) {
      params.F = presets[msg.preset].F;
      params.K = presets[msg.preset].K;
    }
    if (typeof msg.F === 'number') params.F = msg.F;
    if (typeof msg.K === 'number') params.K = msg.K;
    if (typeof msg.speed === 'number') params.speed = msg.speed;
    if (typeof msg.palette === 'string') params.palette = msg.palette;
    if (typeof msg.ghost === 'number') params.ghost = msg.ghost;
    if (typeof msg.timeIndex === 'number') params.timeIndex = msg.timeIndex;
  }

  if (msg.type === 'paint' && sim) {
    sim.paint(msg.x | 0, msg.y | 0, msg.r | 0, msg.mode || 'dye', msg.amount ?? 1.0);
  }

  if (msg.type === 'reset' && sim) {
    sim.reset();
  }
};
