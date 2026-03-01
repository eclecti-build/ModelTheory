(() => {
  "use strict";

  const TAU = Math.PI * 2;

  function mix32(x) {
    x |= 0;
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b);
    x ^= x >>> 16;
    return x >>> 0;
  }

  function hash2(x, y, seed) {
    const h = mix32((x | 0) ^ Math.imul(y | 0, 0x9e3779b1) ^ (seed | 0));
    return h >>> 0;
  }

  function rand01(ix, iy, seed) {
    return hash2(ix, iy, seed) / 4294967296;
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function valueNoise(x, y, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;

    const a = rand01(ix, iy, seed);
    const b = rand01(ix + 1, iy, seed);
    const c = rand01(ix, iy + 1, seed);
    const d = rand01(ix + 1, iy + 1, seed);

    const ux = smoothstep(fx);
    const uy = smoothstep(fy);
    const ab = lerp(a, b, ux);
    const cd = lerp(c, d, ux);
    return lerp(ab, cd, uy);
  }

  function fbm(x, y, seed) {
    let sum = 0;
    let amp = 0.55;
    let freq = 1.0;
    let norm = 0;
    for (let o = 0; o < 5; o++) {
      sum += amp * valueNoise(x * freq, y * freq, seed ^ (o * 0x9e3779b9));
      norm += amp;
      freq *= 2.0;
      amp *= 0.5;
    }
    return sum / (norm || 1);
  }

  self.onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || msg.type !== "field") return;
    const cols = Math.max(3, msg.cols | 0);
    const rows = Math.max(3, msg.rows | 0);
    const seed = (msg.seed | 0) >>> 0;

    const out = new Float32Array(cols * rows * 2);
    let k = 0;
    for (let j = 0; j < rows; j++) {
      const y = j / Math.max(1, rows - 1);
      for (let i = 0; i < cols; i++) {
        const x = i / Math.max(1, cols - 1);

        const n0 = fbm(x * 3.0 + 0.12, y * 3.0 - 0.07, seed);
        const n1 = fbm(x * 7.0 - 0.33, y * 7.0 + 0.41, seed ^ 0x85ebca6b);
        const n2 = fbm(x * 13.0 + 0.9, y * 13.0 - 1.2, seed ^ 0xc2b2ae35);
        const t = (n0 * 0.64 + n1 * 0.28 + n2 * 0.08) % 1;

        const ang = TAU * t;
        out[k++] = Math.cos(ang);
        out[k++] = Math.sin(ang);
      }
    }

    self.postMessage({ type: "field", cols, rows, buffer: out.buffer }, [out.buffer]);
  };
})();

