(() => {
  "use strict";

  /** @param {number} x */
  function xorshift32(x) {
    x |= 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return x | 0;
  }

  /** @param {number} x */
  function makeRng(x) {
    let s = x | 0;
    return () => {
      s = xorshift32(s);
      return ((s >>> 0) & 0xffffffff) / 4294967296;
    };
  }

  /** @param {number[]} arr */
  function shuffleInPlace(arr, rnd) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = (rnd() * (i + 1)) | 0;
      const t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
  }

  /**
   * @param {number} n
   * @param {{reflexive:boolean,symmetric:boolean,antisymmetric:boolean,transitive:boolean,total:boolean}} c
   * @param {number} seed
   * @param {number} timeLimitMs
   * @param {number} stepLimit
   */
  function solve(n, c, seed, timeLimitMs, stepLimit) {
    const rnd = makeRng(seed || 1);
    const start = Date.now();

    const N = n;
    const m = new Int8Array(N * N);
    m.fill(-1);

    /** @type {{idx:number, prev:number}[]} */
    const trail = [];

    /** @type {number[]} */
    const stackI = [];
    /** @type {number[]} */
    const stackJ = [];

    function idx(i, j) {
      return i * N + j;
    }

    function get(i, j) {
      return m[idx(i, j)];
    }

    function pushAssign(i, j) {
      stackI.push(i);
      stackJ.push(j);
    }

    function setEdge(i, j, val) {
      const k = idx(i, j);
      const cur = m[k];
      if (cur === val) return true;
      if (cur !== -1 && cur !== val) return false;
      trail.push({ idx: k, prev: cur });
      m[k] = val;
      pushAssign(i, j);
      return true;
    }

    function undoTo(mark) {
      while (trail.length > mark) {
        const t = trail.pop();
        if (!t) break;
        m[t.idx] = t.prev;
      }
      stackI.length = 0;
      stackJ.length = 0;
    }

    function propagateOne(i, j) {
      const v = get(i, j);

      if (c.symmetric) {
        if (!setEdge(j, i, v)) return false;
      }
      if (c.antisymmetric && i !== j && v === 1) {
        if (!setEdge(j, i, 0)) return false;
      }
      if (c.total && i !== j && v === 0) {
        if (!setEdge(j, i, 1)) return false;
      }

      if (c.transitive && v === 1) {
        for (let k = 0; k < N; k++) {
          const jk = get(j, k);
          if (jk === 1) {
            if (!setEdge(i, k, 1)) return false;
          }
          const ki = get(k, i);
          if (ki === 1) {
            if (!setEdge(k, j, 1)) return false;
          }
        }
      }

      if (c.total && i !== j) {
        const a = get(i, j);
        const b = get(j, i);
        if (a === 0 && b === 0) return false;
      }

      if (c.antisymmetric && i !== j) {
        const a = get(i, j);
        const b = get(j, i);
        if (a === 1 && b === 1) return false;
      }

      if (c.transitive) {
        for (let a = 0; a < N; a++) {
          if (get(a, i) !== 1) continue;
          if (get(j, a) !== 1) continue;
          const ai = 1;
          const ij = get(i, j);
          const ja = 1;
          if (ai === 1 && ij === 1 && ja === 1) {
            // a->i and i->j and j->a implies a->a, only a sanity check
            if (c.reflexive && get(a, a) === 0) return false;
          }
        }
      }

      return true;
    }

    function propagateAll() {
      while (stackI.length) {
        const i = stackI.pop();
        const j = stackJ.pop();
        if (i === undefined || j === undefined) break;
        if (!propagateOne(i, j)) return false;
      }
      return true;
    }

    function seedConstraints() {
      if (c.reflexive) {
        for (let i = 0; i < N; i++) {
          if (!setEdge(i, i, 1)) return false;
        }
      }
      return propagateAll();
    }

    function nextPair() {
      for (let i = 0; i < N; i++) {
        for (let j = i + 1; j < N; j++) {
          if (get(i, j) === -1 || get(j, i) === -1) return [i, j];
        }
      }
      return null;
    }

    function nextDiag() {
      for (let i = 0; i < N; i++) {
        if (get(i, i) === -1) return i;
      }
      return null;
    }

    function optionsForPair() {
      /** @type {[number, number][]} */
      let opts = [];
      if (c.symmetric) {
        opts = c.total ? [[1, 1]] : [[1, 1], [0, 0]];
      } else if (c.antisymmetric && c.total) {
        opts = [[1, 0], [0, 1]];
      } else if (c.antisymmetric) {
        opts = [[0, 0], [1, 0], [0, 1]];
      } else if (c.total) {
        opts = [[1, 0], [0, 1], [1, 1]];
      } else {
        opts = [[0, 0], [1, 0], [0, 1], [1, 1]];
      }
      shuffleInPlace(opts, rnd);
      return opts;
    }

    function finalCheck() {
      if (c.reflexive) {
        for (let i = 0; i < N; i++) if (get(i, i) !== 1) return false;
      }
      if (c.symmetric) {
        for (let i = 0; i < N; i++) {
          for (let j = 0; j < N; j++) if (get(i, j) !== get(j, i)) return false;
        }
      }
      if (c.antisymmetric) {
        for (let i = 0; i < N; i++) {
          for (let j = 0; j < N; j++) {
            if (i === j) continue;
            if (get(i, j) === 1 && get(j, i) === 1) return false;
          }
        }
      }
      if (c.total) {
        for (let i = 0; i < N; i++) {
          for (let j = i + 1; j < N; j++) {
            const a = get(i, j);
            const b = get(j, i);
            if (a !== 1 && b !== 1) return false;
          }
        }
      }
      if (c.transitive) {
        for (let i = 0; i < N; i++) {
          for (let j = 0; j < N; j++) {
            if (get(i, j) !== 1) continue;
            for (let k = 0; k < N; k++) {
              if (get(j, k) !== 1) continue;
              if (get(i, k) !== 1) return false;
            }
          }
        }
      }
      return true;
    }

    if (!seedConstraints()) {
      return { status: "none", steps: 0, ms: Date.now() - start };
    }

    let steps = 0;

    function dfs() {
      steps++;
      if (steps > stepLimit) return "timeout";
      if (Date.now() - start > timeLimitMs) return "timeout";

      const d = nextDiag();
      if (d !== null) {
        const vals = [0, 1];
        shuffleInPlace(vals, rnd);
        for (const v of vals) {
          const mark = trail.length;
          if (!setEdge(d, d, v) || !propagateAll()) {
            undoTo(mark);
            continue;
          }
          const r = dfs();
          if (r === "found") return "found";
          if (r === "timeout") return "timeout";
          undoTo(mark);
        }
        return "none";
      }

      const p = nextPair();
      if (!p) {
        return finalCheck() ? "found" : "none";
      }
      const [i, j] = p;
      const opts = optionsForPair();

      for (const [a, b] of opts) {
        const mark = trail.length;
        if (!setEdge(i, j, a) || !setEdge(j, i, b) || !propagateAll()) {
          undoTo(mark);
          continue;
        }
        const r = dfs();
        if (r === "found") return "found";
        if (r === "timeout") return "timeout";
        undoTo(mark);
      }
      return "none";
    }

    const res = dfs();
    if (res === "found") {
      const out = new Uint8Array(N * N);
      for (let i = 0; i < N * N; i++) out[i] = m[i] === 1 ? 1 : 0;
      return { status: "found", steps, ms: Date.now() - start, matrix: Array.from(out) };
    }
    return { status: res, steps, ms: Date.now() - start };
  }

  self.onmessage = (ev) => {
    const data = ev.data || {};
    const n = Math.max(2, Math.min(9, data.n | 0));
    const c = data.constraints || {};
    const constraints = {
      reflexive: !!c.reflexive,
      symmetric: !!c.symmetric,
      antisymmetric: !!c.antisymmetric,
      transitive: !!c.transitive,
      total: !!c.total,
    };
    const seed = (data.seed | 0) || ((Math.random() * 0x7fffffff) | 0);
    const timeLimitMs = Math.max(20, Math.min(1800, data.timeLimitMs | 0 || 500));
    const stepLimit = Math.max(2000, Math.min(400000, data.stepLimit | 0 || 120000));

    const result = solve(n, constraints, seed, timeLimitMs, stepLimit);
    self.postMessage({ n, constraints, seed, ...result });
  };
})();

