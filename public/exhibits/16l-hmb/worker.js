function xorshift32(seed) {
  let x = (seed | 0) || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 2 ** 32;
  };
}

function shuffled(arr, rnd) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = (rnd() * (i + 1)) | 0;
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickMarkedIndices(n, mask) {
  const idx = [];
  for (let i = 0; i < n; i++) if (((mask >>> i) & 1) === 1) idx.push(i);
  return idx;
}

function checkRows(n, rows, marksMask, ax) {
  if (ax.noLoops) {
    for (let i = 0; i < n; i++) if (((rows[i] >>> i) & 1) === 1) return false;
  }
  if (ax.functional) {
    for (let i = 0; i < n; i++) {
      const row = rows[i] >>> 0;
      if (row && (row & (row - 1))) return false;
    }
  }
  if (ax.total) {
    for (let i = 0; i < n; i++) if ((rows[i] >>> 0) === 0) return false;
  }
  if (ax.injective || ax.markedNoIncoming) {
    const inCount = Array.from({ length: n }, () => 0);
    for (let i = 0; i < n; i++) {
      let row = rows[i] >>> 0;
      while (row) {
        const lsb = row & -row;
        const j = 31 - Math.clz32(lsb);
        inCount[j] += 1;
        row ^= lsb;
      }
    }
    if (ax.injective) for (let j = 0; j < n; j++) if (inCount[j] > 1) return false;
    if (ax.markedNoIncoming) {
      for (let j = 0; j < n; j++) {
        if (((marksMask >>> j) & 1) === 1 && inCount[j] > 0) return false;
      }
    }
  }
  if (ax.markedClosed) {
    for (let i = 0; i < n; i++) {
      if (((marksMask >>> i) & 1) === 0) continue;
      const row = rows[i] >>> 0;
      const exits = row & ~marksMask;
      if (exits) return false;
    }
  }
  return true;
}

function searchFunctional(n, ax, rnd, deadline) {
  const marksCount = 1 << n;
  const markOrder = shuffled(Array.from({ length: marksCount }, (_, i) => i), rnd);

  const baseTargets = Array.from({ length: n }, (_, i) => i);

  for (const marksMask of markOrder) {
    if (performance.now() > deadline) break;

    const outs = Array.from({ length: n }, () => -2);
    const incoming = Array.from({ length: n }, () => 0);

    const backtrack = (i) => {
      if (performance.now() > deadline) return false;
      if (i >= n) return true;

      const candidates = [];
      if (!ax.total) candidates.push(-1);

      const targets = baseTargets.slice();
      shuffled(targets, rnd);
      for (const y of targets) {
        if (ax.noLoops && y === i) continue;
        if (ax.markedClosed && ((marksMask >>> i) & 1) === 1 && ((marksMask >>> y) & 1) === 0) continue;
        candidates.push(y);
      }

      for (const y of candidates) {
        if (y !== -1) {
          if (ax.injective && incoming[y] >= 1) continue;
          if (ax.markedNoIncoming && ((marksMask >>> y) & 1) === 1) continue;
        }

        outs[i] = y;
        if (y !== -1) incoming[y] += 1;
        if (backtrack(i + 1)) return true;
        if (y !== -1) incoming[y] -= 1;
        outs[i] = -2;
      }
      return false;
    };

    if (backtrack(0)) return { n, marksMask, outs };
  }

  return null;
}

function searchRandomRows(n, ax, rnd, deadline) {
  const marksCount = 1 << n;
  const markedFallback = (mask) => {
    const idx = pickMarkedIndices(n, mask);
    return idx.length ? idx : [((rnd() * n) | 0)];
  };

  const baseDensity = ax.functional ? 0.6 : 0.22;

  for (let iter = 0; iter < 50000; iter++) {
    if (performance.now() > deadline) break;
    const marksMask = (rnd() * marksCount) | 0;
    const rows = Array.from({ length: n }, () => 0);

    for (let i = 0; i < n; i++) {
      let row = 0;
      for (let j = 0; j < n; j++) {
        if (ax.noLoops && i === j) continue;
        if (ax.markedClosed && ((marksMask >>> i) & 1) === 1 && ((marksMask >>> j) & 1) === 0) continue;
        if (rnd() < baseDensity) row |= 1 << j;
      }

      if (ax.functional && row) {
        if (row & (row - 1)) {
          const j = 31 - Math.clz32(row & -row);
          row = 1 << j;
        }
      }

      if (ax.total && row === 0) {
        let j = (rnd() * n) | 0;
        if (ax.noLoops && j === i) j = (j + 1) % n;
        if (ax.markedClosed && ((marksMask >>> i) & 1) === 1 && ((marksMask >>> j) & 1) === 0) {
          const pool = markedFallback(marksMask);
          j = pool[(rnd() * pool.length) | 0];
        }
        row |= 1 << j;
      }

      rows[i] = row >>> 0;
    }

    if (checkRows(n, rows, marksMask, ax)) return { n, marksMask, rows };
  }

  return null;
}

self.onmessage = (ev) => {
  const msg = ev.data;
  if (!msg || msg.type !== "search") return;

  const n = Math.max(2, Math.min(9, msg.n | 0));
  const ax = msg.axioms || {};
  const requestId = msg.requestId;
  const rnd = xorshift32((msg.seed | 0) ^ 0x3d2f1a85);

  const start = performance.now();
  const timeBudgetMs = 520;
  const deadline = start + timeBudgetMs;

  let found = null;
  if (ax.functional) found = searchFunctional(n, ax, rnd, deadline);
  if (!found) found = searchRandomRows(n, ax, rnd, deadline);

  if (found) self.postMessage({ type: "result", requestId, model: found });
  else self.postMessage({ type: "fail", requestId });
};
