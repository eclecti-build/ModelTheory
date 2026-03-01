function bitIndex(n, a, b) {
  return a * n + b;
}

function hasBit(mask, idx) {
  return ((mask >>> idx) & 1) === 1;
}

function check(mask, n, ax) {
  // Reflexive / irreflexive
  if (ax.reflexive || ax.irreflexive) {
    for (let a = 0; a < n; a++) {
      const v = hasBit(mask, bitIndex(n, a, a));
      if (ax.reflexive && !v) return false;
      if (ax.irreflexive && v) return false;
    }
  }

  // Symmetric / antisymmetric
  if (ax.symmetric || ax.antisymmetric) {
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        const ab = hasBit(mask, bitIndex(n, a, b));
        const ba = hasBit(mask, bitIndex(n, b, a));
        if (ax.symmetric && ab !== ba) return false;
        if (ax.antisymmetric && ab && ba) return false;
      }
    }
  }

  // Total (comparability) on distinct elements: R(a,b) or R(b,a)
  if (ax.total) {
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        const ab = hasBit(mask, bitIndex(n, a, b));
        const ba = hasBit(mask, bitIndex(n, b, a));
        if (!ab && !ba) return false;
      }
    }
  }

  // Functional: exactly one outgoing per a
  if (ax.functional) {
    for (let a = 0; a < n; a++) {
      let c = 0;
      for (let b = 0; b < n; b++) {
        if (hasBit(mask, bitIndex(n, a, b))) c++;
        if (c > 1) return false;
      }
      if (c !== 1) return false;
    }
  }

  // Transitive: if R(a,b) and R(b,c) then R(a,c)
  if (ax.transitive) {
    for (let a = 0; a < n; a++) {
      for (let b = 0; b < n; b++) {
        if (!hasBit(mask, bitIndex(n, a, b))) continue;
        for (let c = 0; c < n; c++) {
          if (!hasBit(mask, bitIndex(n, b, c))) continue;
          if (!hasBit(mask, bitIndex(n, a, c))) return false;
        }
      }
    }
  }

  return true;
}

function census(n, ax) {
  const cells = n * n;
  const total = 1 << cells; // n is fixed at 4 for full enumeration
  const out = new Uint32Array(total);
  let k = 0;

  for (let mask = 0; mask < total; mask++) {
    if (check(mask, n, ax)) out[k++] = mask >>> 0;
  }

  return out.subarray(0, k);
}

self.onmessage = (e) => {
  const { ax } = e.data || {};
  const n = 4;
  const t0 = performance.now();
  const sols = census(n, ax || {});
  const ms = Math.round(performance.now() - t0);

  // Transfer a tight buffer
  const tight = new Uint32Array(sols.length);
  tight.set(sols);

  self.postMessage(
    {
      n,
      ms,
      count: tight.length,
      buffer: tight.buffer,
    },
    [tight.buffer]
  );
};
