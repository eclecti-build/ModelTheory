(() => {
  "use strict";

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function rand() {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function scoreWorld(A, n, ax) {
    let vIr = 0;
    let vSym = 0;
    let vTr = 0;
    let vTour = 0;

    if (ax.irreflexive) {
      for (let i = 0; i < n; i++) vIr += A[i * n + i] ? 1 : 0;
    }

    if (ax.symmetric) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          vSym += A[i * n + j] === A[j * n + i] ? 0 : 1;
        }
      }
    }

    if (ax.tournament) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const s = A[i * n + j] + A[j * n + i];
          vTour += s === 1 ? 0 : 1;
        }
      }
    }

    if (ax.transitive) {
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          if (!A[i * n + j]) continue;
          for (let k = 0; k < n; k++) {
            if (A[j * n + k] && !A[i * n + k]) vTr++;
          }
        }
      }
    }

    const score = vIr + vSym + vTr + vTour;
    return {
      score,
      breakdown: { irreflexive: vIr, symmetric: vSym, transitive: vTr, tournament: vTour },
    };
  }

  self.onmessage = (ev) => {
    const m = ev.data;
    if (!m || m.type !== "start") return;

    try {
      const n = m.n | 0;
      const iterations = (m.iterations | 0) || 20000;
      const ax = m.axioms || {};
      const seed = (m.seed >>> 0) ^ 0x243f6a88;

      let cur = new Uint8Array(m.adj);
      let best = new Uint8Array(cur);
      let curS = scoreWorld(cur, n, ax);
      let bestS = curS.score;
      let bestB = curS.breakdown;

      const rand = mulberry32(seed);

      for (let t = 0; t < iterations; t++) {
        const i = (rand() * n) | 0;
        let j = (rand() * n) | 0;
        if (j === i) j = (j + 1) % n;
        const idx = i * n + j;

        cur[idx] ^= 1;
        const nextS = scoreWorld(cur, n, ax);
        const delta = nextS.score - curS.score;
        const temp = 1.0 - t / iterations;
        const accept = delta <= 0 || rand() < Math.exp(-delta / (0.02 + 0.40 * temp));

        if (accept) {
          curS = nextS;
          if (curS.score < bestS) {
            bestS = curS.score;
            bestB = curS.breakdown;
            best = new Uint8Array(cur);
            if (bestS === 0) break;
          }
        } else {
          cur[idx] ^= 1;
        }

        if ((t & 511) === 0) {
          self.postMessage({
            type: "progress",
            bestScore: bestS,
            bestBreakdown: bestB,
            iter: t,
            totalIter: iterations,
          });
        }
      }

      self.postMessage(
        {
          type: "done",
          adj: best.buffer,
          bestScore: bestS,
          bestBreakdown: bestB,
        },
        [best.buffer],
      );
    } catch (err) {
      self.postMessage({ type: "error", message: String(err && err.message ? err.message : err) });
    }
  };
})();
