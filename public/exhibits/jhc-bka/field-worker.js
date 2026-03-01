(() => {
  "use strict";

  const TAU = Math.PI * 2;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function hash2(ix, iy) {
    let h = (ix | 0) * 374761393 + (iy | 0) * 668265263;
    h = (h ^ (h >>> 13)) * 1274126177;
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967295;
  }

  function valueNoise(x, y) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const u = fade(fx);
    const v = fade(fy);

    const v00 = hash2(x0, y0);
    const v10 = hash2(x0 + 1, y0);
    const v01 = hash2(x0, y0 + 1);
    const v11 = hash2(x0 + 1, y0 + 1);

    const a = lerp(v00, v10, u);
    const b = lerp(v01, v11, u);
    return lerp(a, b, v);
  }

  function fbm(x, y) {
    let sum = 0;
    let amp = 0.55;
    let freq = 1.0;
    for (let i = 0; i < 4; i++) {
      sum += amp * valueNoise(x * freq, y * freq);
      freq *= 2.02;
      amp *= 0.5;
    }
    return sum;
  }

  function curl(x, y, t) {
    const s = 0.010;
    const ox = t * 0.06;
    const oy = -t * 0.04;
    const e = 0.75;
    const n1 = fbm((x + ox + e) * s, (y + oy) * s);
    const n2 = fbm((x + ox - e) * s, (y + oy) * s);
    const n3 = fbm((x + ox) * s, (y + oy + e) * s);
    const n4 = fbm((x + ox) * s, (y + oy - e) * s);
    const dx = (n1 - n2) / (2 * e);
    const dy = (n3 - n4) / (2 * e);
    return { x: dy, y: -dx };
  }

  function fieldAt(x, y, t, pointer, axioms) {
    let f = curl(x, y, t);
    let fx = f.x * 1.35;
    let fy = f.y * 1.35;

    // Pointer: swirl plus mild pull.
    if (pointer && pointer.active) {
      const dx = x - pointer.x;
      const dy = y - pointer.y;
      const r2 = dx * dx + dy * dy + 1400;
      const inv = 1 / r2;
      const swirl = 60000 * inv;
      const pull = 23000 * inv;
      fx += (-dy * swirl - dx * pull) / 560;
      fy += (dx * swirl - dy * pull) / 560;
    }

    // Axioms: expanding bands push outward.
    if (axioms && axioms.length) {
      for (let i = 0; i < axioms.length; i++) {
        const a = axioms[i];
        if (!a || a.life <= 0) continue;
        const dx = x - a.x;
        const dy = y - a.y;
        const d = Math.hypot(dx, dy);
        const band = Math.abs(d - a.age);
        const w = 42;
        if (band < w) {
          const k = (1 - band / w) * (0.95 * a.life);
          const ndx = dx / (d + 1e-6);
          const ndy = dy / (d + 1e-6);
          fx += ndx * k;
          fy += ndy * k;
        }
      }
    }

    // Gentle normalization to keep magnitudes stable.
    const m = Math.hypot(fx, fy);
    if (m > 2.4) {
      fx = (fx / m) * 2.4;
      fy = (fy / m) * 2.4;
    }
    return { x: fx, y: fy };
  }

  self.onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || msg.type !== "tick") return;

    const w = Math.max(1, msg.w | 0);
    const h = Math.max(1, msg.h | 0);
    const cols = clamp(msg.cols | 0, 16, 220);
    const rows = clamp(msg.rows | 0, 16, 160);
    const t = typeof msg.t === "number" ? msg.t : 0;
    const pointer = msg.pointer || { active: false, x: 0, y: 0 };
    const axioms = Array.isArray(msg.axioms) ? msg.axioms : [];

    const out = new Float32Array(cols * rows * 2);
    let k = 0;
    for (let j = 0; j < rows; j++) {
      const y = (j / Math.max(1, rows - 1)) * h;
      for (let i = 0; i < cols; i++) {
        const x = (i / Math.max(1, cols - 1)) * w;
        const f = fieldAt(x, y, t, pointer, axioms);
        out[k++] = f.x;
        out[k++] = f.y;
      }
    }

    self.postMessage({ type: "field", cols, rows, buffer: out.buffer }, [out.buffer]);
  };
})();
