(() => {
  "use strict";

  const S = {
    w: 1,
    h: 1,
    seed: 1,
    count: 5200,
    x: null,
    y: null,
    life: null,
    phase: null,
    ptr: { x: 0, y: 0, vx: 0, vy: 0, down: false, inside: false },
  };

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function u32(n) {
    return n >>> 0;
  }

  function hash32(a) {
    a = u32(a ^ 0x9e3779b9);
    a = u32(Math.imul(a ^ (a >>> 16), 0x85ebca6b));
    a = u32(Math.imul(a ^ (a >>> 13), 0xc2b2ae35));
    a = u32(a ^ (a >>> 16));
    return a;
  }

  function hash2(ix, iy, seed) {
    const a = u32(ix) * 0x1f123bb5;
    const b = u32(iy) * 0x5f356495;
    return hash32(u32(a ^ b ^ seed));
  }

  function rand01(ix, iy, seed) {
    return (hash2(ix, iy, seed) & 0xffffff) / 0x1000000;
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function valueNoise2(x, y, seed) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = smoothstep(xf);
    const v = smoothstep(yf);

    const a = rand01(xi, yi, seed);
    const b = rand01(xi + 1, yi, seed);
    const c = rand01(xi, yi + 1, seed);
    const d = rand01(xi + 1, yi + 1, seed);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }

  function fbm(x, y, t, seed) {
    let f = 0;
    let amp = 0.55;
    let freq = 1.0;
    for (let o = 0; o < 4; o++) {
      const n = valueNoise2(x * freq + t * 0.07, y * freq - t * 0.05, seed + o * 1013);
      f += amp * n;
      freq *= 2.0;
      amp *= 0.5;
    }
    return f;
  }

  function curlAngle(x, y, t, seed) {
    const e = 0.19;
    const n1 = fbm(x, y + e, t, seed);
    const n2 = fbm(x, y - e, t, seed);
    const a = (n1 - n2) / (2 * e);

    const n3 = fbm(x + e, y, t, seed);
    const n4 = fbm(x - e, y, t, seed);
    const b = (n3 - n4) / (2 * e);

    const vx = a;
    const vy = -b;
    return Math.atan2(vy, vx);
  }

  function ensure() {
    if (S.x && S.x.length === S.count) return;
    S.x = new Float32Array(S.count);
    S.y = new Float32Array(S.count);
    S.life = new Float32Array(S.count);
    S.phase = new Float32Array(S.count);

    for (let i = 0; i < S.count; i++) {
      const rx = rand01(i, 7, S.seed);
      const ry = rand01(i, 13, S.seed);
      S.x[i] = rx * S.w;
      S.y[i] = ry * S.h;
      S.life[i] = rand01(i, 23, S.seed) * 5000 + 800;
      S.phase[i] = rand01(i, 29, S.seed) * Math.PI * 2;
    }
  }

  function reset(seed) {
    S.seed = u32(seed || S.seed);
    S.x = null;
    S.y = null;
    S.life = null;
    S.phase = null;
    ensure();
    postMessage({ type: "info", text: `Seed ${S.seed}.` });
  }

  function respawn(i, nearX, nearY) {
    const j = (i * 1103515245 + 12345) >>> 0;
    const r1 = ((hash32(j ^ S.seed) & 0xffff) / 0x10000) - 0.5;
    const r2 = ((hash32((j + 1) ^ S.seed) & 0xffff) / 0x10000) - 0.5;
    const spread = S.ptr.down ? 90 : 220;

    const x = nearX != null ? nearX + r1 * spread : rand01(i, 31, S.seed) * S.w;
    const y = nearY != null ? nearY + r2 * spread : rand01(i, 37, S.seed) * S.h;
    S.x[i] = (x % S.w + S.w) % S.w;
    S.y[i] = (y % S.h + S.h) % S.h;
    S.life[i] = 1200 + rand01(i, 41, S.seed) * 5200;
    S.phase[i] = rand01(i, 43, S.seed) * Math.PI * 2;
  }

  function step(tMs, dtMs, pointer) {
    if (pointer) S.ptr = pointer;
    ensure();

    const dt = clamp(dtMs, 2, 40);
    const t = tMs * 0.001;

    const maxSeg = S.count;
    const buf = new ArrayBuffer(maxSeg * 5 * 4);
    const out = new Float32Array(buf);

    const px = S.ptr.x;
    const py = S.ptr.y;
    const inside = !!S.ptr.inside;
    const down = !!S.ptr.down;
    const speed = Math.hypot(S.ptr.vx, S.ptr.vy);
    const energy = clamp(speed * 180, 0, 1);

    const freq = 0.0105;
    const baseSpeed = 0.055 + 0.09 * energy;
    const pull = down ? 0.55 : 0.18;
    const swirl = down ? 1.15 : 0.6;

    let segCount = 0;

    for (let i = 0; i < S.count; i++) {
      let x0 = S.x[i];
      let y0 = S.y[i];

      const nx = x0 * freq;
      const ny = y0 * freq;
      const ang = curlAngle(nx, ny, t, S.seed);

      let vx = Math.cos(ang);
      let vy = Math.sin(ang);

      if (inside) {
        const dx = px - x0;
        const dy = py - y0;
        const d2 = dx * dx + dy * dy + 120;
        const inv = 1 / Math.sqrt(d2);
        const ax = dx * inv;
        const ay = dy * inv;

        const rotX = -ay;
        const rotY = ax;
        vx = vx * 0.72 + ax * pull + rotX * swirl;
        vy = vy * 0.72 + ay * pull + rotY * swirl;
      }

      const vlen = Math.hypot(vx, vy) || 1;
      vx /= vlen;
      vy /= vlen;

      const ph = S.phase[i] + t * 0.9;
      const wobble = 0.72 + 0.28 * Math.sin(ph + (x0 + y0) * 0.002);
      const sp = (baseSpeed * wobble) * dt;

      let x1 = x0 + vx * sp * 60;
      let y1 = y0 + vy * sp * 60;

      if (x1 < 0) x1 += S.w;
      else if (x1 >= S.w) x1 -= S.w;
      if (y1 < 0) y1 += S.h;
      else if (y1 >= S.h) y1 -= S.h;

      S.x[i] = x1;
      S.y[i] = y1;

      S.life[i] -= dt;
      if (S.life[i] <= 0) {
        respawn(i, inside ? px : null, inside ? py : null);
        x0 = S.x[i];
        y0 = S.y[i];
        x1 = x0;
        y1 = y0;
      }

      const inten =
        0.15 +
        0.55 * energy +
        0.35 * Math.abs(Math.sin(ang * 1.7 + ph)) +
        (down ? 0.12 : 0);

      const o = segCount * 5;
      out[o + 0] = x0;
      out[o + 1] = y0;
      out[o + 2] = x1;
      out[o + 3] = y1;
      out[o + 4] = inten;
      segCount++;
    }

    postMessage({ type: "frame", buffer: buf, segCount }, [buf]);
  }

  onmessage = (ev) => {
    const m = ev.data;
    if (!m || typeof m !== "object") return;
    if (m.type === "init") {
      S.w = Math.max(1, m.w | 0);
      S.h = Math.max(1, m.h | 0);
      S.seed = u32(m.seed || 1);
      S.count = Math.max(400, m.count | 0);
      ensure();
      postMessage({ type: "info", text: "Worker ready." });
      return;
    }
    if (m.type === "resize") {
      S.w = Math.max(1, m.w | 0);
      S.h = Math.max(1, m.h | 0);
      return;
    }
    if (m.type === "reset") {
      reset(m.seed);
      return;
    }
    if (m.type === "setCount") {
      const next = Math.max(400, m.count | 0);
      if (next !== S.count) {
        S.count = next;
        reset(S.seed);
      }
      return;
    }
    if (m.type === "step") {
      step(m.t || 0, m.dt || 16, m.pointer || null);
    }
  };
})();
