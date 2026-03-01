(() => {
  /** @type {number} */
  let W = 0;
  /** @type {number} */
  let H = 0;
  /** @type {Float32Array|null} */
  let u = null;
  /** @type {Float32Array|null} */
  let v = null;
  /** @type {Float32Array|null} */
  let u2 = null;
  /** @type {Float32Array|null} */
  let v2 = null;
  /** @type {boolean} */
  let paused = false;

  let lastSend = performance.now();
  let lastStep = performance.now();
  let fps = 0;

  const params = {
    du: 1.0,
    dv: 0.5,
    feed: 0.036,
    kill: 0.065,
    dt: 1.0,
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function idx(x, y) {
    return x + y * W;
  }

  function rand(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seedField(seed) {
    if (!u || !v || !u2 || !v2) return;
    const r = rand(seed || 1);
    const n = W * H;
    for (let i = 0; i < n; i++) {
      u[i] = 1;
      v[i] = 0;
      u2[i] = 1;
      v2[i] = 0;
    }

    const spots = Math.floor(10 + r() * 18);
    for (let s = 0; s < spots; s++) {
      const cx = Math.floor(r() * W);
      const cy = Math.floor(r() * H);
      const rad = 8 + r() * 30;
      paint(cx, cy, rad, false, 0.95);
    }
  }

  function paint(x, y, rad, invert, strength = 1) {
    if (!u || !v) return;
    const rr = rad * rad;
    const x0 = Math.floor(x - rad);
    const x1 = Math.ceil(x + rad);
    const y0 = Math.floor(y - rad);
    const y1 = Math.ceil(y + rad);
    for (let yy = y0; yy <= y1; yy++) {
      if (yy < 0 || yy >= H) continue;
      for (let xx = x0; xx <= x1; xx++) {
        if (xx < 0 || xx >= W) continue;
        const dx = xx - x;
        const dy = yy - y;
        const d2 = dx * dx + dy * dy;
        if (d2 > rr) continue;
        const t = 1 - d2 / rr;
        const k = (0.25 + 0.75 * t) * strength;
        const i = idx(xx, yy);
        if (!invert) {
          v[i] = clamp(v[i] + 0.55 * k, 0, 1);
          u[i] = clamp(u[i] - 0.35 * k, 0, 1);
        } else {
          v[i] = clamp(v[i] - 0.55 * k, 0, 1);
          u[i] = clamp(u[i] + 0.35 * k, 0, 1);
        }
      }
    }
  }

  function lap(a, x, y) {
    const xm1 = x > 0 ? x - 1 : W - 1;
    const xp1 = x < W - 1 ? x + 1 : 0;
    const ym1 = y > 0 ? y - 1 : H - 1;
    const yp1 = y < H - 1 ? y + 1 : 0;

    const c = a[idx(x, y)];
    const n = a[idx(x, ym1)];
    const s = a[idx(x, yp1)];
    const w = a[idx(xm1, y)];
    const e = a[idx(xp1, y)];
    const nw = a[idx(xm1, ym1)];
    const ne = a[idx(xp1, ym1)];
    const sw = a[idx(xm1, yp1)];
    const se = a[idx(xp1, yp1)];

    return (
      -1.0 * c +
      0.2 * (n + s + w + e) +
      0.05 * (nw + ne + sw + se)
    );
  }

  function stepOnce(t) {
    if (!u || !v || !u2 || !v2) return;
    const du = params.du;
    const dv = params.dv;
    const f0 = params.feed;
    const k0 = params.kill;
    const dt = params.dt;

    const drift = 0.004;
    const feed = f0 + Math.sin(t * 0.00021) * drift;
    const kill = k0 + Math.cos(t * 0.00017) * drift;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = idx(x, y);
        const U = u[i];
        const V = v[i];
        const uvv = U * V * V;
        const Lu = lap(u, x, y);
        const Lv = lap(v, x, y);
        let Un = U + (du * Lu - uvv + feed * (1 - U)) * dt;
        let Vn = V + (dv * Lv + uvv - (feed + kill) * V) * dt;
        u2[i] = clamp(Un, 0, 1);
        v2[i] = clamp(Vn, 0, 1);
      }
    }

    const tmpU = u;
    u = u2;
    u2 = tmpU;
    const tmpV = v;
    v = v2;
    v2 = tmpV;
  }

  function colorize(out) {
    if (!u || !v) return;
    const n = W * H;
    for (let i = 0; i < n; i++) {
      const U = u[i];
      const V = v[i];
      const t = clamp((V - U) * 0.95 + 0.55, 0, 1);
      const t2 = t * t;
      const t3 = t2 * t;

      const r = 10 + 235 * (0.18 * t + 0.82 * t3);
      const g = 12 + 235 * (0.22 * t2 + 0.78 * t3);
      const b = 18 + 235 * (0.30 * t2 + 0.70 * t);

      const o = i * 4;
      out[o + 0] = clamp(r, 0, 255);
      out[o + 1] = clamp(g, 0, 255);
      out[o + 2] = clamp(b, 0, 255);
      out[o + 3] = 255;
    }
  }

  function tick() {
    const now = performance.now();
    if (!paused) {
      const steps = 2;
      for (let i = 0; i < steps; i++) stepOnce(now);
    }

    const sendEvery = 33;
    if (now - lastSend >= sendEvery && u && v) {
      const out = new Uint8ClampedArray(W * H * 4);
      colorize(out);

      const dt = now - lastSend;
      lastSend = now;
      const instFps = dt > 0 ? 1000 / dt : 0;
      fps = fps ? fps * 0.85 + instFps * 0.15 : instFps;

      postMessage({ type: "frame", w: W, h: H, buffer: out.buffer, fps }, [out.buffer]);
    }

    setTimeout(tick, 0);
  }

  onmessage = (e) => {
    const msg = e.data;
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "init") {
      W = Math.max(2, msg.w | 0);
      H = Math.max(2, msg.h | 0);
      paused = !!msg.paused;
      u = new Float32Array(W * H);
      v = new Float32Array(W * H);
      u2 = new Float32Array(W * H);
      v2 = new Float32Array(W * H);
      seedField(msg.seed | 0);
      postMessage({ type: "note", text: "Ready." });
      lastSend = performance.now();
      lastStep = performance.now();
      tick();
    } else if (msg.type === "paint") {
      paint(msg.x, msg.y, msg.rad, !!msg.invert, 1);
    } else if (msg.type === "pause") {
      paused = !!msg.paused;
    } else if (msg.type === "reset") {
      seedField(Math.floor(Math.random() * 1e9));
    }
  };
})();

