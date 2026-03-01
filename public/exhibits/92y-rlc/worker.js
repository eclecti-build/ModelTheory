/* eslint-disable no-restricted-globals */
// Web Worker: force layout and simple dynamics.

let nodes = [];
let edges = [];
let bounds = { w: 800, h: 600, pad: 60 };
let params = {
  repel: 1200,
  spring: 0.045,
  springLen: 90,
  center: 0.010,
  damp: 0.86,
  maxV: 2.6,
};

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function tick(dt) {
  const n = nodes.length;
  if (!n) return;

  for (let i = 0; i < n; i++) {
    nodes[i].fx = 0;
    nodes[i].fy = 0;
  }

  // Repulsion
  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < n; j++) {
      const b = nodes[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const d2 = dx * dx + dy * dy + 0.0001;
      const inv = 1 / Math.sqrt(d2);
      const f = (params.repel / d2) * 0.6;
      const fx = dx * inv * f;
      const fy = dy * inv * f;
      a.fx += fx;
      a.fy += fy;
      b.fx -= fx;
      b.fy -= fy;
    }
  }

  // Springs on edges (treat directed as undirected for layout)
  for (let k = 0; k < edges.length; k++) {
    const e = edges[k];
    const a = nodes[e.a];
    const b = nodes[e.b];
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.sqrt(dx * dx + dy * dy) + 0.0001;
    const stretch = d - params.springLen;
    const f = params.spring * stretch;
    const fx = (dx / d) * f;
    const fy = (dy / d) * f;
    a.fx += fx;
    a.fy += fy;
    b.fx -= fx;
    b.fy -= fy;
  }

  // Gentle centering
  const cx = bounds.w * 0.5;
  const cy = bounds.h * 0.5;
  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    a.fx += (cx - a.x) * params.center;
    a.fy += (cy - a.y) * params.center;
  }

  // Integrate
  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    if (a.fixed) {
      a.vx = 0;
      a.vy = 0;
      continue;
    }
    a.vx = (a.vx + a.fx * dt) * params.damp;
    a.vy = (a.vy + a.fy * dt) * params.damp;
    a.vx = clamp(a.vx, -params.maxV, params.maxV);
    a.vy = clamp(a.vy, -params.maxV, params.maxV);
    a.x += a.vx * dt * 60;
    a.y += a.vy * dt * 60;

    const p = bounds.pad;
    a.x = clamp(a.x, p, bounds.w - p);
    a.y = clamp(a.y, p, bounds.h - p);
  }
}

self.onmessage = (ev) => {
  const msg = ev.data || {};
  if (msg.type === "init") {
    bounds = msg.bounds || bounds;
    params = { ...params, ...(msg.params || {}) };
    nodes = (msg.nodes || []).map((n) => ({
      x: n.x,
      y: n.y,
      vx: n.vx || 0,
      vy: n.vy || 0,
      fx: 0,
      fy: 0,
      fixed: !!n.fixed,
    }));
    edges = (msg.edges || []).map((e) => ({ a: e.a, b: e.b }));
    return;
  }

  if (msg.type === "sync") {
    if (msg.bounds) bounds = msg.bounds;
    if (msg.params) params = { ...params, ...msg.params };
    if (Array.isArray(msg.nodes)) {
      nodes = msg.nodes.map((n) => ({
        x: n.x,
        y: n.y,
        vx: n.vx || 0,
        vy: n.vy || 0,
        fx: 0,
        fy: 0,
        fixed: !!n.fixed,
      }));
    }
    if (Array.isArray(msg.edges)) edges = msg.edges.map((e) => ({ a: e.a, b: e.b }));
    return;
  }

  if (msg.type === "step") {
    const dt = typeof msg.dt === "number" ? msg.dt : 1 / 60;
    tick(dt);
    self.postMessage({
      type: "state",
      nodes: nodes.map((n) => ({ x: n.x, y: n.y, vx: n.vx, vy: n.vy })),
    });
  }
};
