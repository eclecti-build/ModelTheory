/* eslint-disable no-restricted-globals */

const TAU = Math.PI * 2;

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function modeField(mode, dx, dy, invR2, spin) {
  if (mode === 0) {
    // Fold: curl plus gentle sink.
    const curl = spin * 1.15;
    return {
      x: (-dy * curl - dx * 0.25) * invR2,
      y: (dx * curl - dy * 0.25) * invR2,
    };
  }
  if (mode === 1) {
    // Drift: mostly flow-through.
    const bend = spin * 0.55;
    return {
      x: (dx * 0.20 - dy * bend) * invR2,
      y: (dy * 0.20 + dx * bend) * invR2,
    };
  }
  // Lattice: angular snaps.
  const a = Math.atan2(dy, dx);
  const snapped = Math.round((a / TAU) * 12) * (TAU / 12);
  const sx = Math.cos(snapped);
  const sy = Math.sin(snapped);
  const t = 0.85 + 0.15 * spin;
  return { x: sx * invR2 * t, y: sy * invR2 * t };
}

function computeField({ points, mode, gw, gh, aspect, strength, wobble }) {
  const vx = new Float32Array(gw * gh);
  const vy = new Float32Array(gw * gh);
  const pot = new Float32Array(gw * gh);

  const pCount = points.length;
  for (let j = 0; j < gh; j++) {
    const y = (j + 0.5) / gh;
    for (let i = 0; i < gw; i++) {
      const x = (i + 0.5) / gw;

      let fx = 0;
      let fy = 0;
      let energy = 0;

      for (let p = 0; p < pCount; p++) {
        const pt = points[p];
        const px = pt.x;
        const py = pt.y;
        const dx = (x - px) * aspect;
        const dy = y - py;
        const r2 = dx * dx + dy * dy + 0.0009;
        const inv = 1 / r2;
        const base = modeField(mode, dx, dy, inv, pt.spin);
        fx += base.x * pt.weight;
        fy += base.y * pt.weight;
        energy += pt.weight * inv;
      }

      // Global bias and mild wobble for texture.
      const n = Math.sin((x * 7.3 + y * 5.1) * TAU + wobble) * 0.45;
      fx = fx * strength + 0.14 + n * 0.04;
      fy = fy * strength + n * 0.06;

      const idx = j * gw + i;
      vx[idx] = fx;
      vy[idx] = fy;
      pot[idx] = energy;
    }
  }

  // Normalize potential for stable color mapping.
  let pMin = Infinity;
  let pMax = -Infinity;
  for (let k = 0; k < pot.length; k++) {
    const v = pot[k];
    if (v < pMin) pMin = v;
    if (v > pMax) pMax = v;
  }
  const denom = pMax - pMin || 1;
  for (let k = 0; k < pot.length; k++) {
    pot[k] = clamp01((pot[k] - pMin) / denom);
  }

  return { vx, vy, pot };
}

self.onmessage = (e) => {
  const msg = e.data;
  if (!msg || msg.type !== "compute") return;

  const { id, payload } = msg;
  const out = computeField(payload);

  self.postMessage(
    {
      type: "field",
      id,
      gw: payload.gw,
      gh: payload.gh,
      vx: out.vx,
      vy: out.vy,
      pot: out.pot,
    },
    [out.vx.buffer, out.vy.buffer, out.pot.buffer],
  );
};
