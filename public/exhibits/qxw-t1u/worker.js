/* eslint-disable no-restricted-globals */
(() => {
  function nowMs() {
    return typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
  }

  function popcount32(x) {
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }

  function* bits(x) {
    while (x) {
      const lsb = x & -x;
      const i = 31 - Math.clz32(lsb);
      yield i;
      x ^= lsb;
    }
  }

  function buildPairs(n) {
    const pairs = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([i, j]);
    return pairs;
  }

  function graphFromMask(n, pairs, mask) {
    const adj = new Uint32Array(n);
    for (let e = 0; e < pairs.length; e++) {
      if (((mask >>> e) & 1) === 0) continue;
      const [i, j] = pairs[e];
      adj[i] |= 1 << j;
      adj[j] |= 1 << i;
    }
    return adj;
  }

  function hasTriangle(n, pairs, mask, adj) {
    for (let e = 0; e < pairs.length; e++) {
      if (((mask >>> e) & 1) === 0) continue;
      const [i, j] = pairs[e];
      if ((adj[i] & adj[j]) !== 0) return true;
    }
    return false;
  }

  function isTriangleFree(n, pairs, mask, adj) {
    return !hasTriangle(n, pairs, mask, adj);
  }

  function hasNoIsolated(n, adj) {
    for (let i = 0; i < n; i++) if (adj[i] === 0) return false;
    return true;
  }

  function hasAnIsolated(n, adj) {
    for (let i = 0; i < n; i++) if (adj[i] === 0) return true;
    return false;
  }

  function hasDominating(n, adj) {
    const all = (1 << n) - 1;
    for (let i = 0; i < n; i++) {
      const need = all ^ (1 << i);
      if (adj[i] === need) return true;
    }
    return false;
  }

  function hasExactlyOneDominating(n, adj) {
    const all = (1 << n) - 1;
    let c = 0;
    for (let i = 0; i < n; i++) {
      const need = all ^ (1 << i);
      if (adj[i] === need) c++;
      if (c > 1) return false;
    }
    return c === 1;
  }

  function allDegreeOne(n, adj) {
    if (n % 2 === 1) return false;
    for (let i = 0; i < n; i++) if (popcount32(adj[i]) !== 1) return false;
    return true;
  }

  function everyEdgeInTriangle(n, pairs, mask, adj) {
    for (let e = 0; e < pairs.length; e++) {
      if (((mask >>> e) & 1) === 0) continue;
      const [i, j] = pairs[e];
      if ((adj[i] & adj[j]) === 0) return false;
    }
    return true;
  }

  function twoStepCover(n, adj) {
    for (let x = 0; x < n; x++) {
      for (let z = 0; z < n; z++) {
        if ((adj[x] & adj[z]) === 0) return false;
      }
    }
    return true;
  }

  function isK4Free(n, adj) {
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (((adj[i] >>> j) & 1) === 0) continue;
        const common = adj[i] & adj[j];
        for (const k of bits(common)) {
          if (k <= j) continue;
          const common2 = common & adj[k];
          for (const l of bits(common2)) {
            if (l > k) return false;
          }
        }
      }
    }
    return true;
  }

  function has4Cycle(n, adj) {
    for (let a = 0; a < n; a++) {
      const na = adj[a];
      for (const b of bits(na)) {
        if (b === a) continue;
        const nb = adj[b] & ~(1 << a);
        for (const c of bits(nb)) {
          if (c === a || c === b) continue;
          const nc = adj[c] & ~((1 << b) | (1 << a));
          for (const d of bits(nc)) {
            if (d === a || d === b || d === c) continue;
            if (((adj[d] >>> a) & 1) === 1) return true;
          }
        }
      }
    }
    return false;
  }

  const CHECKS = {
    triangleFree: ({ n, pairs, mask, adj }) => isTriangleFree(n, pairs, mask, adj),
    noIsolated: ({ n, adj }) => hasNoIsolated(n, adj),
    hasIsolated: ({ n, adj }) => hasAnIsolated(n, adj),
    dominating: ({ n, adj }) => hasDominating(n, adj),
    exactlyOneDominating: ({ n, adj }) => hasExactlyOneDominating(n, adj),
    k4Free: ({ n, adj }) => isK4Free(n, adj),
    has4Cycle: ({ n, adj }) => has4Cycle(n, adj),
    matching: ({ n, adj }) => allDegreeOne(n, adj),
    everyEdgeInTriangle: ({ n, pairs, mask, adj }) => everyEdgeInTriangle(n, pairs, mask, adj),
    twoStep: ({ n, adj }) => twoStepCover(n, adj),
  };

  let currentToken = 0;

  self.onmessage = (ev) => {
    const msg = ev.data;
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "cancel") {
      currentToken = msg.token;
      return;
    }

    if (msg.type !== "search") return;
    const token = msg.token >>> 0;
    currentToken = token;

    const n = msg.n | 0;
    const effortMs = Math.max(50, msg.effortMs | 0);
    const want = Array.isArray(msg.constraints) ? msg.constraints : [];

    const pairs = buildPairs(n);
    const m = pairs.length;
    const total = 2 ** m;

    const start = nowMs();
    const tEnd = start + effortMs;

    let checked = 0;
    let lastProgressAt = start;
    let bestSeen = null;

    for (let mask = 0; mask < total; mask++) {
      if (currentToken !== token) {
        self.postMessage({ type: "cancelled", token, checked, total });
        return;
      }
      const t = nowMs();
      if (t > tEnd) {
        self.postMessage({ type: "timeout", token, checked, total });
        return;
      }

      const adj = graphFromMask(n, pairs, mask);

      let ok = true;
      for (let i = 0; i < want.length; i++) {
        const id = want[i];
        const fn = CHECKS[id];
        if (!fn) continue;
        if (!fn({ n, pairs, mask, adj })) {
          ok = false;
          break;
        }
      }

      checked++;

      if (ok) {
        const edges = [];
        for (let e = 0; e < pairs.length; e++) {
          if (((mask >>> e) & 1) === 1) edges.push(pairs[e]);
        }
        self.postMessage({
          type: "found",
          token,
          n,
          checked,
          total,
          edges,
          adj: Array.from(adj),
        });
        return;
      }

      if (t - lastProgressAt > 120) {
        lastProgressAt = t;
        self.postMessage({ type: "progress", token, checked, total });
      }
    }

    self.postMessage({ type: "exhausted", token, checked, total, bestSeen });
  };
})();

