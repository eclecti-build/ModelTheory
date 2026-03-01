/* eslint-disable no-restricted-globals */

let w = 0;
let h = 0;
let n = 0;

let u = null;
let v = null;
let u2 = null;
let v2 = null;

let Du = 1.0;
let Dv = 0.5;
let F = 0.0367;
let K = 0.0649;

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function idx(x, y) {
  return x + y * w;
}

function seed() {
  u.fill(1);
  v.fill(0);
  const cx = (w / 2) | 0;
  const cy = (h / 2) | 0;
  const r = Math.max(6, Math.min(w, h) * 0.04);
  for (let yy = -r; yy <= r; yy++) {
    for (let xx = -r; xx <= r; xx++) {
      const x = cx + xx;
      const y = cy + yy;
      if (x < 0 || x >= w || y < 0 || y >= h) continue;
      const d = Math.hypot(xx, yy);
      if (d > r) continue;
      const i = idx(x, y);
      v[i] = 1;
      u[i] = 0;
    }
  }
}

function setPreset(name) {
  if (name === "cells") {
    F = 0.0305;
    K = 0.062;
    Du = 1.0;
    Dv = 0.5;
    return;
  }
  if (name === "coral") {
    F = 0.0545;
    K = 0.062;
    Du = 1.0;
    Dv = 0.52;
    return;
  }
  if (name === "ink") {
    F = 0.020;
    K = 0.050;
    Du = 0.98;
    Dv = 0.46;
    return;
  }

  // moss default
  F = 0.0367;
  K = 0.0649;
  Du = 1.0;
  Dv = 0.5;
}

function lap(a, x, y) {
  const xm = x > 0 ? x - 1 : x;
  const xp = x < w - 1 ? x + 1 : x;
  const ym = y > 0 ? y - 1 : y;
  const yp = y < h - 1 ? y + 1 : y;

  const c = a[idx(x, y)];
  const n0 = a[idx(x, ym)];
  const s0 = a[idx(x, yp)];
  const w0 = a[idx(xm, y)];
  const e0 = a[idx(xp, y)];

  const nw = a[idx(xm, ym)];
  const ne = a[idx(xp, ym)];
  const sw = a[idx(xm, yp)];
  const se = a[idx(xp, yp)];

  return (
    -c +
    (n0 + s0 + w0 + e0) * 0.2 +
    (nw + ne + sw + se) * 0.05
  );
}

function step(steps) {
  for (let s = 0; s < steps; s++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = idx(x, y);
        const uu = u[i];
        const vv = v[i];
        const uvv = uu * vv * vv;

        const du = Du * lap(u, x, y) - uvv + F * (1 - uu);
        const dv = Dv * lap(v, x, y) + uvv - (K + F) * vv;

        u2[i] = clamp01(uu + du);
        v2[i] = clamp01(vv + dv);
      }
    }

    const tu = u;
    u = u2;
    u2 = tu;
    const tv = v;
    v = v2;
    v2 = tv;
  }
}

function paint(px, py, radius, strength, mode) {
  const r = Math.max(1, radius | 0);
  const r2 = r * r;
  const x0 = Math.max(0, (px - r) | 0);
  const x1 = Math.min(w - 1, (px + r) | 0);
  const y0 = Math.max(0, (py - r) | 0);
  const y1 = Math.min(h - 1, (py + r) | 0);

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - px;
      const dy = y - py;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      const t = 1 - d2 / r2;
      const amt = strength * t;
      const i = idx(x, y);

      if (mode === "erase") {
        v[i] = clamp01(v[i] - amt);
        u[i] = clamp01(u[i] + amt * 0.6);
        continue;
      }

      // paint: add v, reduce u
      v[i] = clamp01(v[i] + amt);
      u[i] = clamp01(u[i] - amt * 0.35);
    }
  }
}

function frameBuffer() {
  const pixels = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const t0 = v[i];
    const t = t0 < 0 ? 0 : t0 > 1 ? 1 : t0;
    const a = Math.pow(t, 0.55);

    const r = 10 + 220 * a;
    const g = 20 + 180 * Math.sqrt(a);
    const b = 40 + 170 * (1 - a * 0.9);

    const o = i * 4;
    pixels[o + 0] = r | 0;
    pixels[o + 1] = g | 0;
    pixels[o + 2] = b | 0;
    pixels[o + 3] = 255;
  }
  return pixels.buffer;
}

self.onmessage = (ev) => {
  const msg = ev.data;
  if (!msg || typeof msg.type !== "string") return;

  if (msg.type === "init") {
    w = msg.w | 0;
    h = msg.h | 0;
    n = w * h;
    u = new Float32Array(n);
    v = new Float32Array(n);
    u2 = new Float32Array(n);
    v2 = new Float32Array(n);
    setPreset(msg.preset || "moss");
    seed();
    self.postMessage({ type: "inited", w, h, preset: msg.preset || "moss" });
    return;
  }

  if (msg.type === "preset") {
    setPreset(msg.name || "moss");
    seed();
    self.postMessage({ type: "preset", name: msg.name || "moss" });
    return;
  }

  if (msg.type === "reset") {
    seed();
    self.postMessage({ type: "reset" });
    return;
  }

  if (msg.type === "paint") {
    if (!u || !v) return;
    paint(msg.x, msg.y, msg.radius, msg.strength, msg.mode || "paint");
    return;
  }

  if (msg.type === "step") {
    if (!u || !v) return;
    const steps = Math.max(1, Math.min(40, msg.steps | 0));
    step(steps);
    const buffer = frameBuffer();
    self.postMessage({ type: "frame", w, h, buffer }, [buffer]);
    return;
  }
};
