function hash32(n) {
  n |= 0;
  n = (n + 0x7ed55d16) + (n << 12);
  n = (n ^ 0xc761c23c) ^ (n >>> 19);
  n = (n + 0x165667b1) + (n << 5);
  n = (n + 0xd3a2646c) ^ (n << 9);
  n = (n + 0xfd7046c5) + (n << 3);
  n = (n ^ 0xb55a4f09) ^ (n >>> 16);
  return n >>> 0;
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = hash32(s);
    return (s >>> 0) / 4294967296;
  };
}

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function genStructure({ n, density, seed, k }) {
  const r = rng(seed);
  const p = clamp01(density / 100);

  const R = new Uint8Array(n * n);
  const P = new Uint8Array(n);

  if (k.symmetric) {
    for (let i = 0; i < n; i++) {
      for (let j = i; j < n; j++) {
        const v = r() < p ? 1 : 0;
        R[i * n + j] = v;
        R[j * n + i] = v;
      }
    }
  } else {
    for (let i = 0; i < n * n; i++) R[i] = r() < p ? 1 : 0;
  }

  if (k.irreflexive) {
    for (let i = 0; i < n; i++) R[i * n + i] = 0;
  }

  if (k.totalOut) {
    for (let i = 0; i < n; i++) {
      let ok = 0;
      const row = i * n;
      for (let j = 0; j < n; j++) ok |= R[row + j];
      if (!ok) {
        const j = Math.floor(r() * n);
        R[row + j] = 1;
        if (k.symmetric) R[j * n + i] = 1;
      }
    }
  }

  for (let i = 0; i < n; i++) P[i] = r() < 0.28 ? 1 : 0;
  if (k.pNonempty) {
    let any = 0;
    for (let i = 0; i < n; i++) any |= P[i];
    if (!any) P[Math.floor(r() * n)] = 1;
  }

  return { n, R, P };
}

function satChain({ n, R, P, prefix }) {
  const k = prefix.length;
  const asg = new Int16Array(k);

  const Rxy = (x, y) => R[x * n + y] === 1;

  function rec(i) {
    if (i === k) return P[asg[k - 1]] === 1;
    const q = prefix[i];

    if (q === "A") {
      for (let v = 0; v < n; v++) {
        if (i > 0 && !Rxy(asg[i - 1], v)) return false;
        asg[i] = v;
        if (!rec(i + 1)) return false;
      }
      return true;
    }

    for (let v = 0; v < n; v++) {
      if (i > 0 && !Rxy(asg[i - 1], v)) continue;
      asg[i] = v;
      if (rec(i + 1)) return true;
    }
    return false;
  }

  const ok = rec(0);
  return ok;
}

function findTrail({ n, R, P, prefix }) {
  const k = prefix.length;
  const asg = new Int16Array(k);
  const Rxy = (x, y) => R[x * n + y] === 1;

  function satSuffix(i) {
    if (i === k) return P[asg[k - 1]] === 1;
    const q = prefix[i];

    if (q === "A") {
      for (let v = 0; v < n; v++) {
        if (i > 0 && !Rxy(asg[i - 1], v)) return false;
        asg[i] = v;
        if (!satSuffix(i + 1)) return false;
      }
      return true;
    }

    for (let v = 0; v < n; v++) {
      if (i > 0 && !Rxy(asg[i - 1], v)) continue;
      asg[i] = v;
      if (satSuffix(i + 1)) return true;
    }
    return false;
  }

  if (!satSuffix(0)) return null;

  for (let i = 0; i < k; i++) {
    const q = prefix[i];
    if (q === "A") {
      asg[i] = 0;
      if (i > 0 && !Rxy(asg[i - 1], asg[i])) return null;
      continue;
    }

    let picked = -1;
    for (let v = 0; v < n; v++) {
      if (i > 0 && !Rxy(asg[i - 1], v)) continue;
      asg[i] = v;
      if (satSuffix(i + 1)) {
        picked = v;
        break;
      }
    }
    if (picked < 0) return null;
  }

  return Array.from(asg);
}

let running = false;
let cfg = null;
let tries = 0;
let lastProgressAt = 0;

function step() {
  if (!running || !cfg) return;

  const t0 = performance.now();
  const budgetMs = 14;
  let localTries = 0;

  while (performance.now() - t0 < budgetMs) {
    localTries++;
    tries++;
    const seed = cfg.seedBase + tries;
    const s = genStructure({ n: cfg.n, density: cfg.density, seed, k: cfg.k });
    if (!satChain({ n: s.n, R: s.R, P: s.P, prefix: cfg.prefix })) continue;

    const trail = findTrail({ n: s.n, R: s.R, P: s.P, prefix: cfg.prefix }) || [];

    const edges = [];
    const maxEdges = 32;
    const r = rng(seed ^ 0x9e3779b9);

    for (let t = 0; t + 1 < trail.length && edges.length < maxEdges; t++) {
      edges.push([trail[t], trail[t + 1]]);
    }

    const attempts = 400;
    for (let a = 0; a < attempts && edges.length < maxEdges; a++) {
      const i = Math.floor(r() * s.n);
      const j = Math.floor(r() * s.n);
      if (s.R[i * s.n + j] !== 1) continue;
      edges.push([i, j]);
    }

    postMessage({
      type: "found",
      payload: {
        n: s.n,
        seed,
        edges,
        P: Array.from(s.P),
        prefix: cfg.prefix,
        trail,
        tries,
      },
    });

    running = false;
    return;
  }

  const now = performance.now();
  if (now - lastProgressAt > 250) {
    lastProgressAt = now;
    postMessage({ type: "progress", payload: { tries, dt: now - (cfg.startedAt || now) } });
  }

  setTimeout(step, 0);
}

self.onmessage = (ev) => {
  const msg = ev.data || {};
  if (msg.cmd === "start") {
    cfg = {
      n: msg.n,
      density: msg.density,
      prefix: msg.prefix,
      seedBase: msg.seedBase >>> 0,
      k: msg.k || { irreflexive: true, symmetric: false, totalOut: true, pNonempty: true },
      startedAt: performance.now(),
    };
    tries = 0;
    lastProgressAt = 0;
    running = true;
    postMessage({ type: "started", payload: { ok: true } });
    step();
    return;
  }

  if (msg.cmd === "stop") {
    running = false;
    cfg = null;
    postMessage({ type: "stopped", payload: { ok: true } });
  }
};

