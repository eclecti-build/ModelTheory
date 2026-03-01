/* eslint-disable no-restricted-globals */
(() => {
  function clampInt(x, lo, hi) {
    return Math.max(lo, Math.min(hi, x | 0)) | 0;
  }

  function hashString(s) {
    let x = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      x ^= s.charCodeAt(i);
      x = Math.imul(x, 16777619);
    }
    return x >>> 0;
  }

  function xorshift32(seed) {
    let x = seed >>> 0;
    return () => {
      x ^= x << 13;
      x >>>= 0;
      x ^= x >>> 17;
      x >>>= 0;
      x ^= x << 5;
      x >>>= 0;
      return x >>> 0;
    };
  }

  function makeState(n) {
    return {
      n,
      edges: new Uint8Array(n * n),
      P: new Uint8Array(n),
      Q: new Uint8Array(n),
    };
  }

  function copyState(s) {
    const out = makeState(s.n);
    out.edges.set(s.edges);
    out.P.set(s.P);
    out.Q.set(s.Q);
    return out;
  }

  function idx(n, a, b) {
    return a * n + b;
  }

  function outDegree(s, a) {
    const n = s.n;
    let d = 0;
    const base = a * n;
    for (let b = 0; b < n; b++) d += s.edges[base + b];
    return d;
  }

  function inDegree(s, b) {
    const n = s.n;
    let d = 0;
    for (let a = 0; a < n; a++) d += s.edges[a * n + b];
    return d;
  }

  function normalize(s, c) {
    const n = s.n;
    if (c.reflexive) {
      for (let i = 0; i < n; i++) s.edges[idx(n, i, i)] = 1;
    }
    if (c.irreflexive) {
      for (let i = 0; i < n; i++) s.edges[idx(n, i, i)] = 0;
    }
    if (c.functional) {
      for (let a = 0; a < n; a++) {
        let seen = -1;
        for (let b = 0; b < n; b++) {
          const v = s.edges[idx(n, a, b)];
          if (!v) continue;
          if (seen === -1) seen = b;
          else s.edges[idx(n, a, b)] = 0;
        }
        if (seen === -1) {
          const pick = (a * 1103515245 + 12345) >>> 0;
          s.edges[idx(n, a, pick % n)] = 1;
        }
      }
    }
  }

  function has3Cycle(s) {
    const n = s.n;
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        if (a === b) continue;
        if (!s.edges[idx(n, a, b)]) continue;
        for (let c = 0; c < n; c++) {
          if (c === a || c === b) continue;
          if (s.edges[idx(n, b, c)] && s.edges[idx(n, c, a)]) return true;
        }
      }
    }
    return false;
  }

  function acyclicPenalty(s) {
    const n = s.n;
    const color = new Uint8Array(n); // 0 unvisited, 1 visiting, 2 done
    let penalty = 0;

    function dfs(v) {
      color[v] = 1;
      const base = v * n;
      for (let w = 0; w < n; w++) {
        if (!s.edges[base + w]) continue;
        if (color[w] === 1) {
          penalty += 1;
          continue;
        }
        if (color[w] === 0) dfs(w);
      }
      color[v] = 2;
    }

    for (let v = 0; v < n; v++) if (color[v] === 0) dfs(v);
    return penalty;
  }

  function evaluate(s, c) {
    const n = s.n;
    let cost = 0;
    const details = {
      reflexive: 0,
      irreflexive: 0,
      symmetric: 0,
      antisymmetric: 0,
      transitive: 0,
      total: 0,
      functional: 0,
      acyclic: 0,
      has3Cycle: 0,
      existsP: 0,
      pSubsetQ: 0,
      existsSink: 0,
    };

    if (c.reflexive) {
      let miss = 0;
      for (let i = 0; i < n; i++) miss += 1 - s.edges[idx(n, i, i)];
      details.reflexive = miss;
      cost += miss;
    }
    if (c.irreflexive) {
      let hits = 0;
      for (let i = 0; i < n; i++) hits += s.edges[idx(n, i, i)];
      details.irreflexive = hits;
      cost += hits;
    }
    if (c.symmetric) {
      let bad = 0;
      for (let a = 0; a < n; a++) {
        for (let b = a + 1; b < n; b++) {
          bad += s.edges[idx(n, a, b)] ^ s.edges[idx(n, b, a)];
        }
      }
      details.symmetric = bad;
      cost += bad;
    }
    if (c.antisymmetric) {
      let bad = 0;
      for (let a = 0; a < n; a++) {
        for (let b = a + 1; b < n; b++) {
          if (s.edges[idx(n, a, b)] && s.edges[idx(n, b, a)]) bad += 1;
        }
      }
      details.antisymmetric = bad;
      cost += bad;
    }
    if (c.transitive) {
      let bad = 0;
      for (let a = 0; a < n; a++) {
        for (let b = 0; b < n; b++) {
          if (!s.edges[idx(n, a, b)]) continue;
          for (let d = 0; d < n; d++) {
            if (!s.edges[idx(n, b, d)]) continue;
            if (!s.edges[idx(n, a, d)]) bad += 1;
          }
        }
      }
      details.transitive = bad;
      cost += bad;
    }
    if (c.total) {
      let bad = 0;
      for (let a = 0; a < n; a++) {
        for (let b = a + 1; b < n; b++) {
          if (!s.edges[idx(n, a, b)] && !s.edges[idx(n, b, a)]) bad += 1;
        }
      }
      details.total = bad;
      cost += bad;
    }
    if (c.functional) {
      let bad = 0;
      for (let a = 0; a < n; a++) bad += Math.abs(outDegree(s, a) - 1);
      details.functional = bad;
      cost += bad;
    }
    if (c.acyclic) {
      const bad = acyclicPenalty(s);
      details.acyclic = bad;
      cost += bad * 2;
    }
    if (c.has3Cycle) {
      const bad = has3Cycle(s) ? 0 : 1;
      details.has3Cycle = bad;
      cost += bad * 3;
    }
    if (c.existsP) {
      let cnt = 0;
      for (let i = 0; i < n; i++) cnt += s.P[i];
      const bad = cnt > 0 ? 0 : 1;
      details.existsP = bad;
      cost += bad;
    }
    if (c.pSubsetQ) {
      let bad = 0;
      for (let i = 0; i < n; i++) if (s.P[i] && !s.Q[i]) bad += 1;
      details.pSubsetQ = bad;
      cost += bad;
    }
    if (c.existsSink) {
      let ok = false;
      for (let x = 0; x < n; x++) {
        if (inDegree(s, x) === n) {
          ok = true;
          break;
        }
      }
      const bad = ok ? 0 : 1;
      details.existsSink = bad;
      cost += bad * 2;
    }

    return { cost, details };
  }

  function randomize(s, rngU32) {
    const n = s.n;
    for (let i = 0; i < n * n; i++) s.edges[i] = (rngU32() & 1) ? 1 : 0;
    for (let i = 0; i < n; i++) s.P[i] = (rngU32() & 1) ? 1 : 0;
    for (let i = 0; i < n; i++) s.Q[i] = (rngU32() & 1) ? 1 : 0;
  }

  function proposedMove(s, c, rngU32) {
    const n = s.n;
    const r = rngU32();

    if (c.functional && ((r >>> 0) % 5 === 0)) {
      const a = (r >>> 8) % n;
      let from = -1;
      for (let b = 0; b < n; b++) if (s.edges[idx(n, a, b)]) { from = b; break; }
      if (from === -1) from = (r >>> 16) % n;
      const to = (r >>> 20) % n;
      return { kind: "swapOut", a, from, to };
    }

    const pick = r % (n * n + 2 * n);
    if (pick < n * n) {
      const a = (pick / n) | 0;
      const b = pick % n;
      if ((c.reflexive || c.irreflexive) && a === b) {
        const bb = (b + 1 + ((r >>> 7) % (n - 1))) % n;
        return { kind: "edge", a, b: bb };
      }
      return { kind: "edge", a, b };
    }
    if (pick < n * n + n) return { kind: "P", i: pick - n * n };
    return { kind: "Q", i: pick - (n * n + n) };
  }

  function applyMove(s, mv) {
    const n = s.n;
    if (mv.kind === "edge") {
      const k = idx(n, mv.a, mv.b);
      s.edges[k] = s.edges[k] ? 0 : 1;
      return;
    }
    if (mv.kind === "P") {
      s.P[mv.i] = s.P[mv.i] ? 0 : 1;
      return;
    }
    if (mv.kind === "Q") {
      s.Q[mv.i] = s.Q[mv.i] ? 0 : 1;
      return;
    }
    if (mv.kind === "swapOut") {
      s.edges[idx(n, mv.a, mv.from)] = 0;
      s.edges[idx(n, mv.a, mv.to)] = 1;
    }
  }

  function encodeForPost(s) {
    const edges = new Uint8Array(s.edges);
    const P = new Uint8Array(s.P);
    const Q = new Uint8Array(s.Q);
    return { n: s.n, edges, P, Q };
  }

  let runId = 0;
  let settings = null;

  function start(newSettings) {
    runId++;
    const myRun = runId;

    const n = clampInt(newSettings.n ?? 6, 3, 9);
    const seedStr = String(newSettings.seed ?? "");
    const baseSeed = (hashString(seedStr) ^ (newSettings.seedJitter ?? 0)) >>> 0;
    const rngU32 = xorshift32(baseSeed || 1);

    const c = {
      reflexive: !!newSettings.reflexive,
      irreflexive: !!newSettings.irreflexive,
      symmetric: !!newSettings.symmetric,
      antisymmetric: !!newSettings.antisymmetric,
      transitive: !!newSettings.transitive,
      total: !!newSettings.total,
      functional: !!newSettings.functional,
      acyclic: !!newSettings.acyclic,
      has3Cycle: !!newSettings.has3Cycle,
      existsP: !!newSettings.existsP,
      pSubsetQ: !!newSettings.pSubsetQ,
      existsSink: !!newSettings.existsSink,
    };

    if (c.reflexive && c.irreflexive) c.irreflexive = false;

    const stepsPerTick = clampInt(newSettings.stepsPerTick ?? 2500, 200, 20000);

    let cur = makeState(n);
    randomize(cur, rngU32);
    normalize(cur, c);
    let curEval = evaluate(cur, c);
    let best = copyState(cur);
    let bestEval = curEval;
    let steps = 0;
    let lastPost = 0;

    function post(kind, payload, transfer) {
      if (myRun !== runId) return;
      self.postMessage({ type: kind, ...payload }, transfer || []);
    }

    function postState(force = false) {
      const now = performance.now();
      if (!force && now - lastPost < 180) return;
      lastPost = now;
      const packed = encodeForPost(best);
      post("state", {
        ...packed,
        cost: bestEval.cost,
        details: bestEval.details,
        steps,
        seed: seedStr,
        enabled: c,
      }, [packed.edges.buffer, packed.P.buffer, packed.Q.buffer]);
    }

    function accept(oldCost, newCost, temp) {
      if (newCost <= oldCost) return true;
      const d = oldCost - newCost;
      const p = Math.exp(d / temp);
      return (rngU32() / 4294967296) < p;
    }

    function tick() {
      if (myRun !== runId) return;

      let temp = 1.4;
      for (let i = 0; i < stepsPerTick; i++) {
        const mv = proposedMove(cur, c, rngU32);
        const next = copyState(cur);
        applyMove(next, mv);
        normalize(next, c);
        const nextEval = evaluate(next, c);

        if (accept(curEval.cost, nextEval.cost, temp)) {
          cur = next;
          curEval = nextEval;
        }

        if (curEval.cost < bestEval.cost) {
          best = copyState(cur);
          bestEval = curEval;
          postState(true);
        }

        steps++;
        temp = Math.max(0.22, temp * 0.9996);

        if (bestEval.cost === 0 && (steps % 1500 === 0)) postState(true);
      }

      postState(false);
      setTimeout(tick, 0);
    }

    post("ready", { n, seed: seedStr });
    postState(true);
    tick();
  }

  self.onmessage = (e) => {
    const msg = e.data || {};
    if (msg.type === "start" || msg.type === "update") {
      settings = msg.settings || {};
      start(settings);
    }
  };
})();

