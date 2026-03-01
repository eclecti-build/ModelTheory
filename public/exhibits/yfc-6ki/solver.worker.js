/* eslint-disable no-restricted-globals */
(() => {
  function mulberry32(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), 1 | t);
      x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  const CATS = {
    q: 0, // quantifier
    v: 1, // variable
    n: 2, // negation
    c: 3, // connective
    e: 4, // equality
    k: 5, // constant
    b: 6, // bottom
  };

  const SYMBOLS = [
    { ch: "∀", cat: CATS.q, hue: 190 },
    { ch: "∃", cat: CATS.q, hue: 200 },
    { ch: "x", cat: CATS.v, hue: 60 },
    { ch: "y", cat: CATS.v, hue: 70 },
    { ch: "¬", cat: CATS.n, hue: 320 },
    { ch: "∧", cat: CATS.c, hue: 140 },
    { ch: "∨", cat: CATS.c, hue: 155 },
    { ch: "→", cat: CATS.c, hue: 170 },
    { ch: "=", cat: CATS.e, hue: 28 },
    { ch: "c", cat: CATS.k, hue: 12 },
    { ch: "d", cat: CATS.k, hue: 18 },
    { ch: "⊥", cat: CATS.b, hue: 348 },
  ];

  const CAT_COUNT = 7;
  const allowRight = new Uint32Array(CAT_COUNT);
  const allowDown = new Uint32Array(CAT_COUNT);

  function bit(cat) {
    return 1 << cat;
  }

  function setMask(dst, cat, cats) {
    let m = 0;
    for (const c of cats) m |= bit(c);
    dst[cat] = m;
  }

  function initRules() {
    setMask(allowRight, CATS.q, [CATS.v, CATS.n, CATS.k]);
    setMask(allowRight, CATS.v, [CATS.c, CATS.e, CATS.b]);
    setMask(allowRight, CATS.n, [CATS.v, CATS.q, CATS.k]);
    setMask(allowRight, CATS.c, [CATS.q, CATS.v, CATS.n, CATS.k]);
    setMask(allowRight, CATS.e, [CATS.v, CATS.k]);
    setMask(allowRight, CATS.k, [CATS.c, CATS.e, CATS.b, CATS.n]);
    setMask(allowRight, CATS.b, [CATS.c, CATS.q, CATS.n]);

    setMask(allowDown, CATS.q, [CATS.q, CATS.v, CATS.n]);
    setMask(allowDown, CATS.v, [CATS.v, CATS.c, CATS.e]);
    setMask(allowDown, CATS.n, [CATS.n, CATS.v, CATS.k]);
    setMask(allowDown, CATS.c, [CATS.c, CATS.v, CATS.k]);
    setMask(allowDown, CATS.e, [CATS.e, CATS.v, CATS.k]);
    setMask(allowDown, CATS.k, [CATS.k, CATS.c, CATS.e, CATS.b]);
    setMask(allowDown, CATS.b, [CATS.b, CATS.c, CATS.n]);
  }
  initRules();

  let runId = 0;

  function idx(x, y, cols) {
    return y * cols + x;
  }

  function cellConflicts(grid, cols, rows, i) {
    const s = grid[i];
    const catS = SYMBOLS[s].cat;

    let bad = 0;
    const x = i % cols;
    const y = (i / cols) | 0;

    if (x > 0) {
      const l = grid[i - 1];
      const catL = SYMBOLS[l].cat;
      if ((allowRight[catL] & bit(catS)) === 0) bad++;
    }
    if (x + 1 < cols) {
      const r = grid[i + 1];
      const catR = SYMBOLS[r].cat;
      if ((allowRight[catS] & bit(catR)) === 0) bad++;
    }
    if (y > 0) {
      const u = grid[i - cols];
      const catU = SYMBOLS[u].cat;
      if ((allowDown[catU] & bit(catS)) === 0) bad++;
    }
    if (y + 1 < rows) {
      const d = grid[i + cols];
      const catD = SYMBOLS[d].cat;
      if ((allowDown[catS] & bit(catD)) === 0) bad++;
    }
    return bad;
  }

  function totalConflicts(grid, cols, rows) {
    let c = 0;
    const n = cols * rows;
    for (let i = 0; i < n; i++) c += cellConflicts(grid, cols, rows, i);
    return c;
  }

  function solve(payload, myRun) {
    const cols = payload.cols | 0;
    const rows = payload.rows | 0;
    const seed = payload.seed >>> 0;
    const locks = payload.locks || {};

    const n = cols * rows;
    const rng = mulberry32(seed || 1);

    const locked = new Int16Array(n);
    locked.fill(-1);
    for (const k of Object.keys(locks)) {
      const i = k | 0;
      const v = locks[k] | 0;
      if (i >= 0 && i < n && v >= 0 && v < SYMBOLS.length) locked[i] = v;
    }

    const grid = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      grid[i] = locked[i] >= 0 ? locked[i] : ((rng() * SYMBOLS.length) | 0);
    }

    const maxSteps = Math.max(8000, n * 90);
    const sweep = Math.max(70, (n / 2) | 0);

    let conflicted = new Int32Array(n);
    let conflictedLen = 0;
    let lastReport = 0;

    function rebuildConflicted() {
      conflictedLen = 0;
      for (let i = 0; i < n; i++) {
        if (locked[i] >= 0) continue;
        if (cellConflicts(grid, cols, rows, i) > 0) {
          conflicted[conflictedLen++] = i;
        }
      }
    }

    rebuildConflicted();

    for (let step = 0; step < maxSteps; step++) {
      if (myRun !== runId) return;

      if (conflictedLen === 0) {
        postMessage({
          type: "state",
          cols,
          rows,
          grid: Array.from(grid),
          conflicts: 0,
          step,
          done: true,
          symbols: SYMBOLS,
        });
        return;
      }

      const pickI = conflicted[(rng() * conflictedLen) | 0];
      if (locked[pickI] >= 0) continue;

      let best = 1e9;
      let bestCount = 0;
      const candidates = new Uint8Array(SYMBOLS.length);
      for (let s = 0; s < SYMBOLS.length; s++) {
        grid[pickI] = s;
        const c = cellConflicts(grid, cols, rows, pickI);
        if (c < best) {
          best = c;
          bestCount = 0;
          candidates[bestCount++] = s;
        } else if (c === best) {
          candidates[bestCount++] = s;
        }
      }
      grid[pickI] = candidates[(rng() * bestCount) | 0];

      if (step % sweep === 0) rebuildConflicted();

      if (step - lastReport > 900) {
        lastReport = step;
        postMessage({
          type: "progress",
          cols,
          rows,
          grid: Array.from(grid),
          conflicts: conflictedLen,
          step,
          done: false,
          symbols: SYMBOLS,
        });
      }
    }

    if (myRun !== runId) return;
    postMessage({
      type: "state",
      cols,
      rows,
      grid: Array.from(grid),
      conflicts: totalConflicts(grid, cols, rows),
      step: maxSteps,
      done: false,
      symbols: SYMBOLS,
    });
  }

  onmessage = (ev) => {
    const msg = ev.data || {};
    if (msg.type === "solve") {
      runId++;
      const myRun = runId;
      solve(msg, myRun);
    }
  };
})();
