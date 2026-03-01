/* eslint-disable no-restricted-globals */
(() => {
  /** @type {number} */
  let W = 0;
  /** @type {number} */
  let H = 0;
  /** @type {Float32Array | null} */
  let a = null;
  /** @type {Float32Array | null} */
  let b = null;
  /** @type {{exists:number, forall:number, diff:number, heat:number, speed:number}} */
  let p = { exists: 0.35, forall: 0.25, diff: 0.55, heat: 0.4, speed: 0.55 };
  /** @type {number} */
  let phase = 0;
  /** @type {number} */
  let tickId = 0;
  /** @type {boolean} */
  let run = true;

  function clamp01(x) {
    return x < 0 ? 0 : x > 1 ? 1 : x;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp01((x - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
      t += 0x6d2b79f5;
      let x = t;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashStringToU32(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function initField(seedStr) {
    phase = 0;
    const seed = hashStringToU32(seedStr || "seed");
    const rnd = mulberry32(seed);
    a = new Float32Array(W * H);
    b = new Float32Array(W * H);
    for (let i = 0; i < a.length; i++) {
      const n = rnd();
      const m = rnd();
      a[i] = clamp01(0.55 * n + 0.45 * (m * m));
    }
  }

  function idx(x, y) {
    x = x < 0 ? x + W : x >= W ? x - W : x;
    y = y < 0 ? y + H : y >= H ? y - H : y;
    return y * W + x;
  }

  function stepOnce() {
    if (!a || !b) return { mean: 0, motion: 0 };

    const exists = clamp01(p.exists);
    const forall = clamp01(p.forall);
    const diff = clamp01(p.diff);
    const heat = clamp01(p.heat);
    const speed = clamp01(p.speed);

    const wA0 = Math.max(0, 1 - exists - forall);
    const wSum = wA0 + exists + forall || 1;
    const wA = wA0 / wSum;
    const wE = exists / wSum;
    const wF = forall / wSum;

    const k = 0.05 + speed * 0.30;
    const d = diff * 0.28;
    const h = heat * 0.18;
    const TAU = Math.PI * 2;
    const ph = phase;

    let mean = 0;
    let motion = 0;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const c = a[i];

        const n0 = a[idx(x - 1, y - 1)];
        const n1 = a[idx(x, y - 1)];
        const n2 = a[idx(x + 1, y - 1)];
        const n3 = a[idx(x - 1, y)];
        const n4 = a[idx(x + 1, y)];
        const n5 = a[idx(x - 1, y + 1)];
        const n6 = a[idx(x, y + 1)];
        const n7 = a[idx(x + 1, y + 1)];

        const sum8 = n0 + n1 + n2 + n3 + n4 + n5 + n6 + n7;
        const avg8 = sum8 / 8;
        const avg9 = (sum8 + c) / 9;

        let mn = c;
        let mx = c;
        if (n0 < mn) mn = n0; if (n0 > mx) mx = n0;
        if (n1 < mn) mn = n1; if (n1 > mx) mx = n1;
        if (n2 < mn) mn = n2; if (n2 > mx) mx = n2;
        if (n3 < mn) mn = n3; if (n3 > mx) mx = n3;
        if (n4 < mn) mn = n4; if (n4 > mx) mx = n4;
        if (n5 < mn) mn = n5; if (n5 > mx) mx = n5;
        if (n6 < mn) mn = n6; if (n6 > mx) mx = n6;
        if (n7 < mn) mn = n7; if (n7 > mx) mx = n7;

        const target = wA * avg9 + wF * mn + wE * mx;
        const lap = avg8 - c;

        let v = c + (target - c) * k + lap * d;
        v = clamp01(v + h * Math.sin((v * TAU * 1.35) + ph + c * 1.7));

        const dv = Math.abs(v - c);
        motion += dv;
        mean += v;
        b[i] = v;
      }
    }

    phase = (phase + 0.012 + speed * 0.018) % (Math.PI * 4);

    const n = W * H;
    mean /= n;
    motion /= n;

    const tmp = a;
    a = b;
    b = tmp;

    return { mean, motion };
  }

  function renderRGBA(mean, motion) {
    if (!a) return new ArrayBuffer(0);
    const out = new Uint8ClampedArray(W * H * 4);

    const m = clamp01(mean);
    const mo = clamp01(motion * 2.5);
    const lift = 0.06 + mo * 0.14;

    for (let y = 0; y < H; y++) {
      const vy = (y / (H - 1)) * 2 - 1;
      for (let x = 0; x < W; x++) {
        const vx = (x / (W - 1)) * 2 - 1;
        const v = a[y * W + x];

        const t1 = smoothstep(0.08, 0.62, v);
        const t2 = smoothstep(0.40, 0.98, v);

        // base: deep navy
        let r = 9;
        let g = 11;
        let b0 = 24;

        // mid: cyan
        r = r + (60 - r) * t1;
        g = g + (236 - g) * t1;
        b0 = b0 + (255 - b0) * t1;

        // high: magenta
        r = r + (255 - r) * (t2 * 0.70);
        g = g + (110 - g) * (t2 * 0.55);
        b0 = b0 + (220 - b0) * (t2 * 0.70);

        // subtle warm sparkles where motion is higher
        const sparkle = smoothstep(0.80, 1.0, v) * mo;
        r = r + 110 * sparkle;
        g = g + 36 * sparkle;
        b0 = b0 + 10 * sparkle;

        // vignette
        const vv = 1 - Math.min(1, (vx * vx + vy * vy) * 0.72);
        const vig = 0.66 + 0.34 * vv;
        r *= vig;
        g *= vig;
        b0 *= vig;

        // global lift tied to mean
        const glow = 1 + lift + (m - 0.5) * 0.10;
        r *= glow;
        g *= glow;
        b0 *= glow;

        const o = (y * W + x) * 4;
        out[o + 0] = r < 0 ? 0 : r > 255 ? 255 : r | 0;
        out[o + 1] = g < 0 ? 0 : g > 255 ? 255 : g | 0;
        out[o + 2] = b0 < 0 ? 0 : b0 > 255 ? 255 : b0 | 0;
        out[o + 3] = 255;
      }
    }
    return out.buffer;
  }

  function poke(x, y, r, v) {
    if (!a) return;
    const rad = Math.max(1, Math.min(96, r | 0));
    const amt = Math.max(-1, Math.min(1, v));
    const rr = rad * rad;
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 > rr) continue;
        const fall = 1 - d2 / rr;
        const j = idx(x + dx, y + dy);
        const cur = a[j];
        const next = clamp01(cur + amt * fall * 0.55);
        a[j] = next;
      }
    }
  }

  function schedule() {
    if (tickId) clearTimeout(tickId);
    tickId = 0;
    if (!run) return;
    const sp = clamp01(p.speed);
    const fps = 8 + sp * 42;
    const delay = Math.max(8, Math.floor(1000 / fps));

    tickId = setTimeout(() => {
      tickId = 0;
      if (!run) return;

      const steps = 1 + Math.floor(sp * 5);
      let stats = { mean: 0, motion: 0 };
      for (let i = 0; i < steps; i++) stats = stepOnce();

      const rgba = renderRGBA(stats.mean, stats.motion);
      postMessage(
        { type: "frame", w: W, h: H, rgba, mean: stats.mean, motion: stats.motion },
        [rgba]
      );
      schedule();
    }, delay);
  }

  onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || typeof msg.type !== "string") return;

    if (msg.type === "init") {
      W = msg.w | 0;
      H = msg.h | 0;
      p = Object.assign({}, p, msg.params || {});
      run = !!msg.run;
      initField(String(msg.seed || "seed"));
      schedule();
      return;
    }

    if (msg.type === "params") {
      p = Object.assign({}, p, msg.params || {});
      if (run) schedule();
      return;
    }

    if (msg.type === "run") {
      run = !!msg.run;
      schedule();
      return;
    }

    if (msg.type === "poke") {
      poke(msg.x | 0, msg.y | 0, msg.r | 0, Number(msg.v || 0));
      return;
    }
  };
})();
