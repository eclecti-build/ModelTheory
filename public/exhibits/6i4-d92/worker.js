function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function newMatrix(n) {
  return new Uint8Array(n * n);
}

function idx(n, i, j) {
  return i * n + j;
}

function setM(m, n, i, j, v) {
  m[idx(n, i, j)] = v ? 1 : 0;
}

function getM(m, n, i, j) {
  return m[idx(n, i, j)] ? 1 : 0;
}

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = arr[i];
    arr[i] = arr[j];
    arr[j] = t;
  }
  return arr;
}

function buildDiagonal(n, reflexive) {
  const m = newMatrix(n);
  for (let i = 0; i < n; i++) setM(m, n, i, i, reflexive);
  return m;
}

function buildTotalOrder(n, rng, reflexive) {
  const p = new Array(n);
  for (let i = 0; i < n; i++) p[i] = i;
  shuffle(p, rng);
  const pos = new Array(n);
  for (let i = 0; i < n; i++) pos[p[i]] = i;

  const m = newMatrix(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) {
        setM(m, n, i, j, reflexive);
      } else {
        setM(m, n, i, j, pos[i] < pos[j]);
      }
    }
  }
  return m;
}

function buildEquivalence(n, rng) {
  const m = newMatrix(n);
  const k = Math.max(1, Math.min(n, 2 + Math.floor(rng() * 6)));
  const cls = new Array(n);
  for (let i = 0; i < n; i++) cls[i] = Math.floor(rng() * k);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      setM(m, n, i, j, cls[i] === cls[j]);
    }
  }
  return m;
}

function transitiveClosure(m, n) {
  const out = m;
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      if (!getM(out, n, i, k)) continue;
      const ik = idx(n, i, k);
      for (let j = 0; j < n; j++) {
        if (out[idx(n, k, j)] && !out[idx(n, i, j)]) {
          out[idx(n, i, j)] = 1;
        }
      }
      if (!out[ik]) out[ik] = 1;
    }
  }
  return out;
}

function buildPoset(n, rng, reflexive) {
  const m = newMatrix(n);
  const p = 0.09 + rng() * 0.08;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (rng() < p) setM(m, n, i, j, 1);
    }
  }
  transitiveClosure(m, n);
  for (let i = 0; i < n; i++) setM(m, n, i, i, reflexive);
  return m;
}

function buildTournament(n, rng) {
  const m = newMatrix(n);
  for (let i = 0; i < n; i++) setM(m, n, i, i, 0);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = rng() < 0.5 ? 1 : 0;
      setM(m, n, i, j, a);
      setM(m, n, j, i, 1 - a);
    }
  }
  return m;
}

function buildRandomRelation(n, rng, reflexive) {
  const m = newMatrix(n);
  const p = 0.12 + rng() * 0.18;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) {
        setM(m, n, i, j, reflexive);
      } else {
        setM(m, n, i, j, rng() < p);
      }
    }
  }
  return m;
}

function enforceReflexive(m, n, reflexive) {
  for (let i = 0; i < n; i++) setM(m, n, i, i, reflexive);
}

function enforceSymmetric(m, n) {
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const v = getM(m, n, i, j) || getM(m, n, j, i);
      setM(m, n, i, j, v);
      setM(m, n, j, i, v);
    }
  }
}

function enforceAntisymmetric(m, n, rng) {
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = getM(m, n, i, j);
      const b = getM(m, n, j, i);
      if (a && b) {
        if (rng() < 0.5) setM(m, n, i, j, 0);
        else setM(m, n, j, i, 0);
      }
    }
  }
}

function enforceTotal(m, n, rng, symmetric, antisymmetric) {
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = getM(m, n, i, j);
      const b = getM(m, n, j, i);
      if (symmetric) {
        setM(m, n, i, j, 1);
        setM(m, n, j, i, 1);
        continue;
      }
      if (antisymmetric) {
        if (!a && !b) {
          if (rng() < 0.5) setM(m, n, i, j, 1);
          else setM(m, n, j, i, 1);
        } else if (a && b) {
          if (rng() < 0.5) setM(m, n, i, j, 0);
          else setM(m, n, j, i, 0);
        }
        continue;
      }
      if (!a && !b) {
        if (rng() < 0.5) setM(m, n, i, j, 1);
        else setM(m, n, j, i, 1);
      }
    }
  }
}

function buildFunctional(n, rng, { symmetric, reflexive, transitive }) {
  const m = newMatrix(n);

  if (symmetric) {
    const unused = [];
    for (let i = 0; i < n; i++) unused.push(i);
    shuffle(unused, rng);
    while (unused.length) {
      const a = unused.pop();
      if (unused.length && rng() < 0.55) {
        const b = unused.pop();
        setM(m, n, a, b, 1);
        setM(m, n, b, a, 1);
      } else {
        setM(m, n, a, a, 1);
      }
    }
  } else {
    for (let i = 0; i < n; i++) {
      const j = Math.floor(rng() * n);
      setM(m, n, i, j, 1);
    }
  }

  if (transitive) {
    // Push toward idempotent: f(f(x)) = f(x)
    const f = new Array(n);
    for (let i = 0; i < n; i++) {
      let j = 0;
      for (let k = 0; k < n; k++) if (getM(m, n, i, k)) j = k;
      f[i] = j;
    }
    for (let i = 0; i < n; i++) f[i] = f[f[i]];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) setM(m, n, i, j, 0);
      setM(m, n, i, f[i], 1);
    }
  }

  if (reflexive) {
    // If reflexive is demanded, functional forces identity.
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) setM(m, n, i, j, 0);
      setM(m, n, i, i, 1);
    }
  } else {
    for (let i = 0; i < n; i++) setM(m, n, i, i, 0);
  }

  return m;
}

function componentsUndirected(m, n) {
  const seen = new Uint8Array(n);
  let comps = 0;
  const q = new Array(n);
  for (let s = 0; s < n; s++) {
    if (seen[s]) continue;
    comps++;
    seen[s] = 1;
    q.length = 0;
    q.push(s);
    while (q.length) {
      const v = q.pop();
      for (let u = 0; u < n; u++) {
        if (u === v) continue;
        if (seen[u]) continue;
        if (getM(m, n, v, u) || getM(m, n, u, v)) {
          seen[u] = 1;
          q.push(u);
        }
      }
    }
  }
  return comps;
}

function computeStats(m, n, seed) {
  let loops = 0;
  let edges = 0;
  let mutualPairs = 0;

  for (let i = 0; i < n; i++) {
    if (getM(m, n, i, i)) loops++;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      if (getM(m, n, i, j)) edges++;
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (getM(m, n, i, j) && getM(m, n, j, i)) mutualPairs++;
    }
  }

  const density = n <= 1 ? 0 : edges / (n * (n - 1));
  const components = componentsUndirected(m, n);

  return {
    n,
    seed: seed >>> 0,
    loops,
    edges,
    density: clamp01(density),
    mutualPairs,
    components,
  };
}

function pickKind(axioms) {
  if (axioms.symmetric && axioms.antisymmetric) return "diagonal";
  if (axioms.transitive && axioms.total && axioms.antisymmetric) return "order";
  if (axioms.symmetric && axioms.transitive && axioms.reflexive) return "equivalence";
  if (axioms.functional) return "function";
  if (axioms.transitive && axioms.antisymmetric) return "poset";
  if (axioms.total) return "total";
  return "relation";
}

function generateWorld(config) {
  const n = Math.max(4, Math.min(64, (config?.n ?? 24) | 0));
  const seed = (config?.seed ?? 0) >>> 0;
  const axioms = config?.axioms || {};
  const reflexive = !!axioms.reflexive;
  const symmetric = !!axioms.symmetric;
  const antisymmetric = !!axioms.antisymmetric;
  const transitive = !!axioms.transitive;
  const total = !!axioms.total;
  const functional = !!axioms.functional;

  const rng = mulberry32(seed ^ 0xa341316c);
  const kind = pickKind({ reflexive, symmetric, antisymmetric, transitive, total, functional });

  /** @type {Uint8Array} */
  let m;
  const conflicts = [];

  if (kind === "diagonal") {
    m = buildDiagonal(n, reflexive);
    if (total) conflicts.push("total");
    if (functional && !reflexive) conflicts.push("functional");
  } else if (kind === "order") {
    m = buildTotalOrder(n, rng, reflexive);
    if (symmetric) conflicts.push("symmetric");
    if (functional && !reflexive) conflicts.push("functional");
  } else if (kind === "equivalence") {
    m = buildEquivalence(n, rng);
    if (!reflexive) {
      // Reflexive is part of equivalence. If user unticks it, we drop loops.
      enforceReflexive(m, n, false);
    }
    if (antisymmetric) conflicts.push("antisymmetric");
    if (functional && !reflexive) conflicts.push("functional");
  } else if (kind === "function") {
    m = buildFunctional(n, rng, { symmetric, reflexive, transitive });
    if (total) conflicts.push("total");
    if (antisymmetric && symmetric) conflicts.push("antisymmetric");
  } else if (kind === "poset") {
    m = buildPoset(n, rng, reflexive);
    if (total) {
      // total + poset wants an order
      m = buildTotalOrder(n, rng, reflexive);
    }
    if (symmetric) conflicts.push("symmetric");
    if (functional && !reflexive) conflicts.push("functional");
  } else if (kind === "total") {
    m = buildTournament(n, rng);
    if (reflexive) enforceReflexive(m, n, true);
  } else {
    m = buildRandomRelation(n, rng, reflexive);
  }

  // Apply remaining constraints in a gentle order.
  if (kind !== "function" && functional) {
    m = buildFunctional(n, rng, { symmetric, reflexive, transitive });
  } else {
    if (symmetric && kind !== "order" && kind !== "poset") enforceSymmetric(m, n);
    if (total && kind !== "order" && kind !== "equivalence" && kind !== "function") {
      enforceTotal(m, n, rng, symmetric, antisymmetric);
    }
    if (transitive && kind !== "order" && kind !== "poset" && kind !== "equivalence") {
      transitiveClosure(m, n);
    }
    if (antisymmetric && kind !== "order" && kind !== "poset" && kind !== "diagonal") {
      enforceAntisymmetric(m, n, rng);
    }
    enforceReflexive(m, n, reflexive);
  }

  const stats = computeStats(m, n, seed);
  stats.kind =
    kind === "diagonal"
      ? "diagonal"
      : kind === "order"
        ? "order"
        : kind === "equivalence"
          ? "equivalence"
          : kind === "function"
            ? "function"
            : kind === "poset"
              ? "poset"
              : kind === "total"
                ? "total"
                : "relation";
  if (conflicts.length) stats.conflicts = conflicts.slice(0, 4);

  return { n, seed, matrix: m, stats };
}

self.onmessage = (ev) => {
  const msg = ev.data;
  if (!msg || typeof msg !== "object") return;
  if (msg.type === "generate") {
    const config = msg.config || {};
    const { n, matrix, stats } = generateWorld(config);
    const buf = matrix.buffer;
    self.postMessage({ type: "world", n, matrix: buf, stats }, [buf]);
  }
};
