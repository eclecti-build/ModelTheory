/* eslint-disable no-restricted-globals */
(() => {
  "use strict";

  /** @param {number} seed */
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

  /** @param {number[]} xs */
  function hashInts(xs) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < xs.length; i++) {
      h ^= xs[i] >>> 0;
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  /** @param {number[][]} adj */
  function degrees(adj) {
    const n = adj.length;
    const d = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let s = 0;
      const row = adj[i];
      for (let j = 0; j < n; j++) s += row[j] ? 1 : 0;
      d[i] = s;
    }
    return d;
  }

  function multisetSignature(colors) {
    const m = new Map();
    for (let i = 0; i < colors.length; i++) {
      const c = colors[i];
      m.set(c, (m.get(c) || 0) + 1);
    }
    const keys = Array.from(m.keys()).sort((a, b) => a - b);
    const out = [];
    for (const k of keys) out.push(k, m.get(k));
    return out.join(",");
  }

  /** 1-WL / color refinement */
  function wlRefine(adj, iters) {
    const n = adj.length;
    const deg = degrees(adj);
    let colors = deg.slice();
    /** @type {number[][]} */
    const history = [colors.slice()];

    for (let it = 0; it < iters; it++) {
      const sigs = new Array(n);
      for (let i = 0; i < n; i++) {
        const neigh = [];
        for (let j = 0; j < n; j++) if (adj[i][j]) neigh.push(colors[j]);
        neigh.sort((a, b) => a - b);
        sigs[i] = [colors[i], hashInts(neigh), neigh.length];
      }
      // compress signatures to small ints
      const key = sigs.map((s) => s.join(":"));
      const uniq = Array.from(new Set(key)).sort();
      const map = new Map();
      for (let i = 0; i < uniq.length; i++) map.set(uniq[i], i);
      colors = key.map((k) => map.get(k));
      history.push(colors.slice());
    }
    return history;
  }

  /** exact isomorphism for n <= ~13 */
  function isIsomorphic(adjL, adjR) {
    const n = adjL.length;
    if (adjR.length !== n) return false;

    const degL = degrees(adjL);
    const degR = degrees(adjR);

    // degree partition
    /** @type {Map<number, number[]>} */
    const bucketR = new Map();
    for (let j = 0; j < n; j++) {
      const d = degR[j];
      if (!bucketR.has(d)) bucketR.set(d, []);
      bucketR.get(d).push(j);
    }
    for (const [d, list] of bucketR) {
      // shuffle for a little variability in search ordering
      list.sort((a, b) => a - b);
    }

    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => {
      const da = degL[a];
      const db = degL[b];
      if (da !== db) return db - da;
      // tie break by local signature
      let sa = 0, sb = 0;
      for (let k = 0; k < n; k++) {
        if (adjL[a][k]) sa += degL[k];
        if (adjL[b][k]) sb += degL[k];
      }
      return sb - sa;
    });

    const mapLtoR = new Array(n).fill(-1);
    const usedR = new Array(n).fill(false);

    function compatible(iL, jR) {
      // degree must match
      if (degL[iL] !== degR[jR]) return false;
      // adjacency to already-mapped vertices must match
      for (let t = 0; t < n; t++) {
        const kL = mapLtoR[t];
        if (kL === -1) continue;
        const edgeL = adjL[iL][t] ? 1 : 0;
        const edgeR = adjR[jR][kL] ? 1 : 0;
        if (edgeL !== edgeR) return false;
      }
      return true;
    }

    function dfs(pos) {
      if (pos === n) return true;
      const iL = order[pos];
      const d = degL[iL];
      const cand = bucketR.get(d) || [];
      for (let idx = 0; idx < cand.length; idx++) {
        const jR = cand[idx];
        if (usedR[jR]) continue;
        if (!compatible(iL, jR)) continue;
        usedR[jR] = true;
        mapLtoR[iL] = jR;
        if (dfs(pos + 1)) return true;
        mapLtoR[iL] = -1;
        usedR[jR] = false;
      }
      return false;
    }

    return dfs(0);
  }

  self.onmessage = (ev) => {
    const msg = ev.data || {};
    if (msg.type !== "analyze") return;
    const left = msg.left;
    const right = msg.right;
    const iters = typeof msg.iters === "number" ? msg.iters : 4;
    const seed = typeof msg.seed === "number" ? msg.seed : 1;
    const rand = mulberry32(seed);

    const wlL = wlRefine(left, iters);
    const wlR = wlRefine(right, iters);

    const sigL = wlL.map(multisetSignature);
    const sigR = wlR.map(multisetSignature);
    let wlDistinguishesAt = -1;
    for (let i = 0; i < Math.min(sigL.length, sigR.length); i++) {
      if (sigL[i] !== sigR[i]) {
        wlDistinguishesAt = i;
        break;
      }
    }

    // randomize slight delay so UI feels alive but not slow
    const jitter = 10 + Math.floor(rand() * 40);

    setTimeout(() => {
      const iso = isIsomorphic(left, right);
      self.postMessage({
        type: "analysis",
        wl: { signaturesLeft: sigL, signaturesRight: sigR, distinguishesAt: wlDistinguishesAt },
        colors: { left: wlL[wlL.length - 1], right: wlR[wlR.length - 1] },
        iso,
      });
    }, jitter);
  };
})();

