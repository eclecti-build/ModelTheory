/* global self */

/** @typedef {{type:string}} Msg */

let n = 360;
let seed = 1;
let positions = new Float32Array(n * 2);
let vel = new Float32Array(n * 2);
let energy = 0.55;
let grain = 0.45;
let pointer = { x: 0.5, y: 0.5, down: false, quiet: false };
let activity = 0;
let last = Date.now();

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function rand() {
  seed = (1664525 * seed + 1013904223) >>> 0;
  return seed / 2 ** 32;
}

function initState() {
  positions = new Float32Array(n * 2);
  vel = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2;
    const r = 0.18 + 0.32 * Math.pow(rand(), 0.7);
    positions[i * 2 + 0] = 0.5 + Math.cos(a) * r;
    positions[i * 2 + 1] = 0.5 + Math.sin(a) * r;
    vel[i * 2 + 0] = (rand() - 0.5) * 0.002;
    vel[i * 2 + 1] = (rand() - 0.5) * 0.002;
  }
}

function step(dt) {
  const e = clamp01(energy);
  const g = clamp01(grain);
  const px = clamp01(pointer.x);
  const py = clamp01(pointer.y);
  const down = !!pointer.down;
  const quiet = !!pointer.quiet;

  const pull = lerp(0.6, 2.8, e);
  const noise = lerp(0.2, 1.6, g);
  const drag = lerp(0.982, 0.93, e);
  const stir = lerp(0.55, 1.75, e);

  let act = 0;
  for (let i = 0; i < n; i++) {
    const ix = i * 2 + 0;
    const iy = i * 2 + 1;

    let x = positions[ix];
    let y = positions[iy];
    let vx = vel[ix];
    let vy = vel[iy];

    const cx = 0.5 - x;
    const cy = 0.5 - y;
    vx += cx * 0.00035 * pull * dt;
    vy += cy * 0.00035 * pull * dt;

    const wx = (rand() - 0.5) * 0.0005 * noise * dt;
    const wy = (rand() - 0.5) * 0.0005 * noise * dt;
    vx += wx;
    vy += wy;

    if (down) {
      const dx = px - x;
      const dy = py - y;
      const d2 = dx * dx + dy * dy + 1e-5;
      const inv = 1 / d2;
      const s = (quiet ? -1 : 1) * 0.00105 * stir * dt;
      vx += dx * inv * s;
      vy += dy * inv * s;
    }

    vx *= drag;
    vy *= drag;

    x += vx * dt * 60;
    y += vy * dt * 60;

    if (x < 0) {
      x = 0;
      vx *= -0.7;
    } else if (x > 1) {
      x = 1;
      vx *= -0.7;
    }
    if (y < 0) {
      y = 0;
      vy *= -0.7;
    } else if (y > 1) {
      y = 1;
      vy *= -0.7;
    }

    positions[ix] = x;
    positions[iy] = y;
    vel[ix] = vx;
    vel[iy] = vy;

    act += Math.min(1, Math.hypot(vx, vy) * 260);
  }
  activity = act / n;
}

function publish() {
  const buf = positions.buffer.slice(0);
  self.postMessage({ type: "state", positions: buf, activity }, [buf]);
}

function loop() {
  const t = Date.now();
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  step(dt * 60);
  publish();
}

/** @param {MessageEvent<Msg & any>} ev */
self.onmessage = (ev) => {
  const msg = ev.data;
  if (!msg || typeof msg.type !== "string") return;
  if (msg.type === "init") {
    n = typeof msg.n === "number" ? Math.max(32, Math.min(1400, msg.n | 0)) : n;
    seed = typeof msg.seed === "number" ? msg.seed >>> 0 : 1;
    initState();
    last = Date.now();
    publish();
    return;
  }
  if (msg.type === "params") {
    if (typeof msg.energy === "number") energy = msg.energy;
    if (typeof msg.grain === "number") grain = msg.grain;
    if (msg.pointer && typeof msg.pointer === "object") pointer = msg.pointer;
    return;
  }
  if (msg.type === "resize") {
    return;
  }
};

initState();
publish();
self.setInterval(loop, 1000 / 30);
