/* eslint-disable no-restricted-globals */

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

let state = null;

function reseed(seed, count) {
  const rand = mulberry32(seed);
  const points = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    const x = rand();
    const y = rand();
    const vx = (rand() * 2 - 1) * 0.08;
    const vy = (rand() * 2 - 1) * 0.08;
    const hue = rand();
    const phase = rand() * Math.PI * 2;
    const o = i * 6;
    points[o + 0] = x;
    points[o + 1] = y;
    points[o + 2] = vx;
    points[o + 3] = vy;
    points[o + 4] = hue;
    points[o + 5] = phase;
  }
  state = {
    seed,
    count,
    t: 0,
    points,
  };
}

function step(dt, pointerX, pointerY, pull, drift) {
  if (!state) return null;
  const { points, count } = state;
  state.t += dt;

  const px = clamp01(pointerX);
  const py = clamp01(pointerY);

  const t = state.t;
  for (let i = 0; i < count; i++) {
    const o = i * 6;
    let x = points[o + 0];
    let y = points[o + 1];
    let vx = points[o + 2];
    let vy = points[o + 3];
    const hue = points[o + 4];
    const phase = points[o + 5];

    const dx = px - x;
    const dy = py - y;
    const d2 = dx * dx + dy * dy + 0.0025;
    const attn = pull / d2;

    vx += dx * attn * dt;
    vy += dy * attn * dt;

    const w = drift;
    vx += Math.cos(phase + t * (0.6 + hue * 0.9)) * w * dt;
    vy += Math.sin(phase + t * (0.65 + hue * 0.85)) * w * dt;

    vx *= 0.987;
    vy *= 0.987;

    x += vx * dt;
    y += vy * dt;

    if (x < 0) {
      x = 0;
      vx = Math.abs(vx) * 0.55;
    } else if (x > 1) {
      x = 1;
      vx = -Math.abs(vx) * 0.55;
    }

    if (y < 0) {
      y = 0;
      vy = Math.abs(vy) * 0.55;
    } else if (y > 1) {
      y = 1;
      vy = -Math.abs(vy) * 0.55;
    }

    points[o + 0] = x;
    points[o + 1] = y;
    points[o + 2] = vx;
    points[o + 3] = vy;
    points[o + 4] = hue;
    points[o + 5] = phase;
  }

  return points;
}

self.onmessage = (ev) => {
  const msg = ev.data;
  if (!msg || typeof msg !== "object") return;

  if (msg.type === "init") {
    reseed(msg.seed ?? 1, msg.count ?? 64);
    self.postMessage({ type: "ready" });
    return;
  }

  if (msg.type === "reseed") {
    reseed(msg.seed ?? 1, state?.count ?? 64);
    return;
  }

  if (msg.type === "tick") {
    if (!state) return;
    const points = step(
      msg.dt ?? 0.016,
      msg.pointerX ?? 0.5,
      msg.pointerY ?? 0.5,
      msg.pull ?? 0.003,
      msg.drift ?? 0.004
    );
    if (!points) return;
    self.postMessage({
      type: "points",
      points,
    });
  }
};

