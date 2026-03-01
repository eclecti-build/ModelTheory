function popcnt32(v) {
  v = v - ((v >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

function buildRowsFromAdj(adj, n) {
  const words = (n + 31) >> 5;
  const rows = Array.from({ length: n }, () => new Uint32Array(words));
  for (let i = 0; i < n; i++) {
    const base = i * n;
    const row = rows[i];
    for (let j = 0; j < n; j++) {
      if (adj[base + j]) row[j >> 5] |= 1 << (j & 31);
    }
  }
  return rows;
}

function transitiveClosureBitset(rows, n) {
  const words = (n + 31) >> 5;
  for (let k = 0; k < n; k++) {
    const wk = k >> 5;
    const mk = 1 << (k & 31);
    const rowK = rows[k];
    for (let i = 0; i < n; i++) {
      if (rows[i][wk] & mk) {
        const rowI = rows[i];
        for (let w = 0; w < words; w++) rowI[w] |= rowK[w];
      }
    }
  }
}

function rowsToPairs(rows, n) {
  const words = (n + 31) >> 5;
  const pairs = [];
  for (let i = 0; i < n; i++) {
    for (let w = 0; w < words; w++) {
      let bits = rows[i][w];
      while (bits) {
        const lsb = bits & -bits;
        const b = 31 - Math.clz32(lsb);
        const j = (w << 5) + b;
        if (j < n) {
          pairs.push(i, j);
        }
        bits ^= lsb;
      }
    }
  }
  return new Uint16Array(pairs);
}

function countEdgesAdj(adj, n) {
  let c = 0;
  for (let i = 0; i < n * n; i++) c += adj[i] ? 1 : 0;
  return c;
}

function countEdgesRows(rows, n) {
  let c = 0;
  const words = (n + 31) >> 5;
  for (let i = 0; i < n; i++) {
    const row = rows[i];
    for (let w = 0; w < words; w++) c += popcnt32(row[w]);
  }
  return c;
}

self.onmessage = (ev) => {
  const { n, baseBuffer, opts } = ev.data || {};
  if (!n || !baseBuffer) {
    self.postMessage({ ok: false, error: "missing input" });
    return;
  }

  const base = new Uint8Array(baseBuffer);
  const adj = new Uint8Array(base); // copy
  const baseCount = countEdgesAdj(base, n);

  if (opts?.reflexive) {
    for (let i = 0; i < n; i++) adj[i * n + i] = 1;
  }

  if (opts?.symmetric) {
    for (let i = 0; i < n; i++) {
      const bi = i * n;
      for (let j = i + 1; j < n; j++) {
        const a = adj[bi + j] | adj[j * n + i];
        if (a) {
          adj[bi + j] = 1;
          adj[j * n + i] = 1;
        }
      }
    }
  }

  const rows = buildRowsFromAdj(adj, n);
  if (opts?.transitive) transitiveClosureBitset(rows, n);

  const fullCount = countEdgesRows(rows, n);
  const possible = n * n;
  const strain = Math.max(0, fullCount - baseCount) / Math.max(1, possible);
  const pairs = rowsToPairs(rows, n);

  self.postMessage(
    {
      ok: true,
      n,
      baseCount,
      fullCount,
      strain,
      pairsBuffer: pairs.buffer,
    },
    [pairs.buffer],
  );
};

