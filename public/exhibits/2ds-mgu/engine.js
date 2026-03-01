export function createEngine(options) {
  const {
    width,
    height,
    dpr,
    particleCount = 2800,
    gridScale = 9,
    seed = 1337,
  } = options;

  let W = Math.max(1, width | 0);
  let H = Math.max(1, height | 0);
  let DPR = Math.max(1, dpr || 1);

  const rand = mulberry32(seed >>> 0);
  let t = 0;

  let gw = Math.max(24, Math.floor(W / gridScale));
  let gh = Math.max(24, Math.floor(H / gridScale));
  let heat = new Float32Array(gw * gh);
  let heat2 = new Float32Array(gw * gh);

  const px = new Float32Array(particleCount);
  const py = new Float32Array(particleCount);
  const vx = new Float32Array(particleCount);
  const vy = new Float32Array(particleCount);
  const hue = new Float32Array(particleCount);

  for (let i = 0; i < particleCount; i++) {
    px[i] = rand() * W;
    py[i] = rand() * H;
    vx[i] = (rand() - 0.5) * 0.2;
    vy[i] = (rand() - 0.5) * 0.2;
    hue[i] = rand() * 360;
  }

  const pointers = new Map();

  function resize(next) {
    W = Math.max(1, next.width | 0);
    H = Math.max(1, next.height | 0);
    DPR = Math.max(1, next.dpr || 1);
    const ngw = Math.max(24, Math.floor(W / gridScale));
    const ngh = Math.max(24, Math.floor(H / gridScale));
    if (ngw !== gw || ngh !== gh) {
      gw = ngw;
      gh = ngh;
      heat = new Float32Array(gw * gh);
      heat2 = new Float32Array(gw * gh);
    }
    for (let i = 0; i < particleCount; i++) {
      px[i] = (px[i] % W + W) % W;
      py[i] = (py[i] % H + H) % H;
    }
  }

  function reset() {
    heat.fill(0);
    heat2.fill(0);
    for (let i = 0; i < particleCount; i++) {
      px[i] = rand() * W;
      py[i] = rand() * H;
      vx[i] = (rand() - 0.5) * 0.2;
      vy[i] = (rand() - 0.5) * 0.2;
      hue[i] = rand() * 360;
    }
  }

  function pointer(evt) {
    const id = String(evt.id ?? "0");
    if (evt.kind === "up" || evt.kind === "cancel") {
      pointers.delete(id);
      return;
    }
    pointers.set(id, {
      x: clamp(evt.x, 0, W),
      y: clamp(evt.y, 0, H),
      down: !!evt.down,
      pressure: clamp(evt.pressure ?? (evt.down ? 0.6 : 0), 0, 1),
    });
  }

  function deposit() {
    if (pointers.size === 0) return;
    const rad = 2.8;
    for (const p of pointers.values()) {
      if (!p.down) continue;
      const amt = 1.1 + 2.0 * p.pressure;
      const gx = (p.x / W) * (gw - 1);
      const gy = (p.y / H) * (gh - 1);
      const ix0 = Math.max(0, Math.floor(gx - rad));
      const ix1 = Math.min(gw - 1, Math.ceil(gx + rad));
      const iy0 = Math.max(0, Math.floor(gy - rad));
      const iy1 = Math.min(gh - 1, Math.ceil(gy + rad));
      for (let y = iy0; y <= iy1; y++) {
        for (let x = ix0; x <= ix1; x++) {
          const dx = x - gx;
          const dy = y - gy;
          const d2 = dx * dx + dy * dy;
          const w = Math.exp(-d2 / (2 * rad * rad));
          heat[y * gw + x] += w * amt;
        }
      }
    }
  }

  function diffuseAndDecay(dt) {
    const diff = 0.48;
    const decay = 0.22;
    const k = clamp(dt * 60, 0.2, 2.0);

    for (let y = 0; y < gh; y++) {
      const ym = (y - 1 + gh) % gh;
      const yp = (y + 1) % gh;
      for (let x = 0; x < gw; x++) {
        const xm = (x - 1 + gw) % gw;
        const xp = (x + 1) % gw;
        const i = y * gw + x;
        const c = heat[i];
        const n =
          heat[ym * gw + x] +
          heat[yp * gw + x] +
          heat[y * gw + xm] +
          heat[y * gw + xp];
        const next = c + (n - 4 * c) * diff * 0.25 * k;
        heat2[i] = next * (1 - decay * 0.016 * k);
      }
    }
    const tmp = heat;
    heat = heat2;
    heat2 = tmp;
  }

  function sampleHeat(x, y) {
    const gx = (x / W) * (gw - 1);
    const gy = (y / H) * (gh - 1);
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const x1 = Math.min(gw - 1, x0 + 1);
    const y1 = Math.min(gh - 1, y0 + 1);
    const tx = gx - x0;
    const ty = gy - y0;
    const i00 = y0 * gw + x0;
    const i10 = y0 * gw + x1;
    const i01 = y1 * gw + x0;
    const i11 = y1 * gw + x1;
    const a = lerp(heat[i00], heat[i10], tx);
    const b = lerp(heat[i01], heat[i11], tx);
    return lerp(a, b, ty);
  }

  function gradHeat(x, y) {
    const epsx = Math.max(1, W / gw);
    const epsy = Math.max(1, H / gh);
    const hx1 = sampleHeat((x + epsx) % W, y);
    const hx0 = sampleHeat((x - epsx + W) % W, y);
    const hy1 = sampleHeat(x, (y + epsy) % H);
    const hy0 = sampleHeat(x, (y - epsy + H) % H);
    return [(hx1 - hx0) / (2 * epsx), (hy1 - hy0) / (2 * epsy)];
  }

  function step(dt) {
    t += dt;
    deposit();
    diffuseAndDecay(dt);

    const time = t;
    const base = 0.72;
    const turn = 1.18;
    const damp = 0.985;
    const spMax = 2.35;

    let energy = 0;

    for (let i = 0; i < particleCount; i++) {
      const x = px[i];
      const y = py[i];
      const n = valueNoise(x * 0.006, y * 0.006, time * 0.09);
      const a0 = n * Math.PI * 2;

      const [gx, gy] = gradHeat(x, y);
      const curlx = -gy;
      const curly = gx;

      const fx = Math.cos(a0) * base + curlx * turn;
      const fy = Math.sin(a0) * base + curly * turn;

      let vxn = vx[i] * damp + fx * 0.08;
      let vyn = vy[i] * damp + fy * 0.08;

      const sp = Math.hypot(vxn, vyn);
      if (sp > spMax) {
        const s = spMax / (sp + 1e-6);
        vxn *= s;
        vyn *= s;
      }

      let xn = x + vxn;
      let yn = y + vyn;

      if (xn < 0) xn += W;
      if (xn >= W) xn -= W;
      if (yn < 0) yn += H;
      if (yn >= H) yn -= H;

      px[i] = xn;
      py[i] = yn;
      vx[i] = vxn;
      vy[i] = vyn;

      energy += sp;
    }

    energy /= particleCount;
    const heatMean = meanHeat();

    return {
      t,
      W,
      H,
      DPR,
      particleCount,
      px,
      py,
      vx,
      vy,
      hue,
      energy,
      heatMean,
    };
  }

  function meanHeat() {
    let s = 0;
    for (let i = 0; i < heat.length; i++) s += heat[i];
    return s / heat.length;
  }

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function fract(x) {
    return x - Math.floor(x);
  }

  function hash3(x, y, z) {
    const s =
      Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 0.001) * 43758.5453123;
    return fract(s);
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function valueNoise(x, y, z) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const z0 = Math.floor(z);
    const x1 = x0 + 1;
    const y1 = y0 + 1;
    const z1 = z0 + 1;

    const tx = smoothstep(fract(x));
    const ty = smoothstep(fract(y));
    const tz = smoothstep(fract(z));

    const c000 = hash3(x0, y0, z0);
    const c100 = hash3(x1, y0, z0);
    const c010 = hash3(x0, y1, z0);
    const c110 = hash3(x1, y1, z0);
    const c001 = hash3(x0, y0, z1);
    const c101 = hash3(x1, y0, z1);
    const c011 = hash3(x0, y1, z1);
    const c111 = hash3(x1, y1, z1);

    const a0 = lerp(c000, c100, tx);
    const b0 = lerp(c010, c110, tx);
    const d0 = lerp(a0, b0, ty);

    const a1 = lerp(c001, c101, tx);
    const b1 = lerp(c011, c111, tx);
    const d1 = lerp(a1, b1, ty);

    return lerp(d0, d1, tz);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(x, a, b) {
    return Math.min(b, Math.max(a, x));
  }

  return {
    resize,
    reset,
    pointer,
    step,
    getSize: () => ({ width: W, height: H, dpr: DPR, gw, gh }),
  };
}

