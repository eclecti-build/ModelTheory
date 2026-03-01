/* eslint-disable no-restricted-globals */
(() => {
  /** @type {{ n: number, axioms: Record<string, boolean>, scan: boolean } | null} */
  let cfg = null;
  let timer = null;
  let found = 0;
  let best = null;
  let bestScore = Infinity;
  let tickId = 0;

  self.onmessage = (ev) => {
    const msg = ev.data || {};
    if (msg.type === "config") {
      cfg = {
        n: clampInt(msg.n ?? 6, 2, 9),
        axioms: msg.axioms || {},
        scan: !!msg.scan,
      };
      resetSearch();
      if (cfg.scan) start();
      else stop();
      postStatus("config");
      return;
    }
    if (msg.type === "scan") {
      if (!cfg) return;
      cfg.scan = !!msg.scan;
      if (cfg.scan) start();
      else stop();
      postStatus("scan");
      return;
    }
    if (msg.type === "step") {
      if (!cfg) return;
      runBatch(240);
      postBest("step");
      return;
    }
    if (msg.type === "reroll") {
      if (!cfg) return;
      resetSearch();
      runBatch(260);
      postBest("reroll");
      return;
    }
  };

  function resetSearch() {
    found = 0;
    best = null;
    bestScore = Infinity;
    tickId = 0;
  }

  function start() {
    if (timer) return;
    timer = setInterval(tick, 42);
  }
  function stop() {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
  }

  function tick() {
    if (!cfg) return;
    tickId++;
    runBatch(170);
    if (tickId % 2 === 0) postBest("tick");
  }

  function runBatch(iters) {
    if (!cfg) return;
    for (let i = 0; i < iters; i++) {
      const s = randomStructure(cfg.n);
      const res = check(s, cfg.axioms);
      if (res.score < bestScore) {
        bestScore = res.score;
        best = { s, res, id: hashStructure(s) };
      }
      if (res.score === 0) {
        found++;
        self.postMessage({
          type: "found",
          id: hashStructure(s),
          found,
          n: cfg.n,
          P: Array.from(s.P, (v) => !!v),
          R: Array.from(s.R),
          score: 0,
          details: res.details,
        });
        if (cfg.scan) {
          bestScore = 0;
          best = { s, res, id: hashStructure(s) };
        } else {
          return;
        }
      }
    }
  }

  function postBest(reason) {
    if (!cfg || !best) return;
    self.postMessage({
      type: "best",
      reason,
      id: best.id,
      found,
      n: cfg.n,
      P: Array.from(best.s.P, (v) => !!v),
      R: Array.from(best.s.R),
      score: best.res.score,
      details: best.res.details,
    });
  }

  function postStatus(reason) {
    if (!cfg) return;
    self.postMessage({
      type: "status",
      reason,
      found,
      n: cfg.n,
      scan: cfg.scan,
    });
  }

  function randomStructure(n) {
    const P = new Uint8Array(n);
    const R = new Uint8Array(n * n);
    for (let i = 0; i < n; i++) P[i] = Math.random() < 0.5 ? 1 : 0;
    for (let k = 0; k < n * n; k++) R[k] = Math.random() < 0.22 ? 1 : 0;
    return { n, P, R };
  }

  function check(s, ax) {
    const n = s.n;
    const P = s.P;
    const R = s.R;
    let score = 0;
    /** @type {{key:string, count:number}[]} */
    const details = [];

    const add = (key, count) => {
      if (!count) return;
      const c = Math.min(400, count | 0);
      score += c;
      details.push({ key, count: c });
    };

    if (ax.allP) {
      let c = 0;
      for (let i = 0; i < n; i++) if (!P[i]) c++;
      add("allP", c);
    }
    if (ax.existsP) {
      let ok = false;
      for (let i = 0; i < n; i++) if (P[i]) { ok = true; break; }
      add("existsP", ok ? 0 : 1);
    }
    if (ax.existsNotP) {
      let ok = false;
      for (let i = 0; i < n; i++) if (!P[i]) { ok = true; break; }
      add("existsNotP", ok ? 0 : 1);
    }
    if (ax.reflexive) {
      let c = 0;
      for (let i = 0; i < n; i++) if (!R[i * n + i]) c++;
      add("reflexive", c);
    }
    if (ax.irreflexive) {
      let c = 0;
      for (let i = 0; i < n; i++) if (R[i * n + i]) c++;
      add("irreflexive", c);
    }
    if (ax.symmetric) {
      let c = 0;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const rij = R[i * n + j];
          if (rij && !R[j * n + i]) c++;
        }
      }
      add("symmetric", c);
    }
    if (ax.antisymmetric) {
      let c = 0;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          if (R[i * n + j] && R[j * n + i]) c++;
        }
      }
      add("antisymmetric", c);
    }
    if (ax.serial) {
      let c = 0;
      for (let i = 0; i < n; i++) {
        let ok = false;
        const base = i * n;
        for (let j = 0; j < n; j++) if (R[base + j]) { ok = true; break; }
        if (!ok) c++;
      }
      add("serial", c);
    }
    if (ax.functional) {
      let c = 0;
      for (let i = 0; i < n; i++) {
        let out = 0;
        const base = i * n;
        for (let j = 0; j < n; j++) out += R[base + j];
        if (out !== 1) c++;
      }
      add("functional", c);
    }
    if (ax.transitive) {
      let c = 0;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (!R[i * n + j]) continue;
          for (let k = 0; k < n; k++) {
            if (!R[j * n + k]) continue;
            if (!R[i * n + k]) c++;
            if (c > 400) { add("transitive", c); return { score, details }; }
          }
        }
      }
      add("transitive", c);
    }

    return { score, details };
  }

  function hashStructure(s) {
    const n = s.n;
    const P = s.P;
    const R = s.R;
    let h = 2166136261 >>> 0;
    h = fnv1a(h, n);
    for (let i = 0; i < n; i++) h = fnv1a(h, P[i]);
    for (let k = 0; k < n * n; k++) h = fnv1a(h, R[k]);
    return h >>> 0;
  }
  function fnv1a(h, v) {
    h ^= v & 0xff;
    return Math.imul(h, 16777619) >>> 0;
  }

  function clampInt(x, a, b) {
    x = x | 0;
    if (x < a) return a;
    if (x > b) return b;
    return x;
  }
})();
