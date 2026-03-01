/* eslint-disable no-restricted-globals */
(() => {
  /** @type {Uint8Array | null} */
  let edges = null; // upper triangle
  /** @type {number} */
  let n = 12;

  let running = true;
  let seed = ((Math.random() * 1e9) | 0) >>> 0;
  let step = 0;
  let temp = 0.7;

  const cfg = {
    triangleFree: true,
    squareFree: false,
    connected: true,
    regular: false,
    k: 3,
    weights: {
      tri: 20,
      sq: 12,
      deg: 1,
      cmp: 30,
    },
  };

  function xorshift32(x) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return x >>> 0;
  }

  function rand01() {
    seed = xorshift32(seed);
    return seed / 4294967296;
  }

  function edgeCount(nn) {
    return (nn * (nn - 1)) / 2;
  }

  function idxOf(i, j, nn) {
    if (i === j) return -1;
    if (i > j) {
      const t = i;
      i = j;
      j = t;
    }
    const base = (i * (2 * nn - i - 1)) / 2;
    return base + (j - i - 1);
  }

  function getEdge(i, j) {
    if (i === j) return 0;
    const idx = idxOf(i, j, n);
    return edges[idx];
  }

  function flipEdge(i, j) {
    const idx = idxOf(i, j, n);
    edges[idx] = edges[idx] ? 0 : 1;
  }

  function setEdge(i, j, v) {
    const idx = idxOf(i, j, n);
    edges[idx] = v ? 1 : 0;
  }

  function randomizeEdges(density = 0.35) {
    edges = new Uint8Array(edgeCount(n));
    for (let i = 0; i < edges.length; i++) edges[i] = rand01() < density ? 1 : 0;
    for (let i = 0; i < n; i++) setEdge(i, i, 0);
  }

  function degrees() {
    const deg = new Int16Array(n);
    let k = 0;
    for (let i = 0; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const e = edges[k++];
        if (e) {
          deg[i]++;
          deg[j]++;
        }
      }
    }
    return deg;
  }

  function countTriangles() {
    let tri = 0;
    for (let i = 0; i < n - 2; i++) {
      for (let j = i + 1; j < n - 1; j++) {
        if (!getEdge(i, j)) continue;
        for (let k = j + 1; k < n; k++) {
          if (getEdge(i, k) && getEdge(j, k)) tri++;
        }
      }
    }
    return tri;
  }

  function countSquares() {
    // Uses: squares = (1/2) * sum_{i<j} C(|N(i)∩N(j)|, 2)
    let accum = 0;
    for (let i = 0; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        let common = 0;
        for (let k = 0; k < n; k++) {
          if (k === i || k === j) continue;
          if (getEdge(i, k) && getEdge(j, k)) common++;
        }
        if (common >= 2) accum += (common * (common - 1)) / 2;
      }
    }
    return Math.floor(accum / 2);
  }

  function componentCount() {
    const seen = new Uint8Array(n);
    let comps = 0;
    const q = new Int16Array(n);
    for (let s = 0; s < n; s++) {
      if (seen[s]) continue;
      comps++;
      let qh = 0;
      let qt = 0;
      q[qt++] = s;
      seen[s] = 1;
      while (qh < qt) {
        const v = q[qh++];
        for (let u = 0; u < n; u++) {
          if (u === v) continue;
          if (seen[u]) continue;
          if (getEdge(v, u)) {
            seen[u] = 1;
            q[qt++] = u;
          }
        }
      }
    }
    return comps;
  }

  function score() {
    const deg = degrees();
    const tri = cfg.triangleFree ? countTriangles() : 0;
    const sq = cfg.squareFree ? countSquares() : 0;
    const cmp = cfg.connected ? Math.max(0, componentCount() - 1) : 0;
    let degPenalty = 0;
    if (cfg.regular) {
      const kk = cfg.k | 0;
      for (let i = 0; i < deg.length; i++) degPenalty += Math.abs(deg[i] - kk);
    }
    const total =
      cfg.weights.tri * tri +
      cfg.weights.sq * sq +
      cfg.weights.cmp * cmp +
      cfg.weights.deg * degPenalty;
    return { total, tri, sq, cmp, deg: degPenalty };
  }

  function bestFlipSample(sampleSize = 42) {
    const cur = score();
    const m = edges.length;
    let bestTotal = cur.total;
    let bestIdx = -1;
    for (let s = 0; s < sampleSize; s++) {
      const idx = (rand01() * m) | 0;
      edges[idx] ^= 1;
      const sc = score();
      edges[idx] ^= 1;
      if (sc.total < bestTotal) {
        bestTotal = sc.total;
        bestIdx = idx;
        if (bestTotal === 0) break;
      }
    }
    return { cur, bestIdx, bestTotal };
  }

  function flipByIndex(idx) {
    edges[idx] ^= 1;
  }

  function annealStep() {
    const picked = bestFlipSample();
    if (picked.bestIdx === -1) {
      // No improvement found in sample, allow a random flip sometimes.
      if (rand01() < 0.08) flipByIndex((rand01() * edges.length) | 0);
      return picked.cur;
    }
    const delta = picked.bestTotal - picked.cur.total;
    if (delta <= 0) {
      flipByIndex(picked.bestIdx);
      return score();
    }
    const prob = Math.exp(-delta / Math.max(0.001, temp));
    if (rand01() < prob) {
      flipByIndex(picked.bestIdx);
      return score();
    }
    return picked.cur;
  }

  function postUpdate(sc) {
    const payload = new Uint8Array(edges); // small copy, keep worker ownership
    postMessage(
      {
        type: "tick",
        n,
        seed,
        step,
        running,
        temp,
        score: sc.total,
        breakdown: { tri: sc.tri, sq: sc.sq, deg: sc.deg, cmp: sc.cmp },
        edges: payload.buffer,
      },
      [payload.buffer]
    );
  }

  function loop() {
    if (!edges) randomizeEdges();
    if (running) {
      // Burst a bit, then yield.
      const burst = 70;
      let sc = score();
      for (let i = 0; i < burst; i++) {
        step++;
        sc = annealStep();
        temp = Math.max(0.03, temp * 0.9992);
        if (sc.total === 0 && rand01() < 0.2) break;
      }
      if ((step % 6) === 0 || sc.total === 0) postUpdate(sc);
    } else {
      if ((step % 30) === 0) postUpdate(score());
      step++;
    }
    setTimeout(loop, 0);
  }

  onmessage = (ev) => {
    const msg = ev.data || {};
    if (msg.type === "config") {
      n = Math.max(6, Math.min(22, msg.n | 0));
      cfg.triangleFree = !!msg.triangleFree;
      cfg.squareFree = !!msg.squareFree;
      cfg.connected = !!msg.connected;
      cfg.regular = !!msg.regular;
      cfg.k = Math.max(0, Math.min(n - 1, msg.k | 0));
      if (msg.weights) {
        cfg.weights.tri = Math.max(0, msg.weights.tri | 0);
        cfg.weights.sq = Math.max(0, msg.weights.sq | 0);
        cfg.weights.deg = Math.max(0, msg.weights.deg | 0);
        cfg.weights.cmp = Math.max(0, msg.weights.cmp | 0);
      }
      if (typeof msg.seed === "number") seed = msg.seed >>> 0;
      temp = 0.7;
      step = 0;
      randomizeEdges(0.3 + 0.25 * rand01());
      postUpdate(score());
      return;
    }
    if (msg.type === "run") {
      running = !!msg.running;
      postMessage({ type: "running", running });
      return;
    }
    if (msg.type === "shake") {
      temp = 0.9;
      randomizeEdges(0.25 + 0.4 * rand01());
      postUpdate(score());
      return;
    }
    if (msg.type === "seed") {
      seed = (msg.seed >>> 0) || seed;
      temp = 0.7;
      randomizeEdges(0.3 + 0.25 * rand01());
      postUpdate(score());
      return;
    }
    if (msg.type === "forceEdge") {
      const i = msg.i | 0;
      const j = msg.j | 0;
      if (i >= 0 && j >= 0 && i < n && j < n && i !== j) {
        if (typeof msg.v === "number") setEdge(i, j, msg.v ? 1 : 0);
        else flipEdge(i, j);
        temp = Math.min(1.2, temp + 0.18);
        postUpdate(score());
      }
    }
  };

  loop();
})();
